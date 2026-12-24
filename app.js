const canvas = document.getElementById("drawingCanvas");
let ctx = canvas.getContext("2d");
const area = document.getElementById("canvasArea");

let tool = "pencil";
let drawing = false;
let lastDrawPoint = null;
let activeStrokePoints = [];
let strokeBaseImage = null;
let strokeTool = null;
let strokeSettings = null;
let gestureMode = false;
let strokeColor = "#202020"; // Stroke colour for brushes, text and shape outlines
let fillColor = "#f4ad19"; // Fill colour used by Bucket when Fill palette was selected
let bucketColourMode = "fill"; // The last selected palette decides what Bucket changes
let brushSize = 4;
let opacity = 1;
let brushAngle = 45;
let history = [];
let redoHistory = [];
let currentSketchId = null;

let zoom = 1, rotation = 0, panX = 0, panY = 0;
const MIN_ZOOM = 0.5, MAX_ZOOM = 5;
const pointers = new Map();
let gestureBase = null;
let bucketPending = null; // Fill is committed only on a single-finger pointer-up.
let recolourPending = false; // Stroke picker applies to new drawing; a tap can recolour an existing stroke.
let recolourCandidate = null; // Pending tap; becomes a normal stroke if the finger moves.
const STORAGE_KEY = "rrSketches";

function setStatus(message) {
  document.getElementById("status").textContent = message;
}
function updateCanvasAngleButton() {
  // Floating canvas rotation controls were removed; the Brush Angle slider remains.
}
const bucketTouchPointer = document.getElementById("bucketTouchPointer");
const BUCKET_TOUCH_OFFSET = 0; // screen pixels above the finger; arrow tip is the action point.
function updateCanvasCursor() {
  // Desktop uses a native cursor. On touch devices, show a precision arrow
  // immediately when Bucket is selected, then move it above the finger.
  canvas.classList.toggle("bucket-cursor", tool === "bucket");
  if (tool === "bucket") {
    const rect = area.getBoundingClientRect();
    showBucketTouchPointer(rect.left + rect.width / 2, rect.top + rect.height / 2);
  } else {
    hideBucketTouchPointer();
  }
}
function showBucketTouchPointer(clientX, clientY) {
  if (!bucketTouchPointer || tool !== "bucket") return;
  const rect = area.getBoundingClientRect();
  // The SVG arrow's visible tip is at its top-left (2,2) point.
  bucketTouchPointer.style.left = `${clientX - rect.left - 2}px`;
  bucketTouchPointer.style.top = `${clientY - rect.top - BUCKET_TOUCH_OFFSET - 2}px`;
  bucketTouchPointer.classList.add("visible");
}
function hideBucketTouchPointer() {
  if (bucketTouchPointer) bucketTouchPointer.classList.remove("visible");
}
function bucketTargetFromEvent(e) {
  // The visible arrow tip, not the finger contact point, determines the bucket target.
  const offsetY = (e.pointerType === "touch" || e.pointerType === "pen") ? BUCKET_TOUCH_OFFSET : 0;
  return toCanvasPoint(e.clientX, e.clientY - offsetY);
}

function canvasSize() {
  const r = area.getBoundingClientRect();
  return { width: r.width, height: r.height };
}
function pxRatio() {
  const { width, height } = canvasSize();
  return Math.max(1, Math.min(4, Math.sqrt(6e6 / Math.max(1, width * height))));
}
function resizeCanvas() {
  const old = document.createElement("canvas");
  old.width = canvas.width || 1;
  old.height = canvas.height || 1;
  if (canvas.width && canvas.height) old.getContext("2d").drawImage(canvas, 0, 0);
  const { width, height } = canvasSize();
  const dpr = pxRatio();
  canvas.width = Math.max(1, Math.round(width * dpr));
  canvas.height = Math.max(1, Math.round(height * dpr));
  canvas.style.width = width + "px";
  canvas.style.height = height + "px";
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  ctx.clearRect(0, 0, width, height);
  if (old.width > 1 && old.height > 1) ctx.drawImage(old, 0, 0, old.width, old.height, 0, 0, width, height);
}
function snapshot() {
  try {
    history.push(canvas.toDataURL("image/png"));
    if (history.length > 40) history.shift();
    redoHistory = [];
  } catch (_) { setStatus("Could not create undo snapshot"); }
}
function restore(data) {
  const img = new Image();
  img.onload = () => {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    ctx.restore();
  };
  img.src = data;
}
function toCanvasPoint(clientX, clientY) {
  const r = area.getBoundingClientRect();
  const cx = r.width / 2, cy = r.height / 2;
  const sx = clientX - r.left - cx - panX;
  const sy = clientY - r.top - cy - panY;
  const rad = -rotation * Math.PI / 180;
  return {
    x: (sx * Math.cos(rad) - sy * Math.sin(rad)) / zoom + cx,
    y: (sx * Math.sin(rad) + sy * Math.cos(rad)) / zoom + cy
  };
}
function updateView() {
  canvas.style.transform = `translate(${panX}px, ${panY}px) rotate(${rotation}deg) scale(${zoom})`;
  document.getElementById("zoomLevel").textContent = Math.round(zoom * 100) + "%";
}
function clampPan() {
  const { width, height } = canvasSize();
  const rad = rotation * Math.PI / 180;
  const bw = Math.abs(width * zoom * Math.cos(rad)) + Math.abs(height * zoom * Math.sin(rad));
  const bh = Math.abs(height * zoom * Math.cos(rad)) + Math.abs(width * zoom * Math.sin(rad));
  panX = Math.max(-Math.max(0, (bw-width)/2), Math.min(Math.max(0, (bw-width)/2), panX));
  panY = Math.max(-Math.max(0, (bh-height)/2), Math.min(Math.max(0, (bh-height)/2), panY));
}
function setZoom(next) {
  zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, next));
  clampPan(); updateView();
}
function rotateBy(deg) {
  rotation = (rotation + deg + 360) % 360;
  clampPan(); updateView();
}
function resetView() {
  zoom = 1; rotation = 0; panX = 0; panY = 0;
  updateView(); setStatus("Canvas fit to normal");
}
function distance(a,b) { return Math.hypot(a.x-b.x, a.y-b.y); }
function midpoint(a,b) { return {x:(a.x+b.x)/2,y:(a.y+b.y)/2}; }
function angle(a,b) { return Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI; }

