"use strict";

window.LessonRecovery = (() => {
  const cubePanel = new Set(["square-profile","depth","base-op","make-cube"]);
  const cutPanel = new Set(["disk","cut-op","extent","direction","commit-cut"]);

  async function checkpoint(start, {cad, check, query, pause}) {
    const file = start ? "cube" : "blank";
    await cad.endStep();
    const response = await cad.openDesign("designs/" + file + ".mitcad");
    // MITCAD returns the queued copy's filename, including its extension.
    // state.design is the basename of the design that is actually open.
    const opened = response?.opened;
    if (typeof opened !== "string" || !/^[^/\\]+\.mitcad$/i.test(opened))
      throw new Error("MITCAD did not identify the practice copy it opened.");
    const expectedDesign = opened.slice(0, -".mitcad".length);
    for (let attempt = 0; attempt < 90; attempt++) {
      await pause(400);
      const state = await cad.state();
      if (state.mode !== "idle" || state.design !== expectedDesign) continue;
      if (start ? !(await check("cube")) : (await query({query:"bodies"})).count === 0) return;
    }
    throw new Error("The requested practice copy did not open. Finish the save dialog or keep working in your current design.");
  }

  // The native hold protects the viewport. Panel OK and Cancel still work.
  // The most recent timeline feature distinguishes a canceled command from
  // a newly committed extrusion. A cut starts with a sketch after the cube.
  async function inspectPanel(id, {cad, query, check}) {
    const cut = cutPanel.has(id);
    if (!cut && !cubePanel.has(id)) return null;
    const state = await cad.state();
    if (state.command === "solid.extrude") return null;
    const result = {goal:cut ? "cut" : "cube", open:cut ? "open-cut" : "open-extrude",
      commit:cut ? "commit-cut" : "make-cube"};
    if (state.mode !== "idle") return {...result,kind:"unverified",
      message:"The Extrude panel has closed. Finish or cancel the current operation before checking this step again."};
    const latest = await query({query:"feature"});
    if (latest.type === "sketch" && latest.status === "ok" && !latest.rolled_back && !latest.suppressed) {
      return {...result,kind:"reopen",message:"The Extrude panel has closed. Your sketch is still here. Reopen Extrude to continue."};
    }
    if (latest.type !== "extrude") return {...result,kind:"unverified",
      message:"The Extrude panel has closed. MITCAD could not find the expected sketch or extrusion at the end of the timeline."};
    const problem = await check(result.goal);
    if (problem) return {...result,kind:"invalid",message:"The extrusion was committed before this step finished. " + problem};
    return {...result,kind:"committed",message:cut
      ? "The extrusion was already committed. MITCAD verified the through-hole in the cube."
      : "The extrusion was already committed. MITCAD verified the 30 mm cube."};
  }

  async function watchPanel(id, api, isCurrent, onClosed) {
    if (!cubePanel.has(id) && !cutPanel.has(id)) return;
    let failures = 0;
    while (isCurrent()) {
      await api.pause(650);
      if (!isCurrent()) return;
      let result;
      try {
        result = await inspectPanel(id,api);
        failures = 0;
      } catch (err) {
        if (++failures < 3) continue;
        result = {kind:"unverified",message:"MITCAD could not verify the extrusion. " + String(err)};
      }
      if (isCurrent() && result) { await onClosed(result); return; }
    }
  }

  return {checkpoint, inspectPanel, watchPanel};
})();
