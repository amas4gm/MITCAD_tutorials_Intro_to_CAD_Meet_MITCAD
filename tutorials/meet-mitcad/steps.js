"use strict";

// Each row describes one interaction. The page confirms observation steps;
// native done conditions confirm actions, and model checks confirm geometry.
const steps = [];
const inspectResult = {duration:3000, navigation:false};
// MITCAD 0.83 can't outline a panel's OK button. Pointing at a field near it
// outlines the wrong control and the callout covers OK, so a commit step
// targets the view and the text says where OK is.
const panelOK = {view:true};
let chapter;
function task(id, title, text, review, target, done, options = {}) {
  steps.push({ id, chapter, title, text, review, target, done, ...options });
}
function command(id, title, text, review, name, options = {}) {
  task(id, title, text, review, {command:name}, {command:name}, options);
}
function check(id, title, text, review, target, test, options = {}) {
  task(id, title, text, review, target, null, {test, ...options});
}

chapter = "Find your way around";
task("viewport", "The 3D viewport", "The 3D viewport is where you build and view your part. You’ll sketch on the grid and turn the view to see your cube from different sides.",
  null, {view:true}, null, {button:"OK"});
task("workspaces", "Open the workspace selector", "A workspace groups tools for one kind of job. Find the workspace selector on the toolbar. Choose “I found the selector” in the lesson, then open the selector.",
  "Design is for building shapes. Make prepares manufacturing work, Render makes pictures, and Drawing creates technical sheets.", {workspace_selector:true}, {opened:"workspace_selector"}, {confirmBefore:"I found the selector",verifyText:"Open the highlighted workspace selector."});
task("design", "Choose Design", "Find Design in the workspace selector. Choose it if needed. When you can point to the Design workspace, choose “I found Design” in the lesson.",
  "You are working on the model itself. The toolbar now offers tools for creating and changing its shape.", {workspace:"Design"}, {chosen:"Design"}, {confirmBefore:"I found Design",verifyText:"Choose Design in the highlighted workspace selector."});
task("solid", "Find the Solid tab", "Find Solid among the tabs in the Design toolbar. Select it if needed. When you can point to the Solid tab, choose “I found Solid” in the lesson.",
  "Solid contains tools for building objects with volume. Your cube will be one solid body.", {tab:"Solid"}, {activated:"Solid"}, {confirmBefore:"I found Solid",verifyText:"Select the highlighted Solid tab."});

chapter = "Sketch a square";
task("start-square", "Start your first sketch", "Click Create Sketch. A sketch is a flat drawing that can become a solid. If MITCAD is already showing the planes, find them and confirm in the lesson.",
  "MITCAD is waiting for a plane. The plane determines where the drawing sits in three-dimensional space.", {command:"sketch.create"}, {mode:"pick_plane"});
task("base-plane", "Choose the XY plane", "Click the XY origin plane. Look for the two axes marked X and Y.",
  "The sketch lies flat on XY. The point where its axes cross is the origin, a fixed reference for your first corner.", {plane:"XY"}, {plane:"XY"});
command("rectangle", "Choose 2-Point Rectangle", "Select 2-Point Rectangle in the sketch tools.", "MITCAD is waiting for the first of two opposite corners.", "sketch.rectangle");
task("corner", "Anchor the first corner", "Click where the sketch axes cross. Wait for the origin snap before clicking.",
  "The first corner is tied to the origin. It will stay there when you change the dimensions.", {view:true}, {point:"origin"});
task("opposite-corner", "Place the opposite corner", "Click in empty space above and to the right of the origin. Make the rectangle visibly wider than it is tall. An approximate size is fine.",
  "Four connected lines enclose a flat region. You’ll set its exact size with dimensions.", {view:true}, {point:["grid","free"]}, {test:"rectangle"});
task("end-rectangle", "Put down the Rectangle tool", "With the sketch focused, press Esc once, or right-click, to put down the Rectangle tool. The four lines should stay on screen.",
  "The rectangle stays in the sketch. You can now select an individual side.", {view:true}, null, {keys:["Esc"],button:"Rectangle tool ended"});
task("width-edge", "Select the horizontal side", "Click the middle of the top horizontal line, away from its corners. Look for the line running parallel to the X axis.",
  "The selected horizontal line spans the width of the rectangle.", {view:"sketch_curve"}, {pick:"sketch_curve"});
