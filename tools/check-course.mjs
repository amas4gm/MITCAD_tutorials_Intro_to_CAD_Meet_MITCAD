// Cross-check the authored course, its vendored runtime and every shipped recording.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import vm from "node:vm";

const root = fileURLToPath(new URL("../",import.meta.url));
const read = path => readFileSync(join(root,path));
const json = path => JSON.parse(read(path));
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const pin = json("tutorial-tools.json");
const dir = "tutorials/"+pin.id+"/";
const course = json(dir+"tutorial.json");
for (const [path, expected] of Object.entries(pin.assets)) {
  assert.equal(hash(read(dir+"runtime/"+path)),expected,path);
}
const context = vm.createContext({});
context.window = context;
function load(file) { vm.runInContext(read(dir+file).toString("utf8"),context,{filename:file}); }
for (const file of ["steps.js","dimension-check.js","runtime/recovery.js","course.js"]) load(file);
const steps = context.TutorialCourse.steps;
// Keep the packaged lesson self-contained. Authoring workspaces can also
// run the toolkit's cross-course checks on the assembled behaviors.
const tools = process.argv.find(arg => arg.startsWith("--tools-dir="))?.slice("--tools-dir=".length);
if (tools) {
  const {recoveryProblems} = await import(pathToFileURL(resolve(tools,"bin/check-recovery.mjs")));
  assert.deepEqual(recoveryProblems(steps),[]);
  console.log("Checked recovery destinations and behavior after merging step options.");
}
assert.equal(new Set(steps.map(s=>s.id)).size,steps.length,"Step IDs must be unique.");
const needed = new Set(["welcome.ogg","retry.ogg","undo.ogg"]);
for (const step of steps) {
  needed.add("audio/tasks/"+step.id+".ogg");
  if (step.review) needed.add("audio/"+step.id+".ogg");
}
const script = json("tools/narration/script.json");
const manifest = json("tools/narration/release-manifest.json");
assert.equal(manifest.courseVersion,course.version);
assert.equal(manifest.provenance.scriptSha256,hash(read("tools/narration/script.json")));
for (let i=0;i<8;i++) load("audio/voices-"+i+".js");
assert.deepEqual(new Set(Object.keys(context.lessonRecordings)),needed,"Audio banks must match the lesson.");
assert.equal(manifest.clips.length,needed.size);
assert.equal(script.clips.length,needed.size);
for (const [i,clip] of manifest.clips.entries()) {
  assert.equal(needed.delete(clip.path),true,clip.path);
  assert.equal(script.clips[i].path,clip.path);
  assert.equal(script.clips[i].text,clip.text);
  assert.equal(script.clips[i].source,clip.source);
  const file = Buffer.from(context.lessonRecordings[clip.path],"base64");
  assert.equal(file.toString("ascii",0,4),"OggS",clip.path);
  assert.equal(hash(file),clip.sha256,clip.path);
}
console.log(steps.length+" course steps and "+manifest.clips.length+" recordings match the pinned runtime and release manifest.");

