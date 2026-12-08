// Mosaic: the tile-lettered station sign up top, the mosaic border and cream mosaic field of the countdown,
// the mosaic train lines, and tile-lettered name signs for every station and place.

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
// The header: a wall of mosaic. The home station's name in tile letters on a cream tablet in the middle,
// flanked by diamond panels (ochre lozenges ringed in brick, a gold tessera at each heart, on sage),
// all between courses of brick, ochre-and-sage, and navy. Redrawn to fit the width.
function buildBand(el, name = "Central Av") {
  const draw = () => {
    const Wpx = el.clientWidth || 360, s = Wpx < 480 ? 3.6 : 4.5;
    const cols = Math.floor(Wpx / s), rows = 15;
    const [tc, tb] = TABLETS[name] || ["#7A2E2A", "#C08A2E"];
    const sign = signCells(name, tc, tb, 1), sw = sign.length, sh = sign[0].length;   // 13 rows tall
    const sx = Math.floor((cols - sw) / 2), sy = 1;
    const cells = [];
    for (let x = 0; x < cols; x++) {
      const col = [];
      for (let y = 0; y < rows; y++) {
        const i = x * 977 + y * 13;
        let c;
        if (x >= sx && x < sx + sw && y >= sy && y < sy + sh) c = sign[x - sx][y - sy];
        else if (y === 0 || y === rows - 1) c = tone(TILE.brick, i, 0.14);
        else if (y === 1 || y === rows - 2) c = rnd(i) < 0.07 ? "#D9B24A" : tone((x % 2 ? TILE.ochre : TILE.sage), i, 0.14);
        else if (y === 2 || y === rows - 3) c = tone(TILE.navy, i, 0.14);
        else {
          // diamond panels, 9 wide, centered in the 9 rows between the courses
          const cx = ((x % 9) + 9) % 9 - 4, cy = y - 7, d = Math.abs(cx) + Math.abs(cy);
          c = d === 0 ? "#D9B24A" : d <= 2 ? tone(TILE.ochre, i, 0.14) : d === 3 ? tone(TILE.brick, i, 0.14) : tone(TILE.sage, i, 0.14);
        }
        col.push(c);
      }
      cells.push(col);
    }
    const cv = tessellate(cells, s, TILE.grout);
    cv.style.width = cols * s + "px"; cv.style.height = rows * s + "px";
    el.replaceChildren(cv);
  };
  draw();
  if (window.ResizeObserver) new ResizeObserver(() => { if (Math.abs((el.firstChild?.offsetWidth || 0) - el.clientWidth) > 8) draw(); }).observe(el);
}

// The countdown box: a station name tablet. Three courses of mosaic tile around the edge (brick, ochre and sage,
// navy) with gold-hearted rosettes in the corners, a brass fillet, and a cream glazed field laid in 3x6 tile.
// At night the field stays lit and warm, like a station under brass chandeliers.
function paintPlaque(cv, dark) {
  if (!cv || !cv.parentElement.offsetWidth) return;
  const W = cv.parentElement.offsetWidth, H = cv.parentElement.offsetHeight, dpr = Math.min(3, devicePixelRatio || 1);
  cv.width = W * dpr; cv.height = H * dpr;
  const c = cv.getContext("2d"); c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const T = W < 480 ? 7.5 : 9, G = 1.5, S = T + G;
  const cols = Math.floor((W - G) / S), rows = Math.floor((H - G) / S);
  const ox = (W - cols * S - G) / 2 + G, oy = (H - rows * S - G) / 2 + G;
  c.fillStyle = dark ? "#1A1712" : TILE.grout; c.fillRect(0, 0, W, H);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const ring = Math.min(x, y, cols - 1 - x, rows - 1 - y);
    if (ring > 2) continue;
    const corner = (x < 3 || x > cols - 4) && (y < 3 || y > rows - 4);
    let col;
    if (corner) {
      const cx = x < 3 ? 1 : cols - 2, cy = y < 3 ? 1 : rows - 2;
      col = x === cx && y === cy ? "#D9B24A" : (Math.abs(x - cx) + Math.abs(y - cy) === 1 ? TILE.brick : TILE.navy);
    } else col = ring === 0 ? TILE.brick : ring === 1 ? ((x + y) % 2 ? TILE.ochre : TILE.sage) : TILE.navy;
    c.fillStyle = tone(col, y * 997 + x, 0.12);
    c.fillRect(ox + x * S, oy + y * S, T, T);
    // a tiny gleam on the top edge of each tessera
    c.fillStyle = "rgba(255,255,255,0.14)"; c.fillRect(ox + x * S, oy + y * S, T, 1);
  }
  // the field inside the three courses
  const fx = ox + 3 * S - G, fy = oy + 3 * S - G, fw = (cols - 6) * S + G, fh = (rows - 6) * S + G;
  c.fillStyle = "#C9A24A"; c.fillRect(fx, fy, fw, fh);                                   // brass fillet
  c.fillStyle = "#8E6B1E"; c.fillRect(fx + 1.5, fy + 1.5, fw - 3, fh - 3);
  const ix = fx + 2.5, iy = fy + 2.5, iw = fw - 5, ih = fh - 5;
  // the field: small cream tesserae, hand-set, lit warm at night
  c.fillStyle = dark ? "#BFAF8E" : "#D9CDB4"; c.fillRect(ix, iy, iw, ih);
  const ts = W < 480 ? 5 : 6, tg = 0.9;
  c.save(); c.beginPath(); c.rect(ix, iy, iw, ih); c.clip();
  for (let y = iy, r = 0; y < iy + ih; y += ts, r++) for (let x = ix, q = 0; x < ix + iw; x += ts, q++) {
    const k = rnd(r * 733 + q * 17), base = CREAM[Math.floor(k * 4)];
    c.fillStyle = dark ? shade(base, -0.06) : base;
    const j = (rnd(r * 19 + q * 41) - 0.5) * 0.6;
    c.fillRect(x + tg / 2 + j, y + tg / 2 - j, ts - tg, ts - tg);
  }
  const g = c.createRadialGradient(W * 0.2, iy, 0, W * 0.2, iy, W * 0.6);
  g.addColorStop(0, "rgba(255,255,255,0.45)"); g.addColorStop(1, "rgba(255,255,255,0)");
  c.fillStyle = g; c.fillRect(ix, iy, iw, ih);
  c.restore();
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

