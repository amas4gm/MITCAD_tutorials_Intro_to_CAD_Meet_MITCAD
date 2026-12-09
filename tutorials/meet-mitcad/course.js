"use strict";

// The runtime supplies the interface and pacing. These are the checks and
// recovery steps that depend on this particular model and its feature order.
window.TutorialCourse = (() => {
  const near = (a,b,tolerance=.001) => Number.isFinite(a) && Math.abs(a-b)<tolerance;
  const indexOf = id => steps.findIndex(step => step.id === id);
  const sketchPicks = {
    "width-edge": {kind:"curve", axis:1, label:"the top horizontal line"},
    "height-edge": {kind:"curve", axis:0, label:"the right vertical line"},
    "circle-edge": {kind:"curve", circle:true, label:"the circle"}
  };
  function sketchReference(sketch, pick) {
    const entities = sketch.entities ?? [];
    if (!sketch.uid || !sketch.open) return null;
    if (pick.circle) {
      const circles = entities.filter(e => e.type === "circle" && !e.construction);
      return circles.length === 1 && circles[0].id ? {sketch:sketch.uid,curve:circles[0].id} : null;
    }
    const axis = pick.axis;
    const lines = entities.filter(e => e.type === "line" && !e.construction &&
      near(e.geometry?.start?.[axis],e.geometry?.end?.[axis],1e-6));
    if (lines.length !== 2 || near(lines[0].geometry.start[axis],lines[1].geometry.start[axis])) return null;
    const edge = lines[Number(lines[1].geometry.start[axis] > lines[0].geometry.start[axis])];
    return edge.id ? {sketch:sketch.uid,curve:edge.id} : null;
  }
  async function check(test,{query,cad}) {
    if (!test) return "";
    if (sketchPicks[test]) {
      const pick = sketchPicks[test];
      const target = sketchReference(await query({query:"sketch"}),pick);
      const state = await cad.state();
      const selected = state.selection?.[0];
      if (target && state.mode === "sketch" && state.tool === "selection" &&
          state.selection?.length === 1 && selected.sketch === target.sketch && selected[pick.kind] === target[pick.kind]) {
        if (!state.guide?.holding) await cad.startStep({id:"review-"+test,text:"Look at the selected geometry.",
          target:{entity:target},done:{mode:"sketch"},hold:true,navigation:false});
        return "";
      }
      // An exact pick can be added to a previous selection. Release the
      // review hold so the learner can clear it and retry without redrawing.
      if (target && state.mode === "sketch" && state.tool === "selection") {
        await cad.startStep({id:"retry-"+test,text:"Clear the selection, then select only the outlined geometry.",target:{entity:target}});
      } else await cad.endStep();
      return "Clear the selection in empty space, select only " + pick.label + ", then choose Check again.";
    }
    if (test === "sketch-tool-ended") {
      const state = await cad.state();
      return state.mode === "sketch" && state.tool === "selection" ? "" : "Focus the sketch and press Esc, or right-click, until the tool ends. Keep the sketch open.";
    }
    if (["rectangle","width","square"].includes(test)) return RectangleDimensions.check(test,query);
    if (test === "square-profile" || test === "disk-profile") {
      // The confirm button mustn't take the learner's word for the selection.
      // Where MITCAD reports the panel's picked regions, exactly one must be
      // picked, with the expected area; otherwise the extrusion check decides.
      const regions = ((await cad.state()).selection || []).filter(entry => entry.region !== undefined);
      const what = test === "square-profile" ? "the square" : "the round disk inside the circle";
      if (!regions.length) return "";
      if (regions.length !== 1) return "Profiles has " + regions.length + " regions. Clear it with the × and select only " + what + ".";
      const sketch = await query({query:"sketch",name:regions[0].sketch}).catch(() => null);
      const region = sketch?.profiles?.find(profile => profile.key === regions[0].region);
      const area = test === "square-profile" ? 900 : Math.PI * 25;
      return !region || near(region.area,area,.05) ? "" : "That region isn’t " + what + ". Clear Profiles with the × and select " + what + ".";
    }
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
    if (test === "circle-drawn") {
      const circles = (s.entities ?? []).filter(e => e.type === "circle" && !e.construction);
      if (!circles.length) return "The circle isn’t drawn yet: Esc took back its center. Click once more on the face for the circle’s edge, then choose Check again.";
      if (circles.length > 1) return "There is more than one circle. Use Undo until only one is left.";
      const r = circles[0].geometry?.radius;
      return s.solved && !s.error && r > .5 && r < 14 ? "" : "Draw one circle that stays inside the face.";
    }
    if (test === "side") return s.plane?.face && near(Math.abs(s.normal?.[1]),1) ? "" : "Choose the vertical face seen in Front View.";
    // Enter closes the value box, so a wrong number leaves a placed dimension
    // the instruction no longer matches. Say how to change it instead.
    const mm = value => Math.round(value * 100) / 100 + " mm";
    const driving = s.dimensions.filter(d => !d.driven);
    const diameters = driving.filter(d => d.type === "diameter"), distances = driving.filter(d => d.type !== "diameter");
    if (diameters.length > 1 || distances.length > 2)
      return "The sketch has an extra dimension. Press Undo (Ctrl+Z) until only the ones the lesson asked for are left.";
    const putDown = "Press Esc to put down Sketch Dimension, then double-click the ";
    const wrongDiameter = diameters.find(d => !near(d.value,10));
    if (wrongDiameter) return "The diameter is " + mm(wrongDiameter.value) + ". " + putDown + mm(wrongDiameter.value) + " value on the circle, type 10 mm and press Enter.";
    const wrongDistance = distances.find(d => !near(d.value,15));
    if (wrongDistance) return "A distance to the center is " + mm(wrongDistance.value) + ". " + putDown + mm(wrongDistance.value) +
      " value, type 15 mm and press Enter. Then choose Sketch Dimension again.";
    if (s.curves.circle !== 1 || !drives(10,"diameter").length ||
               !s.profiles.some(p => near(p.area, Math.PI * 25,.01))) {
      return "Check for one diameter-10 circle completely inside the face.";
    }
    if (!s.solved || s.error) return "The sketch solver reports a problem.";
    // The face's sketch origin is a corner of the 30 mm face, so its middle
    // is 15 mm from it along both sketch axes.
    const center = (s.entities ?? []).find(e => e.type === "circle" && !e.construction)?.geometry?.center ?? [];
    const placed = center.map(v => near(Math.abs(v),15,.01));
    if (test === "center-x") return drives(15).length && placed.some(Boolean) ? "" :
      "Measure from the circle’s center point to the left edge of the face, and enter 15 mm.";
    if (test === "diameter") return "";
    if (!placed.every(Boolean) || placed.length !== 2) return "Put the circle’s center 15 mm from the left edge and 15 mm from the bottom edge of the face.";
    if (test !== "diameter" && !s.fully_constrained) return "The sketch can still move (" + s.dof + " degrees of freedom).";
    return "";
  }

  const panelRecovery = TutorialRecovery.panels([
    {steps:["make-cube"],open:"open-extrude",commit:"make-cube",test:"cube",
      title:"Extrude",openTitle:"Open Extrude",command:"solid.extrude",sourceFeature:"sketch",resultFeature:"extrude",
      verifiedText:"The extrusion was already committed. MITCAD verified the 30 mm cube."},
    {steps:["commit-cut"],open:"open-cut",commit:"commit-cut",test:"cut",
      title:"Extrude",openTitle:"Open Extrude",command:"solid.extrude",sourceFeature:"sketch",resultFeature:"extrude",
      verifiedText:"The extrusion was already committed. MITCAD verified the through-hole in the cube."}
  ]);
  async function checkpoint(start,api) {
    const path = start ? "designs/cube.mitcad" : "designs/blank.mitcad";
    return TutorialRecovery.openCheckpoint(path,async () => start
      ? !(await api.check("cube")) : (await api.query({query:"bodies"})).count === 0,api);
  }
  const restart = {
    prompt(index) { return index < indexOf("browser") ? "Restart with an empty practice design?" : "Restart from a fully defined practice cube?"; },
    async open(index,api) {
      const start = index < indexOf("browser") ? 0 : indexOf("browser");
      await checkpoint(start,api);
      return start;
    }
  };
  async function resume(state,api) {
    const {check} = api;
    const saved = state.progress;
    if (saved?.state === "in_progress" && [41,49,53,58,steps.length].includes(saved.steps) && saved.step > 1) {
      let n = saved.step-1;
      // 0.2.0 taught in-tool rectangle dimensions at positions 9–11.
      if (saved.steps === 41 && n >= 8) n = n < 11 ? indexOf("start-square") : n - 11 + indexOf("finish-square");
      n = Math.min(n,steps.length-1);
      if (state.mode === "idle" && !(await check("cut").catch(() => "incomplete"))) { return indexOf("home"); }
      if (n >= indexOf("browser")) {
        if (n > indexOf("start-circle") || state.mode !== "idle" || await check("cube").catch(() => "incomplete")) await checkpoint(indexOf("browser"),api);
        return n <= indexOf("start-circle") ? n : indexOf("front");
      }
      if (n >= indexOf("start-square")) await checkpoint(0,api);
      return n >= indexOf("start-square") ? indexOf("start-square") : n;
    }
    return 0;
  }

  const workspaceFallback = "Find the workspace names in the title bar. Design contains the tools for building a part.";
  const editing = {label:"I found the finished profile",target:{view:true}};
  const extruding = {label:"I found Distance",target:{input:"distance"}};
  const behaviors = {
    workspaces:{workspaceFallback}, design:{workspaceFallback},
    "start-square":{confirmIfActive:{label:"I found the planes",target:{view:true}}},
    "start-circle":{confirmIfActive:{label:"I found the front face",target:{view:true}}},
    "finish-square":{confirmIfActive:editing}, "finish-circle":{confirmIfActive:editing},
    "open-extrude":{confirmIfActive:extruding}, "open-cut":{confirmIfActive:extruding},
    // A checklist can't cover the direction, and a quick OK can land between
    // two checks: undo a wrong Extrude and open the panel again.
    "make-cube":{undoOnFailure:{id:"undo-wrong-cube",returnTo:"open-extrude",
      instruction:"Use Undo to remove this Extrude, then open Extrude again."}},
    "commit-cut":{undoOnFailure:{id:"undo-wrong-cut",returnTo:"open-cut",
      instruction:"Use Undo to remove this Extrude, then open Extrude again."}},
    "opposite-corner":{undoOnFailure:{id:"undo-misplaced-rectangle",returnTo:"rectangle",
      instruction:"Use Undo to remove this rectangle and try its two corners again."}},
    width:{pollTest:true}, height:{pollTest:true},
    "end-rectangle":{exitSketchTool:true}, "end-width":{exitSketchTool:true}, "end-tool":{exitSketchTool:true},

    "height-edge":{undoUnexpected:{
      id:"undo-premature-height",returnTo:"end-width",instruction:"Use Undo to remove the extra dimension.",
      hint:"The line should highlight when selected. If a measurement follows the pointer, press Esc until it disappears, then select the line.",
      async detect({query}) {
        const sketch = await query({query:"sketch"});
        return sketch.dimensions.length > 1 ? "An extra dimension was added while selecting the side." : "";
      }
    }},
    "make-cube":{commitsPanel:true}, "commit-cut":{commitsPanel:true},
    diameter:{pollTest:true}, "end-diameter":{exitSketchTool:true},
    "center-x":{pollTest:true}, "center-y":{pollTest:true}, "end-center":{exitSketchTool:true}
  };
  const drawingTools = {
    rectangle:"sketch.rectangle", circle:"sketch.circle",
    "width-tool":"sketch.dimension", "height-tool":"sketch.dimension", "diameter-tool":"sketch.dimension", "center-x-tool":"sketch.dimension"
  };
  const toolExitSteps = new Set(["end-rectangle","end-width","end-tool","end-diameter","end-center"]);
  async function prepareStep(step,{query,check,cad}) {
    if (drawingTools[step.id]) return {...step,done:{tool_entered:drawingTools[step.id]}};
    if (sketchPicks[step.id]) {
      const state = await cad.state();
      if (state.mode !== "sketch" || state.tool !== "selection")
        throw new Error("Leave the drawing tool in the open sketch, then show this step again.");
      const pick = sketchPicks[step.id];
      const entity = sketchReference(await query({query:"sketch"}),pick);
      if (!entity) throw new Error("Could not identify " + pick.label + ". Restart this section if its geometry changed.");
      // Aim the click demonstration at a circle's outline, not its middle.
      return {...step,target:{entity},done:{pick:entity},...(pick.circle ? {demoAt:[.854,.146]} : {})};
    }
    if (step.id === "browser") {
      const bodies = await query({query:"bodies"});
      if (bodies.count !== 1) throw new Error("This exercise requires one cube. Restart this section to restore it.");
      const body = bodies.bodies[0];
      return {...step,target:{browser:body.name || step.target.browser},done:{pick:{body:body.uid}}};
    }
    return step;
  }
  return {
    title:"Intro to CAD 01: Meet MITCAD", shortTitle:"Intro to CAD 01",
    intro:{
      title:"Meet MITCAD",
      image:{src:"result.png",alt:"The finished cube viewed from above, with a circular opening on its front side.",width:480,height:320},
      lead:"Imagine holding a small cube with a round hole through it. In this lesson you’ll design that part on screen, with each edge exactly 30 millimeters long.",
      sections:[{heading:"What is CAD?",text:"CAD stands for computer-aided design. You describe the shape and measurements of an object. MITCAD turns them into a three-dimensional model you can look at from any side."},
        {text:"You’ll start with a flat square and give it depth to make the cube. Then you’ll draw a circle on one side and cut a hole through to the other."}],
      narration:"Welcome to Meet MITCAD. You’ll learn to move around the design, draw and constrain a square, and extrude it into a cube. Then you’ll sketch a circle on a side face and cut a hole through the cube. Follow the highlighted controls and check the result after each step.",
      resumeNote:"If you’re returning mid-sketch, the lesson reopens a practice copy at the start of that modeling exercise. MITCAD will ask about saving any unsaved changes."
    },
    finish:{title:"You designed a cube with a through-hole.",text:"The first sketch defined the square and the first Extrude gave it depth. The second sketch defined the circle and the cut removed material through the cube.",note:"To keep your part, save the design in MITCAD."},
    steps:steps.map(step => ({...step,...behaviors[step.id],
      ...(sketchPicks[step.id] ? {test:step.id} : {}),
      ...(toolExitSteps.has(step.id) ? {test:"sketch-tool-ended"} : {})})),
    check, restart, resume, panelRecovery, prepareStep
  };
})();
