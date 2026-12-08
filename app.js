// The app: works out which train to leave for, draws the page, and handles taps.
// Data comes from data.js (trains, alerts, weather), places from places.js, looks from mosaic.js and fx.js.

const $ = id => document.getElementById(id);
const ROUTE_COLOR = { M: "#FF6319", J: "#996633", Z: "#996633", L: "#A7A9AC" };
const mins = s => Math.max(0, Math.floor(s / 60));
const TRACK_WINDOW = 15 * 60;   // a little car starts its run 15 min before you need to leave

// The walk you see is 2 minutes shorter than the one the math uses: the station feels closer, you still leave on time.
const WALK_FIB_MIN = 2;
const shownWalk = w => Math.max(1, w - WALK_FIB_MIN);

const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
};

// ---------- views: trains, TMPL, groceries ----------
const VIEWS = ["trains", "tmpl", "grocery", "wander"];
let view = new URLSearchParams(location.search).get("view") || store.get("otd-view", "trains");
if (!VIEWS.includes(view)) view = "trains";
const PLACES = {
  tmpl:    { title: "Time to TMPL", times: (rows, now) => tmplTimes(rows, now) },
  grocery: { title: "Groceries",    times: (rows, now) => destTimes(GROCERIES, rows, now, 0) },
  wander:  { title: "Wander",       times: (rows, now) => destTimes(WANDER, rows, now, 0) },
};

// ---------- pinning a train, the chime, keeping the screen on ----------
let pin = null;                       // { st: station, route, t: arrival time }
let pinStage = null;                  // "later" | "soon" | "go", to chime once per step
let audio = null;
let keepOn = store.get("otd-awake", "0") === "1";
let wakeLock = null;

function unlockAudio() {   // must happen inside a tap on iPhone
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    audio.resume();
    const o = audio.createOscillator(), g = audio.createGain(); g.gain.value = 0; o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + 0.01);
  } catch (e) {}
}
// A two-tone station chime: one soft note at 2 minutes, the full ding-dong (twice) when it's time to go.
function chime(kind) {
  if (navigator.vibrate) navigator.vibrate(kind === "go" ? [180, 90, 180] : 120);
  if (!audio) return;
  const t0 = audio.currentTime + 0.02;
  const notes = kind === "go" ? [[659.25, 0], [523.25, 0.32], [659.25, 1.0], [523.25, 1.32]] : [[783.99, 0]];
  notes.forEach(([f, at]) => {
    [[1, 0.22], [2, 0.05]].forEach(([mult, vol]) => {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = "sine"; o.frequency.value = f * mult;
      g.gain.setValueAtTime(0, t0 + at); g.gain.linearRampToValueAtTime(vol, t0 + at + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + 1.4);
      o.connect(g).connect(audio.destination); o.start(t0 + at); o.stop(t0 + at + 1.5);
    });
  });
}
async function updateWake() {
  const want = keepOn || !!pin;
  if (!("wakeLock" in navigator)) return;
  try {
    if (want && !wakeLock && document.visibilityState === "visible") {
      wakeLock = await navigator.wakeLock.request("screen");
      wakeLock.addEventListener("release", () => { wakeLock = null; });
    } else if (!want && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch (e) {}
}

// ---------- moon facts for the moon tap ----------
function moonFacts() {
  if (!window.SunCalc) return "";
  const now = new Date(), { fraction, phase } = SunCalc.getMoonIllumination(now);   // moon math uses real time
  const name = phase < 0.03 || phase > 0.97 ? "New moon" : phase < 0.22 ? "Waxing crescent" : phase < 0.28 ? "First quarter" : phase < 0.47 ? "Waxing gibbous"
    : phase < 0.53 ? "Full moon" : phase < 0.72 ? "Waning gibbous" : phase < 0.78 ? "Last quarter" : "Waning crescent";
  let next = null;   // step ahead until the phase passes full
  for (let h = 3, prev = phase; h < 24 * 31; h += 3) {
    const p = SunCalc.getMoonIllumination(new Date(now.getTime() + h * 3600e3)).phase;
    if (prev < 0.5 && p >= 0.5) { next = new Date(now.getTime() + h * 3600e3); break; }
    prev = p;
  }
  const when = next ? next.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric", timeZone: NY_TZ }) : "";
  return `${name} · ${Math.round(fraction * 100)}% lit${name !== "Full moon" && when ? ` · next full moon ${when}` : ""}`;
}
let toastTimer = 0;
function toast(text) {
  const el = $("toast");
  el.textContent = text; el.hidden = false; el.classList.remove("out");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.classList.add("out"); setTimeout(() => { el.hidden = true; }, 450); }, 4200);
}

