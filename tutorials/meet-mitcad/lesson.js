"use strict";

const el = id => document.getElementById(id);
const cad = window.mitcad;
const near = (a, b, tolerance = 0.001) => Number.isFinite(a) && Math.abs(a - b) < tolerance;
const indexOf = id => steps.findIndex(step => step.id === id);
const stageStart = index => index < indexOf("browser") ? 0 : indexOf("browser");
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
let index = 0, revision = 0, device, phase = "welcome", hintTimer, demo, busyHint = false;
let pendingStep, nativeCompletion, skippedReason, soundContext;
const toolExits = new Set(["end-rectangle","end-width","end-tool"]);
const guardedPicks = new Set(["width-edge","select-center"]);
const undoHeight = "undo-premature-height";
const undoRectangle = "undo-misplaced-rectangle";
const speech = el("narration");
const recording = name => "data:audio/ogg;base64," + window.lessonRecordings[name];
el("welcome-audio").src = recording("welcome.ogg");
let clip = "", playbackRequest = 0;
let restarting = false;
const recovery = document.createElement("button");
recovery.className = "secondary";
recovery.textContent = "Restart this section";
recovery.hidden = true;
el("resume").after(recovery);

function panel(name) {
  for (const id of ["welcome", "task", "review", "complete"]) el(id).hidden = id !== name;
}
function status(text) { el("status").textContent = text; }
function clearHints() { clearTimeout(hintTimer); demo = null; }
function stopSpeech() {
  ++playbackRequest;
  speech.pause();
  clip = "";
  el("playback").hidden = true;
  el("audio-status").textContent = "";
}
function playNarration() {
  if (!clip || !el("sound").checked) return;
  const request = ++playbackRequest;
  if (speech.error) speech.load();
  if (speech.readyState >= 1 && speech.currentTime > 0) speech.currentTime = 0;
  el("audio-status").textContent = "";
  speech.play().then(() => {
    if (request === playbackRequest) console.log("mitcad:tutorial:audio playing " + clip);
  }).catch(error => {
    if (request !== playbackRequest) return;
    el("audio-status").textContent = "Audio could not start. Press Replay to try again.";
    console.log("mitcad:tutorial:audio failed " + clip + " " + error.name + " " + (speech.error?.message || error.message));
  });
}
function narrate(step, review) {
  stopSpeech();
  if (skippedReason) return;
  speak("audio/" + (review ? "" : "tasks/") + step.id + ".ogg", review ? "Replay explanation" : "Replay instruction");
}
function correction(undo = false) {
  const file = undo ? "undo.ogg" : "retry.ogg";
  if (clip === file && !speech.paused && !speech.ended) return;
  stopSpeech();
  speak(file,"Replay feedback");
}
function speak(file,label) {
  clip = file;
  speech.src = recording(clip);
  speech.load();
  el("replay").textContent = label;
  el("playback").hidden = !el("sound").checked;
  playNarration();
}
el("replay").onclick = playNarration;
function playCue(correct) {
  if (!el("sound").checked || !soundContext || soundContext.state !== "running") return;
  const notes = correct ? [523,659] : [220];
  notes.forEach((pitch, i) => {
    const tone = soundContext.createOscillator(), gain = soundContext.createGain();
    const start = soundContext.currentTime + i * .07;
    tone.frequency.value = pitch;
    gain.gain.setValueAtTime(.055, start);
    gain.gain.exponentialRampToValueAtTime(.001, start + .12);
    tone.connect(gain).connect(soundContext.destination);
    tone.start(start); tone.stop(start + .12);
  });
}
async function showHint() {
  if (phase !== "task" || !demo || busyHint) return;
  busyHint = true;
  try { await cad.demonstrate(demo); } catch { /* Step ended or was replaced. */ }
  finally { busyHint = false; }
}
function drawInstruction(text, keys) {
  el("instruction").textContent = text;
  el("keys").replaceChildren(...keys.map(key => {
    const cap = document.createElement("kbd");
    cap.textContent = key;
    return cap;
  }));
}
async function query(request) {
  for (let attempt = 0; ; attempt++) {
    try { return await cad.query(request); }
    catch (err) {
      if (attempt >= 4 || !/comput|busy|recomput/i.test(String(err))) throw err;
      await pause(220);
    }
  }
}
async function check(test) {
  if (!test) return "";
  if (["rectangle","width","square"].includes(test)) return RectangleDimensions.check(test,query);
  if (test === "cube" || test === "cut") {
    const [body, feature] = await Promise.all([query({query:"bodies"}),query({query:"feature",type:"extrude"})]);
    const expected = test === "cube" ? 27000 : 27000 - Math.PI * 25 * 30;
    if (feature.status !== "ok" || feature.suppressed || feature.rolled_back) return "The extrusion must finish successfully.";
    if (test === "cube" && (feature.operation !== "new_body" || !near(feature.extent?.distance,30))) return "Use New Body and a distance of 30 mm.";
    if (test === "cut" && (feature.operation !== "cut" || feature.extent?.type !== "through_all")) return "Use Cut with Extent set to All.";
    if (body.count !== 1 || body.solids !== 1 || !near(body.bodies[0]?.volume, expected, .05))
      return test === "cube" ? "Check the square profile and the 30 mm depth." : "Select only the disk and direct the cut into the cube.";
    return "";
  }
  const s = await query({query:"sketch"});
  const drives = (value, type) => s.dimensions.filter(d => !d.driven && (!type || d.type === type) && near(d.value,value));
  if (test === "side") return s.plane?.face && near(Math.abs(s.normal?.[1]),1) ? "" : "Choose the vertical face seen in Front View.";
  if (s.curves.circle !== 1 || !drives(10,"diameter").length ||
             !s.profiles.some(p => near(p.area, Math.PI * 25,.01))) {
    return "Check for one diameter-10 circle completely inside the face.";
  }
  if (!s.solved || s.error) return "The sketch solver reports a problem.";
  if (test !== "diameter" && !s.fully_constrained) return "The sketch can still move (" + s.dof + " degrees of freedom).";
  return "";
}
async function watchDimension(step, token) {
  while (token === revision && phase === "task") {
    await pause(800);
    if (token !== revision || phase !== "task") return;
    try {
      const problem = await check(step.test);
      if (!problem && token === revision && phase === "task") { await completeStep(); return; }
    } catch { /* The learner can also use Check to see a verification error. */ }
  }
}
// The sketch stays in "sketch" mode both before and after Esc. A completed
// native hold blocks new drawing clicks while letting MITCAD handle Esc.
async function keepSketchHold(step, token) {
  const state = await cad.state();
  if (state.mode !== "sketch") throw new Error("The sketch is closed. Restart this section to return to it.");
  if (token !== revision) return;
  if (state.guide?.holding) {
    pendingStep = state.guide.step.id;
  } else {
    pendingStep = "hold-"+step.id;
    await cad.startStep({id:pendingStep,text:step.text,target:{view:true},done:{mode:"sketch"},hold:true,navigation:false});
  }
  nativeCompletion = true;
}
async function watchSketchPick(step, token, previouslySelected) {
  let clearFirst = previouslySelected;
  while (token === revision && phase === "task") {
    await pause(160);
    if (token !== revision || phase !== "task") return;
    try {
      const state = await cad.state();
      if (token !== revision || phase !== "task") return;
      const picked = state.picked || [];
      if (clearFirst) {
        if (!picked.includes(step.done.pick)) clearFirst = false;
        continue;
      }
      if (picked.length === 1 && picked[0] === step.done.pick) {
        // Our native done condition guards drawing. This separate check is
        // the evidence that MITCAD actually made a selection after Esc.
        nativeCompletion = false;
        await completeStep();
        return;
      }
    } catch (err) {
      if (token === revision) retry("MITCAD could not read the selection. " + String(err));
      return;
    }
  }
}
async function extraDimension(token) {
  const sketch = await query({query:"sketch"});
  if (revision !== token || sketch.dimensions.length <= 1) return false;
  await guideUndo(undoHeight,"An extra dimension was added while selecting the side.","Use Undo to remove the extra dimension.");
  return true;
}
async function guideUndo(id, reason, instruction) {
  const token = ++revision;
  phase = "repair";
  clearHints(); stopSpeech();
  el("confirm").hidden = el("resume").hidden = true;
  recovery.hidden = false;
  status(reason + " " + instruction);
  correction(true);
  pendingStep = id;
  try {
    await cad.startStep({id,text:instruction,target:{command:"edit.undo"},
      done:{command:"edit.undo"},hold:true,navigation:false});
  } catch (err) {
    if (revision === token) retry("MITCAD could not start the Undo guide. " + String(err));
  }
}
async function watchHeightEdge(token) {
  while (phase === "task" && revision === token) {
    await pause(650);
    if (phase !== "task" || revision !== token) return;
    try { if (await extraDimension(token)) return; }
    catch (err) { if (phase === "repair") retry("The correction guide could not start. " + String(err)); }
  }
}
function retry(message, allowCheck = false) {
  phase = "retry";
  clearHints();
  status(message);
  el("confirm").hidden = true;
  el("resume").textContent = allowCheck ? "Check again" : "Show this step again";
  el("resume").hidden = false;
  recovery.hidden = false;
  el("resume").onclick = allowCheck ? () => completeStep() : () => show(index);
}
async function completeStep() {
  if (!["task","retry"].includes(phase)) return;
  const token = revision, step = steps[index];
  phase = "checking";
  el("confirm").hidden = el("resume").hidden = recovery.hidden = true;
  clearTimeout(hintTimer);
  try {
    if (step.id === "height-edge" && await extraDimension(token)) return;
    if (toolExits.has(step.id)) {
      const state = await cad.state();
      if (token !== revision) return;
      if (state.mode !== "sketch") {
        retry("The sketch has closed. Restart this section to return to it.",false);
        return;
      }
    }
    if (!["make-cube","commit-cut"].includes(step.id)) {
      const closed = await LessonRecovery.inspectPanel(step.id,{cad,check,query});
      if (token !== revision) return;
      if (closed) { closedPanel(closed); return; }
    }
    const problem = await check(step.test);
    if (token !== revision) return;
    if (problem) {
      playCue(false);
      if (step.id === "opposite-corner") {
        await guideUndo(undoRectangle,problem,"Use Undo to remove this rectangle and try its two corners again.");
      } else {
        retry(problem + " If you need to redraw, restart this section.",true);
        correction();
      }
      return;
    }
    phase = "observing";
    clearHints();
    if (!skippedReason) { playCue(true); narrate(step,true); }
    if (!nativeCompletion) {
      const {mode} = await cad.state();
      await cad.startStep({id:"review-"+step.id,text:"Look at the result before continuing.",target:{view:true},
        done:{mode},hold:true,navigation:false});
      if (token !== revision) return;
    }
    status(skippedReason || "Step complete. Take a moment to look at the result.");
    console.log("mitcad:tutorial:done " + step.id);
    let observed = 0, last = performance.now();
    while (observed < 3000 && token === revision) {
      await pause(100);
      const now = performance.now();
      if (!document.hidden) observed += Math.min(now-last,150);
      last = now;
    }
    if (token !== revision) return;
    await cad.place("centre");
    phase = "review";
    panel("review");
    el("review").querySelector(".eyebrow").textContent = skippedReason ? "Navigation options" : "Step complete";
    el("review-title").textContent = step.title;
    el("review-text").textContent = skippedReason || step.review;
    el("next").textContent = index + 1 === steps.length ? "Finish lesson" : "Continue";
    status("");
    el("review-title").focus();
  } catch (err) { if (token === revision) retry("MITCAD could not verify this step. " + String(err),true); }
}
function closedPanel(result) {
  ++revision;
  stopSpeech();
  retry(result.message);
  if (result.kind === "invalid" || result.kind === "reopen") correction();
  const button = el("resume");
  if (result.kind === "reopen") {
    button.textContent = "Return to Open Extrude";
    button.onclick = () => show(indexOf(result.open));
  } else if (result.kind === "committed") {
    button.textContent = "Review the verified result";
    button.onclick = async () => {
      if (phase !== "retry") return;
      index = indexOf(result.commit);
      nativeCompletion = false;
      await completeStep();
    };
  } else {
    button.textContent = "Check the current design";
    button.onclick = () => show(index);
  }
}
async function show(next) {
  const token = ++revision;
  try {
    clearHints(); stopSpeech();
    index = next;
    let step = steps[index];
    phase = "starting";
    recovery.textContent = "Restart this section";
    panel("task");
    el("resume").hidden = el("confirm").hidden = recovery.hidden = true;
    el("confirm").onclick = completeStep;
    skippedReason = "";
    status("");
    el("chapter").textContent = step.chapter;
    el("count").textContent = (index + 1) + " / " + steps.length;
    el("progress").max = steps.length; el("progress").value = index;
    el("heading").textContent = step.title;
    el("concept").textContent = "";
    drawInstruction(step.text, []);
    await cad.place(step.place || "left");
    await cad.setProgress({step:index+1,steps:steps.length});
    const panelApi = {cad,check,query,pause};
    const closed = await LessonRecovery.inspectPanel(step.id,panelApi);
    if (token !== revision) return;
    if (closed) { closedPanel(closed); return; }
    // MITCAD evaluates mode and open-panel conditions against current state.
    // When already satisfied, first give the learner time to locate the result.
    if (step.done?.mode || step.done?.started) {
      const state = await cad.state();
      if (step.done.mode && step.done.mode === state.mode) {
        const label = state.mode === "idle" ? "I found the finished profile" :
          step.id === "start-circle" ? "I found the front face" : "I found the planes";
        step = {...step,target:{view:true},confirmBefore:label};
      } else if (step.done.started && step.done.started === state.command) {
        step = {...step,target:{input:"distance"},confirmBefore:"I found Distance"};
      }
    }
    if (step.id === "fix-center" && !(await check("circle"))) {
      step = {...step,target:{view:"sketch_point"},done:null,button:"Center is constrained"};
    }
    const dimensionStep = step.id === "width" || step.id === "height";
    const watchForEdit = dimensionStep && Boolean(await check(step.test));
    const help = await LessonHints.prepare(cad,step,device);
    if (token !== revision) return;
    if (toolExits.has(step.id)) {
      // Keep the previous step's post-completion filter installed. Starting
      // an ordinary view guide here would re-enable the current sketch tool.
      await keepSketchHold(step,token);
      if (token !== revision) return;
      drawInstruction(help.instruction,help.keys);
      phase = "task";
      el("confirm").textContent = step.button;
      el("confirm").hidden = recovery.hidden = false;
      narrate(step,false);
      console.log("mitcad:tutorial:ready " + step.id);
      return;
    }
    // A typed dimension may have been committed with Enter during the previous guide.
    if (step.id === "place-circle" && !(await check(step.test))) {
      help.instruction = "MITCAD already placed the shape. Check its dimensions below.";
      help.keys = []; help.demo = null;
    }
    const guide = {id:step.id,text:help.instruction.slice(0,400),target:step.target,hold:true};
    if (step.id === "browser") {
      const bodies = await query({query:"bodies"});
      if (bodies.count !== 1) throw new Error("This exercise requires one cube. Restart this section to restore it.");
      guide.target = {browser:bodies.bodies[0].name || step.target.browser};
    }
    if (step.done && !step.confirmBefore && !help.unavailable) guide.done = step.done;
    let alreadySelected = false;
    if (guardedPicks.has(step.id)) {
      // A sketch-curve target alone still admits points from a running
      // drawing tool. There are no body vertices in the first sketch.
      // On the cube, a matching origin point trips the hold on the FIRST
      // point; it never counts as selection or completes the learner task.
      guide.done = {point:step.id === "width-edge" ? "body_vertex" : "origin"};
      alreadySelected = (await cad.state()).picked?.includes(step.done.pick) || false;
    }
    if (help.unavailable) skippedReason = help.instruction + " This exercise was skipped.";
    drawInstruction(help.instruction,help.keys);
    demo = help.demo;
    pendingStep = step.id;
    nativeCompletion = Boolean(guide.done);
    phase = "task"; // A chosen workspace or active tab may complete during startStep.
    try {
      // An immediate hold removes the native callout that covers the first
      // timeline features. Keep the observation and its confirmation in the pane.
      await cad.startStep(step.id === "timeline" ? {...guide,target:{view:true},done:{mode:"idle"}} : guide);
      if (step.id === "browser") void watchBodyRow(token,guide.target.browser);
    }
    catch (err) {
      if (!["workspaces","design"].includes(step.id) || !/selector|workspace/i.test(String(err))) throw err;
      delete guide.done;
      step = {...step,confirmBefore:null,button:step.confirmBefore || "I found the workspaces"};
      nativeCompletion = false;
      guide.target = {view:true};
      guide.text = "Find the workspace names in the title bar. Design contains the tools for building a part.";
      drawInstruction(guide.text,[]); demo = null;
      await cad.startStep(guide);
    }
    if (token !== revision || phase !== "task") return;
    if (!guide.done) {
      el("confirm").textContent = help.unavailable ? "Skip unbound gesture" : step.confirmBefore || step.button || "Continue";
      el("confirm").hidden = false;
      if (step.confirmBefore) el("confirm").onclick = async () => {
        if (phase !== "task" || revision !== token || el("confirm").hidden) return;
        el("confirm").hidden = true;
        const verification = {...guide,id:"verify-"+step.id,done:step.done,text:step.verifyText || guide.text};
        pendingStep = verification.id;
        nativeCompletion = true;
        if (step.verifyText) drawInstruction(step.verifyText,[]);
        try { await cad.startStep(verification); }
        catch (err) { if (revision === token) retry("MITCAD could not check this control. " + String(err)); }
      };
    }
    recovery.hidden = false;
    hintTimer = setTimeout(showHint,8000);
    narrate(step,false);
    if (watchForEdit) void watchDimension(step,token);
    if (step.id === "height-edge") {
      status("The line should highlight when selected. If a measurement follows the pointer, press Esc until it disappears, then select the line.");
      void watchHeightEdge(token);
    }
    void LessonRecovery.watchPanel(step.id,panelApi,() => token === revision && phase === "task",closedPanel);
    if (guardedPicks.has(step.id)) {
      if (alreadySelected) status("Clear the previous selection in empty space, then select the highlighted kind of geometry.");
      void watchSketchPick(step,token,alreadySelected);
    }
    console.log("mitcad:tutorial:ready " + step.id);
  } catch (err) { if (token === revision) retry("This guide could not start. " + String(err)); }
}
async function watchBodyRow(token,name) {
  while (revision === token && phase === "task") {
    try {
      const {guide} = await cad.state();
      if (revision !== token || phase !== "task") return;
      const visible = guide?.target?.width > 0 && guide.target.height > 0;
      status(visible ? "Select " + name + " in the Browser." : "Reveal " + name + " in the Browser: open its component and Bodies folder, or scroll the tree.");
    } catch { return; }
    await pause(300);
  }
}
function eventReceived(event) {
  if (phase === "repair" && event.step === undoRectangle && event.event === "step_done") {
    void show(indexOf("rectangle"));
    return;
  }
  if (phase === "repair" && event.step === undoHeight && event.event === "step_done") {
    void show(indexOf("end-width"));
    return;
  }
  if (phase !== "task" || event.step !== pendingStep) return;
  const id = steps[index].id;
  if (toolExits.has(id)) {
    if (event.event === "held" || event.event === "refused") {
      status("That input was held. With the sketch focused, press Esc to put down the tool.");
      correction();
    }
    return;
  }
  if (guardedPicks.has(id) && ["mismatch","step_done"].includes(event.event)) {
    correction();
    if (event.event === "step_done") retry("The drawing tool was still active. With the sketch focused, press Esc to cancel the point and again if needed to end the tool. Then show this selection step again.");
    else status("The drawing tool is still active. Press Esc in the sketch, then select the requested geometry.");
    return;
  }
  if (event.event === "step_done") {
    if (!nativeCompletion) return;
    if (steps[index].confirmAfter) {
      el("confirm").textContent = steps[index].confirmAfter;
      el("confirm").hidden = false;
      demo = null;
      status("MITCAD recognizes the value. Confirm it when you’re ready.");
    } else void completeStep();
  }
  else if (event.event === "step_left" && event.reason === "escape") {
    retry("Guide paused. Show this step again when you are ready.");
  }
  else if (["refused","held","mismatch"].includes(event.event)) {
    status("Try the highlighted action. " + el("instruction").textContent);
    correction(); void showHint();
  }
}
async function checkpoint(start) {
  return LessonRecovery.checkpoint(start,{cad,check,query,pause});
}
recovery.onclick = async () => {
  if (restarting) return;
  if (phase !== "restart-confirm") {
    if (phase === "preparing-restart") return;
    phase = "preparing-restart"; ++revision; clearHints(); stopSpeech();
    el("confirm").hidden = true;
    try {
      const state = await cad.state();
      if (!state.guide?.holding)
        await cad.startStep({id:"restart-confirm",text:"Choose whether to reopen the practice copy.",
          target:{view:true},done:{mode:state.mode},hold:true,navigation:false});
    } catch (err) { retry("MITCAD could not pause this step. " + String(err)); return; }
    phase = "restart-confirm";
    el("resume").hidden = false; el("resume").textContent = "Keep working"; el("resume").onclick = () => show(index);
    status(index < indexOf("browser") ? "Restart with an empty practice design?" : "Restart from a fully defined practice cube?");
    recovery.textContent = "Open practice copy";
    return;
  }
  restarting = true; recovery.disabled = true; el("resume").hidden = true;
  try { const start = stageStart(index); await checkpoint(start); await show(start); }
  catch (err) { retry(String(err)); }
  finally { restarting = false; recovery.disabled = false; recovery.textContent = "Restart this section"; }
};
el("confirm").onclick = completeStep;
el("next").onclick = async () => {
  if (phase !== "review") return;
  phase = "advancing";
  stopSpeech();
  if (index + 1 < steps.length) { await show(index+1); return; }
  try {
    await cad.setProgress({done:true}); await cad.endStep();
    phase = "complete"; panel("complete"); el("finish-title").focus();
  } catch (err) { phase = "review"; status(String(err)); }
};
el("leave").onclick = () => cad.call("show_tutorials").catch(err => status(String(err)));
el("sound").onchange = () => {
  const enabled = el("sound").checked;
  el("welcome-audio").muted = !enabled;
  el("playback").hidden = !enabled || !clip;
  if (enabled) playNarration();
  else {
    ++playbackRequest;
    speech.pause();
    el("welcome-audio").pause();
    el("audio-status").textContent = "";
  }
};
async function begin(selected) {
  if (phase !== "welcome") return;
  phase = "beginning"; device = selected; el("welcome-audio").pause();
  try {
    if (window.AudioContext) { soundContext ??= new AudioContext(); await soundContext.resume().catch(() => {}); }
    const state = await cad.state();
    const saved = state.progress;
    if (saved?.state === "in_progress" && [41,steps.length].includes(saved.steps) && saved.step > 1) {
      let n = saved.step-1;
      // 0.2.0 taught in-tool rectangle dimensions at positions 9–11.
      if (saved.steps === 41 && n >= 8) n = n < 11 ? indexOf("start-square") : n - 11 + indexOf("finish-square");
      n = Math.min(n,steps.length-1);
      if (state.mode === "idle" && !(await check("cut").catch(() => "incomplete"))) { await show(indexOf("home")); return; }
      if (n >= indexOf("browser")) {
        if (n > indexOf("start-circle") || state.mode !== "idle" || await check("cube").catch(() => "incomplete")) await checkpoint(indexOf("browser"));
        await show(n <= indexOf("start-circle") ? n : indexOf("front")); return;
      }
      if (n >= indexOf("start-square")) await checkpoint(0);
      await show(n >= indexOf("start-square") ? indexOf("start-square") : n); return;
    }
    await show(0);
  } catch (err) { phase = "welcome"; panel("welcome"); status("Could not open the lesson. " + String(err)); }
}
if (cad) {
  cad.on("*",eventReceived);
  cad.place("centre").catch(err => status(String(err)));
  for (const name of ["mouse","trackpad"]) el("start-"+name).onclick = () => begin(name);
} else {
  el("start-mouse").disabled = el("start-trackpad").disabled = true;
  status("Open this lesson from the Tutorials page in MITCAD.");
}
