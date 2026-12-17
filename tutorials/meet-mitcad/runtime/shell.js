"use strict";

// Build the same accessible controls for every course without network access.
// Text fields are plain text, including text read from the learner's settings.
(() => {
  const course = window.TutorialCourse;
  if (!course) throw new Error("Load course.js before runtime/shell.js.");
  const intro = course.intro || {}, finish = course.finish || {};
  const recordings = window.lessonRecordings || {};
  const escape = value => String(value ?? "").replaceAll("&","&amp;").replaceAll("<","&lt;")
    .replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");
  // Glossary words in the welcome and finish text are marked like the lesson's.
  const glossary = window.LessonGlossary;
  const rich = value => glossary ? glossary.html(value) : escape(value);
  const glossaryEntries = glossary ? glossary.used([intro.lead, ...(intro.sections || []).map(section => section.text),
    ...(course.steps || []).flatMap(step => [step.text, step.review]), finish.text]) : [];
  document.title = course.title;
  document.body.insertAdjacentHTML("beforeend", `
  <header class="course-header">
    <span class="course-title">${escape(course.shortTitle || course.title)}</span>
    <div id="device-switch" class="device-switch" role="group" aria-label="Show inputs for" hidden>
      <button id="use-mouse" type="button" aria-pressed="false" aria-label="Mouse" data-hint="Show the steps for a mouse"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="2.5" width="11" height="19" rx="5.5"/><path d="M12 2.5V10M6.5 10H17.5M12 5.5V7.5"/></svg></button>
      <button id="use-trackpad" type="button" aria-pressed="false" aria-label="Touchpad" data-hint="Show the steps for a touchpad"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="4" width="19" height="16" rx="3.5"/><path d="M2.5 14.5H21.5M12 14.5V20"/></svg></button>
    </div>
    <div id="playback" hidden>
      <button id="replay" class="icon-button" type="button" aria-label="Replay instruction" data-hint="Replay instruction"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M5 3.8V8h4.2"/><path d="M10.2 9v6l4.8-3z" class="solid"/></svg></button>
      <span id="audio-status" role="status"></span>
    </div>
    <label class="sound-control" data-hint="Sound on or off"><input id="sound" type="checkbox" checked aria-label="Sound"><svg viewBox="0 0 24 24" aria-hidden="true" class="sound-on"><path d="M3.5 9.5H7l4.5-4v13L7 14.5H3.5z"/><path d="M15 9.2a4 4 0 0 1 0 5.6M17.6 6.6a7.6 7.6 0 0 1 0 10.8"/></svg><svg viewBox="0 0 24 24" aria-hidden="true" class="sound-off"><path d="M3.5 9.5H7l4.5-4v13L7 14.5H3.5z"/><path d="M15.5 9.5l5 5M20.5 9.5l-5 5"/></svg></label>
  </header>
  <main>
    <audio id="narration" preload="auto"></audio>
    <section id="welcome" class="lesson-panel presentation" aria-labelledby="welcome-title">
      <p class="eyebrow">Getting started</p>
      <h1 id="welcome-title">${escape(intro.title || course.title)}</h1>
      <button id="find-start" class="primary" type="button">Choose a mouse or touchpad to start ↓</button>
      ${intro.image ? `<img class="result-image" src="${escape(intro.image.src)}" alt="${escape(intro.image.alt)}" width="${Number(intro.image.width) || 480}" height="${Number(intro.image.height) || 320}">` : ""}
      ${intro.lead ? `<p class="lead">${rich(intro.lead)}</p>` : ""}
      ${(intro.sections || []).map(section => (section.heading ? `<h2>${escape(section.heading)}</h2>` : "") + `<p>${rich(section.text)}</p>`).join("")}
      ${glossaryEntries.length ? `<details id="glossary" class="glossary">
        <summary>Glossary: ${glossaryEntries.length} words used in this lesson</summary>
        <p>In the lesson, these words are underlined with dots. Point to one, tap it or tab to it to see what it means.</p>
        <dl>${glossaryEntries.map(entry => `<dt>${escape(entry.term)}</dt><dd>${escape(entry.definition)}</dd>`).join("")}</dl>
      </details>` : ""}
      <details class="welcome-audio" ${recordings["welcome.ogg"] ? "" : "hidden"}>
        <summary>Listen to the introduction</summary>
        <audio id="welcome-audio" controls preload="none" aria-label="Welcome narration"></audio>
        <p>${escape(intro.narration || intro.lead || "")}</p>
      </details>
      <fieldset class="device">
        <legend>What are you using today?</legend>
        <p>Your lesson will show the gestures for this device.</p>
        ${intro.resumeNote ? `<p>${escape(intro.resumeNote)}</p>` : ""}
        <div class="actions">
          <button id="start-mouse" class="primary" type="button">Start with a mouse</button>
          <button id="start-trackpad" class="primary" type="button">Start with a touchpad</button>
        </div>
      </fieldset>
    </section>

    <section id="task" class="lesson-panel" hidden aria-labelledby="heading">
      <div class="lesson-progress"><span id="chapter"></span>
        <button id="more-task" class="secondary" type="button" hidden>More ↓</button>
        <span id="count"></span></div>
      <progress id="progress" max="1" value="0" aria-label="Lesson progress"></progress>
      <h2 id="heading" tabindex="-1"></h2>
      <p id="concept"></p>
      <div id="task-box" class="task-box">
        <div class="task-tools">
          <p class="task-label">Your task</p>
          <button id="repeat-input" class="secondary" type="button" hidden>Place the label again</button>
        </div>
        <p id="instruction"></p>
        <div id="keys" class="key-row"></div>
        <ul id="setup" class="setup-list" hidden></ul>
      </div>
      <div class="actions">
        <button id="confirm" class="primary" type="button" hidden>Confirm step</button>
        <button id="show-input" class="secondary" type="button" hidden>Show the input</button>
        <button id="resume" class="secondary" type="button" hidden>Show this step again</button>
      </div>
      <div id="review-countdown" hidden>
        <p role="status" aria-atomic="true">Good! Opening overview in <span id="seconds-left"></span></p>
        <progress id="review-timer" max="1" value="0" aria-label="Time before the overview opens"></progress>
      </div>
    </section>

    <section id="review" class="lesson-panel review-panel presentation" hidden aria-labelledby="review-title">
      <p class="eyebrow">Step complete</p>
      <h2 id="review-title" tabindex="-1"></h2>
      <p id="review-text" class="review-explanation"></p>
      <button id="next" class="primary full" type="button">Continue</button>
    </section>

    <section id="complete" class="lesson-panel review-panel presentation" hidden aria-labelledby="finish-title">
      <p class="eyebrow">Tutorial complete</p>
      <h2 id="finish-title" tabindex="-1">${escape(finish.title || "Lesson complete")}</h2>
      <p class="review-explanation">${rich(finish.text || "")}</p>
      ${finish.note ? `<p>${escape(finish.note)}</p>` : ""}
      <button id="leave" class="primary full" type="button">Back to tutorials</button>
    </section>

    <p id="status" role="status" aria-live="polite" aria-atomic="true"></p>
    <div id="glossary-tip" class="glossary-tip" role="tooltip" hidden></div>
  </main>
`);
})();
