// Selected drawing: move, resize, rotate, recolour, thickness, opacity, copy. Also layer lock/hide.
(() => {
  const q = s => document.querySelector(s);
  const make = (tag, props) => Object.assign(document.createElement(tag), props);
  const clone = (src, w = src.width, h = src.height) => { const c = make("canvas", { width: w, height: h }); c.getContext("2d").drawImage(src, 0, 0); return c; };
  const K = () => canvas.width / Math.max(1, area.clientWidth);
  const raw = draw => { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over"; draw(); ctx.restore(); };

  // Every change is rebuilt from the untouched original, so it can be changed again and again.
  function prepare() {
    if (sel.orig) return;
    Object.assign(sel, { orig: sel.obj, sx: sel.w / sel.obj.width, sy: sel.h / sel.obj.height, pad: 0, rot: 0, size0: brushSize, op0: opacity, alpha: 1, paint: null, saved: false });
  }
  const save = () => { if (!sel.saved) { snapshot(); sel.saved = true; layers[cur].fills = []; } };
  function rebuild() {
    const grow = Math.round((brushSize - sel.size0) / 2 * K()), r = Math.abs(grow), pad = Math.max(0, grow), o = sel.orig;
    const c = clone(make("canvas", { width: 1, height: 1 }), o.width + pad * 2, o.height + pad * 2), g = c.getContext("2d");
    g.clearRect(0, 0, c.width, c.height); g.drawImage(o, pad, pad);
    for (let i = 0; r && i < 16; i++) {
      const a = i * Math.PI / 8;
      // Thicker: stamp copies around. Thinner: keep only what all copies cover.
      g.globalCompositeOperation = grow > 0 ? "source-over" : "destination-in";
      g.drawImage(o, pad + Math.cos(a) * r, pad + Math.sin(a) * r);
    }
    if (sel.paint) {
      let style = sel.paint.a;
      if (sel.paint.b) {
        style = window.gradAt(g, 0, 0, c.width, c.height, sel.paint);
      }
      g.globalCompositeOperation = "source-in"; g.fillStyle = style; g.fillRect(0, 0, c.width, c.height);
    }
    const cx = sel.x + sel.w / 2, cy = sel.y + sel.h / 2;
    sel.obj = c; sel.pad = pad; sel.w = c.width * sel.sx; sel.h = c.height * sel.sy; sel.x = cx - sel.w / 2; sel.y = cy - sel.h / 2;
  }
  function show() {
    raw(() => {
      ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.drawImage(sel.rest, 0, 0);
      ctx.translate(sel.x + sel.w / 2, sel.y + sel.h / 2); ctx.rotate(sel.rot); ctx.globalAlpha = sel.alpha;
      ctx.drawImage(sel.obj, -sel.w / 2, -sel.h / 2, sel.w, sel.h);
    });
    drawBox();
  }
  // Handle positions, turned with the object.
  const spot = (dx, dy) => { const c = Math.cos(sel.rot), s = Math.sin(sel.rot); return { x: sel.x + sel.w / 2 + dx * c - dy * s, y: sel.y + sel.h / 2 + dx * s + dy * c }; };
  const dupBtn = make("button", { id: "dupBtn", type: "button", textContent: "⧉ Duplicate", hidden: true });
  document.body.append(dupBtn);
  dupBtn.onclick = () => {
    if (!sel) return;
    prepare(); snapshot(); const off = 24 * K(), rot = sel.rot;
    sel = { ...sel, obj: clone(sel.obj), rest: clone(canvas), x: sel.x + off, y: sel.y + off, rot, saved: true, rec: null };
    show(); drawBox();
  };
  drawBox = () => {
    box.width = canvas.width; box.height = canvas.height;
    dupBtn.hidden = true;
    if (!sel) return;
    const g = box.getContext("2d"), k = K(), rot = sel.rot || 0;
    g.translate(sel.x + sel.w / 2, sel.y + sel.h / 2); g.rotate(rot);
    g.strokeStyle = g.fillStyle = "#1677ff"; g.lineWidth = 1.5 * k;
    g.setLineDash([6 * k, 4 * k]); g.strokeRect(-sel.w / 2, -sel.h / 2, sel.w, sel.h); g.setLineDash([]);
    g.beginPath(); g.moveTo(0, -sel.h / 2); g.lineTo(0, -sel.h / 2 - 28 * k); g.stroke();
    const W = sel.w / 2, H = sel.h / 2;
    for (const [x, y] of [[0, -H - 28 * k], [-W, -H], [0, -H], [W, -H], [W, 0], [W, H], [0, H], [-W, H], [-W, 0]]) { g.beginPath(); g.arc(x, y, 7 * k, 0, 7); g.fillStyle = x === W && y === H || y < -H ? "#1677ff" : "#fff"; g.fill(); g.stroke(); }
    dupBtn.hidden = false;
  };
  let drag = null;
  for (const type of ["pointerdown", "pointermove", "pointerup", "pointercancel"]) window.addEventListener(type, e => {
    if (tool !== "move" || !area.contains(e.target) || layers[cur].text) return;
    e.stopImmediatePropagation(); e.preventDefault();
    const c = toCanvasPoint(e.clientX, e.clientY), k = K(), p = { x: c.x * k, y: c.y * k };
    if (type === "pointerdown") {
      let mode = null;
      if (sel) {
        prepare();
        const near = h => Math.hypot(p.x - h.x, p.y - h.y) < 22 * k / zoom;
        const dx = p.x - sel.x - sel.w / 2, dy = p.y - sel.y - sel.h / 2, cos = Math.cos(sel.rot), sin = Math.sin(sel.rot);
        if (near(spot(0, -sel.h / 2 - 28 * k))) mode = "rotate";
        else if (near(spot(sel.w / 2, sel.h / 2))) mode = "size";
        else if ((mode = [["r", 1, 0], ["l", -1, 0], ["b", 0, 1], ["t", 0, -1]].find(([, x, y]) => near(spot(x * sel.w / 2, y * sel.h / 2))))) mode = mode.slice(1);
        else if (Math.abs(dx * cos + dy * sin) <= sel.w / 2 && Math.abs(dy * cos - dx * sin) <= sel.h / 2) mode = "move";
      }
      if (!mode) { sel = pick(Math.round(p.x), Math.round(p.y)); if (sel) { prepare(); mode = "move"; } }
      if (sel) drag = { mode, p, x: sel.x, y: sel.y, w: sel.w, h: sel.h, sx: sel.sx, sy: sel.sy, rot: sel.rot };
      drawBox();
    } else if (type === "pointermove" && drag && sel) {
      const dx = p.x - drag.p.x, dy = p.y - drag.p.y, cx = drag.x + drag.w / 2, cy = drag.y + drag.h / 2;
      if (!drag.moved && Math.hypot(dx, dy) < 3) return;
      drag.moved = true; save();
      if (drag.mode === "move") { sel.x = drag.x + dx; sel.y = drag.y + dy; }
      else if (drag.mode === "rotate") sel.rot = drag.rot + Math.atan2(p.y - cy, p.x - cx) - Math.atan2(drag.p.y - cy, drag.p.x - cx);
      else if (Array.isArray(drag.mode)) {
        const [ax, ay] = drag.mode, c = Math.cos(drag.rot), n = Math.sin(drag.rot);
        const d = (dx * c + dy * n) * ax + (dy * c - dx * n) * ay, side = ax ? drag.w : drag.h;
        const size = Math.max(8, side + d), half = (size - side) / 2;
        if (ax) { sel.w = size; sel.sx = drag.sx * size / side; } else { sel.h = size; sel.sy = drag.sy * size / side; }
        sel.x = cx + half * (ax * c - ay * n) - sel.w / 2; sel.y = cy + half * (ax * n + ay * c) - sel.h / 2;
      }
      else {
        const s = Math.max(0.1, Math.hypot(p.x - cx, p.y - cy) / Math.max(1, Math.hypot(drag.p.x - cx, drag.p.y - cy)));
        sel.sx = drag.sx * s; sel.sy = drag.sy * s; sel.w = drag.w * s; sel.h = drag.h * s; sel.x = cx - sel.w / 2; sel.y = cy - sel.h / 2;
      }
      show();
    } else drag = null;
  }, true);

  // Colour, gradient, size and opacity controls act on the selection.
  const change = fn => { if (!sel || sel.rec || tool !== "move") return; prepare(); save(); fn(); rebuild(); show(); };
  document.addEventListener("input", e => {
    if (e.target.id === "fillColor" || e.target.id === "color") change(() => sel.paint = { a: e.target.value });
    else if (e.target.type === "range" && e.target.id !== "size" && !e.target.closest(".slim")) change(() => { if (opacity !== sel.op0) sel.alpha = opacity; });
  });
  document.addEventListener("click", e => {
    if (e.target.textContent !== "Apply gradient") return;
    const key = q(".palette b:not(.gradbox b)")?.textContent.startsWith("Stroke") ? "stroke" : "fill";
    change(() => sel.paint = { ...grad[key] });
  });

  // ----- Copy, paste in place, delete -----
  let clip = null;
  const drop = [...document.querySelectorAll(".menubar .menu")].find(b => b.textContent === "Image").nextElementSibling;
  const need = () => { if (!sel) alert("First select a drawing with Move or Select."); else prepare(); return !!sel; };
  for (const [label, run] of [
    ["Copy", () => { if (need()) clip = { obj: clone(sel.obj), x: sel.x, y: sel.y, w: sel.w, h: sel.h, rot: sel.rot }; }],
    ["Paste in place", () => {
      if (!clip) return alert("Copy something first.");
      if (layers[cur].text || layers[cur].locked || layers[cur].hidden) return alert("Choose an open drawing layer first.");
      q("#moveBtn").click(); snapshot();
      sel = { ...clip, obj: clone(clip.obj), rest: clone(canvas) }; const rot = clip.rot; prepare(); sel.rot = rot; sel.saved = true; show();
    }],
    ["Delete selection", () => { if (!need()) return; save(); raw(() => { ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.drawImage(sel.rest, 0, 0); }); sel = null; drawBox(); }]
  ]) { const b = make("button", { textContent: label }); b.onclick = () => { drop.hidden = true; run(); }; drop.append(b); }

  // ----- Stroke style for lines and shapes -----
  window.dashStyle = "solid";
  const pop = make("div", { className: "pop", hidden: true }), sbtn = make("button", { className: "rb more", innerHTML: "<span>┅</span><small>Line</small>" });
  pop.innerHTML = [["solid", "───"], ["dashed", "- - -"], ["dotted", "•••"]].map(([v, t]) => `<button data-d="${v}">${t}</button>`).join("") +
    `<select>${[1,2,3,4,5,6,7,8,9,10,12,16,20].map(n => `<option value="${n}">${n} pt</option>`).join("")}</select>`;
  q(".rail").insertBefore(sbtn, q("#bucketBtn")); document.body.append(pop);
  const pts = pop.querySelector("select"); pts.value = window.strokePt || 3; pts.onchange = () => window.strokePt = Number(pts.value);
  sbtn.onclick = () => { pop.hidden = !pop.hidden; pts.value = window.strokePt || 3; pop.style.top = Math.min(sbtn.getBoundingClientRect().top, innerHeight - pop.offsetHeight - 4) + "px"; };
  pop.onclick = e => { const d = e.target.dataset.d; if (d) { window.dashStyle = d; pop.hidden = true; setStatus(`${d} line for shapes`); } };
  window.addEventListener("pointerdown", e => { if (!pop.contains(e.target) && !sbtn.contains(e.target)) pop.hidden = true; }, true);
  const shape = renderShape;
  renderShape = (points, settings) => {
    const w = (window.strokePt || 3) * 96 / 72;
    ctx.setLineDash(window.dashStyle === "dashed" ? [w * 3, w * 2] : window.dashStyle === "dotted" ? [0.1, w * 2] : []);
    shape(points, settings); ctx.setLineDash([]);
  };

  // ----- A bucket tap on an earlier fill repaints that whole area with the current colour or gradient -----
  const fill = floodFillAt;
  floodFillAt = point => {
    const k = K(), x = Math.round(point.x * k), y = Math.round(point.y * k), l = layers[cur];
    l.fills = l.fills || [];
    const old = l.fills.find(m => m.width === canvas.width && m.getContext("2d").getImageData(x, y, 1, 1).data[3] > 200);
    if (old && ctx.getImageData(x, y, 1, 1).data[3] > 200) {
      const c = clone(old), g = c.getContext("2d"), gr = grad.fill;
      let style = fillColor;
      if (gr) style = window.gradAt(g, 0, 0, c.width, c.height, gr);
      g.globalCompositeOperation = "source-in"; g.fillStyle = style; g.fillRect(0, 0, c.width, c.height);
      return raw(() => ctx.drawImage(c, 0, 0));
    }
    const before = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    fill(point);
    const now = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let any = false;
    for (let i = 0; i < before.length; i += 4) {
      const same = before[i] === now.data[i] && before[i + 1] === now.data[i + 1] && before[i + 2] === now.data[i + 2] && before[i + 3] === now.data[i + 3];
      now.data[i + 3] = same ? 0 : 255; any = any || !same;
    }
    if (any) { const m = make("canvas", { width: canvas.width, height: canvas.height }); m.getContext("2d").putImageData(now, 0, 0); l.fills = [m, ...l.fills].slice(0, 6); }
  };

  // ----- Layer lock and hide -----
  const bar = q("#layerBar");
  const add = (text, run) => { const b = make("button", { textContent: text, type: "button" }); b.onclick = run; bar.append(b); return b; };
  const lock = add("", () => { layers[cur].locked = !layers[cur].locked; sel = null; drawBox(); showLayers(); });
  const eye = add("", () => { layers[cur].hidden = !layers[cur].hidden; sel = null; drawBox(); showLayers(); });
  lock.hidden = eye.hidden = true; lock.dataset.old = eye.dataset.old = 1;
  add("Hide all", () => { layers.forEach(l => l.hidden = true); sel = null; drawBox(); showLayers(); });
  add("Show all", () => { layers.forEach(l => l.hidden = false); showLayers(); });
  const view = showLayers;
  showLayers = () => {
    view();
    const l = layers[cur];
    lock.textContent = l.locked ? "🔓 Unlock" : "🔒 Lock"; eye.textContent = l.hidden ? "👁 Show" : "🚫 Hide";
    [...q("#layerSelect").options].forEach(o => { const x = layers[o.value]; o.text = x.name + (x.locked ? " 🔒" : "") + (x.hidden ? " (hidden)" : ""); });
    canvas.classList.toggle("lhide", !!l.hidden);
    area.style.pointerEvents = l.locked || l.hidden ? "none" : "";
  };
  showLayers();
})();
