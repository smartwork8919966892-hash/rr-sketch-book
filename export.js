// Page size for New, and PNG / JPG / PDF export at 300 DPI.
const SIZES = { screen: null, A4: [21, 29.7], A3: [29.7, 42], A5: [14.8, 21], Letter: [21.59, 27.94] };
let page = null; // [width, height] in cm; null = fill screen
const el = id => document.getElementById(id);
document.body.insertAdjacentHTML("beforeend", `
<dialog id="newDlg" class="dlg"><h3>New page</h3>
  <select id="pSize"><option value="screen">Screen size</option><option>A4</option><option>A3</option><option>A5</option><option>Letter</option><option value="custom">Custom size</option></select>
  <div id="pCustom" hidden><input id="pW" type="number" inputmode="decimal" placeholder="Width"><input id="pH" type="number" inputmode="decimal" placeholder="Height">
  <select id="pUnit"><option value="1">cm</option><option value="2.54">inch</option></select></div>
  <select id="pDpi"><option value="300">300 DPI (print)</option><option value="72">72 DPI (screen / web)</option></select>
  <label><input type="checkbox" id="pLand"> Landscape</label>
  <p>Unsaved drawing will be cleared.</p><button id="pOk">Create</button><button id="pNo">Cancel</button></dialog>
<dialog id="saveDlg" class="dlg"><h3>Save / Export</h3>
  <input id="saveName" type="text" maxlength="60" placeholder="File name (optional)">
  <button data-as="gallery">App Gallery</button><button data-as="png">PNG</button><button data-as="jpg">JPG</button><button data-as="pdf">PDF</button><button data-as="">Cancel</button></dialog>`);
// The page is fitted and centred inside the gray work area.
const pageOffset = () => {
  const r = area.getBoundingClientRect(), s = canvasSize();
  return { x: (r.width - s.width) / 2, y: (r.height - s.height) / 2 };
};
const areaPoint = toCanvasPoint;
toCanvasPoint = (x, y) => { const p = areaPoint(x, y), o = pageOffset(); return { x: p.x - o.x, y: p.y - o.y }; };
// The canvas area IS the page: white with a border, centred on the grey desk.
let screenRatio = 0, dpi = 300;
function fitPage() {
  const stage = el("stage"); if (!stage || window.typing) return;
  const W = stage.clientWidth - 16, H = stage.clientHeight - 16;
  if (W < 50 || H < 50) return;
  const empty = !layers.some((l, i) => i !== cur && l.px) && history.length <= 1;
  if (!screenRatio || empty) screenRatio = H / W;
  const ratio = page ? page[1] / page[0] : screenRatio, w = Math.min(W, H / ratio);
  area.style.width = Math.floor(w) + "px"; area.style.height = Math.floor(w * ratio) + "px";
}
el("newBtn").onclick = () => el("newDlg").showModal();
el("pNo").onclick = () => el("newDlg").close();
el("pSize").onchange = e => el("pCustom").hidden = e.target.value !== "custom";
el("pOk").onclick = () => {
  const v = el("pSize").value;
  let size = SIZES[v];
  if (v === "custom") {
    size = [el("pW").value, el("pH").value].map(n => Number(n) * Number(el("pUnit").value));
    // 2–60 cm keeps the 300 DPI export within what a phone can handle.
    if (!size.every(n => n >= 2 && n <= 60) || size[0] * size[1] > 1800 || Math.max(...size) / Math.min(...size) > 5) return alert("Enter 2 to 60 cm (about 24 inches) per side, not too long and thin.");
  }
  if (size && el("pLand").checked) size = [Math.max(...size), Math.min(...size)];
  dpi = Number(el("pDpi").value); page = size; screenRatio = 0; history = []; layers = [layers[cur]]; cur = 0; currentSketchId = null; el("newDlg").close();
  fitPage(); resizeCanvas(); resetLayers(); resetBrushState(); resetView(); setStatus("New page");
};
window.addEventListener("resize", () => { fitPage(); showLayers(); });