// ---------- tile lettering ----------
// A 5x7 block alphabet, the way mosaic setters spelled station names out of square tesserae.
const GLYPHS = {
  A: "01110 10001 10001 11111 10001 10001 10001", B: "11110 10001 10001 11110 10001 10001 11110", C: "01111 10000 10000 10000 10000 10000 01111",
  D: "11110 10001 10001 10001 10001 10001 11110", E: "11111 10000 10000 11110 10000 10000 11111", F: "11111 10000 10000 11110 10000 10000 10000",
  G: "01111 10000 10000 10011 10001 10001 01111", H: "10001 10001 10001 11111 10001 10001 10001", I: "11111 00100 00100 00100 00100 00100 11111",
  J: "00111 00010 00010 00010 00010 10010 01100", K: "10001 10010 10100 11000 10100 10010 10001", L: "10000 10000 10000 10000 10000 10000 11111",
  M: "10001 11011 10101 10101 10001 10001 10001", N: "10001 11001 10101 10011 10001 10001 10001", O: "01110 10001 10001 10001 10001 10001 01110",
  P: "11110 10001 10001 11110 10000 10000 10000", Q: "01110 10001 10001 10001 10101 10010 01101", R: "11110 10001 10001 11110 10100 10010 10001",
  S: "01111 10000 10000 01110 00001 00001 11110", T: "11111 00100 00100 00100 00100 00100 00100", U: "10001 10001 10001 10001 10001 10001 01110",
  V: "10001 10001 10001 10001 01010 01010 00100", W: "10001 10001 10001 10101 10101 10101 01010", X: "10001 10001 01010 00100 01010 10001 10001",
  Y: "10001 10001 01010 00100 00100 00100 00100", Z: "11111 00001 00010 00100 01000 10000 11111",
  0: "01110 10001 10011 10101 11001 10001 01110", 1: "00100 01100 00100 00100 00100 00100 01110", 2: "01110 10001 00001 00010 00100 01000 11111",
  3: "11110 00001 00001 01110 00001 00001 11110", 4: "00010 00110 01010 10010 11111 00010 00010", 5: "11111 10000 11110 00001 00001 10001 01110",
  6: "00110 01000 10000 11110 10001 10001 01110", 7: "11111 00001 00010 00100 01000 01000 01000", 8: "01110 10001 10001 01110 10001 10001 01110",
  9: "01110 10001 10001 01111 00001 00010 01100",
  "-": "000 000 000 111 000 000 000", "–": "0000 0000 0000 1111 0000 0000 0000", "'": "1 1 0 0 0 0 0", ".": "0 0 0 0 0 0 1",
  "/": "00001 00010 00010 00100 01000 01000 10000", "&": "01100 10010 10100 01000 10101 10010 01101", " ": "000 000 000 000 000 000 000",
};
const glyph = ch => (GLYPHS[ch] || GLYPHS[" "]).split(" ");

// Lay out text as a grid of on/off tesserae: 7 rows, one blank column between letters.
// Bold doubles each vertical stroke, like the chunky lettering on the real signs.
function textGrid(text, bold = true) {
  const cols = [];
  [...text.toUpperCase()].forEach((ch, i) => {
    const g = glyph(ch), w = g[0].length;
    if (i) cols.push(Array(7).fill(0));
    for (let x = 0; x < w; x++) cols.push(g.map(r => r[x] === "1" || (bold && x > 0 && r[x - 1] === "1" && ch !== " ") ? 1 : 0));
    if (bold && ch !== " " && ch !== "'" && ch !== ".") cols.push(g.map(r => r[w - 1] === "1" ? 1 : 0));
  });
  return cols;   // cols[x][y]
}

