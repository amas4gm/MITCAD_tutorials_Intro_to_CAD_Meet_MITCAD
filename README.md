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

Learners anchor one corner of a rough rectangle at the origin, then use Sketch Dimension on its horizontal and vertical edges to set each side to 30 mm. The sketch must be fully constrained before extrusion.

The lesson reads sketches, features and bodies in its own design. It checks the two dimensions, the square area, zero degrees of freedom, the supporting side face, the circle diameter, the extrusion settings and the final solid volume. The learner confirms visual observations and intermediate menu choices. The CAD engine checks the committed result before the lesson credits the feature.

Restart this section opens an empty practice copy for the base exercise or a verified cube for the side-hole exercise. MITCAD handles any unsaved-design prompt. Continue uses the model and saved progress to return to a usable section. The intro render shows the reference geometry.

## Distribution review

### Windows author preview

MITCAD 0.78's native UI test driver can open a contributor's own work-in-progress course on Windows. Use a separate temporary settings, tutorials, library cache and browser profile for that session. Set its tutorial source to the local Git repository containing the revision under test. The driver opens the tutorial card, waits for the page to report a live bridge and ends its script with `stay` so the author can complete the lesson by hand.

For that process, the upstream harness sets `MITCAD_TEST_INPUT` to its driver script and `MITCAD_TEST_UNSANDBOXED_TUTORIALS=1` to allow the reviewed test source. These are developer test settings. Keep them scoped to the test process and use a fresh snapshot when testing an edit. [MITCAD browser component and test policy](https://github.com/mitcad/Mitcad/blob/v0.78.0/docs/development.md#the-web-browser-component) · [Upstream tutorial UI test](https://github.com/mitcad/Mitcad/blob/v0.78.0/tools/ui-tutorials-test.py)

### Upstream submission

The manifest retains the original review license identifier. Confirm the distribution license for text and media before an upstream contribution. Review the full lesson in the native Linux tutorial pane with both devices and both window layouts. Check a wrong plane, an off-origin corner, a wrongly sized field, an incomplete cut, held input during review, audio, and resuming an interrupted sketch.

[MITCAD tutorial authoring guide](https://github.com/mitcad/Mitcad/blob/v0.78.0/docs/tutorials.md) · [AMAS4GM reference courses](https://github.com/amas4gm/amas4gm-courses)

### Editing the narration

Recordings are Ogg Vorbis. The lesson supplies a typed audio data URL to MITCAD's embedded browser because direct local media files can fail to start on Windows. From the repository root, run `node tools/lesson-audio.mjs unpack recordings` to extract the original Ogg files. Instructions are in `recordings/audio/tasks`, explanations are in `recordings/audio`, and the introduction is `recordings/welcome.ogg`. After replacing a clip, run `node tools/lesson-audio.mjs pack recordings` to rebuild the eight offline audio files.
