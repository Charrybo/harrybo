export const WORLD_W = 2400;
export const WORLD_H = 960;
export const WATER_H = 92;

export function mulberry32(a) {
  let t = a >>> 0;
  return function () {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

const THEMES = {
  ruins: {
    skyTop: "#8a93a0",
    skyBot: "#cbbba0",
    water: "#4d5c63",
    waterHi: "#6a7e86",
    grass: "#6a6248",
    grassDark: "#4a4434",
    dirt: "#8a7358",
    dirtDark: "#5a4634",
    rock: "#5a5854",
    cloud: [214, 206, 190],
    cloudShade: [130, 124, 114],
    name: "废墟战场",
  },
  grass: {
    skyTop: "#7ec8ee",
    skyBot: "#d7eefc",
    water: "#1d6fa3",
    waterHi: "#3aa0d2",
    grass: "#3f9a3a",
    grassDark: "#2d732c",
    dirt: "#b07a3a",
    dirtDark: "#7a4e22",
    rock: "#8a7a6a",
    cloud: [255, 255, 255],
    cloudShade: [160, 178, 196],
    name: "草原岛",
  },
  desert: {
    skyTop: "#7eb7e6",
    skyBot: "#f3dd9a",
    water: "#c48a3a",
    waterHi: "#e0b15a",
    grass: "#c17a22",
    grassDark: "#9a5a18",
    dirt: "#e8c07a",
    dirtDark: "#b07a32",
    rock: "#c9a06a",
    cloud: [255, 232, 190],
    cloudShade: [196, 160, 110],
    name: "沙漠峡谷",
  },
  snow: {
    skyTop: "#c8dff2",
    skyBot: "#eef6ff",
    water: "#4d7ea8",
    waterHi: "#7eb0d4",
    grass: "#eef6ff",
    grassDark: "#c5d8ea",
    dirt: "#b7c4d4",
    dirtDark: "#7e8ca0",
    rock: "#9aa8b8",
    cloud: [248, 252, 255],
    cloudShade: [168, 188, 214],
    name: "雪松",
  },
  volcano: {
    skyTop: "#4a2030",
    skyBot: "#c45a32",
    water: "#7a1e14",
    waterHi: "#d4452c",
    grass: "#4a4542",
    grassDark: "#2c2826",
    dirt: "#6a3a2a",
    dirtDark: "#3a1e14",
    rock: "#262428",
    cloud: [92, 68, 62],
    cloudShade: [40, 28, 28],
    name: "火山岩",
  },
};

export function themeOf(id) {
  if (id === "random") return null;
  return THEMES[id] || THEMES.grass;
}

export function themeList() {
  return Object.keys(THEMES).map((id) => ({ id, name: THEMES[id].name }));
}

export class Terrain {
  constructor(themeId, seed) {
    this.w = WORLD_W;
    this.h = WORLD_H;
    this.waterY = WORLD_H - WATER_H;
    const keys = Object.keys(THEMES);
    const rng = mulberry32(seed);
    this.themeId = themeId === "random" ? keys[(rng() * keys.length) | 0] : themeId;
    this.theme = THEMES[this.themeId] || THEMES.grass;
    this.mask = new Uint8Array(this.w * this.h);
    this.canvas = document.createElement("canvas");
    this.canvas.width = this.w;
    this.canvas.height = this.h;
    try {
      this.ctx = this.canvas.getContext("2d", { willReadFrequently: true });
    } catch (e) {
      this.ctx = this.canvas.getContext("2d");
    }
    if (!this.ctx) this.ctx = this.canvas.getContext("2d");
    this.spawn = [];
    this.mines = [];
    this.trees = [];
    this._build(rng);
  }

  idx(x, y) {
    return y * this.w + x;
  }

  solid(x, y) {
    const xi = x | 0;
    const yi = y | 0;
    if (xi < 0 || yi < 0 || xi >= this.w || yi >= this.h) return false;
    return this.mask[yi * this.w + xi] !== 0;
  }

  inWater(x, y) {
    return y >= this.waterY;
  }

  carve(cx, cy, r) {
    const x0 = Math.max(0, Math.floor(cx - r - 1));
    const x1 = Math.min(this.w - 1, Math.ceil(cx + r + 1));
    const y0 = Math.max(0, Math.floor(cy - r - 1));
    const y1 = Math.min(this.h - 1, Math.ceil(cy + r + 1));
    const r2 = r * r;
    const wdt = x1 - x0 + 1;
    const hgt = y1 - y0 + 1;
    const img = this.ctx.getImageData(x0, y0, wdt, hgt);
    const data = img.data;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
        if (dx * dx + dy * dy <= r2) {
          const mi = y * this.w + x;
          if (this.mask[mi] === 2) continue;
          this.mask[mi] = 0;
          const i = ((y - y0) * wdt + (x - x0)) * 4;
          data[i + 3] = 0;
        }
      }
    }
    this.ctx.putImageData(img, x0, y0);
  }

  addGirder(x, y, w, h, ang) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.fillStyle = "#b08940";
    ctx.strokeStyle = "#5a3a12";
    ctx.lineWidth = 2;
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.strokeRect(-w / 2, -h / 2, w, h);
    ctx.restore();
    const cos = Math.cos(ang);
    const sin = Math.sin(ang);
    const hw = w / 2;
    const hh = h / 2;
    const pad = Math.ceil(Math.abs(hw * cos) + Math.abs(hh * sin) + 2);
    const padY = Math.ceil(Math.abs(hw * sin) + Math.abs(hh * cos) + 2);
    const x0 = Math.max(0, (x - pad) | 0);
    const x1 = Math.min(this.w - 1, (x + pad) | 0);
    const y0 = Math.max(0, (y - padY) | 0);
    const y1 = Math.min(this.h - 1, (y + padY) | 0);
    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        const lx = (px + 0.5 - x) * cos + (py + 0.5 - y) * sin;
        const ly = -(px + 0.5 - x) * sin + (py + 0.5 - y) * cos;
        if (Math.abs(lx) <= hw && Math.abs(ly) <= hh) this.mask[py * this.w + px] = 1;
      }
    }
  }

  torchLine(x0, y0, x1, y1, r) {
    const dist = Math.hypot(x1 - x0, y1 - y0);
    const steps = Math.max(1, dist | 0);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      this.carve(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, r);
    }
  }

  _fillRectMask(x, y, bw, bh, mat) {
    const x0 = Math.max(0, x | 0);
    const y0 = Math.max(0, y | 0);
    const x1 = Math.min(this.w, (x + bw) | 0);
    const y1 = Math.min(this.h, (y + bh) | 0);
    for (let py = y0; py < y1; py++) {
      const row = py * this.w;
      for (let px = x0; px < x1; px++) this.mask[row + px] = mat;
    }
  }

  _fillEllipseMask(cx, cy, rx, ry, mat) {
    const x0 = Math.max(0, Math.floor(cx - rx));
    const x1 = Math.min(this.w - 1, Math.ceil(cx + rx));
    const y0 = Math.max(0, Math.floor(cy - ry));
    const y1 = Math.min(this.h - 1, Math.ceil(cy + ry));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = (x - cx) / rx;
        const dy = (y - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.mask[y * this.w + x] = mat;
      }
    }
  }

  _paintSolid(x, y, mat) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = y * this.w + x;
    if (this.mask[i] === 2) return;
    this.mask[i] = mat;
  }

  _pointInConvex(x, y, pts) {
    let sign = 0;
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % n];
      const z = (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);
      if (!z) continue;
      const s = z > 0 ? 1 : -1;
      if (!sign) sign = s;
      else if (s !== sign) return false;
    }
    return !!sign;
  }

  _fillPolyMask(pts, mat) {
    let minX = this.w;
    let maxX = 0;
    let minY = this.h;
    let maxY = 0;
    for (let i = 0; i < pts.length; i++) {
      const px = pts[i][0];
      const py = pts[i][1];
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }
    const x0 = Math.max(0, minX | 0);
    const x1 = Math.min(this.w - 1, maxX | 0);
    const y0 = Math.max(0, minY | 0);
    const y1 = Math.min(this.h - 1, maxY | 0);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (this._pointInConvex(x + 0.5, y + 0.5, pts)) this._paintSolid(x, y, mat);
      }
    }
  }

  _stampDecor(t) {
    const x = t.x;
    const y = t.y;
    const h = t.h;
    const r = t.r;
    const kind = t.kind || "tree";
    if (kind === "tree") {
      this._fillRectMask(x - 2.2, y - h * 0.35, 4.4, h * 0.38, 1);
      this._fillEllipseMask(x, y - h * 0.55, r, r * 0.85, 1);
      this._fillEllipseMask(x - r * 0.35, y - h * 0.62, r * 0.7, r * 0.6, 1);
      this._fillEllipseMask(x + r * 0.3, y - h * 0.7, r * 0.65, r * 0.55, 1);
    } else if (kind === "ice") {
      this._fillPolyMask(
        [
          [x - r * 0.7, y],
          [x - r * 0.35, y - h * 0.85],
          [x + r * 0.25, y - h],
          [x + r * 0.75, y - h * 0.35],
          [x + r * 0.4, y],
        ],
        1
      );
    } else if (kind === "branch") {
      this._fillRectMask(x - 2, y - h, 4, h, 1);
      this._fillEllipseMask(x - 10, y - h * 0.62, 3.2, 3.2, 1);
      this._fillEllipseMask(x + 8, y - h * 0.78, 3.2, 3.2, 1);
    } else if (kind === "rebar") {
      this._fillRectMask(x - r * 0.55, y - h * 0.42, r * 1.1, h * 0.42, 1);
      this._fillRectMask(x - r * 0.32, y - h * 0.92, 3.2, h * 0.52, 1);
      this._fillRectMask(x + r * 0.22, y - h, 3.2, h * 0.58, 1);
      this._fillRectMask(x - r * 0.15, y - h * 0.22, r * 0.55, h * 0.18, 1);
    } else if (kind === "rock") {
      this._fillPolyMask(
        [
          [x - r, y],
          [x - r * 0.6, y - h * 0.55],
          [x + r * 0.15, y - h * 0.8],
          [x + r * 0.85, y - h * 0.3],
          [x + r * 0.55, y],
        ],
        1
      );
    }
  }

  _eraseCircleMask(cx, cy, r) {
    const r2 = r * r;
    const x0 = Math.max(0, Math.floor(cx - r));
    const x1 = Math.min(this.w - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r));
    const y1 = Math.min(this.h - 1, Math.ceil(cy + r));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx;
        const dy = y - cy;
        if (dx * dx + dy * dy <= r2) this.mask[y * this.w + x] = 0;
      }
    }
  }

  _stamp(data, x, y, col, n) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    data[i] = clamp8(col[0] + n);
    data[i + 1] = clamp8(col[1] + n);
    data[i + 2] = clamp8(col[2] + n);
    data[i + 3] = 255;
    this.mask[y * this.w + x] = 1;
  }

  _build(rng) {
    const w = this.w;
    const h = this.h;
    const water = this.waterY;
    const heights = new Float32Array(w);
    const n1 = valueNoise(rng, 32);
    const n2 = valueNoise(rng, 64);
    const n3 = valueNoise(rng, 128);
    const base = water * 0.71;
    for (let x = 0; x < w; x++) {
      const d = x / w;
      let u =
        base +
        Math.sin(d * Math.PI * 2 + n1(d * 4) * 1.4) * 120 +
        Math.sin(d * Math.PI * 5.3 + 1.7) * 42 +
        n2(d * 26) * 58 +
        n3(d * 90) * 18;
      const edge = Math.min(d, 1 - d);
      if (edge < 0.12) u -= (0.12 - edge) * 380;
      if (u < 250) u = 250;
      if (u > water - 36) u = water - 36;
      heights[x] = u;
    }
    const img = this.ctx.createImageData(w, h);
    const data = img.data;
    const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
    for (let x = 0; x < w; x++) {
      const d = x / w;
      const depthBand = 140 + (n2(d * 17) * 0.5 + 0.5) * 200 + Math.sin(d * Math.PI * 3.1) * 55;
      const top = Math.round(heights[x]);
      const bot = Math.min(Math.round(top + Math.max(110, depthBand)), h - 8);
      for (let y = top; y < bot; y++) this.mask[y * w + x] = 1;
    }
    const rockN = 9 + ((rng() * 6) | 0);
    for (let i = 0; i < rockN; i++) {
      const cx = 90 + rng() * (w - 180);
      const cy = (heights[cx | 0] || base) + 70 + rng() * 190;
      const rx = 26 + rng() * 48;
      const ry = 22 + rng() * 34;
      this._fillEllipseMask(cx, cy, rx, ry, 2);
    }
    this._fillRectMask(0, 280, 18, h, 2);
    this._fillRectMask(w - 18, 280, 18, h, 2);
    const caveN = 2 + ((rng() * 7) | 0);
    for (let i = 0; i < caveN; i++) {
      const cx = 140 + rng() * (w - 280);
      const cy = (heights[cx | 0] || base) + 70 + rng() * 180;
      this._eraseCircleMask(cx, cy, 18 + rng() * 38);
    }
    const ringN = rng() < 0.12 ? 0 : 2 + ((rng() * 6) | 0);
    for (let i = 0; i < ringN; i++) {
      const cx = 180 + rng() * (w - 360);
      const outerR = 34 + rng() * 30;
      const wall = 8 + rng() * 8;
      const innerR = Math.max(18, outerR - wall);
      const surf = heights[cx | 0] || base;
      const roof = rng() < 0.6 ? 8 + rng() * 10 : 36 + rng() * 70;
      const cy = surf + roof + innerR;
      if (cy + innerR > water - 20) continue;
      this._fillEllipseMask(cx, cy, outerR, outerR, 1);
      this._eraseCircleMask(cx, cy, innerR);
    }
    const noise = valueNoise(rng, 64);
    const hex = (c, n) => parseInt(c.slice(n, n + 2), 16);
    const grassRGB = [hex(this.theme.grass, 1), hex(this.theme.grass, 3), hex(this.theme.grass, 5)];
    const grassDarkRGB = [hex(this.theme.grassDark, 1), hex(this.theme.grassDark, 3), hex(this.theme.grassDark, 5)];
    const dirtRGB = [hex(this.theme.dirt, 1), hex(this.theme.dirt, 3), hex(this.theme.dirt, 5)];
    const rockRGB = [hex(this.theme.rock, 1), hex(this.theme.rock, 3), hex(this.theme.rock, 5)];
    for (let x = 0; x < w; x++) {
      let surf = h;
      for (let y = 0; y < h; y++) {
        if (this.mask[y * w + x]) {
          surf = y;
          break;
        }
      }
      heights[x] = surf;
      for (let y = 0; y < h; y++) {
        const o = (y * w + x) * 4;
        const mat = this.mask[y * w + x];
        if (!mat) {
          data[o + 3] = 0;
          continue;
        }
        const depth = y - surf;
        const jitter = noise(x * 0.08 + y * 0.03) * 8;
        if (mat === 2) {
          const u = ((x * 7 + y * 13) % 11) * 3 + jitter;
          data[o] = clamp(rockRGB[0] + u, 0, 255);
          data[o + 1] = clamp(rockRGB[1] + u, 0, 255);
          data[o + 2] = clamp(rockRGB[2] + u, 0, 255);
        } else if (depth < 7) {
          const src = depth < 2 ? grassDarkRGB : grassRGB;
          data[o] = clamp(src[0] + jitter, 0, 255);
          data[o + 1] = clamp(src[1] + jitter, 0, 255);
          data[o + 2] = clamp(src[2] + jitter * 0.5, 0, 255);
        } else {
          const u = clamp(depth / 280, 0, 1);
          data[o] = clamp(dirtRGB[0] - u * 36 + jitter, 40, 200);
          data[o + 1] = clamp(dirtRGB[1] - u * 28 + jitter, 28, 180);
          data[o + 2] = clamp(dirtRGB[2] - u * 18 + jitter * 0.6, 20, 140);
        }
        data[o + 3] = 255;
      }
    }
    this.ctx.putImageData(img, 0, 0);

    const openSky = (x, y) => {
      for (let yy = y - 22; yy > 40; yy -= 8) {
        if (this.solid(x, yy)) return false;
      }
      return true;
    };
    const pads = [];
    for (let x = 70; x < w - 70; x += 12) {
      for (let y = 70; y < water - 28; y += 3) {
        if (!this.solid(x, y + 2)) continue;
        if (this.solid(x, y) || this.solid(x, y - 16)) continue;
        if (this.solid(x - 6, y - 8) || this.solid(x + 6, y - 8)) continue;
        if (!openSky(x, y)) continue;
        pads.push({ x, y });
        y += 16;
      }
    }
    const left = pads.filter((p) => p.x < w * 0.45);
    const right = pads.filter((p) => p.x > w * 0.55);
    this.spawn = { left, right, pads };
    this.trees = [];
    for (let i = 0; i < pads.length; i++) {
      if (rng() > 0.22) continue;
      const p = pads[i];
      if (this.trees.some((t) => Math.abs(t.x - p.x) < 36)) continue;
      const kind =
        this.themeId === "desert"
          ? "branch"
          : this.themeId === "snow"
            ? "ice"
            : this.themeId === "ruins"
              ? "rebar"
              : this.themeId === "volcano"
                ? "rock"
                : "tree";
      const r = 10 + rng() * 8;
      const side = rng() < 0.5 ? -1 : 1;
      const x = p.x + side * (18 + r * 0.55);
      if (x < 40 || x > w - 40) continue;
      if (this.trees.some((t) => Math.abs(t.x - x) < 36)) continue;
      this.trees.push({
        x,
        y: p.y + 2,
        h: 22 + rng() * 20,
        r,
        lean: (rng() - 0.5) * 0.28,
        kind,
        seed: rng(),
      });
    }
    for (let i = 0; i < this.trees.length; i++) this._stampDecor(this.trees[i]);

    const mineN = 6 + ((rng() * 4) | 0);
    for (let i = 0; i < mineN; i++) {
      const x = (160 + rng() * (w - 320)) | 0;
      let y = (heights[x] | 0) + 6;
      while (y < water - 12 && !this.solid(x, y)) y++;
      if (this.solid(x, y) && !this.solid(x, y - 14)) {
        this.mines.push({ x, y: y - 6, vx: 0, vy: 0, armed: true, fuse: 0, boom: false });
      }
    }
  }
}

function valueNoise(rng, n) {
  const e = [];
  for (let i = 0; i < n; i++) e.push(rng() * 2 - 1);
  return (x) => {
    const s = n;
    const a = ((x % s) + s) % s;
    const o = Math.floor(a);
    const l = (o + 1) % s;
    const f = a - o;
    const u = f * f * (3 - 2 * f);
    return e[o] + (e[l] - e[o]) * u;
  };
}

function clamp8(v) {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}
