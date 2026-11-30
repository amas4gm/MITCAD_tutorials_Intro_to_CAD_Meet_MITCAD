import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { parseArgs } from "node:util";
import vm from "node:vm";
import { env } from "@huggingface/transformers";
import { KokoroTTS } from "kokoro-js";

const here = dirname(fileURLToPath(import.meta.url));
const repository = resolve(here, "../..");
const { values } = parseArgs({
  options: {
    cache: { type: "string" },
    out: { type: "string" },
    ffmpeg: { type: "string", default: "ffmpeg" },
    download: { type: "boolean", default: false },
    pack: { type: "boolean", default: false }
  }
});
if (!values.cache || !values.out) throw Error("Pass --cache <model-cache> and --out <work-directory>. Add --download for the first model fetch and --pack to update the lesson.");
const cache = resolve(values.cache);
const work = resolve(values.out);
for (const directory of [work, cache]) {
  const rel = relative(repository, directory);
  if (!isAbsolute(rel) && rel !== ".." && !rel.startsWith(".." + sep)) {
    throw Error("Keep the render and model caches outside the course repository.");
  }
}
mkdirSync(work, { recursive: true });
env.cacheDir = cache;
env.localModelPath = cache;
env.allowRemoteModels = values.download;
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const hashFile = file => sha(readFileSync(file));
const json = file => JSON.parse(readFileSync(file, "utf8"));

function writeAtomic(file, bytes) {
  mkdirSync(dirname(file), { recursive: true });
  const temp = file + "." + process.pid + ".tmp";
  writeFileSync(temp, bytes);
  renameSync(temp, file);
}

function execute(command, args, cwd) {
  const run = spawnSync(command, args, { cwd, encoding: "utf8", windowsHide: true });
  if (run.error) throw run.error;
  if (run.status !== 0) throw Error(command + " failed: " + run.stderr);
  return run.stdout;
}

const ffmpegVersion = execute(values.ffmpeg, ["-version"]).split(/\r?\n/)[0];
const rules = {
  maxChars: 240, chunking: "sentence groups, then words", rate: 24000,
  channels: 1, codec: "libvorbis", quality: 2, version: 1
};
const scriptFile = join(here, "script.json");
const scriptChecksum = hashFile(scriptFile);
const script = json(scriptFile).clips;
const ids = vm.runInNewContext(readFileSync(join(repository,"tutorials/meet-mitcad/steps.js"),"utf8")+"\nsteps.map(s=>s.id)");
if (new Set(ids).size!==ids.length || ids.some(id=>!/^[a-z0-9-]+$/.test(id))) throw Error("Lesson steps need distinct alphanumeric, hyphenated IDs.");
const expected = new Set(["welcome.ogg","retry.ogg","undo.ogg",...ids.flatMap(id=>["audio/"+id+".ogg","audio/tasks/"+id+".ogg"])]);
if (!Array.isArray(script) || script.length !== expected.size) throw Error("The recording script must cover every lesson instruction, review, and welcome.");
for (const clip of script) {
  if (!expected.delete(clip.path) || !clip.text?.trim() || !clip.source) throw Error("Invalid or repeated recording: "+clip.path);
}

function splitText(text) {
  const groups = [];
  let current = "";
  function append(piece) {
    if (current && current.length + 1 + piece.length > rules.maxChars) {
      groups.push(current);
      current = "";
    }
    current += (current ? " " : "") + piece;
  }
  for (const { segment } of new Intl.Segmenter("en", { granularity: "sentence" }).segment(text)) {
    const sentence = segment.trim();
    if (sentence.length <= rules.maxChars) append(sentence);
    else sentence.split(/\s+/).forEach(append);
  }
  if (current) groups.push(current);
  return groups;
}

const model = "onnx-community/Kokoro-82M-v1.0-ONNX", voice = "af_heart", dtype = "q8", speed = 1;
console.log("Loading "+model+" on CPU");
const tts = await KokoroTTS.from_pretrained(model,{dtype,device:"cpu"});
const packageRoot = resolve(dirname(fileURLToPath(import.meta.resolve("kokoro-js"))),"..");
const modelRoot = join(cache,model);
const assets = Object.fromEntries(["config.json","tokenizer.json","tokenizer_config.json","onnx/model_quantized.onnx"]
  .map(name=>[name, hashFile(join(modelRoot,name))]));