function pressureOf(e) {
  const raw = Number(e.pressure);
  return raw > 0 ? Math.max(0.38, Math.min(1, raw)) : 0.72;
}

// Clean preview stroke: no grain, stamps, dots, bristle overlays or repeated texture.
function drawBrushSegment(from, to) {
  const dx = to.x - from.x, dy = to.y - from.y;
  const len = Math.hypot(dx, dy);
  const pressure = Math.max(0.25, Math.min(1, ((from.pressure || 0.72) + (to.pressure || 0.72)) / 2));
  const base = Math.max(0.8, brushSize * pressure);

  if (tool === "eraserSharp" || tool === "eraserFeather") {
    ctx.save(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "destination-out";
    const width = Math.max(4, brushSize * 3);
    if (tool === "eraserSharp") {
      ctx.lineCap = "butt"; ctx.lineJoin = "round"; ctx.lineWidth = width;
      ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.lineTo(to.x, to.y); ctx.stroke();
    } else {
      const radius = width * 0.72;
      const count = Math.max(1, Math.ceil(len / Math.max(1, radius * 0.18)));
      for (let i = 0; i <= count; i++) {
        const t = i / count, x = from.x + dx * t, y = from.y + dy * t;
        const g = ctx.createRadialGradient(x, y, radius * 0.12, x, y, radius);
        g.addColorStop(0, "rgba(0,0,0,0.95)"); g.addColorStop(0.58, "rgba(0,0,0,0.48)"); g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore(); return;
  }

  const widthFactor = { pencil: 0.24, brush: 1.00, flat: 2.15, wax: 0.82, charcoal: 1.12, oval: 1.65 }[tool] || 1;
  ctx.save();
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1; // preview remains solid; final stroke applies opacity once
  ctx.strokeStyle = strokeColor; ctx.fillStyle = strokeColor;
  ctx.lineWidth = Math.max(0.7, base * widthFactor);
  ctx.lineCap = tool === "flat" ? "butt" : "round";
  ctx.lineJoin = tool === "flat" ? "bevel" : "round";
  ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.lineTo(to.x, to.y); ctx.stroke();
  if (len < 0.01) {
    if (tool !== "flat") { ctx.beginPath(); ctx.arc(from.x, from.y, ctx.lineWidth / 2, 0, Math.PI * 2); ctx.fill(); }
  }
  ctx.restore();
}

function resetBrushState() {
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  ctx.shadowBlur = 0;
  ctx.beginPath();
}
function addText(point) {
  const value = prompt("Enter your text:");
  if (!value) return;
  snapshot();
  const size = Math.max(12, brushSize * 5);
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = strokeColor;
  ctx.font = `${size}px Arial`;
  value.split("\n").forEach((line,i) => ctx.fillText(line, point.x, point.y + i * size * 1.25));
  ctx.restore();
}

function renderShape(points, settings) {
  const start = points[0], end = points[points.length - 1];
  // Use the complete finger gesture bounds, not just its first and last
  // samples. This closes a hand-traced circle instead of rendering an arc.
  const xs = points.map(p => p.x);
  const ys = points.map(p => p.y);
  const left = Math.min(...xs), top = Math.min(...ys);
  const width = Math.max(1, Math.max(...xs) - left);
  const height = Math.max(1, Math.max(...ys) - top);
  ctx.save();
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = settings.opacity;
  // Shape outlines always use Stroke colour; Fill colour is reserved for bucket.
  ctx.strokeStyle = settings.strokeColor;
  ctx.lineWidth = (window.strokePt || 3) * 96 / 72;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  if (settings.tool === "shape-line") {
    ctx.moveTo(start.x, start.y); ctx.lineTo(end.x, end.y);
  } else if (settings.tool === "shape-circle") {
    ctx.ellipse(left + width / 2, top + height / 2, Math.max(0.5, width / 2), Math.max(0.5, height / 2), 0, 0, Math.PI * 2);
  } else if (settings.tool === "shape-box") {
    ctx.rect(left, top, width, height);
  }
  else if (settings.tool === "shape-triangle") {
    ctx.moveTo(left + width / 2, top); ctx.lineTo(left + width, top + height); ctx.lineTo(left, top + height); ctx.closePath();
  }
  // Shapes must form a closed, continuous boundary for bucket-fill detection.
  if (settings.tool === "shape-circle" || settings.tool === "shape-box") ctx.closePath();
  // Stroke hidden: draw a solid shape in Fill colour instead.
  if (window.strokeHidden && settings.tool !== "shape-line") { ctx.fillStyle = fillColor; ctx.fill(); }
  else ctx.stroke();
  ctx.restore();
}

function hexToRgba(hex) {
  const value = /^#([0-9a-f]{6})$/i.exec(hex);
  return value ? [parseInt(value[1].slice(0,2),16), parseInt(value[1].slice(2,4),16), parseInt(value[1].slice(4,6),16), 255] : [32,32,32,255];
}
function floodFillAt(point) {
  const x0 = Math.floor(point.x * canvas.width / Math.max(1, canvas.clientWidth));
  const y0 = Math.floor(point.y * canvas.height / Math.max(1, canvas.clientHeight));
  const w = canvas.width, h = canvas.height;
  if (x0 < 0 || y0 < 0 || x0 >= w || y0 >= h) return;
  const image = ctx.getImageData(0, 0, w, h);
  const data = image.data;
  const start = (y0 * w + x0) * 4;
  const target = [data[start], data[start+1], data[start+2], data[start+3]];
  const fill = hexToRgba(fillColor);
  if (target.every((v,i) => Math.abs(v-fill[i]) < 3)) return;
  // Keep anti-aliased outline pixels protected. A broad tolerance can recolour
  // the edge itself or leak through a thin outline; use a tight region match.
  const tolerance = 10;
  const matches = (idx) =>
    Math.abs(data[idx]-target[0]) <= tolerance &&
    Math.abs(data[idx+1]-target[1]) <= tolerance &&
    Math.abs(data[idx+2]-target[2]) <= tolerance &&
    Math.abs(data[idx+3]-target[3]) <= tolerance;
  const stack = [[x0,y0]];
  let touchesCanvasEdge = false;
  while (stack.length) {
    const [sx, sy] = stack.pop();
    let x = sx;
    let idx = (sy*w+x)*4;
    while (x >= 0 && matches(idx)) { x--; idx -= 4; }
    x++;
    let spanUp = false, spanDown = false;
    for (; x < w; x++) {
      idx = (sy*w+x)*4;
      if (!matches(idx)) break;
      data[idx]=fill[0]; data[idx+1]=fill[1]; data[idx+2]=fill[2]; data[idx+3]=255;
      if (x === 0 || x === w - 1 || sy === 0 || sy === h - 1) touchesCanvasEdge = true;
      if (sy > 0) {
        const up=(sy-1)*w*4+x*4;
        if (matches(up)) { if (!spanUp) stack.push([x,sy-1]); spanUp=true; } else spanUp=false;
      }
      if (sy < h-1) {
        const down=(sy+1)*w*4+x*4;
        if (matches(down)) { if (!spanDown) stack.push([x,sy+1]); spanDown=true; } else spanDown=false;
      }
    }
  }
  if (touchesCanvasEdge) {
    // The region escaped to the canvas edge: likely an open outline.
    // Discard the tentative fill instead of flooding the drawing.
    setStatus("Fill cancelled — close the shape boundary first");
    return;
  }
  ctx.putImageData(image,0,0);
  setStatus(`Fill colour ${fillColor} applied`);
}


// Decides what the Bucket tapped: returns a point on a thin outline, or null for inside/fill.
function findStrokeAt(point) {
  const scale = canvas.width / Math.max(1, canvas.clientWidth);
  const x0 = Math.floor(point.x * scale);
  const y0 = Math.floor(point.y * canvas.height / Math.max(1, canvas.clientHeight));
  const w = canvas.width, h = canvas.height;
  if (x0 < 0 || y0 < 0 || x0 >= w || y0 >= h) return null;
  const d = ctx.getImageData(0, 0, w, h).data;
  const ink = (x, y) => { const i = (y*w+x)*4; return d[i+3] > 20 && Math.min(d[i], d[i+1], d[i+2]) < 238; };
  const maxThick = Math.max(brushSize * 2.5, 30) * scale;
  const isThin = (x, y) => {
    const s = (y*w+x)*4;
    const same = (px, py) => {
      if (px < 0 || py < 0 || px >= w || py >= h) return false;
      const i = (py*w+px)*4;
      return Math.abs(d[i+3]-d[s+3]) <= 120 && Math.abs(d[i]-d[s]) <= 60 && Math.abs(d[i+1]-d[s+1]) <= 60 && Math.abs(d[i+2]-d[s+2]) <= 60;
    };
    return [[1,0],[0,1],[1,1],[1,-1]].some(([dx,dy]) => {
      let n = 1;
      for (const k of [1,-1]) for (let t = 1; n <= maxThick && same(x+dx*t*k, y+dy*t*k); t++) n++;
      return n <= maxThick;
    });
  };
  // Nearest thick-enough-to-see outline pixel within a finger-friendly radius.
  const radius = Math.round(7 * scale), near = [];
  for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) {
    const x = x0+dx, y = y0+dy, dist = dx*dx+dy*dy;
    if (x >= 0 && y >= 0 && x < w && y < h && dist <= radius*radius && ink(x, y)) near.push([dist, x, y]);
  }
  near.sort((a, b) => a[0]-b[0]);
  for (const [, x, y] of near) {
    // Skip 1px anti-alias fringes: a real line has same-colour neighbours.
    const i = (y*w+x)*4;
    const solid = [[1,0],[-1,0],[0,1],[0,-1]].filter(([a,b]) => {
      const px = x+a, py = y+b, j = (py*w+px)*4;
      return px >= 0 && py >= 0 && px < w && py < h && Math.abs(d[i]-d[j]) + Math.abs(d[i+1]-d[j+1]) + Math.abs(d[i+2]-d[j+2]) < 30;
    }).length >= 3;
    if (solid && isThin(x, y)) return { x: x / scale, y: y * canvas.clientHeight / h };
  }
  return null;
}

// Recolour an already-drawn connected stroke by tapping directly on it.
// The flood is limited to pixels close to the tapped pixel's colour, so a
// differently-coloured shape fill/background is not recoloured with the edge.
function recolourExistingStrokeAt(point) {
  const x0 = Math.floor(point.x * canvas.width / Math.max(1, canvas.clientWidth));
  const y0 = Math.floor(point.y * canvas.height / Math.max(1, canvas.clientHeight));
  const w = canvas.width, h = canvas.height;
  if (x0 < 0 || y0 < 0 || x0 >= w || y0 >= h) return false;
  const image = ctx.getImageData(0, 0, w, h);
  const data = image.data;
  // The arrow tip is the logical target, but anti-aliased strokes may leave
  // that exact pixel nearly white. Find the nearest actual ink pixel in a
  // small radius around the tip (scaled for high-density phone screens).
  const radius = Math.max(4, Math.round(8 * canvas.width / Math.max(1, canvas.clientWidth)));
  let seedPos = -1, bestDistance = Infinity;
  for (let dy = -radius; dy <= radius; dy++) {
    const py = y0 + dy;
    if (py < 0 || py >= h) continue;
    for (let dx = -radius; dx <= radius; dx++) {
      const px = x0 + dx;
      if (px < 0 || px >= w) continue;
      const distance = dx * dx + dy * dy;
      if (distance > radius * radius || distance >= bestDistance) continue;
      const idx = (py * w + px) * 4;
      const r = data[idx], g = data[idx + 1], b = data[idx + 2];
      // Exclude white canvas and very faint antialias noise.
      if (data[idx + 3] < 20 || Math.min(r, g, b) >= 238) continue;
      bestDistance = distance;
      seedPos = py * w + px;
    }
  }
  if (seedPos < 0) return false;
  const seed = seedPos * 4;
  const sr = data[seed], sg = data[seed + 1], sb = data[seed + 2];
  const target = hexToRgba(strokeColor);
  const threshold = 78;
  const similar = idx => data[idx + 3] > 20 &&
    Math.abs(data[idx] - sr) <= threshold &&
    Math.abs(data[idx + 1] - sg) <= threshold &&
    Math.abs(data[idx + 2] - sb) <= threshold &&
    data[idx + 3] > 8 && Math.min(data[idx], data[idx + 1], data[idx + 2]) < 242;
  const seen = new Uint8Array(w * h);
  const stack = [seedPos];
  let changed = 0;
  while (stack.length) {
    const pos = stack.pop();
    if (pos < 0 || pos >= w * h || seen[pos]) continue;
    seen[pos] = 1;
    const idx = pos * 4;
    if (!similar(idx)) continue;
    data[idx] = target[0]; data[idx + 1] = target[1]; data[idx + 2] = target[2];
    changed++;
    const px = pos % w, py = Math.floor(pos / w);
    if (px > 0) stack.push(pos - 1);
    if (px < w - 1) stack.push(pos + 1);
    if (py > 0) stack.push(pos - w);
    if (py < h - 1) stack.push(pos + w);
  }
  if (changed) {
    ctx.putImageData(image, 0, 0);
    setStatus(`Existing stroke recoloured (${strokeColor})`);
    return true;
  }
  return false;
}

function onPointerDown(e) {
  if (e.pointerType === "mouse" && e.button !== 0) return;
  e.preventDefault();
  pointers.set(e.pointerId, {x:e.clientX,y:e.clientY});
  try { area.setPointerCapture(e.pointerId); } catch (_) {}

  if (pointers.size >= 2) {
    // A second finger means pinch/rotate: cancel any pending bucket tap.
    bucketPending = null;
    recolourCandidate = null;
    hideBucketTouchPointer();
    drawing = false;
    gestureMode = true;
    resetBrushState();
    const pts = [...pointers.values()].slice(0,2);
    gestureBase = {
      distance: distance(pts[0],pts[1]),
      center: midpoint(pts[0],pts[1]),
      angle: angle(pts[0],pts[1]),
      zoom, rotation, panX, panY
    };
    return;
  }
  if (gestureMode) return;

  if (tool === "bucket" && (e.pointerType === "touch" || e.pointerType === "pen")) showBucketTouchPointer(e.clientX, e.clientY);
  const p = (tool === "bucket" ? bucketTargetFromEvent(e) : toCanvasPoint(e.clientX,e.clientY)); p.pressure = pressureOf(e);
  // Read the committed picker values at action time as well as listening to picker events.
  const pickedStroke = document.getElementById("color").value;
  const pickedFill = document.getElementById("fillColor").value;
  if (pickedStroke) strokeColor = pickedStroke;
  if (pickedFill) fillColor = pickedFill;
  if (recolourPending && tool !== "bucket" && tool !== "text") {
    recolourCandidate = { pointerId: e.pointerId, point: p, clientX: e.clientX, clientY: e.clientY };
    return;
  }
  if (tool === "text") { addText(p); return; }
  if (tool === "bucket") { bucketPending = { pointerId: e.pointerId, point: p }; return; }
  const selectedShape = document.getElementById("shapeSelect").value;
  if (selectedShape) tool = `shape-${selectedShape}`;
  beginDrawingAt(p);
}
function beginDrawingAt(p) {
  snapshot();
  drawing = true;
  lastDrawPoint = p;
  activeStrokePoints = [p];
  strokeTool = tool;
  strokeSettings = {
    tool,
    brushSize,
    opacity,
    strokeColor: String(strokeColor || "#202020"),
    brushAngle
  };
  strokeBaseImage = (tool === "eraserSharp" || tool === "eraserFeather") ? null : ctx.getImageData(0, 0, canvas.width, canvas.height);
  // Do not inject a fake diagonal first segment: it caused the flat brush tip
  // to begin with an unwanted straight mark before following the real angle.
  if (tool === "eraserSharp" || tool === "eraserFeather") drawBrushSegment(p, p);
}
function onPointerMove(e) {
  if (!pointers.has(e.pointerId)) return;
  e.preventDefault();
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if (tool === "bucket" && (e.pointerType === "touch" || e.pointerType === "pen")) showBucketTouchPointer(e.clientX, e.clientY);
  // Keep the pending Bucket hit point synchronized with the arrow tip, not
  // the original finger-down location.
  if (tool === "bucket" && bucketPending && bucketPending.pointerId === e.pointerId) {
    bucketPending.point = bucketTargetFromEvent(e);
  }

  if (recolourCandidate && recolourCandidate.pointerId === e.pointerId) {
    const moved = Math.hypot(e.clientX - recolourCandidate.clientX, e.clientY - recolourCandidate.clientY);
    if (moved >= 5) {
      const startPoint = recolourCandidate.point;
      recolourCandidate = null;
      recolourPending = false;
      beginDrawingAt(startPoint);
    } else {
      return;
    }
  }

  if (gestureMode && pointers.size >= 2 && gestureBase) {
    const pts=[...pointers.values()].slice(0,2);
    const mid=midpoint(pts[0],pts[1]);
    const rect=area.getBoundingClientRect();
    const baseX=gestureBase.center.x-rect.left;
    const baseY=gestureBase.center.y-rect.top;
    const movedX=mid.x-gestureBase.center.x;
    const movedY=mid.y-gestureBase.center.y;
    const nextZoom=Math.max(MIN_ZOOM,Math.min(MAX_ZOOM,gestureBase.zoom*(distance(pts[0],pts[1])/Math.max(1,gestureBase.distance))));
    const nextRotation=gestureBase.rotation+(angle(pts[0],pts[1])-gestureBase.angle);
    const cx=rect.width/2, cy=rect.height/2;
    const lx=baseX-cx-gestureBase.panX, ly=baseY-cy-gestureBase.panY;
    const oldRad=-gestureBase.rotation*Math.PI/180;
    const ux=(lx*Math.cos(oldRad)-ly*Math.sin(oldRad))/gestureBase.zoom;
    const uy=(lx*Math.sin(oldRad)+ly*Math.cos(oldRad))/gestureBase.zoom;
    const newRad=nextRotation*Math.PI/180;
    const sx=ux*nextZoom*Math.cos(newRad)-uy*nextZoom*Math.sin(newRad);
    const sy=ux*nextZoom*Math.sin(newRad)+uy*nextZoom*Math.cos(newRad);
    zoom=nextZoom; rotation=nextRotation;
    panX=baseX-cx-sx+movedX; panY=baseY-cy-sy+movedY;
    clampPan(); updateView();
    return;
  }
  if (!drawing || gestureMode) return;
  const samples = typeof e.getCoalescedEvents === "function" ? e.getCoalescedEvents() : [e];
  for (const sample of samples) {
    const p=toCanvasPoint(sample.clientX,sample.clientY); p.pressure = pressureOf(sample);
    if (strokeBaseImage) {
      activeStrokePoints.push(p);
      redrawStrokePreview();
    } else if (lastDrawPoint) {
      drawBrushSegment(lastDrawPoint, p);
    }
    lastDrawPoint = p;
  }
}
function smoothStrokePoints(points) {
  if (points.length < 3) return points;
  // Freehand tools follow the finger exactly (no straight-line snapping).
  if (strokeSettings && !strokeSettings.tool.startsWith("shape-")) return points;
  const first = points[0], last = points[points.length - 1];
  const dx = last.x - first.x, dy = last.y - first.y;
  const length = Math.max(1, Math.hypot(dx, dy));
  let maxDeviation = 0;
  for (const p of points) {
    const deviation = Math.abs(dy * p.x - dx * p.y + last.x * first.y - last.y * first.x) / length;
    maxDeviation = Math.max(maxDeviation, deviation);
  }
  // If the gesture is almost linear, snap the stroke to one clean straight path.
  if (maxDeviation < Math.max(3, length * 0.035)) {
    const count = Math.max(2, Math.ceil(length / 4));
    return Array.from({length: count + 1}, (_, i) => ({
      x: first.x + dx * i / count, y: first.y + dy * i / count,
      pressure: first.pressure + ((last.pressure || first.pressure) - first.pressure) * i / count
    }));
  }
  // Catmull-Rom interpolation smooths a hand-drawn curve without forcing it into a circle.
  const out = [points[0]];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)], p1 = points[i];
    const p2 = points[i + 1], p3 = points[Math.min(points.length - 1, i + 2)];
    const steps = Math.max(3, Math.ceil(Math.hypot(p2.x-p1.x, p2.y-p1.y) / 5));
    for (let j = 1; j <= steps; j++) {
      const t = j / steps, t2 = t*t, t3 = t2*t;
      const calc = key => 0.5 * ((2*p1[key]) + (-p0[key]+p2[key])*t + (2*p0[key]-5*p1[key]+4*p2[key]-p3[key])*t2 + (-p0[key]+3*p1[key]-3*p2[key]+p3[key])*t3);
      out.push({x:calc('x'), y:calc('y'), pressure:calc('pressure')});
    }
  }
  return out;
}
function traceSmoothPath(points) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  if (points.length === 2) {
    ctx.lineTo(points[1].x, points[1].y);
    return;
  }
  for (let i = 1; i < points.length - 1; i++) {
    const mid = midpoint(points[i], points[i + 1]);
    ctx.quadraticCurveTo(points[i].x, points[i].y, mid.x, mid.y);
  }
  const last = points[points.length - 1];
  ctx.lineTo(last.x, last.y);
}

