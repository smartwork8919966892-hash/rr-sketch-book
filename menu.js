// Menu bar, colour palette, and page (not drawing) zoom.
(() => {
  const q = s => document.querySelector(s);
  // Zoom the whole page on the grey desk; the drawing stays fixed to the paper.
  updateView = () => {
    canvas.style.transform = "";
    area.style.transform = `translate(${panX}px, ${panY}px) rotate(${rotation}deg) scale(${zoom})`;
    q("#zoomLevel").textContent = Math.round(zoom * 100) + "%";
  };
  canvasSize = () => ({ width: area.clientWidth, height: area.clientHeight });
  toCanvasPoint = (cx, cy) => {
    const r = area.getBoundingClientRect(), a = -rotation * Math.PI / 180;
    const x = cx - (r.left + r.width / 2), y = cy - (r.top + r.height / 2);
    return { x: (x * Math.cos(a) - y * Math.sin(a)) / zoom + area.clientWidth / 2,
             y: (x * Math.sin(a) + y * Math.cos(a)) / zoom + area.clientHeight / 2 };
  };
  // Canvas always covers the whole page, including after the phone is rotated.
  new ResizeObserver(() => {
    if (!area.clientWidth || canvas.style.width === area.clientWidth + "px" && canvas.style.height === area.clientHeight + "px") return;
    resizeCanvas(); showLayers();
  }).observe(area);
  const fit = document.createElement("button");
  fit.textContent = "Fit"; fit.onclick = () => { resetView(); fitPage(); };
  if (![...q(".zoom-control").children].some(c => c.textContent.includes("Fit"))) q(".zoom-control").append(fit);

  const dlg = () => q("#saveBtn").click();
  const fresh = () => { q("#saveName").value = ""; };
  const file = document.createElement("input"); file.type = "file"; file.accept = "image/png,image/jpeg";
  file.onchange = () => {
    if (!file.files[0]) return;
    const img = new Image(), url = URL.createObjectURL(file.files[0]);
    img.onload = () => {
      q("#layerAdd").click(); snapshot();
      const k = Math.min(1, area.clientWidth * 0.9 / img.width, area.clientHeight * 0.9 / img.height), w = img.width * k, h = img.height * k;
      ctx.save(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over"; ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, (area.clientWidth - w) / 2, (area.clientHeight - h) / 2, w, h); ctx.restore();
      URL.revokeObjectURL(url); q("#moveBtn").click();
    };
    img.onerror = () => alert("This image could not be opened. Use a JPG or PNG file.");
    img.src = url; file.value = "";
  };
  const menus = {
    File: [["New", () => { fresh(); q("#newBtn").click(); }], ["Open", () => q("#galleryBtn").click()],
      ["Import image…", () => file.click()], ["Export…", dlg],
      ["Close", () => { if (confirm("Close this drawing? Unsaved work will be lost.")) { fresh(); currentSketchId = null; resetLayers(); resetView(); } }]],
    Save: [["Save", () => saveSketch()], ["Save as…", () => { currentSketchId = null; dlg(); }]],
    Layers: [["Layer up", () => q("#layerUp").click()], ["Layer down", () => q("#layerDown").click()], ["Add layer", () => q("#layerAdd").click()], ["Delete layer", () => q("#layerDel").click()]],
    View: [["Zoom in", () => setZoom(zoom * 1.25)], ["Zoom out", () => setZoom(zoom / 1.25)], ["Fit to page", () => { resetView(); fitPage(); }]]
  };
  const bar = document.createElement("nav"); bar.className = "menubar";
  const drops = [];
  for (const [name, items] of Object.entries(menus)) {
    const b = document.createElement("button"), d = document.createElement("div");
    b.textContent = name; b.className = "menu"; d.className = "drop"; d.hidden = true; drops.push(d);
    for (const [label, run] of items) {
      const i = document.createElement("button"); i.textContent = label;
      i.onclick = e => { e.stopPropagation(); d.hidden = true; run(); };
      d.append(i);
    }
    b.onclick = () => { const show = d.hidden; drops.forEach(x => x.hidden = true); d.hidden = !show; d.style.left = Math.min(b.offsetLeft, innerWidth - 150) + "px"; };
    bar.append(b, d);
  }
  q("header").append(bar);

  // Right-side colour panel for Fill and Stroke.
  const pal = document.createElement("aside"); pal.className = "palette"; pal.hidden = true; document.body.append(pal);
  let input;
  const set = c => { input.value = c; input.dispatchEvent(new Event("input", { bubbles: true })); input.dispatchEvent(new Event("change", { bubbles: true })); };
  const hex = (h, s, l) => { const f = n => { const k = (n + h / 30) % 12; return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, "0"); }; return "#" + f(0) + f(8) + f(4); };
  const colours = ["#000000", "#555555", "#999999", "#ffffff"];
  for (const h of [0, 25, 45, 60, 120, 180, 210, 240, 280, 330]) for (const l of [0.3, 0.5, 0.65, 0.82]) colours.push(hex(h, 0.85, l));
  function open(target) {
    input = target; const stroke = target.id === "color";
    pal.innerHTML = `<b>${stroke ? "Stroke" : "Fill"} colour</b><div class="sw">${colours.map(c => `<i data-c="${c}" style="background:${c}"></i>`).join("")}</div>
      <label>Any colour <input type="color" id="anyColour" value="${target.value}"></label>` +
      (stroke ? `<label>Shape stroke <select id="ptSel">${[1,2,3,4,5,6,7,8,9,10].map(n => `<option value="${n}">${n} pt</option>`).join("")}</select></label>
      <label><input type="checkbox" id="hideStroke"> Hide shape stroke (solid)</label>` : "") + `<button id="palClose">Close</button>`;
    pal.hidden = false;
    pal.querySelector("#anyColour").oninput = e => set(e.target.value);
    pal.querySelector("#palClose").onclick = () => pal.hidden = true;
    if (stroke) {
      const pt = pal.querySelector("#ptSel"), hide = pal.querySelector("#hideStroke");
      pt.value = window.strokePt || 3; hide.checked = !!window.strokeHidden;
      pt.onchange = () => window.strokePt = Number(pt.value);
      hide.onchange = () => window.strokeHidden = hide.checked;
    }
  }
  pal.onclick = e => { if (e.target.dataset.c) set(e.target.dataset.c); };
  for (const id of ["#fillColor", "#color"]) q(id).addEventListener("click", e => { e.preventDefault(); open(e.target); });
  document.addEventListener("pointerdown", e => {
    if (!e.target.closest(".menubar")) drops.forEach(d => d.hidden = true);
    if (!e.target.closest(".palette,.color-control")) pal.hidden = true;
  }, true);
  updateView();
})();
