// Layers and Move/Resize. The visible drawing canvas always holds the active layer.
const $ = id => document.getElementById(id);
const copyOf = src => { const c = document.createElement("canvas"); c.width = src.width; c.height = src.height; c.getContext("2d").drawImage(src, 0, 0); return c; };
const blank = () => { const c = document.createElement("canvas"); c.width = canvas.width; c.height = canvas.height; return c; };
let layers = [{ name: "Layer 1", px: null, h: [], r: [] }], cur = 0, layerNo = 1;
const under = blank(), over = blank(), box = blank();
area.insertBefore(under, canvas); canvas.after(over, box);
const paint = (c, list) => { c.width = canvas.width; c.height = canvas.height; const g = c.getContext("2d"); list.forEach(l => l.px && !l.hidden && g.drawImage(l.px, 0, 0, c.width, c.height)); };
function syncView() {
  for (const c of [under, over, box]) c.style.cssText = canvas.style.cssText + ";position:absolute;left:0;top:0;pointer-events:none";
}
new MutationObserver(() => { syncView(); }).observe(canvas, { attributes: true });
function showLayers() {
  paint(under, layers.slice(0, cur)); paint(over, layers.slice(cur + 1)); syncView();
  $("layerSelect").innerHTML = layers.map((l, i) => `<option value="${i}">${l.name}</option>`).reverse().join("");
  $("layerSelect").value = cur;
}
function park() { Object.assign(layers[cur], { px: copyOf(canvas), h: history, r: redoHistory }); }
function load(i) {
  cur = i; sel = null; drawBox();
  const l = layers[i];
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (l.px) ctx.drawImage(l.px, 0, 0, canvas.width, canvas.height);
  ctx.restore(); history = l.h; redoHistory = l.r; showLayers();
}
function swapLayer(step) {
  const j = cur + step;
  if (j < 0 || j >= layers.length) return;
  park(); [layers[cur], layers[j]] = [layers[j], layers[cur]]; load(j);
}
$("layerSelect").onchange = e => { park(); load(Number(e.target.value)); };
$("layerUp").onclick = () => swapLayer(1);
$("layerDown").onclick = () => swapLayer(-1);
$("layerAdd").onclick = () => { park(); layers.splice(cur + 1, 0, { name: `Layer ${++layerNo}`, px: null, h: [], r: [] }); load(cur + 1); };
$("layerDel").onclick = () => {
  if (layers.length < 2 || !confirm("Delete this layer?")) return;
  layers.splice(cur, 1);
  // Close the gap: renumber what is left, keeping their original order.
  [...layers].sort((x, y) => x.name.slice(6) - y.name.slice(6)).forEach((l, i) => l.name = `Layer ${i + 1}`);
  layerNo = layers.length; load(Math.max(0, cur - 1));
};
function resetLayers() { layers = [{ name: "Layer 1", px: null, h: [], r: [] }]; layerNo = 1; history = []; redoHistory = []; load(0); }
function flatImage() {
  const c = blank(), g = c.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  layers.forEach((l, i) => { const src = i === cur ? canvas : l.px; if (src) g.drawImage(src, 0, 0, c.width, c.height); });
  return c.toDataURL("image/png");
}

