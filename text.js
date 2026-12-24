// Text objects: each text has its own layer, stays editable and moves as one piece.
(() => {
  let start = null, edit = null, drag = null, range = null, picked = false;
  const bar = document.createElement("div"); bar.className = "textbar"; bar.hidden = true;
  const btn = (a, t) => `<button data-a="${a}">${t}</button>`;
  bar.innerHTML = btn("bold", "<b>B</b>") + btn("italic", "<i>I</i>") + btn("underline", "<u>U</u>") + '<select class="fontsel" title="Font"><option value="">Font ▾</option><optgroup label="English"><option>Arial</option><option>Times New Roman</option><option>Courier New</option><option>Roboto</option><option>Poppins</option><option>Oswald</option><option>Playfair Display</option><option>Lobster</option><option>Pacifico</option><option>Dancing Script</option><option>Bebas Neue</option><option>Caveat</option></optgroup><optgroup label="తెలుగు"><option>Noto Sans Telugu</option><option>Noto Serif Telugu</option><option>Ramabhadra</option><option>Mandali</option><option>NTR</option><option>Gidugu</option><option>Suranna</option><option>Ponnala</option><option>Timmana</option><option>Mallanna</option><option>Dhurjati</option><option>Lakki Reddy</option><option>Peddana</option><option>Ravi Prakash</option><option>Sree Krushnadevaraya</option><option>Tenali Ramakrishna</option><option>Gurajada</option><option>Chathura</option></optgroup></select>' +
    btn("minus", "A−") + btn("plus", "A+") + btn("left", "⇤") + btn("center", "↔") + btn("right", "⇥") + btn("justify", "☰") +
    ["#111111", "#e11d1d", "#1565d8", "#14933b", "#f4ad19", "#ffffff"].map(c => `<button data-c="${c}" style="background:${c};width:28px;height:30px"></button>`).join("") +
    btn("Color", "RGB/CMYK") + btn("Outline", "Outline") + btn("Shadow", "Shadow") + btn("Gradient", "Gradient") + btn("lsm", "AV−") + btn("lsp", "AV+") + btn("lhm", "↕−") + btn("lhp", "↕+") + btn("sxm", "Condense") + btn("sxp", "Expand") + btn("dup", "Copy") + btn("ok", "✓ Done") + btn("no", "✕") + btn("del", "🗑");
  const frame = document.createElement("div"); frame.className = "textframe"; frame.hidden = true; frame.innerHTML = "<i></i><i></i>";
  document.getElementById("stage").append(bar); area.append(frame);

  const scaleOf = t => area.clientWidth / t.pw;
  const boxCss = (node, t) => Object.assign(node.style, { fontFamily: t.font ? `"${t.font}"` : "Arial", fontSize: t.size + "px", lineHeight: String(t.lh || 1.3), letterSpacing: (t.ls || 0) + "px", textAlign: t.align, color: t.color,
    width: t.para ? t.w + "px" : "max-content", whiteSpace: t.para ? "pre-wrap" : "pre", overflowWrap: "break-word",
    fontWeight: t.bold ? "bold" : "normal", fontStyle: t.italic ? "italic" : "normal", textDecoration: t.underline ? "underline" : "none" });
  // Lay the text out off-screen and paint every word exactly where the browser put it.
  function paintText(t) {
    const m = document.createElement("div"); m.className = "measure"; m.innerHTML = t.html; boxCss(m, t); document.body.append(m);
    const base = m.getBoundingClientRect(), k = scaleOf(t), walker = document.createTreeWalker(m, NodeFilter.SHOW_TEXT);
    ctx.save(); ctx.clearRect(0, 0, area.clientWidth, area.clientHeight);
    ctx.globalAlpha = t.opacity; ctx.globalCompositeOperation = "source-over"; ctx.textBaseline = "middle"; ctx.textAlign = "left";
    ctx.translate((t.x + base.width / 2) * k, (t.y + base.height / 2) * k); ctx.rotate(t.rot || 0); ctx.scale(k * (t.sx || 1), k); ctx.translate(-base.width / 2, -base.height / 2);
    ctx.letterSpacing = (t.ls || 0) + "px";
    let fade = null;
    if (t.color2) { const r = (t.ga || 0) * Math.PI / 180, c = Math.cos(r), n = Math.sin(r), half = (Math.abs(c) * base.width + Math.abs(n) * base.height) / 2, x = base.width / 2, y = base.height / 2;
      fade = ctx.createLinearGradient(x - c * half, y - n * half, x + c * half, y + n * half); fade.addColorStop(0, colorOf(t, "color")); fade.addColorStop(1, t.color2); }
    const sh = shade(t), lw = edgeW(t);
    const off = document.createElement("canvas"); off.width = ctx.canvas.width; off.height = ctx.canvas.height;
    const g = off.getContext("2d"), tm = ctx.getTransform(); g.setTransform(tm); g.textBaseline = "middle"; g.textAlign = "left"; g.letterSpacing = (t.ls || 0) + "px";
    for (let node; (node = walker.nextNode());) {
      const el = node.parentElement, s = getComputedStyle(el);
      let underline = false;
      for (let p = el; p && p !== m.parentElement; p = p.parentElement) underline = underline || getComputedStyle(p).textDecorationLine.includes("underline");
      g.font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`; g.fillStyle = fade || s.color;
      for (const word of node.data.matchAll(underline ? /\S+ */g : /\S+/g)) {
        const r = document.createRange(); r.setStart(node, word.index); r.setEnd(node, word.index + word[0].length);
        const rects = [...r.getClientRects()].filter(q => q.width);
        // A word too long for the box is painted letter by letter.
        const parts = rects.length > 1 ? [...word[0]].map((ch, i) => { const c = document.createRange(); c.setStart(node, word.index + i); c.setEnd(node, word.index + i + 1); return [ch, c.getBoundingClientRect()]; }) : rects.map(q => [word[0], q]);
        for (const [text, q] of parts) {
          const x = q.left - base.left, y = q.top - base.top;
          if (lw) { g.lineJoin = "round"; g.lineWidth = lw; g.strokeStyle = colorOf(t, "edgeC"); g.strokeText(text, x, y + q.height / 2); }
          g.fillText(text, x, y + q.height / 2);
          if (underline) g.fillRect(x, y + q.height * 0.88, q.width, Math.max(1, t.size / 15));
        }
      }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (sh.on) { const px = Math.hypot(tm.a, tm.b), r = sh.a * Math.PI / 180; ctx.shadowColor = `rgba(${rgb(sh.c)},${sh.o / 100})`; ctx.shadowBlur = sh.b * px; ctx.shadowOffsetX = Math.cos(r) * sh.d * px; ctx.shadowOffsetY = Math.sin(r) * sh.d * px; }
    ctx.drawImage(off, 0, 0);
    ctx.restore(); t.h = base.height; t.bw = base.width; m.remove();
    // Repaint once a web font that was still downloading has arrived.
    if (document.fonts.status === "loading") document.fonts.ready.then(() => { if (!edit && layers[cur].text === t) { paintText(t); showFrame(); } });
  }
  function showFrame() {
    const t = layers[cur].text;
    if (tool !== "move") picked = false;
    frame.hidden = !(picked && t && tool === "move" && !edit);
    if (!edit) bar.hidden = frame.hidden;
    if (frame.hidden) { if (!picked) mode = null; fx.hidden = true; return; }
    frame.style.transform = `rotate(${t.rot || 0}rad)`; if (mode) fx.hidden = false;
    const k = scaleOf(t);
    Object.assign(frame.style, { left: (t.x + t.bw * (1 - (t.sx || 1)) / 2) * k + "px", top: t.y * k + "px", width: t.bw * (t.sx || 1) * k + "px", height: t.h * k + "px" });
  }
  function open(t, index) {
    const box = document.createElement("div"); box.className = "typebox"; box.contentEditable = "true"; box.innerHTML = t.html; boxCss(box, t);
    const k = scaleOf(t);
    Object.assign(box.style, { left: t.x * k + "px", top: t.y * k + "px", transform: `scale(${k})`, opacity: t.opacity, minWidth: "20px", minHeight: "1.3em" });
    area.append(box); window.typing = true; edit = { box, t: { ...t }, index }; bar.hidden = !(index !== null && tool === "move"); frame.hidden = true;
    if (index !== null) ctx.save(), ctx.setTransform(1, 0, 0, 1, 0, 0), ctx.clearRect(0, 0, canvas.width, canvas.height), ctx.restore();
    box.focus();
  }
  function finish(keep, remove) {
    if (!edit) return;
    const { box, t, index } = edit, html = box.innerHTML, empty = !box.textContent.trim();
    edit = null; range = null; box.remove(); bar.hidden = true; window.typing = false;
    if (index === null) {
      if (!keep || remove || empty) return;
      t.html = html; document.getElementById("layerAdd").click(); layers[cur].text = t; paintText(t);
    } else if (remove || (keep && empty)) {
      layers[cur].text = null;
      if (layers.length > 1) { layers.splice(cur, 1); load(Math.max(0, cur - 1)); }
    } else {
      if (keep) Object.assign(layers[cur].text, t, { html });
      paintText(layers[cur].text);
    }
    showFrame();
  }
  window.repaintText = t => { paintText(t); showFrame(); };
  document.addEventListener("selectionchange", () => {
    const s = getSelection();
    if (edit && s.rangeCount && edit.box.contains(s.anchorNode)) range = s.getRangeAt(0).cloneRange();
  });
  function command(name, value) {
    edit.box.focus();
    if (range) { getSelection().removeAllRanges(); getSelection().addRange(range); }
    // With nothing selected the change applies to the whole text.
    const whole = getSelection().isCollapsed;
    if (whole) document.execCommand("selectAll");
    document.execCommand("styleWithCSS", false, true); document.execCommand(name, false, value);
    if (whole) getSelection().collapseToEnd();
  }
  bar.onpointerdown = e => { if (!e.target.closest("input,select")) e.preventDefault(); };
  // Effects panel: outline, shadow, gradient and colour (RGB + CMYK).
  const fx = document.createElement("div"); fx.className = "fxpanel"; fx.hidden = true; document.getElementById("stage").append(fx);
  let mode = null, key = "color", sys = "rgb", kept = null;
  const shade = t => t.sh || { on: !!t.shadow, c: "#000000", a: 45, d: 4, b: 5, o: 45 };
  const edgeW = t => t.edgeW ?? t.size * (t.edge || 0);
  const rgb = h => { h = h.slice(1); if (h.length === 3) h = h.replace(/./g, "$&$&"); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
  const hex = a => "#" + a.map(v => Math.round(v).toString(16).padStart(2, "0")).join("");
  const cmyk = ([r, g, b]) => { const k = 1 - Math.max(r, g, b) / 255; return [r, g, b].map(v => k === 1 ? 0 : (1 - v / 255 - k) / (1 - k) * 100).concat(k * 100).map(Math.round); };
  const fromCmyk = ([c, m, y, k]) => [c, m, y].map(v => 255 * (1 - v / 100) * (1 - k / 100));
  const colorOf = (t, id) => id === "edgeC" ? t.edgeC || (/^#f{3}(f{3})?$/i.test(t.color) ? "#111111" : "#ffffff") : id === "shC" ? shade(t).c : id === "color2" ? t.color2 || "#f4ad19" : /^#/.test(t.color) ? t.color : "#111111";
  function setColor(t, v) {
    if (key === "shC") t.sh = { ...shade(t), c: v };
    else if (key === "color") { t.color = v; t.html = t.html.replace(/([";\s])color:[^;"]+;?/g, "$1").replace(/ color="[^"]*"/g, ""); }
    else t[key] = v;
  }
  const slide = (id, label, v, min, max) => `<label>${label}<input type="range" data-k="${id}" min="${min}" max="${max}" value="${Math.round(v)}"><b>${Math.round(v)}</b></label>`;
  const swatch = (t, id, label) => `<button data-col="${id}" class="${key === id ? "on" : ""}"><i style="background:${colorOf(t, id)}"></i>${label}</button>`;
  function panel() {
    const t = layers[cur].text;
    if (!mode || !t) return void (fx.hidden = true);
    let h = `<div class="fxhead">${mode}<button data-x>✕</button></div>`;
    if (mode === "Outline") h += slide("edgeW", "Size", edgeW(t), 0, 30) + swatch(t, "edgeC", "Colour");
    if (mode === "Shadow") { const s = shade(t); h += `<label>On<input type="checkbox" data-k="on" ${s.on ? "checked" : ""}></label>` + slide("a", "Angle", s.a, 0, 360) + slide("d", "Distance", s.d, 0, 60) + slide("b", "Blur", s.b, 0, 40) + slide("o", "Opacity", s.o, 0, 100) + swatch(t, "shC", "Colour"); }
    if (mode === "Gradient") h += `<label>On<input type="checkbox" data-k="grad" ${t.color2 ? "checked" : ""}></label>` + swatch(t, "color", "Colour 1") + swatch(t, "color2", "Colour 2") + slide("ga", "Angle", t.ga || 0, 0, 360);
    const v = colorOf(t, key), c = rgb(v);
    const radio = n => `<label><input type="radio" name="sys" data-sys="${n}" ${sys === n ? "checked" : ""}>${n.toUpperCase()}</label>`;
    const four = kept && kept.hex === hex(c) ? kept.v : cmyk(c);
    h += `<i style="background:${hex(c)};height:22px;width:100%"></i><div style="display:flex;gap:16px">${radio("rgb")}${radio("cmyk")}</div>`;
    h += sys === "rgb" ? ["R", "G", "B"].map((n, i) => slide("rgb" + i, n, c[i], 0, 255)).join("") : ["C", "M", "Y", "K"].map((n, i) => slide("cmyk" + i, n, four[i], 0, 100)).join("");
    const top = fx.scrollTop; fx.innerHTML = h; fx.hidden = false; fx.scrollTop = top;
  }
  function openFx(name) { mode = name; key = { Outline: "edgeC", Shadow: "shC" }[name] || "color"; fx.scrollTop = 0; panel(); }
  fx.onclick = e => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.col) { key = b.dataset.col; panel(); } else { mode = null; fx.hidden = true; }
  };
  fx.oninput = e => {
    const t = layers[cur].text, el = e.target, id = el.dataset.k, v = +el.value;
    if (el.dataset.sys) { sys = el.dataset.sys; return; }
    if (!t || !id) return;
    if (id === "edgeW") t.edgeW = v;
    else if (id === "on") t.sh = { ...shade(t), on: el.checked };
    else if (["a", "d", "b", "o"].includes(id)) t.sh = { ...shade(t), on: true, [id]: v };
    else if (id === "grad") t.color2 = el.checked ? "#f4ad19" : null;
    else if (id === "ga") t.ga = v;
    else if (id === "pick") setColor(t, el.value);
    else {
      const vals = [...fx.querySelectorAll(`[data-k^="${sys}"]`)].map(i => +i.value);
      const h = hex(sys === "rgb" ? vals : fromCmyk(vals));
      if (sys === "cmyk") kept = { hex: h, v: vals };
      setColor(t, h);
    }
    if (el.type === "range") el.nextElementSibling.textContent = v;
    paintText(t); showFrame();
  };
  // Refresh the other colour sliders once a drag ends.
  fx.onchange = () => panel();
  function effect(a, t) {
    if (a === "lsm" || a === "lsp") t.ls = Math.max(-3, Math.min(30, (t.ls || 0) + (a === "lsp" ? 1 : -1)));
    else if (a === "lhm" || a === "lhp") t.lh = Math.max(0.8, Math.min(3, Math.round(((t.lh || 1.3) + (a === "lhp" ? 0.1 : -0.1)) * 10) / 10));
    else if (a === "sxm" || a === "sxp") t.sx = Math.max(0.4, Math.min(2.5, Math.round(((t.sx || 1) + (a === "sxp" ? 0.1 : -0.1)) * 10) / 10));
    else return false;
    return true;
  }
  // Point turned back into the text box's own (unrotated) space, in screen pixels of the canvas.
  const local = (t, p) => { const k = scaleOf(t), w = t.bw * k * (t.sx || 1), h = t.h * k, cx = t.x * k + t.bw * k / 2, cy = t.y * k + h / 2, r = -(t.rot || 0), dx = p.x - cx, dy = p.y - cy;
    return { x: dx * Math.cos(r) - dy * Math.sin(r), y: dx * Math.sin(r) + dy * Math.cos(r), w: w / 2, h: h / 2, cx, cy }; };
  function duplicate() {
    const copy = { ...layers[cur].text };
    copy.x += 20; copy.y += 20;
    document.getElementById("layerAdd").click(); layers[cur].text = copy; picked = true; paintText(copy); showFrame();
  }
  // Text selected with Move: the change applies to the whole text, without opening the keyboard.
  function change(a, c) {
    const t = layers[cur].text;
    if (!t) return;
    if (a === "all") return open(t, cur);
    if (a === "ok" || a === "no") { picked = false; frame.hidden = bar.hidden = true; return; }
    if (a === "del") {
      layers[cur].text = null;
      if (layers.length > 1) { layers.splice(cur, 1); load(Math.max(0, cur - 1)); }
      else ctx.clearRect(0, 0, area.clientWidth, area.clientHeight);
      return showFrame();
    }
    if (["Color", "Outline", "Shadow", "Gradient"].includes(a)) return openFx(a);
    if (a === "dup") return duplicate();
    if (effect(a, t)) { paintText(t); return showFrame(); }
    if (c) { t.color = c; t.html = t.html.replace(/([";\s])color:[^;"]+;?/g, "$1").replace(/ color="[^"]*"/g, ""); }
    else if (a === "bold" || a === "italic" || a === "underline") t[a] = !t[a];
    else if (a === "plus" || a === "minus") t.size = Math.max(8, Math.min(200, t.size + (a === "plus" ? 2 : -2)));
    else t.align = a;
    paintText(t); showFrame();
  }
  bar.querySelector(".fontsel").onchange = e => {
    const font = e.target.value, t = edit ? edit.t : layers[cur].text;
    e.target.value = "";
    if (!font || !t) return;
    if (edit) return command("fontName", font);
    t.font = font; t.html = t.html.replace(/font-family:[^;]+?(;|(?=" )|(?=">))/g, "").replace(/ face="[^"]*"/g, "");
    paintText(t); showFrame();
  };
  bar.onclick = e => {
    const b = e.target.closest("button");
    if (!b) return;
    const { a, c } = b.dataset;
    if (!edit) return change(a, c);
    const t = edit.t;
    if (a === "dup") { finish(true); if (layers[cur].text) duplicate(); return; }
    if (["Color", "Outline", "Shadow", "Gradient"].includes(a)) { finish(true); picked = true; showFrame(); return openFx(a); }
    if (effect(a, t)) return boxCss(edit.box, t);
    if (c) return command("foreColor", c);
    if (a === "bold" || a === "italic" || a === "underline") return command(a);
    if (a === "all") return document.execCommand("selectAll");
    if (a === "ok" || a === "no" || a === "del") return finish(a === "ok", a === "del");
    if (a === "plus" || a === "minus") t.size = Math.max(8, Math.min(200, t.size + (a === "plus" ? 2 : -2)));
    else t.align = a;
    Object.assign(edit.box.style, { fontSize: t.size + "px", textAlign: t.align });
  };
  const hit = p => {
    for (let i = layers.length - 1; i >= 0; i--) {
      const t = layers[i].text;
      if (!t || layers[i].locked || layers[i].hidden) continue;
      const k = scaleOf(t);
      const q = local(t, p), g = 14 / zoom;
      if (Math.abs(q.x) <= q.w + g && Math.abs(q.y) <= q.h + g) return i;
      if (i === cur && !frame.hidden && Math.hypot(q.x, q.y + q.h + 28) < 18 / zoom) return i;
    }
    return -1;
  };
  // Runs before the drawing and Move handlers.
  for (const type of ["pointerdown", "pointermove", "pointerup", "pointercancel"]) window.addEventListener(type, e => {
    if (!area.contains(e.target)) {
      if (type === "pointerup" && edit && !e.target.closest(".textbar,.zoom-control")) finish(true);
      return;
    }
    if (edit && edit.box.contains(e.target)) return e.stopImmediatePropagation();
    const p = toCanvasPoint(e.clientX, e.clientY);
    if (edit) { e.stopImmediatePropagation(); if (type === "pointerup") finish(true); return; }
    if (type === "pointerdown") {
      if (edit) return e.stopImmediatePropagation();
      const i = tool === "move" || tool === "text" ? hit(p) : -1;
      if (i >= 0) {
        const again = i === cur && !frame.hidden;
        picked = tool === "move";
        if (i !== cur) { park(); load(i); }
        const t = layers[cur].text, k = scaleOf(t);
        const q = local(t, p), near = (x, y) => picked && Math.hypot(q.x - x, q.y - y) < 20 / zoom;
        const part = near(0, -q.h - 28) ? "rotate" : near(q.w, q.h) ? "size" : near(q.w, 0) ? "right" : near(-q.w, 0) ? "left" : null;
        drag = { p, t: { ...t }, part, q, again: again || tool === "text", moved: false };
        showFrame();
      } else if (tool === "text") start = p;
      else {
        picked = false; frame.hidden = bar.hidden = true;
        // Painting never goes on a text layer, so the text stays editable.
        if (tool !== "move" && layers[cur].text) document.getElementById("layerAdd").click();
        return;
      }
      e.stopImmediatePropagation(); e.preventDefault();
    } else if (drag) {
      e.stopImmediatePropagation();
      const t = layers[cur].text, k = scaleOf(t), dx = (p.x - drag.p.x) / k, dy = (p.y - drag.p.y) / k;
      if (type === "pointermove" && (drag.moved || Math.hypot(dx, dy) > 4)) {
        drag.moved = true;
        const r = drag.t.rot || 0, along = dx * Math.cos(r) + dy * Math.sin(r);
        if (drag.part === "rotate") t.rot = r + Math.atan2(p.y - drag.q.cy, p.x - drag.q.cx) - Math.atan2(drag.p.y - drag.q.cy, drag.p.x - drag.q.cx);
        else if (drag.part === "left" || drag.part === "right") {
          const w = Math.max(30, drag.t.bw + (drag.part === "right" ? along : -along)), shift = (w - drag.t.bw) / 2 * (drag.part === "right" ? 1 : -1);
          t.para = true; t.w = w; paintText(t);
          t.x = drag.t.x + drag.t.bw / 2 + shift * Math.cos(r) - t.bw / 2; t.y = drag.t.y + drag.t.h / 2 + shift * Math.sin(r) - t.h / 2;
        } else if (drag.part === "size") {
          const s = Math.max(0.2, (drag.t.bw + along) / drag.t.bw);
          t.size = drag.t.size * s; t.w = drag.t.w * s;
          t.html = drag.t.html;
        } else { t.x = drag.t.x + dx; t.y = drag.t.y + dy; }
        paintText(t); showFrame();
      } else if (type !== "pointermove") {
        const reopen = drag.again && !drag.moved && type === "pointerup";
        drag = null;
        if (reopen) open(t, cur);
      }
    } else if (tool === "text") {
      e.stopImmediatePropagation();
      if (type === "pointerup" && start) {
        const para = Math.abs(p.x - start.x) > 30;
        open({ html: "", x: para ? Math.min(start.x, p.x) : start.x, y: para ? Math.min(start.y, p.y) : start.y - 12, w: Math.abs(p.x - start.x), para,
          size: Math.max(12, brushSize * 5), align: "left", color: strokeColor, opacity, pw: area.clientWidth }, null);
        start = null;
      }
    }
  }, true);
  document.addEventListener("click", e => { if (!e.target.closest(".textbar")) setTimeout(showFrame); });
})();