const lesson = context.TutorialCourse;
const plain = value => JSON.parse(JSON.stringify(value));
const stepFor = id => steps.find(step => step.id === id);
const line = (id, start, end, construction = false) => ({id,type:"line",construction,geometry:{start,end}});
const rectangle = {uid:"F7",open:true,entities:[
  line("top",[0,7],[16,7]), line("left",[0,0],[0,7]), line("bottom",[0,0],[16,0]),
  line("right",[16,7],[16,0]), line("construction",[0,99],[16,99],true)
]};
const circle = {uid:"F18",open:true,entities:[
  {id:"origin",type:"point",at:[0,0]}, {id:"p42",type:"point",at:[4,5]}, {id:"rim",type:"point",at:[9,5]},
  {id:"c3",type:"circle",geometry:{center:[4,5],radius:5}}
]};
const api = {
  query:async request => request.query === "bodies" ? {count:1,bodies:[{uid:"F8.b0",name:"Practice cube"}]} : rectangle,
  cad:{state:async () => ({mode:"sketch",tool:"selection"})}
};
for (const [id,ref,sketch] of [
  ["width-edge",{sketch:"F7",curve:"top"},rectangle],
  ["height-edge",{sketch:"F7",curve:"right"},rectangle],
  ["circle-edge",{sketch:"F18",curve:"c3"},circle]
]) {
  const local = {...api,query:async () => sketch};
  const step = await lesson.prepareStep(stepFor(id),local);
  assert.deepEqual(plain(step.target),{entity:ref},id);
  assert.deepEqual(plain(step.done),{pick:ref},id);
  assert.equal(step.guardPick,undefined,id);
  if (id === "circle-edge") assert.deepEqual(plain(step.demoAt),[.854,.146],"aim at the outline");
  const distractor = {...ref,curve:"bottom"};
  for (const [selection,holding,expected] of [
    [[ref],true,null], [[ref],false,"review"], [[distractor],true,"retry"],
    [[{...ref,sketch:"F1"}],true,"retry"], [[distractor,ref],true,"retry"], [[],true,"retry"]
  ]) {
    const calls = [];
    const cad = {state:async () => ({mode:"sketch",tool:"selection",selection,guide:{holding}}),
      startStep:async guide => calls.push(plain(guide))};
    const error = await lesson.check(step.test,{...local,cad});
    assert.equal(Boolean(error),expected === "retry",id);
    if (expected) {
      assert.equal(calls[0].id,expected+"-"+id);
      assert.deepEqual(calls[0].target,{entity:ref});
    } else assert.equal(calls.length,0);
  }
}
await assert.rejects(lesson.prepareStep(stepFor("width-edge"),{...api,query:async () => ({...rectangle,entities:[]})}),/Could not identify/);
await assert.rejects(lesson.prepareStep(stepFor("height-edge"),{...api,cad:{state:async () => ({mode:"sketch",tool:"sketch.dimension"})}}),/Leave the drawing tool/);
assert.deepEqual(plain((await lesson.prepareStep(stepFor("rectangle"),api)).done),{tool_entered:"sketch.rectangle"});
for (const id of ["end-rectangle","end-width","end-tool","end-diameter","end-center"]) {
  const step = stepFor(id);
  assert.equal(step.exitSketchTool,true,"Tool exit must preserve the modeling input hold.");
  assert.equal(await lesson.check(step.test,api),"");
  assert.match(await lesson.check(step.test,{cad:{state:async () => ({mode:"sketch",tool:"sketch.dimension"})}}),/until the tool ends/);
  assert.match(await lesson.check(step.test,{cad:{state:async () => ({mode:"idle",tool:"selection"})}}),/Keep the sketch open/);
}
for (const id of ["diameter-tool","center-x-tool"])
  assert.deepEqual(plain((await lesson.prepareStep(stepFor(id),api)).done),{tool_entered:"sketch.dimension"},id);
// The hole's center is measured 15 mm from two edges of the face, not fixed
// wherever it was clicked.
const holeSketch = (center, dims, constrained = true, lines = ["left","bottom"]) => ({query:async q => q.query === "feature" ?
  {def:{entities:[{id:"c3",center:"p10"}],dimensions:lines.map((line,i) => ({id:"k"+i,line,type:"point_line_distance",point:"p10"}))}} :
  ({uid:"F3",solved:true,fully_constrained:constrained,dof:constrained ? 0 : 2,
  curves:{circle:1},profiles:[{area:Math.PI*25}],
  dimensions:[{type:"diameter",value:10,driven:false},...dims.map((value,i) => ({id:"k"+i,type:"point_line_distance",value,driven:false}))],
  entities:[{id:"c3",type:"circle",geometry:{center,radius:5}},
    {id:"left",type:"line",geometry:{start:[0,0],end:[0,30]}},
    {id:"bottom",type:"line",geometry:{start:[0,0],end:[30,0]}},
    {id:"right",type:"line",geometry:{start:[30,0],end:[30,30]}}]})});
assert.equal(await lesson.check("center-x",holeSketch([15,9],[15],false)),"");
assert.match(await lesson.check("center-x",holeSketch([9,9],[],false)),/15 mm/);
assert.equal(await lesson.check("circle",holeSketch([15,15],[15,15])),"");
assert.match(await lesson.check("circle",holeSketch([-15,15],[15,15])),/left edge/);
for (const line of ["right","bottom"])
  assert.match(await lesson.check("center-x",holeSketch([15,15],[15],false,[line])),/left edge/);
