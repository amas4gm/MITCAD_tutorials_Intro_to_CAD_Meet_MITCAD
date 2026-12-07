"use strict";

// A shared glossary of CAD words for learners who are new to them. The start
// page lists the words a lesson uses, and the lesson text marks each word's
// first use in a block; hovering, focusing or tapping it shows the entry.
// A course adds or replaces entries with `glossary:[{term,definition,forms}]`
// in course.js and drops shared ones with `glossaryOmit:["term"]`.
// Forms match case-sensitively as written. A lower-case form also matches
// with a capital at the start of a sentence, unless the next word is
// capitalized too, which marks a command name such as "Sketch Dimension".
window.LessonGlossary = (() => {
  const shared = [
    {term:"CAD", definition:"Computer-aided design: describing an object’s shape and measurements on a computer, which builds a model of it.", forms:["CAD"]},
    {term:"viewport", definition:"The large area that shows the model. You click in it to draw and to pick geometry.", forms:["viewport","viewports"]},
    {term:"workspace", definition:"A set of tools for one kind of job, such as designing a part, making pictures or making technical drawings.", forms:["workspace","workspaces"]},
    {term:"sketch", definition:"A flat drawing on a plane or a flat face. Its closed shapes can become solids.", forms:["sketch","sketches"]},
    {term:"plane", definition:"A flat surface that extends without end. A sketch lies on one. The XY, XZ and YZ origin planes meet at the origin.", forms:["plane","planes"]},
    {term:"origin", definition:"The fixed point where the X, Y and Z axes cross: the position 0, 0, 0.", forms:["origin"]},
    {term:"axis", definition:"A reference line that gives a direction. X, Y and Z are the three main axes.", forms:["axis","axes"]},
    {term:"profile", definition:"A closed region of a sketch. Tools such as Extrude use profiles to make or change solids.", forms:["profile","profiles"]},
    {term:"dimension", definition:"A measurement attached to sketch geometry, such as a length or a diameter.", forms:["dimension","dimensions"]},
    {term:"driving dimension", definition:"A dimension that controls the geometry: change its value and the shape changes to match.", forms:["driving dimension","driving dimensions"]},
    {term:"constraint", definition:"A rule about the geometry, such as keeping a line horizontal or a point fixed.", forms:["constraint","constraints"]},
    {term:"constrained", definition:"Held in place by dimensions or constraints. A fully constrained sketch can’t move or change size.", forms:["constrained","fully constrained","fully defined"]},
    {term:"degrees of freedom", definition:"The ways a sketch can still move or change size. Zero means every size and position is set.", forms:["degrees of freedom"]},
    {term:"extrude", definition:"To pull a profile straight out so it gets depth. Extrude can make a new solid or cut into one.", forms:["extrude","extrudes","extruded","extrusion","extrusions","Extrude"]},
    {term:"cut", definition:"An operation that removes material from a solid instead of adding it.", forms:["cut"]},
    {term:"solid", definition:"A shape that encloses a volume, like a real object.", forms:["solid","solids"]},
    {term:"body", definition:"One solid object in the design. A design can hold several bodies.", forms:["body","bodies"]},
    {term:"face", definition:"One surface of a solid. A cube has six flat faces.", forms:["face","faces"]},
    {term:"edge", definition:"The line where two faces of a solid meet.", forms:["edge","edges"]},
    {term:"feature", definition:"One step in building the model, such as a sketch or an extrusion. Features are kept in order.", forms:["feature","features"]},
    {term:"timeline", definition:"The row of features in the order they were made. Each one builds on those before it.", forms:["timeline","Timeline"]},
    {term:"Browser", definition:"The tree that lists what the design contains: components, bodies, sketches and more.", forms:["Browser"]},
    {term:"orbit", definition:"To turn the view around the model, as if walking around it.", forms:["orbit","orbits","orbiting"]},
    {term:"pan", definition:"To slide the view sideways or up and down without turning it.", forms:["pan","pans","panning"]},
    {term:"zoom", definition:"To move the view closer to the model or farther away.", forms:["zoom","zooms","zooming"]},
    {term:"view cube", definition:"The small cube in a corner of the viewport. It shows which way you are looking; click or drag it to turn the view.", forms:["view cube","ViewCube"]},
    {term:"snap", definition:"When the pointer jumps to a nearby point or line, so a click lands exactly on it.", forms:["snap","snaps"]},
    {term:"diameter", definition:"The distance across a circle through its center: twice the radius.", forms:["diameter"]},
    {term:"radius", definition:"The distance from a circle’s center to its edge: half the diameter.", forms:["radius"]},
    {term:"through-hole", definition:"A hole that goes all the way through a part, open on both sides.", forms:["through-hole","through-holes"]}
  ];
  const course = window.TutorialCourse || {};
  const omit = new Set((course.glossaryOmit || []).map(term => term.toLowerCase()));
  const byTerm = new Map();
  for (const entry of [...shared, ...(course.glossary || [])]) {
    if (!entry?.term || !entry.definition || omit.has(entry.term.toLowerCase())) continue;
    byTerm.set(entry.term.toLowerCase(), {term:entry.term, definition:entry.definition, forms:entry.forms?.length ? entry.forms : [entry.term]});
  }
  const entries = [...byTerm.values()];
  const formOf = new Map();
  for (const entry of entries) for (const form of entry.forms) {
    formOf.set(form, entry);
    const capital = form[0].toUpperCase() + form.slice(1);
    if (capital !== form && !formOf.has(capital)) formOf.set(capital, {...entry, sentenceStart:true});
  }
  const escapeRegExp = text => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = formOf.size ? new RegExp("(?<![\\w’'-])(" + [...formOf.keys()].sort((a, b) => b.length - a.length).map(escapeRegExp).join("|") + ")(?![\\w’-])", "g") : null;

  // Split text into plain runs and the first use of each glossary word.
  function parts(text) {
    text = String(text ?? "");
    const out = [], seen = new Set();
    let last = 0;
    for (const match of pattern ? text.matchAll(pattern) : []) {
      const entry = formOf.get(match[0]);
      if (seen.has(entry.term)) continue;
      if (entry.sentenceStart) {
        const before = text.slice(0, match.index), after = text.slice(match.index + match[0].length);
        if (!/(^|[.!?:]\s+)$/.test(before) || /^[ -][A-Z0-9]/.test(after)) continue;
      }
      seen.add(entry.term);
      if (match.index > last) out.push({text:text.slice(last, match.index)});
      out.push({text:match[0], term:entry.term});
      last = match.index + match[0].length;
    }
    if (last < text.length) out.push({text:text.slice(last)});
    return out;
  }
  const escape = value => String(value ?? "").replaceAll("&","&amp;").replaceAll("<","&lt;")
    .replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");
  const termAttributes = term => `class="term" tabindex="0" data-term="${escape(term)}" aria-describedby="glossary-tip"`;
  // Escaped HTML for the shell's static markup.
  function html(text) {
    return parts(text).map(part => part.term ? `<span ${termAttributes(part.term)}>${escape(part.text)}</span>` : escape(part.text)).join("");
  }
  // Fill a live element, as textContent would, with glossary words marked.
  function fill(element, text) {
    const split = parts(text);
    if (!split.some(part => part.term)) { element.textContent = String(text ?? ""); return; }
    element.replaceChildren(...split.map(part => {
      if (!part.term) return part.text;
      const span = document.createElement("span");
      span.className = "term"; span.tabIndex = 0;
      span.setAttribute("data-term", part.term);
      span.setAttribute("aria-describedby", "glossary-tip");
      span.textContent = part.text;
      return span;
    }));
  }
  // The entries a lesson uses, alphabetically, for the start page.
  function used(texts) {
    const terms = new Set(texts.flatMap(text => parts(text).filter(part => part.term).map(part => part.term)));
    return entries.filter(entry => terms.has(entry.term)).sort((a, b) => a.term.localeCompare(b.term, undefined, {sensitivity:"base"}));
  }

  // One shared tooltip for glossary words and for icon-only controls, which
  // carry their hint in data-hint. Hover and focus show it; a click or tap
  // pins a word's entry until the next click elsewhere or Esc. Moving onto
  // the tooltip keeps it open.
  let pinned = null, hideTimer = 0;
  const tip = () => document.getElementById("glossary-tip");
  const termAt = target => target?.closest?.(".term, [data-hint]");
  const isWord = element => element?.classList?.contains("term");
  function show(term) {
    const box = tip(), hint = term?.getAttribute("data-hint");
    const entry = hint ? null : byTerm.get(term?.getAttribute("data-term")?.toLowerCase());
    if (!box || (!hint && !entry)) return;
    clearTimeout(hideTimer);
    if (hint) box.replaceChildren(hint);
    else {
      const name = document.createElement("strong");
      name.textContent = entry.term;
      box.replaceChildren(name, " " + entry.definition);
    }
    box.hidden = false;
    const rect = term.getBoundingClientRect(), width = box.offsetWidth, height = box.offsetHeight;
    const below = rect.bottom + 6 + height <= window.innerHeight;
    box.style.left = Math.max(6, Math.min(rect.left, window.innerWidth - width - 6)) + "px";
    box.style.top = (below ? rect.bottom + 6 : Math.max(6, rect.top - height - 6)) + "px";
  }
  function hide(later) {
    clearTimeout(hideTimer);
    const run = () => { if (!pinned && tip()) tip().hidden = true; };
    if (later) hideTimer = setTimeout(run, 200); else run();
  }
  if (typeof document !== "undefined" && document.addEventListener) {
    document.addEventListener("mouseover", event => {
      const term = termAt(event.target);
      if (term) show(term);
      else if (event.target?.closest?.("#glossary-tip")) clearTimeout(hideTimer);
    });
    document.addEventListener("mouseout", event => {
      if (termAt(event.target) || event.target?.closest?.("#glossary-tip")) hide(true);
    });
    document.addEventListener("focusin", event => { const term = termAt(event.target); if (term) show(term); });
    document.addEventListener("focusout", event => { if (termAt(event.target) && pinned !== event.target) hide(false); });
    document.addEventListener("click", event => {
      const term = termAt(event.target);
      if (term && isWord(term) && pinned !== term) { pinned = term; show(term); }
      else if (!event.target?.closest?.("#glossary-tip")) { pinned = null; hide(false); }
    });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && tip() && !tip().hidden) { pinned = null; hide(false); }
      else if ((event.key === "Enter" || event.key === " ") && isWord(termAt(event.target))) {
        event.preventDefault();
        pinned = pinned === event.target ? null : event.target;
        if (pinned) show(pinned); else hide(false);
      }
    });
  }
  return Object.freeze({entries, parts, html, fill, used});
})();