command("width-tool", "Start a dimension for the width", "With the top line selected, choose Sketch Dimension from the sketch toolbar.",
  "A dimension follows the pointer. Its arrows show which length you are measuring.", "sketch.dimension",
  {keepsSelection:"width-edge", selectionLostText:"The top line is no longer selected, so Sketch Dimension would measure something else. Select the top line again, then keep it selected."});
task("width-label", "Place the width label", "Click in empty space just above the middle of the top line. A box opens where you clicked.",
  "The box contains the current length of the horizontal side. You can replace that length with an exact measurement.", {view:true}, null, {button:"I see the width box"});
check("width", "Give the rectangle a 30 mm width", "In the width box, replace the current value with 30 mm and press Enter.",
  "The horizontal side now has a driving dimension of thirty millimeters.", {view:true}, "width", {keys:["Enter"],button:"Check width"});
task("end-width", "Put down the Dimension tool", "With the sketch focused, press Esc once, or right-click, to end Sketch Dimension.",
  "The width is recorded. You can now select a different side to set the height.", {view:true}, null, {keys:["Esc"],button:"Dimension tool ended"});
task("height-edge", "Select the vertical side", "Click the middle of the right vertical line, away from its corners. Look for the line running parallel to the Y axis.",
  "The selected vertical line spans the height of the rectangle.", {view:"sketch_curve"}, {pick:"sketch_curve"});
command("height-tool", "Start a dimension for the height", "With the right line selected, choose Sketch Dimension again.",
  "The arrows now measure the vertical side.", "sketch.dimension",
  {keepsSelection:"height-edge", selectionLostText:"The right line is no longer selected, so Sketch Dimension would measure something else. Select the right line again, then keep it selected."});
task("height-label", "Place the height label", "Click in empty space just to the right of the middle of the vertical line. Its value box opens there.",
  "This box controls the height. The width you set earlier stays at thirty millimeters.", {view:true}, null, {button:"I see the height box"});
check("height", "Give the rectangle a 30 mm height", "In the height box, replace the current value with 30 mm and press Enter.",
  "Both dimensions are thirty millimeters and the sketch has zero degrees of freedom. Its size and position are fully defined.", {view:true}, "square", {keys:["Enter"],button:"Check square"});
task("finish-square", "Finish the sketch", "Click Finish Sketch. If the sketch is already closed, find the finished profile in the viewport and confirm in the lesson.", "The four lines enclose a profile. That filled region is what you will extrude.", {command:"sketch.finish"}, {mode:"idle"}, {reviewPause:inspectResult});

chapter = "Build the cube";
task("open-extrude", "Open Extrude", "Find Extrude on the Solid toolbar and open it. If its panel is already open, locate the Distance field and confirm in the lesson.", "Extrude gives a flat profile depth. The command panel lets you choose its distance and operation.", {command:"solid.extrude"}, {started:"solid.extrude"});
task("square-profile", "Check the square profile", "Find Profiles in the Extrude panel. If it is empty, click inside the square. When Profiles lists one region, choose “One profile is selected” in the lesson.",
  "The selected region supplies the cross-section of the cube.", {input:"profiles"}, null, {button:"One profile is selected", test:"square-profile"});
task("depth", "Set the depth", "Find Distance in the Extrude panel and set it to 30 mm. Choose “Check distance” in the lesson while the panel is still open.", "The square now extends thirty millimeters in the third direction.", {input:"distance"}, {input:"distance",value:"30 mm"}, {confirmBefore:"Check distance",verifyText:"Set Distance to 30 mm in the open Extrude panel."});
task("base-op", "Choose New Body", "Scroll down in the Extrude panel to the Operation field. Choose New Body if needed.", "This first extrusion adds material and creates one body.", {input:"operation"}, null, {button:"New Body is selected"});
task("make-cube", "Commit the cube", "Click OK at the bottom of the Extrude panel.", "The result is one solid cube with thirty-millimeter edges.", panelOK, {command:"solid.extrude"}, {test:"cube",reviewPause:inspectResult});

chapter = "Explore your part";
task("browser", "Select the cube in the Browser", "In the Browser on the left, click the name Body1 beneath Bodies. Click the name itself, not the eye icon beside it, which hides the cube.",
  "The Browser organizes what is in the design. One solid body represents the whole cube.", {browser:"Body1"}, {pick:"body"}, {place:"right"});