// ---------- the model ----------
// "In Manhattan by": when the train reaches the first Manhattan stop (Delancey–Essex or 1 Av).
const cityT = x => x.city || x.t + 15 * 60;
function model() {
  const now = Date.now() / 1000;
  // one entry per line-and-station option (the places tabs use these)
  let opts = OPTIONS.map((o, i) => ({
    o, i, color: ROUTE_COLOR[o.route] || "#888",
    catchable: (trains[i] || []).map(x => ({ ...x, i, route: o.route, color: ROUTE_COLOR[o.route] || "#888",
      stale: feedAge(o.feed) > STALE_SEC, leave: x.t - (o.walk + BUFFER_MIN) * 60 - now })).filter(x => x.leave > -30),
  }));
  if (PRETEND.latenight) opts = opts.map(r => r.o.route === "M" ? { ...r, catchable: [] } : r);

  // one row per station: lines sharing a platform (the M, J and Z at Myrtle) merge into one row
  const byStn = new Map();
  for (const r of opts) {
    const s = byStn.get(r.o.station) || { station: r.o.station, walk: r.o.walk, routes: [], trips: [] };
    if (!s.routes.includes(r.o.route)) s.routes.push(r.o.route);
    s.trips.push(...r.catchable);
    byStn.set(r.o.station, s);
  }
  const rows = [...byStn.values()].filter(s => s.trips.length);
  rows.forEach(s => s.trips.sort((a, b) => a.leave - b.leave));
  // Fastest into Manhattan first; if two arrive in the same minute, the one you can leave later for wins.
  rows.sort((a, b) => { const A = a.trips[0], B = b.trips[0], ca = Math.floor(cityT(A) / 60), cb = Math.floor(cityT(B) / 60); return ca === cb ? B.leave - A.leave : ca - cb; });
  if (PRETEND.go && rows[0]) rows[0].trips[0] = { ...rows[0].trips[0], leave: 15 };

  // the pinned train, followed as its prediction moves; it unpins itself once it's gone
  let pinned = null;
  if (pin) {
    const s = rows.find(s => s.station === pin.st), x = s && s.trips.find(x => x.route === pin.route && Math.abs(x.t - pin.t) < 180);
    if (x) { pin.t = x.t; pinned = { ...s, trips: [x] }; } else { pin = null; pinStage = null; updateWake(); }
  }

  // notes: late-night M first, then weather and air
  const notes = [];
  const ny = nyDate(now), h = ny.getHours() + ny.getMinutes() / 60;
  if (updated && !rows.some(s => s.trips.some(x => x.route === "M")) && (h >= 23 || h < 6 || PRETEND.latenight))
    notes.push(["No M to Manhattan right now", "Overnight the M doesn't run into Manhattan. The J and L do, so they're listed.", "blue"]);
  notes.push(...packNow());

  const alertsList = alertsNow();
  const age = Math.max(...[...new Set(OPTIONS.map(o => o.feed))].map(feedAge));   // the oldest feed decides
  return {
    now, opts, rows, pinned, best: pinned || rows[0], notes, alerts: alertsList,
    alertRoutes: new Set(alertsList.filter(a => a.active).flatMap(a => a.routes || [])),
    sky: skyLine(now),
    status: lastError === "all" ? (updated ? `Can't reach the MTA · last times from ${hm(updated)}` : "Can't reach the MTA. Retrying…")
      : lastError ? `The ${lastError} feed isn't answering · its times may be old`
      : updated ? (age > STALE_SEC ? `Times are ${Math.round(age / 60)} min old · greyed out until fresh` : `Live · ${Math.round(age)}s ago`) : "",
  };
}

