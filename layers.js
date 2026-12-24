// Layer list (hide / lock / link) and small thickness sliders.
(() => {
  const bar = document.getElementById("layerBar"), sel0 = document.getElementById("layerSelect");
  const list = document.createElement("div"); list.id = "layerList"; bar.append(list);
  const drawList = () => {
    list.textContent = "";
    layers.map((l, i) => [l, i]).reverse().forEach(([l, i]) => {
      const row = document.createElement("div"); row.className = "lrow" + (i === cur ? " on" : "");
      const btn = (text, on, run) => {
        const b = document.createElement("button"); b.type = "button"; if (text.startsWith("<svg")) b.innerHTML = text; else b.textContent = text; if (on) b.className = "active";
        b.onclick = e => { e.stopPropagation(); run(); }; row.append(b);
      };
      btn(l.name, false, () => { if (i !== cur) { park(); load(i); } });
      const flip = key => () => { l[key] = !l[key]; sel = null; drawBox(); showLayers(); };
      btn(l.hidden ? "🚫" : "👁", false, flip("hidden"));
      btn(`<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" style="pointer-events:none"><rect x="3" y="7" width="10" height="8" rx="1.5"/><path d="${l.locked ? "M5 7V5a3 3 0 0 1 6 0v2" : "M5 7V4a3 3 0 0 1 6-1"}"/></svg>`, l.locked, flip("locked"));
      btn("🔗", l.linked, () => { l.linked = !l.linked; showLayers(); });
      list.append(row);
    });
  };
  const view = showLayers;
  showLayers = () => { view(); drawList(); };

  // Moving a drawing on a linked layer moves the other linked layers too.
  let start = null;
  window.addEventListener("pointerdown", e => {
    start = null;
    if (tool !== "move" || !area.contains(e.target)) return;
    setTimeout(() => { if (sel) start = { x: sel.x + sel.w / 2, y: sel.y + sel.h / 2 }; });
  }, true);
  window.addEventListener("pointerup", () => {
    if (!start || !sel || !layers[cur].linked) return;
    const dx = sel.x + sel.w / 2 - start.x, dy = sel.y + sel.h / 2 - start.y; start = null;
    if (Math.hypot(dx, dy) < 3) return;
    layers.forEach((l, i) => {
      if (i === cur || !l.linked || l.locked || l.text || !l.px) return;
      l.h.push(l.px.toDataURL("image/png")); l.r = [];
      const c = blank(); c.getContext("2d").drawImage(l.px, dx, dy); l.px = c; l.fills = [];
    });
    showLayers();
  }, true);

  // A phone opens <select> full screen, so thickness uses a small slider instead.
  const slim = s => {
    if (!s || s.dataset.slim) return;
    s.dataset.slim = 1; s.hidden = true;
    const box = document.createElement("label"); box.className = "slim";
    const r = Object.assign(document.createElement("input"), { type: "range", min: 1, max: 20, value: window.strokePt || 3 });
    const out = document.createElement("span"); out.textContent = r.value + " pt";
    r.addEventListener("input", e => { e.stopPropagation(); window.strokePt = Number(r.value); out.textContent = r.value + " pt"; });
    box.append(r, out); s.after(box);
    s.parentElement.addEventListener("pointerenter", () => { r.value = window.strokePt || 3; out.textContent = r.value + " pt"; });
  };
  const scan = () => document.querySelectorAll(".pop select:not(#layerSelect), #ptSel").forEach(slim);
  new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });
  scan(); showLayers();
})();
