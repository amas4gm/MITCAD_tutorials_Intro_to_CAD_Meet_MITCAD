// Cross-check the authored course, its vendored runtime and every shipped recording.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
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