function renderArtistStroke(points, settings) {
  if (settings.tool.startsWith("shape-")) { renderShape(points, settings); return; }
  renderNaturalStroke(points, settings); return;
}

// Natural brushes: only new segments are painted onto a per-stroke layer,
// so texture stays stable while drawing and long strokes stay fast.
let nat = null;
function renderNaturalStroke(points, st) {
  if (!nat || nat.st !== st) {
    const layer = document.createElement("canvas");
    layer.width = canvas.width; layer.height = canvas.height;
    const g = layer.getContext("2d");
    const dpr = pxRatio();
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = g.strokeStyle = st.strokeColor;
    g.lineCap = "round";
    // Fixed bristle positions make real streaks along the stroke.
    const hairs = Array.from({ length: 28 }, () => ({ o: Math.random() - 0.5, a: 0.25 + Math.random() * 0.75, w: 0.6 + Math.random() }));
    nat = { st, layer, g, hairs, i: 1, w: null };
  }
  const g = nat.g, size = st.brushSize, rnd = () => Math.random() - 0.5;
  // Scattered grain specks inside a round tip (pencil, crayon, charcoal).
  const grain = (x, y, r, count, dot, alpha) => {
    for (let k = 0; k < count; k++) {
      const t = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * r;
      g.globalAlpha = alpha * (0.4 + Math.random() * 0.6);
      g.fillRect(x + Math.cos(t) * d, y + Math.sin(t) * d, dot, dot);
    }
  };
  for (; nat.i < points.length; nat.i++) {
    const a = points[nat.i - 1], b = points[nat.i];
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
    if (!len) continue;
    const press = b.pressure || 0.72;
    const steps = Math.ceil(len);
    if (st.tool === "flat") {
      const t = (st.brushAngle || 0) * Math.PI / 180, h = size * 1.1;
      const nx = Math.cos(t) * h, ny = Math.sin(t) * h;
      g.globalAlpha = 1; g.lineJoin = "round"; g.lineWidth = Math.max(1, size * 0.12);
      g.beginPath(); g.moveTo(a.x + nx, a.y + ny); g.lineTo(b.x + nx, b.y + ny);
      g.lineTo(b.x - nx, b.y - ny); g.lineTo(a.x - nx, a.y - ny); g.closePath();
      g.fill(); g.stroke();
      continue;
    }
    if (st.tool === "brush") {
      const flat = st.tool === "flat";
      const rad = (st.brushAngle || 0) * Math.PI / 180;
      const ax = flat ? Math.cos(rad) : -dy / len, ay = flat ? Math.sin(rad) : dx / len;
      // Round brush thins when moved fast, like a real soft brush.
      const target = Math.max(1, size * (flat ? 2.15 : 1.35 * Math.max(0.45, 1 - len / 70)) * (0.6 + press * 0.55));
      const from = nat.w === null ? target * 0.5 : nat.w;
      const to = from + (target - from) * 0.3;
      nat.w = to;
      for (const h of nat.hairs) {
        g.globalAlpha = h.a * (flat ? 0.85 : 0.7);
        g.lineWidth = Math.max(0.6, h.w * to / (flat ? 22 : 12));
        g.beginPath();
        g.moveTo(a.x + ax * h.o * from, a.y + ay * h.o * from);
        g.lineTo(b.x + ax * h.o * to, b.y + ay * h.o * to);
        g.stroke();
      }
      continue;
    }
    for (let j = 1; j <= steps; j++) {
      const x = a.x + dx * j / steps, y = a.y + dy * j / steps;
      if (st.tool === "pencil") {
        const r = Math.max(0.7, size * 0.2 * (0.7 + press * 0.4));
        grain(x, y, r, Math.ceil(r * 4), 0.7, 0.55);
      } else if (st.tool === "wax") {
        const r = Math.max(2, size * 0.8);
        grain(x, y, r, Math.ceil(r * 2.5), 1.3, 0.75);
      } else if (st.tool === "charcoal") {
        const r = Math.max(2, size * 0.9);
        grain(x, y, r, Math.ceil(r * 1.4), 1.6, 0.4);
        grain(x + rnd() * r, y + rnd() * r, r * 0.5, 3, 0.8, 0.7);
      } else { // oval nib: thick and thin like calligraphy, follows Brush Angle
        const r = Math.max(1.5, size * 0.9);
        g.globalAlpha = 1;
        g.beginPath();
        g.ellipse(x, y, r, r * 0.35, (st.brushAngle || 0) * Math.PI / 180, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = st.opacity;
  ctx.drawImage(nat.layer, 0, 0);
  ctx.restore();
}

function redrawStrokePreview() {
  if (!strokeBaseImage || activeStrokePoints.length < 2) return;
  // Restore the untouched canvas, then render the complete in-progress path once.
  // This applies opacity uniformly from the first visible frame and prevents
  // overlapping segment stamps from becoming darker at joins.
  ctx.putImageData(strokeBaseImage, 0, 0);
  const dpr = pxRatio();
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  renderArtistStroke(smoothStrokePoints(activeStrokePoints), strokeSettings);
  ctx.restore();
  resetBrushState();
}

function finishAutoShapeStroke() {
  if (!strokeBaseImage || activeStrokePoints.length < 2) return;
  // The final image is already represented by the live preview. Redraw once
  // from the original pixels to avoid any accumulated preview artifacts.
  ctx.putImageData(strokeBaseImage, 0, 0);
  const dpr = pxRatio();
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  renderArtistStroke(smoothStrokePoints(activeStrokePoints), strokeSettings);
  ctx.restore();
  resetBrushState();
}

function onPointerUp(e) {
  if (tool === "bucket" && bucketPending && bucketPending.pointerId === e.pointerId) {
    bucketPending.point = bucketTargetFromEvent(e);
  }
  const pendingFill = bucketPending && bucketPending.pointerId === e.pointerId ? bucketPending : null;
  const pendingRecolour = recolourCandidate && recolourCandidate.pointerId === e.pointerId ? recolourCandidate : null;
  pointers.delete(e.pointerId);
  if (pendingRecolour && e.type === "pointerup" && !gestureMode) {
    recolourCandidate = null;
    recolourPending = false;
    snapshot();
    if (!recolourExistingStrokeAt(pendingRecolour.point)) {
      // No existing stroke under the tap: keep the selected colour ready for the next drag.
      recolourPending = false;
      setStatus(`Stroke colour ${strokeColor} ready — drag to draw`);
    }
  }
  if (pendingFill) {
    bucketPending = null;
    // Only a completed single-finger tap fills. Pinch gestures never paint.
    if (!gestureMode && pointers.size === 0) {
      snapshot();
      // Tap on an outline = Stroke colour. Tap inside a shape = Fill colour.
      const line = findStrokeAt(pendingFill.point);
      if (line) recolourExistingStrokeAt(line);
      else floodFillAt(pendingFill.point);
    }
  }
  if (drawing) {
    if (strokeBaseImage) finishAutoShapeStroke();
    drawing=false; lastDrawPoint=null; activeStrokePoints=[]; strokeBaseImage=null; strokeTool=null; strokeSettings=null; resetBrushState();
  }
  if (pointers.size===0) {
    gestureMode=false;
    gestureBase=null;
    if (tool === "bucket" && (e.pointerType === "touch" || e.pointerType === "pen")) {
      // Keep Bucket selected and leave the precision arrow at the last touch point.
      // It disappears only when the user selects another tool.
      showBucketTouchPointer(e.clientX, e.clientY);
    }
  }
}
area.addEventListener("pointerdown",onPointerDown);
area.addEventListener("pointermove",onPointerMove);
area.addEventListener("pointerup",onPointerUp);
area.addEventListener("pointercancel",onPointerUp);
area.addEventListener("lostpointercapture",onPointerUp);

document.getElementById("zoomInBtn").onclick=()=>setZoom(zoom*1.25);
document.getElementById("zoomOutBtn").onclick=()=>setZoom(zoom/1.25);
// Tap the percentage readout to return to 100% and zero rotation.
document.getElementById("zoomLevel").onclick=resetView;

document.querySelectorAll(".tool").forEach(btn=>{
  btn.addEventListener("click",()=>{
    tool=btn.dataset.tool;
    updateCanvasCursor();
    document.getElementById("bucketBtn").classList.remove("active");
    document.getElementById("shapeSelect").value = "";
    document.querySelectorAll(".tool").forEach(b=>b.classList.toggle("active",b===btn));
    const toolNames = { wax:"Wax Crayon", flat:"Flat Brush", charcoal:"Charcoal Pencil", oval:"Oval Brush", eraserSharp:"Sharp Eraser", eraserFeather:"Feather Eraser", text:"Text" };
    setStatus(tool==="text"?"Tap canvas to add text":`${toolNames[tool] || (tool.charAt(0).toUpperCase()+tool.slice(1))} selected`);
    updateCanvasAngleButton();
  });
});
const strokePicker = document.getElementById("color");
const fillPicker = document.getElementById("fillColor");
const updateStrokeColor = e => {
  strokeColor = e.target.value;
  bucketColourMode = "stroke";
  recolourPending = false;
  recolourCandidate = null;
  setStatus(`Stroke colour ${strokeColor} selected — Bucket: tap an outline to apply`);
};
const updateFillColor = e => {
  fillColor = e.target.value;
  bucketColourMode = "fill";
  setStatus(`Fill colour ${fillColor} selected — Bucket: tap inside a shape to apply`);
};
// Android colour pickers may emit change at commit; desktop pickers also emit input.
strokePicker.addEventListener("input", updateStrokeColor);
strokePicker.addEventListener("change", updateStrokeColor);
fillPicker.addEventListener("input", updateFillColor);
fillPicker.addEventListener("change", updateFillColor);
document.getElementById("bucketBtn").onclick=()=>{
  tool = "bucket";
  updateCanvasCursor();
  document.querySelectorAll(".tool").forEach(b=>b.classList.remove("active"));
  document.getElementById("bucketBtn").classList.add("active");
  document.getElementById("shapeSelect").value = "";
  setStatus("Bucket: tap inside = Fill colour, tap on outline = Stroke colour");
};
document.getElementById("shapeSelect").addEventListener("change", e=>{
  const value = e.target.value;
  if (value) {
    tool = `shape-${value}`;
    updateCanvasCursor();
    document.getElementById("bucketBtn").classList.remove("active");
    document.querySelectorAll(".tool").forEach(b=>b.classList.remove("active"));
    const names = {line:"Line",circle:"Circle / Ellipse",box:"Rectangle"};
    setStatus(`${names[value]} shape selected — drag on canvas to draw`);
  } else {
    tool = "pencil";
    updateCanvasCursor();
    document.getElementById("bucketBtn").classList.remove("active");
    document.querySelectorAll(".tool").forEach(b=>b.classList.toggle("active",b.dataset.tool==="pencil"));
    setStatus("Pencil selected");
  }
});
document.getElementById("size").addEventListener("input",e=>{
  brushSize=Number(e.target.value);
  document.getElementById("sizeValue").textContent=`${brushSize} px`;
});
document.getElementById("opacity").addEventListener("input",e=>{
  opacity=Number(e.target.value)/100;
  document.getElementById("opacityValue").textContent=`${e.target.value}%`;
});
document.getElementById("brushAngle").addEventListener("input",e=>{
  brushAngle=Number(e.target.value);
  document.getElementById("angleValue").textContent=`${brushAngle}°`;
});
function changeBrushAngle(delta, e) {
  if (e) { e.preventDefault(); e.stopPropagation(); }
  brushAngle=(brushAngle+delta+360)%360;
  document.getElementById("brushAngle").value=brushAngle;
  document.getElementById("angleValue").textContent=`${brushAngle}°`;
  updateCanvasAngleButton();
  setStatus(`Brush angle ${brushAngle}°`);
}
document.getElementById("undoBtn").onclick=()=>{
  if(!history.length)return setStatus("Nothing to undo");
  redoHistory.push(canvas.toDataURL("image/png")); restore(history.pop()); setStatus("Undo");
};
document.getElementById("redoBtn").onclick=()=>{
  if(!redoHistory.length)return setStatus("Nothing to redo");
  history.push(canvas.toDataURL("image/png")); restore(redoHistory.pop()); setStatus("Redo");
};
document.getElementById("clearBtn").onclick=()=>{
  if(!confirm("Clear this sketch?"))return;
  snapshot();
  const {width,height}=canvasSize();
  ctx.save(); ctx.setTransform(pxRatio(),0,0,pxRatio(),0,0);
  ctx.globalAlpha=1;ctx.globalCompositeOperation="source-over";ctx.clearRect(0,0,width,height);ctx.restore();
  resetBrushState();setStatus("Canvas cleared");
};
document.getElementById("newBtn").onclick=()=>{
  if(!confirm("Start a new blank sketch? Save your current work first."))return;
  history=[];redoHistory=[];currentSketchId=null;
  const {width,height}=canvasSize(); const dpr=pxRatio();
  ctx.save();ctx.setTransform(dpr,0,0,dpr,0,0);ctx.globalAlpha=1;ctx.globalCompositeOperation="source-over";ctx.clearRect(0,0,width,height);ctx.restore();
  resetBrushState();snapshot();resetView();setStatus("New sketch");
};
function exportPNG(){
  const link=document.createElement("a");link.download=`RR-Sketch-${Date.now()}.png`;link.href=flatImage();link.click();setStatus("PNG export requested");
}
document.getElementById("exportBtn").onclick=exportPNG;
function getSketches(){try{return JSON.parse(localStorage.getItem(STORAGE_KEY)||"[]");}catch(_){return[];}}
function saveSketch(){
  const sketches=getSketches(),data=flatImage(),id=currentSketchId||String(Date.now());
  const item={id,name:sketchName()||`Sketch ${new Date().toLocaleString()}`,image:data};
  const index=sketches.findIndex(s=>s.id===id);if(index>=0)sketches[index]=item;else sketches.unshift(item);
  try{localStorage.setItem(STORAGE_KEY,JSON.stringify(sketches));currentSketchId=id;setStatus("Sketch saved on this device");}
  catch(_){setStatus("Storage full. Export as PNG.");alert("Phone browser storage is full. Export this sketch as PNG.");}
}
document.getElementById("saveBtn").onclick=saveSketch;
function hideGallery(){
  document.getElementById("gallery").hidden=true;
  document.getElementById("canvasArea").hidden=false;
  document.querySelector(".toolbar").hidden=false;
  document.querySelector(".settings").hidden=false;
  document.querySelector(".bottom").hidden=false;
}
function showGallery(){
  document.getElementById("canvasArea").hidden=true;
  document.querySelector(".toolbar").hidden=true;
  document.querySelector(".settings").hidden=true;
  document.querySelector(".bottom").hidden=true;
  document.getElementById("gallery").hidden=false;
  const container=document.getElementById("galleryItems");container.replaceChildren();
  getSketches().forEach(s=>{
    const card=document.createElement("div");card.className="sketch-card";
    const img=document.createElement("img");img.src=s.image;img.alt="Saved sketch";
    const p=document.createElement("p");p.textContent=s.name;
    const actions=document.createElement("div");actions.className="card-actions";
    const open=document.createElement("button");open.textContent="Open";open.onclick=()=>{
      currentSketchId=s.id;resetLayers();restore(s.image);history=[];redoHistory=[];resetView();hideGallery();setStatus("Sketch opened");
    };
    const del=document.createElement("button");del.textContent="Delete";del.onclick=()=>{
      if(!confirm("Delete this sketch?"))return;
      localStorage.setItem(STORAGE_KEY,JSON.stringify(getSketches().filter(x=>x.id!==s.id)));showGallery();
    };
    actions.append(open,del);card.append(img,p,actions);container.append(card);
  });
  if(!container.children.length){const empty=document.createElement("p");empty.textContent="No saved sketches yet.";container.append(empty);}
}
document.getElementById("galleryBtn").onclick=showGallery;
document.getElementById("backBtn").onclick=hideGallery;
window.addEventListener("resize",()=>{
  if(document.getElementById("gallery").hidden){resizeCanvas();clampPan();updateView();}
});
resizeCanvas();updateView();updateCanvasAngleButton();snapshot();
if("serviceWorker"in navigator&&location.protocol.startsWith("http")){
  window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
}