// Move / Resize: tap an object to select it, drag to move, drag the corner dot to resize.
let sel = null, drag = null;
// Corner and rotate-handle positions of the (possibly turned) selection, in canvas pixels.
function handles() {
  const k = canvas.width / Math.max(1, area.clientWidth) / zoom, a = sel.angle || 0, cx = sel.x + sel.w / 2, cy = sel.y + sel.h / 2;
  const at = (x, y) => ({ x: cx + x * Math.cos(a) - y * Math.sin(a), y: cy + x * Math.sin(a) + y * Math.cos(a) });
  let turn = at(0, -sel.h / 2 - 34 * k), stem = at(0, -sel.h / 2);
  // No room on that side of the page: put the handle on the opposite side.
  if (turn.x < 0 || turn.y < 0 || turn.x > canvas.width || turn.y > canvas.height) { turn = at(0, sel.h / 2 + 34 * k); stem = at(0, sel.h / 2); }
  return { k, a, cx, cy, turn, stem, corner: at(sel.w / 2, sel.h / 2) };
}
function drawBox() {
  box.width = canvas.width; box.height = canvas.height;
  if (!sel) return;
  const g = box.getContext("2d"), { k, a, cx, cy, turn, stem, corner } = handles();
  g.strokeStyle = g.fillStyle = "#1677ff"; g.lineWidth = 1.5 * k;
  g.save(); g.translate(cx, cy); g.rotate(a); g.setLineDash([6 * k, 4 * k]); g.strokeRect(-sel.w / 2, -sel.h / 2, sel.w, sel.h); g.restore();
  g.beginPath(); g.moveTo(stem.x, stem.y); g.lineTo(turn.x, turn.y); g.stroke();
  g.beginPath(); g.arc(corner.x, corner.y, 9 * k, 0, 7); g.fill();
  g.beginPath(); g.arc(turn.x, turn.y, 11 * k, 0, 7); g.fill();
  g.fillStyle = "#fff"; g.font = `${16 * k}px sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("↻", turn.x, turn.y);
}
// Picks the connected object near (x, y); small gaps in grainy strokes are bridged.
function pick(x, y) {
  const w = canvas.width, h = canvas.height, img = ctx.getImageData(0, 0, w, h), d = img.data;
  const gap = Math.round(4 * w / Math.max(1, canvas.clientWidth));
  const seen = new Uint8Array(w * h), stack = [];
  const add = p => { if (!seen[p] && d[p * 4 + 3] > 20) { seen[p] = 1; stack.push(p); } };
  const near = (cx, cy, r) => { for (let j = Math.max(0, cy - r); j <= Math.min(h - 1, cy + r); j++) for (let i = Math.max(0, cx - r); i <= Math.min(w - 1, cx + r); i++) add(j * w + i); };
  near(x, y, gap * 2);
  if (!stack.length) return null;
  let x1 = w, y1 = h, x2 = 0, y2 = 0;
  const found = [];
  while (stack.length) {
    const p = stack.pop(), px = p % w, py = (p - px) / w;
    found.push(p);
    x1 = Math.min(x1, px); y1 = Math.min(y1, py); x2 = Math.max(x2, px); y2 = Math.max(y2, py);
    // Edge pixels search a wider ring; inner pixels only their neighbours.
    const inner = px > 0 && px < w - 1 && d[(p - 1) * 4 + 3] > 20 && d[(p + 1) * 4 + 3] > 20;
    near(px, py, inner ? 1 : gap);
  }
  const part = new ImageData(w, h);
  for (const p of found) for (let c = 0; c < 4; c++) { part.data[p * 4 + c] = d[p * 4 + c]; d[p * 4 + c] = 0; }
  const full = blank(); full.getContext("2d").putImageData(part, 0, 0);
  const obj = document.createElement("canvas"); obj.width = x2 - x1 + 1; obj.height = y2 - y1 + 1;
  obj.getContext("2d").drawImage(full, -x1, -y1);
  const rest = blank(); rest.getContext("2d").putImageData(img, 0, 0);
  return { obj, rest, x: x1, y: y1, w: obj.width, h: obj.height };
}
const pointOf = e => { const p = toCanvasPoint(e.clientX, e.clientY), k = canvas.width / Math.max(1, canvas.clientWidth); return { x: Math.round(p.x * k), y: Math.round(p.y * k), k }; };
function onMove(e) {
  if (tool !== "move") return;
  e.stopImmediatePropagation(); e.preventDefault();
  if (e.type === "pointerdown") {
    const p = pointOf(e), h = sel && handles();
    const turning = h && Math.hypot(p.x - h.turn.x, p.y - h.turn.y) < 24 * h.k;
    const corner = h && !turning && Math.hypot(p.x - h.corner.x, p.y - h.corner.y) < 22 * h.k;
    let inside = false;
    if (h) {
      const dx = p.x - h.cx, dy = p.y - h.cy, lx = dx * Math.cos(h.a) + dy * Math.sin(h.a), ly = dy * Math.cos(h.a) - dx * Math.sin(h.a);
      inside = Math.abs(lx) <= sel.w / 2 && Math.abs(ly) <= sel.h / 2;
    }
    if (!turning && !corner && !inside) sel = pick(p.x, p.y);
    if (sel) drag = { p, corner, turning, x: sel.x, y: sel.y, w: sel.w, h: sel.h, angle: sel.angle || 0, cx: sel.x + sel.w / 2, cy: sel.y + sel.h / 2, saved: false };
    drawBox();
  } else if (e.type === "pointermove" && drag && sel) {
    const p = pointOf(e), dx = p.x - drag.p.x, dy = p.y - drag.p.y;
    if (!drag.saved) { if (Math.hypot(dx, dy) < 3) return; snapshot(); drag.saved = true; }
    if (drag.turning) {
      let angle = drag.angle + Math.atan2(p.y - drag.cy, p.x - drag.cx) - Math.atan2(drag.p.y - drag.cy, drag.p.x - drag.cx);
      // Snaps to straight positions when within 4 degrees.
      const quarter = Math.round(angle / (Math.PI / 2)) * Math.PI / 2;
      if (Math.abs(angle - quarter) < 0.07) angle = quarter;
      sel.angle = angle;
      setStatus(`Rotate ${Math.round(angle * 180 / Math.PI)}°`);
    } else if (drag.corner) {
      // Measure along the turned box, and keep its centre-to-corner direction.
      const c = Math.cos(drag.angle), n = Math.sin(drag.angle), lx = dx * c + dy * n, ly = dy * c - dx * n;
      const k = Math.max(0.1, Math.max((drag.w + lx) / drag.w, (drag.h + ly) / drag.h));
      sel.w = drag.w * k; sel.h = drag.h * k;
      const ox = (sel.w - drag.w) / 2, oy = (sel.h - drag.h) / 2;
      sel.x = drag.cx + ox * c - oy * n - sel.w / 2; sel.y = drag.cy + ox * n + oy * c - sel.h / 2;
    } else { sel.x = drag.x + dx; sel.y = drag.y + dy; }
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(sel.rest, 0, 0);
    ctx.translate(sel.x + sel.w / 2, sel.y + sel.h / 2); ctx.rotate(sel.angle || 0); ctx.imageSmoothingQuality = "high";
    ctx.drawImage(sel.obj, -sel.w / 2, -sel.h / 2, sel.w, sel.h); ctx.restore();
    drawBox();
  } else if (e.type === "pointerup" || e.type === "pointercancel") drag = null;
}
for (const t of ["pointerdown", "pointermove", "pointerup", "pointercancel"]) area.addEventListener(t, onMove, true);
$("moveBtn").onclick = () => {
  tool = "move"; updateCanvasCursor(); $("shapeSelect").value = "";
  document.querySelectorAll(".tool,#bucketBtn").forEach(b => b.classList.remove("active"));
  setStatus("Move: tap an object, drag to move, drag blue dot to resize");
};
const refresh = () => { $("moveBtn").classList.toggle("active", tool === "move"); if (tool !== "move") { sel = null; drawBox(); } };
document.addEventListener("click", e => { if (e.target.closest("#undoBtn,#redoBtn,#clearBtn,#newBtn")) { sel = null; drawBox(); } refresh(); });
$("shapeSelect").addEventListener("change", refresh);
showLayers();
