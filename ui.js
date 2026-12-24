// Slim side toolbar with fly-out groups. Existing controls are moved, so they keep working.
(() => {
  const q = s => document.querySelector(s);
  const make = (tag, cls, html = "") => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; };
  const work = make("div", "work"), rail = make("nav", "rail"), stage = make("div", "");
  stage.id = "stage";
  area.before(work); work.append(rail, stage); stage.append(area);
  const pops = [];
  function group(icon, name, nodes) {
    const btn = make("button", "rb more", `<span>${icon}</span><small>${name}</small>`), pop = make("div", "pop");
    pop.hidden = true; pop.append(...nodes); document.body.append(pop); rail.append(btn); pops.push(pop);
    btn.onclick = () => {
      const show = pop.hidden; pops.forEach(p => p.hidden = true); pop.hidden = !show;
      pop.style.top = Math.max(4, Math.min(btn.getBoundingClientRect().top, innerHeight - pop.offsetHeight - 4)) + "px";
    };
    return btn;
  }
  const tools = names => names.map(n => q(`[data-tool="${n}"]`));
  const brushes = group("✏️", "Pencil", tools(["pencil", "brush", "flat", "wax", "charcoal", "oval"]));
  const erasers = group("🧽", "Erase", [...tools(["eraserSharp", "eraserFeather"]), q("#clearBtn")]);
  const text = q('[data-tool="text"]');
  const select = q("#shapeSelect");
  const shapes = group("◯", "Shape", [["line", "／ Line"], ["circle", "◯ Circle"], ["box", "□ Box"], ["triangle", "△ Triangle"]].map(([v, t]) => {
    const b = make("button", "", t);
    b.onclick = () => { select.value = v; select.dispatchEvent(new Event("change")); };
    return b;
  }));
  rail.prepend(q("#moveBtn")); rail.append(q("#bucketBtn"), q("#fillColor").closest("label"), q("#color").closest("label"));
  const sizeBtn = group("🎚️", "Size", [...document.querySelectorAll(".range-control")]);
  const layerBtn = group("🗂️", "Layers", [q("#layerBar")]);
  rail.append(q("#undoBtn"), q("#redoBtn"));
  // Toolbar order: Move, Pencil, Eraser, Shape, Bucket, Fill, Stroke, then the rest.
  rail.append(q("#moveBtn"), brushes, erasers, shapes, q("#bucketBtn"), q("#fillColor").closest("label"), q("#color").closest("label"),
    text, sizeBtn, layerBtn, q("#undoBtn"), q("#redoBtn"));
  const fit = make("button", "fit", "⛶ Fit"); fit.id = "fitBtn";
  fit.title = "Fit to page"; fit.onclick = resetView;
  q(".zoom-control").append(fit);
  stage.append(q(".zoom-control"));
  q("header").insertBefore(q("#newBtn"), q("#galleryBtn"));
  q("header").insertBefore(q("#saveBtn"), q("#galleryBtn"));
  document.body.classList.add("sleek");

  // Show which tool is chosen on its group button.
  function mark() {
    for (const [btn, icon] of [[brushes, "✏️"], [erasers, "🧽"]]) {
      const pop = pops[btn === brushes ? 0 : 1], on = pop.querySelector(".tool.active");
      btn.classList.toggle("active", !!on);
      btn.firstChild.textContent = on ? on.childNodes[0].textContent : icon;
    }
    shapes.classList.toggle("active", !!select.value);
  }
  document.addEventListener("click", e => {
    if (e.target.closest(".pop button:not(#layerBar button)")) pops.forEach(p => p.hidden = true);
    mark();
  });
  select.addEventListener("change", mark);
  document.addEventListener("pointerdown", e => { if (!e.target.closest(".pop,.more")) pops.forEach(p => p.hidden = true); }, true);
  const gallery = q("#gallery");
  new MutationObserver(() => {
    work.hidden = !gallery.hidden; pops.forEach(p => p.hidden = true);
    if (gallery.hidden) { fitPage(); resizeCanvas(); showLayers(); }
  }).observe(gallery, { attributes: true, attributeFilter: ["hidden"] });
  fitPage(); resizeCanvas(); updateView(); showLayers(); mark();
  // Keep the drawing surface exactly the size of the page, whenever the screen settles or changes.
  const sync = () => {
    if (work.hidden) return;
    fitPage();
    if (Math.abs(parseFloat(canvas.style.width) - area.clientWidth) > 0.5 || Math.abs(parseFloat(canvas.style.height) - area.clientHeight) > 0.5) {
      resizeCanvas(); updateView(); showLayers();
    }
  };
  new ResizeObserver(sync).observe(stage);
  new ResizeObserver(sync).observe(area);
  area.addEventListener("pointerdown", sync, true);
})();
