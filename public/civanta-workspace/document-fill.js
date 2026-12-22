/**
 * "Fill from documents". The host page reads the documents and lets the member check the
 * values; this file opens it, and puts the chosen values in the form.
 *
 * To the host:   civanta-fill-open  {id, plantId, pathwayId, form, example}
 * From the host: civanta-fill-use   {id, values, sources}
 * To the host:   civanta-fill-done  {id, ok}
 */
(() => {
 const button = $('fillFromDocuments');
 const embedded = window.parent !== window;
 const fillable = ['volume','lhv','ng','kwh','upKm0','upMass0','feedRate'];
 // Dairy RNG and e-SAF have their own forms, with inputs that bills do not hold.
 const available = () => embedded && !!sel.id && sel.id !== 'rng-dairy' && !isEsaf({id: sel.id});
 let opened = null;

 const sync = () => { button.hidden = !available(); };
 window.addEventListener('civanta-stage-changed', sync);
 sync();

 button.onclick = () => {
  if (!available()) return;
  let plantId = '';
  try { plantId = sessionStorage.getItem('civanta-active-plant-v1') || ''; } catch {}
  opened = {id: Date.now(), form: generic, pathwayId: sel.id};
  const {_sources, ...form} = generic;
  window.parent.postMessage({type: 'civanta-fill-open', id: opened.id, plantId, pathwayId: sel.id,
   form: JSON.parse(JSON.stringify(form)), example: generic._example === true}, location.origin);
 };

 function use({id, values, sources}) {
  // Another plant, a reset or an example replaces the form object.
  if (!opened || opened.id !== id || opened.form !== generic || opened.pathwayId !== sel.id || stage !== 1) return false;
  for (const key of fillable) {
   if (!Number.isFinite(values?.[key])) continue;
   generic[key] = values[key];
   generic._sources = {...generic._sources, [key]: sources?.[key]};
  }
  // A leg shows its fields only once it has a mode; the records are truck deliveries.
  if ((Number.isFinite(values.upKm0) || Number.isFinite(values.upMass0)) && !generic.upMode0) generic.upMode0 = 1;
  markDirty();
  renderInputs();
  // Saves the plant, as typing in the form does.
  $('genericForm').dispatchEvent(new Event('change', {bubbles: true}));
  return true;
 }
 window.addEventListener('message', event => {
  if (!embedded || event.source !== window.parent || event.origin !== location.origin || event.data?.type !== 'civanta-fill-use') return;
  window.parent.postMessage({type: 'civanta-fill-done', id: event.data.id, ok: use(event.data)}, location.origin);
 });

 // A typed value no longer comes from the documents.
 $('genericFields').addEventListener('input', event => {
  const key = event.target.dataset.key;
  if (!key || !generic._sources?.[key]) return;
  delete generic._sources[key];
  event.target.closest('label')?.querySelector('.field-source')?.remove();
 });
})();
