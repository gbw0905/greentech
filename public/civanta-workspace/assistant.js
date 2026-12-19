(() => {
  const params = new URLSearchParams(location.search);
  if (params.get("audit") === "1" || params.get("profileExport") === "1") return;

  const panel = document.getElementById("civantaAssistant");
  const toggles = [...document.querySelectorAll("[data-assistant-toggle]")];
  const content = document.querySelector(".civanta-stage-content");
  const buttons = document.getElementById("assistantOptions");
  const messages = document.getElementById("assistantMessages");
  const form = document.getElementById("assistantForm");
  const question = document.getElementById("assistantQuestion");
  const composerStatus = document.getElementById("assistantComposerStatus");
  const metric = document.getElementById("assistantBaseline");
  const metricValue = document.getElementById("assistantBaselineValue");
  const wide = matchMedia("(min-width: 1100px)");
  const stages = [
    [],
    ["Check inputs", "Explain my CI", "Calculation trace"],
    ["Compare scenarios", "Review CI target"],
    ["Check estimate inputs", "Review program method"],
  ];

  const ci = value => `${fmt(value, 2)} g CO₂e/MJ`;
  const answer = (text, from) => ({ text, from });
  const currentProgram = () => document.querySelector("#view3 .credit-tabs [aria-selected='true']").textContent.trim();

  function missingFields() {
    const form = document.querySelector("#view1 :is(#genericForm, #dairyForm):not(.hide)");
    return [...(form?.querySelectorAll("[data-key][aria-required='true']") || [])]
      .filter(field => !field.disabled && field.getClientRects().length)
      .filter(field => !field.value.trim() || !field.validity.valid)
      .map(field => field.labels?.[0]?.querySelector(".label")?.textContent.trim().replace(/\s*\*$/, "") || "Required field");
  }

  // Snapshot of what the user sees, sent with AI questions so answers use their actual numbers.
  function calculationContext() {
    const finite = Number.isFinite;
    const result = stage === 2 && baseline ? scenario(optim) : null;
    return {
      stage: ["", "inventory", "optimization", "credits"][stage],
      pathway: (baseline?.path?.name || CATALOG.find(item => item.id === sel.id)?.name || "").slice(0, 200),
      baseline: baseline && finite(baseline.ci) ? {
        ci: baseline.ci,
        parts: Object.fromEntries(Object.entries(baseline.parts)
          .filter(([, value]) => finite(value)).slice(0, 40)
          .map(([key, value]) => [key.slice(0, 120), value])),
      } : null,
      scenario: result && finite(result.ci)
        ? { ci: result.ci, target: finite(optimizationTarget) ? optimizationTarget : null } : null,
      program: stage === 3 ? currentProgram().slice(0, 200) : null,
      missingFields: stage === 1 ? missingFields().slice(0, 20).map(name => name.slice(0, 200)) : [],
    };
  }

  function inventoryAnswer(action) {
    if (action === 2) {
      const lines = baseline && Object.entries(baseline.parts)
        .filter(([, value]) => Number.isFinite(value))
        .map(([label, value]) => `${label}: ${ci(value)}`);
      return answer(
        lines ? [...lines, `Baseline CI: ${ci(baseline.ci)}`].join("\n")
          : "Run CI Calculation to see the contribution of each lifecycle stage.",
        "Lifecycle assessment results",
      );
    }
    if (action === 1) {
      if (!baseline) return answer("Run CI Calculation to see the baseline and its main contributors.", "CIVanta calculator");
      const largest = Object.entries(baseline.parts)
        .filter(([, value]) => Number.isFinite(value))
        .sort(([, a], [, b]) => Math.abs(b) - Math.abs(a))[0];
      const driver = largest && `\nLargest contribution by magnitude: ${largest[0]} (${ci(largest[1])}).`;
      return answer(`Baseline CI is ${ci(baseline.ci)}.${driver || ""}`, "Lifecycle assessment results");
    }
    const missing = missingFields();
    if (missing.length) {
      const names = missing.slice(0, 3);
      const more = missing.length > 3 ? ` and ${missing.length - 3} more` : "";
      return answer(`Review ${names.join(", ")}${more}. Check the units shown beside each field.`, "Current inventory section");
    }
    return answer("Check the units and source for each value in this section. Run CI Calculation for full inventory validation.", "Current inventory section");
  }

  function optimizationAnswer(action) {
    if (!baseline) return answer("Run the baseline CI first to compare a scenario.", "CIVanta scenario results");
    const result = scenario(optim);
    if (action === 1) {
      if (!Number.isFinite(optimizationTarget)) {
        return answer("Enter a CI target to see how the current scenario compares.", "Optimization Studio · CI target");
      }
      const gap = result.ci - optimizationTarget;
      return answer(
        `The scenario is ${gap === 0 ? "at the target" : `${ci(Math.abs(gap))} ${gap < 0 ? "below" : "above"} the target`}.`,
        "Optimization Studio · CI target",
      );
    }
    return answer(
      `Baseline: ${ci(baseline.ci)}. Scenario: ${ci(result.ci)}.\nChange from baseline: ${ci(result.ci - baseline.ci)}.`,
      "Lifecycle contribution comparison",
    );
  }

  function creditAnswer(action) {
    const program = currentProgram();
    const form = document.getElementById(creditTab);
    if (action === 1) {
      return answer(form.querySelector(".prog-foot")?.textContent.trim() ||
        "Review the requirements and supporting evidence shown in the selected program.", program);
    }
    const inputs = [...form.querySelectorAll(".prog-fields :is(input, select)")]
      .filter(field => !field.disabled && field.getClientRects().length);
    if (!inputs.length) {
      return answer("CIVanta has no estimate available for this program and selected pathway.", program);
    }
    const missing = inputs.filter(field => !field.value.trim() || !field.validity.valid).length;
    const confirmations = [...form.querySelectorAll(".prog-check input[type='checkbox']")]
      .filter(field => field.getClientRects().length && !field.checked).length;
    return answer(
      `Scenario CI is available.\n${missing ? `${missing} estimate input${missing === 1 ? "" : "s"} to review.` : "Estimate fields are filled."}\n${confirmations ? `${confirmations} confirmation${confirmations === 1 ? "" : "s"} pending.` : "Review program eligibility before relying on an estimate."}`,
      program,
    );
  }

  const glossary = [
    [/fugitive|ফিউজিটিভ|ফিউগিটিভ|ফুগিটিভ/i, "Fugitive emissions are gases that escape equipment unintentionally, such as methane leaking from a valve."],
    [/feedstock|ফিডস্টক/i, "Feedstock is the raw material used to make a fuel. Used cooking oil is one example."],
    [/emissions? factor|grid factor|freight factor|ইমিশন ফ্যাক্টর/i, "An emission factor tells you how much pollution is linked to one unit of an activity. For electricity, a grid factor gives grams of CO₂ equivalent per kilowatt-hour."],
    [/co.?product|allocation|অ্যালোকেশন/i, "Co-product allocation splits emissions between the main fuel and other products made by the same process, using the method selected in the inventory."],
    [/co[₂2]e|carbon dioxide equivalent/i, "CO₂e means carbon dioxide equivalent. It puts different greenhouse gases on one scale so their climate effects can be added."],
    [/\bci\b|carbon intensity|কার্বন ইনটেনসিটি/i, "Carbon intensity is the amount of greenhouse gas pollution per unit of fuel energy. CIVanta reports grams of CO₂ equivalent per megajoule."],
    [/baseline|বেজলাইন|বেসলাইন/i, "The baseline is the starting calculation from the current inventory. CIVanta compares proposed changes against that result."],
    [/scenario|সিনারিও/i, "A scenario is a trial set of changes. You can compare its simulated CI against the baseline."],
    [/sensitivity|uncertainty|সেন্সিটিভিটি/i, "Sensitivity shows how much the result changes when an input or assumption changes."],
    [/\blcfs\b/i, "LCFS stands for Low Carbon Fuel Standard. The California LCFS tab estimates potential credits using the program inputs you enter."],
    [/\brins?\b/i, "RIN stands for Renewable Identification Number. RINs are used to track renewable fuel under the U.S. Renewable Fuel Standard."],
    [/\b45z\b/i, "45Z is the U.S. Clean Fuel Production Credit. CIVanta's 45Z tab uses separate emissions rates and qualification inputs."],
  ];
  const getAnswer = [null, inventoryAnswer, optimizationAnswer, creditAnswer];
  let activeStage = -1;
  let following = wide.matches;

  function addMessage(sender, result) {
    const bubble = document.createElement("div");
    bubble.className = "assistant-message";
    bubble.dataset.sender = sender;
    const label = document.createElement("span");
    label.className = "sr-only";
    label.textContent = sender + ": ";
    const text = document.createElement("p");
    text.textContent = result.text;
    bubble.append(label, text);
    if (result.from) {
      const source = document.createElement("small");
      source.textContent = result.from;
      bubble.append(source);
    }
    if (result.apply) {
      const apply = document.createElement("button");
      apply.type = "button";
      apply.className = "secondary";
      apply.textContent = "Apply conversion";
      apply.addEventListener("click", () => {
        const applied = result.apply();
        apply.disabled = true;
        apply.textContent = applied ? "Applied" : "Expired";
        addMessage("CIVanta", answer(applied
          ? "Distance updated. Run CI Calculation to refresh your result."
          : "The field changed or is no longer visible. Ask for the conversion again."));
      });
      bubble.append(apply);
    }
    messages.append(bubble);
    messages.scrollTop = messages.scrollHeight;
    return bubble;
  }

  function distanceProposal(text) {
    const match = text.match(/^(?:set\s+)?leg\s+([1-6])\s+distance\s+(?:to\s+)?(\d+(?:\.\d+)?)\s*(mi|miles?|km)[.!]?$/i);
    if (!match || stage !== 1) return null;
    const leg = Number(match[1]);
    const field = content.querySelector(`#view1 [data-key="upKm${leg - 1}"]`);
    const amount = Number(match[2]);
    const kilometers = Number((amount * (/^mi/i.test(match[3]) ? 1.609344 : 1)).toFixed(6));
    if (!Number.isFinite(kilometers) || !field?.getClientRects().length || field.disabled) {
      return answer("Open Feedstock transport and make sure that leg is visible. Then ask again.");
    }
    const original = field.value;
    return {
      text: `Set leg ${leg} distance to ${kilometers} km?`,
      apply() {
        if (stage !== 1 || field.disabled || !field.getClientRects().length || field.value !== original) return false;
        field.value = String(kilometers);
        field.dispatchEvent(new Event("input", { bubbles: true }));
        return true;
      },
    };
  }

  // Suggestion buttons and distance commands are answered locally: exact numbers and reviewable edits.
  function instantAnswer(text) {
    const suggestion = stages[stage].findIndex(label => label.toLowerCase() === text.toLowerCase());
    if (suggestion >= 0) return getAnswer[stage](suggestion);
    return distanceProposal(text);
  }

  // Built-in answers, also the fallback when the AI assistant is unavailable.
  function respond(text) {
    const instant = instantAnswer(text);
    if (instant) return instant;
    if (/calculation trace|breakdown|অবদান/i.test(text)) return inventoryAnswer(2);
    if (/explain my ci|my baseline|আমার সিআই/i.test(text)) return inventoryAnswer(1);
    const meaning = glossary.find(([term]) => term.test(text));
    if (meaning) return answer(meaning[1]);
    if (/fix|correct|unit|ঠিক কর/i.test(text)) {
      return answer("Tell me the field and the value you measured. To convert a transport distance, try “Set leg 1 distance to 10 miles”. You can review the change before applying it.");
    }
    if (/check|missing|চেক/i.test(text)) return getAnswer[stage](0);
    if (stage === 2 && /target|compare/i.test(text)) return optimizationAnswer(/target/i.test(text) ? 1 : 0);
    if (stage === 3 && /estimate|method|eligib/i.test(text)) return creditAnswer(/method/i.test(text) ? 1 : 0);
    return answer("I can explain CIVanta terms such as feedstock, emission factor, and fugitive emissions, or help check the current calculation. Which term or field should we look at?");
  }

  const history = [];
  const send = form.querySelector(".assistant-send");
  let busy = false;
  let conversation = 0;

  async function askAssistant(text) {
    const response = await fetch("/api/civanta-assistant", {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: text, history, context: calculationContext() }),
      signal: AbortSignal.timeout(35000),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok || typeof body.answer !== "string") {
      throw Object.assign(new Error(body.error || ""), { status: response.status });
    }
    return body.answer;
  }

  async function submit(text) {
    addMessage("You", { text });
    const instant = instantAnswer(text);
    if (instant) {
      addMessage("CIVanta", instant);
      return;
    }
    const turn = conversation;
    busy = true;
    send.disabled = true;
    const pending = addMessage("CIVanta", answer("Thinking…"));
    pending.setAttribute("aria-busy", "true");
    let result;
    try {
      const reply = await askAssistant(text);
      history.push({ question: text, answer: reply.slice(0, 2000) });
      if (history.length > 4) history.shift();
      result = answer(reply, "CIVanta Assistant · AI-generated, check against your inputs");
    } catch (error) {
      result = respond(text);
      if (turn === conversation) {
        composerStatus.textContent = error.status === 401
          ? "Sign in with CIVanta Pro to get AI answers. Showing a built-in answer."
          : error.status === 403 ? "AI answers are a CIVanta Pro feature. Showing a built-in answer."
          : error.status === 429 ? error.message
          : "The AI assistant is unavailable. Showing a built-in answer.";
      }
    } finally {
      busy = false;
      send.disabled = false;
    }
    if (turn !== conversation) return;
    pending.remove();
    addMessage("CIVanta", result);
  }

  function sync() {
    const available = stage > 0 && !document.body.classList.contains("plant-list-open");
    panel.hidden = !available || !(wide.matches || following);
    for (const toggle of toggles) {
      toggle.hidden = !available;
      toggle.setAttribute("aria-expanded", String(!panel.hidden));
    }
    const atLatestMessage = messages.scrollHeight - messages.scrollTop - messages.clientHeight < 8;
    metric.hidden = !baseline;
    if (baseline) {
      const value = fmt(baseline.ci, 2);
      if (metricValue.textContent !== value) metricValue.textContent = value;
    }
    if (atLatestMessage && !panel.hidden) messages.scrollTop = messages.scrollHeight;
    if (activeStage === stage) return;
    activeStage = stage;
    buttons.replaceChildren(...stages[stage].map(label => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.addEventListener("click", () => {
        question.value = label;
        composerStatus.textContent = "";
        question.focus({ preventScroll: true });
        question.setSelectionRange(label.length, label.length);
      });
      return button;
    }));
  }

  let manualToggle = false;
  function togglePanel() {
    if (wide.matches) {
      question.focus();
      return;
    }
    manualToggle = true;
    following = panel.hidden;
    sync();
    if (following) question.focus({ preventScroll: wide.matches });
    else toggles.find(toggle => toggle.getClientRects().length)?.focus({ preventScroll: true });
  }

  toggles.forEach(toggle => toggle.addEventListener("click", togglePanel));
  document.getElementById("assistantClose").addEventListener("click", togglePanel);
  panel.addEventListener("keydown", event => { if (event.key === "Escape" && !wide.matches) togglePanel(); });
  const macKeyboard = /mac/i.test(navigator.platform);
  async function pasteWithControl() {
    const draft = question.value;
    const start = question.selectionStart;
    const end = question.selectionEnd;
    try {
      const text = await navigator.clipboard.readText();
      if (document.activeElement !== question || question.value !== draft) return;
      if (!text) {
        composerStatus.textContent = "The clipboard has no text.";
        return;
      }
      const room = question.maxLength - question.value.length + end - start;
      question.setRangeText(text.slice(0, Math.max(0, room)), start, end, "end");
      composerStatus.textContent = text.length > room ? "Messages can be up to 1,000 characters." : "";
    } catch {
      composerStatus.textContent = "Use ⌘V to paste on Mac.";
    }
  }
  question.addEventListener("input", () => { composerStatus.textContent = ""; });
  question.addEventListener("keydown", event => {
    if (macKeyboard && event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey &&
        !event.isComposing && event.key.toLowerCase() === "v") {
      event.preventDefault();
      if (!event.repeat) void pasteWithControl();
      return;
    }
    if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    form.requestSubmit();
  });
  form.addEventListener("submit", event => {
    event.preventDefault();
    const text = question.value.trim();
    if (!text || panel.hidden || busy) return;
    void submit(text);
    question.value = "";
    composerStatus.textContent = "";
  });
  document.getElementById("backToPlants").addEventListener("click", () => {
    conversation++;
    history.length = 0;
    messages.replaceChildren();
    question.value = "";
    composerStatus.textContent = "";
    sync();
  });
  wide.addEventListener("change", () => {
    if (manualToggle) return;
    following = wide.matches;
    sync();
  });
  window.addEventListener("civanta-stage-changed", sync);

  let updateFrame = 0;
  for (const event of ["click", "input", "change"]) {
    content.addEventListener(event, () => {
      if (updateFrame) return;
      updateFrame = requestAnimationFrame(() => {
        updateFrame = 0;
        sync();
      });
    });
  }
  sync();
})();
