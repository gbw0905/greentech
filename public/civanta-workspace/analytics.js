/* Product analytics. The host page owns the PostHog client, so events are posted to it.
 * Hidden profile-export and audit frames have no listener on their host, so they stay silent.
 * Plant names and free text are never sent; plant ids, pathway choices and model results are. */
function civantaTrack(event, properties = {}) {
 if (window.parent === window) return;
 try {
  window.parent.postMessage({type: 'civanta-analytics', event, properties}, location.origin);
 } catch {
  // Analytics must never affect the workspace.
 }
}

const civantaStageNames = ['pathway', 'inputs', 'optimize', 'credits'];

function civantaRound(value, digits = 3) {
 return Number.isFinite(value) ? Number(value.toFixed(digits)) : null;
}

// Numeric and short categorical inputs only, so model inputs can be compared across runs.
function civantaInputs(source) {
 const out = {};
 for (const [key, value] of Object.entries(source || {})) {
  if (typeof value === 'number' && Number.isFinite(value)) out[key] = value;
  else if (typeof value === 'boolean') out[key] = value;
  else if (typeof value === 'string' && value.length <= 40) out[key] = value;
 }
 return out;
}

function civantaPathway() {
 return {
  pathway_id: sel.id || null,
  pathway_name: CATALOG.find(item => item.id === sel.id)?.name || null,
  fuel: sel.fuel || null,
  feedstock: sel.feed || null,
  technology: sel.tech || null,
 };
}

function civantaScenario() {
 if (!baseline) return {};
 const optimized = scenario(optim).ci;
 return {
  baseline_ci: civantaRound(baseline.ci),
  scenario_ci: civantaRound(optimized),
  ci_reduction: civantaRound(baseline.ci - optimized),
  ci_reduction_pct: baseline.ci ? civantaRound((baseline.ci - optimized) / Math.abs(baseline.ci) * 100, 1) : null,
  active_levers: Object.entries(optim).filter(([, value]) => value > 0).map(([key]) => key),
 };
}

let civantaRunCount = 0;
let civantaLastStage = '';

document.addEventListener('DOMContentLoaded', () => {
 // Wraps the run handler last, after plants.js has added history saving.
 const run = $('runButton').onclick;
 $('runButton').onclick = event => {
  const startedAt = performance.now();
  run(event);
  const durationMs = Math.round(performance.now() - startedAt);
  const common = {...civantaPathway(), method: sel.id === 'rng-dairy' ? 'dairy' : 'generic', duration_ms: durationMs};
  if (!baseline) {
   civantaTrack('civanta_ci_calculation_failed', {
    ...common,
    error: calculationError?.message?.slice(0, 200) || 'unknown',
    error_field: calculationError?.field || null,
   });
   return;
  }
  civantaRunCount += 1;
  const inputs = baseline.kind === 'dairy' ? dairy : generic;
  civantaTrack('civanta_ci_calculated', {
   ...common,
   ci: civantaRound(baseline.ci),
   ci_breakdown: Object.fromEntries(Object.entries(baseline.parts).map(([key, value]) => [key, civantaRound(value)])),
   energy_mj: civantaRound(baseline.energyMj, 0),
   volume: civantaRound(baseline.volume, 0),
   input_mode: generic._mode || null,
   uses_example: inputs._example === true,
   allocation_method: allocation?.method || 'none',
   allocation_context: allocation?.context || null,
   inputs: civantaInputs(inputs),
   filled_input_count: Object.values(inputs).filter(value => value !== '' && value != null).length,
   run_number_in_session: civantaRunCount,
   engine_version: CIVANTA_ENGINE_VERSION,
  });
 };

 window.addEventListener('civanta-stage-changed', () => {
  const key = stage + ':' + sel.id;
  if (key === civantaLastStage) return;
  civantaLastStage = key;
  civantaTrack('civanta_stage_viewed', {stage, stage_name: civantaStageNames[stage], has_result: !!baseline, ...civantaPathway()});
 });

 // Slider drags fire `input` continuously; `change` is the committed value.
 document.addEventListener('change', event => {
  const control = event.target;
  if (control.matches?.('[data-opt]')) {
   civantaTrack('civanta_optimization_lever_changed', {lever: control.dataset.opt, value: Number(control.value), source: 'slider', ...civantaPathway(), ...civantaScenario()});
  } else if (control.id === 'ciTarget') {
   civantaTrack('civanta_optimization_target_set', {target_ci: Number.isFinite(optimizationTarget) ? optimizationTarget : null, ...civantaPathway(), ...civantaScenario()});
  }
 });

 // Capture phase sees intent before the workspace handlers re-render the controls.
 document.addEventListener('click', event => {
  const target = event.target.closest?.('button, a, [role="tab"], [data-curve-lever]');
  if (!target || target.disabled) return;
  const program = {estimate: 'lcfs', rinRun: 'rin', z45Run: '45z'}[target.id];
  if (program) {
   civantaTrack('civanta_credit_estimate_run', {program, uses_example: $(program === '45z' ? 'z45Badge' : program + 'Badge')?.dataset.example === 'true', ...civantaPathway(), ...civantaScenario()});
  } else if (/^(lcfs|rin|z45)Example$/.test(target.id)) {
   civantaTrack('civanta_example_loaded', {kind: 'credit_' + target.id.replace('Example', ''), ...civantaPathway()});
  } else if (target.id === 'genericExample' || target.id === 'econExample') {
   civantaTrack('civanta_example_loaded', {kind: target.id === 'econExample' ? 'economics' : sel.id === 'rng-dairy' ? 'dairy' : 'generic', ...civantaPathway()});
  } else if (target.matches('#view3 [role="tab"]')) {
   civantaTrack('civanta_credit_tab_viewed', {tab: target.getAttribute('aria-controls'), ...civantaPathway()});
  } else if (target.matches('#view2 [role="tab"][data-pane]')) {
   civantaTrack('civanta_optimizer_tab_viewed', {tab: target.dataset.pane, ...civantaPathway()});
  } else if (target.matches('[data-apply-graph], [data-curve-lever]')) {
   const lever = target.dataset.applyGraph || target.dataset.curveLever;
   // Reported after the click handler has applied the lever.
   setTimeout(() => civantaTrack('civanta_optimization_lever_changed', {lever, value: optim[lever], source: target.dataset.applyGraph ? 'impact_action' : 'response_curve', ...civantaPathway(), ...civantaScenario()}));
  } else if (target.matches('.civanta-pro-upgrade')) {
   civantaTrack('civanta_pro_upgrade_clicked', {destination: target.getAttribute('href'), ...civantaPathway()});
  }
 }, true);
});
