"use strict";

const el = id => document.getElementById(id);
const cad = window.mitcad;
const near = (a, b, tolerance = 0.001) => Number.isFinite(a) && Math.abs(a - b) < tolerance;
const indexOf = id => steps.findIndex(step => step.id === id);
const stageStart = index => index < indexOf("browser") ? 0 : indexOf("browser");
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
let index = 0, revision = 0, device, phase = "welcome", hintTimer, demo, busyHint = false;
let pendingStep, nativeCompletion, skippedReason, soundContext;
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
  clip = "audio/" + (review ? "" : "tasks/") + step.id + ".ogg";
  speech.src = recording(clip);
  speech.load();
  el("replay").textContent = review ? "Replay explanation" : "Replay instruction";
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
    const problem = await check(step.test);
    if (token !== revision) return;
    if (problem) { playCue(false); retry(problem + " If you need to redraw, restart this section.",true); return; }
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
    // A typed dimension may have been committed with Enter during the previous guide.
    if (step.id === "place-circle" && !(await check(step.test))) {
      help.instruction = "MITCAD already placed the shape. Check its dimensions below.";
      help.keys = []; help.demo = null;
    }
    const guide = {id:step.id,text:help.instruction.slice(0,400),target:step.target,hold:true};
    if (step.done && !step.confirmBefore && !help.unavailable) guide.done = step.done;
    if (help.unavailable) skippedReason = help.instruction + " This exercise was skipped.";
    drawInstruction(help.instruction,help.keys);
    demo = help.demo;
    pendingStep = step.id;
    nativeCompletion = Boolean(guide.done);
    phase = "task"; // A chosen workspace or active tab may complete during startStep.
    try { await cad.startStep(guide); }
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
    console.log("mitcad:tutorial:ready " + step.id);
  } catch (err) { if (token === revision) retry("This guide could not start. " + String(err)); }
}
function eventReceived(event) {
  if (phase !== "task" || event.step !== pendingStep) return;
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
    if (["end-tool","end-rectangle","end-width"].includes(pendingStep)) void completeStep();
    else retry("Guide paused. Show this step again when you are ready.");
  }
  else if (["refused","held","mismatch"].includes(event.event)) {
    status("Try the highlighted action. " + el("instruction").textContent);
    playCue(false); void showHint();
  }
}
async function checkpoint(start) {
  const path = start ? "designs/cube.mitcad" : "designs/blank.mitcad";
  await cad.endStep();
  await cad.openDesign(path);
  // openDesign is queued; a user may still be answering MITCAD's save prompt.
  for (let i = 0; i < 90; i++) {
    await pause(400);
    const state = await cad.state();
    if (state.mode !== "idle" || !state.design.toLowerCase().startsWith(start ? "cube" : "blank")) continue;
    if (start ? !(await check("cube")) : (await query({query:"bodies"})).count === 0) return;
  }
  throw new Error("The practice copy did not open. Finish the MITCAD save dialog and try again.");
}
recovery.onclick = async () => {
  if (restarting) return;
  if (phase !== "restart-confirm") {
    phase = "restart-confirm"; ++revision; clearHints();
    el("confirm").hidden = true;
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