assert.match(await lesson.check("circle",holeSketch([15,15],[15,15],true,["left","right"])),/bottom edge/);
assert.match(await lesson.check("circle",holeSketch([15,9],[15],true)),/15 mm from the left edge and 15 mm from the bottom/);
assert.equal(stepFor("center-y").test,"circle");
// A wrong number or an extra dimension gets its own instruction.
const dims = list => ({query:async () => ({solved:true,curves:{circle:1},profiles:[{area:Math.PI*25}],dimensions:list,
  entities:[{id:"c3",type:"circle",geometry:{center:[9,9],radius:5}}]})});
assert.match(await lesson.check("diameter",dims([{type:"diameter",value:20,driven:false}])),/diameter is 20 mm.*Esc.*double-click the 20 mm/);
assert.match(await lesson.check("diameter",dims([{type:"diameter",value:10,driven:false},{type:"diameter",value:12,driven:false}])),/extra dimension.*Undo/);
assert.match(await lesson.check("center-x",dims([{type:"diameter",value:10,driven:false},{type:"distance",value:14,driven:false}])),/distance to the center is 14 mm.*15 mm/);
for (const id of ["width","height","diameter","center-x","center-y"]) assert.equal(stepFor(id).pollTest,true,id+" watches its value");
assert.equal(steps.some(step => step.done?.command === "sketch.constraint.fix"),false,"Locate the hole with dimensions, not Fix.");
// The circle is drawn by two clicks; one Esc between them leaves no circle.
const drawn = entities => ({query:async () => ({solved:true,curves:{circle:entities.length},dimensions:[],profiles:[],entities})});
assert.equal(await lesson.check("circle-drawn",drawn([{type:"circle",geometry:{center:[12,14],radius:5}}])),"");
assert.match(await lesson.check("circle-drawn",drawn([])),/no outline/);
assert.match(await lesson.check("circle-drawn",drawn(circle.entities.filter(e => e.type === "circle"))),/inside the face/);
assert.match(await lesson.check("center-x",holeSketch([12,15],[15],false)),/left edge/);
assert.match(await lesson.check("circle",holeSketch([15,15],[15],true)),/two 15 mm/);
for (const [id,kind] of [["opposite-corner","line"],["rim","circle"]]) {
  const {cancelIfEmpty,undoOnFailure} = stepFor(id);
  const has = n => ({query:async () => ({open:true,curves:{[kind]:n}})});
  assert.equal(await cancelIfEmpty.detect(has(0)),true);
  assert.equal(await cancelIfEmpty.detect(has(1)),false);
  assert.ok(undoOnFailure.returnTo);
}
for (const id of ["make-cube","commit-cut"]) {
  const step = stepFor(id);
  assert.equal(step.commitsPanel,true);
  assert.ok(step.undoOnFailure?.returnTo,"The merged step must keep its Undo guide");
}
for (const [normal,pass] of [[-1,true],[1,false],[0,false]]) {
  const query = async () => ({plane:{face:"side"},normal:[0,normal,0],origin:[0,0,0]});
  assert.equal(!(await lesson.check("side",{query})),pass);
}
assert.match(await lesson.check("circle-drawn",drawn([{id:"big",type:"circle",geometry:{center:[0,0],radius:20}}])),/inside the face/);
assert.equal(stepFor("rim").test,"circle-drawn");
assert.equal(stepFor("rim").lostInput.toolStep,"circle");
assert.equal(stepFor("diameter").test,"diameter");
assert.equal(steps.some(step => step.done?.field),false,"Don't ask for typing into a drawing tool's value box (MITCAD 0.83 sends the digits to view shortcuts).");
// Selection-dependent steps go back to their pick when the selection is lost.
for (const [id,pick] of [["width-tool","width-edge"],["height-tool","height-edge"],["diameter-tool","circle-edge"]]) {
  assert.equal(stepFor(id).keepsSelection,pick,id);
  assert.ok(stepFor(pick).done?.pick || stepFor(pick).test === pick,id);
}
// Profile confirmations check the picked regions where MITCAD reports them.
const profileApi = (selection, profiles) => ({cad:{state:async () => ({selection})},
  query:async () => ({profiles})});
