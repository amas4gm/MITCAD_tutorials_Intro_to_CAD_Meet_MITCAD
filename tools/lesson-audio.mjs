import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const course = fileURLToPath(new URL("../", import.meta.url));

function git(toolkit, ...args) {
  const result = spawnSync("git", ["-C", toolkit, ...args], { encoding: "utf8", windowsHide: true });
  if (result.error || result.status !== 0) {
    throw Error(`Cannot check the toolkit at ${toolkit}. Install Git and use a Git checkout. ${result.error?.message || result.stderr.trim()}`);
  }
  return result.stdout.trim();
}

export function runCourseAudio(command) {
  const { toolkit: url, revision } = JSON.parse(readFileSync(join(course, "tutorial-tools.json"), "utf8"));
  if (typeof revision !== "string" || !/^[0-9a-f]{40}$/.test(revision)) {
    throw Error("Set tutorial-tools.json revision to the full 40-character lowercase Git commit for this course.");
  }
  const toolkit = resolve(process.env.MITCAD_TUTORIAL_TOOLS || join(course, "../MitCAD-tutorial-tools"));
  const install = `Check out ${url} at ${revision} beside this course, or set MITCAD_TUTORIAL_TOOLS to that checkout.`;
  if (!existsSync(toolkit)) throw Error(install);
  if (git(toolkit, "rev-parse", "--show-prefix")) throw Error(install);
  const head = git(toolkit, "rev-parse", "HEAD");
  if (head !== revision) throw Error(`Toolkit revision mismatch: found ${head}, expected ${revision}. ${install}`);
  if (git(toolkit, "status", "--porcelain=v1", "--untracked-files=normal", "--", "audio")) {
    throw Error("Local changes exist in the toolkit audio directory. Use a clean checkout of the pinned revision to build this course.");
  }
  const script = join(toolkit, "audio", command);
  if (!existsSync(script)) throw Error(`The pinned toolkit does not contain audio/${command}.`);
  const child = spawnSync(process.execPath, [script, ...process.argv.slice(2), "--course", course], { stdio:"inherit", windowsHide:true });
  if (child.error) throw child.error;
  process.exitCode = child.status ?? 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) runCourseAudio("banks.mjs");
