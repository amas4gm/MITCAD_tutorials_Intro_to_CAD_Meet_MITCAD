"use strict";

// Each lesson step reads the current configuration. Users can rebind a key or
// change navigation schemes while the tutorial is open.
window.LessonHints = (() => {
  const ink = "#182f4b";
  const blue = "#205fa9";
  const pale = "#d8e9fc";
  // The pictures sit over MITCAD's own controls, so their fills are
  // see-through: the learner can still read the control being demonstrated.
  // Outlines, text and the highlighted parts stay solid.
  const glass = ' fill-opacity=".5"';

  function html(value) {
    return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;").replaceAll('"', "&quot;");
  }

  function keyName(value, platform) {
    const standard = { shift: "Shift", ctrl: "Ctrl", alt: "Alt", meta: "Meta" };
    const mac = { shift: "Shift", ctrl: "Command", alt: "Option", meta: "Control" };
    const names = platform === "macos" ? mac : standard;
    return names[String(value).toLowerCase()] || value;
  }

  function heldKeys(input, platform) {
    const keys = (input.modifiers || []).map(key => keyName(key, platform));
    if (input.key) keys.push(keyName(input.key, platform));
    return keys;
  }

  function gestureWords(gesture) {
    switch (gesture.input) {
      case "wheel": return "roll the wheel";
      case "left": case "middle": case "right": return "drag with the " + gesture.input + " mouse button held";
      case "slide": return "slide two fingers together across the touchpad";
      case "pinch": return "spread two fingers apart or pinch them together on the touchpad";
      case "drag": return "press the touchpad and drag with one finger";
      case "move": return gesture.device === "trackpad" ? "move one finger across the touchpad without pressing" : "move the mouse with the buttons released";
      default: return "";
    }
  }

  function keycaps(keys, centerY, pressed) {
    if (!keys.length) return "";
    const label = keys.join(" + ");
    const width = Math.max(30, Math.min(146, 12 + label.length * 7));
    return '<rect x="' + (80 - width / 2) + '" y="' + (centerY - 11) + '" width="' + width +
      '" height="22" rx="4" fill="' + (pressed ? blue : "white") + '" fill-opacity="' + (pressed ? ".8" : ".6") + '" stroke="' + ink + '" stroke-width="1.6"/>' +
      '<text x="80" y="' + (centerY + 4) + '" text-anchor="middle" font-family="sans-serif" font-size="12" font-weight="bold" fill="' +
      (pressed ? "white" : ink) + '">' + html(label) + '</text>';
  }

  function mouse(input, active) {
    const highlight = active ? blue : pale;
    const buttons = {
      left: '<path d="M58 65V51a22 22 0 0 1 22-22v36Z"/>',
      right: '<path d="M80 29a22 22 0 0 1 22 22v14H80Z"/>',
      middle: '<rect x="76" y="39" width="8" height="21" rx="4"/>',
      wheel: '<rect x="76" y="39" width="8" height="21" rx="4"/>'
    };
    let drawing = '<rect x="58" y="29" width="44" height="65" rx="22" fill="white"' + glass + ' stroke="' + ink + '" stroke-width="3"/>' +
      '<g fill="' + highlight + '">' + (buttons[input] || "") + '</g>' +
      '<path d="M58 65h44M80 30v9" fill="none" stroke="' + ink + '" stroke-width="2"/>' +
      '<rect x="76" y="39" width="8" height="21" rx="4" ' + (input === "middle" || input === "wheel" ? 'fill="' + highlight + '"' : 'fill="white"' + glass) + ' stroke="' + ink + '"/>';
    if (input === "wheel") drawing += '<path d="M112 61V38m-5 6 5-6 5 6m-10 11 5 6 5-6" fill="none" stroke="' + blue + '" stroke-width="2.5"/>';
    return drawing;
  }

  // A right hand over a landscape touchpad, drawn as one solid silhouette and
  // tilted so it enters from the lower right, the usual way gesture icons show
  // touch. The touching finger(s) are extended; the other fingers are visibly
  // curled into the fist with the thumb showing, so the pose never reads as a
  // raised single finger. Pinch uses the thumb and index finger. Touching
  // fingertips get a blue ring; a press fills it; motion leaves a faint trail
  // so a single still frame (reduced motion) still shows the direction.
  // Original geometry for this toolkit (CC0), in hand units: index fingertip
  // at the top, wrist at the bottom.
  function touchpad(input, phase, fingers) {
    const two = fingers === 2 && input !== "pinch";
    const pinch = input === "pinch";
    const moving = input === "slide" || input === "drag" || input === "move";
    const pressed = input === "drag" || (input === "click" && phase > 0);
    const scale = 0.62, tilt = -24;
    const rad = v => v * Math.PI / 180;
    // A finger is a capsule from its base, pointing up at its angle.
    const finger = (x, base, length, width, angle) => ({x, base, length, width, angle,
      tip: [x + Math.sin(rad(angle)) * (length - width / 2), base - Math.cos(rad(angle)) * (length - width / 2)]});
    const index = finger(6, 46, 46, 12, pinch ? 6 * phase : 0);
    const middle = finger(20, 46, 48, 12, 0);
    // The thumb grows out of a fleshy pad on the side of the palm; in a pinch it
    // opens from beside the index finger to a wide V, never past horizontal.
    const thumb = pinch ? finger(0, 62, 36, 13, -22 - 22 * phase) : finger(1, 64, 26, 12, -38);
    const extended = two ? [index, middle] : [index];
    const touching = pinch ? [index, thumb] : extended;
    // Curled fingers: knuckles stacked down and to the right of the extended ones.
    const curled = two ? [[25, 36, 34, 52], [33, 40, 41, 55]] : [[12, 32, 24, 50], [23, 36, 33, 53], [32, 40, 41, 56]];
    const anchor = index.tip;
    const target = moving ? [64 + 18 * phase, 58 - 18 * phase] : pinch ? [84, 45] : [two ? 78 : 82, 46];
    const place = (p, t = target) => {
      const dx = (p[0] - anchor[0]) * scale, dy = (p[1] - anchor[1]) * scale, c = Math.cos(rad(tilt)), sn = Math.sin(rad(tilt));
      return [t[0] + dx * c - dy * sn, t[1] + dx * sn + dy * c];
    };
    const capsule = f => '<rect x="' + (f.x - f.width / 2) + '" y="' + (f.base - f.length) + '" width="' + f.width + '" height="' + (f.length + 8) +
      '" rx="' + f.width / 2 + '" transform="rotate(' + f.angle + " " + f.x + " " + f.base + ')"/>';
    const thenar = '<ellipse cx="5" cy="68" rx="9" ry="16" transform="rotate(-18 5 68)"/>';
    let drawing = '<rect x="30" y="27" width="100" height="66" rx="10" fill="white"' + glass + ' stroke="' + ink + '" stroke-width="3"/>' +
      '<rect x="36" y="33" width="88" height="54" rx="6" fill="' + pale + '"' + glass + '/>';
    if (moving && phase > 0) {
      const start = [64, 58];
      for (const f of touching) {
        const a = place(f.tip, start), b = place(f.tip);
        drawing += '<path d="M' + a[0] + " " + a[1] + "L" + b[0] + " " + b[1] + '" stroke="' + blue +
          '" stroke-width="4" stroke-linecap="round" stroke-opacity=".4" fill="none"/>';
      }
    }
    if (pinch && phase > 0) {
      // Outward arrows beyond the two fingertips.
      const [i, t] = [place(index.tip), place(thumb.tip)];
      const ux = (i[0] - t[0]) / Math.hypot(i[0] - t[0], i[1] - t[1]), uy = (i[1] - t[1]) / Math.hypot(i[0] - t[0], i[1] - t[1]);
      for (const [p, sgn] of [[i, 1], [t, -1]]) {
        const q = [p[0] + sgn * ux * 8, p[1] + sgn * uy * 8], r = [p[0] + sgn * ux * 13, p[1] + sgn * uy * 13];
        const ang = Math.atan2(sgn * uy, sgn * ux) * 180 / Math.PI;
        drawing += '<path d="M' + q[0] + " " + q[1] + "L" + r[0] + " " + r[1] + '" stroke="' + blue + '" stroke-width="2" stroke-linecap="round"/>' +
          '<path d="M-3.5-3.5L0 0-3.5 3.5" transform="translate(' + r[0] + " " + r[1] + ") rotate(" + ang + ')" stroke="' + blue +
          '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>';
      }
    }
    // A tap starts with the hand raised above the spot (a faint mark shows
    // where it will land), comes down to press, then shows a ripple.
    const tap = input === "click";
    const lifted = tap && phase === 0;
    const handScale = lifted ? scale * 1.06 : scale;
    if (lifted) {
      const [x, y] = place(index.tip);
      drawing += '<circle cx="' + x + '" cy="' + y + '" r="3" fill="' + blue + '" fill-opacity=".35"/>';
    }
    if (tap && phase === 1) {
      const [x, y] = place(index.tip);
      drawing += '<circle cx="' + x + '" cy="' + y + '" r="10" stroke="' + blue + '" stroke-width="1.6" stroke-opacity=".45" fill="none"/>';
    }
    const o = place([0, 0], lifted ? [target[0] + 4, target[1] - 7] : target);
    drawing += '<g transform="translate(' + o[0] + " " + o[1] + ") rotate(" + tilt + ") scale(" + handScale + ')" fill="' + ink + '" fill-opacity=".8">' +
      thenar + capsule(thumb) + extended.map(capsule).join("") +
      curled.map(([x1, y1, x2, y2]) => '<rect x="' + x1 + '" y="' + y1 + '" width="' + (x2 - x1) + '" height="' + (y2 - y1 + 10) + '" rx="' + (x2 - x1) / 2 + '"/>').join("") +
      // Back of the hand and wrist, running off the bottom of the frame.
      '<path d="M0 44H41V66C41 76 38 82 36 86V120H6V86C3 80 0 72 0 64Z"/>' +
      // Gaps between fingers, in the pad colour.
      '<path d="' + (two ? "M13 24V44M26 40V52M33 44V56" : "M12 34V46M23 38V52M32 42V56") + '" stroke="' + pale + '" stroke-width="1.6" stroke-linecap="round" fill="none"/>' +
      "</g>";
    for (const f of lifted ? [] : touching) {
      const [x, y] = place(f.tip);
      drawing += '<circle cx="' + x + '" cy="' + y + '" r="5.5" stroke="' + blue + '" stroke-width="2.2" fill="' + (pressed ? blue : "none") + '" fill-opacity=".35"/>';
    }
    return drawing;
  }

  function slideFrame(device, input, phase, keys, fingers, mode) {
    const diagram = mode === "keys" ? "" : device === "trackpad" ? touchpad(input, phase, fingers) : mouse(input, phase > 0);
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="98" viewBox="0 0 160 98">' +
      keycaps(keys, mode === "keys" ? 49 : 14, phase > 0) + diagram + '</svg>';
    return "data:image/svg+xml;base64," + btoa(Array.from(new TextEncoder().encode(svg), byte => String.fromCharCode(byte)).join(""));
  }

  function demonstration(device, input, keys, label, mode = "click", fingers = 1) {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const stages = still ? [1] : [0, 0.5, 1];
    const frames = stages.map((phase, index) => {
      const frame = {
        image: slideFrame(device, input, phase, keys, fingers, mode),
        anchor: [0.5, 0.5],
        size: [128, 78],
        ms: still ? 1800 : index === stages.length - 1 ? 740 : 440
      };
      if (mode === "click") frame.offset = [Math.round(28 * (1 - phase)), Math.round(22 * (1 - phase))];
      if (mode === "drag" && device === "mouse" && input !== "wheel") frame.offset = [Math.round(28 * phase - 14), 0];
      if (!still && index > 0) frame.move = true;
      return frame;
    });
    return { label: label.slice(0, 200), repeat: 1, frames };
  }

  // The orientation cube and its Pan button have no guide target, and a
  // view-wide demonstration is drawn mid-view, where a drag over the model
  // makes a selection box. Place it from the view's top-right corner instead
  // (MITCAD 0.85, cube at 100 %, measured in the Floating layout).
  const viewControls = {cube:[-103, 300], pan:[-173, 345]};
  function atViewControl(demo, control) {
    const [dx, dy] = viewControls[control];
    for (const frame of demo.frames) {
      const [ox, oy] = frame.offset || [0, 0];
      frame.at = [1, 0];
      frame.offset = [dx + ox, dy + oy];
    }
    return demo;
  }

  async function read(cad, name, arg) {
    if (typeof cad[name] === "function") return name === "shortcut" ? cad.shortcut(arg) : cad.navigation();
    return cad.call(name, name === "shortcut" ? {command: arg} : {});
  }

  async function prepare(cad, step, device) {
    const action = step.navigate;
    const fixedKeys = step.keys || [];
    const result = {instruction: step.text, keys: [...fixedKeys], demo: null};
    if (!["mouse", "trackpad"].includes(device)) throw new Error("Input device must be mouse or trackpad.");
    if (action) {
      const nav = await read(cad, "navigation");
      const gestures = nav[device]?.[action] || [];
      const gesture = gestures.find(item => gestureWords(item));
      // Without an orbit gesture (a touchpad in a mouse scheme), dragging the
      // orientation cube still orbits, and a navigate step counts it.
      if (!gesture && action === "orbit") {
        const drag = device === "trackpad" ? "press the touchpad and drag with one finger" : "drag with the left mouse button held";
        result.instruction = "Point at the orientation cube in the top right corner of the view, not at the model, then " + drag + " to orbit the view.";
        result.keys = [];
        result.demo = atViewControl(demonstration(device, device === "trackpad" ? "drag" : "left", [], result.instruction, "drag", 1), "cube");
        return result;
      }
      // MITCAD 0.85 puts Pan (a hand) and Zoom (a magnifier) buttons left of
      // the orientation cube; dragging Pan pans with any device.
      if (!gesture && action === "pan") {
        const drag = device === "trackpad" ? "press the touchpad and drag with one finger" : "drag with the left mouse button held";
        result.instruction = "Point at the Pan button, the hand to the left of the orientation cube, then " + drag + " to pan the view.";
        result.keys = [];
        result.demo = atViewControl(demonstration(device, device === "trackpad" ? "drag" : "left", [], result.instruction, "drag", 1), "pan");
        return result;
      }
      if (!gesture) {
        result.unavailable = true;
        result.instruction = "MITCAD reports no " + action + " gesture for this " + (device === "trackpad" ? "touchpad" : "mouse") + " in the current navigation scheme.";
        return result;
      }
      const words = gestureWords(gesture);
      const keys = heldKeys(gesture, nav.platform);
      const prompt = keys.length ? "Hold " + keys.join(" + ") + " and " + words : words[0].toUpperCase() + words.slice(1);
      result.instruction = prompt + " over the model to " + action + " the view.";
      result.keys = keys;
      result.demo = demonstration(device, gesture.input, keys, result.instruction, "drag", gesture.fingers);
      return result;
    }
    const command = step.command || step.target?.command;
    let shortcutChords = [];
    if (command && !fixedKeys.length) {
      const binding = await read(cad, "shortcut", command);
      const sequence = binding.shortcuts?.[0];
      if (sequence?.keys?.length) {
        shortcutChords = sequence.keys.map(key => heldKeys(key, binding.platform));
        result.keys = shortcutChords.length === 1 ? shortcutChords[0] : shortcutChords.map(chord => chord.join(" + "));
        result.instruction += " Keyboard alternative: " + shortcutChords.map(chord => chord.join(" + ")).join(", then ") + ".";
      } else if (command === "view.front") {
        result.instruction = "Open the View menu and choose Standard Views → Front View.";
      }
    }
    // A view target is the entire viewport. A mouse drawn at its center
    // would imply a specific location for a sketch point or face pick.
    // Finish/OK lives in panel chrome, not at a field used as a guide target.
    // A click hint at Distance or Operation would teach the wrong action.
    if (step.hintKind === "observe" || step.target?.timeline || (step.target?.input && step.done?.command)) return result;
    // A drawing tool's value box follows the pointer and takes typed keys;
    // clicking it would place the point. Show the value being typed instead.
    if (step.done?.field && step.done.value) {
      const typed = String(step.done.value).replace(/\s*mm$/i, "").split("");
      result.demo = demonstration(device, "", [typed[0]], result.instruction, "keys");
      for (const key of typed.slice(1)) result.demo.frames.push(...demonstration(device, "", [key], result.instruction, "keys").frames);
      return result;
    }
    const teachKeys = fixedKeys.length > 0 || (result.keys.length > 0 &&
      (step.hintKind === "keys" || step.target?.view || command === "view.front" || command === "view.home"));
    if (teachKeys) {
      const chords = shortcutChords.length ? shortcutChords : [result.keys];
      result.demo = demonstration(device, "", chords[0], result.instruction, "keys");
      if (chords.length > 1 && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        for (const chord of chords.slice(1)) {
          result.demo.frames.push(...demonstration(device, "", chord, result.instruction, "keys").frames);
        }
      }
    }
    else if (step.target && !step.target.view && !step.target.plane) {
      result.demo = demonstration(device, device === "trackpad" ? "click" : "left", [], result.instruction);
      // MITCAD centres a demonstration on the target's rectangle. A circle's
      // middle is inside the disk, not on the outline the learner must click,
      // so a step can say where in the rectangle the click goes.
      if (step.demoAt) for (const frame of result.demo.frames) frame.at = [...step.demoAt];
    }
    return result;
  }

  return { prepare };
})();