// ---------- drawing ----------
const WALKER = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="2.6" r="1.4" fill="currentColor" stroke="none"/><path d="M8.5 5.5 7 10l-2.5 4.5M7 10l3 1.5 1 3M8.5 5.5l2.5 2 2 .5M8.5 5.5 6 7l-1 2.5"/></svg>';
const setHTML = (el, html) => { if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; } };

const bulletSm = (r, c) => `<span class="bsm" style="background:${c || ROUTE_COLOR[r] || "#888"}">${r}</span>`;

function renderSign(m) {
  const b = m.best, head = $("head");
  if (!b) {
    head.className = "head quiet";
    setHTML(head, updated ? "No trains right now" : "Listening for trains…");
    $("what").textContent = ""; $("sub").textContent = "";
    return;
  }
  const x = b.trips[0], go = x.leave < 60;
  head.className = "head" + (go ? " now" : "") + (x.stale ? " stale" : "");
  setHTML(head, go ? "Time To Go!" : `Leave in <em title="Tap me"><span class="gilt">${mins(x.leave)}</span></em> min`);
  setHTML($("what"), `for the ${bulletSm(x.route)} at ${esc(b.station)}${m.pinned ? '<span class="chip pin">pinned</span>' : ""}`);
  setHTML($("sub"), `${shownWalk(b.walk)} min walk · train ${hm(x.t)} · <b>in Manhattan by ${hm(cityT(x))}</b>`);

  // chime as the pinned train moves through its steps
  if (m.pinned) {
    const stage = x.leave < 60 ? "go" : x.leave < 120 ? "soon" : "later";
    if (pinStage && stage !== pinStage && stage !== "later") chime(stage);
    pinStage = stage;
  }
}

function renderTrains(m) {
  const list = $("list");
  const head = `<div class="sign"><span class="arrow">←</span>Manhattan<span class="hint">${pin ? "tap again to unpin" : "tap a train to pin it"}</span></div>`;
  if (!m.rows.length) {
    list.dataset.keys = "";
    list.innerHTML = head + `<div class="empty">${updated ? "Nothing catchable right now." : lastError === "all" ? "Can't reach the MTA. Retrying…" : "Loading trains…"}</div>`;
    return;
  }
  // keep rows stable so the little cars glide instead of jumping
  const keys = m.rows.map(s => s.station).join("|");
  if (list.dataset.keys !== keys) {
    list.innerHTML = head + m.rows.map((s, n) => `<div class="row" data-st="${esc(s.station)}" role="button" tabindex="0">
      <div class="bullet"></div>
      <div class="info">
        <div class="line1"><span class="leave"></span><span class="walk">${WALKER}${shownWalk(s.walk)} min</span></div>
        <div class="line2"><span class="stnname"></span><span class="next"></span></div>
      </div>
      <div class="arrive"><small>Manhattan</small><b></b></div>
      <div class="track" style="--rt:${(7 + rnd(n * 17 + s.walk) * 5).toFixed(1)}s;--rd:${(rnd(n * 29 + s.walk) * -8).toFixed(1)}s"><div class="rail"></div><div class="stn"></div><div class="car"><b></b></div></div>
    </div>`).join("");
    list.dataset.keys = keys;
  }
  list.querySelector(".hint").textContent = pin ? "tap again to unpin" : "tap a train to pin it";
  m.rows.forEach(s => {
    const el = list.querySelector(`.row[data-st="${CSS.escape(s.station)}"]`);
    const isPinned = !!pin && pin.st === s.station;
    const x = isPinned && m.pinned ? m.pinned.trips[0] : s.trips[0];
    const bl = el.querySelector(".bullet");
    if (bl.textContent !== x.route) { bl.textContent = x.route; bl.style.background = x.color; }
    const rail = el.querySelector(".rail");
    if (rail.dataset.r !== x.route) { rail.innerHTML = mosaicRail(x.color, x.i + 1); rail.dataset.r = x.route; el.querySelector(".car").style.setProperty("--rc", x.color); el.querySelector(".car b").textContent = x.route; }
    const p = Math.min(1, Math.max(0, 1 - x.leave / TRACK_WINDOW));
    el.querySelector(".car").style.left = `${p * Math.max(0, el.querySelector(".track").clientWidth - 46)}px`;
    el.classList.toggle("go", x.leave < 60);
    el.classList.toggle("pinned", isPinned);
    el.classList.toggle("stale", !!x.stale);
    el.setAttribute("aria-pressed", String(isPinned));
    el.querySelector(".leave").textContent = x.leave < 60 ? "Leave now" : `Leave in ${mins(x.leave)}`;
    el.querySelector(".arrive b").textContent = hm(cityT(x));
    setHTML(el.querySelector(".stnname"), tablet(s.station) + (s.routes.some(r => m.alertRoutes.has(r)) ? '<span class="chip">notice</span>' : ""));
    const later = s.trips.filter(y => y !== x && y.t > x.t).slice(0, 3);
    const multi = s.routes.length > 1;
    setHTML(el.querySelector(".next"), later.length
      ? `then ${later.map(y => `${multi ? bulletSm(y.route, y.color) : ""}${y.leave < 60 ? "now" : mins(y.leave)}`).join(multi ? " " : ", ")} min`
      : `to ${esc(x.terminal)}`);
  });
}

