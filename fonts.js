// Extra Google fonts, plus the person's own .ttf / .otf files kept on this phone.
(() => {
  const groups = {
    "Modern": ["Inter", "Montserrat", "Outfit", "Sora", "DM Sans", "Space Grotesk", "Raleway", "Nunito", "Lato", "Merriweather"],
    "Script": ["Great Vibes", "Sacramento", "Satisfy", "Allura", "Alex Brush", "Parisienne", "Kaushan Script", "Yellowtail", "Courgette", "Tangerine"],
    "Artistic": ["Monoton", "Bungee", "Righteous", "Cinzel Decorative", "Permanent Marker", "Abril Fatface", "Creepster", "Fredericka the Great", "Rubik Glitch", "Press Start 2P"]
  };
  const link = document.createElement("link"); link.rel = "stylesheet";
  link.href = "https://fonts.googleapis.com/css2?" + Object.values(groups).flat().map(n => "family=" + n.replace(/ /g, "+")).join("&") + "&display=swap";
  document.head.append(link);
  const select = document.querySelector(".fontsel");
  const group = (label, names) => {
    const g = document.createElement("optgroup"); g.label = label;
    names.forEach(n => g.append(new Option(n, n)));
    select.insertBefore(g, select.querySelector('optgroup[label="తెలుగు"]'));
    return g;
  };
  for (const [label, names] of Object.entries(groups)) group(label, names);
  const mine = group("My fonts", []);
  select.insertBefore(mine, select.children[1]);

  const db = new Promise((ok, no) => {
    const r = indexedDB.open("rr-fonts", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("fonts");
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  });
  async function register(name, data) {
    const face = new FontFace(name, data);
    await face.load(); document.fonts.add(face);
    if (![...mine.children].some(o => o.value === name)) mine.append(new Option(name, name));
  }
  db.then(d => {
    const r = d.transaction("fonts").objectStore("fonts").openCursor();
    r.onsuccess = () => { const c = r.result; if (c) { register(c.key, c.value).catch(() => {}); c.continue(); } };
  }).catch(() => {});

  const input = document.createElement("input"); input.type = "file"; input.accept = ".ttf,.otf,.woff,.woff2"; input.multiple = true;
  input.onchange = async () => {
    const added = [];
    for (const f of input.files) {
      const name = f.name.replace(/\.[^.]+$/, "").replace(/[^\p{L}\p{M}\p{N} _-]/gu, "").trim() || "My font";
      try {
        const data = await f.arrayBuffer();
        await register(name, data); added.push(name);
        try { (await db).transaction("fonts", "readwrite").objectStore("fonts").put(data, name); }
        catch (_) { alert(`${name} works now, but could not be kept for next time.`); }
      } catch (_) { alert(`${f.name} is not a font file that can be opened.`); }
    }
    input.value = "";
    if (added.length) alert(`Added: ${added.join(", ")}. Select a text and choose it under Font ▾ → My fonts.`);
  };
  const button = document.createElement("button"); button.textContent = "Add font…";
  button.onclick = e => { e.stopPropagation(); button.parentElement.hidden = true; input.click(); };
  document.querySelector(".menubar .drop").append(button);
})();

// Small font list with live preview. OK keeps the font, Cancel puts the old one back.
(() => {
  const stage = document.getElementById("stage"), select = document.querySelector(".fontsel");
  const open = document.createElement("button"); open.textContent = "Font ▾"; open.dataset.a = "";
  select.hidden = true; select.before(open);
  const panel = document.createElement("div"); panel.className = "textbar fontpanel"; panel.hidden = true;
  panel.innerHTML = '<div class="fontlist"></div><div class="fontfoot"><button class="fontno">Cancel</button><button class="fontok">✓ OK</button></div>';
  stage.append(panel);
  const list = panel.firstChild;
  let undo = null;
  const close = keep => {
    if (panel.hidden) return;
    if (!keep && undo) undo();
    const box = document.querySelector(".typebox"); if (box) box.inputMode = "";
    undo = null; panel.hidden = true; stage.classList.remove("picking");
  };
  open.onclick = e => {
    e.stopPropagation();
    const box = document.querySelector(".typebox"), t = layers[cur].text;
    if (box) {
      const html = box.innerHTML; box.inputMode = "none"; box.blur();
      undo = () => { box.innerHTML = html; };
    } else if (t) {
      const old = { font: t.font, html: t.html };
      undo = () => { Object.assign(t, old); repaintText(t); };
    } else return;
    list.textContent = "";
    for (const group of select.querySelectorAll("optgroup")) {
      if (!group.children.length) continue;
      const head = document.createElement("b"); head.textContent = group.label; list.append(head);
      for (const option of group.children) {
        const item = document.createElement("button"); item.textContent = option.value; item.style.fontFamily = `"${option.value}"`;
        item.onclick = () => {
          list.querySelectorAll(".on").forEach(x => x.classList.remove("on")); item.classList.add("on");
          select.value = option.value; select.onchange({ target: select });
          document.activeElement.blur();
        };
        list.append(item);
      }
    }
    // Stay clear of the text so the preview can be seen.
    const mark = (box || document.querySelector(".textframe")).getBoundingClientRect(), room = stage.getBoundingClientRect();
    panel.classList.toggle("high", mark.top + mark.height / 2 > room.top + room.height / 2);
    panel.hidden = false; stage.classList.add("picking");
  };
  panel.onpointerdown = e => e.preventDefault();
  panel.querySelector(".fontok").onclick = () => close(true);
  panel.querySelector(".fontno").onclick = () => close(false);
  // Choosing another tool or menu cancels the preview.
  window.addEventListener("pointerdown", e => { if (!e.target.closest(".fontpanel") && !stage.contains(e.target)) close(false); }, true);
  window.addEventListener("pointerup", e => { if (!e.target.closest(".textbar,.zoom-control") && area.contains(e.target)) close(true); }, true);
})();
