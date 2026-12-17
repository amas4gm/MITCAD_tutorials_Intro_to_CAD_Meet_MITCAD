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
      if (test === "cut" && body.count === 1 && near(body.bodies[0]?.volume,Math.PI * 25 * 30,.05))
        return "Only a cylinder is left. Next time click × beside Profiles, then click inside the circle.";
      if (body.count !== 1 || body.solids !== 1 || !near(body.bodies[0]?.volume, expected, .05))
        return test === "cube" ? "Check the square, the 30 mm depth and a taper of 0 degrees." : "Select only the disk and direct the cut into the cube.";
      return "";
    }
    const s = await query({query:"sketch"});
    const drives = (value, type) => s.dimensions.filter(d => !d.driven && d.active !== false && (!type || d.type === type) && near(d.value,value));
    if (test === "circle-drawn") {
      const circles = (s.entities ?? []).filter(e => e.type === "circle" && !e.construction);
      if (!circles.length) return "The circle has no outline yet. Start again with its center.";
      if (circles.length > 1) return "There is more than one circle. Use Undo until only one is left.";
      const r = circles[0].geometry?.radius;
      const center = circles[0].geometry?.center ?? [];
      // The front face is 30 mm square. Reserve room for the final radius
      // as well as the draft, and leave two distances free to dimension.
      const margin = Math.max(r,5);
      const fits = center.length === 2 && center.every(n => n > margin && n < 30-margin);
      return s.solved && !s.error && r > .5 && fits && (s.dof == null || s.dof === 3) ? "" :
        "Keep the circle inside the face. Click near the middle, away from the axes, then a short distance away.";
    }
    if (test === "side") return s.plane?.face && near(s.normal?.[1],-1) && near(s.origin?.[1],0)
      ? "" : "The sketch opened on another face.";
    // Enter closes the value box, so a wrong number leaves a placed dimension
    // the instruction no longer matches. Say how to change it instead.
    const mm = value => Math.round(value * 100) / 100 + " mm";
    const driving = s.dimensions.filter(d => !d.driven && d.active !== false);
    const diameters = driving.filter(d => d.type === "diameter"), distances = driving.filter(d => d.type !== "diameter");
    if (diameters.length > 1 || distances.length > (test === "diameter" ? 0 : test === "center-x" ? 1 : 2))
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
    if (test === "diameter") return "";
    const circle = (s.entities ?? []).find(e => e.type === "circle" && !e.construction);
    const placed = (circle?.geometry?.center ?? []).map(v => near(v,15,.01));
    // A center drawn at x=15 already passes a coordinate test even if the
    // learner measures to the bottom first. Check the actual references.
    const def = distances.length ? (await query({query:"feature",name:s.uid})).def : null;
    function measuredFrom(axis) {
      const point = def?.entities?.find(e => e.id === circle?.id)?.center;
      return !!point && distances.some(d => {
        const dim = def.dimensions?.find(item => item.id === d.id && item.type === "point_line_distance" && item.point === point);
        const line = dim && s.entities.find(e => e.type === "line" && e.id === dim.line)?.geometry;
        return line && near(line.start?.[axis],0) && near(line.end?.[axis],0);
      });
    }
    if (test === "center-x") return distances.length === 1 && placed[0] && measuredFrom(0) ? "" :
      distances.length ? "Press Ctrl+Z to remove that distance. Measure across from the left edge to the center and enter 15 mm." :
      "Measure from the circle's center point to the left edge of the face, and enter 15 mm.";
    if (!placed.every(Boolean) || placed.length !== 2) return "Put the circle’s center 15 mm from the left edge and 15 mm from the bottom edge of the face.";
    if (distances.length !== 2 || !s.fully_constrained || s.dof !== 0) return "Use the two 15 mm distances to locate the center. The sketch must have no degrees of freedom left.";
    if (!measuredFrom(0) || !measuredFrom(1)) return "Press Ctrl+Z to remove the last distance. Measure from the center to the bottom edge.";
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
  const rectangleEnded = {tool:"sketch.rectangle",toolStep:"rectangle",
    toolText:"The Rectangle tool closed. Choose 2-Point Rectangle again."};
  function pendingPoint(tool,kind,shape) {
    return {id:"cancel-"+tool,returnTo:tool,
      reason:"That click set a new first point. There is no "+shape+" to undo.",
      instruction:"Press Esc in the sketch until the tool closes. Then choose the tool again.",
      async detect({query}) {
        const s = await query({query:"sketch"});
        return s.open && !s.curves?.[kind] && !(s.entities ?? []).some(e => e.type === kind && !e.construction);
      }};
  }
  function extraShape(kind,count,returnTo) {
    return {id:"undo-extra-"+kind,returnTo,
      instruction:"Click Undo once, or press Ctrl+Z, to remove the extra shape.",
      async detect({query}) {
        const s = await query({query:"sketch"});
        return s.curves?.[kind] > count ? "Another shape was drawn while the tool was still on." : "";
      }};
  }
  function extraMeasurement(returnTo,count) {
    return {id:"undo-extra-"+returnTo,returnTo,
      instruction:"Use Undo once to remove the new measurement. Then press Esc to put down Dimension.",
      async detect({query}) {
        const s = await query({query:"sketch"});
        return s.dimensions.length > count ? "Another measurement was added while Dimension was still on." : "";
      }};
  }
  // A label confirmation is not evidence of an open value editor. This
  // local reset works before and after the confirmation without losing the part.
  function measure(returnTo,count) {
    const view = ["width-edge","height-edge"].includes(returnTo)
      ? {command:"view.top",text:"Run Top View from command search to see the rectangle again."}
      : {command:"view.front",text:"Run Front View from command search to see the face again."};
    return {repeatInput:{view,label:"No box? Try again",async destination({query}) {
      const s = await query({query:"sketch"});
      const n = s.dimensions.filter(d => !d.driven && d.active !== false).length;
      return n === count ? returnTo : null;
    }}};
  }
  const panelTip = "Point inside Extrude on the right. Roll the wheel down or slide two fingers up to see more settings.";
  const labelTip = "If the toolbar covers the space below the face, place the label just inside the square, away from the circle.";
  const behaviors = {
    workspaces:{workspaceFallback}, design:{workspaceFallback},
    solid:{tip:"If the workspace menu is still open, press Esc once to close it."},
    "start-square":{confirmIfActive:{label:"I found the planes",target:{view:true}}},
    "start-circle":{confirmIfActive:{label:"I found the front face",target:{view:true}}},
    "finish-square":{confirmIfActive:editing}, "finish-circle":{confirmIfActive:editing},
    "open-extrude":{confirmIfActive:extruding}, "open-cut":{confirmIfActive:extruding},
    // A checklist can't cover the direction, and a quick OK can land between
    // two checks: undo a wrong Extrude and open the panel again.
    "make-cube":{commitsPanel:true,tip:panelTip,undoOnFailure:{id:"undo-wrong-cube",returnTo:"open-extrude",
      instruction:"Use Undo to remove this Extrude, then open Extrude again."}},
    "commit-cut":{commitsPanel:true,tip:"Look at the blue area. If it surrounds the circle, click × beside Profiles, then click inside the circle. Only the disk should turn blue. "+panelTip,undoOnFailure:{id:"undo-wrong-cut",returnTo:"open-cut",
      instruction:"Use Undo to remove this Extrude, then open Extrude again."}},
    browser:{watchBrowser:true},
    "base-plane":{lostInput:{cancelledStep:"start-square"}},
    side:{lostInput:{cancelledStep:"start-circle"},undoOnFailure:{id:"undo-wrong-plane",returnTo:"front",
      instruction:"Use Undo to remove this sketch. Return to Front View before starting another sketch."}},
    corner:{lostInput:rectangleEnded},
    "opposite-corner":{lostInput:rectangleEnded,cancelIfEmpty:pendingPoint("rectangle","line","rectangle"),
      undoOnFailure:{id:"undo-misplaced-rectangle",returnTo:"rectangle",
      instruction:"Use Undo to remove this rectangle and try its two corners again."}},
    rim:{cancelIfEmpty:pendingPoint("circle","circle","circle"),
      undoOnFailure:{id:"undo-wrong-circle",returnTo:"circle",
        instruction:"Use Undo to remove this circle. Choose a center with room on every side."}},
    "width-label":measure("width-edge",0),
    width:{pollTest:true,...measure("width-edge",0),tip:"If the number stays the same, click it once in the box and press Ctrl+A to select it."},
    "height-label":{...measure("height-edge",1),tip:"If the Sketch Palette is in the way, place the label just inside the rectangle."}, height:{pollTest:true,...measure("height-edge",1)},
    "end-rectangle":{exitSketchTool:true,undoUnexpected:extraShape("line",4,"end-rectangle")},
    "end-width":{exitSketchTool:true,undoUnexpected:extraMeasurement("end-width",1)},
    "end-tool":{exitSketchTool:true,undoUnexpected:extraShape("circle",1,"end-tool")},

    "height-edge":{undoUnexpected:{
      id:"undo-premature-height",returnTo:"end-width",instruction:"Use Undo to remove the extra dimension.",
      hint:"The line should highlight when selected. If a measurement follows the pointer, press Esc until it disappears, then select the line.",
      async detect({query}) {
        const sketch = await query({query:"sketch"});
        return sketch.dimensions.length > 1 ? "An extra dimension was added while selecting the side." : "";
      }
    }},
    "diameter-label":measure("circle-edge",0),
    diameter:{pollTest:true,...measure("circle-edge",0)},
    "end-diameter":{exitSketchTool:true,undoUnexpected:extraMeasurement("end-diameter",1)},
    "center-x-picks":{...measure("center-x-tool",1),tip:labelTip},
    "center-x":{pollTest:true,...measure("center-x-tool",1)},
    "center-y-picks":{...measure("center-y-picks",2),
      requiresTool:{command:"sketch.dimension",text:"Choose Sketch Dimension again so you can measure from the bottom edge."}},
    "center-y":{pollTest:true,...measure("center-y-picks",2)},
    "end-center":{exitSketchTool:true,undoUnexpected:extraMeasurement("end-center",3)}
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