function howTo(b) {
  if (b.walkOnly) return "walk from home";
  return `${bulletSm(b.route, b.color)} from ${esc(b.from)} · ${b.leave < 60 ? "leave now" : `leave in ${mins(b.leave)}`} · off at ${esc(b.exit)}`;
}
function renderPlaces(m) {
  const P = PLACES[view], places = P.times(m.opts, m.now);
  setHTML($("places"), `<div class="sign"><span class="arrow">→</span>${P.title}<span class="hint">you could be…</span></div>` + places.map((c, n) => `<div class="prow${n === 0 && c.best && !c.closed ? " top" : ""}${c.closed ? " closed" : ""}">
      <div class="pmin">${c.best ? c.mins : "–"}<small>min</small></div>
      <div><div class="pdoing">${c.doing}${c.freeNow ? '<span class="chip free">free</span>' : ""}</div><div class="pname">${tablet(c.name)}</div>
      <div class="phow">${c.closed ? "Closed by the time you'd get there" : c.best ? howTo(c.best) : "No live route right now"}</div>${c.freeNote ? `<div class="pfree">${c.freeNote}</div>` : ""}</div>
    </div>`).join(""));
}

let wasDark = null;
function render() {
  const m = model();
  setHTML($("clock"), hm(m.now));
  const wx = wxNow();
  $("wx").innerHTML = wx ? `${wx.temp}°<span class="wxl"> · ${esc(wx.label)}</span>` : "";

  const dark = Fx.isNight();
  document.body.classList.toggle("dark", dark);
  if (dark !== wasDark) { wasDark = dark; paintPlaque($("plaque-bg"), dark); }
  Fx.set({ wx, lat: HOME.lat, lon: HOME.lon, season: PRETEND.season || "" });

  setHTML($("notes"), m.notes.map(([t, d, k]) => `<div class="note glass${k ? " " + k : ""}"><b>${t}</b><span>${d}</span></div>`).join(""));
  $("notices").hidden = !m.alerts.length;
  $("notices-sum").textContent = `SERVICE NOTICES · ${m.alerts.length}`;
  setHTML($("alerts"), m.alerts.map(a => `<div class="alert"><small>${a.when.toUpperCase()}${a.type ? " · " + esc(a.type).toUpperCase() : ""}</small>${a.html}</div>`).join(""));

  const trainsView = view === "trains";
  $("plaque").hidden = !trainsView; $("list").hidden = !trainsView; $("places").hidden = trainsView;
  renderSign(m);   // always, so a pinned train's chime still fires from the other tabs
  if (trainsView) renderTrains(m); else renderPlaces(m);

  document.querySelectorAll("[data-view]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.view === view)));
  $("awake").setAttribute("aria-pressed", String(keepOn));
  $("sound").setAttribute("aria-pressed", String(Sound.on));
  $("sound").textContent = Sound.on ? "Sound on" : wantSound() ? "Sound · tap to resume" : "Sound";
  if (Sound.on) Sound.set({ night: dark, wx });
  $("awake").textContent = keepOn ? "Screen stays on" : "Keep screen on";
  $("skyline").textContent = m.sky;
  $("status").textContent = m.status;
}

// ---------- taps ----------
document.querySelectorAll("[data-view]").forEach(b => b.addEventListener("click", () => { view = b.dataset.view; store.set("otd-view", view); render(); }));

function togglePin(st) {
  const s = model().rows.find(s => s.station === st);
  if (!s) return;
  const x = s.trips[0];
  if (pin && pin.st === st) { pin = null; pinStage = null; }
  else { pin = { st, route: x.route, t: x.t }; pinStage = null; unlockAudio(); toast(`Pinned the ${x.route} at ${st} (train ${hm(x.t)}). I'll chime at 2 minutes and when it's Time To Go!`); }
  updateWake(); render();
}
$("list").addEventListener("click", e => { const row = e.target.closest(".row"); if (row) togglePin(row.dataset.st); });
$("list").addEventListener("keydown", e => { const row = e.target.closest(".row"); if (row && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); togglePin(row.dataset.st); } });

