"use strict";

// Each lesson step reads the current configuration. Users can rebind a key or
// change navigation schemes while the tutorial is open.
window.LessonHints = (() => {
  const ink = "#173d2b";
  const green = "#107545";
  const pale = "#d5f3df";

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
      '" height="22" rx="4" fill="' + (pressed ? green : "white") + '" stroke="' + ink + '" stroke-width="1.6"/>' +
      '<text x="80" y="' + (centerY + 4) + '" text-anchor="middle" font-family="sans-serif" font-size="12" font-weight="bold" fill="' +
      (pressed ? "white" : ink) + '">' + html(label) + '</text>';
  }

  function mouse(input, active) {
    const highlight = active ? green : pale;
    const buttons = {
      left: '<path d="M58 65V51a22 22 0 0 1 22-22v36Z"/>',
      right: '<path d="M80 29a22 22 0 0 1 22 22v14H80Z"/>',
      middle: '<rect x="76" y="39" width="8" height="21" rx="4"/>',
      wheel: '<rect x="76" y="39" width="8" height="21" rx="4"/>'
    };
    let drawing = '<rect x="58" y="29" width="44" height="65" rx="22" fill="white" stroke="' + ink + '" stroke-width="3"/>' +
      '<g fill="' + highlight + '">' + (buttons[input] || "") + '</g>' +
      '<path d="M58 65h44M80 30v9" fill="none" stroke="' + ink + '" stroke-width="2"/>' +
      '<rect x="76" y="39" width="8" height="21" rx="4" fill="' + (input === "middle" || input === "wheel" ? highlight : "white") + '" stroke="' + ink + '"/>';
    if (input === "wheel") drawing += '<path d="M112 61V38m-5 6 5-6 5 6m-10 11 5 6 5-6" fill="none" stroke="' + green + '" stroke-width="2.5"/>';
    return drawing;
  }

  function touchpad(input, phase, fingers) {
    const spread = input === "pinch" ? 6 + 10 * phase : 8;
    const travel = input === "slide" || input === "drag" || input === "move" ? phase * 13 : 0;
    const tip = x => '<ellipse cx="' + x + '" cy="' + (56 - travel) + '" rx="5" ry="9" fill="' + green + '" stroke="white" stroke-width="1.5"/>';
    let drawing = '<rect x="40" y="29" width="80" height="61" rx="9" fill="white" stroke="' + ink + '" stroke-width="3"/>' +
      '<rect x="46" y="35" width="68" height="49" rx="5" fill="' + pale + '"/>';
    if (fingers === 2) drawing += tip(80 - spread) + tip(80 + spread);
    else drawing += tip(80 + travel / 2);
    if (input === "click" && phase) drawing += '<circle cx="80" cy="56" r="15" stroke="' + green + '" stroke-width="2" fill="none"/>';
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
    }
    return result;
  }

  return { prepare };
})();