task("timeline", "Read the Timeline", "Find the sketch and Extrude icons in the Timeline at the bottom left.", "The Timeline shows how the part was built, in order. The sketch came first and Extrude used it.", {timeline:true}, null, {place:"right",button:"I found both features"});
for (const [action,title,review] of [
  ["zoom","Zoom in or out","Zoom changes how large the cube looks on screen. Its measured size stays the same."],
  ["pan","Pan the view","Pan slides the view across the screen while the cube keeps the same orientation."],
  ["orbit","Orbit around the cube","Orbit turns your view around the part so you can inspect a different side."]
]) task(action,title,"Practice "+action+" in the viewport.",review,{view:true},{navigate:action},{navigate:action});
command("fit", "Bring the cube into view", "Use the Fit command to frame the cube.", "Fit brings the whole part back into view.", "view.fit");
command("front", "Look straight at a side", "Run Front View using the displayed shortcut or find Front View in command search.", "The flat square facing you is a vertical face of the cube.", "view.front");

chapter = "Sketch the hole";
task("start-circle", "Start the second sketch", "Click Create Sketch. If MITCAD is already asking for a plane or face, find the cube’s front face and confirm in the lesson.", "This time an existing flat face will support the sketch.", {command:"sketch.create"}, {mode:"pick_plane"});
task("side", "Choose the front face", "Click inside the square face facing you, away from its edges.", "This sketch is attached to a vertical face. Its circle will define what the second extrusion removes.", {plane:"face"}, {plane:"face"}, {test:"side"});
command("circle", "Choose Center Diameter Circle", "Select Center Diameter Circle.", "The first point locates the center. Diameter controls the distance across the circle.", "sketch.circle");
// The circle is drawn with two clicks and sized afterwards with Sketch
// Dimension, as the square was. Typing into the tool's own Diameter box
// fails in MITCAD 0.83 once the lesson pane has the keyboard: the digits
// switch views instead. Esc ending the Circle tool sends the learner back to
// choose it again; an Esc that only takes back the center is caught by the
// "circle-drawn" check, which asks for one more click.
const circleEnded = {tool:"sketch.circle", toolStep:"circle",
  toolText:"The Circle tool ended, so the unfinished circle is gone. Choose Center Diameter Circle again."};
const circlePoint = ["grid","free","origin","x_axis","y_axis","body_center","intersection"];
task("center", "Place the circle center", "Click near the middle of the face. Leave room for a 10 mm circle on every side.", "The circle now has a center. Next you will choose a rough size.", {view:true}, {point:circlePoint},
  {lostInput:circleEnded});
task("rim", "Draw the circle", "Move the pointer a little away from the center, then click on the face. Any size that stays inside the face is fine.", "The circle is drawn. Next you will give it an exact diameter.", {view:true}, {point:circlePoint},
  {test:"circle-drawn", lostInput:circleEnded});
task("end-tool", "End the circle tool", "With the sketch focused, press Esc once, or right-click, to leave the circle tool.", "The circle stays in the sketch. You can now select it to set its size.", {view:true}, null, {keys:["Esc"],button:"Circle tool ended"});
task("circle-edge", "Select the circle", "Click the circle’s outline, away from its center.", "The selected circle is what the dimension will measure.", {view:"sketch_curve"}, {pick:"sketch_curve"});
command("diameter-tool", "Start a dimension for the diameter", "With the circle selected, choose Sketch Dimension.", "For a circle, Sketch Dimension measures the diameter: the distance across through the center.", "sketch.dimension",
  {keepsSelection:"circle-edge", selectionLostText:"The circle is no longer selected, so Sketch Dimension would measure something else. Select the circle again, then keep it selected."});
task("diameter-label", "Place the diameter label", "Click in empty space just outside the circle. A box opens where you clicked.", "The box contains the circle’s current diameter. You can replace it with an exact measurement.", {view:true}, null, {button:"I see the diameter box"});
check("diameter", "Give the circle a 10 mm diameter", "In the diameter box, replace the current value with 10 mm and press Enter.", "The circle now has a driving diameter of ten millimeters. The radius is half that distance.", {view:true}, "diameter", {keys:["Enter"],button:"Check diameter"});
task("end-diameter", "Put down the Dimension tool", "With the sketch focused, press Esc once, or right-click, to end Sketch Dimension.", "The diameter is recorded. Next you will place the circle’s center by measuring from two edges of the face.", {view:true}, null, {keys:["Esc"],button:"Dimension tool ended"});
// The center is placed the way a hole is located in practice: measured from
// two edges of the face. Sketch Dimension takes the cube's edges and projects
// them into the sketch. 15 mm from two edges of a 30 mm face is its middle.
command("center-x-tool", "Start a dimension to an edge", "Choose Sketch Dimension again. Nothing needs to be selected first.", "Sketch Dimension can also measure from an edge of the cube to a point in your sketch.", "sketch.dimension");
task("center-x-picks", "Measure from the left edge", "Click the circle’s center point, then the left edge of the face. Then click in empty space below the face to place the label. A box opens where you clicked.",
  "The box shows how far the center is from the left edge.", {view:true}, null, {button:"I see the distance box"});