// Draw tesserae into a canvas: cells is a 2-D array [x][y] of colors (or null for grout only).
function tessellate(cells, s, grout) {
  const W = cells.length, H = cells[0].length, dpr = Math.min(3, Math.max(2, devicePixelRatio || 1));
  const cv = document.createElement("canvas"); cv.width = Math.round(W * s * dpr); cv.height = Math.round(H * s * dpr);
  const c = cv.getContext("2d"), px = s * dpr, gap = Math.max(1, px * 0.16);
  c.fillStyle = grout; c.fillRect(0, 0, cv.width, cv.height);
  for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) {
    const col = cells[x][y]; if (!col) continue;
    const jit = (rnd(x * 31 + y * 17) - 0.5) * gap * 0.5;   // hand-set: never perfectly aligned
    c.fillStyle = col; c.fillRect(x * px + gap / 2 + jit, y * px + gap / 2 - jit, px - gap, px - gap);
    c.fillStyle = "rgba(255,255,255,0.13)"; c.fillRect(x * px + gap / 2 + jit, y * px + gap / 2 - jit, px - gap, Math.max(1, (px - gap) * 0.22));
  }
  return cv;
}

// A station-name sign in tile: lettered in the station's color on cream tesserae, inside a border
// of its color and a checker of its accent, with gold tesserae at the inner corners.
const CREAM = ["#F3EAD6", "#EFE3CB", "#F6EEDD", "#EBDDC2"];
function signCells(text, tc, tb, pad = 1) {
  const t = textGrid(text), B = 2 + pad, W = t.length + B * 2, H = 7 + B * 2, cells = [];
  for (let x = 0; x < W; x++) {
    const col = [];
    for (let y = 0; y < H; y++) {
      const ring = Math.min(x, y, W - 1 - x, H - 1 - y), i = x * 131 + y * 7;
      let c;
      if (ring === 0) c = tone(tc, i, 0.16);
      else if (ring === 1) c = ((x + y) % 2 ? tone(tb, i, 0.16) : CREAM[(x + y) % 4]);
      else {
        const tx = x - B, ty = y - B, on = tx >= 0 && tx < t.length && ty >= 0 && ty < 7 && t[tx][ty];
        c = on ? tone(tc, i, 0.18) : CREAM[Math.floor(rnd(i) * 4)];
      }
      if (ring === 1 && (x === 1 || x === W - 2) && (y === 1 || y === H - 2)) c = "#D9B24A";
      col.push(c);
    }
    cells.push(col);
  }
  return cells;
}

const tabletCache = new Map();
const TABLETS = {
  "Central Av": ["#7A2E2A", "#C08A2E"], "Myrtle Av–Broadway": ["#24427A", "#C08A2E"], "Jefferson St": ["#2F6B5E", "#7A2E2A"], "Morgan Av": ["#8A5A1E", "#24427A"],
  "Astor Place": ["#24427A", "#7A2E2A"], "Hell's Kitchen": ["#2F6B5E", "#C08A2E"], "West Village": ["#7A2E2A", "#2F6B5E"], "Avenue A": ["#8A5A1E", "#2F6B5E"], "Lexington": ["#24427A", "#C08A2E"],
  "Essex Crossing": ["#7A2E2A", "#C08A2E"], "Lower East Side": ["#24427A", "#C08A2E"], "Williamsburg": ["#2F6B5E", "#C08A2E"], "Times Square": ["#7A2E2A", "#24427A"],
  "Bryant Park": ["#2F6B5E", "#C08A2E"], "Central Park": ["#2F6B5E", "#8A5A1E"], "Washington Sq": ["#24427A", "#7A2E2A"], "Union Square": ["#7A2E2A", "#2F6B5E"],
  "High Line": ["#2F6B5E", "#7A2E2A"], "Little Island": ["#24427A", "#2F6B5E"], "Williamsburg waterfront": ["#24427A", "#C08A2E"], "Marsha P. Johnson": ["#7A2E2A", "#C08A2E"],
  "Two Bridges": ["#24427A", "#7A2E2A"], "Maria Hernandez": ["#2F6B5E", "#C08A2E"], "The Met": ["#7A2E2A", "#C08A2E"], "MoMA": ["#1B1C1A", "#7A2E2A"],
  "Whitney": ["#24427A", "#C08A2E"], "MoMA PS1": ["#8A5A1E", "#24427A"],
};
// Each station and place gets its own tile-lettered sign, rendered once and cached as an image.
function tablet(name) {
  const [c, b] = TABLETS[name] || ["#2F6B5E", "#C08A2E"];
  let src = tabletCache.get(name);
  if (!src) {
    const S = 1.9, cells = signCells(name, c, b), cv = tessellate(cells, S, "#D9CDB4");
    src = { url: cv.toDataURL(), w: Math.round(cells.length * S), h: Math.round(cells[0].length * S) };
    tabletCache.set(name, src);
  }
  return `<img class="tablet" src="${src.url}" width="${src.w}" height="${src.h}" alt="${esc(name)}">`;
}
