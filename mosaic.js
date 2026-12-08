// Mosaic: the tile band up top, the station-tablet border around the countdown,
// the mosaic train lines, and the little colored station-name markers.

// Seeded randomness so the same tiles come out the same way every load.
const rnd = i => { const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };
function shade(hex, f) {   // f > 0 lighter, < 0 darker
  const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255];
  return "#" + c.map(v => Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f)).toString(16).padStart(2, "0")).join("");
}
const tone = (c, i, k = 0.1) => shade(c, (rnd(i) - 0.5) * k);

// Palette after the old IRT/BMT walls: brick, ochre, sage, navy on cream.
const TILE = { grout: "#CFC5B2", brick: "#9A3F2C", ochre: "#C08A2E", sage: "#6E8B6A", navy: "#24427A" };
const GOLD = { a: "#7E5E17", b: "#C9A23E", h: "#FFF0B3" }, TEAL = { a: "#0A3F42", b: "#157A78", h: "#8FE3DA" };
const jewelOf = c => ({ a: shade(c, -0.4), b: c, h: shade(c, 0.62) });
// A shimmering tile. Each glints on its own clock (3–5.5s) so they twinkle instead of flashing together.
const jewel = (w, j, seed, extra = "") =>
  `<i class="jw" style="width:${w}px;${extra}--a:${j.a};--b:${j.b};--h:${j.h};--t:${(3 + rnd(seed) * 2.5).toFixed(1)}s;--d:${(rnd(seed * 3 + 1) * -6).toFixed(2)}s"></i>`;

// Top band: three courses. Brick; an ochre/sage checker with the odd gold or teal jewel; navy.
// The header: a faience cornice like the ones along the 1904 station ceilings. A row of cream eggs
// with brass darts between them, a bead-and-reel molding below, and a glint that runs along the brass.
const svgURL = svg => `url('data:image/svg+xml,${encodeURIComponent(svg)}')`;
const EGGS = svgURL(`<svg xmlns="http://www.w3.org/2000/svg" width="22" height="16"><rect width="22" height="16" fill="#4A7556"/>
  <ellipse cx="11" cy="7.4" rx="6.6" ry="6.4" fill="#2F5440"/><ellipse cx="11" cy="7" rx="5.2" ry="5.3" fill="#F3EAD6"/>
  <ellipse cx="9.4" cy="5.2" rx="2" ry="1.6" fill="#FFFFFF" opacity="0.55"/>
  <path d="M0 1 L1.6 6 L0 14 Z M22 1 L20.4 6 L22 14 Z" fill="#C9A24A"/></svg>`);
const BEADS = svgURL(`<svg xmlns="http://www.w3.org/2000/svg" width="11" height="6"><rect width="11" height="6" fill="#4A7556"/>
  <ellipse cx="3.6" cy="3" rx="2.6" ry="2.2" fill="#C9A24A"/><ellipse cx="3" cy="2.2" rx="0.9" ry="0.7" fill="#FFF3C4"/>
  <rect x="7.8" y="2" width="1.8" height="2" rx="0.6" fill="#C9A24A"/></svg>`);
function buildBand(el) {
  el.innerHTML = `<div class="cornice"><i class="fillet"></i><i class="eggs" style="background-image:${EGGS}"></i><i class="beads" style="background-image:${BEADS}"></i></div>`;
}

