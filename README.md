# Intro to CAD: Meet MITCAD

Build a 30 mm cube from a fully constrained square. Sketch a Ø10 mm circle on its front face, constrain its position, then use a second Extrude to cut through the part.

## Open the lesson

This package targets **MITCAD 0.78.0**. On a supported Linux installation with the sandboxed tutorial browser component, open the Start page → **Tutorials → Sources → Add Source** and add:

```text
https://github.com/amas4gm/MITCAD_tutorials_Intro_to_CAD_Meet_MITCAD.git
```

Choose **Sources → Update** if the source was already installed. Start **Intro to CAD: Meet MITCAD**. Version 0.78 restricts external sources on Windows and macOS. On those platforms the public MITCAD tutorials repository is the supported distribution route. [MITCAD tutorial policy](https://github.com/mitcad/Mitcad/blob/v0.78.0/docs/tutorials.md#what-a-page-cannot-do)

## Lesson

The introduction explains CAD before the workspace tour. Learners choose the mouse or touchpad they are using. MITCAD supplies the active shortcuts and gestures for that device. The lesson shows keycaps and native overlay hints on supported targets. A gesture missing from the current configuration can be skipped. The workspace tour accommodates layouts without a workspace selector.

The blue lesson panels use the same accent as the input illustrations. During the toolbar tour, the workspace selector, Design workspace and Solid tab stay highlighted until the learner confirms finding each one. MITCAD then verifies the selection. An already-active tab still gets its full instruction and discovery step.

Each task plays its instruction when it opens. A successful step starts its spoken explanation, leaves the result visible for three seconds, then moves the lesson to the center for review. Replay repeats the current instruction or explanation. Sound can be muted throughout. Modeling instructions sit on the left and the Browser exercise moves to the right.

Learners anchor one corner of a rough rectangle at the origin. The lesson reads the sketch coordinates to verify that the opposite corner is above and to the right and the rough rectangle is wider than it is tall. If the learner places it elsewhere, a guided Undo lets them redraw it in the same sketch. Learners then use Sketch Dimension on each side to set the width and height to 30 mm. The sketch must be fully constrained before extrusion.

During the three tool-exit instructions, MITCAD keeps drawing clicks blocked while Esc remains available. The next horizontal-edge or circle-center instruction waits for a native selection. If the Dimension tool is still active and the learner adds a dimension too early on the vertical-edge step, the lesson offers Undo and checks the sketch again.

The lesson reads sketches, features and bodies in its own design. It checks the two dimensions, the square area, zero degrees of freedom, the supporting side face, the circle diameter, the extrusion settings and the final solid volume. The learner confirms visual observations and intermediate menu choices. The CAD engine checks the committed result before the lesson credits the feature.

If the learner closes Extrude early, the lesson checks the feature and solid. It can reopen the panel on the existing sketch after cancellation, or offer a review for an already-correct result. To select the cut profile, clear the existing selection and pick the disk inside the circle.

Restart this section opens an empty practice copy for the base exercise or a verified cube for the side-hole exercise. MITCAD handles any unsaved-design prompt. The lesson checks the exact filename of the newly opened copy before resuming. Continue uses the model and saved progress to return to a usable section. The intro render shows the reference geometry.

## Distribution review

### Windows author preview

MITCAD 0.78's native UI test driver can open a contributor's own work-in-progress course on Windows. Use a separate temporary settings, tutorials, library cache and browser profile for that session. Set its tutorial source to the local Git repository containing the revision under test. The driver opens the tutorial card, waits for the page to report a live bridge and ends its script with `stay` so the author can complete the lesson by hand.

For that process, the upstream harness sets `MITCAD_TEST_INPUT` to its driver script and `MITCAD_TEST_UNSANDBOXED_TUTORIALS=1` to allow the reviewed test source. These are developer test settings. Keep them scoped to the test process and use a fresh snapshot when testing an edit. [MITCAD browser component and test policy](https://github.com/mitcad/Mitcad/blob/v0.78.0/docs/development.md#the-web-browser-component) · [Upstream tutorial UI test](https://github.com/mitcad/Mitcad/blob/v0.78.0/tools/ui-tutorials-test.py)

### Upstream submission

AMAS4GM dedicates its rights in this course, including the scripts, recordings, illustrations, lesson code and practice designs, to the public domain under CC0 1.0 Universal. You may redistribute, adapt and use the course for AI training. [Course dedication](LICENSE)

Before an upstream contribution, review the full lesson in the native Linux tutorial pane with both devices and both window layouts. Check a wrong plane, an off-origin corner, a wrongly sized field, an incomplete cut, held input during review, audio, and resuming an interrupted sketch.

[MITCAD tutorial authoring guide](https://github.com/mitcad/Mitcad/blob/v0.78.0/docs/tutorials.md) · [AMAS4GM reference courses](https://github.com/amas4gm/amas4gm-courses)

### Editing the narration

Edit the spoken text in [the narration script](tools/narration/script.json). It contains the introduction and an instruction and explanation for each of the 49 steps. Each entry names the destination clip and the lesson text it follows. Keep the learner-facing text and recording in sync. For configurable commands and gestures, the recording refers to the controls displayed by MITCAD so it works with the learner's device and bindings.

The voice is `af_heart` from Kokoro 82M. Generation uses `kokoro-js@1.2.1`, model `onnx-community/Kokoro-82M-v1.0-ONNX`, 8-bit quantization (`q8`) and the CPU. On Windows, use Node.js 24 and FFmpeg with the `libvorbis` encoder. From the repository root, run these commands in PowerShell.

```powershell
Push-Location tools/narration
npm.cmd install kokoro-js@1.2.1
Pop-Location
node tools/narration/render.mjs --cache ../mitcad-voice-cache --out ../mitcad-recordings --download
```

The first run downloads the model. The renderer loads it once per batch. It splits long passages into numbered mono 24 kHz WAV files, joins them in order and encodes each clip as Ogg Vorbis. Listen to the changed Ogg files in `../mitcad-recordings/recordings/`. After an interruption or script edit, rerun with the same directories. The renderer checks the text, voice settings, model assets and saved audio checksums before reusing a clip. This command works offline and updates the eight audio banks that ship with the lesson.

```sh
node tools/narration/render.mjs --cache ../mitcad-voice-cache --out ../mitcad-recordings --pack
```

If FFmpeg is outside your executable search path, pass `--ffmpeg` followed by its full path.

The release manifest records each clip’s spoken text, source, duration and checksum, together with the Kokoro model and stock voice used to synthesize it. The scripts were written for this course. [Narration release manifest](tools/narration/release-manifest.json)
