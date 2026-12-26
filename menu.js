import { viewer, MODES } from "./esp-view.js";
const CATS = ["HUD", "Визуалы", "Игрок", "Мир", "Движение", "Утилиты", "Избранное", "Включённые"], FAV = 6, ON = 7, ORDER = [ON, 0, 1, 2, 3, 4, 5, FAV];
const QUICK = [0xffffff, 0xb48cff, 0x4fd0ff, 0xff3b3b, 0x5be37d, 0xffb44d];
const I = {
  star: '<path d="M12 3.500l2.6 5.4 5.9.800-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.800z"/>',
  chev: '<path d="M9 6l6 6-6 6"/>', search: '<circle cx="11" cy="11" r="6"/><path d="M16 16l4 4"/>', reset: '<path d="M4 12a8 8 0 1 0 2.5-5.800L4 8.500M4 4v4.500h4.5"/>',
};
export const icon = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
export const hsv = (h, s = 1, v = 1) => { const f = (n) => { const k = (n + h / 60) % 6; return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1)))); }; return (f(5) << 16) | (f(3) << 8) | f(1); };
export const hex6 = (c) => "#" + (c & 0xffffff).toString(16).padStart(6, "0").toUpperCase();
const fmt = (v, st) => (st < 0.1 ? v.toFixed(2) : st < 1 ? v.toFixed(1) : String(Math.round(v)));
const KEY = "ov.menu";