check("center-x", "Place the center 15 mm from the left edge", "In the distance box, replace the current value with 15 mm and press Enter.",
  "The center is now fifteen millimeters from the left edge: halfway across the 30 mm face.", {view:true}, "center-x", {keys:["Enter"],button:"Check distance"});
task("center-y-picks", "Measure from the bottom edge", "Still in Sketch Dimension, click the center point again, then the bottom edge of the face. Then click in empty space to the left of the face to place the label.",
  "This box shows how far the center is from the bottom edge.", {view:true}, null, {button:"I see the distance box"});
check("center-y", "Place the center 15 mm from the bottom edge", "In the distance box, replace the current value with 15 mm and press Enter.",
  "The center is fifteen millimeters from two edges, so it sits in the middle of the face. With its diameter, the circle is fully defined.", {view:true}, "circle", {keys:["Enter"],button:"Check circle"});
task("end-center", "Put down the Dimension tool", "With the sketch focused, press Esc once, or right-click, to end Sketch Dimension.", "The circle is centered on the face and can’t move.", {view:true}, null, {keys:["Esc"],button:"Dimension tool ended"});
task("finish-circle", "Finish the circle sketch", "Click Finish Sketch. If the sketch is already closed, find the finished profile in the viewport and confirm in the lesson.", "The circular region is ready to become a hole.", {command:"sketch.finish"}, {mode:"idle"}, {reviewPause:inspectResult});
chapter = "Cut the through-hole";
// The circle was drawn looking straight at the face, which shows the cut as a
// flat outline. Turn back to a 3D view first so the learner sees it go in.
command("cut-view", "Turn the view back to 3D", "Run Home view so you can see the cube at an angle while you cut.", "From this angle you can watch the cut go into the cube.", "view.home");
task("open-cut", "Open the second Extrude", "Open Extrude for the circular profile. If its panel is already open, locate the Distance field and confirm in the lesson.", "The same Extrude tool can remove material when its operation is Cut.", {command:"solid.extrude"}, {started:"solid.extrude"});
task("disk", "Select the disk", "If Profiles contains a selection, click the × beside Profiles to clear it. Click inside the circle, between its center and rim. Check that only the round disk is highlighted.", "Only material inside the circular boundary should be removed.", {input:"profiles"}, null, {button:"Only the disk is selected", test:"disk-profile"});
task("cut-op", "Choose Cut", "Scroll down in the Extrude panel to the Operation field and set it to Cut.", "Cut removes the selected profile from the existing solid.", {input:"operation"}, null, {button:"Cut is selected"});
task("extent", "Cut all the way through", "Set Extent to All.", "All extends the cut through the full thickness of the cube.", {input:"extent"}, null, {button:"All is selected"});
task("direction", "Check the cut direction", "Look at the preview. If the cut points away from the cube, use Flip to aim into the material.", "The preview should show one circular opening and material around it.", {input:"flip"}, null, {button:"The cut points inward"});
task("commit-cut", "Make the through-hole", "Click OK at the bottom of the Extrude panel.", "Your model has one solid body and a ten-millimeter hole through its side. The second extrusion removed material from the first.", panelOK, {command:"solid.extrude"}, {test:"cut",reviewPause:inspectResult});
command("home", "Inspect the finished part", "Run Home view to inspect your finished cube.", "You built a part from two fully defined sketches. Orbit around it to see the hole open on both sides.", "view.home", {reviewPause:{duration:3000,navigation:true}});

// Every panel field in this lesson is in the Extrude panel; the runtime names
// it when a field has to be scrolled into view.
steps.forEach(step => { if (step.target?.input) step.panel ??= "Extrude"; });
