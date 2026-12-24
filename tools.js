// Marquee select, Image menu, page orientation, save options and gradients.
(() => {
  const q = s => document.querySelector(s);
  const make = (tag, props) => Object.assign(document.createElement(tag), props);
  const blankLike = (w = canvas.width, h = canvas.height) => make("canvas", { width: w, height: h });
  const raw = draw => { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over"; draw(); ctx.restore(); };
  const put = src => raw(() => { ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.drawImage(src, 0, 0); });
  const content = src => {
    const d = src.getContext("2d").getImageData(0, 0, src.width, src.height).data;
    let x1 = src.width, y1 = src.height, x2 = -1, y2 = -1;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 8) { const p = i >> 2, x = p % src.width, y = (p / src.width) | 0; x1 = Math.min(x1, x); y1 = Math.min(y1, y); x2 = Math.max(x2, x); y2 = Math.max(y2, y); }
    return x2 < 0 ? null : { x: x1, y: y1, w: x2 - x1 + 1, h: y2 - y1 + 1 };
  };
  const cut = (src, r) => { const c = blankLike(Math.max(1, Math.round(r.w)), Math.max(1, Math.round(r.h))); c.getContext("2d").drawImage(src, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height); return c; };

  // ----- Marquee selection, and a visible box while dragging a text paragraph -----
  const selBtn = make("button", { id: "selectBtn", innerHTML: "<span>⬚</span><small>Select</small>" });
  q("#moveBtn").after(selBtn);
  selBtn.onclick = () => { tool = "select"; sel = null; drawBox(); document.querySelectorAll(".tool,#bucketBtn,#moveBtn").forEach(b => b.classList.remove("active")); q("#shapeSelect").value = ""; selBtn.classList.add("active"); setStatus("Drag a box around a group, or tap for the whole layer"); };
  document.addEventListener("click", () => selBtn.classList.toggle("active", tool === "select"));
  const marquee = make("div", { className: "marquee", hidden: true }); area.append(marquee);
  let start = null;
  const rectTo = p => ({ x: Math.min(start.x, p.x), y: Math.min(start.y, p.y), w: Math.abs(p.x - start.x), h: Math.abs(p.y - start.y) });
  for (const type of ["pointerdown", "pointermove", "pointerup", "pointercancel"]) window.addEventListener(type, e => {
    const selecting = tool === "select";
    if ((!selecting && tool !== "text") || (type === "pointerdown" && (!area.contains(e.target) || q(".typebox")))) return;
    if (!start && type !== "pointerdown") return;
    const p = toCanvasPoint(e.clientX, e.clientY);
    if (selecting) { e.stopImmediatePropagation(); e.preventDefault(); }
    if (type === "pointerdown") start = p;
    else if (type === "pointermove") { const r = rectTo(p); marquee.hidden = false; Object.assign(marquee.style, { left: r.x + "px", top: r.y + "px", width: r.w + "px", height: r.h + "px" }); }
    else {
      const r = rectTo(p); start = null; marquee.hidden = true;
      if (selecting && type === "pointerup") lift(r);
    }
  }, true);
  function lift(r) {
    if (layers[cur].text) return alert("This is a text layer. Use Move to move or resize text.");
    const k = canvas.width / area.clientWidth, tap = r.w < 6 && r.h < 6;
    const region = tap ? { x: 0, y: 0, w: canvas.width, h: canvas.height } : { x: Math.max(0, Math.round(r.x * k)), y: Math.max(0, Math.round(r.y * k)), w: Math.round(r.w * k), h: Math.round(r.h * k) };
    if (region.w < 1 || region.h < 1) return;
    const part = cut(canvas, region), box = content(part);
    if (!box) return;
    const obj = cut(part, box), x = region.x + box.x, y = region.y + box.y;
    const rest = blankLike(), g = rest.getContext("2d"); g.drawImage(canvas, 0, 0); g.clearRect(x, y, box.w, box.h);
    q("#moveBtn").click();
    sel = { obj, rest, x, y, w: box.w, h: box.h }; drawBox();
  }

  // ----- Image menu -----
  const rasterOk = list => !list.some(l => l.text) || confirm("Text will become part of the picture and can no longer be edited. Continue?");
  function rotate(deg) {
    if (!rasterOk([layers[cur]])) return;
    const part = sel ? sel.obj : content(canvas) && cut(canvas, content(canvas));
    if (!part) return;
    const box = sel || content(canvas), rest = sel ? sel.rest : blankLike();
    const tilt = sel?.angle || 0, size = sel ? [sel.w, sel.h] : [part.width, part.height];
    snapshot(); layers[cur].text = null; sel = null; drawBox();
    const turned = deg === 180 ? [size[0], size[1]] : [size[1], size[0]];
    const fit = Math.min(1, canvas.width / turned[0], canvas.height / turned[1]);
    put(rest);
    raw(() => { ctx.translate(box.x + box.w / 2, box.y + box.h / 2); ctx.rotate(deg * Math.PI / 180 + tilt); ctx.scale(fit, fit); ctx.drawImage(part, -size[0] / 2, -size[1] / 2, size[0], size[1]); });
  }
  function flip(horizontal) {
    if (!rasterOk(layers)) return;
    park(); sel = null;
    for (const l of layers) {
      const c = blankLike(), g = c.getContext("2d");
      g.translate(horizontal ? c.width : 0, horizontal ? 0 : c.height); g.scale(horizontal ? -1 : 1, horizontal ? 1 : -1); g.drawImage(l.px, 0, 0, c.width, c.height);
      l.px = c; l.text = null; l.h = []; l.r = [];
    }
    load(cur);
  }
  function orient(landscape) {
    const size = page || [area.clientWidth / 37.8, area.clientHeight / 37.8];
    if ((size[0] > size[1]) === landscape) return;
    if (!rasterOk(layers)) return;
    park(); sel = null;
    const old = layers.map(l => l.px);
    page = [size[1], size[0]]; screenRatio = 0; fitPage(); resizeCanvas();
    layers.forEach((l, i) => {
      const c = blankLike(), k = Math.min(c.width / old[i].width, c.height / old[i].height), w = old[i].width * k, h = old[i].height * k;
      c.getContext("2d").drawImage(old[i], (c.width - w) / 2, (c.height - h) / 2, w, h);
      l.px = c; l.text = null; l.h = []; l.r = [];
    });
    load(cur); resetView();
  }
  let mode = "RGB";
  const drop = make("div", { className: "drop", hidden: true }), btn = make("button", { className: "menu", textContent: "Image" });
  const items = [["Rotate 180°", () => rotate(180)], ["Rotate 90° CW", () => rotate(90)], ["Rotate 90° CCW", () => rotate(-90)],
    ["Mode: RGB ✓", () => setMode("RGB")], ["Mode: CMYK", () => setMode("CMYK")]];
  for (const [label, run] of items) { const b = make("button", { textContent: label }); b.onclick = () => { drop.hidden = true; run(); }; drop.append(b); }
  function setMode(m) {
    mode = m;
    [...drop.children].slice(-2).forEach((b, i) => b.textContent = "Mode: " + ["RGB", "CMYK"][i] + (["RGB", "CMYK"][i] === m ? " ✓" : ""));
    if (m === "CMYK") alert("CMYK applies to PDF export. PNG, JPG and the screen stay RGB.");
  }
  const fileBtn = q(".menubar .menu"), fileDrop = q(".menubar .drop");
  fileDrop.after(btn, drop);
  btn.onclick = () => { const show = drop.hidden; document.querySelectorAll(".drop").forEach(d => d.hidden = true); drop.hidden = !show; drop.style.left = btn.offsetLeft + "px"; };
  window.addEventListener("pointerdown", e => { if (e.target !== btn && !drop.contains(e.target)) drop.hidden = true; }, true);
  for (const [label, land] of [["Page: Portrait", false], ["Page: Landscape", true]]) {
    const b = make("button", { textContent: label }); b.onclick = e => { e.stopPropagation(); fileDrop.hidden = true; orient(land); }; fileDrop.append(b);
  }

  // ----- Save dialog: choose, then OK -----
  const dlg = q("#saveDlg");
  dlg.innerHTML = `<h3>Save / Export</h3><input id="saveName" type="text" maxlength="60" placeholder="File name (optional)">
    <select id="fmt"><option value="jpg">JPG</option><option value="png">PNG</option><option value="pdf">PDF</option><option value="gallery">App Gallery</option></select>
    <select id="qual"><option value="0.7">Medium</option><option value="0.85">High</option><option value="1" selected>Maximum</option></select>
    <label id="clearRow"><input type="checkbox" id="clearBg"> Transparent background</label>
    <div><button id="saveOk">OK</button><button id="saveNo">Cancel</button></div>`;
  const rows = () => { q("#qual").hidden = q("#fmt").value !== "jpg"; q("#clearRow").hidden = q("#fmt").value !== "png"; };
  q("#fmt").onchange = rows; rows();
  dlg.onclick = null;
  q("#saveNo").onclick = () => dlg.close();
  q("#saveOk").onclick = () => { dlg.close(); const f = q("#fmt").value; if (f === "gallery") saveSketch(); else save(f); };
  render = type => {
    const w = page ? Math.round(page[0] / 2.54 * dpi) : canvas.width, h = page ? Math.round(page[1] / 2.54 * dpi) : canvas.height;
    const c = blankLike(w, h), g = c.getContext("2d");
    if (!(type === "image/png" && q("#clearBg").checked)) { g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); }
    g.imageSmoothingQuality = "high";
    layers.forEach((l, i) => { const src = i === cur ? canvas : l.px; if (src && !l.hidden) g.drawImage(src, 0, 0, w, h); });
    const bytes = Uint8Array.from(atob(c.toDataURL(type, Number(q("#qual").value)).split(",")[1]), x => x.charCodeAt(0));
    return { bytes, w, h, c };
  };
  async function save(f) {
    if (f !== "pdf" || mode !== "CMYK") return exportAs(f);
    if (!window.CompressionStream) return alert("This browser cannot write CMYK PDF. Open the app in Chrome.");
    const { w, h, c } = render("image/jpeg"), rgb = c.getContext("2d").getImageData(0, 0, w, h).data, out = new Uint8Array(w * h * 4);
    for (let i = 0; i < out.length; i += 4) {
      const k = 255 - Math.max(rgb[i], rgb[i + 1], rgb[i + 2]), d = 255 - k || 1;
      for (let n = 0; n < 3; n++) out[i + n] = Math.round((255 - rgb[i + n] - k) * 255 / d);
      out[i + 3] = k;
    }
    const bytes = new Uint8Array(await new Response(new Blob([out]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer());
    // pdfOf writes an RGB JPEG; only the two image keywords differ for CMYK data.
    const parts = pdfOf({ bytes, w, h }, "/DeviceCMYK", "/FlateDecode");
    const a = make("a", { href: URL.createObjectURL(new Blob(parts, { type: "application/pdf" })), download: `${sketchName() || "RR-Sketch"}-CMYK.pdf` });
    document.body.append(a); a.click(); a.remove();
  }

  // ----- Gradient colour for Fill and Stroke -----
  const grad = window.grad = { fill: null, stroke: null };
  function paintOf(g, box) {
    const k = canvas.width / area.clientWidth, b = box || { x: 0, y: 0, w: area.clientWidth, h: area.clientHeight };
    return window.gradAt(ctx, b.x, b.y, b.w, b.h, g);
  }
  // Recolours only the pixels that a bucket action has just changed.
  function withGradient(fn, key) {
    return point => {
      const before = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      // With a gradient, an area already in the plain Fill colour must still repaint.
      const plain = fillColor; if (grad[key] && key === "fill") fillColor = "#010203";
      try { fn(point); } finally { fillColor = plain; }
      if (!grad[key]) return;
      const after = ctx.getImageData(0, 0, canvas.width, canvas.height).data, mask = blankLike(), m = new ImageData(canvas.width, canvas.height);
      let x1 = canvas.width, y1 = canvas.height, x2 = -1, y2 = -1;
      for (let i = 0; i < after.length; i += 4) {
        if (after[i] === before[i] && after[i + 1] === before[i + 1] && after[i + 2] === before[i + 2] && after[i + 3] === before[i + 3]) continue;
        m.data[i + 3] = after[i + 3]; const p = i / 4, x = p % canvas.width, y = (p / canvas.width) | 0;
        x1 = Math.min(x1, x); y1 = Math.min(y1, y); x2 = Math.max(x2, x); y2 = Math.max(y2, y);
      }
      if (x2 < 0) return;
      mask.getContext("2d").putImageData(m, 0, 0);
      const k = canvas.width / area.clientWidth, g = mask.getContext("2d");
      g.globalCompositeOperation = "source-in"; g.scale(k, k);
      const lg = paintOf(grad[key], { x: x1 / k, y: y1 / k, w: (x2 - x1) / k, h: (y2 - y1) / k });
      g.fillStyle = lg; g.fillRect(0, 0, area.clientWidth, area.clientHeight);
      raw(() => ctx.drawImage(mask, 0, 0));
    };
  }
  floodFillAt = withGradient(floodFillAt, "fill");
  const fillHere = floodFillAt;
  floodFillAt = point => {
    if (layers.length < 2) return fillHere(point);
    const own = blankLike(); own.getContext("2d").drawImage(canvas, 0, 0);
    const all = blankLike(), g = all.getContext("2d");
    layers.forEach((l, i) => { const src = i === cur ? own : l.px; if (src && !l.text) g.drawImage(src, 0, 0, all.width, all.height); });
    put(all);
    const before = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    fillHere(point);
    const after = ctx.getImageData(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < before.length; i += 4)
      if ([0, 1, 2, 3].every(n => after.data[i + n] === before[i + n])) after.data.fill(0, i, i + 4);
    const changed = blankLike(); changed.getContext("2d").putImageData(after, 0, 0);
    put(own); raw(() => ctx.drawImage(changed, 0, 0));
  };
  recolourExistingStrokeAt = withGradient(recolourExistingStrokeAt, "stroke");
  const plainShape = renderShape;
  renderShape = (points, settings) => {
    const xs = points.map(p => p.x), ys = points.map(p => p.y);
    const box = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
    const key = window.strokeHidden && settings.tool !== "shape-line" ? "fill" : "stroke";
    if (!grad[key]) return plainShape(points, settings);
    const proto = Object.getPrototypeOf(ctx), prop = key === "fill" ? "fillStyle" : "strokeStyle", desc = Object.getOwnPropertyDescriptor(proto, prop), lg = paintOf(grad[key], box);
    desc.set.call(ctx, lg);
    Object.defineProperty(ctx, prop, { configurable: true, get: () => lg, set: () => {} });
    try { plainShape(points, settings); } finally { delete ctx[prop]; }
  };
  q(".palette").addEventListener("click", e => {
    const pal = e.currentTarget;
    if (e.target.dataset.c && pal.pickSlot && pal.pickSlot(e.target.dataset.c)) e.stopPropagation();
  }, true);
  let pickStop = () => false;
  // While a gradient box is chosen, palette colours go into it.
  window.addEventListener("click", e => { if (e.target.dataset?.c && e.target.closest(".palette") && pickStop(e.target.dataset.c)) e.stopPropagation(); }, true);
  window.addEventListener("input", e => { if (e.target.id === "anyColour" && pickStop(e.target.value)) e.stopPropagation(); }, true);
  // Adds the gradient controls whenever the colour panel opens.
  for (const [id, key] of [["#fillColor", "fill"], ["#color", "stroke"]]) q(id).addEventListener("click", () => {
    const pal = q(".palette"), g = grad[key] || { a: q(id).value, b: "#ffffff", dir: "h" };
    const box = make("div", { className: "gradbox" });
    box.innerHTML = `<b>Gradient</b><small>Tap box 1 or 2, then a colour below</small><div><button class="stop">1</button><button class="stop">2</button></div>
      <label>Angle <output></output><input type="range" class="gang" min="0" max="360" step="5"></label>
      <button>Apply gradient</button><button>Solid colour</button>`;
    const [s1, s2, apply, solid] = box.querySelectorAll("button"), stops = [s1, s2], colour = [g.a, g.b], dir = box.querySelector(".gang"), out = box.querySelector("output");
    let pick = -1;
    const show = () => stops.forEach((b, i) => { b.style.background = colour[i]; b.classList.toggle("on", i === pick); });
    stops.forEach((b, i) => b.onclick = () => { pick = i; show(); });
    pickStop = c => { if (pick < 0 || !box.isConnected) return false; colour[pick] = c; show(); return true; };
    dir.value = window.angleOf(g); out.textContent = dir.value + "°"; show();
    dir.oninput = e => { e.stopPropagation(); out.textContent = dir.value + "°"; };
    dir.onchange = () => apply.click();
    apply.onclick = () => { grad[key] = { a: colour[0], b: colour[1], angle: Number(dir.value) }; pal.hidden = true; setStatus("Gradient on: use Bucket or draw a shape"); };
    solid.onclick = () => { grad[key] = null; pick = -1; show(); pal.hidden = true; };
    pal.prepend(box);
  });
})();
