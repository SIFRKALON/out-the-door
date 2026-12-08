// Living background: the real sky and weather, the Grand Central ceiling at night,
// two little trains running around the edge, and the occasional visitor.
// Fx.mount(canvas), Fx.set({ wx, lat, lon }), Fx.trigger(name), Fx.isNight(), Fx.moonHit(x, y).
const Fx = (() => {
  let cv = null, ctx = null, raf = 0, w = 0, h = 0, dpr = 1, last = 0;
  let st = { wx: null, lat: 40.7, lon: -73.93 };
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const R = i => { const x = Math.sin(i * 91.7 + 13.3) * 43758.5453; return x - Math.floor(x); };
  const stars = Array.from({ length: 140 }, (_, i) => ({ x: R(i), y: R(i + 400) * 0.6, p: R(i + 800) * 6.28, s: R(i + 1200) }));
  const drops = Array.from({ length: 260 }, (_, i) => ({ x: R(i + 2000), y: R(i + 3000), v: 0.7 + R(i + 4000) * 0.6, l: 0.6 + R(i + 5000) * 0.8 }));
  const clouds = Array.from({ length: 9 }, (_, i) => ({ x: R(i + 6000), y: 0.04 + R(i + 6100) * 0.42, s: 0.7 + R(i + 6200) * 0.9, v: 0.004 + R(i + 6300) * 0.006 }));
  let flash = 0, nextFlash = 4, moonCanvas = null, moonSpot = null;
  // a few loose constellations, placed for the page rather than the real sky (the real ceiling is famously painted backwards too)
  const CONSTELLATIONS = [
    [[0.08, 0.10], [0.13, 0.07], [0.19, 0.11], [0.24, 0.08], [0.29, 0.13]],
    [[0.40, 0.22], [0.45, 0.17], [0.51, 0.20], [0.47, 0.27], [0.40, 0.22]],
    [[0.62, 0.06], [0.66, 0.12], [0.71, 0.09], [0.77, 0.14]],
    [[0.12, 0.38], [0.17, 0.33], [0.22, 0.40], [0.18, 0.46]],
    [[0.70, 0.36], [0.76, 0.31], [0.83, 0.35], [0.88, 0.30], [0.93, 0.34]],
  ];
  function sparkle(x, y, r, a) {   // a small four-point gold star
    ctx.fillStyle = `rgba(240,212,130,${a})`;
    ctx.beginPath(); ctx.moveTo(x, y - r * 2); ctx.lineTo(x + r * 0.45, y - r * 0.45); ctx.lineTo(x + r * 2, y); ctx.lineTo(x + r * 0.45, y + r * 0.45);
    ctx.lineTo(x, y + r * 2); ctx.lineTo(x - r * 0.45, y + r * 0.45); ctx.lineTo(x - r * 2, y); ctx.lineTo(x - r * 0.45, y - r * 0.45); ctx.closePath(); ctx.fill();
  }

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    w = innerWidth; h = innerHeight;
    cv.width = w * dpr; cv.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function phaseNow(now) {
    if (!window.SunCalc) return { phase: "day", alt: 30 };
    const alt = SunCalc.getPosition(now, st.lat, st.lon).altitude * 180 / Math.PI;
    return { alt, phase: alt < -6 ? "night" : alt < 0 ? "dusk" : alt < 10 ? "golden" : "day" };
  }

  function cloud(x, y, s, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    [[0, 0, 60], [55, -18, 48], [105, 0, 56], [40, 22, 50], [-45, 14, 40]].forEach(([dx, dy, r]) => {
      ctx.moveTo(x + dx * s + r * s, y + dy * s); ctx.arc(x + dx * s, y + dy * s, r * s, 0, 6.29);
    });
    ctx.fill();
  }

  // ---------- little things that happen now and then ----------
  // Each kind waits a random while, then plays once if the conditions fit (time of day, weather, season).
  const sprites = [];
  const next = {};
  const rand = (a, b) => a + Math.random() * (b - a);
  function special(d) {   // the days that get their own visitors
    const m = d.getMonth(), day = d.getDay(), date = d.getDate();
    const nov1 = new Date(d.getFullYear(), 10, 1).getDay(), tgDate = 1 + (4 - nov1 + 7) % 7 + 21;   // 4th Thursday of November
    return {
      marathon: m === 10 && day === 0 && date <= 7,
      thanksgiving: m === 10 && date === tgDate,
      prideMarch: m === 5 && day === 0 && date >= 24,          // NYC Pride March: last Sunday in June
      halloween: m === 9 && date === 31,                         // the Village Halloween Parade
      season: st.season || (m === 5 ? "pride" : m === 9 ? "october" : m === 10 && date >= 15 && date <= tgDate ? "thanksgiving" : ""),
    };
  }
  function md(now) { return (now.getMonth() + 1) * 100 + now.getDate(); }   // e.g. Oct 31 -> 1031
  const EGGS = {
    star:     { every: [45, 110], ok: c => c.night && c.clear },
    plane:    { every: [50, 120], ok: c => c.night || c.phase === "dusk" },
    pigeon:   { every: [60, 150], ok: c => !c.night && c.kind !== "storm" && c.kind !== "snow" },
    steam:    { every: c => c.cold ? [25, 55] : [120, 240], ok: () => true },
    leaves:   { every: [40, 90], ok: c => c.md >= 922 && c.md <= 1130 && c.kind !== "snow" },
    bats:     { every: c => c.md >= 1024 ? [35, 70] : [120, 260], ok: c => c.night && (c.season === "october" || c.md === 1101) },
    ghost:    { every: c => c.halloween ? [30, 70] : [200, 420], ok: c => c.night && c.season === "october" },
    hparade:  { every: [12, 30], ok: c => c.halloween && c.night },                            // Village Halloween Parade
    pride:    { every: c => c.prideMarch ? [10, 25] : [150, 320], ok: c => c.season === "pride" && !c.night },
    turkey:   { every: c => c.thanksgiving ? [40, 90] : [200, 420], ok: c => c.season === "thanksgiving" && !c.night },
    fireworks:{ every: [6, 14], ok: c => c.night && (c.md === 704 || c.md === 1231 || c.md === 101) },
    rat:      { every: [600, 1500], ok: () => true },                                      // pizza rat, rarely
    jogger:   { every: [150, 360], ok: c => !c.night && c.kind !== "storm" && c.kind !== "snow" },
    marathon: { every: [8, 20], ok: c => c.marathon && !c.night },                            // first Sunday in November
    balloon:  { every: [70, 150], ok: c => c.thanksgiving && !c.night },                      // parade morning
    cat:      { every: [420, 1000], ok: () => true },                                         // a bodega cat peeks in
  };

  function sideStart(dir) {   // somewhere on the left or right edge, with room to walk without reaching a corner
    const W2 = w - 2 * M - 2 * RAD, H2 = h - 2 * M - 2 * RAD, Q = Math.PI * RAD / 2, right = Math.random() < 0.5;
    const s0 = right ? W2 + Q : 2 * W2 + 3 * Q + H2;
    return s0 + (dir > 0 ? rand(0.02, 0.15) : rand(0.85, 0.98)) * H2;
  }
  function spawn(kind, c) {
    const now = performance.now() / 1000, P = perimLen(), H2 = h - 2 * M - 2 * RAD;
    if (kind === "rat") sprites.push({ kind, t0: now, dur: 26, start: rand(0, P), dir: Math.random() < 0.5 ? 1 : -1, dist: P * 0.35 });
    if (kind === "jogger") sprites.push({ kind, t0: now, dur: 30, start: rand(0, P), dir: Math.random() < 0.5 ? 1 : -1, dist: P * 0.3, shirt: ["#C0492F", "#24427A", "#2F8F6B", "#D9B24A"][Math.floor(rand(0, 4))] });
    if (kind === "marathon") for (let i = 0; i < 6; i++) sprites.push({ kind: "jogger", t0: now + i * rand(0.6, 1.6), dur: 34, start: P * 0.02, dir: 1, dist: P * 0.55, shirt: ["#C0492F", "#24427A", "#2F8F6B", "#D9B24A", "#7A3E9A", "#E8732F"][i], bib: true });
    if (kind === "balloon") sprites.push({ kind, t0: now, dur: 40, y: rand(0.12, 0.3) * h });
    if (kind === "cat") sprites.push({ kind, t0: now, dur: 9, y: rand(0.35, 0.8) * h, side: Math.random() < 0.5 ? 0 : 1 });
    if (kind === "star") sprites.push({ kind, t0: now, dur: 1.3, x: rand(0.3, 0.95) * w, y: rand(0.03, 0.3) * h, a: rand(2.4, 2.8) });
    if (kind === "plane") { const dir = Math.random() < 0.5 ? 1 : -1; sprites.push({ kind, t0: now, dur: 28, dir, y: rand(0.08, 0.32) * h }); }
    if (kind === "pigeon") { const dir = Math.random() < 0.5 ? 1 : -1; sprites.push({ kind, t0: now, dur: rand(7, 10), dir, y: rand(0.12, 0.45) * h, s: rand(0.8, 1.2) }); }
    if (kind === "steam") sprites.push({ kind, t0: now, dur: 9, x: rand(0.1, 0.9) * w, stack: Math.random() < 0.3 });
    if (kind === "leaves") for (let i = 0; i < 7; i++) sprites.push({ kind: "leaf", t0: now + i * rand(0.4, 1.4), dur: rand(9, 14), x: rand(0, 1) * w, s: rand(0.8, 1.3), hue: i % 3, spin: rand(-2, 2) });
    if (kind === "bats") for (let i = 0; i < 3; i++) sprites.push({ kind: "bat", t0: now + i * 0.6, dur: 9, dir: 1, y: rand(0.1, 0.35) * h + i * 18 });
    if (kind === "pride") { const n = c.prideMarch ? 8 : 4, dir = Math.random() < 0.5 ? 1 : -1, st0 = sideStart(dir);
      for (let i = 0; i < n; i++) sprites.push({ kind: "marcher", t0: now + i * rand(0.9, 1.6), dur: 46, start: st0, dir, dist: H2 * 0.8, flag: ["rainbow", "trans", "rainbow", "bi", "rainbow", "lesbian", "trans", "rainbow"][i], shirt: RAINBOW[i % 6] }); }
    if (kind === "hparade") { const dir = Math.random() < 0.5 ? 1 : -1, st0 = sideStart(dir);
      for (let i = 0; i < 6; i++) sprites.push({ kind: "marcher", t0: now + i * rand(0.9, 1.6), dur: 46, start: st0, dir, dist: H2 * 0.8, costume: ["ghost", "pumpkin", "witch", "ghost", "witch", "pumpkin"][i], shirt: "#2B2A2E" }); }
    if (kind === "ghost") sprites.push({ kind, t0: now, dur: 16, x: rand(0.1, 0.9) * w, y: rand(0.5, 0.85) * h });
    if (kind === "turkey") { const dir = Math.random() < 0.5 ? 1 : -1; sprites.push({ kind, t0: now, dur: 40, start: sideStart(dir), dir, dist: H2 * 0.75 }); }
    if (kind === "fireworks") sprites.push({ kind: "burst", t0: now, dur: 2.4, x: rand(0.15, 0.85) * w, y: rand(0.08, 0.35) * h, col: ["#F2C14E", "#E8735A", "#7FD6CF", "#F4EBD0"][Math.floor(rand(0, 4))] });
  }

  function schedule(c, now) {
    for (const k in EGGS) {
      const e = EGGS[k], iv = typeof e.every === "function" ? e.every(c) : e.every;
      if (next[k] == null) next[k] = now + rand(8, 30);   // the first ones come soon after opening
      if (now >= next[k]) { if (e.ok(c)) spawn(k, c); next[k] = now + rand(iv[0], iv[1]); }
    }
  }

  const RAINBOW = ["#E4403A", "#F28C28", "#F5D23D", "#3FA34D", "#2F6FD0", "#7B4BB0"];
  const FLAGS = { rainbow: RAINBOW, trans: ["#5BCEFA", "#F5A9B8", "#FFFFFF", "#F5A9B8", "#5BCEFA"], bi: ["#D60270", "#D60270", "#9B4F96", "#0038A8", "#0038A8"],
    lesbian: ["#D52D00", "#FF9A56", "#FFFFFF", "#D362A4", "#A30262"] };
  function flag(x, y, colors, wv, fw = 9, fh = 6) {   // a little waving flag on a pole, pole at x, top at y
    ctx.fillStyle = "#6B5A44"; ctx.fillRect(x - 0.5, y, 1, fh + 9);
    const bh = fh / colors.length;
    colors.forEach((c, k) => { ctx.fillStyle = c;
      for (let j = 0; j < fw; j++) ctx.fillRect(x + 0.5 + j, y + k * bh + Math.sin(wv + j * 0.7) * 0.8 * (j / fw), 1.05, bh + 0.2); });
  }
  function pumpkin(x, y, sc, night, t, seed) {   // a jack-o'-lantern on the stoop
    if (night) { const f = 0.75 + 0.25 * Math.sin(t * 9 + seed) * Math.sin(t * 3.3 + seed * 2);
      const g = ctx.createRadialGradient(x, y, 0, x, y, 30 * sc); g.addColorStop(0, `rgba(255,170,60,${0.35 * f})`); g.addColorStop(1, "rgba(255,170,60,0)");
      ctx.fillStyle = g; ctx.fillRect(x - 30 * sc, y - 30 * sc, 60 * sc, 60 * sc); }
    ctx.fillStyle = "#4E6B2E"; ctx.fillRect(x - 1 * sc, y - 10 * sc, 2.4 * sc, 4 * sc);
    [[-4, "#D9661F"], [4, "#D9661F"], [0, "#E8792A"]].forEach(([dx, c]) => { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x + dx * sc, y, 6 * sc, 7 * sc, 0, 0, 6.29); ctx.fill(); });
    const lit = night ? `rgba(255,${200 + Math.floor(40 * Math.sin(t * 7 + seed))},90,1)` : "#5A2A10";
    ctx.fillStyle = lit;
    ctx.beginPath(); ctx.moveTo(x - 5 * sc, y - 1 * sc); ctx.lineTo(x - 3 * sc, y - 4 * sc); ctx.lineTo(x - 1 * sc, y - 1 * sc); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x + 1 * sc, y - 1 * sc); ctx.lineTo(x + 3 * sc, y - 4 * sc); ctx.lineTo(x + 5 * sc, y - 1 * sc); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - 5 * sc, y + 2 * sc); ctx.lineTo(x - 2.5 * sc, y + 4 * sc); ctx.lineTo(x, y + 2.8 * sc); ctx.lineTo(x + 2.5 * sc, y + 4 * sc); ctx.lineTo(x + 5 * sc, y + 2 * sc); ctx.lineTo(x, y + 5.5 * sc); ctx.closePath(); ctx.fill();
  }
  function drawSeasonDecor(c, t, night) {
    if (c.season === "october") {   // pumpkins sit on the stoops all month; more come out for Halloween
      // they sit on top of the big sign, like pumpkins on a stoop (or along the bottom if the sign is hidden)
      const el = document.getElementById("plaque"), r = el && !el.hidden ? el.getBoundingClientRect() : null;
      const sc = w < 600 ? 1 : 1.3, onSign = r && r.width > 0;
      const base = onSign ? r.top - 8 * sc : h - M - 16 * sc, x0 = onSign ? r.left : 0, x1 = onSign ? r.right : w;
      const spots = [[0.05, 1], [0.1, 0.78], [0.94, 1.1], ...(c.halloween || c.md === 1101 ? [[0.5, 0.9], [0.88, 0.75], [0.3, 0.85]] : [])];
      spots.forEach(([fx, s2], i) => pumpkin(x0 + fx * (x1 - x0), base - (s2 - 1) * 7 * sc, sc * s2, night, t, i * 1.7));
    }
  }

  function drawSprites(now, night) {
    for (let i = sprites.length - 1; i >= 0; i--) {
      const s = sprites[i], p = (now - s.t0) / s.dur;
      if (p < 0) continue;
      if (p > 1) { sprites.splice(i, 1); continue; }
      ctx.save();
      if (s.kind === "star") {   // shooting star with a fading tail
        const len = 140, dx = Math.cos(s.a), dy = Math.sin(s.a), d = p * Math.max(w, h) * 0.45;
        const x = s.x + dx * d, y = s.y + dy * d;
        const g = ctx.createLinearGradient(x, y, x - dx * len, y - dy * len);
        g.addColorStop(0, `rgba(255,246,214,${1 - p})`); g.addColorStop(1, "rgba(255,246,214,0)");
        ctx.strokeStyle = g; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - dx * len, y - dy * len); ctx.stroke();
      }
      if (s.kind === "plane") {   // the LaGuardia approach: a red blink and a white strobe crawling across
        const x = s.dir > 0 ? -20 + p * (w + 40) : w + 20 - p * (w + 40), y = s.y - p * 20;
        ctx.fillStyle = "rgba(220,225,235,0.55)"; ctx.fillRect(x - 1, y - 1, 3, 2);
        if (Math.floor(now * 1.2) % 2 === 0) { ctx.fillStyle = "#FF5A4E"; ctx.beginPath(); ctx.arc(x - s.dir * 6, y, 1.6, 0, 6.29); ctx.fill(); }
        if (Math.floor(now * 2.7) % 4 === 0) { ctx.fillStyle = "#FFFFFF"; ctx.beginPath(); ctx.arc(x + s.dir * 6, y, 1.8, 0, 6.29); ctx.fill(); }
      }
      if (s.kind === "pigeon") {   // a pigeon crossing, flapping
        const x = s.dir > 0 ? -30 + p * (w + 60) : w + 30 - p * (w + 60), y = s.y + Math.sin(now * 3) * 6, k = 7 * s.s;
        const flap = Math.sin(now * 14) * k * 0.9;
        ctx.fillStyle = night ? "#3A4256" : "#5E6470";
        ctx.beginPath(); ctx.ellipse(x, y, k * 1.3, k * 0.55, 0, 0, 6.29); ctx.fill();
        ctx.beginPath(); ctx.arc(x + s.dir * k * 1.3, y - k * 0.3, k * 0.42, 0, 6.29); ctx.fill();
        ctx.beginPath(); ctx.moveTo(x - k * 0.5, y); ctx.lineTo(x - s.dir * k * 0.2, y - flap - k * 0.3); ctx.lineTo(x + k * 0.6, y); ctx.fill();
        ctx.fillStyle = "#6FA58E"; ctx.beginPath(); ctx.arc(x + s.dir * k * 1.05, y - k * 0.05, k * 0.22, 0, 6.29); ctx.fill();   // the green neck sheen
      }
      if (s.kind === "steam") {   // steam from a manhole; sometimes a striped Con Ed stack
        const base = h + 4;
        if (s.stack) {
          const sx = s.x - 9, top = base - 46;
          for (let b = 0; b < 6; b++) { ctx.fillStyle = b % 2 ? "#F4EFE3" : "#E8732F"; ctx.fillRect(sx, top + b * 8, 18, 8); }
        }
        for (let j = 0; j < 9; j++) {
          const q = (p * 1.4 + j / 9) % 1, r = 10 + q * 46, y = base - (s.stack ? 50 : 4) - q * h * 0.35;
          ctx.fillStyle = `rgba(245,245,248,${0.28 * (1 - q) * Math.min(1, (1 - p) * 3)})`;
          ctx.beginPath(); ctx.arc(s.x + Math.sin(now + j) * 14 * q, y, r, 0, 6.29); ctx.fill();
        }
      }
      if (s.kind === "leaf") {   // autumn: a leaf tumbling down
        const y = -20 + p * (h + 40), x = s.x + Math.sin(now * 1.3 + s.spin * 3) * 40;
        ctx.translate(x, y); ctx.rotate(now * s.spin);
        ctx.fillStyle = ["#B5532B", "#C9952C", "#8E3A26"][s.hue];
        ctx.beginPath(); ctx.ellipse(0, 0, 7 * s.s, 3.6 * s.s, 0, 0, 6.29); ctx.fill();
        ctx.strokeStyle = "rgba(60,30,10,0.5)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-7 * s.s, 0); ctx.lineTo(7 * s.s, 0); ctx.stroke();
      }
      if (s.kind === "ghost") {   // a little sheet ghost, rising and wobbling, fading in and out
        const x = s.x + Math.sin(now * 1.4) * 18, y = s.y - p * h * 0.35, a = Math.min(1, p * 5, (1 - p) * 5) * 0.8;
        ctx.globalAlpha = a; ctx.fillStyle = "#F4F1EA";
        ctx.beginPath(); ctx.arc(x, y, 9, Math.PI, 0); ctx.lineTo(x + 9, y + 12);
        for (let k = 0; k < 4; k++) ctx.lineTo(x + 9 - (k + 0.5) * 4.5, y + 12 + (k % 2 ? 3 : -2) + Math.sin(now * 6 + k) * 1.2);
        ctx.lineTo(x - 9, y + 12); ctx.closePath(); ctx.fill();
        ctx.fillStyle = "#1B1C1A"; ctx.beginPath(); ctx.ellipse(x - 3, y - 1, 1.4, 2, 0, 0, 6.29); ctx.ellipse(x + 3, y - 1, 1.4, 2, 0, 0, 6.29); ctx.fill();
        ctx.beginPath(); ctx.ellipse(x, y + 4, 1.4, 1.8, 0, 0, 6.29); ctx.fill();
      }
      if (s.kind === "marcher" || s.kind === "turkey") {   // marchers and the turkey walk the little track, upright
        const P = perimLen(), q = perimPoint(((s.start + s.dir * p * s.dist) % P + P) % P);
        ctx.globalAlpha = Math.min(1, p * 8, (1 - p) * 8); ctx.translate(q.x, q.y);
        const step = Math.sin(now * 7) * 2.4, ink = night ? "#E6DCC6" : "#2B2A2E";
        if (s.kind === "turkey") {
          ctx.scale(s.dir, 1); const bob = Math.abs(Math.sin(now * 5)) * 1.2;
          ["#8E3A26", "#C9952C", "#B5532B", "#D9B24A", "#8E3A26"].forEach((c, k) => { ctx.fillStyle = c; ctx.save(); ctx.translate(-4, -10); ctx.rotate(-1.2 + k * 0.42); ctx.beginPath(); ctx.ellipse(0, -7, 2.6, 7, 0, 0, 6.29); ctx.fill(); ctx.restore(); });   // the tail fan
          ctx.fillStyle = "#5C3A22"; ctx.beginPath(); ctx.ellipse(0, -8, 6, 5, 0, 0, 6.29); ctx.fill();
          ctx.beginPath(); ctx.ellipse(4, -14 + bob, 2.2, 3.6, 0.3, 0, 6.29); ctx.fill();
          ctx.fillStyle = "#C0392B"; ctx.beginPath(); ctx.ellipse(5.4, -12 + bob, 0.9, 1.8, 0, 0, 6.29); ctx.fill();   // wattle
          ctx.fillStyle = "#E8A33A"; ctx.beginPath(); ctx.moveTo(6, -16 + bob); ctx.lineTo(8.5, -15 + bob); ctx.lineTo(6, -14.4 + bob); ctx.fill();
          ctx.fillStyle = "#1B1C1A"; ctx.fillRect(4.4, -16.4 + bob, 1, 1);
          ctx.strokeStyle = "#C98A3A"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-1, -4); ctx.lineTo(-1 + step * 0.6, 0); ctx.moveTo(1.5, -4); ctx.lineTo(1.5 - step * 0.6, 0); ctx.stroke();
        } else {
          ctx.strokeStyle = ink; ctx.lineWidth = 1.6; ctx.lineCap = "round";
          ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(step, 0); ctx.moveTo(0, -6); ctx.lineTo(-step, 0); ctx.stroke();
          if (s.costume === "ghost") { ctx.fillStyle = "#F4F1EA"; ctx.beginPath(); ctx.arc(0, -11, 4, Math.PI, 0); ctx.lineTo(4, -4); ctx.lineTo(-4, -4); ctx.closePath(); ctx.fill();
            ctx.fillStyle = "#1B1C1A"; ctx.fillRect(-2, -12, 1, 1.4); ctx.fillRect(1, -12, 1, 1.4); }
          else {
            ctx.fillStyle = s.shirt; ctx.fillRect(-2, -12, 4, 6);
            ctx.beginPath(); ctx.moveTo(1, -11); ctx.lineTo(3, -14); ctx.stroke();   // arm up, holding the pole
            if (s.costume === "pumpkin") { ctx.fillStyle = "#E8792A"; ctx.beginPath(); ctx.ellipse(0, -15, 3.4, 3, 0, 0, 6.29); ctx.fill(); ctx.fillStyle = "#4E6B2E"; ctx.fillRect(-0.5, -18.6, 1, 1.6); }
            else { ctx.fillStyle = "#C99A6B"; ctx.beginPath(); ctx.arc(0, -14.5, 2.4, 0, 6.29); ctx.fill(); }
            if (s.costume === "witch") { ctx.fillStyle = "#1B1C1A"; ctx.fillRect(-4, -16.5, 8, 1.2); ctx.beginPath(); ctx.moveTo(-2.4, -16.5); ctx.lineTo(1.5, -23); ctx.lineTo(2.4, -16.5); ctx.fill(); }
            if (s.flag) flag(3, -24, FLAGS[s.flag], now * 6 + s.t0);
          }
        }
      }
      if (s.kind === "rat" || s.kind === "jogger") {   // things that travel along the little track
        const P = perimLen(), q = perimPoint(((s.start + s.dir * p * s.dist) % P + P) % P);
        const fade = Math.min(1, p * 8, (1 - p) * 8);
        ctx.globalAlpha = fade; ctx.translate(q.x, q.y);
        if (s.kind === "rat") {   // a rat hauling a whole slice
          ctx.rotate(q.a + (s.dir < 0 ? Math.PI : 0));
          ctx.fillStyle = night ? "#5A5E68" : "#5C5A57";
          ctx.beginPath(); ctx.ellipse(0, -2, 6, 3.2, 0, 0, 6.29); ctx.fill();
          ctx.beginPath(); ctx.arc(6, -3, 2.4, 0, 6.29); ctx.fill();
          ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-6, -2); ctx.quadraticCurveTo(-11, -6 + Math.sin(now * 8) * 2, -14, -3); ctx.stroke();
          ctx.fillStyle = "#F2C14E"; ctx.beginPath(); ctx.moveTo(8, -7); ctx.lineTo(20, -1); ctx.lineTo(8, 4); ctx.closePath(); ctx.fill();   // the slice
          ctx.fillStyle = "#C0492F"; [[11, -2], [14, 0], [11, 1.5]].forEach(([a, b]) => { ctx.beginPath(); ctx.arc(a, b, 1.1, 0, 6.29); ctx.fill(); });
          ctx.fillStyle = "#B57B3A"; ctx.fillRect(7, -7, 2, 11);   // crust
        } else {   // a jogger, upright, legs going
          const step = Math.sin(now * 12) * 3;
          ctx.strokeStyle = night ? "#E6DCC6" : "#2B2A2E"; ctx.lineWidth = 1.6; ctx.lineCap = "round";
          ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(step, 0); ctx.moveTo(0, -6); ctx.lineTo(-step, 0); ctx.stroke();
          ctx.fillStyle = s.shirt; ctx.fillRect(-2, -12, 4, 6);
          if (s.bib) { ctx.fillStyle = "#FFFFFF"; ctx.fillRect(-1.5, -10.5, 3, 2.5); }
          ctx.beginPath(); ctx.moveTo(-1, -11); ctx.lineTo(-1 - step * 0.8, -7); ctx.moveTo(1, -11); ctx.lineTo(1 + step * 0.8, -7); ctx.stroke();
          ctx.fillStyle = "#C99A6B"; ctx.beginPath(); ctx.arc(0, -14.5, 2.4, 0, 6.29); ctx.fill();
        }
      }
      if (s.kind === "balloon") {   // a parade balloon drifting over, with its handlers' lines
        const x = -80 + p * (w + 160), y = s.y + Math.sin(now * 0.6) * 8;
        ctx.strokeStyle = "rgba(60,60,70,0.4)"; ctx.lineWidth = 1;
        for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(x + k * 8, y + 24); ctx.lineTo(x + k * 18, y + 120); ctx.stroke(); }
        ctx.fillStyle = "#E8732F"; ctx.beginPath(); ctx.ellipse(x, y, 34, 26, 0, 0, 6.29); ctx.fill();
        ctx.fillStyle = "#F2C14E"; ctx.beginPath(); ctx.ellipse(x + 26, y - 18, 14, 13, 0, 0, 6.29); ctx.fill();
        ctx.fillStyle = "#1B1C1A"; ctx.beginPath(); ctx.arc(x + 30, y - 21, 2.2, 0, 6.29); ctx.fill();
        ["#C0492F", "#D9B24A", "#2F8F6B", "#24427A"].forEach((c, k) => { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x - 30 - k * 3, y - 14 + k * 8, 14, 6, -0.5 + k * 0.3, 0, 6.29); ctx.fill(); });
      }
      if (s.kind === "cat") {   // peeks in from the side, blinks, slips away
        const k = Math.sin(Math.min(1, p * 1.1) * Math.PI), peek = 16 * k, x = s.side ? w - peek + 4 : peek - 4;
        ctx.translate(x, s.y); ctx.scale(s.side ? -1 : 1, 1);
        ctx.fillStyle = "#D98C3A";
        ctx.beginPath(); ctx.arc(-6, 0, 9, 0, 6.29); ctx.fill();
        ctx.beginPath(); ctx.moveTo(-12, -5); ctx.lineTo(-9, -15); ctx.lineTo(-4, -8); ctx.fill();
        ctx.beginPath(); ctx.moveTo(-6, -8); ctx.lineTo(0, -15); ctx.lineTo(1, -5); ctx.fill();
        const blink = (now * 0.7) % 3 < 0.15;
        ctx.fillStyle = "#1B1C1A";
        if (blink) { ctx.fillRect(-8, -1, 3, 1); ctx.fillRect(-2, -1, 3, 1); }
        else { ctx.beginPath(); ctx.arc(-6.5, -1, 1.3, 0, 6.29); ctx.arc(-0.5, -1, 1.3, 0, 6.29); ctx.fill(); }
        ctx.fillStyle = "#F4B6A8"; ctx.beginPath(); ctx.arc(-3.5, 2.5, 1, 0, 6.29); ctx.fill();
      }
      if (s.kind === "bat") {   // Halloween week
        const x = -20 + p * (w + 40), y = s.y + Math.sin(now * 5 + s.t0) * 10, f = Math.sin(now * 18) * 6;
        ctx.fillStyle = "#11141C";
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 10, y - f); ctx.lineTo(x - 5, y + 2); ctx.lineTo(x, y + 4); ctx.lineTo(x + 5, y + 2); ctx.lineTo(x + 10, y - f); ctx.closePath(); ctx.fill();
      }
      if (s.kind === "burst") {   // fireworks
        const r = 10 + p * 70;
        for (let j = 0; j < 22; j++) {
          const a = j / 22 * 6.283, px2 = s.x + Math.cos(a) * r, py2 = s.y + Math.sin(a) * r + p * p * 30;
          ctx.fillStyle = s.col; ctx.globalAlpha = 1 - p; ctx.beginPath(); ctx.arc(px2, py2, 2, 0, 6.29); ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  // the track around the screen: a rounded rectangle just inside the edge
  const M = 7, RAD = 20;
  function perimLen() { return 2 * (w - 2 * M - 2 * RAD) + 2 * (h - 2 * M - 2 * RAD) + 2 * Math.PI * RAD; }
  function perimPoint(d) {   // walk clockwise from the top-left, after the corner
    const W2 = w - 2 * M - 2 * RAD, H2 = h - 2 * M - 2 * RAD, Q = Math.PI * RAD / 2;
    const segs = [
      [W2, t => ({ x: M + RAD + t, y: M, a: 0 })],
      [Q, t => { const th = -Math.PI / 2 + t / RAD; return { x: w - M - RAD + Math.cos(th) * RAD, y: M + RAD + Math.sin(th) * RAD, a: th + Math.PI / 2 }; }],
      [H2, t => ({ x: w - M, y: M + RAD + t, a: Math.PI / 2 })],
      [Q, t => { const th = t / RAD; return { x: w - M - RAD + Math.cos(th) * RAD, y: h - M - RAD + Math.sin(th) * RAD, a: th + Math.PI / 2 }; }],
      [W2, t => ({ x: w - M - RAD - t, y: h - M, a: Math.PI })],
      [Q, t => { const th = Math.PI / 2 + t / RAD; return { x: M + RAD + Math.cos(th) * RAD, y: h - M - RAD + Math.sin(th) * RAD, a: th + Math.PI / 2 }; }],
      [H2, t => ({ x: M, y: h - M - RAD - t, a: -Math.PI / 2 })],
      [Q, t => { const th = Math.PI + t / RAD; return { x: M + RAD + Math.cos(th) * RAD, y: M + RAD + Math.sin(th) * RAD, a: th + Math.PI / 2 }; }],
    ];
    for (const [len, f] of segs) { if (d <= len) return f(d); d -= len; }
    return segs[0][1](0);
  }
  function drawTrack(night) {   // faint rail with ties, always there, like a model railroad around the room
    const P = perimLen();
    ctx.fillStyle = night ? "rgba(233,200,106,0.16)" : "rgba(60,64,72,0.13)";
    for (let d = 0; d < P; d += 7) { const q = perimPoint(d); ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.a); ctx.fillRect(-1, -4, 2, 8); ctx.restore(); }
  }

  // two little trains that always run: an L one way, an M the other, passing now and then
  const TRAINS = [
    { dir: 1,  speed: 38, offset: 0,   stripe: "#8A8D93", dot: "#A7A9AC" },   // L
    { dir: -1, speed: 31, offset: 0.5, stripe: "#FF6319", dot: "#FF6319" },   // M
  ];
  let pride = false;
  function drawCar(q, flip, stripe, dot, front, night) {
    ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.a + (flip ? Math.PI : 0));
    ctx.fillStyle = night ? "#C9CCD2" : "#A9ADB3";
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-11, -4, 22, 8, 2.5) : ctx.rect(-11, -4, 22, 8); ctx.fill();
    ctx.fillStyle = night ? "rgba(255,222,150,0.95)" : "rgba(40,48,60,0.65)";
    for (let wx = -8; wx < 8; wx += 5) ctx.fillRect(wx, -2, 3, 2.4);
    if (pride) RAINBOW.forEach((c, k) => { ctx.fillStyle = c; ctx.fillRect(-11 + k * 22 / 6, 1.6, 22 / 6 + 0.1, 2); });   // June: rainbow stripe
    else { ctx.fillStyle = stripe; ctx.fillRect(-11, 2, 22, 1.2); }
    if (st.wx && st.wx.kind === "snow") { ctx.fillStyle = "#FFFFFF"; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-11, -6, 22, 3, 1.5) : ctx.rect(-11, -6, 22, 3); ctx.fill(); }
    if (front) { ctx.fillStyle = dot; ctx.beginPath(); ctx.arc(9, -0.5, 2.2, 0, 6.29); ctx.fill();
      if (night) { ctx.fillStyle = "rgba(255,240,200,0.9)"; ctx.fillRect(10.5, -3, 1, 6); } }   // headlight at night
    ctx.restore();
  }
  function drawTrains(t, night) {
    const P = perimLen();
    TRAINS.forEach(tr => {
      const head = ((tr.offset * P + tr.dir * t * tr.speed) % P + P) % P;
      for (let car = 0; car < 3; car++) {
        const q = perimPoint(((head - tr.dir * car * 25) % P + P) % P);
        drawCar(q, tr.dir < 0, tr.stripe, tr.dot, car === 0, night);
      }
    });
  }

  // warm nights: fireflies drifting low on the page
  const flies = Array.from({ length: 14 }, (_, i) => ({ x: R(i + 9000), y: 0.55 + R(i + 9100) * 0.4, p: R(i + 9200) * 6.28 }));
  function drawFireflies(t) {
    flies.forEach(f => {
      const x = (f.x + Math.sin(t * 0.3 + f.p) * 0.03) * w, y = (f.y + Math.cos(t * 0.25 + f.p) * 0.03) * h;
      const a = Math.max(0, Math.sin(t * 1.6 + f.p * 3));
      const g = ctx.createRadialGradient(x, y, 0, x, y, 10);
      g.addColorStop(0, `rgba(230,255,140,${0.8 * a})`); g.addColorStop(1, "rgba(230,255,140,0)");
      ctx.fillStyle = g; ctx.fillRect(x - 10, y - 10, 20, 20);
    });
  }

  function frame(ts) {
    raf = reduce ? 0 : requestAnimationFrame(frame);
    if (ts - last < 33) return;   // ~30fps is plenty
    last = ts;
    const t = ts / 1000, now = new Date();
    const { phase } = phaseNow(now);
    const wx = st.wx || { kind: "clear", cloud: 0 };
    const night = phase === "night";
    ctx.clearRect(0, 0, w, h);
    moonSpot = null;

    // time of day
    // night: the Grand Central ceiling. Deep teal, gold stars, faint constellation lines.
    if (night) {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "rgba(18,58,60,0.92)"); g.addColorStop(1, "rgba(12,38,42,0.92)");
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }
    else {
      // daytime gets a real sky so the frosted glass has something to frost
      const gray = ["cloudy", "rain", "storm", "snow", "fog"].includes(wx.kind);
      const SKY = {
        day:    gray ? ["#AAB4BF", "#C9CED3", "#E4E2DC"] : ["#7FB8E0", "#B9DAEC", "#F1ECE2"],
        golden: gray ? ["#B9B3B0", "#D6CBC0", "#EDE4D8"] : ["#8FB3D9", "#F2C79A", "#F7E3C6"],
        dusk:   ["#4E3F78", "#B97F97", "#F0B98E"],
      }[phase];
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, SKY[0]); g.addColorStop(0.55, SKY[1]); g.addColorStop(1, SKY[2]);
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }

    // overcast dims the day
    const gray = wx.kind === "cloudy" || wx.kind === "rain" || wx.kind === "storm" || wx.kind === "snow" || wx.kind === "fog";
    if (gray && !night) { ctx.fillStyle = "rgba(110,118,130,0.22)"; ctx.fillRect(0, 0, w, h); }

    // sun or stars + moon
    const clearish = wx.kind === "clear" || wx.kind === "partly";
    if (!night && clearish) {
      const sx = w * 0.88, sy = phase === "day" ? 40 : h * 0.18;
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, Math.max(w, h) * 0.55);
      g.addColorStop(0, phase === "day" ? "rgba(255,236,170,0.55)" : "rgba(255,180,110,0.55)");
      g.addColorStop(1, "rgba(255,230,170,0)");
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.save(); ctx.translate(sx, sy); ctx.rotate(t * 0.03);
      ctx.fillStyle = "rgba(255,225,150,0.10)";
      for (let i = 0; i < 12; i++) { ctx.rotate(Math.PI / 6); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-30, Math.max(w, h)); ctx.lineTo(30, Math.max(w, h)); ctx.fill(); }
      ctx.restore();
    }
    if (night && wx.kind !== "fog" && wx.kind !== "cloudy" && wx.kind !== "rain" && wx.kind !== "storm" && wx.kind !== "snow") {
      ctx.strokeStyle = "rgba(233,200,106,0.22)"; ctx.lineWidth = 1;
      CONSTELLATIONS.forEach(c => { ctx.beginPath(); c.forEach(([x, y], i) => i ? ctx.lineTo(x * w, y * h) : ctx.moveTo(x * w, y * h)); ctx.stroke(); });
      CONSTELLATIONS.flat().forEach(([x, y], i) => sparkle(x * w, y * h, 2.2 + (i % 3), 0.55 + 0.4 * (Math.sin(t * 1.1 + i) + 1) / 2));
      stars.forEach(s => { ctx.fillStyle = `rgba(233,200,106,${0.2 + 0.55 * (Math.sin(t * 1.4 + s.p) + 1) / 2 * s.s})`; ctx.fillRect(s.x * w, s.y * h, s.s > 0.8 ? 2 : 1.3, s.s > 0.8 ? 2 : 1.3); });
      if (window.SunCalc) {
        const mp = SunCalc.getMoonPosition(now, st.lat, st.lon);
        if (mp.altitude > 0) {
          const { fraction, phase: mph } = SunCalc.getMoonIllumination(now);
          // on phones the moon sits lower, where it glows through the glass panels
          const narrow = w < 600, mx = narrow ? w * 0.74 : w * 0.8, my = narrow ? h * 0.56 : h * 0.12, r = narrow ? 18 : 18;
          const g = ctx.createRadialGradient(mx, my, 0, mx, my, 140);
          g.addColorStop(0, "rgba(244,235,208,0.22)"); g.addColorStop(1, "rgba(244,235,208,0)");
          ctx.fillStyle = g; ctx.fillRect(mx - 140, my - 140, 280, 280);
          // lit part only: draw the disc on a scratch canvas, cut the shadow out, stamp it
          const mc = moonCanvas || (moonCanvas = document.createElement("canvas"));
          mc.width = mc.height = r * 2 + 2;
          const m = mc.getContext("2d");
          m.fillStyle = "#F4EBD0"; m.beginPath(); m.arc(r + 1, r + 1, r, 0, 6.29); m.fill();
          m.globalCompositeOperation = "destination-out";
          m.beginPath(); m.arc(r + 1 + (mph < 0.5 ? -1 : 1) * 2 * r * fraction, r + 1, r, 0, 6.29); m.fill();
          ctx.drawImage(mc, mx - r - 1, my - r - 1);
          moonSpot = { x: mx, y: my, r };
        }
      }
    }

    // clouds
    const nClouds = wx.kind === "clear" ? 0 : wx.kind === "partly" ? 4 : 9;
    clouds.slice(0, nClouds).forEach(c => {
      const x = ((c.x + t * c.v * 0.2) % 1.4 - 0.2) * w, y = c.y * h;
      cloud(x, y, c.s * Math.max(0.8, w / 1200),
        night ? "rgba(70,78,108,0.55)" : gray ? "rgba(200,205,214,0.60)" : "rgba(255,255,255,0.70)");
    });

    // fog
    if (wx.kind === "fog") for (let i = 0; i < 6; i++) {
      const y = h * (0.15 + i * 0.15) + Math.sin(t * 0.2 + i) * 20;
      const g = ctx.createLinearGradient(0, y - 60, 0, y + 60);
      g.addColorStop(0, "rgba(230,232,236,0)"); g.addColorStop(0.5, `rgba(230,232,236,${night ? 0.18 : 0.45})`); g.addColorStop(1, "rgba(230,232,236,0)");
      ctx.fillStyle = g; ctx.fillRect(0, y - 60, w, 120);
    }

    // rain / storm
    if (wx.kind === "rain" || wx.kind === "storm") {
      const n = wx.heavy || wx.kind === "storm" ? 260 : 140;
      ctx.strokeStyle = night ? "rgba(175,200,235,0.45)" : "rgba(70,95,140,0.38)"; ctx.lineWidth = 1.3;
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const d = drops[i], y = ((d.y + t * d.v * 1.6) % 1.1 - 0.05) * h, x = ((d.x - y / h * 0.18 + 1) % 1) * w;
        ctx.moveTo(x, y); ctx.lineTo(x - 5 * d.l, y + 22 * d.l);
      }
      ctx.stroke();
      if (wx.kind === "storm") {
        if (t > nextFlash) { flash = 1; nextFlash = t + 5 + Math.random() * 9; }
        if (flash > 0) { ctx.fillStyle = `rgba(235,240,255,${flash * 0.55})`; ctx.fillRect(0, 0, w, h); flash -= 0.08; }
      }
    }

    // snow
    if (wx.kind === "snow") {
      ctx.fillStyle = night ? "rgba(240,244,255,0.85)" : "rgba(255,255,255,0.95)";
      for (let i = 0; i < (wx.heavy ? 220 : 120); i++) {
        const d = drops[i], y = ((d.y + t * d.v * 0.12) % 1.05) * h, x = ((d.x + Math.sin(t * 0.8 + i) * 0.01 + 1) % 1) * w;
        ctx.beginPath(); ctx.arc(x, y, 1.5 + d.l * 1.8, 0, 6.29); ctx.fill();
      }
    }

    // the little things
    const sp = special(nyDate());
    pride = sp.season === "pride";
    const ctxInfo = { ...sp, night, phase, kind: wx.kind, clear: !["cloudy", "rain", "storm", "snow", "fog"].includes(wx.kind), cold: !!wx.cold, md: md(nyDate()) };
    if (!reduce) schedule(ctxInfo, t);
    if (night && (wx.feels ?? 0) >= 65 && ctxInfo.clear) drawFireflies(t);
    // cold: frost creeping up from the bottom corners. hot: warm haze rising from below.
    // Both sit under the track and trains, and stay off the top edge so it stays crisp.
    if (wx.cold) [[0, h], [w, h]].forEach(([x, y]) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, Math.max(w, h) * 0.38);
      g.addColorStop(0, "rgba(205,228,255,0.45)"); g.addColorStop(1, "rgba(205,228,255,0)");
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    });
    if (wx.hot) {
      const g = ctx.createLinearGradient(0, h, 0, h * 0.4);
      g.addColorStop(0, `rgba(255,120,50,${0.16 + Math.sin(t * 0.7) * 0.04})`); g.addColorStop(1, "rgba(255,170,80,0)");
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }

    drawTrack(night);
    drawSeasonDecor(ctxInfo, t, night);
    drawTrains(t, night);
    drawSprites(t, night);
  }

  return {
    mount(canvas) {
      cv = canvas; ctx = cv.getContext("2d"); resize();
      addEventListener("resize", resize);
      cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
    },
    unmount() { cancelAnimationFrame(raf); raf = 0; if (ctx) ctx.clearRect(0, 0, w, h); },
    trigger(kind) { if (ctx) spawn(kind, { prideMarch: true }); },
    moonHit(x, y) { return !!moonSpot && Math.hypot(x - moonSpot.x, y - moonSpot.y) <= moonSpot.r + 14; },
    set(s) { st = { ...st, ...s }; if (reduce && ctx) { last = 0; frame(performance.now()); } },
    isNight() { return phaseNow(new Date()).phase === "night"; },
  };
})();
