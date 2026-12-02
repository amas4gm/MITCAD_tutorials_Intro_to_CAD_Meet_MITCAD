"use strict";

// The runtime supplies the interface and pacing. These are the checks and
// recovery steps that depend on this particular model and its feature order.
window.TutorialCourse = (() => {
  const near = (a,b,tolerance=.001) => Number.isFinite(a) && Math.abs(a-b)<tolerance;
  const indexOf = id => steps.findIndex(step => step.id === id);
  async function check(test,{query}) {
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

  const panelRecovery = TutorialRecovery.panels([
    {steps:["square-profile","depth","base-op","make-cube"],open:"open-extrude",commit:"make-cube",test:"cube",
      title:"Extrude",openTitle:"Open Extrude",command:"solid.extrude",sourceFeature:"sketch",resultFeature:"extrude",
      verifiedText:"The extrusion was already committed. MITCAD verified the 30 mm cube."},
    {steps:["disk","cut-op","extent","direction","commit-cut"],open:"open-cut",commit:"commit-cut",test:"cut",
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
    if (saved?.state === "in_progress" && [41,steps.length].includes(saved.steps) && saved.step > 1) {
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
    "opposite-corner":{undoOnFailure:{id:"undo-misplaced-rectangle",returnTo:"rectangle",
      instruction:"Use Undo to remove this rectangle and try its two corners again."}},
    width:{pollTest:true}, height:{pollTest:true},
    "end-rectangle":{exitSketchTool:true}, "end-width":{exitSketchTool:true}, "end-tool":{exitSketchTool:true},
    "width-edge":{guardPick:"body_vertex"}, "select-center":{guardPick:"origin"},
    "height-edge":{undoUnexpected:{
      id:"undo-premature-height",returnTo:"end-width",instruction:"Use Undo to remove the extra dimension.",
      hint:"The line should highlight when selected. If a measurement follows the pointer, press Esc until it disappears, then select the line.",
      async detect({query}) {
        const sketch = await query({query:"sketch"});
        return sketch.dimensions.length > 1 ? "An extra dimension was added while selecting the side." : "";
      }
    }},
    "make-cube":{commitsPanel:true}, "commit-cut":{commitsPanel:true},
    browser:{watchBrowser:true}, timeline:{timelineObservation:true},
    "place-circle":{alreadyValidText:"MITCAD already placed the shape. Check its dimensions below."}
  };
  async function prepareStep(step,{query,check}) {
    if (step.id === "fix-center" && !(await check("circle")))
      return {...step,target:{view:"sketch_point"},done:null,button:"Center is constrained"};
    if (step.id === "browser") {
      const bodies = await query({query:"bodies"});
      if (bodies.count !== 1) throw new Error("This exercise requires one cube. Restart this section to restore it.");
      return {...step,target:{browser:bodies.bodies[0].name || step.target.browser}};
    }
    return step;
  }
  return {
    title:"Intro to CAD: Meet MITCAD", shortTitle:"Intro to CAD",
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
    steps:steps.map(step => ({...step,...behaviors[step.id]})),
    check, restart, resume, panelRecovery, prepareStep
  };
})();
