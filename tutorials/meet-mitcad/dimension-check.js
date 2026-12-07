"use strict";

window.RectangleDimensions = (() => {
  const near = (a, b, tolerance = .001) => Number.isFinite(a) && Math.abs(a - b) < tolerance;

  function placementProblem(x, y) {
    if (!(x > 0 && y > 0)) return "Place the opposite corner above and to the right of the origin.";
    if (x <= y || near(x,y)) return "Move farther to the right than up so the rough rectangle is wider than it is tall.";
    return "";
  }

  async function check(stage, query) {
    const sketch = await query({query:"sketch"});
    if (sketch.plane !== "xy" || !sketch.solved || sketch.error || sketch.curves.line !== 4 || sketch.profiles.length !== 1)
      return "Draw one closed rectangle on the XY plane, starting at the origin.";
    const feature = await query({query:"feature", name:sketch.uid});
    const constraints = (feature.def.constraints || []).filter(c => c.active !== false);
    const linesFor = axis => new Set(constraints.filter(c => c.type === axis).map(c => c.line));
    const horizontal = linesFor("horizontal"), vertical = linesFor("vertical");
    if (horizontal.size !== 2 || vertical.size !== 2)
      return "Use 2-Point Rectangle so that both pairs of sides stay horizontal or vertical.";
    if (stage === "rectangle") {
      const points = (feature.def.entities || []).filter(e => e.type === "point").map(e => e.at);
      if (!points.length || points.some(p => !p || !Number.isFinite(p[0]) || !Number.isFinite(p[1])))
        return "MITCAD could not verify the corners of the rough rectangle.";
      const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
      if (!near(Math.min(...xs),0) || !near(Math.min(...ys),0))
        return "Place the opposite corner above and to the right of the origin.";
      const placement = placementProblem(Math.max(...xs),Math.max(...ys));
      if (placement) return placement;
      return sketch.dof === 2 ? "" : "Start the rectangle at the origin and click in empty space for its other corner. Leave both sizes free.";
    }
    // The sketch summary gives the solved measure and the feature definition
    // identifies the line measured by that same dimension. A 30 mm height
    // must never pass as a 30 mm width, even when the drawn shape looks square.
    const dimensions = feature.def.dimensions || [];
    const sized = lines => sketch.dimensions.some(d =>
      d.type === "length" && !d.driven && d.active !== false && near(d.value, 30) &&
      dimensions.some(def => def.id === d.id && lines.has(def.line)));
    // Enter closes the value box, so a wrong number needs a different instruction.
    const lengths = sketch.dimensions.filter(d => !d.driven && d.active !== false);
    if (lengths.length > (stage === "width" ? 1 : 2))
      return "The sketch has an extra dimension. Press Undo (Ctrl+Z) until only the ones the lesson asked for are left.";
    const wrong = lengths.find(d => d.type === "length" && !near(d.value, 30));
    if (wrong) {
      const value = Math.round(wrong.value * 100) / 100 + " mm";
      return "A side is " + value + ". Press Esc to put down Sketch Dimension, then double-click the " + value + " value, type 30 mm and press Enter.";
    }
    if (!sized(horizontal)) return "Give a horizontal side a driving length of 30 mm. Pick the line itself between its corners.";
    if (stage === "width") return "";
    if (!sized(vertical)) return "Give a vertical side a driving length of 30 mm. Pick the line itself between its corners.";
    if (!sketch.fully_constrained || sketch.dof !== 0) return "The square can still move. Its first corner needs the origin snap.";
    if (!near(sketch.profiles[0].area, 900, .01)) return "The square should enclose one 30 by 30 mm region.";
    return "";
  }

  return {check};
})();