// The countdown box as a glazed faience tablet: a matte green frame (Grueby's famous glaze), a brass fillet,
// terracotta corner blocks with little cream flowers, and a cream field laid in 3x6 tile.
// At night the field stays lit, warm, like a station under brass chandeliers.
function paintPlaque(cv, dark) {
  if (!cv || !cv.parentElement.offsetWidth) return;
  const W = cv.parentElement.offsetWidth, H = cv.parentElement.offsetHeight, dpr = Math.min(3, devicePixelRatio || 1);
  cv.width = W * dpr; cv.height = H * dpr;
  const c = cv.getContext("2d"); c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const F = W < 480 ? 11 : 14, K = F + 6;
  // frame: matte green with a soft glaze pooling toward the bottom
  let g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#5C8A67"); g.addColorStop(1, "#3E6A4D");
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.fillStyle = "rgba(255,255,255,0.16)"; c.fillRect(0, 0, W, 1.5);                 // top lip catches light
  c.fillStyle = "rgba(0,0,0,0.18)"; c.fillRect(0, H - 1.5, W, 1.5);
  // brass fillet
  c.fillStyle = "#C9A24A"; c.fillRect(F - 2.5, F - 2.5, W - 2 * F + 5, H - 2 * F + 5);
  c.fillStyle = "#8E6B1E"; c.fillRect(F - 0.8, F - 0.8, W - 2 * F + 1.6, H - 2 * F + 1.6);
  // the field
  g = c.createLinearGradient(0, F, 0, H - F);
  g.addColorStop(0, dark ? "#F1E5C9" : "#FCF8EE"); g.addColorStop(1, dark ? "#E4D3AE" : "#F2E7D1");
  c.fillStyle = g; c.fillRect(F, F, W - 2 * F, H - 2 * F);
  // 3x6 tile in running bond, barely there
  c.save(); c.beginPath(); c.rect(F, F, W - 2 * F, H - 2 * F); c.clip();
  c.strokeStyle = dark ? "rgba(140,110,60,0.16)" : "rgba(150,130,95,0.14)"; c.lineWidth = 1; c.beginPath();
  const th = 16, tw = 32;
  for (let y = F, r = 0; y < H; y += th, r++) {
    c.moveTo(F, y + 0.5); c.lineTo(W - F, y + 0.5);
    for (let x = F + (r % 2 ? tw / 2 : 0); x < W; x += tw) { c.moveTo(x + 0.5, y); c.lineTo(x + 0.5, y + th); }
  }
  c.stroke();
  // a little gloss in the upper left, like light on glaze
  g = c.createRadialGradient(W * 0.2, F, 0, W * 0.2, F, W * 0.55);
  g.addColorStop(0, "rgba(255,255,255,0.55)"); g.addColorStop(1, "rgba(255,255,255,0)");
  c.fillStyle = g; c.fillRect(F, F, W - 2 * F, H - 2 * F);
  c.restore();
  // corner blocks: terracotta with a cream four-petal flower and a brass heart
  for (const [x, y] of [[0, 0], [W - K, 0], [0, H - K], [W - K, H - K]]) {
    c.fillStyle = "#A9533A"; c.fillRect(x, y, K, K);
    c.fillStyle = "rgba(255,255,255,0.18)"; c.fillRect(x, y, K, 1.2);
    const cx = x + K / 2, cy = y + K / 2, p = K * 0.27;
    c.fillStyle = "#F3EAD6";
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) { c.beginPath(); c.ellipse(cx + dx * p * 0.8, cy + dy * p * 0.8, dx ? p * 0.75 : p * 0.5, dy ? p * 0.75 : p * 0.5, 0, 0, 7); c.fill(); }
    c.fillStyle = "#D9B24A"; c.beginPath(); c.arc(cx, cy, p * 0.45, 0, 7); c.fill();
  }
}

// A train line laid in tesserae of its own color, with the odd jewel.
function mosaicRail(color, seed) {
  let out = "";
  for (let i = 0, x = 0; x < 1000; i++) {
    const w = 6 + Math.floor(rnd(seed * 97 + i) * 7), j = rnd(seed * 53 + i);
    out += j < 0.04 ? jewel(w, GOLD, seed * 131 + i)
         : j < 0.06 ? jewel(w, TEAL, seed * 137 + i)
         : j < 0.17 ? jewel(w, jewelOf(color), seed * 139 + i)
         : `<i style="width:${w}px;background:${shade(color, (rnd(seed * 31 + i) - 0.5) * 0.28)}"></i>`;
    x += w + 2;
  }
  return out;
}

// Each station and place gets its own two-color marker, like the different tablets in each station.
const TABLETS = {
  "Central Av": ["#7A2E2A", "#C08A2E"], "Myrtle Av–Broadway": ["#24427A", "#C08A2E"], "Jefferson St": ["#2F6B5E", "#7A2E2A"], "Morgan Av": ["#8A5A1E", "#24427A"],
  "Astor Place": ["#24427A", "#7A2E2A"], "Hell's Kitchen": ["#2F6B5E", "#C08A2E"], "West Village": ["#7A2E2A", "#2F6B5E"], "Avenue A": ["#8A5A1E", "#2F6B5E"], "Lexington": ["#24427A", "#C08A2E"],
  "Essex Crossing": ["#7A2E2A", "#C08A2E"], "Lower East Side": ["#24427A", "#C08A2E"], "Williamsburg": ["#2F6B5E", "#C08A2E"],
};
const tablet = name => { const [c, b] = TABLETS[name] || ["#2F6B5E", "#C08A2E"]; return `<span class="tablet" style="--tc:${c};--tb:${b}">${esc(name.toUpperCase())}</span>`; };
