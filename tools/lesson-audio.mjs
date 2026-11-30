// Convert between editable Ogg files and the offline media used by MITCAD's tutorial browser.
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const [operation, directory] = process.argv.slice(2);
if (!directory || !["pack", "unpack"].includes(operation)) {
  throw new Error("Usage: node tools/lesson-audio.mjs pack|unpack <recordings-directory>");
}
const banks = fileURLToPath(new URL("../tutorials/meet-mitcad/audio/", import.meta.url));
const prefix = "Object.assign(window.lessonRecordings ??= {}, ";
const suffix = ");\n";
const bankCount = 8;
const bankFile = n => join(banks, "voices-" + n + ".js");

if (operation === "pack") {
  const groups = Array.from({length:bankCount}, () => ({}));
  function add(relative, group) {
    const bytes = readFileSync(join(directory, relative));
    if (bytes.toString("ascii",0,4) !== "OggS") throw new Error("Expected Ogg audio in " + relative);
    groups[group][relative] = bytes.toString("base64");
  }
  for (const file of ["welcome.ogg","retry.ogg","undo.ogg"]) add(file,0);
  const instructionFiles = readdirSync(join(directory,"audio","tasks")).filter(name => name.endsWith(".ogg")).sort();
  for (const name of instructionFiles) {
    if (!/^[a-z0-9-]+\.ogg$/.test(name)) throw new Error("Unexpected recording name " + name);
    // Keep both voices for a step together and preserve assignments when steps are added.
    const group = [...name].reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) >>> 0, 0) % bankCount;
    add("audio/tasks/" + name, group);
    add("audio/" + name, group);
  }
  mkdirSync(banks,{recursive:true});
  groups.forEach((group,i) => writeFileSync(bankFile(i), prefix + JSON.stringify(group,null,2) + suffix));
} else {
  for (let i = 0; i < bankCount; i++) {
    const source = readFileSync(bankFile(i),"utf8").trimEnd();
    if (!source.startsWith(prefix) || !source.endsWith(");")) throw new Error("Invalid bank " + i);
    const group = JSON.parse(source.slice(prefix.length,-2));
    for (const [name, data] of Object.entries(group)) {
      if (!["welcome.ogg","retry.ogg","undo.ogg"].includes(name) && !/^audio\/(tasks\/)?[a-z0-9-]+\.ogg$/.test(name)) throw new Error("Unexpected path in bank");
      const path = join(directory,name);
      mkdirSync(dirname(path),{recursive:true});
      writeFileSync(path,Buffer.from(data,"base64"));
    }
  }
}
