// Text objects: each text has its own layer, stays editable and moves as one piece.
(() => {
  let start = null, edit = null, drag = null, range = null, picked = false;
  const bar = document.createElement("div"); bar.className = "textbar"; bar.hidden = true;
  const btn = (a, t) => `<button data-a="${a}">${t}</button>`;
  bar.innerHTML = btn("bold", "<b>B</b>") + btn("italic", "<i>I</i>") + btn("underline", "<u>U</u>") + '<select class="fontsel" title="Font"><option value="">Font ▾</option><optgroup label="English"><option>Arial</option><option>Times New Roman</option><option>Courier New</option><option>Roboto</option><option>Poppins</option><option>Oswald</option><option>Playfair Display</option><option>Lobster</option><option>Pacifico</option><option>Dancing Script</option><option>Bebas Neue</option><option>Caveat</option></optgroup><optgroup label="తెలుగు"><option>Noto Sans Telugu</option><option>Noto Serif Telugu</option><option>Ramabhadra</option><option>Mandali</option><option>NTR</option><option>Gidugu</option><option>Suranna</option><option>Ponnala</option><option>Timmana</option><option>Mallanna</option><option>Dhurjati</option><option>Lakki Reddy</option><option>Peddana</option><option>Ravi Prakash</option><option>Sree Krushnadevaraya</option><option>Tenali Ramakrishna</option><option>Gurajada</option><option>Chathura</option></optgroup></select>' +
    btn("minus", "A−") + btn("plus", "A+") + btn("left", "⇤") + btn("center", "↔") + btn("right", "⇥") + btn("justify", "☰") +
    ["#111111", "#e11d1d", "#1565d8", "#14933b", "#f4ad19", "#ffffff"].map(c => `<button data-c="${c}" style="background:${c};width:28px;height:30px"></button>`).join("") +
    `<input type="color" title="Any colour">` + btn("edge", "Outline") + btn("shadow", "Shadow") + btn("grad", "Gradient") + btn("lsm", "AV−") + btn("lsp", "AV+") + btn("lhm", "↕−") + btn("lhp", "↕+") + btn("dup", "Copy") + btn("ok", "✓ Done") + btn("no", "✕") + btn("del", "🗑");
  const frame = document.createElement("div"); frame.className = "textframe"; frame.hidden = true;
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
    ctx.translate(t.x * k, t.y * k); ctx.scale(k, k);
    ctx.letterSpacing = (t.ls || 0) + "px";
    let fade = null;
    if (t.color2) { fade = ctx.createLinearGradient(0, 0, base.width, 0); fade.addColorStop(0, t.color); fade.addColorStop(1, t.color2); }
    for (let node; (node = walker.nextNode());) {
      const el = node.parentElement, s = getComputedStyle(el);
      let underline = false;
      for (let p = el; p && p !== m.parentElement; p = p.parentElement) underline = underline || getComputedStyle(p).textDecorationLine.includes("underline");
      ctx.font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`; ctx.fillStyle = fade || s.color;
      for (const word of node.data.matchAll(underline ? /\S+ */g : /\S+/g)) {
        const r = document.createRange(); r.setStart(node, word.index); r.setEnd(node, word.index + word[0].length);
        const rects = [...r.getClientRects()].filter(q => q.width);
        // A word too long for the box is painted letter by letter.
        const parts = rects.length > 1 ? [...word[0]].map((ch, i) => { const c = document.createRange(); c.setStart(node, word.index + i); c.setEnd(node, word.index + i + 1); return [ch, c.getBoundingClientRect()]; }) : rects.map(q => [word[0], q]);
        for (const [text, q] of parts) {
          const x = q.left - base.left, y = q.top - base.top;
          if (t.shadow) { const px = ctx.getTransform().a; ctx.shadowColor = "rgba(0,0,0,.45)"; ctx.shadowBlur = 5 * px; ctx.shadowOffsetX = ctx.shadowOffsetY = 3 * px; }
          if (t.edge) { ctx.lineJoin = "round"; ctx.lineWidth = Math.max(2, t.size * t.edge); ctx.strokeStyle = /^#f{3}(f{3})?$/i.test(t.color) ? "#111111" : "#ffffff"; ctx.strokeText(text, x, y + q.height / 2); ctx.shadowColor = "transparent"; }
          ctx.fillText(text, x, y + q.height / 2); ctx.shadowColor = "transparent";
          if (underline) ctx.fillRect(x, y + q.height * 0.88, q.width, Math.max(1, t.size / 15));
        }
      }
    }
    ctx.restore(); t.h = base.height; t.bw = base.width; m.remove();
    // Repaint once a web font that was still downloading has arrived.
    if (document.fonts.status === "loading") document.fonts.ready.then(() => { if (!edit && layers[cur].text === t) { paintText(t); showFrame(); } });
  }
  function showFrame() {
    const t = layers[cur].text;
    if (tool !== "move") picked = false;
    frame.hidden = !(picked && t && tool === "move" && !edit);
    if (!edit) bar.hidden = frame.hidden;
    if (frame.hidden) return;
    const k = scaleOf(t);
    Object.assign(frame.style, { left: t.x * k + "px", top: t.y * k + "px", width: t.bw * k + "px", height: t.h * k + "px" });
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
  bar.querySelector("input").onchange = e => edit ? command("foreColor", e.target.value) : change(null, e.target.value);
  // Extra effects, stored on the text so they stay editable.
  const next = (list, v) => list[(list.indexOf(v) + 1) % list.length];
  function effect(a, t) {
    if (a === "edge") t.edge = next([0, 0.08, 0.16], t.edge || 0);
    else if (a === "shadow") t.shadow = !t.shadow;
    else if (a === "grad") t.color2 = next([null, "#f4ad19", "#e11d1d", "#1565d8", "#14933b"], t.color2 || null);
    else if (a === "lsm" || a === "lsp") t.ls = Math.max(-3, Math.min(30, (t.ls || 0) + (a === "lsp" ? 1 : -1)));
    else if (a === "lhm" || a === "lhp") t.lh = Math.max(0.8, Math.min(3, Math.round(((t.lh || 1.3) + (a === "lhp" ? 0.1 : -0.1)) * 10) / 10));
    else return false;
    return true;
  }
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
      if (p.x >= t.x * k - 8 && p.x <= (t.x + t.bw) * k + 14 && p.y >= t.y * k - 8 && p.y <= (t.y + t.h) * k + 14) return i;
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
        const corner = Math.hypot(p.x - (t.x + t.bw) * k, p.y - (t.y + t.h) * k) < 20 / zoom;
        drag = { p, t: { ...t }, corner, again: again || tool === "text", moved: false };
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
        if (drag.corner) {
          const s = Math.max(0.2, (drag.t.bw + dx) / drag.t.bw);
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