const squareRegion = {sketch:"F7",region:"r1"}, ring = {sketch:"F7",region:"r2"};
assert.equal(await lesson.check("square-profile",profileApi([squareRegion],[{key:"r1",area:900}])),"");
assert.match(await lesson.check("square-profile",profileApi([squareRegion,ring],[])),/2 regions/);
assert.match(await lesson.check("disk-profile",profileApi([ring],[{key:"r2",area:900-Math.PI*25}])),/round disk/);
assert.equal(await lesson.check("disk-profile",profileApi([ring],[{key:"r2",area:Math.PI*25}])),"");
assert.equal(await lesson.check("disk-profile",profileApi([],[])),"","no reported picks: the cut check decides");
assert.deepEqual(plain(stepFor("timeline").target),{timeline:true});
assert.equal(stepFor("timeline").timelineObservation,undefined);
const browser = await lesson.prepareStep(stepFor("browser"),api);
assert.deepEqual(plain(browser.target),{browser:"Practice cube"});
assert.deepEqual(plain(browser.done),{pick:{body:"F8.b0"}});
// MITCAD 0.85: each Extrude is set up in one step, OK held until it matches.
for (const [id,test,want] of [["make-cube","square-profile",{profiles:1,distance:"30 mm",operation:"new_body"}],
  ["commit-cut","disk-profile",{profiles:1,extent:"through_all",operation:"cut"}]]) {
  const step = stepFor(id);
  assert.deepEqual(plain(step.target),{panel_button:"ok"},id);
  assert.equal(step.panelSetup.test,test,id);
  assert.deepEqual(Object.fromEntries(step.panelSetup.inputs.map(item => [item.key,item.value])),want,id);
}
assert.equal(steps.some(step => step.done?.command && step.target?.input),false,"An OK step points at OK, not a field.");
assert.equal(course.min_mitcad,"0.85.0");
assert.equal(stepFor("base-plane").lostInput.cancelledStep,"start-square");
assert.equal(stepFor("side").lostInput.cancelledStep,"start-circle");
for (const [id,expected] of [["end-width",1],["end-diameter",1],["end-center",3]]) {
  const guard = stepFor(id).undoUnexpected;
  const count = n => ({query:async () => ({dimensions:Array(n).fill({})})});
  assert.equal(await guard.detect(count(expected)),"");
  assert.match(await guard.detect(count(expected+1)),/measurement/);
  assert.equal(guard.returnTo,id);
}
assert.match(stepFor("commit-cut").panelSetup.readyText,/disk/);
const cutBody = volume => ({query:async q => q.query === "bodies" ?
  {count:1,solids:1,bodies:[{volume}]} :
  {status:"ok",operation:"cut",extent:{type:"through_all"}}});
assert.match(await lesson.check("cut",cutBody(Math.PI * 25 * 30)),/cylinder/);
assert.equal(await lesson.check("cut",cutBody(27000 - Math.PI * 25 * 30)),"");
const savedAt = (id,mode="idle") => ({mode,progress:{state:"in_progress",steps:steps.length,step:steps.indexOf(stepFor(id))+1}});
const opened = [];
const resumeApi = {
  cad:{endStep:async () => {},openDesign:async path => {opened.push(path);return {opened:"copy.mitcad"};},
    state:async () => ({design:"copy",mode:"idle"})},
  query:async () => ({count:0}),check:async test => test === "cube" ? "" : "no cut",pause:async () => {}
};
assert.equal(steps[await lesson.resume(savedAt("width","sketch"),resumeApi)].id,"start-square");
assert.equal(steps[await lesson.resume(savedAt("center-y","sketch"),resumeApi)].id,"front");
assert.equal(steps[await lesson.resume(savedAt("orbit"),resumeApi)].id,"orbit");
assert.equal(steps[await lesson.resume(savedAt("commit-cut"),{...resumeApi,check:async () => ""})].id,"home");
assert.deepEqual(opened,["designs/blank.mitcad","designs/cube.mitcad"]);
assert.equal(await lesson.restart.open(9,resumeApi),0);
assert.equal(steps[await lesson.restart.open(48,resumeApi)].id,"browser");
assert.deepEqual(opened.slice(2),["designs/blank.mitcad","designs/cube.mitcad"]);
console.log("Exact guide references, wrong/multiple picks, and native tool-state steps passed.");