function render(type) {
  const w = page ? Math.round(page[0] / 2.54 * dpi) : canvas.width;
  const h = page ? Math.round(page[1] / 2.54 * dpi) : canvas.height;
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); g.imageSmoothingQuality = "high";
  layers.forEach((l, i) => { const src = i === cur ? canvas : l.px; if (src) g.drawImage(src, 0, 0, w, h); });
  const bytes = Uint8Array.from(atob(c.toDataURL(type, 0.95).split(",")[1]), x => x.charCodeAt(0));
  return { bytes, w, h };
}
// Writes the 300 DPI tag into the file so print apps read the right size.
function pngWith300(b) {
  const chunk = new Uint8Array([0,0,0,9, 112,72,89,115, 0,0,46,35, 0,0,46,35, 1, 0,0,0,0]); // pHYs 11811 px/m
  const ppm = Math.round(dpi / 0.0254), v = new DataView(chunk.buffer); v.setUint32(8, ppm); v.setUint32(12, ppm);
  let crc = ~0;
  for (const x of chunk.slice(4, 17)) { crc ^= x; for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1)); }
  new DataView(chunk.buffer).setUint32(17, ~crc >>> 0);
  return [b.slice(0, 33), chunk, b.slice(33)];
}
function jpgWith300(b) { if (b[3] === 0xe0) b.set([1, dpi >> 8, dpi & 255, dpi >> 8, dpi & 255], 13); return [b]; }
function pdfOf({ bytes, w, h }, space = "/DeviceRGB", filter = "/DCTDecode") {
  const pw = (w * 72 / dpi).toFixed(2), ph = (h * 72 / dpi).toFixed(2);
  const draw = `q ${pw} 0 0 ${ph} 0 0 cm /I Do Q`;
  const parts = [], at = []; let len = 0;
  const put = x => { const u = typeof x === "string" ? new TextEncoder().encode(x) : x; parts.push(u); len += u.length; };
  const obj = (n, body, stream) => { at[n] = len; put(`${n} 0 obj\n${body}\n`); if (stream) { put("stream\n"); put(stream); put("\nendstream\n"); } put("endobj\n"); };
  put("%PDF-1.4\n");
  obj(1, "<</Type/Catalog/Pages 2 0 R>>");
  obj(2, "<</Type/Pages/Kids[3 0 R]/Count 1>>");
  obj(3, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${pw} ${ph}]/Resources<</XObject<</I 4 0 R>>>>/Contents 5 0 R>>`);
  obj(4, `<</Type/XObject/Subtype/Image/Width ${w}/Height ${h}/ColorSpace${space}/BitsPerComponent 8/Filter${filter}/Length ${bytes.length}>>`, bytes);
  obj(5, `<</Length ${draw.length}>>`, draw);
  const xref = len;
  put("xref\n0 6\n0000000000 65535 f \n" + at.slice(1).map(o => String(o).padStart(10, "0") + " 00000 n \n").join("") + `trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`);
  return parts;
}
// Typed name, without characters that file systems reject.
function sketchName() { return el("saveName").value.replace(/[\\/:*?"<>|]/g, "-").trim(); }
function exportAs(as) {
  const png = as === "png", r = render(png ? "image/png" : "image/jpeg");
  const parts = png ? pngWith300(r.bytes) : as === "jpg" ? jpgWith300(r.bytes) : pdfOf(r);
  const blob = new Blob(parts, { type: png ? "image/png" : as === "jpg" ? "image/jpeg" : "application/pdf" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `${sketchName() || "RR-Sketch-" + Date.now()}.${as}`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  setStatus(`${as.toUpperCase()} saved: ${r.w} × ${r.h} px`);
}
el("saveBtn").onclick = () => el("saveDlg").showModal();
el("saveDlg").onclick = e => {
  const as = e.target.dataset.as;
  if (as === undefined) return;
  el("saveDlg").close();
  if (as === "gallery") saveSketch(); else if (as) exportAs(as);
};
