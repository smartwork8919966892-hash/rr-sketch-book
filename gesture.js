// Two fingers anywhere on the desk: drag to move the page, pinch to zoom it.
(() => {
  const stage = document.getElementById("stage"), fingers = new Map();
  let base = null, busy = false;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  // Let the page travel freely, but always keep a part of it on screen.
  clampPan = () => {
    const mx = Math.max(0, (stage.clientWidth + area.clientWidth * zoom) / 2 - 60);
    const my = Math.max(0, (stage.clientHeight + area.clientHeight * zoom) / 2 - 60);
    panX = clamp(panX, -mx, mx); panY = clamp(panY, -my, my);
  };
  const measure = () => {
    const [a, b] = [...fingers.values()], r = stage.getBoundingClientRect();
    return { x: (a.x + b.x) / 2 - (r.left + r.width / 2), y: (a.y + b.y) / 2 - (r.top + r.height / 2), d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) };
  };
  // The first finger may have started a mark: take it back before moving the page.
  function cancelFirst(id, p) {
    if (drawing) {
      if (strokeBaseImage) { ctx.putImageData(strokeBaseImage, 0, 0); history.pop(); }
      else if (history.length) restore(history.pop());
      drawing = false; strokeBaseImage = null; activeStrokePoints = []; strokeSettings = null; lastDrawPoint = null; resetBrushState();
    }
    bucketPending = null; recolourCandidate = null;
    area.dispatchEvent(new PointerEvent("pointercancel", { pointerId: id, clientX: p.x, clientY: p.y, bubbles: true }));
    pointers.clear(); gestureMode = false; gestureBase = null;
  }
  for (const type of ["pointerdown", "pointermove", "pointerup", "pointercancel"]) window.addEventListener(type, e => {
    if (!e.isTrusted || e.pointerType !== "touch") return;
    if (type === "pointerdown") {
      if (!stage.contains(e.target) || e.target.closest(".zoom-control,.textbar")) return;
      if (e.isPrimary) { fingers.clear(); busy = false; }
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (fingers.size === 2) {
        if (!busy) { const [id, p] = [...fingers][0]; cancelFirst(id, p); }
        busy = true;
        const m = measure();
        base = { d: m.d, zoom, u: (m.x - panX) / zoom, v: (m.y - panY) / zoom };
      }
    } else {
      if (!fingers.has(e.pointerId)) return;
      if (type === "pointermove") {
        fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (busy && fingers.size >= 2) {
          const m = measure();
          zoom = clamp(base.zoom * m.d / base.d, 0.25, 8);
          panX = m.x - base.u * zoom; panY = m.y - base.v * zoom;
          clampPan(); updateView();
        }
      } else fingers.delete(e.pointerId);
    }
    // Nothing else reacts until every finger of the gesture is lifted.
    if (busy) { e.stopImmediatePropagation(); e.preventDefault(); }
  }, true);
})();
