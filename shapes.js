window.angleOf = g => g.angle ?? ({ h: 0, v: 90, d: 45 })[g.dir] ?? 0;
window.gradAt = (c, x, y, w, h, g) => {
  const a = window.angleOf(g) * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a), r = (Math.abs(w * dx) + Math.abs(h * dy)) / 2, cx = x + w / 2, cy = y + h / 2;
  const l = c.createLinearGradient(cx - dx * r, cy - dy * r, cx + dx * r, cy + dy * r);
  l.addColorStop(0, g.a); l.addColorStop(1, g.b); return l;
};
// Drawn shapes remember their geometry, so style can be changed any time.
(() => {
  let target = null, before = null;
  const list = () => layers[cur].shapes || (layers[cur].shapes = []);
  const mk = () => blank();
  const render = (g, r) => {
    const real = ctx, hide = window.strokeHidden, pt = window.strokePt, fill = fillColor, keep = { ...grad };
    try {
      ctx = g; window.strokeHidden = r.hide; window.strokePt = r.pt; fillColor = r.fill; Object.assign(grad, r.grad);
      const d = pxRatio(), w = r.pt * 96 / 72;
      g.save(); g.setTransform(d, 0, 0, d, 0, 0);
      const dash = window.dashStyle; window.dashStyle = r.dash;
      renderShape(r.pts, r.set); window.dashStyle = dash; g.restore();
    } finally { ctx = real; window.strokeHidden = hide; window.strokePt = pt; fillColor = fill; Object.assign(grad, keep); }
  };
  const image = r => { const c = mk(); render(c.getContext("2d"), r); return c; };
  // Canvas without this shape: put back what was underneath, only where it painted.
  const without = r => {
    const thin = image({ ...r, dash: "solid", set: { ...r.set, opacity: 1 } });
    // Grow the mask a little so no faint edge is left behind.
    const cut = mk(), cg = cut.getContext("2d");
    for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) cg.drawImage(thin, dx, dy);
    const old = mk(); old.getContext("2d").drawImage(r.under, 0, 0);
    const o = old.getContext("2d"); o.globalCompositeOperation = "destination-in"; o.drawImage(cut, 0, 0);
    const c = copyOf(canvas), g = c.getContext("2d");
    g.globalCompositeOperation = "destination-out"; g.drawImage(cut, 0, 0); g.drawImage(cut, 0, 0);
    g.globalCompositeOperation = "source-over"; g.drawImage(old, 0, 0);
    return c;
  };
  const put = src => { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.drawImage(src, 0, 0); ctx.restore(); };
  const edit = fn => {
    const r = target;
    if (!r || !list().includes(r) || layers[cur].locked || layers[cur].hidden) return;
    snapshot(); const base = without(r); fn(r);
    r.under = base; put(base);
    const top = image(r); ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(top, 0, 0); ctx.restore();
    sel = null; drawBox();
  };

  const finish = finishAutoShapeStroke;
  finishAutoShapeStroke = () => {
    const set = strokeSettings, ok = strokeBaseImage && activeStrokePoints.length > 1 && set.tool.startsWith("shape-");
    let rec = null;
    if (ok) {
      const under = mk(); under.getContext("2d").putImageData(strokeBaseImage, 0, 0);
      rec = { under, set: { ...set }, pts: smoothStrokePoints(activeStrokePoints).map(p => ({ ...p })), pt: window.strokePt || 3,
        dash: window.dashStyle || "solid", hide: !!window.strokeHidden, fill: fillColor, grad: { ...grad } };
    }
    finish();
    if (rec) { list().push(rec); target = rec; }
  };

  const found = pick;
  pick = (x, y) => {
    const hit = [...list()].reverse().find(r => {
      const c = image({ ...r, dash: "solid", pt: Math.max(r.pt, 14) });
      return c.getContext("2d").getImageData(x, y, 1, 1).data[3] > 0;
    });
    target = hit || null;
    if (!hit) return found(x, y);
    const full = image(hit), d = full.getContext("2d").getImageData(0, 0, full.width, full.height).data;
    let x1 = full.width, y1 = full.height, x2 = 0, y2 = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i]) { const p = i >> 2, a = p % full.width, b = (p / full.width) | 0; x1 = Math.min(x1, a); x2 = Math.max(x2, a); y1 = Math.min(y1, b); y2 = Math.max(y2, b); }
    const obj = document.createElement("canvas"); obj.width = x2 - x1 + 1; obj.height = y2 - y1 + 1; obj.getContext("2d").drawImage(full, -x1, -y1);
    return { obj, rest: without(hit), x: x1, y: y1, w: obj.width, h: obj.height, rec: hit };
  };
  // After a move or resize, the remembered points follow. A rotated shape becomes a plain drawing.
  window.addEventListener("pointerdown", () => { before = null; setTimeout(() => { if (sel && sel.rec) before = { x: sel.x, y: sel.y, w: sel.w, h: sel.h }; }); }, true);
  window.addEventListener("pointerup", () => {
    if (!before || !sel || !sel.rec) return;
    const r = sel.rec, b = before, d = pxRatio(); before = null;
    if (Math.abs(b.x - sel.x) + Math.abs(b.y - sel.y) + Math.abs(b.w - sel.w) < 2 && !sel.rot) return;
    if (sel.rot) { layers[cur].shapes = list().filter(s => s !== r); target = null; return; }
    r.pts = r.pts.map(p => ({ ...p, x: (sel.x + (p.x * d - b.x) * sel.w / b.w) / d, y: (sel.y + (p.y * d - b.y) * sel.h / b.h) / d }));
    r.under = copyOf(sel.rest); sel = null; drawBox();
  }, true);

  const $id = id => document.getElementById(id);
  document.addEventListener("input", e => {
    const t = e.target;
    if (t.id === "size") {
      const pt = Math.round((0.25 + (t.value - 1) / 59 * 9.75) * 4) / 4;
      window.strokePt = pt; setTimeout(() => $id("sizeValue").textContent = pt + " pt");
      edit(r => r.pt = pt);
    } else if (t.id === "color") edit(r => { r.set.strokeColor = t.value; r.grad.stroke = null; r.hide = false; });
    else if (t.id === "fillColor" && target && target.hide) edit(r => { r.fill = t.value; r.grad.fill = null; });
    else if (t.closest(".slim")) edit(r => r.pt = Number(t.value));
  }, true);
  document.addEventListener("change", e => { if (e.target.id === "hideStroke") edit(r => r.hide = e.target.checked); }, true);
  document.addEventListener("click", e => {
    const dash = e.target.dataset && e.target.dataset.d;
    if (dash) edit(r => r.dash = dash);
    else if (e.target.textContent === "Apply gradient") setTimeout(() => edit(r => r.grad = { ...grad }));
    else if (e.target.closest("#undoBtn,#redoBtn,#clearBtn,#newBtn")) { layers[cur].shapes = []; target = null; }
  }, true);
})();