export async function menu(root, esp) {
  const mods = await (await fetch("modules.json")).json();
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* хранилище недоступно */ }
  const byId = {};
  for (const m of mods) {
    byId[m.id] = m;
    m.fav = false;
    m.def = m.on;
    for (const s of m.s) { if (s.t === "HUE") s.v = s.rgb >= 0 ? s.rgb : hsv(s.v, m.id === "targetesp" ? 1 : 0.8); s.def = s.t === "TEXT" ? s.x : s.v; }
    const o = saved[m.id];
    if (o) { m.on = o.on; m.fav = !!o.fav; for (const s of m.s) if (o[s.i] != null) s.v = o[s.i]; }
  }
  // Target ESP в меню и в просмотре ниже - одни и те же настройки
  const T = byId.targetesp, ts = Object.fromEntries(T.s.map((s) => [s.i, s])), link = { mode: "mode", hue: "color", speed: "speed", size: "size", dist: "dist", cross: "cross" };
  if (!saved.targetesp) { ts.mode.v = 11; ts.preview.v = 1; T.on = 1; }
  for (const k in link) esp.st[link[k]] = ts[k].v;
  let cat = ON, q = "", sel = T, lit = new Set(), pin = null;
  const save = () => {
    const o = {};
    for (const m of mods) { const d = { on: m.on, fav: m.fav }; for (const s of m.s) if (s.v !== s.def) d[s.i] = s.v; if (m.on !== m.def || m.fav || Object.keys(d).length > 2) o[m.id] = d; }
    o.targetesp ||= { on: T.on, fav: T.fav };
    try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* хранилище недоступно */ }
  };
  const changed = (m, s) => { save(); if (m === T && s && link[s.i]) { esp.st[link[s.i]] = s.v; esp.changed("menu"); } side(); };

  root.innerHTML = `<div class="m-top"><label class="m-find">${icon("search")}<input id="menuFind" type="search" placeholder="Что включить?" autocomplete="off" aria-label="Поиск функций"></label><button class="m-reset" type="button" title="Вернуть всё как было" aria-label="Сбросить настройки меню">${icon("reset")}</button></div>
<nav class="m-side" aria-label="Разделы меню"></nav><div class="m-list" tabindex="-1"></div><div class="m-pane" tabindex="-1"></div>`;
  const sideEl = root.querySelector(".m-side"), list = root.querySelector(".m-list"), pane = root.querySelector(".m-pane"), find = root.querySelector("#menuFind");
  // выключенное остаётся в «Включённых», пока раздел открыт
  const relight = () => { lit = new Set(mods.filter((m) => m.on).map((m) => m.id)); };
  ORDER.forEach((i) => { const b = el("button", "m-cat", i === FAV ? icon("star") : CATS[i]); b.type = "button"; b.dataset.c = i; if (i === FAV) { b.title = CATS[i]; b.setAttribute("aria-label", CATS[i]); } b.onclick = () => { cat = i; q = find.value = ""; relight(); draw(true); }; sideEl.append(b); });

  const shown = (m) => m.s.filter((s) => !s.w || Object.entries(s.w).every(([k, v]) => { const c = m.s.find((x) => x.i === k); return !c || v.includes(+c.v); }));
  function setting(m, s) {
    const row = el("div", "s s-" + s.t.toLowerCase()), id = `s-${m.id}-${s.i}`, name = el("span", "s-n");
    name.textContent = s.n;
    name.id = id + "-n";
    if (s.t === "TOGGLE") {
      const b = el("button", "tg");
      b.type = "button"; b.setAttribute("role", "switch"); b.setAttribute("aria-labelledby", name.id); b.setAttribute("aria-checked", !!s.v);
      b.onclick = () => { s.v = s.v ? 0 : 1; b.setAttribute("aria-checked", !!s.v); changed(m, s); if (m.s.some((x) => x.w)) panel(); };
      row.append(name, b);
    } else if (s.t === "MODE") {
      const o = el("div", "opts");
      o.setAttribute("role", "group"); o.setAttribute("aria-labelledby", name.id);
      s.m.forEach((t, i) => { const x = el("button", i === s.v ? "on" : ""); x.type = "button"; x.textContent = t; x.setAttribute("aria-pressed", i === s.v); x.onclick = () => { s.v = i; changed(m, s); panel(); }; o.append(x); });
      row.append(name, o);
    } else if (s.t === "SLIDER") {
      const out = el("output"), r = el("input"), up = () => { out.textContent = fmt(+s.v, s.st); r.style.setProperty("--p", ((s.v - s.a) / (s.b - s.a)) * 100 + "%"); };
      Object.assign(r, { type: "range", min: s.a, max: s.b, step: s.st, id }); r.value = s.v; r.setAttribute("aria-labelledby", name.id);
      r.oninput = () => { s.v = +r.value; up(); changed(m, s); };
      up();
      row.append(name, out, r);
    } else if (s.t === "HUE") {
      const h = el("span", "qk"), c = el("input"), mark = () => h.childNodes.forEach((x, i) => x.setAttribute("aria-pressed", s.v === QUICK[i]));
      c.type = "color"; c.id = id; c.value = hex6(s.v).toLowerCase(); c.setAttribute("aria-labelledby", name.id);
      c.oninput = () => { s.v = parseInt(c.value.slice(1), 16); mark(); changed(m, s); };
      QUICK.forEach((v) => { const x = el("button"); x.type = "button"; x.style.setProperty("--c", hex6(v)); x.setAttribute("aria-label", "Цвет " + hex6(v)); x.onclick = () => { s.v = v; c.value = hex6(v).toLowerCase(); mark(); changed(m, s); }; h.append(x); });
      mark();
      row.append(name, h, c);
    } else if (s.t === "TEXT") {
      const t = el("input"); t.type = "text"; t.id = id; t.value = typeof s.v === "string" ? s.v : s.x; t.setAttribute("aria-labelledby", name.id);
      t.oninput = () => { s.v = t.value; changed(m, s); };
      row.append(name, t);
    } else if (s.t === "BIND") {
      const b = el("button", "key"); b.type = "button"; b.textContent = typeof s.v === "string" ? s.v : s.x;
      b.onclick = () => { b.textContent = "Нажмите клавишу…"; b.addEventListener("keydown", (e) => { e.preventDefault(); s.v = e.key === "Escape" ? "Нет" : e.code.replace(/^(Key|Digit)/, ""); b.textContent = s.v; changed(m, s); }, { once: true }); };
      row.append(name, b);
    } else { const t = el("small"); t.textContent = "кнопка в игре"; row.append(name, t); }
    return row;
  }
  const sw = (m) => { const t = el("button", "tg"); t.type = "button"; t.setAttribute("role", "switch"); t.setAttribute("aria-checked", !!m.on); t.setAttribute("aria-label", m.n); t.onclick = (e) => { e.stopPropagation(); flip(m); }; return t; };
  const flip = (m) => { m.on = m.on ? 0 : 1; sel = m; changed(m); rows(); panel(); };
  const pick = (m) => { sel = m; rows(); panel(true); };
  function row(m) {
    const c = el("div", "r" + (m === cur() ? " sel" : "")), t = el("div", "r-t"), h = el("h4"), d = el("p");
    c.dataset.id = m.id; h.textContent = m.n; d.textContent = m.d;
    t.append(h, d); c.append(t);
    if (m.fav) c.insertAdjacentHTML("beforeend", icon("star"));
    c.append(sw(m));
    c.onclick = () => (matchMedia("(hover:none)").matches ? pick(m) : flip(m));
    c.oncontextmenu = (e) => { e.preventDefault(); pick(m); };
    return c;
  }
  let items = [];
  const cur = () => (q && !items.includes(sel) && items[0]) || sel;
  function keep(box, fn) { // перерисовка не сбивает фокус клавиатуры
    const all = () => [...box.querySelectorAll("button,input")], a = box.contains(document.activeElement) ? all().indexOf(document.activeElement) : -1;
    fn();
    if (a >= 0) all()[a]?.focus({ preventScroll: true });
  }
  const rows = () => keep(list, () => { const y = list.scrollTop; list.replaceChildren(...items.map(row)); list.scrollTop = y; });
  function panel(top) {
    const m = cur();
    keep(pane, () => {
      const h = el("div", "p-h"), t = el("h4"), d = el("p", "p-d"), y = pane.scrollTop;
      t.textContent = m.n; d.textContent = m.d;
      h.append(t, sw(m));
      const f = el("button", "fav" + (m.fav ? " on" : ""), icon("star") + `<span>${m.fav ? "В избранном" : "В избранное"}</span>`); f.type = "button";
      f.onclick = () => { m.fav = !m.fav; save(); if (cat === FAV && !q) draw(); else { rows(); panel(); } };
      pane.replaceChildren(h, d, ...shown(m).map((s) => setting(m, s)), f);
      pane.scrollTop = top || pin !== m ? 0 : y;
      pin = m;
    });
    side();
  }
  function draw(top) {
    const s = q.toLowerCase().replace(/ /g, "");
    items = mods.filter((m) => (s ? m.n.toLowerCase().replace(/ /g, "").includes(s) || m.d.toLowerCase().replace(/ /g, "").includes(s) : cat === FAV ? m.fav : cat === ON ? lit.has(m.id) : m.c === cat)).sort((a, b) => a.n.localeCompare(b.n));
    rows();
    if (!items.length) { const p = el("p", "m-empty"); p.textContent = s ? "Такой функции нет. Попробуйте другое слово" : cat === FAV ? "Откройте функцию и нажмите «В избранное»" : "Ничего не включено. Выберите раздел сверху"; list.replaceChildren(p); }
    if (top) list.scrollTop = 0;
    sideEl.querySelectorAll(".m-cat").forEach((b) => { const on = +b.dataset.c === cat && !s; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
    panel();
  }
  find.oninput = () => { q = find.value.trim(); draw(true); };
  root.querySelector(".m-reset").onclick = () => { try { localStorage.removeItem(KEY); } catch { /* нет хранилища */ } for (const m of mods) { m.on = m.def; m.fav = false; for (const s of m.s) s.v = s.def; } ts.mode.v = 11; ts.preview.v = 1; T.on = 1; for (const k in link) esp.st[link[k]] = ts[k].v; esp.changed("menu"); sel = T; relight(); draw(true); };
  // панель «Превью» рядом с меню, как в моде
  const pan = document.getElementById("menuPreview"), cap = pan.querySelector("b"), cv = pan.querySelector("canvas");
  let made = false;
  function side() {
    const on = cur() === T && !!ts.preview.v && !!T.on;
    pan.classList.toggle("off", !on);
    cap.textContent = MODES[ts.mode.v];
    if (on && !made) { made = true; viewer(cv, esp.st, true).catch(() => pan.remove()); }
  }
  relight();
  esp.changed("menu");
  draw();
  return { fromViewer() { for (const k in link) ts[k].v = esp.st[link[k]]; save(); if (cur() === T) panel(); }, reveal() { const c = list.querySelector('[data-id="targetesp"]'); if (c) list.scrollTop = c.offsetTop - 8; } };
}
