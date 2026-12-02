"use strict";

window.TutorialRecovery = (() => {
  async function openCheckpoint(file, verify, {cad,pause}) {
    await cad.endStep();
    const response = await cad.openDesign(file);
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
      if (await verify()) return;
    }
    throw new Error("The requested practice copy did not open. Finish the save dialog or keep working in your current design.");
  }


  // Match a closed native panel to the latest timeline feature: its source
  // means Cancel, its result means OK. Validate the resulting geometry before
  // giving credit for an early commit.
  function panels(groups) {
    const byStep = new Map();
    for (const group of groups) for (const id of group.steps) byStep.set(id,group);
    async function inspectPanel(id,{cad,check,query}) {
      const group = byStep.get(id);
      if (!group) return null;
      const state = await cad.state();
      if (state.command === group.command) return null;
      const result = {goal:group.test,open:group.open,commit:group.commit,button:"Return to "+group.openTitle};
      if (state.mode !== "idle") return {...result,kind:"unverified",
        message:"The "+group.title+" panel has closed. Finish or cancel the current operation before checking this step again."};
      const latest = await query({query:"feature"});
      if (latest.type === group.sourceFeature && latest.status === "ok" && !latest.rolled_back && !latest.suppressed)
        return {...result,kind:"reopen",message:"The "+group.title+" panel has closed. Reopen "+group.title+" to continue."};
      if (latest.type !== group.resultFeature) return {...result,kind:"unverified",
        message:"The "+group.title+" panel has closed. Check the last feature in the timeline."};
      const problem = await check(group.test);
      if (problem) return {...result,kind:"invalid",message:"The operation was committed before this step finished. "+problem};
      return {...result,kind:"committed",message:group.verifiedText};
    }
    async function watchPanel(id,api,isCurrent,onClosed) {
      if (!byStep.has(id)) return;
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
          result = {kind:"unverified",message:"MITCAD could not verify the operation. "+String(err)};
        }
        if (isCurrent() && result) { await onClosed(result); return; }
      }
    }
    return {inspectPanel,watchPanel};
  }

  return {openCheckpoint,panels};
})();
