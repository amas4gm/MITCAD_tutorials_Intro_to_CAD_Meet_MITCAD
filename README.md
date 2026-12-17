# Intro to CAD 01: Meet MITCAD

Build a 30 mm cube from a fully constrained square. Sketch a Ø10 mm circle on its front face, constrain its position, then use a second Extrude to cut through the part.

This is the first course built with **MitCAD tutorial tools**. Its 51 steps and model checks belong to this repository. The shared toolkit supplies the compact blue UI, preference-aware hints, native guides, review timing, recovery helpers and recording tools. The course includes the runtime and audio for offline playback. [Toolkit](https://github.com/amas4gm/MitCAD-tutorial-tools) · [Pinned revision and runtime checksums](tutorial-tools.json)

## Open the lesson

This package requires **MITCAD 0.85.0 or newer** for panel checks and guided input. With the current tutorial browser component installed, open the Start page → **Tutorials → Sources → Add Source** and add:

```text
https://github.com/amas4gm/MITCAD_tutorials_Intro_to_CAD_Meet_MITCAD.git
```

Choose **Sources → Update** if the source was already installed. Start **Intro to CAD 01: Meet MITCAD**. On Windows, macOS and Linux without a browser sandbox, MitCad requires you to trust an external tutorial source before opening it. Only trust sources whose authors you know. [MitCad tutorial source policy](https://github.com/mitcad/Mitcad/blob/v0.83.0/docs/tutorials.md#trusted-sources)

## Lesson

The introduction explains CAD. The first lesson card introduces the 3D viewport, and OK opens the workspace tour. Learners choose the mouse or touchpad they are using. MITCAD supplies the active shortcuts and gestures for that device. The lesson shows keycaps and native overlay hints on supported targets. A gesture missing from the current configuration can be skipped. The workspace tour accommodates layouts without a workspace selector.

The blue lesson panels use the same accent as the input illustrations. If MitCad’s native guide callout covers a control, drag the callout aside for that step ([#1086](https://github.com/mitcad/Mitcad/issues/1086)). The Timeline exercise points to the Timeline again now that MitCad places its callout above the feature icons ([#1013](https://github.com/mitcad/Mitcad/issues/1013)). During the toolbar tour, the workspace selector, Design workspace and Solid tab stay highlighted until the learner confirms finding each one. MITCAD then verifies the selection. An already-active tab still gets its full instruction and discovery step.

Each task plays its instruction when it opens. Its spoken explanation starts as soon as the task succeeds. Most overviews open immediately. After finishing either sketch, creating the cube, or cutting the hole, the lesson shows a three-second countdown beside the model. MITCAD holds modeling commands, selections, and camera navigation during these four pauses. The final Home view also pauses for three seconds with camera navigation available for inspection. Replay repeats the current narration. Sound can be muted throughout. Modeling instructions sit on the left and the Browser exercise moves to the right.

Learners anchor one corner of a rough rectangle at the origin. The lesson reads the sketch coordinates to verify that the opposite corner is above and to the right and the rough rectangle is wider than it is tall. If the learner places it elsewhere, a guided Undo lets them redraw it in the same sketch. Learners then use Sketch Dimension on each side to set the width and height to 30 mm. The sketch must be fully constrained before extrusion.

MitCad highlights the exact top edge, right edge and circle outline in the learner’s sketch. A wrong pick does not advance the lesson, and the requested item must be selected on its own. The Browser exercise checks the cube’s actual body reference. These checks use native guide additions [#941](https://github.com/mitcad/Mitcad/issues/941) and [#940](https://github.com/mitcad/Mitcad/issues/940). The five tool-exit steps check for selection mode with the sketch still open. Drawing an extra rectangle or circle prompts Undo. Losing a first point prompts Esc to end the tool without undoing the sketch.

The lesson reads sketches, features and bodies in its own design. It checks the two dimensions, the square area, zero degrees of freedom, the supporting side face, the circle diameter, the extrusion settings and the final solid volume. The learner confirms visual observations and intermediate menu choices. The CAD engine checks the committed result before the lesson credits the feature.

If the learner closes Extrude early, the lesson checks the feature and solid. It can reopen the panel on the existing sketch after cancellation, or offer a review for an already-correct result. To select the cut profile, clear the existing selection and pick the disk inside the circle.

Restart this section opens an empty practice copy for the base exercise or a verified cube for the side-hole exercise. MITCAD handles any unsaved-design prompt. The lesson checks the exact filename of the newly opened copy before resuming. Continue uses the model and saved progress to return to a usable section. The intro render shows the reference geometry.

## If you lose your place

* If the planes disappear, choose Create Sketch again when the lesson highlights it.
* Choose **More ↓** to read below the task and **Top ↑** to return. If you do not see a box for the number, choose **No box? Try again**. Follow the steps to close the tool and turn the view back. If a number is already on the sketch, press Esc, double-click the number, type the value and press Enter.
* If a toolbar or palette covers the label position, place the label just inside the sketch, away from its edges and the circle.
* In Extrude, point into the panel and roll the wheel down to see more settings. Before cutting, look for blue **inside** the circle. If blue surrounds the circle, clear **Profiles** with × and click inside the circle. A cylinder means the surrounding region was cut. Use Undo and reopen Extrude.

Authors can reproduce these cases using [the toolkit checks](https://github.com/amas4gm/MitCAD-tutorial-tools/blob/main/docs/failure-cases.md). Check both references to the circle center even when its starting coordinates happen to be correct.

## Distribution review

### Windows author preview

The toolkit includes a Windows preview and a manual launch procedure for a reviewed local course. Use the current MitCad release when testing this course. [Windows and Linux author testing](https://github.com/amas4gm/MitCAD-tutorial-tools/blob/main/docs/testing.md)

MITCAD 0.78's native UI test driver can open a contributor's own work-in-progress course on Windows. Use a separate temporary settings, tutorials, library cache and browser profile for that session. Set its tutorial source to the local Git repository containing the revision under test. The driver opens the tutorial card, waits for the page to report a live bridge and ends its script with `stay` so the author can complete the lesson by hand.

For that process, the upstream harness sets `MITCAD_TEST_INPUT` to its driver script and `MITCAD_TEST_UNSANDBOXED_TUTORIALS=1` to allow the reviewed test source. These are developer test settings. Keep them scoped to the test process and use a fresh snapshot when testing an edit. [MITCAD browser component and test policy](https://github.com/mitcad/Mitcad/blob/v0.78.0/docs/development.md#the-web-browser-component) · [Upstream tutorial UI test](https://github.com/mitcad/Mitcad/blob/v0.78.0/tools/ui-tutorials-test.py)

### Upstream submission

AMAS4GM dedicates its rights in this course, including the scripts, recordings, illustrations, lesson code and practice designs, to the public domain under CC0 1.0 Universal. You may redistribute, adapt and use the course for AI training. [Course dedication](LICENSE)

Before an upstream contribution, review the full lesson in the native Linux tutorial pane with both devices and both window layouts. Check a wrong plane, an off-origin corner, a wrongly sized field, an incomplete cut, held input during review, audio, and resuming an interrupted sketch. On each exact-pick step, try a nearby wrong target, then try adding the right entity to another selection. Only the requested entity alone should advance the lesson.

[MITCAD tutorial authoring guide](https://github.com/mitcad/Mitcad/blob/v0.83.0/docs/tutorials.md) · [AMAS4GM reference courses](https://github.com/amas4gm/amas4gm-courses)

### Develop this course

Place the toolkit beside this course and check out the revision in `tutorial-tools.json`. Edit `steps.js`, `course.js` and the course-specific checks in `tutorials/meet-mitcad/`. To adopt a shared fix, run the toolkit’s `sync` command with `--update` and test the completed course again.

```powershell
$pin = Get-Content tutorial-tools.json -Raw | ConvertFrom-Json
git clone $pin.toolkit ../MitCAD-tutorial-tools
git -C ../MitCAD-tutorial-tools checkout --detach $pin.revision
node ../MitCAD-tutorial-tools/bin/tutorial.mjs check .
node tools/check-course.mjs --tools-dir=../MitCAD-tutorial-tools
```

### Edit the narration

The 104 clips cover the introduction, 51 step instructions, 50 reviews, and retry and Undo feedback. The viewport introduction advances directly with OK. Use device-neutral wording for shortcuts or gestures that depend on the learner’s preferences. [Narration script](tools/narration/script.json)

The voice is `af_heart` from Kokoro 82M, model `onnx-community/Kokoro-82M-v1.0-ONNX`, running locally with q8 CPU inference. With the pinned toolkit checkout, Node.js 24 and FFmpeg with Vorbis, run from the course directory:

```powershell
npm.cmd ci --prefix ../MitCAD-tutorial-tools/audio
node tools/narration/render.mjs --cache ../mitcad-voice-cache --out ../mitcad-recordings --download --pack
```

For subsequent offline renders, omit `--download`. Set `--ffmpeg` to the full executable path when needed. Unchanged clips are reused. [Desktop setup and pronunciation guide](https://github.com/amas4gm/MitCAD-tutorial-tools/blob/main/docs/audio.md) · [Narration release manifest](tools/narration/release-manifest.json)