$("head").addEventListener("click", e => {   // the gold number shines when you tap it
  const em = e.target.closest("em");
  if (!em) return;
  em.classList.remove("flash"); void em.offsetWidth; em.classList.add("flash");
});

// iPhone only plays sound after a tap, so if sound was on last time, the first tap anywhere brings it back.
const wantSound = () => store.get("otd-sound", "0") === "1";
document.addEventListener("pointerdown", e => {
  if (!Sound.on && wantSound() && !e.target.closest("#sound")) { Sound.start(); Sound.set({ night: Fx.isNight(), wx: wxNow() }); render(); }
}, { capture: true });
$("sound").addEventListener("click", () => {
  if (Sound.on) { Sound.stop(); store.set("otd-sound", "0"); toast("Quiet."); }
  else { Sound.start(); Sound.set({ night: Fx.isNight(), wx: wxNow() }); store.set("otd-sound", "1"); toast("Sound on: a soft city hum, a train now and then, rain when it rains."); }
  render();
});
$("awake").addEventListener("click", () => { keepOn = !keepOn; store.set("otd-awake", keepOn ? "1" : "0"); updateWake(); render();
  toast(keepOn ? "The screen will stay on while this is open." : "The screen will lock as usual (unless a train is pinned)."); });
$("skyline").addEventListener("click", () => toast(moonFacts()));
document.addEventListener("click", e => {   // tap the moon itself, wherever it's showing
  if (e.target.closest("button, a, .row, details, .pretend, .plaque, .list")) return;
  if (Fx.moonHit(e.clientX, e.clientY)) toast(moonFacts());
});
$("sig").addEventListener("click", () => { $("pretend").hidden = !$("pretend").hidden; });
document.addEventListener("visibilitychange", () => { Sound.pause(document.hidden); });
document.addEventListener("visibilitychange", () => { if (!document.hidden) { refresh(); refreshWeather(); refreshAlerts(); updateWake(); } });

// ---------- start ----------
buildBand($("band"));
buildPretend($("pretend"), $("pr-badge"), render);
Fx.mount($("sky"));
addEventListener("resize", () => paintPlaque($("plaque-bg"), document.body.classList.contains("dark")));
if (window.ResizeObserver) new ResizeObserver(() => paintPlaque($("plaque-bg"), document.body.classList.contains("dark"))).observe($("plaque"));
render();
refresh(); refreshWeather(); refreshAlerts(); updateWake();
setInterval(refresh, REFRESH_SEC * 1000);
setInterval(refreshWeather, 10 * 60 * 1000);
setInterval(refreshAlerts, 2 * 60 * 1000);
setInterval(render, 1000);