assets["af_heart.bin"] = hashFile(join(packageRoot,"voices","af_heart.bin"));
const engine = {package:"kokoro-js",version:json(join(packageRoot,"package.json")).version,model,voice,dtype,device:"cpu",speed,assets};
const recordings = join(work,"recordings");
const result=[];
for (const [i,clip] of script.entries()) {
  const chunks = splitText(clip.text);
  const key = sha(JSON.stringify({text:clip.text,chunks,engine,rules,ffmpegVersion}));
  const folder=join(work,"chunks",clip.path.slice(0,-4),key);
  const receipt=join(folder,"encoded.json"), output=join(recordings,clip.path);
  let entry=existsSync(receipt) ? json(receipt) : null;
  if (!entry || !existsSync(output) || hashFile(output)!==entry.sha256) {
    mkdirSync(folder,{recursive:true});
    let samples=0;
    const names=[];
    for (const [j,text] of chunks.entries()) {
      const name=String(j+1).padStart(3,"0")+".wav";
      const file=join(folder,name), infoPath=file+".json";
      let info=existsSync(infoPath) ? json(infoPath) : null;
      if (!info || !existsSync(file) || hashFile(file)!==info.sha256) {
        const audio=await tts.generate(text,{voice,speed});
        if (audio.sampling_rate!==rules.rate || !audio.audio.length) throw Error("Unexpected Kokoro output for "+clip.path);
        const tempWav=file+"."+process.pid+".wav";
        await audio.save(tempWav);
        info={samples:audio.audio.length,sha256:hashFile(tempWav)};
        renameSync(tempWav,file);
        writeAtomic(infoPath,JSON.stringify(info));
      }
      names.push(name); samples+=info.samples;
    }
    const list=join(folder,"concat.txt");
    writeAtomic(list,names.map(name=>"file '"+name+"'").join("\n")+"\n");
    mkdirSync(dirname(output),{recursive:true});
    const temp=output+"."+process.pid+".tmp";
    execute(values.ffmpeg,["-hide_banner","-loglevel","error","-y","-f","concat","-safe","1","-i","concat.txt",
      "-map","0:a:0","-map_metadata","-1","-ac","1","-ar","24000","-c:a","libvorbis","-q:a","2","-f","ogg",temp],folder);
    execute(values.ffmpeg,["-v","error","-xerror","-i",temp,"-f","null","-"]);
    renameSync(temp,output);
    entry={sha256:hashFile(output),seconds:Number((samples/rules.rate).toFixed(4)),chunks:names.length};
    writeAtomic(receipt,JSON.stringify(entry));
  }
  const sourcePath="tutorials/meet-mitcad/"+(clip.path==="welcome.ogg" ? "index.html" : ["retry.ogg","undo.ogg"].includes(clip.path) ? "lesson.js" : "steps.js");
  result.push({...clip,sourcePath,...entry,renderKey:key});
  console.log((i+1)+"/"+script.length+" "+clip.path+" "+entry.seconds+"s");
}
const course=json(join(repository,"tutorials/meet-mitcad/tutorial.json"));
const manifest={courseVersion:course.version,engine,encoding:{...rules,ffmpegVersion},provenance:{
  text:"Original AMAS4GM Meet MITCAD tutorial instructions, review explanations, and welcome transcript, with speech pronunciation edits.",
  script:"tools/narration/script.json",scriptSha256:scriptChecksum,
  modelPage:"https://huggingface.co/"+model,
  originalModel:"https://huggingface.co/hexgrad/Kokoro-82M",
  voiceAsset:"https://unpkg.com/kokoro-js@1.2.1/voices/af_heart.bin",
  voiceSha256:assets["af_heart.bin"],
  voiceTable:"https://huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md",
  distributionLicense:course.license,
  dedication:"AMAS4GM dedicates its rights in the original tutorial scripts and rendered lesson recordings under the course license, including reuse for AI training.",
  voiceProvenance:"Published stock af_heart voice asset bundled with kokoro-js 1.2.1."
},clips:result};
const data=JSON.stringify(manifest,null,2)+"\n";
writeAtomic(join(work,"release-manifest.json"),data);
if (values.pack) {
  if (hashFile(scriptFile)!==scriptChecksum) throw Error("The narration script changed during rendering. Run again to render its updated clips.");
  // Include exactly the current script, even when an older script left extra
  // files in the editable recordings directory.
  const staging=mkdtempSync(join(work,"pack-"));
  try {
    for (const clip of result) {
      const file=join(staging,clip.path);
      mkdirSync(dirname(file),{recursive:true});
      copyFileSync(join(recordings,clip.path),file);
      if (hashFile(file)!==clip.sha256) throw Error("Recording changed during packaging: "+clip.path);
    }
    execute(process.execPath,[join(repository,"tools/lesson-audio.mjs"),"pack",staging]);
    writeAtomic(join(here,"release-manifest.json"),data);
  } finally {
    if (dirname(staging)===work) rmSync(staging,{recursive:true,force:true});
  }
}
console.log("Verified "+result.length+" recordings"+(values.pack?" and packed the lesson.":"."));
