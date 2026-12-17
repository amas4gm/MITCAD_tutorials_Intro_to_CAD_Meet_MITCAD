"use strict";

(() => {
  const course = window.TutorialCourse;
  const steps = course.steps;
  const el = id => document.getElementById(id);
  const cad = window.mitcad;
  const indexOf = id => steps.findIndex(step => step.id === id);
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
  let index = 0, revision = 0, device, phase = "welcome", hintTimer, demo, busyHint = false;
  let pendingStep, nativeCompletion, skippedReason, soundContext, repairNext, repairView, resumeRepair;
  const picked = new Map(); // pick step id -> the exact entity it asked for
  const speech = el("narration");
  const recording = name => window.lessonRecordings?.[name];
  if (recording("welcome.ogg")) el("welcome-audio").src = "data:audio/ogg;base64," + recording("welcome.ogg");
  let clip = "", playbackRequest = 0;
  let restarting = false;
  const recovery = document.createElement("button");
  recovery.className = "secondary";
  recovery.textContent = "Restart this section";
  recovery.hidden = true;
  el("resume").after(recovery);
  el("find-start").onclick = () => {
    el("start-mouse").scrollIntoView({block:"center"});
    el("start-mouse").focus({preventScroll:true});
  };
  // Small panes can hide every action under the task. Do not assume a
  // learner knows which pane to scroll, or how to use a wheel.
  const more = el("more-task");
  function updateScrollControl() {
    const page = document.scrollingElement;
    if (!page) return;
    const end = page.scrollHeight - page.clientHeight;
    more.hidden = el("task").hidden || end <= 2;
    const text = page.scrollTop >= end - 2 ? "Top ↑" : "More ↓";
    if (more.textContent !== text) more.textContent = text;
  }
  more.onclick = () => {
    const page = document.scrollingElement;
    if (!page) return;
    page.scrollTop = page.scrollTop >= page.scrollHeight - page.clientHeight - 2
      ? 0 : Math.min(page.scrollHeight-page.clientHeight,page.scrollTop + Math.max(1,page.clientHeight * .75));
    updateScrollControl();
  };
  if (window.ResizeObserver) {
    // Changing the button can change the height we are observing. Make
    // that change outside the observer's current layout pass.
    new ResizeObserver(() => requestAnimationFrame(updateScrollControl)).observe(document.body);
    window.addEventListener("resize",updateScrollControl);
    window.addEventListener("scroll",updateScrollControl,{passive:true});
  }

  function panel(name) {
    for (const id of ["welcome", "task", "review", "complete"]) el(id).hidden = id !== name;
    updateScrollControl();
  }
  // Lesson text marks glossary words (runtime/glossary.js) where available.
  function fillText(element, text) {
    if (window.LessonGlossary) window.LessonGlossary.fill(element,text); else element.textContent = text;
  }
  function status(text, reveal = false) {
    const box = el("status");
    if (box.textContent === text) return;
    box.textContent = text;
    // At 800 px high the correction and its button may both be below the fold.
    if (text && reveal) box.scrollIntoView?.({block:"nearest"});
  }
  // Every step with an input demonstration offers it on demand as well.
  function setDemo(value) { demo = value || null; el("show-input").hidden = !demo; }
  function clearHints() { clearTimeout(hintTimer); setDemo(null); }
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
    speak("audio/" + (review ? "" : "tasks/") + step.id + ".ogg", review || !step.review ? "Replay explanation" : "Replay instruction");
  }
  function correction(undo = false) {
    const file = undo ? "undo.ogg" : "retry.ogg";
    if (clip === file && !speech.paused && !speech.ended) return;
    stopSpeech();
    speak(file,"Replay feedback");
  }
  function speak(file,label) {
    const data = recording(file);
    if (!data) return;
    clip = file;
    speech.src = "data:audio/ogg;base64," + data;
    speech.load();
    el("replay").setAttribute("aria-label",label);
    el("replay").setAttribute("data-hint",label);
    el("playback").hidden = !el("sound").checked;
    playNarration();
  }
  el("replay").onclick = playNarration;
  el("show-input").onclick = () => { clearTimeout(hintTimer); void showHint(); };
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
    fillText(el("instruction"),text);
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
        if (attempt >= 4 || !/comput|busy|recomput|too many calls/i.test(String(err))) throw err;
        await pause(220);
      }
    }
  }
  async function check(test) {
    if (!test) return "";
    if (!course.check) throw new Error("No model validator was provided for " + test);
    return course.check(test, {cad,query,pause});
  }
  const panelApi = {cad,check,query,pause,indexOf,steps};
  const baseline = new Map();
  const navigationPause = {duration:4000, navigation:true};
  // MITCAD refuses a whole step that allows a command it doesn't have, so
  // keep only the edit commands this MITCAD knows (shortcut() rejects others).
  let valueEdits;
  function knownEdits() {
    return valueEdits ??= Promise.all(["edit.undo","edit.redo","sketch.delete"].map(id =>
      Promise.resolve(cad.shortcut ? cad.shortcut(id) : cad.call("shortcut",{command:id})).then(() => id,() => null)))
      .then(ids => ids.filter(Boolean));
  }
  // A value step completes as soon as the value is right. A different problem
  // than the one the step started with (a wrong number entered: Enter closes
  // the box) is shown at once, since the instruction no longer applies.
  async function watchDimension(step, token, first) {
    while (token === revision && phase === "task") {
      await pause(800);
      if (token !== revision || phase !== "task") return;
      try {
        const problem = await check(step.test);
        if (token !== revision || phase !== "task") return;
        if (!problem) { await completeStep(); return; }
        if (problem !== first && el("status").textContent !== problem) status(problem,true);
      } catch { /* The learner can also use Check to see a verification error. */ }
    }
  }
  // The sketch stays in "sketch" mode both before and after Esc. A completed
  // native hold blocks new drawing clicks while letting MITCAD handle Esc.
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
  async function prematureEdit(step, token) {
    const problem = await step.undoUnexpected.detect(panelApi);
    if (!problem || token !== revision) return false;
    await guideUndo(step.undoUnexpected, problem);
    return true;
  }
  async function guideUndo(undo, reason) {
    return guideRepair(undo,reason,{command:"edit.undo"},{command:"edit.undo"});
  }
  // A pending point has no undo record. Wait for the drawing tool to
  // actually end before asking for a fresh point. Undo would remove the sketch.
  async function cancelInput(repair, reason) {
    return guideRepair(repair,reason,{view:true},{tool_entered:"selection"});
  }
  async function guideRepair(repair, reason, target, done) {
    const token = ++revision;
    phase = "repair";
    clearHints(); stopSpeech();
    el("repeat-input").hidden = el("confirm").hidden = el("resume").hidden = true;
    recovery.hidden = !course.restart;
    const isView = Boolean(target.command?.startsWith("view."));
    let instruction = repair.instruction;
    if (isView) {
      try { instruction = (await LessonHints.prepare(cad,{target,text:instruction},device)).instruction; }
      catch { /* Command search still works without a shortcut. */ }
      if (token !== revision) return;
    }
    status(reason + " " + instruction,true);
    correction(target.command === "edit.undo");
    pendingStep = repair.id;
    repairNext = repair.returnTo;
    repairView = repair.view;
    resumeRepair = () => {
      if (token === revision && phase === "repair-paused") return guideRepair(repair,reason,target,done);
    };
    try {
      await cad.startStep({id:repair.id,text:instruction,target,done,hold:true,navigation:isView});
    } catch (err) {
      if (revision === token) retry("MITCAD could not start the repair. " + String(err));
    }
  }
  async function watchUnexpectedEdit(step, token) {
    while (phase === "task" && revision === token) {
      await pause(650);
      if (phase !== "task" || revision !== token) return;
      try { if (await prematureEdit(step,token)) return; }
      catch (err) { if (phase === "repair") retry("The correction guide could not start. " + String(err)); }
    }
  }
  function retry(message, allowCheck = false) {
    phase = "retry";
    clearHints();
    el("review-countdown").hidden = true;
    el("task-box").hidden = !steps[index].review;
    el("confirm").hidden = true;
    el("resume").textContent = allowCheck ? "Check again" : "Show this step again";
    el("resume").hidden = false;
    recovery.hidden = !course.restart;
    el("resume").onclick = allowCheck ? () => completeStep() : () => show(index);
    status(message,true);
  }
  async function waitForOverview(duration, token) {
    const timer = el("review-timer"), secondsLeft = el("seconds-left");
    timer.max = duration;
    timer.value = 0;
    el("task-box").hidden = true;
    let elapsed = 0, last = performance.now(), previousSeconds = 0;
    while (elapsed < duration && token === revision) {
      const seconds = Math.ceil((duration - elapsed) / 1000);
      if (seconds !== previousSeconds) {
        secondsLeft.textContent = seconds + (seconds === 1 ? " second" : " seconds");
        el("review-countdown").hidden = false;
        previousSeconds = seconds;
      }
      await pause(Math.min(100, duration - elapsed));
      if (token !== revision) return;
      const now = performance.now();
      if (!document.hidden) elapsed = Math.min(duration, elapsed + Math.min(now - last, 150));
      timer.value = elapsed;
      last = now;
    }
  }
  async function completeStep() {
    if (!["task","retry"].includes(phase)) return;
    const token = revision, step = steps[index];
    phase = "checking";
    el("confirm").hidden = el("resume").hidden = recovery.hidden = true;
    clearTimeout(hintTimer);
    try {
      if (step.undoUnexpected && await prematureEdit(step,token)) return;
      if (step.exitSketchTool) {
        const state = await cad.state();
        if (token !== revision) return;
        if (state.mode !== "sketch") {
          retry("The sketch has closed. Restart this section to return to it.",false);
          return;
        }
      }
      if (!step.commitsPanel && course.panelRecovery) {
        const closed = await course.panelRecovery.inspectPanel(step.id,panelApi);
        if (token !== revision) return;
        if (closed) { closedPanel(closed); return; }
      }
      const problem = await check(step.test);
      if (token !== revision) return;
      if (problem) {
        playCue(false);
        if (step.cancelIfEmpty && await step.cancelIfEmpty.detect(panelApi)) {
          if (token === revision) await cancelInput(step.cancelIfEmpty,step.cancelIfEmpty.reason);
        } else if (step.undoOnFailure) {
          await guideUndo(step.undoOnFailure,problem);
        } else {
          retry(problem + (course.restart ? " If you need to redraw, restart this section." : ""),true);
          correction();
        }
        return;
      }
      phase = "observing";
      clearHints();
      if (!skippedReason) { playCue(true); narrate(step,true); }
      // A navigation step completes on the first bit of camera motion. Leave
      // the camera free a moment so the learner sees what the gesture does.
      const reviewPause = !skippedReason && (step.reviewPause ?? (step.navigate ? navigationPause : null));
      if (!nativeCompletion) {
        const {mode} = await cad.state();
        if (token !== revision) return;
        await cad.startStep({id:"review-"+step.id,text:"Look at the result before continuing.",target:{view:true},
          done:{mode},hold:true,navigation:reviewPause?.navigation ?? false});
        if (token !== revision) return;
      }
      status("");
      console.log("mitcad:tutorial:done " + step.id);
      if (reviewPause) await waitForOverview(reviewPause.duration,token);
      if (token !== revision) return;
      await cad.place("centre");
      if (token !== revision) return;
      el("review-countdown").hidden = true;
      phase = "review";
      panel("review");
      el("review").querySelector(".eyebrow").textContent = skippedReason ? "Navigation options" : "Step complete";
      el("review-title").textContent = step.title;
      fillText(el("review-text"),skippedReason || step.review);
      el("next").textContent = index + 1 === steps.length ? "Finish lesson" : "Continue";
      status("");
      el("review-title").focus();
      console.log("mitcad:tutorial:review " + step.id);
    } catch (err) { if (token === revision) retry("MITCAD could not verify this step. " + String(err),true); }
  }
  function closedPanel(result) {
    if (result.kind === "invalid" && steps[index].undoOnFailure) {
      void guideUndo(steps[index].undoOnFailure,result.message);
      return;
    }
    ++revision;
    stopSpeech();
    retry(result.message);
    if (result.kind === "invalid" || result.kind === "reopen") correction();
    const button = el("resume");
    if (result.kind === "reopen") {
      button.textContent = result.button || "Return to the command";
      button.onclick = () => show(indexOf(result.open));
    } else if (result.kind === "committed") {
      button.textContent = "Review the verified result";
      button.onclick = async () => {
        if (phase !== "retry") return;
        index = indexOf(result.commit);
        el("heading").textContent = steps[index].title;
        el("count").textContent = (index + 1) + " / " + steps.length;
        el("progress").value = index;
        nativeCompletion = false;
        await completeStep();
      };
    } else {
      button.textContent = "Check the current design";
      button.onclick = () => show(index);
    }
  }
  async function show(next,deviceRefresh = false) {
    const token = ++revision;
    try {
      clearHints(); stopSpeech();
      index = next;
      let step = steps[index];
      phase = "starting";
      recovery.textContent = "Restart this section";
      panel("task");
      el("repeat-input").hidden = true;
      el("repeat-input").onclick = null;
      window.scrollTo?.(0,0);
      el("resume").hidden = el("confirm").hidden = recovery.hidden = true;
      el("review-countdown").hidden = true;
      el("setup").hidden = true; el("setup").replaceChildren(); setup = null;
      void matchTheme();
      el("confirm").onclick = completeStep;
      skippedReason = "";
      status("");
      el("chapter").textContent = step.chapter;
      el("count").textContent = (index + 1) + " / " + steps.length;
      el("progress").max = steps.length; el("progress").value = index;
      el("heading").textContent = step.title;
      el("concept").hidden = Boolean(step.review);
      fillText(el("concept"),step.review ? "" : step.text);
      el("task-box").hidden = !step.review;
      drawInstruction(step.text, []);
      if (!deviceRefresh) {
        await cad.place(step.place || "left");
        await cad.setProgress({step:index+1,steps:steps.length});
      }
      if (token !== revision) return;
      if (!step.review) {
        const {mode} = await cad.state();
        if (token !== revision) return;
        await cad.startStep({id:step.id,text:step.text,target:step.target,done:{mode},hold:true,navigation:false});
        if (token !== revision) return;
        phase = "reading";
        el("confirm").textContent = step.button || "OK";
        el("confirm").hidden = false;
        el("confirm").onclick = () => { if (phase === "reading" && revision === token) return advance(); };
        narrate(step,false);
        el("confirm").focus();
        console.log("mitcad:tutorial:ready " + step.id);
        return;
      }
      const closed = await course.panelRecovery?.inspectPanel(step.id,panelApi);
      if (token !== revision) return;
      if (closed) { closedPanel(closed); return; }
      if (course.prepareStep) step = await course.prepareStep(step,panelApi);
      if (step.requiresTool && (await cad.state()).tool !== step.requiresTool.command) {
        if (token === revision) await guideRepair({id:"restore-"+step.id,returnTo:step.id,instruction:step.requiresTool.text},
          "The tool is off.",{command:step.requiresTool.command},{tool_entered:step.requiresTool.command});
        return;
      }
      if (step.done?.pick && typeof step.done.pick === "object") picked.set(step.id,step.done.pick);
      if (token !== revision) return;
      if (step.confirmIfActive && step.done) {
        const state = await cad.state();
        if ((step.done.mode && step.done.mode === state.mode) || (step.done.started && step.done.started === state.command)) {
          step = {...step,target:step.confirmIfActive.target,confirmBefore:step.confirmIfActive.label};
        }
      }
      const startProblem = step.pollTest ? await check(step.test) : "";
      const watchForEdit = Boolean(startProblem);
      // The step before a value step opens its box, and the learner can type
      // there already. Note the value step's problem now, so the value step
      // can tell a number typed early (right or wrong) from an untouched box.
      const following = steps[index+1];
      if (following?.pollTest && following.test) { try { baseline.set(following.id,await check(following.test)); } catch { baseline.delete(following.id); } }
      const untouched = baseline.has(step.id) ? baseline.get(step.id) : startProblem;
      // A panel setup step lists every value and holds OK until all match;
      // a demonstration would only point at OK before the panel is ready.
      if (step.panelSetup) step = {...step,hintKind:"observe"};
      const help = await LessonHints.prepare(cad,step,device);
      if (token !== revision) return;
      if (step.exitSketchTool) {
        // Done when no tool is on, however the learner ends it: Esc, a
        // right-click, or the tool already off as the step starts. Waiting
        // for the Esc key alone left a right-click stuck.
        const {mode} = await cad.state();
        if (token !== revision) return;
        if (mode !== "sketch") { retry("The sketch has closed. Restart this section to return to it.",false); return; }
        step = {...step,done:{tool_entered:"selection"}};
      }
      // A typed dimension may have been committed with Enter during the previous guide.
      if (step.alreadyValidText && !(await check(step.test))) {
        help.instruction = step.alreadyValidText;
        help.keys = []; help.demo = null;
      }
      const guide = {id:step.id,text:help.instruction.slice(0,400),target:step.target,hold:true};
      // A value step can go wrong in ways only an edit undoes: a wrong number
      // (Enter closes the box), an extra dimension from the still-active tool.
      // Leave Undo, Redo and the sketch's Delete free there.
      const allow = [...(step.allow || []), ...(step.pollTest && step.allowEdits !== false ? await knownEdits() : [])];
      if (allow.length) guide.allow = [...new Set(allow)];
      if (step.panelSetup) guide.holdCommit = true;
      if (typeof step.navigation === "boolean") guide.navigation = step.navigation;
      if (step.reviewPause) guide.navigation = step.reviewPause.navigation;
      if (step.done && !step.confirmBefore && !help.unavailable) guide.done = step.done;
      let alreadySelected = false;
      if (step.guardPick) {
        // A sketch-curve target alone still admits points from a running
        // drawing tool. There are no body vertices in the first sketch.
        // On the cube, a matching origin point trips the hold on the FIRST
        // point; it never counts as selection or completes the learner task.
        guide.done = {point:step.guardPick};
        alreadySelected = (await cad.state()).picked?.includes(step.done.pick) || false;
      }
      if (help.unavailable) skippedReason = help.instruction + " This exercise was skipped.";
      drawInstruction(step.tip ? step.tip + " " + help.instruction : help.instruction,help.keys);
      setDemo(help.demo);
      pendingStep = step.id;
      nativeCompletion = Boolean(guide.done);
      phase = "task"; // A chosen workspace or active tab may complete during startStep.
      try {
        // Keep the bottom-left feature icons visible while the learner reads the Timeline.
        await cad.startStep(step.timelineObservation ? {...guide,target:{view:true},done:{mode:"idle"}} : guide);
        if (step.watchBrowser) void watchBodyRow(token,guide.target.browser);
        else if (guide.target?.input) void watchPanelField(step,token);
      }
      catch (err) {
        if (!step.workspaceFallback || !/selector|workspace/i.test(String(err))) throw err;
        delete guide.done;
        step = {...step,confirmBefore:null,button:step.confirmBefore || "I found the workspaces"};
        nativeCompletion = false;
        guide.target = {view:true};
        guide.text = step.workspaceFallback;
        drawInstruction(guide.text,[]); setDemo(null);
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
          status("");
          try { await cad.startStep(verification); }
          catch (err) { if (revision === token) retry("MITCAD could not check this control. " + String(err)); }
        };
      }
      recovery.hidden = !course.restart;
      if (step.repeatInput) {
        const button = el("repeat-input");
        button.hidden = false;
        button.textContent = step.repeatInput.label;
        button.onclick = async () => {
          if (token !== revision || !["task","retry"].includes(phase)) return;
          let next;
          try { next = await step.repeatInput.destination(panelApi); }
          catch (err) {
            if (token === revision) status("Could not check the measurement. Try again. " + String(err),true);
            return;
          }
          if (token !== revision || !["task","retry"].includes(phase)) return;
          if (!next) { status("A measurement is already on the sketch. Double-click its number to change it, or press Ctrl+Z to undo it before placing a new label.",true); return; }
          await cancelInput({id:"reset-"+step.id,returnTo:next,view:step.repeatInput.view,instruction:"Press Esc in the sketch until the tool closes. Your drawing stays in place."},
            "Start the measurement again.");
        };
      }
      hintTimer = setTimeout(showHint,8000);
      narrate(step,false);
      // Typed already, and right: done. Typed already, and wrong: say so now.
      if (step.pollTest && step.test && !startProblem) { await completeStep(); return; }
      if (watchForEdit && startProblem !== untouched) status(startProblem,true);
      if (watchForEdit) void watchDimension(step,token,untouched);
      if (step.undoUnexpected) {
        if (step.undoUnexpected.hint) status(step.undoUnexpected.hint);
        void watchUnexpectedEdit(step,token);
      }
      if (course.panelRecovery) void course.panelRecovery.watchPanel(step.id,panelApi,() => token === revision && phase === "task",closedPanel);
      if (step.lostInput) void watchLostInput(step,token);
      if (step.keepsSelection && nativeCompletion) void watchKeptSelection(step,token);
      if (step.panelSetup) void watchPanelSetup(step,token,guide);
      if (nativeCompletion) void watchHiddenBodies(step,token);
      if (step.guardPick) {
        if (alreadySelected) status("Clear the previous selection in empty space, then select the highlighted kind of geometry.");
        void watchSketchPick(step,token,alreadySelected);
      }
      console.log("mitcad:tutorial:ready " + step.id);
    } catch (err) { if (token === revision) retry("This guide could not start. " + String(err)); }
  }
  // Esc inside a drawing tool takes back the point in progress, and a second
  // Esc ends the tool. A page can't block Esc, so a step that needs that
  // point watches for it going: the tool ending sends the learner back to the
  // tool step; the step's value box vanishing offers to place the point again.
  async function watchLostInput(step,token) {
    const lost = step.lostInput;
    let missing = 0;
    while (revision === token && phase === "task") {
      await pause(300);
      if (revision !== token || phase !== "task") return;
      let state;
      try { state = await cad.state(); } catch { return; }
      if (revision !== token || phase !== "task") return;
      // Cancelling Create Sketch drops the native picker but leaves the
      // plane guide alive. That guide blocks Create Sketch itself.
      if (lost.cancelledStep) {
        missing = state.mode === "idle" ? missing + 1 : 0;
        if (missing >= 2) {
          await show(indexOf(lost.cancelledStep));
          status(lost.cancelledText || "Plane selection closed. Choose Create Sketch again.",true);
          return;
        }
        continue;
      }
      if (state.mode !== "sketch") continue;
      if (state.tool !== lost.tool && lost.toolStep) {
        await show(indexOf(lost.toolStep));
        status(lost.toolText || "The tool ended, so its unfinished shape is gone. Start the tool again.");
        return;
      }
      const shown = state.guide?.target?.width > 0 && state.guide.target.height > 0;
      missing = shown ? 0 : missing + 1;
      if (lost.pointStep && missing === 3) {
        status(lost.pointText || "Esc took back the point you placed. Place it again.");
        el("resume").textContent = lost.pointButton || "Place the point again";
        el("resume").onclick = () => show(indexOf(lost.pointStep));
        el("resume").hidden = false;
      } else if (shown && !el("resume").hidden && el("resume").textContent === (lost.pointButton || "Place the point again")) {
        el("resume").hidden = true; status("");
      }
    }
  }
  // A step that needs an earlier pick (choose Sketch Dimension with the line
  // selected) mustn't let the learner clear or change that selection first:
  // the tool would then start on nothing and the lesson would lose its way.
  // Until the step's tool starts, the picked entity must stay the only
  // selection; otherwise the lesson goes back to the pick step and says why.
  async function watchKeptSelection(step,token) {
    const pickStep = step.keepsSelection, reference = picked.get(pickStep);
    if (!reference) return;
    const matches = entry => Object.entries(reference).every(([key,value]) => entry?.[key] === value);
    let wrong = 0;
    while (revision === token && phase === "task") {
      let state;
      try { state = await cad.state(); } catch { return; }
      if (revision !== token || phase !== "task") return;
      if (state.tool && state.tool !== "selection") return; // The tool took the selection.
      const selection = state.selection || [];
      wrong = selection.length === 1 && matches(selection[0]) ? 0 : wrong + 1;
      if (wrong === 2) {
        await show(indexOf(pickStep));
        status(step.selectionLostText || "The selection changed, so the tool would start on the wrong thing. Select it again, then keep it selected.",true);
        return;
      }
      await pause(200);
    }
  }
  // MITCAD 0.85 gives the theme its window shows; the page follows it at
  // load and at each step. An older MITCAD gives none: keep the light look.
  async function matchTheme() {
    try {
      const {theme} = await cad.state();
      document.documentElement.classList.toggle("dark",theme === "dark");
    } catch { /* Keep the current look. */ }
  }
  // A panel setup step (MITCAD 0.85: state().panel, holdCommit) lists each
  // value the panel needs, ticks it as the panel takes it, and lets OK
  // through only once everything matches and the course's test agrees.
  let setup = null;
  const amount = value => { const m = /^(-?[\d.]+)\s*([a-z]*)$/i.exec(String(value).trim()); return m ? [Number(m[1]),m[2].toLowerCase()] : null; };
  function sameValue(actual,expected) {
    if (actual === expected) return true;
    if (actual == null) return false;
    const a = amount(actual), b = amount(expected);
    if (a && b) return Math.abs(a[0]-b[0]) < 1e-6 && (a[1] === b[1] || !b[1]);
    return String(actual).toLowerCase() === String(expected).toLowerCase();
  }
  function drawSetup(items,inputs) {
    el("setup").replaceChildren(...items.map(item => {
      const li = document.createElement("li");
      const ok = inputs && sameValue(inputs[item.key],item.value);
      li.className = ok ? "done" : "";
      li.textContent = item.label + ": " + (item.shows ?? item.value);
      return li;
    }));
    el("setup").hidden = false;
  }
  async function watchPanelSetup(step,token,guide) {
    const want = step.panelSetup;
    setup = {released:false,missing:want.inputs.map(item => item.label),problem:""};
    drawSetup(want.inputs,null);
    while (revision === token && phase === "task") {
      try {
        const {panel} = await cad.state();
        if (revision !== token || phase !== "task") return;
        const inputs = panel?.command === want.command ? panel.inputs : null;
        drawSetup(want.inputs,inputs);
        setup.missing = want.inputs.filter(item => !inputs || !sameValue(inputs[item.key],item.value)).map(item => item.label + ": " + (item.shows ?? item.value));
        setup.problem = !setup.missing.length && want.test ? await check(want.test) : "";
        if (revision !== token || phase !== "task") return;
        if (inputs && !setup.missing.length && !setup.problem && !setup.released) {
          setup.released = true;
          await cad.releaseHold();
          status(want.readyText || "Everything is set. Click OK.");
        } else if (setup.released && (setup.missing.length || setup.problem)) {
          // A released OK stays released, and MITCAD changes some inputs by
          // itself (Flip out of the body turns Cut into Join). Starting the
          // step again holds OK again until the panel matches once more.
          setup.released = false;
          await cad.startStep(guide);
          if (revision !== token || phase !== "task") return;
          status("OK waits again. Still to do: " + (setup.problem || setup.missing.join(", ")) + ".",true);
          correction();
        }
      } catch { /* MITCAD may be computing a preview: ask again. */ }
      await pause(400);
    }
  }
  // A panel field can be scrolled out of a tall panel (Operation, below
  // Distance in Extrude). MITCAD then has nothing to highlight, so say how to
  // reveal it, and clear the advice once the field is in view.
  async function watchPanelField(step,token) {
    const field = step.fieldLabel || step.target.input.replace(/[-_]/g," ").replace(/^./,c => c.toUpperCase());
    const advice = step.revealText || "Scroll down in the " + (step.panel || "command") + " panel to show " + field + ".";
    let hidden = 0;
    while (revision === token && phase === "task") {
      try {
        const {guide} = await cad.state();
        if (revision !== token || phase !== "task") return;
        const shown = guide?.target?.width > 0 && guide.target.height > 0;
        hidden = shown ? 0 : hidden + 1;
        if (hidden === 2) status(advice);
        else if (shown && el("status").textContent === advice) status("");
      } catch { return; }
      await pause(300);
    }
  }
  // The eye icon on a body's Browser row hides the body. MITCAD 0.83 lets
  // that click through on a Browser-row step and whenever a sketch or panel
  // is open, and a hidden body can't be picked or seen changing. So every
  // action step watches for a body the learner hid and says how to show it.
  async function hiddenBodies() {
    try { return ((await cad.query({query:"bodies"})).bodies || []).filter(body => body.visible === false).map(body => body.name); }
    catch { return null; } // Refused while the design computes: ask again.
  }
  function hiddenText(names,then) {
    return "The eye icon beside " + names.join(", ") + " in the Browser hid " + (names.length > 1 ? "them" : "it") +
      ". Click the eye again to show " + (names.length > 1 ? "them" : "it") + (then ? ", then " + then : "") + ".";
  }
  async function watchHiddenBodies(step,token) {
    if (!cad.query || step.watchBrowser || step.allowHiddenBodies) return;
    let shown = "";
    while (revision === token && phase === "task") {
      const names = await hiddenBodies();
      if (revision !== token || phase !== "task") return;
      if (names?.length) { shown = hiddenText(names); status(shown,true); }
      else if (names && shown && el("status").textContent === shown) { status(""); shown = ""; }
      await pause(700);
    }
  }
  async function watchBodyRow(token,name) {
    while (revision === token && phase === "task") {
      try {
        const {guide} = await cad.state();
        if (revision !== token || phase !== "task") return;
        const names = cad.query ? await hiddenBodies() : null;
        if (revision !== token || phase !== "task") return;
        const visible = guide?.target?.width > 0 && guide.target.height > 0;
        status(names?.length ? hiddenText(names,"click the name " + name + " to select it") :
          visible ? "Select " + name + " in the Browser: click its name, not the eye icon." :
          "Reveal " + name + " in the Browser: open its component and Bodies folder, or scroll the tree.");
      } catch { return; }
      await pause(300);
    }
  }
  function eventReceived(event) {
    if (phase === "repair" && event.step === pendingStep && event.event === "step_left" && event.reason === "escape") {
      phase = "repair-paused";
      el("resume").textContent = "Resume correction";
      el("resume").onclick = resumeRepair;
      el("resume").hidden = false;
      status("Correction paused. Choose Resume correction when you are ready.",true);
      return;
    }
    if (phase === "repair" && event.step === pendingStep && event.event === "step_done") {
      if (repairView) {
        const {command,text} = repairView;
        void guideRepair({id:"face-"+steps[index].id,returnTo:repairNext,instruction:text},
          "Typing outside a box can turn the view.",{command},{command});
      } else void show(indexOf(repairNext));
      return;
    }
    if (phase === "task" && setup && event.event === "commit_held") {
      status("OK waits until the panel is set. Still to do: " + (setup.problem || setup.missing.join(", ") || "a moment while MITCAD checks the panel") + ".",true);
      correction();
      return;
    }
    if (phase === "task" && setup && event.event === "commit_hold_cleared") { setup.released = false; return; }
    if (phase !== "task" || event.step !== pendingStep) return;
    const step = steps[index];
    if (step.exitSketchTool && (event.event === "held" || event.event === "refused")) {
      status("That input was held. Put down the tool: press Esc in the sketch, or right-click there.");
      correction();
      return;
    }
    if (step.guardPick && ["mismatch","step_done"].includes(event.event)) {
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
        setDemo(null);
        status("MITCAD recognizes the value. Confirm it when you’re ready.");
      } else void completeStep();
    }
    else if (event.event === "step_left" && event.reason === "escape") {
      retry("Guide paused. Show this step again when you are ready.");
    }
    else if (["refused","held","mismatch"].includes(event.event)) {
      status(steps[index].mismatchText || "Try the highlighted action. " + el("instruction").textContent,true);
      correction(); void showHint();
    }
  }
  recovery.onclick = async () => {
    if (restarting || !course.restart) return;
    if (phase !== "restart-confirm") {
      if (phase === "preparing-restart") return;
      phase = "preparing-restart"; ++revision; clearHints(); stopSpeech();
      el("repeat-input").hidden = el("confirm").hidden = true;
      try {
        const state = await cad.state();
        if (!state.guide?.holding)
          await cad.startStep({id:"restart-confirm",text:"Choose whether to reopen the practice copy.",
            target:{view:true},done:{mode:state.mode},hold:true,navigation:false});
      } catch (err) { retry("MITCAD could not pause this step. " + String(err)); return; }
      phase = "restart-confirm";
      el("resume").hidden = false; el("resume").textContent = "Keep working"; el("resume").onclick = () => show(index);
      status(course.restart.prompt(index,panelApi));
      recovery.textContent = "Open practice copy";
      return;
    }
    restarting = true; recovery.disabled = true; el("resume").hidden = true;
    try { const start = await course.restart.open(index,panelApi); await show(start); }
    catch (err) { retry(String(err)); }
    finally { restarting = false; recovery.disabled = false; recovery.textContent = "Restart this section"; }
  };
  el("confirm").onclick = completeStep;
  el("next").onclick = () => { if (phase === "review") return advance(); };
  async function advance() {
    const previousPhase = phase;
    phase = "advancing";
    stopSpeech();
    if (index + 1 < steps.length) { await show(index+1); return; }
    try {
      await cad.setProgress({done:true}); await cad.endStep();
      phase = "complete"; panel("complete"); el("finish-title").focus();
    } catch (err) { phase = previousPhase; status("Could not finish the lesson. " + String(err)); }
  }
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
  // The header switch lets the learner change device at any time. An action
  // step is shown again so its instruction, keys, demonstration and native
  // guide all follow the new device; other screens keep their place.
  function setDevice(selected) {
    device = selected;
    el("device-switch").hidden = false;
    for (const name of ["mouse","trackpad"]) el("use-"+name).setAttribute("aria-pressed",String(name === selected));
  }
  // Opening the checkpoint, demonstrating a gesture and redrawing the guide
  // twice in one second can exhaust the native bridge's call budget. Refresh
  // immediately on the first switch and coalesce subsequent changes.
  let deviceTimer, deviceRevision;
  async function refreshDevice() {
    const shown = device;
    deviceTimer = setTimeout(() => {
      deviceTimer = undefined;
      if (device !== shown && phase === "task" && revision === deviceRevision) void refreshDevice();
    },1050);
    const drawing = show(index,true);
    deviceRevision = revision;
    await drawing;
  }
  async function switchDevice(selected) {
    if (selected === device || phase === "welcome" || phase === "beginning") return;
    setDevice(selected);
    status(selected === "mouse" ? "Showing mouse inputs." : "Showing touchpad inputs.");
    if (phase === "task" && (!deviceTimer || deviceRevision !== revision)) {
      clearTimeout(deviceTimer);
      await refreshDevice();
    }
  }
  async function begin(selected) {
    if (phase !== "welcome") return;
    phase = "beginning"; setDevice(selected); el("welcome-audio").pause();
    try {
      if (window.AudioContext) { soundContext ??= new AudioContext(); await soundContext.resume().catch(() => {}); }
      const state = await cad.state();
      const saved = state.progress;
      const resume = course.resume ? await course.resume(state,panelApi)
        : saved?.state === "in_progress" && saved.steps === steps.length ? saved.step - 1 : 0;
      await show(Number.isInteger(resume) && resume >= 0 && resume < steps.length ? resume : 0);
    } catch (err) { phase = "welcome"; panel("welcome"); status("Could not open the lesson. " + String(err)); }
  }
  window.TutorialRuntime = Object.freeze({state:() => ({phase,index,clip})});
  if (cad) {
    cad.on("*",eventReceived);
    void matchTheme();
    cad.place("centre").catch(err => status(String(err)));
    for (const name of ["mouse","trackpad"]) {
      el("start-"+name).onclick = () => begin(name);
      el("use-"+name).onclick = () => switchDevice(name);
    }
  } else {
    el("start-mouse").disabled = el("start-trackpad").disabled = true;
    status("Open this lesson from the Tutorials page in MITCAD.");
  }
})();
