import { Sfx } from "./audio.js";
import { Terrain, WORLD_W, WORLD_H, mulberry32 } from "./terrain.js";

const STEP = 1 / 60;
const GRAVITY = 0.152;
const WIND_MAX = 10;
const WIND_K = GRAVITY * 0.36 / WIND_MAX;

function windPush(wind, wf, airT) {
  const linger = 1 + Math.min(1.6, (airT || 0) * 0.55);
  return wind * WIND_K * (wf || 1) * linger;
}

function shotSpeed(kind, power) {
  const p = clamp(power, 0, 100) / 100;
  if (kind === "bazooka" || kind === "homing") return 0.85 + p * 14.15;
  return 0.75 + p * 12.35;
}

function windFactor(kind) {
  if (kind === "bazooka" || kind === "homing") return 1;
  if (kind === "holy") return 0.12;
  if (kind === "grenade") return 0.06;
  if (kind === "strike") return 0.5;
  if (kind === "dynamite") return 0.06;
  if (kind === "bomblet") return 0.3;
  if (kind === "peel") return 0.35;
  return 0.4;
}
const MAX_CLIMB = 9;
const WORM_HP = 100;
const RETREAT = 4.0;
const TELEPORT_RANGE = 560;

export const WEAPON_LIST = [
  { id: "bazooka", name: "火箭筒", ammo: Infinity, group: "charge" },
  { id: "homing", name: "跟踪导弹", ammo: 0, group: "charge" },
  { id: "airstrike", name: "空袭", ammo: 0, group: "point" },
  { id: "grenade", name: "手雷", ammo: Infinity, group: "charge" },
  { id: "cluster", name: "集束炸弹", ammo: 0, group: "charge" },
  { id: "banana", name: "香蕉炸弹", ammo: 0, group: "charge" },
  { id: "holy", name: "神圣手雷", ammo: 0, group: "charge" },
  { id: "shotgun", name: "散弹枪", ammo: 3, group: "instant" },
  { id: "uzi", name: "冲锋枪", ammo: 2, group: "instant" },
  { id: "bat", name: "棒球棒", ammo: Infinity, group: "instant" },
  { id: "punch", name: "火焰拳", ammo: Infinity, group: "instant" },
  { id: "dynamite", name: "炸药", ammo: 2, group: "instant" },
  { id: "mine", name: "地雷", ammo: 2, group: "instant" },
  { id: "rope", name: "忍者绳", ammo: 3, group: "tool" },
  { id: "jetpack", name: "喷气背包", ammo: 2, group: "tool" },
  { id: "torch", name: "喷火枪", ammo: 2, group: "tool" },
  { id: "drill", name: "钻头", ammo: 2, group: "tool" },
  { id: "teleport", name: "传送", ammo: 3, group: "point" },
  { id: "girder", name: "桥板", ammo: 3, group: "tool" },
  { id: "skip", name: "跳过", ammo: Infinity, group: "meta" },
  { id: "surrender", name: "投降", ammo: Infinity, group: "meta" },
];

const CRATE_WEAPONS = ["homing", "airstrike", "cluster", "banana", "holy"];

const NAMES = {
  0: ["星盾", "鹰眼", "自由火", "山姆", "星条", "钢盾"],
  1: ["绿刃", "沙鹰", "新月", "磐石", "烈风", "夜隼"],
};
const TEAM_NAME = ["美军", "伊军"];

function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}
function lerp(a, b, t) {
  return a + (b - a) * t;
}
function angNorm(a) {
  while (a > 180) a -= 360;
  while (a < -180) a += 360;
  return a;
}
function aimDir(w) {
  const r = (w.aim * Math.PI) / 180;
  return { x: w.facing * Math.cos(r), y: -Math.sin(r) };
}

export class Battle {
  constructor(canvas, config, hooks) {
    this.cv = canvas;
    try {
      this.ctx = canvas.getContext("2d", { alpha: false });
    } catch (e1) {
      this.ctx = canvas.getContext("2d");
    }
    if (!this.ctx) this.ctx = canvas.getContext("2d");
    if (this.ctx) {
      this.ctx.imageSmoothingEnabled = true;
      if (this.ctx.webkitImageSmoothingEnabled != null) this.ctx.webkitImageSmoothingEnabled = true;
    }
    this.cfg = config;
    this.hooks = hooks || {};
    this.keys = Object.create(null);
    this.acts = Object.create(null);
    this.running = false;
    this.paused = false;
    this.acc = 0;
    this.last = 0;
    this.camX = WORLD_W / 2;
    this.camY = WORLD_H / 2;
    this.camT = { x: WORLD_W / 2, y: WORLD_H / 2 };
    this.shake = 0;
    this.zoom = 1;
    this.ptrs = new Map();
    this.pinch = null;
    this.peek = null;
    this.peekIdx = [0, 0];
    this.camHold = false;
    this.pointer = { x: 0, y: 0, worldX: 0, worldY: 0, down: false, drag: false, px: 0, py: 0, ignoreTap: false };
    this.pendingMark = null;
    this.homeMark = null;
    this.homeTarget = null;
    this.homeLocked = false;
    this.seed = ((Math.random() * 1e9) ^ (Date.now() * 0x9e3779b9)) >>> 0;
    this.t = new Terrain(config.map, this.seed);
    this.rng = mulberry32(this.seed ^ 0x9e3779b9);
    this.wind = 0;
    this.windHold = 0;
    this.projectiles = [];
    this.particles = [];
    this.crates = [];
    this.floaters = [];
    this.planes = [];
    this.blasts = [];
    this.clouds = this._clouds();
    this.time = 0;
    this.round = 1;
    this.phase = "start";
    this.phaseT = 0;
    this.turnTime = config.mode === "blitz" ? 15 : config.mode === "train" ? 9999 : config.turnTime;
    this.timer = this.turnTime;
    this.retreat = 0;
    this.power = 0;
    this.charging = false;
    this.shotStarted = false;
    this.hudDim = false;
    this.pending = null;
    this.shotgunLeft = 0;
    this.toolT = 0;
    this.fuseSet = 3;
    this.girderAng = 0;
    this.sudden = config.mode === "sudden";
    this.waterRise = 0;
    this.ended = false;
    this.winner = -1;
    this.usedWorms = [[], []];
    this.bannerT = 0;
    this.logs = [];
    this.inputLock = 1.2;
    this.minesArmed = false;
    this.spawnQ = [];
    this.jetOn = false;
    this.jetFuel = 0;
    this.uziLeft = 0;
    this.uziT = 0;
    this.skipRetreat = false;
    this.matchIntro = true;
    this.introLeft = 0;
    this.muzzle = null;
    this.teleFx = null;
    this.hudHint = "";
    this.miniRect = null;
    this.miniDrag = false;
    this.windDrag = false;
    this.hudBars = [];
    this.teamBarTap = -1;
    this._teamTapAt = 0;
    this._teamTapTeam = -1;
    this.watch = null;
    this.playerTeam = config.vs === "hotseat" && config.mode !== "train" ? 0 : config.side === 1 ? 1 : 0;
    this._initTeams();
    this._placeWorms();
    this._worms().forEach((w) => this._settleUnit(w));
    this._keepMinesClear();
    this.turnTeam = config.mode === "train" ? this.playerTeam : this.rng() < 0.5 ? 0 : 1;
    this.cur = this._pickWorm(this.turnTeam);
    this.weapon = "bazooka";
    this.ammoBags = [this._freshAmmo(), this._freshAmmo()];
    this._onResize = () => {
      if (this._rz) cancelAnimationFrame(this._rz);
      this._rz = requestAnimationFrame(() => this.resize());
    };
    window.addEventListener("resize", this._onResize);
    window.addEventListener("orientationchange", this._onResize);
    if (window.visualViewport) window.visualViewport.addEventListener("resize", this._onResize);
    this._touchUnbind = [];
    this._bindPointer();
    this.resize();
    this.camX = this.cur.x;
    this.camY = this.cur.y - 40;
    this.camT.x = this.camX;
    this.camT.y = this.camY;
    this.draw();
  }

  get ammo() {
    return this.ammoBags[this.turnTeam];
  }

  _freshAmmo() {
    const o = {};
    for (const w of WEAPON_LIST) {
      if (this.cfg.mode === "train") o[w.id] = Infinity;
      else if (CRATE_WEAPONS.indexOf(w.id) >= 0) o[w.id] = 0;
      else o[w.id] = w.ammo;
    }
    return o;
  }

  _clouds() {
    const a = [];
    for (let i = 0; i < 6; i++) {
      const puffs = [];
      const n = 4 + ((this.rng() * 3) | 0);
      for (let k = 0; k < n; k++) {
        puffs.push({
          ox: -28 + k * 18 + (this.rng() * 10 - 5),
          oy: (this.rng() * 12 - 8) - (k % 2) * 6,
          rx: 16 + this.rng() * 18,
          ry: 10 + this.rng() * 10,
        });
      }
      a.push({
        x: this.rng() * WORLD_W,
        y: 40 + this.rng() * 130,
        s: 0.18 + this.rng() * 0.28,
        puffs,
        shade: 0.08 + this.rng() * 0.08,
      });
    }
    return a;
  }

  _driftClouds() {
    const span = WORLD_W + 280;
    for (const c of this.clouds) {
      c.x += this.wind * STEP * (9.2 + c.s * 11);
      if (c.x > WORLD_W + 80) c.x -= span;
      if (c.x < -80) c.x += span;
    }
  }

  _initTeams() {
    const n = this.cfg.mode === "blitz" ? 1 : this.cfg.mode === "train" ? this.cfg.count : this.cfg.count;
    this.teams = [[], []];
    const hp = this.sudden ? 1 : WORM_HP;
    for (let team = 0; team < 2; team++) {
      const count = this.cfg.mode === "train" && team === 1 ? Math.max(2, n) : n;
      for (let i = 0; i < count; i++) {
        this.teams[team].push({
          team,
          name: NAMES[team][i % NAMES[team].length],
          x: 0,
          y: 0,
          vx: 0,
          vy: 0,
          hp,
          maxHp: hp,
          facing: team === 0 ? 1 : -1,
          aim: 36,
          grounded: false,
          alive: true,
          blink: 0,
          walk: 0,
          rope: null,
          invuln: 0,
          dummy: this.cfg.mode === "train" && team !== (this.playerTeam || 0),
          jumped: false,
        });
      }
    }
  }

  _placeWorms() {
    const n0 = this.teams[0].length;
    const n1 = this.teams[1].length;
    const need = n0 + n1;
    const skyOk = (p) => {
      for (let yy = p.y - 22; yy > 40; yy -= 8) {
        if (this.t.solid(p.x, yy)) return false;
      }
      return true;
    };
    const raw = (this.t.spawn.pads && this.t.spawn.pads.length
      ? this.t.spawn.pads
      : (this.t.spawn.left || []).concat(this.t.spawn.right || [])
    ).filter(skyOk);
    const spaced = [];
    for (let k = 0; k < raw.length; k++) {
      const p = raw[(k * 17 + ((this.rng() * raw.length) | 0)) % raw.length];
      if (spaced.every((q) => Math.hypot(q.x - p.x, q.y - p.y) > 78)) {
        spaced.push({ x: p.x, y: p.y });
        if (spaced.length >= need + 6) break;
      }
    }
    while (spaced.length < need) {
      spaced.push({
        x: 180 + this.rng() * (WORLD_W - 360),
        y: 160 + this.rng() * 200,
      });
    }
    const meanY = (arr) => arr.reduce((s, p) => s + p.y, 0) / Math.max(1, arr.length);
    const meanX = (arr) => arr.reduce((s, p) => s + p.x, 0) / Math.max(1, arr.length);
    let bestA = spaced.slice(0, n0);
    let bestB = spaced.slice(n0, need);
    let best = 1e9;
    for (let t = 0; t < 48; t++) {
      const mix = spaced.slice();
      for (let i = mix.length - 1; i > 0; i--) {
        const j = (this.rng() * (i + 1)) | 0;
        const tmp = mix[i];
        mix[i] = mix[j];
        mix[j] = tmp;
      }
      const a = mix.slice(0, n0);
      const b = mix.slice(n0, need);
      const dy = Math.abs(meanY(a) - meanY(b));
      const dx = Math.abs(meanX(a) - meanX(b));
      const score = dy * 1.6 + Math.abs(dx - WORLD_W * 0.28) * 0.12;
      if (score < best) {
        best = score;
        bestA = a;
        bestB = b;
      }
    }
    const drop = (p) => {
      let y = p.y;
      let g = 0;
      while (!this.t.solid(p.x, y + 2) && y < this.t.waterY - 18 && g++ < 240) y += 1;
      while (this._bodyHit(p.x, y) && g++ < 400) y -= 1;
      return { x: p.x, y };
    };
    this.teams[0].forEach((w, i) => {
      const p = drop(bestA[i] || { x: 220, y: 180 });
      w.x = p.x;
      w.y = p.y;
    });
    this.teams[1].forEach((w, i) => {
      const p = drop(bestB[i] || { x: WORLD_W - 220, y: 180 });
      w.x = p.x;
      w.y = p.y;
    });
    const mx0 = meanX(this.teams[0]);
    const mx1 = meanX(this.teams[1]);
    this.teams[0].forEach((w) => {
      w.facing = w.x < mx1 ? 1 : -1;
    });
    this.teams[1].forEach((w) => {
      w.facing = w.x < mx0 ? 1 : -1;
    });
  }

  _settleUnit(w) {
    let g = 0;
    while (!this._onFloor(w.x, w.y) && w.y < this.t.waterY - 10 && g++ < 500) w.y += 1;
    while (this._bodyHit(w.x, w.y) && g++ < 500) w.y -= 1;
    w.vx = 0;
    w.vy = 0;
    w.grounded = true;
    w.moved = false;
  }

  _keepMinesClear() {
    const worms = this._worms();
    this.t.mines = this.t.mines.filter((m) => worms.every((w) => Math.hypot(w.x - m.x, w.y - m.y) > 56));
  }

  _clearInput() {
    this.keys = Object.create(null);
    this.acts = Object.create(null);
    this.charging = false;
    this.power = 0;
    this.pointer.down = false;
    this.pointer.charge = false;
    this.pointer.drag = false;
  }

  _setHudDim(on) {
    if (on && (this._aiControl() || this.phase !== "control")) on = false;
    this.hudDim = !!on;
    const shell = this.cv && this.cv.parentElement;
    if (shell && shell.classList) shell.classList.toggle("shot-fly", this.hudDim);
  }

  _beginTurn() {
    this._clearInput();
    this._setHudDim(false);
    this.pending = null;
    this.pendingMark = null;
    this.homeMark = null;
    this.homeTarget = null;
    this.homeLocked = false;
    this.shotgunLeft = 0;
    this.shotStarted = false;
    this.teleFx = null;
    if (this.cur) this.cur.teleHide = false;
    this.jetOn = false;
    this.uziLeft = 0;
    this.skipRetreat = false;
    this.camHold = false;
    for (const w of this._worms()) w.jumped = false;
    if (this.cur) {
      this.cur.moved = false;
      this.cur.invuln = 0.6;
      this.cur.rope = null;
      this._settleUnit(this.cur);
    }
    this.phase = "start";
    this.phaseT = 0;
    this.inputLock = this.cfg.vs === "ai" && this.cfg.mode !== "train" && this.turnTeam !== this.playerTeam ? 0.28 : 0.9;
    if (!this.watch) this._lookAt(this.cur);
    if (this.matchIntro) {
      this.introLeft = 3.2;
      this._banner("本局 " + TEAM_NAME[this.turnTeam] + " 先手", 3200, this.turnTeam);
      this.matchIntro = false;
    } else if (this.cur) {
      this._banner(TEAM_NAME[this.turnTeam] + " · " + this.cur.name, 1600, this.turnTeam);
      this._log("轮到 " + TEAM_NAME[this.turnTeam] + " 的 " + this.cur.name, this.turnTeam, "turn");
    }
    this.hooks.onWeapon && this.hooks.onWeapon(this.weapon);
  }

  start() {
    this.running = true;
    this.last = performance.now();
    this.resize();
    this._rollWind(true);
    this._beginTurn();
    this._raf = requestAnimationFrame((t) => this._loop(t));
  }

  destroy() {
    this.running = false;
    if (this._winTimer) {
      clearTimeout(this._winTimer);
      this._winTimer = null;
    }
    const shell = this.cv && this.cv.parentElement;
    if (shell && shell.classList) shell.classList.remove("shot-fly");
    cancelAnimationFrame(this._raf);
    window.removeEventListener("resize", this._onResize);
    window.removeEventListener("orientationchange", this._onResize);
    if (window.visualViewport) window.visualViewport.removeEventListener("resize", this._onResize);
    this.cv.onpointerdown = null;
    this.cv.onpointermove = null;
    this.cv.onpointerup = null;
    this.cv.onpointercancel = null;
    this.cv.oncontextmenu = null;
    if (this._onWheel) this.cv.removeEventListener("wheel", this._onWheel);
    if (this._ptrUp) window.removeEventListener("pointerup", this._ptrUp);
    if (this._ptrMove) window.removeEventListener("pointermove", this._ptrMove);
    if (this._touchUnbind) {
      this._touchUnbind.forEach((fn) => {
        try {
          fn();
        } catch (e) {}
      });
      this._touchUnbind = [];
    }
  }

  pause() {
    this.paused = true;
    this._needDraw = true;
  }
  resume() {
    this.paused = false;
    this.last = performance.now();
  }

  setKey(code, down) {
    if (down && this.keys[code]) return;
    this.keys[code] = down;
    if (down) this._onKey(code);
  }
  setAct(act, down) {
    if (this.inputLock > 0 && down && (act === "fire" || act === "jump" || act === "flip")) return;
    this.acts[act] = down;
    if (down && act === "jump") this._jump(false);
    if (down && act === "flip") this._jump(true);
    if (down && act === "fire" && this._isInstant() && !(this.jetOn && this.weapon === "jetpack")) this._tryFire();
    if (!down && act === "fire" && this.charging) this._releaseCharge();
  }

  _onKey(code) {
    if (code === "Equal" || code === "NumpadAdd") {
      this._zoomBy(1.14);
      return;
    }
    if (code === "Minus" || code === "NumpadSubtract") {
      this._zoomBy(0.88);
      return;
    }
    if (code === "Digit0" || code === "Numpad0") {
      this._zoomReset();
      return;
    }
    if (code === "Tab") {
      this._switchWorm();
      return;
    }
    if (this.inputLock > 0) return;
    if (code === "Space") this._jump(false);
    if (code === "ShiftLeft" || code === "ShiftRight") this._jump(true);
    if (code === "Enter" && this._isInstant() && !(this.jetOn && this.weapon === "jetpack")) this._tryFire();
    if (code === "KeyQ") this._cycleWeapon(-1);
    if (code === "KeyE") this._cycleWeapon(1);
    if (code === "Digit1") this.fuseSet = 1;
    if (code === "Digit2") this.fuseSet = 2;
    if (code === "Digit3") this.fuseSet = 3;
    if (code === "Digit4") this.fuseSet = 4;
    if (code === "Digit5") this.fuseSet = 5;
    if (code.startsWith("Digit") && code !== "Digit0") this.hooks.onWeapon && this.hooks.onWeapon(this.weapon);
    if (code === "KeyR") this.hooks.onToggleWeapons && this.hooks.onToggleWeapons();
  }

  _cycleWeapon(dir) {
    const ids = WEAPON_LIST.map((w) => w.id);
    let i = ids.indexOf(this.weapon);
    for (let n = 0; n < ids.length; n++) {
      i = (i + dir + ids.length) % ids.length;
      if (this.ammo[ids[i]] > 0) {
        this.weapon = ids[i];
        this.pending = null;
        this.hooks.onWeapon && this.hooks.onWeapon(this.weapon);
        Sfx.select();
        return;
      }
    }
  }

  cycleFuse() {
    this.fuseSet = this.fuseSet >= 5 ? 1 : this.fuseSet + 1;
    this.hooks.onWeapon && this.hooks.onWeapon(this.weapon);
    Sfx.click();
  }

  selectWeapon(id) {
    if (this.ammo[id] <= 0) return;
    if (this.inputLock > 0 && (id === "skip" || id === "surrender")) return;
    this.weapon = id;
    this.pending = null;
    this.pendingMark = null;
    if (id === "skip") this._skip();
    if (id === "surrender") this._surrender();
    if (id === "airstrike" || id === "teleport") {
      this.pending = id;
      this.pendingMark = null;
      this._banner(id === "airstrike" ? "点选落点，再点一次确认。拖动只挪画面" : "点选位置，再点一次确认。拖动只挪画面");
    }
    if (id === "homing") {
      this.homeMark = null;
      this.homeTarget = null;
      this.homeLocked = false;
      this._banner("点选目标位置，再开火");
    }
    this.hooks.onWeapon && this.hooks.onWeapon(this.weapon);
    Sfx.select();
  }

  _loop(now) {
    if (!this.running) return;
    this._raf = requestAnimationFrame((t) => this._loop(t));
    if (typeof document !== "undefined" && document.hidden) return;
    if (this.paused) {
      if (this._needDraw) {
        this._needDraw = false;
        this.draw();
      }
      return;
    }
    let dt = (now - this.last) / 1000;
    this.last = now;
    if (dt > 0.08) dt = 0.08;
    this.acc += dt;
    while (this.acc >= STEP) {
      this.acc -= STEP;
      this.tick();
    }
    this.draw();
  }

  tick() {
    this.time += STEP;
    if (this.inputLock > 0) this.inputLock -= STEP;
    if (this.introLeft > 0) this.introLeft -= STEP;
    this._inputAim();
    this._chargeTick();
    this._uziTick();
    this._updateWorms();
    if (this.spawnQ.length) {
      this.projectiles = this.projectiles.concat(this.spawnQ);
      this.spawnQ = [];
    }
    this._updateProj();
    this._updatePlanes();
    this._updateCrates();
    this._updateMines();
    this._driftClouds();
    this._updateTeleport();
    this._updateParticles();
    if (this.muzzle) {
      this.muzzle.t -= STEP;
      if (this.muzzle.t <= 0) this.muzzle = null;
    }
    this._turn();
    this._camera();
    if (this.shake > 0) {
      this.shake *= 0.88;
      if (this.shake < 0.25) this.shake = 0;
    }
  }

  _canControl() {
    if (this.ended) return false;
    if (this.inputLock > 0) return false;
    if (this.phase !== "control" && this.phase !== "retreat") return false;
    if (this.cfg.vs === "ai" && this.cfg.mode !== "train" && this.turnTeam !== this.playerTeam) return false;
    if (!this.cur || !this.cur.alive) return false;
    return true;
  }

  _aiControl() {
    return this.cfg.vs === "ai" && this.cfg.mode !== "train" && this.turnTeam !== this.playerTeam && this.phase === "control";
  }

  _inputAim() {
    if (this._aiControl()) {
      this._aiTick();
      return;
    }
    if (!this._canControl()) return;
    const up = this.keys.ArrowUp || this.keys.KeyW || this.acts.aimup;
    const dn = this.keys.ArrowDown || this.keys.KeyS || this.acts.aimdn;
    if (up) this.cur.aim = clamp(this.cur.aim + 1.4, -90, 90);
    if (dn) this.cur.aim = clamp(this.cur.aim - 1.4, -90, 90);
    if (this.weapon === "girder" && (up || dn)) this.girderAng += (up ? -1 : 1) * 0.04;

    const left = this.keys.ArrowLeft || this.keys.KeyA || this.acts.left;
    const right = this.keys.ArrowRight || this.keys.KeyD || this.acts.right;
    if (this.cur.rope) {
      if (left) this.cur.vx -= 0.12;
      if (right) this.cur.vx += 0.12;
      if (up) this.cur.rope.len = Math.max(28, this.cur.rope.len - 2.2);
      if (dn) this.cur.rope.len = Math.min(280, this.cur.rope.len + 2.2);
    } else if (this.phase === "control" || this.phase === "retreat") {
      if (left) this._walk(-1);
      if (right) this._walk(1);
    }

    const fireHeld = this.keys.Enter || this.keys.NumpadEnter || this.acts.fire;
    if (this.jetOn) {
      this._jetTick(fireHeld, up);
      return;
    }
    if (fireHeld && !this.charging && this._isCharge() && this.phase === "control") this._beginCharge();
    if (!fireHeld && this.charging) this._releaseCharge();
  }

  _frontWall(w, dir) {
    const x = w.x + dir * 9;
    return this.t.solid(x, w.y - 14) && this.t.solid(x, w.y - 20);
  }

  _walk(dir) {
    const w = this.cur;
    if (w.rope) return;
    w.facing = dir;
    if (!w.grounded) {
      this._unstick(w);
      if (!w.grounded) return;
    }
    if (this._frontWall(w, dir)) return;
    const avoidMines = this.cfg.vs === "ai" && this.cfg.mode !== "train" && this.turnTeam !== this.playerTeam;
    w.walk += 1;
    const steps = [1.55, 0.7];
    for (let s = 0; s < steps.length; s++) {
      const step = steps[s];
      for (let climb = 0; climb <= MAX_CLIMB + 4; climb++) {
        const nx = w.x + dir * step;
        const ny = w.y - climb;
        if (avoidMines && this._mineNear(nx, ny, 38)) continue;
        if (!this._bodyHit(nx, ny) && this._onFloor(nx, ny)) {
          w.x = nx;
          w.y = ny;
          w.moved = true;
          return;
        }
      }
      for (let drop = 1; drop <= 12; drop++) {
        const nx = w.x + dir * step;
        const ny = w.y + drop;
        if (avoidMines && this._mineNear(nx, ny, 38)) continue;
        if (!this._bodyHit(nx, ny) && this._onFloor(nx, ny)) {
          w.x = nx;
          w.y = ny;
          w.moved = true;
          return;
        }
      }
    }
  }

  _mineNear(x, y, r) {
    for (const m of this.t.mines) {
      if (m.boom) continue;
      if (Math.hypot(m.x - x, m.y - (y - 8)) < r) return true;
    }
    return false;
  }

  _unstick(w) {
    if (!this._bodyHit(w.x, w.y)) {
      w.grounded = this._onFloor(w.x, w.y) && w.vy >= -0.15;
      return;
    }
    const tries = [
      [0, -1],
      [-1, -1],
      [1, -1],
      [-1, 0],
      [1, 0],
      [-2, -1],
      [2, -1],
      [0, -2],
      [-1, 1],
      [1, 1],
    ];
    for (let n = 1; n <= 28; n++) {
      for (let i = 0; i < tries.length; i++) {
        const nx = w.x + tries[i][0] * n;
        const ny = w.y + tries[i][1] * n;
        if (nx < 8 || nx > WORLD_W - 8) continue;
        if (!this._bodyHit(nx, ny)) {
          w.x = nx;
          w.y = ny;
          w.grounded = this._onFloor(w.x, w.y);
          return;
        }
      }
    }
  }

  _jump(back) {
    if (!this._canControl() && !this._aiControl()) return;
    const w = this.cur;
    if (this.jetOn) {
      this.jetOn = false;
      this._banner("喷气关闭");
      return;
    }
    if (w.rope) {
      w.rope = null;
      w.vy = -3;
      Sfx.jump();
      return;
    }
    if (this.cfg.mode !== "train" && w.jumped) {
      this._banner("本回合已经跳过");
      return;
    }
    if (!w.grounded) {
      this._unstick(w);
      if (!w.grounded && Math.abs(w.vy) < 0.45) w.grounded = this._onFloor(w.x, w.y + 2);
      if (!w.grounded) return;
    }
    if (this.cfg.mode !== "train") w.jumped = true;
    w.moved = true;
    w.grounded = false;
    if (back) {
      w.vx = -w.facing * 2.85;
      w.vy = -5.15;
      w.flipAng = 0;
      w.flipSpin = -((Math.PI * 2) / 46);
      Sfx.backflip();
    } else {
      w.vx = w.facing * 2.2;
      w.vy = -3.55;
      w.flipAng = 0;
      w.flipSpin = 0;
      Sfx.jump();
    }
  }

  _onFloor(x, y) {
    return this.t.solid(x, y + 1) || this.t.solid(x - 4, y + 1) || this.t.solid(x + 4, y + 1);
  }

  _bodyHit(x, y) {
    return (
      this.t.solid(x, y - 2) ||
      this.t.solid(x, y - 12) ||
      this.t.solid(x - 6, y - 10) ||
      this.t.solid(x + 6, y - 10) ||
      this.t.solid(x, y - 20)
    );
  }

  _worms() {
    return this.teams[0].concat(this.teams[1]);
  }

  _updateWorms() {
    for (const w of this._worms()) {
      if (!w.alive) continue;
      if (w.invuln > 0) w.invuln -= STEP;
      if (w.blink > 0) w.blink -= STEP;
      if (w.meleeFx) {
        w.meleeFx.t += STEP;
        if (w.meleeFx.t >= w.meleeFx.dur) w.meleeFx = null;
      }
      if (w.flipSpin) {
        w.flipAng = (w.flipAng || 0) + w.flipSpin;
        if (w.grounded && w.vy >= -0.05) {
          w.flipSpin = 0;
          w.flipAng = 0;
        }
      }
      this._unstick(w);
      if (w.rope) {
        this._ropePhys(w);
        continue;
      }
      w.vy += GRAVITY;
      w.vx *= w.grounded ? 0.55 : 0.995;
      let nx = w.x + w.vx;
      let ny = w.y + w.vy;
      if (this._bodyHit(nx, w.y)) {
        w.vx *= -0.2;
        nx = w.x;
      }
      if (this._bodyHit(nx, ny)) {
        if (w.vy > 7.2) {
          const dmg = Math.min(40, ((w.vy - 7.2) * 5.2) | 0);
          this._hurt(w, dmg, 0, 0, "摔伤");
        }
        w.vy = 0;
        ny = w.y;
        while (!this._bodyHit(nx, ny + 1) && ny < this.t.waterY + 20) ny += 1;
      }
      w.x = nx;
      w.y = ny;
      while (this._bodyHit(w.x, w.y)) w.y -= 1;
      w.grounded = this._onFloor(w.x, w.y) && w.vy >= 0;
      if (w.grounded) {
        w.vy = 0;
        w.vx *= 0.6;
      }
      if (w.y > this.t.waterY + 10) this._drown(w);
      if (w.x < 8) w.x = 8;
      if (w.x > WORLD_W - 8) w.x = WORLD_W - 8;
    }
  }

  _ropePhys(w) {
    const r = w.rope;
    w.vy += GRAVITY * 0.9;
    w.x += w.vx;
    w.y += w.vy;
    let dx = w.x - r.ax;
    let dy = w.y - r.ay;
    let dist = Math.hypot(dx, dy) || 1;
    if (dist > r.len) {
      const nx = dx / dist;
      const ny = dy / dist;
      w.x = r.ax + nx * r.len;
      w.y = r.ay + ny * r.len;
      const tx = -ny;
      const ty = nx;
      const tang = w.vx * tx + w.vy * ty;
      w.vx = tx * tang * 0.998;
      w.vy = ty * tang * 0.998;
    }
    if (this._bodyHit(w.x, w.y)) {
      w.rope = null;
      w.vx *= 0.3;
      w.vy *= 0.3;
    }
    if (w.y > this.t.waterY + 10) this._drown(w);
  }

  _isCharge() {
    return ["bazooka", "homing", "grenade", "cluster", "banana", "holy"].includes(this.weapon);
  }
  _isInstant() {
    return ["shotgun", "uzi", "bat", "punch", "dynamite", "mine", "rope", "jetpack", "torch", "drill", "girder"].includes(this.weapon);
  }

  _beginCharge() {
    if (this.inputLock > 0 || this.phase !== "control") return;
    // 已挂绳时允许继续按开火松开绳子
    if (this.ammo[this.weapon] <= 0 && !(this.weapon === "rope" && this.cur && this.cur.rope)) return;
    if (this.weapon === "homing" && !this.homeLocked) {
      this._banner("请先点选目标位置");
      return;
    }
    this.charging = true;
    this.shotStarted = true;
    this.power = 3;
    this._setHudDim(true);
    Sfx.charge();
  }

  _chargeTick() {
    if (!this.charging) return;
    if (this.power < 24) this.power += 0.264;
    else if (this.power < 48) this.power += 0.384;
    else if (this.power < 72) this.power += 0.84;
    else this.power += 1.224;
    if (((this.time * 6) | 0) !== (((this.time - STEP) * 6) | 0)) Sfx.charge();
    if (this.power >= 100) {
      this.power = 100;
      this._releaseCharge();
    }
  }

  _releaseCharge() {
    if (!this.charging) return;
    this.charging = false;
    this._fire(Math.max(2, this.power));
    this.power = 0;
    this._setHudDim(false);
  }

  _tryFire() {
    if (this.inputLock > 0) return;
    if (this.phase !== "control") return;
    if (!this._canControl() && !this._aiControl()) return;
    if (this.ammo[this.weapon] <= 0) return;
    if (this.weapon === "girder") {
      this._placeGirder();
      return;
    }
    this._setHudDim(true);
    this._fire(70);
    this._setHudDim(false);
  }

  _consume() {
    if (this.cfg.mode !== "train" && this.ammo[this.weapon] !== Infinity) this.ammo[this.weapon] -= 1;
    this.hooks.onWeapon && this.hooks.onWeapon(this.weapon);
  }

  _muzzleBlocked(w) {
    const d = aimDir(w);
    const px = -d.y;
    const py = d.x;
    for (let i = 6; i <= 40; i += 2) {
      for (let k = -1; k <= 1; k++) {
        const x = w.x + d.x * i + px * k * 3.2;
        const y = w.y - 16 + d.y * i + py * k * 3.2;
        if (this.t.solid(x, y)) return true;
      }
    }
    const ox = w.x + d.x * 28;
    const oy = w.y - 18 + d.y * 28;
    if (this.t.solid(ox, oy) || this.t.solid(ox + d.x * 6, oy + d.y * 6)) return true;
    return false;
  }

  _fire(power) {
    if (!this.cur || this.phase !== "control") return;
    const w = this.cur;
    const d = aimDir(w);
    const id = this.weapon;
    if (this.ammo[id] <= 0 && !(id === "rope" && w.rope)) return;
    if (id === "skip") {
      this._skip();
      return;
    }
    if (id === "surrender") {
      this._surrender();
      return;
    }
    if (id === "airstrike" || id === "teleport") {
      this.pending = id;
      this._banner(id === "airstrike" ? "点一下确认落点，拖动可移动画面" : "点一下确认传送，拖动可移动画面");
      return;
    }
    if (id === "rope") {
      // 已挂绳时空 ammo 也允许再点一次松开
      if (!w.rope && this.ammo[id] <= 0) return;
      this._shootRope();
      return;
    }
    if (id === "jetpack") {
      this._startJetpack();
      return;
    }
    if (id === "homing" && !this.homeLocked) {
      this._banner("请先点选目标位置");
      this.charging = false;
      this.shotStarted = false;
      this._setHudDim(false);
      return;
    }
    this._consume();
    this.shotStarted = true;
    Sfx.fire();
    w.moved = true;
    if (["bazooka", "homing", "grenade", "cluster", "banana", "holy"].includes(id)) {
      this._log(w.name + " 发射" + (WEAPON_LIST.find((x) => x.id === id) || {}).name, w.team);
    }
    w.invuln = 0.85;

    if (id === "bazooka" || id === "homing") {
      const sp = shotSpeed(id, power);
      const mx = w.x + d.x * 28;
      const my = w.y - 18 + d.y * 28;
      this.projectiles.push(this._proj({
        x: mx,
        y: my,
        vx: d.x * sp,
        vy: d.y * sp,
        kind: id,
        wind: 1,
        bounce: 0,
        dmg: id === "homing" ? 50 : 45,
        blast: id === "homing" ? 48 : 50,
        owner: w,
        grace: id === "homing" ? 18 : this._muzzleBlocked(w) ? 0 : 3,
        spin: Math.atan2(d.y, d.x),
        cruise: id === "homing" ? 0.1 + clamp(power, 2, 100) / 100 * 0.82 : 0,
      }));
      this.muzzle = { x: mx, y: my, ang: Math.atan2(d.y, d.x), t: 0.16 };
      for (let i = 0; i < 10; i++) {
        this.particles.push({
          x: mx,
          y: my,
          vx: d.x * (1.2 + this.rng() * 2) + (this.rng() - 0.5) * 1.4,
          vy: d.y * (1.2 + this.rng() * 2) + (this.rng() - 0.5) * 1.4,
          life: 0.22 + this.rng() * 0.18,
          color: i < 5 ? "#ffb040" : "#c8c8c8",
          size: 2 + this.rng() * 3,
        });
      }
      this._afterShot(true);
    } else if (id === "grenade" || id === "cluster" || id === "banana" || id === "holy") {
      const sp = shotSpeed(id, power);
      const fuse = id === "holy" ? 3 : this.fuseSet;
      this.projectiles.push(this._proj({
        x: w.x + d.x * 24,
        y: w.y - 16 + d.y * 24,
        grace: this._muzzleBlocked(w) ? 0 : 3,
        vx: d.x * sp,
        vy: d.y * sp,
        kind: id,
        wind: id === "holy" ? 0.12 : id === "grenade" ? 0.06 : 0.4,
        bounce: id === "holy" ? 0.28 : 0.62,
        fuse,
        dmg: id === "holy" ? 120 : id === "banana" ? 35 : 40,
        blast: id === "holy" ? 92 : 44,
        owner: w,
        r: id === "holy" ? 5 : 4,
      }));
      if (id === "holy") Sfx.holy();
      this._afterShot(true);
    } else if (id === "shotgun") {
      this._shotgun();
    } else if (id === "uzi") {
      this.uziLeft = 18;
      this.uziT = 0;
      this._afterShot(true);
    } else if (id === "bat" || id === "punch") {
      this._melee(id);
    } else if (id === "dynamite") {
      this.projectiles.push(this._proj({
        x: w.x + w.facing * 10,
        y: w.y - 4,
        vx: 0,
        vy: 0,
        kind: "dynamite",
        wind: 0,
        bounce: 0.1,
        fuse: 5,
        dmg: 75,
        blast: 70,
        owner: w,
        r: 5,
      }));
      this._afterShot(false);
    } else if (id === "mine") {
      // 在脚下放地雷：找虫子脚下 6px 处
      const mx = w.x;
      let my = w.y + 6;
      // 如果脚下不是固体，往下找
      let tries = 0;
      while (!this.t.solid(mx, my) && tries < 30) { my += 2; tries++; }
      if (tries >= 30 || my > this.t.waterY - 10) {
        this._banner("脚下没地方放地雷");
        return;
      }
      // 地雷在固体表面上方 4px
      my -= 4;
      this.t.mines.push({ x: mx, y: my, vx: 0, vy: 0, armed: false, fuse: 1.6, boom: false, owner: w.team });
      Sfx.click();
      this._log(w.name + " 埋下地雷", w.team);
      this._afterShot(true);
    } else if (id === "torch") {
      this.toolT = 2.2;
      this.phase = "tool";
      this.phaseT = 0;
      this._banner("喷火中");
    } else if (id === "drill") {
      this.toolT = 2.0;
      this.phase = "tool";
      this.phaseT = 0;
      this._banner("钻地中");
    }
  }

  _proj(p) {
    return Object.assign(
      { r: 3, fuse: 0, life: 12, spin: 0, homing: p.kind === "homing", grace: 0, wind: windFactor(p.kind) },
      p
    );
  }

  _afterShot(wait) {
    this.charging = false;
    this.shotStarted = true;
    this.pending = null;
    this.pendingMark = null;
    this._setHudDim(false);
    this.phase = wait ? "action" : "retreat";
    this.phaseT = 0;
    this.retreat = wait ? 0 : RETREAT;
  }

  _shotgun() {
    if (this.shotgunLeft <= 0) this.shotgunLeft = 2;
    for (let i = 0; i < 7; i++) this._ray(this.cur, 5, 16, 28, 0.42, 55);
    this.shotgunLeft -= 1;
    Sfx.fire();
    if (this.shotgunLeft === 1) this._log(this.cur.name + " 霰弹枪齐射", this.turnTeam);
    if (this.shotgunLeft <= 0) this._afterShot(true);
    else {
      this._banner("还有一发");
      this.phase = "control";
    }
  }

  _uziTick() {
    if (this.uziLeft <= 0) return;
    this.uziT += STEP;
    if (this.uziT < 0.048) return;
    this.uziT = 0;
    this.uziLeft -= 1;
    const w = this.cur;
    if (w && w.alive) {
      this._ray(w, 4, 10, 12, 0.14, 80);
      Sfx.hit();
    }
  }

  _ray(w, dmg, blast, rad, spread, maxSteps) {
    const d = aimDir(w);
    const ang = Math.atan2(d.y, d.x) + (this.rng() - 0.5) * spread;
    const dx = Math.cos(ang);
    const dy = Math.sin(ang);
    let x = w.x + dx * 12;
    let y = w.y - 10 + dy * 12;
    // 射程限制：散弹 ~220px（55 步×4），冲锋枪 ~320px（80 步×4），默认 ~1680px
    const limit = maxSteps || 420;
    for (let i = 0; i < limit; i++) {
      x += dx * 4;
      y += dy * 4;
      // 距离衰减：超过 60% 射程后伤害线性降到 40%
      const distFrac = i / limit;
      const falloff = distFrac > 0.6 ? 1 - (distFrac - 0.6) * 1.5 : 1;
      const curDmg = Math.max(1, dmg * falloff);
      if (i % 3 === 0) {
        this.particles.push({
          x,
          y,
          vx: dx * 0.4,
          vy: dy * 0.4,
          life: 0.12,
          color: "#ffe56a",
          size: 2,
        });
      }
      if (this.t.solid(x, y) || y > this.t.waterY) {
        // 射线武器只打 3-5px 小孔，不产生范围爆炸
        this.t.carve(x, y, rad > 18 ? 4 : 3);
        return;
      }
      for (const o of this._worms()) {
        if (!o.alive || o === w) continue;
        if (Math.hypot(o.x - x, o.y - 10 - y) < 14) {
          this._hurt(o, curDmg | 0, dx * 1.6, dy * 1.6 - 0.6, "中弹了");
          this.t.carve(x, y, 3);
          return;
        }
      }
    }
  }

  _melee(id) {
    const w = this.cur;
    const d = aimDir(w);
    if (id === "punch") {
      if (w.grounded) {
        w.grounded = false;
        w.vx += w.facing * 1.2;
        w.vy = -4.4;
      }
      w.meleeFx = { kind: "punch", t: 0, dur: 0.52, air: true };
      const fx = w.x + w.facing * 10;
      const fy = w.y - 30;
      for (let i = 0; i < 22; i++) {
        this.particles.push({
          x: fx + (this.rng() - 0.5) * 10,
          y: fy + (this.rng() - 0.5) * 8,
          vx: w.facing * (0.4 + this.rng()) + (this.rng() - 0.5) * 1.2,
          vy: -2.4 - this.rng() * 2.6,
          life: 0.28 + this.rng() * 0.28,
          color: i % 3 === 0 ? "#fff4c4" : i % 3 === 1 ? "#ff7a3a" : "#ffb04a",
          size: 2.4 + this.rng() * 3.4,
        });
      }
      this.blasts.push({ x: fx, y: fy, r: 6, max: 26, t: 0 });
      let hit = false;
      for (const o of this._worms()) {
        if (!o.alive || o === w) continue;
        const dx = o.x - w.x;
        const dy = o.y - w.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 46 && dx * w.facing >= -16) {
          this._hurt(o, 24, w.facing * 3.4, -6.2, "吃了火焰拳", true);
          this.watch = { x: fx, y: fy };
          hit = true;
        }
      }
      this._log(w.name + (hit ? " 火焰拳命中！" : " 火焰拳打空了"), w.team, "hurt");
      this.watch = this.watch || { x: fx, y: fy };
      this._afterShot(true);
      return;
    }
    w.meleeFx = { kind: id, t: 0, dur: 0.42, air: false };
    const reach = 44;
    const fx = w.x + d.x * 22;
    const fy = w.y - 10 + d.y * 14;
    for (let i = 0; i < 10; i++) {
      this.particles.push({
        x: fx,
        y: fy,
        vx: d.x * (1.2 + this.rng()) + (this.rng() - 0.5) * 1.4,
        vy: d.y * (1.2 + this.rng()) - 0.4 + (this.rng() - 0.5),
        life: 0.22 + this.rng() * 0.18,
        color: "#fff8e0",
        size: 2 + this.rng() * 3,
      });
    }
    this.blasts.push({ x: fx, y: fy, r: 4, max: 18, t: 0 });
    let hit = false;
    for (const o of this._worms()) {
      if (!o.alive || o === w) continue;
      const dx = o.x - w.x;
      const dy = o.y - w.y;
      const dist = Math.hypot(dx, dy);
      const forward = dx * w.facing >= -14;
      if (dist < reach + 8 && (forward || dist < 22)) {
        this._hurt(o, 22, w.facing * 7.2, -2.6, "被击飞", true);
        this.watch = { x: fx, y: fy };
        hit = true;
      }
    }
    if (!hit) {
      this._log(w.name + " 打空了", w.team, "hurt");
      this.watch = { x: fx, y: fy };
    }
    this._afterShot(true);
  }

  _shootRope() {
    const w = this.cur;
    if (!w || !w.alive) return false;
    // 已有绳子：再点一次开火 = 松开绳子
    if (w.rope) {
      w.rope = null;
      w.vy = Math.min(w.vy, 0);
      this._log(w.name + " 松开绳子", this.turnTeam);
      return true;
    }
    const d = aimDir(w);
    const step = 2;
    const max = 460;
    let x = w.x + d.x * 10;
    let y = w.y - 14 + d.y * 10;
    let hooked = false;
    let ax = x;
    let ay = y;
    const n = Math.ceil(max / step);
    for (let i = 0; i < n; i++) {
      const nx = x + d.x * step;
      const ny = y + d.y * step;
      if (nx < 1 || nx > WORLD_W - 2 || ny < 1) break;
      if (this.t.solid(nx, ny)) {
        ax = x;
        ay = y;
        for (let k = 0; k < 6; k++) {
          const hx = x + d.x * (k * 0.3);
          const hy = y + d.y * (k * 0.3);
          if (this.t.solid(hx, hy)) break;
          ax = hx;
          ay = hy;
        }
        hooked = true;
        break;
      }
      x = nx;
      y = ny;
    }
    if (!hooked) {
      this._log("绳子没钩住", this.turnTeam);
      for (let i = 0; i < 8; i++) {
        const t = i / 8;
        this.particles.push({
          x: w.x + d.x * 40 * t,
          y: w.y - 14 + d.y * 40 * t,
          vx: 0,
          vy: 0.2,
          life: 0.28,
          color: "#e8d8a0",
          size: 2,
        });
      }
      this.phase = "control";
      return false;
    }
    this._consume();
    w.moved = true;
    w.grounded = false;
    w.rope = { ax, ay, len: Math.max(40, Math.hypot(w.x - ax, w.y - ay)) };
    Sfx.rope();
    this.phase = "control";
    return true;
  }

  _startJetpack() {
    const w = this.cur;
    if (!w || !w.alive) return;
    if (this.jetOn) {
      this.jetOn = false;
      this._banner("喷气关闭");
      return;
    }
    if (this.ammo.jetpack <= 0) return;
    this._consume();
    this.jetOn = true;
    this.jetFuel = 100;
    w.moved = true;
    w.grounded = false;
    this.camHold = false;
    this.watch = null;
    this._lookAt(w);
    this._banner("喷气背包");
    this._log(w.name + " 启动喷气背包", w.team);
    this.hooks.onWeapon && this.hooks.onWeapon(this.weapon);
  }

  _jetTick(fireHeld, up) {
    const w = this.cur;
    if (!w || !w.alive || !this.jetOn) return;
    const thrusting = fireHeld || up || this.keys.Space;
    if (thrusting && this.jetFuel > 0) {
      const d = aimDir(w);
      w.vx += d.x * 0.38;
      w.vy += d.y * 0.46 - GRAVITY * 0.85;
      w.vx = clamp(w.vx, -6.5, 6.5);
      w.vy = clamp(w.vy, -7.2, 8);
      w.grounded = false;
      this.jetFuel -= 64 * STEP;
    } else {
      this.jetFuel -= 12 * STEP;
    }
    if (this.jetFuel <= 0) {
      this.jetFuel = 0;
      this.jetOn = false;
      this._banner("燃料耗尽");
    }
  }

  setAimSlide(norm) {
    if (!this.cur || !this._canControl()) return;
    this.cur.aim = clamp(90 - norm * 180, -90, 90);
  }

  _placeGirder() {
    if (this.ammo.girder <= 0) return;
    const w = this.cur;
    const d = aimDir(w);
    const x = w.x + d.x * 40;
    const y = w.y - 8 + d.y * 40;
    // 桥板不能直接戳进固体地形
    if (this.t.solid(x, y)) {
      this._banner("这里架不了桥板");
      return;
    }
    this.t.addGirder(x, y, 86, 12, this.girderAng);
    this._consume();
    Sfx.click();
    this._log("架起桥板", this.turnTeam);
    this._lookAt({ x, y: y + 40 });
    this._afterShot(false);
  }

  _skip() {
    if (this.phase !== "control" && this.phase !== "start") return;
    this._log(this.cur.name + " 跳过回合", this.turnTeam);
    this.phase = "end";
    this.phaseT = 0;
  }

  _surrender() {
    if (this.phase !== "control") return;
    if (!this.surrenderArmed) {
      this._banner("再点一次开火确认投降", 2200);
      return;
    }
    this.surrenderArmed = false;
    for (const w of this.teams[this.turnTeam]) {
      if (w.alive) this._kill(w, "投降了");
    }
  }

  _doSurrender() {
    this.surrenderArmed = true;
    this._surrender();
  }

  _worldClick(wx, wy) {
    if (this.phase !== "control") return;
    if (!this._canControl() && !this._aiControl()) return;
    if (this.pending !== "airstrike" && this.pending !== "teleport") return;
    // 落点夹到世界边界内
    wx = clamp(wx, 40, WORLD_W - 40);
    wy = clamp(wy, 60, this.t.waterY - 30);
    if (!this.pendingMark) {
      if (this.pending === "teleport" && Math.hypot(wx - this.cur.x, wy - this.cur.y) > TELEPORT_RANGE) {
        this._banner("超出传送范围（最远 " + TELEPORT_RANGE + "）");
        return;
      }
      if (this.pending === "teleport" && (this.t.solid(wx, wy) || this.t.solid(wx, wy - 24) || this.t.solid(wx, wy - 28) || wy > this.t.waterY - 20)) {
        this._banner("这里不能传送");
        return;
      }
      this.pendingMark = { x: wx, y: wy };
      this._banner("再点一次确认目标");
      return;
    }
    const x = this.pendingMark.x;
    const y = this.pendingMark.y;
    if (this.pending === "airstrike") {
      if (this.ammo.airstrike <= 0) return;
      this._consume();
      this._airstrike(x);
      this.pending = null;
      this.pendingMark = null;
      this._afterShot(true);
    } else if (this.pending === "teleport") {
      if (this.ammo.teleport <= 0) return;
      if (this.t.solid(x, y) || this.t.solid(x, y - 24) || this.t.solid(x, y - 28) || y > this.t.waterY - 20) {
        this._banner("这里不能传送");
        this.pendingMark = null;
        return;
      }
      this._consume();
      const fromX = this.cur.x;
      const fromY = this.cur.y;
      this.cur.x = x;
      this.cur.y = y;
      this.cur.vx = 0;
      this.cur.vy = 0;
      this._settleUnit(this.cur);
      this._startTeleport(fromX, fromY, this.cur.x, this.cur.y);
      Sfx.whoosh();
      this.pending = null;
      this.pendingMark = null;
      this._afterShot(false);
      this.retreat = RETREAT;
      this.phase = "retreat";
      this._lookAt(this.cur);
    }
  }

  _startTeleport(fromX, fromY, toX, toY) {
    const w = this.cur;
    if (w) {
      w.teleHide = true;
      w.invuln = Math.max(w.invuln || 0, 0.7);
    }
    this.teleFx = { fromX, fromY, toX, toY, t: 0, dur: 0.72, burst: false };
    for (let i = 0; i < 16; i++) {
      this.particles.push({
        x: fromX + (this.rng() - 0.5) * 16,
        y: fromY - 10 + (this.rng() - 0.5) * 10,
        vx: (this.rng() - 0.5) * 2.2,
        vy: -1.4 - this.rng() * 2.4,
        life: 0.4 + this.rng() * 0.25,
        color: i % 2 ? "#9dff8a" : "#e8ffe0",
        size: 2 + this.rng() * 2.4,
      });
    }
  }

  _updateTeleport() {
    const fx = this.teleFx;
    if (!fx) return;
    fx.t += STEP;
    if (!fx.burst && fx.t >= 0.28) {
      fx.burst = true;
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        this.particles.push({
          x: fx.toX + Math.cos(a) * 6,
          y: fx.toY - 10 + Math.sin(a) * 6,
          vx: Math.cos(a) * (1.4 + this.rng()),
          vy: Math.sin(a) * (1.4 + this.rng()) - 0.6,
          life: 0.4 + this.rng() * 0.2,
          color: i % 2 ? "#7dff6a" : "#fff8e0",
          size: 2 + this.rng() * 2,
        });
      }
    }
    if (fx.t >= fx.dur) {
      if (this.cur) this.cur.teleHide = false;
      this.teleFx = null;
    }
  }

  _nearestEnemyPoint(from) {
    const team = from && from.team != null ? 1 - from.team : 1 - this.turnTeam;
    let best = null;
    let bd = 1e9;
    for (const e of this.teams[team] || []) {
      if (!e.alive) continue;
      const d = Math.hypot(e.x - (from ? from.x : 0), e.y - 10 - (from ? from.y : 0));
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    if (!best) return null;
    return { x: best.x, y: Math.min(best.y - 12, this.t.waterY - 48) };
  }

  _homingAimPoint(p) {
    const t = this.homeTarget;
    if (!t) return null;
    if (t.alive) return { x: t.x, y: Math.min(t.y - 12, this.t.waterY - 48) };
    if (t.x != null) return { x: t.x, y: t.y };
    return null;
  }

  _homingTap(wx, wy) {
    if (this.weapon !== "homing" || this.phase !== "control") return false;
    if (!this._canControl() && !this._aiControl()) return false;
    const y = Math.min(wy, this.t.waterY - 12);
    // 优先：14px 内命中敌方虫子则锁虫子对象（会跟随目标移动）
    const foe = this._hitWorm(wx, y, this.cur, true);
    if (foe && foe.team !== this.cur.team) {
      this.homeTarget = foe;
      this.homeMark = { x: foe.x, y: Math.min(foe.y - 12, this.t.waterY - 48) };
      this._banner("已锁定 " + foe.name);
    } else {
      this.homeTarget = { x: wx, y };
      this.homeMark = { x: wx, y };
      this._banner("目标已锁定，可以开火");
    }
    this.homeLocked = true;
    Sfx.select();
    return true;
  }

  _airstrike(tx) {
    const dir = this.cur.facing;
    const plane = {
      x: dir > 0 ? -80 : WORLD_W + 80,
      y: 70,
      vx: dir * 6.5,
      drops: [0, 1, 2, 3, 4].map((i) => tx - dir * 56 + i * 28 * dir),
      dropped: 0,
      team: this.turnTeam,
    };
    this.planes.push(plane);
    Sfx.whoosh();
  }

  _updatePlanes() {
    for (const p of this.planes) {
      p.x += p.vx;
      while (p.dropped < p.drops.length && ((p.vx > 0 && p.x >= p.drops[p.dropped]) || (p.vx < 0 && p.x <= p.drops[p.dropped]))) {
        this.projectiles.push(this._proj({
          x: p.x,
          y: p.y + 8,
          vx: p.vx * 0.15,
          vy: 2.2,
          kind: "strike",
          wind: 0.5,
          bounce: 0,
          dmg: 30,
          blast: 36,
          owner: this.cur,
        }));
        p.dropped += 1;
      }
    }
    this.planes = this.planes.filter((p) => p.x > -120 && p.x < WORLD_W + 120 && p.dropped < 20);
  }

  _updateProj() {
    const next = [];
    for (const p of this.projectiles) {
      const wf = p.wind != null ? p.wind : windFactor(p.kind);
      p.airT = (p.airT || 0) + STEP;
      const wx = windPush(this.wind, wf, p.airT);
      if (p.homing && p.airT >= (p.cruise || 0.42)) {
        const aim = this._homingAimPoint(p);
        if (aim) {
          let ty = aim.y;
          const water = this.t.waterY;
          if (ty > water - 48) ty = water - 48;
          if (p.y > water - 70) ty = Math.min(ty, water - 90);
          const want = Math.atan2(ty - p.y, aim.x - p.x);
          let have = Math.atan2(p.vy, p.vx);
          let diff = angNorm(((want - have) * 180) / Math.PI);
          const max = this._aiControl() ? 7.2 : 6.4;
          diff = clamp(diff, -max, max);
          have += (diff * Math.PI) / 180;
          const sp = Math.max(6.2, Math.hypot(p.vx, p.vy) * 0.998);
          p.vx = Math.cos(have) * sp;
          p.vy = Math.sin(have) * sp;
          p.vx += wx * 0.55;
          p.vy += GRAVITY * 0.28;
        } else {
          p.vx += wx;
          p.vy += GRAVITY;
        }
      } else {
        p.vx += wx;
        p.vy += GRAVITY;
      }
      if (p.grace > 0) p.grace -= 1;
      if (p.kind === "bazooka" || p.kind === "homing" || p.kind === "strike") {
        p.spin = Math.atan2(p.vy, p.vx);
        if (((this.time * 40) | 0) !== (((this.time - STEP) * 40) | 0)) {
          this.particles.push({
            x: p.x - Math.cos(p.spin) * 10,
            y: p.y - Math.sin(p.spin) * 10,
            vx: -Math.cos(p.spin) * 0.4 + (this.rng() - 0.5) * 0.5,
            vy: -Math.sin(p.spin) * 0.4 + (this.rng() - 0.5) * 0.5 - 0.15,
            life: 0.35 + this.rng() * 0.2,
            color: this.rng() < 0.45 ? "#ffb040" : "#d8d8d8",
            size: 2 + this.rng() * 2.5,
          });
        }
      } else {
        p.spin += p.vx * 0.25;
      }
      let dead = false;
      if (!isFinite(p.vx) || !isFinite(p.vy)) continue;
      const steps = Math.min(16, Math.max(1, Math.ceil(Math.hypot(p.vx, p.vy)) || 1));
      for (let s = 0; s < steps; s++) {
        p.x += p.vx / steps;
        p.y += p.vy / steps;
        if (p.x < -100 || p.x > WORLD_W + 100 || p.y < -220) {
          this.watch = { x: Math.max(40, Math.min(WORLD_W - 40, p.x)), y: Math.max(40, Math.min(this.t.waterY - 40, p.y)) };
          dead = true;
          break;
        }
        if (p.y > this.t.waterY + 6) {
          // 对照百战天虫：任何投掷物落水都不爆炸，只溅水花
          this._splash(p.x, this.t.waterY);
          dead = true;
          break;
        }
        const hitW = this._hitWorm(p.x, p.y, p.owner, p.kind === "homing");
        const hitT = this.t.solid(p.x, p.y);
        if (hitT || hitW) {
          if (p.bounce > 0 && !hitW) {
            let nx = (this.t.solid(p.x + 2, p.y) ? 1 : 0) - (this.t.solid(p.x - 2, p.y) ? 1 : 0);
            let ny = (this.t.solid(p.x, p.y + 2) ? 1 : 0) - (this.t.solid(p.x, p.y - 2) ? 1 : 0);
            let nl = Math.hypot(nx, ny);
            if (nl < 0.01) {
              nx = 0;
              ny = 1;
              nl = 1;
            }
            const ux = nx / nl;
            const uy = ny / nl;
            const dot = p.vx * ux + p.vy * uy;
            p.vx = (p.vx - 2 * dot * ux) * p.bounce;
            p.vy = (p.vy - 2 * dot * uy) * p.bounce;
            p.x -= ux * 3;
            p.y -= uy * 3;
            if (Math.hypot(p.vx, p.vy) < 0.8) {
              p.vx = 0;
              p.vy = 0;
            }
            Sfx.bounce();
          } else {
            this._detonate(p);
            dead = true;
            break;
          }
        }
      }
      if (!dead && p.fuse > 0) {
        p.fuse -= STEP;
        if (p.fuse <= 0) {
          this._detonate(p);
          dead = true;
        }
      }
      if (!dead) next.push(p);
    }
    this.projectiles = next.concat(this.spawnQ);
    this.spawnQ = [];
  }

  _hitWorm(x, y, owner, neverOwner) {
    for (const w of this._worms()) {
      if (!w.alive) continue;
      if (w === owner && (neverOwner || w.invuln > 0)) continue;
      if (Math.hypot(w.x - x, w.y - 10 - y) < 11) return w;
    }
    return null;
  }

  _detonate(p) {
    if (p.kind === "cluster") {
      this._explode(p.x, p.y, 28, 20, 28, p.owner);
      this._log("集束炸弹分裂", p.owner && p.owner.team, "hurt");
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i - 2) * 0.42;
        this.spawnQ.push(this._proj({
          x: p.x + Math.cos(a) * 8,
          y: p.y - 8 + Math.sin(a) * 4,
          vx: Math.cos(a) * 3.6,
          vy: Math.sin(a) * 3.2 - 2.2,
          kind: "bomblet",
          wind: 0.3,
          bounce: 0.45,
          fuse: 0.8 + this.rng() * 0.5,
          dmg: 18,
          blast: 26,
          owner: p.owner,
          r: 2,
          grace: 14,
        }));
      }
      return;
    }
    if (p.kind === "banana") {
      this._explode(p.x, p.y, 30, 22, 30, p.owner);
      this._log("香蕉炸弹分裂为 5 枚小子弹", p.owner && p.owner.team, "hurt");
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i - 2) * 0.55 + (this.rng() - 0.5) * 0.2;
        this.spawnQ.push(this._proj({
          x: p.x + Math.cos(a) * 10,
          y: p.y - 10,
          vx: Math.cos(a) * (3.4 + this.rng() * 1.8),
          vy: Math.sin(a) * 2.2 - 4.2,
          kind: "peel",
          wind: 0.35,
          bounce: 0.62,
          fuse: 1.35 + this.rng() * 0.55,
          dmg: 24,
          blast: 32,
          owner: p.owner,
          r: 3,
          grace: 16,
        }));
      }
      return;
    }
    this._explode(p.x, p.y, p.blast || 30, p.dmg || 22, p.blast || 30, p.owner, p.kind === "holy");
  }

  _explode(x, y, rad, dmg, knockR, owner, holy) {
    this.t.carve(x, y, rad);
    this.blasts.push({ x, y, r: 4, max: rad, t: 0 });
    this.shake = holy ? 18 : 10;
    if (holy) Sfx.bigExplode();
    else Sfx.explode();
    this._lookAt({ x, y });
    this.watch = { x, y };
    for (let i = 0; i < 18; i++) {
      const a = this.rng() * Math.PI * 2;
      const sp = 1 + this.rng() * 4;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 2,
        life: 0.5 + this.rng() * 0.5,
        color: holy ? "#ffe56a" : "#ffb040",
        size: 2 + this.rng() * 3,
      });
    }
    for (const w of this._worms()) {
      if (!w.alive) continue;
      const dist = Math.hypot(w.x - x, w.y - 10 - y);
      if (dist < knockR + 8) {
        const fall = 1 - dist / (knockR + 8);
        const d = Math.max(1, (dmg * fall) | 0);
        const nx = (w.x - x) / (dist || 1);
        const ny = (w.y - 10 - y) / (dist || 1);
        this._hurt(w, d, nx * 6 * fall, ny * 6 * fall - 2, "被炸到");
      }
    }
    for (const m of this.t.mines) {
      if (m.boom || !m.armed) continue;
      const dist = Math.hypot(m.x - x, m.y - y);
      if (dist < rad + 16) {
        const fall = 1 - dist / (rad + 16);
        const nx = (m.x - x) / (dist || 1);
        const ny = (m.y - y) / (dist || 1);
        m.vx = (m.vx || 0) + nx * 7.2 * fall;
        m.vy = (m.vy || 0) + ny * 7.2 * fall - 2.4;
        if (!(m.fuse > 0)) m.fuse = 1;
      }
    }
    this.crates = this.crates.filter((c) => {
      if (c.dead) return false;
      if (Math.hypot(c.x - x, c.y - y) < rad) {
        c.dead = true;
        if (c.kind === "health") this._explode(c.x, c.y, 12, 0, 12, owner);
        return false;
      }
      return true;
    });
  }

  _hurt(w, dmg, kvx, kvy, why, ignoreInv) {
    if (!w.alive || dmg <= 0) return;
    if (w.invuln > 0 && !ignoreInv) return;
    w.hp -= dmg;
    w.vx += kvx || 0;
    w.vy += kvy || 0;
    w.grounded = false;
    w.blink = 0.28;
    this.floaters.push({ x: w.x, y: w.y - 28, text: "-" + dmg, t: 0.9, col: "#ffee88" });
    Sfx.hit();
    if (!this.watch) this.watch = { x: w.x, y: w.y };
    if (w.team === this.turnTeam && !this.ended) {
      this.skipRetreat = true;
      this.charging = false;
      this.jetOn = false;
      if (this.phase === "control" || this.phase === "retreat" || this.phase === "start" || this.phase === "tool") {
        this.phase = "action";
        this.phaseT = 0;
      }
    }
    if (w.hp <= 0) this._kill(w, why);
  }

  _kill(w, why) {
    if (!w.alive) return;
    w.alive = false;
    w.hp = 0;
    w.rope = null;
    Sfx.death();
    this._log(w.name + " " + (why || "阵亡"), w.team);
    for (let i = 0; i < 12; i++) {
      this.particles.push({
        x: w.x,
        y: w.y - 10,
        vx: (this.rng() - 0.5) * 4,
        vy: -this.rng() * 4,
        life: 0.7,
        color: w.team ? "#7eb7ff" : "#ff8d74",
        size: 3,
      });
    }
    if (w === this.cur) {
      this.charging = false;
      this.jetOn = false;
      this.skipRetreat = true;
      if (this.phase === "control" || this.phase === "retreat" || this.phase === "tool") {
        this.phase = "action";
        this.phaseT = 0;
      }
    }
    this._checkWin();
  }

  _drown(w) {
    if (!w.alive) return;
    this._splash(w.x, this.t.waterY);
    this._kill(w, "掉进水里了");
  }

  _splash(x, y) {
    Sfx.splash();
    for (let i = 0; i < 10; i++) {
      this.particles.push({
        x,
        y,
        vx: (this.rng() - 0.5) * 3,
        vy: -1 - this.rng() * 3,
        life: 0.5,
        color: "#b8e4ff",
        size: 2,
      });
    }
  }

  _updateCrates() {
    for (const c of this.crates) {
      if (c.chute && !c.grounded) {
        c.vy = Math.min((c.vy || 0) + GRAVITY * 0.07, 1.05);
        c.sway = (c.sway || 0) + STEP * 1.8;
        c.x += Math.sin(c.sway) * 0.28 + this.wind * 0.13;
        if (c.x < 24) c.x = 24;
        if (c.x > WORLD_W - 24) c.x = WORLD_W - 24;
      } else {
        c.vy += GRAVITY;
      }
      c.y += c.vy;
      if (c.y > this.t.waterY + 4) {
        c.dead = true;
        this._splash(c.x, this.t.waterY);
        continue;
      }
      if (this.t.solid(c.x, c.y + 8)) {
        c.vy = 0;
        c.chute = false;
        c.grounded = true;
        while (this.t.solid(c.x, c.y + 8)) c.y -= 1;
      }
      for (const w of this._worms()) {
        if (!w.alive) continue;
        if (Math.hypot(w.x - c.x, w.y - c.y) < 16) {
          if (c.kind === "health") {
            const add = this.sudden ? 0 : 25;
            w.hp = Math.min(w.maxHp, w.hp + add);
            this.floaters.push({ x: w.x, y: w.y - 24, text: "+" + add, t: 0.8, col: "#9dff8a" });
          } else {
            const gun = CRATE_WEAPONS[(this.rng() * CRATE_WEAPONS.length) | 0];
            const bag = this.ammoBags[w.team];
            bag[gun] = bag[gun] === Infinity ? Infinity : (bag[gun] || 0) + 1;
            this._log((w.team ? "伊军" : "美军") + " 空投补给：" + WEAPON_LIST.find((x) => x.id === gun).name, w.team);
            this.hooks.onWeapon && this.hooks.onWeapon(this.weapon);
          }
          c.dead = true;
          Sfx.crate();
        }
      }
    }
    this.crates = this.crates.filter((c) => !c.dead && c.y < WORLD_H + 20);
  }

  _updateMines() {
    const boom = [];
    for (const m of this.t.mines) {
      if (m.boom) continue;
      m.vx = m.vx || 0;
      m.vy = m.vy || 0;
      // 未 armed 的地雷：布置引信倒计时，结束后 armed
      if (!m.armed) {
        m.fuse = (m.fuse || 0) - STEP;
        if (m.fuse <= 0) {
          m.armed = true;
          m.fuse = 0;
        }
        continue;
      }
      m.vy += GRAVITY;
      m.x += m.vx;
      if (this.t.solid(m.x, m.y)) {
        m.x -= m.vx;
        m.vx *= -0.42;
      }
      m.y += m.vy;
      if (this.t.solid(m.x, m.y + 6)) {
        m.y -= m.vy;
        if (m.vy > 2) m.vy *= -0.34;
        else m.vy = 0;
        m.vx *= 0.58;
        while (this.t.solid(m.x, m.y + 6) && m.y > 2) m.y -= 1;
      }
      if (m.x < 10) {
        m.x = 10;
        m.vx = Math.abs(m.vx) * 0.4;
      }
      if (m.x > WORLD_W - 10) {
        m.x = WORLD_W - 10;
        m.vx = -Math.abs(m.vx) * 0.4;
      }
      if (m.y > this.t.waterY) {
        m.boom = true;
        continue;
      }
      // 触发引信：虫子靠近后 1 秒爆炸
      if (m.fuse > 0) {
        m.fuse -= STEP;
        if (m.fuse <= 0) {
          m.boom = true;
          boom.push(m);
        }
        continue;
      }
      if (this.time < 2.8) continue;
      for (const w of this._worms()) {
        if (!w.alive) continue;
        // 同队虫子不触发自己放的雷
        if (m.owner !== undefined && w.team === m.owner) continue;
        if (Math.hypot(w.x - m.x, w.y - 8 - m.y) < 20) {
          // 只在未触发时设引信，避免每帧重置
          if (m.fuse <= 0) m.fuse = 0.5;
          break;
        }
      }
    }
    for (const m of boom) this._explode(m.x, m.y, 40, 50, 45, null);
  }

  _updateParticles() {
    for (const p of this.particles) {
      p.vy += 0.12;
      p.x += p.vx;
      p.y += p.vy;
      p.life -= STEP;
    }
    this.particles = this.particles.filter((p) => p.life > 0).slice(-120);
    for (const f of this.floaters) {
      f.y -= 0.4;
      f.t -= STEP;
    }
    this.floaters = this.floaters.filter((f) => f.t > 0);
    for (const b of this.blasts) {
      b.t += STEP;
      b.r = lerp(4, b.max, Math.min(1, b.t / 0.18));
    }
    this.blasts = this.blasts.filter((b) => b.t < 0.35);
  }

  _quiet() {
    if (this.projectiles.length) return false;
    if (this.spawnQ.length) return false;
    if (this.uziLeft > 0) return false;
    if (this.planes.some((p) => p.dropped < p.drops.length)) return false;
    if (this.toolT > 0) return false;
    if (this.teleFx) return false;
    if (this.blasts.length) return false;
    for (let i = 0; i < this.t.mines.length; i++) {
      const m = this.t.mines[i];
      if (!m.boom && m.fuse > 0) return false;
    }
    for (const w of this._worms()) {
      if (!w.alive || w.rope) continue;
      if (Math.abs(w.vy) > 1.2 || Math.abs(w.vx) > 1.8) return false;
    }
    return true;
  }

  _enterControl() {
    this.watch = null;
    this.phase = "control";
    this.timer = this.turnTime;
    this.shotgunLeft = 0;
    this.ai = { t: 0, stage: 0, aimTo: this.cur ? this.cur.aim : 30, pow: 70, fired: false, life: 0, tries: 0, walkT: 0, jumped: false };
    this.surrenderArmed = false;
    if (this.cur) this._lookAt(this.cur);
  }

  _turn() {
    if (this.ended) return;
    if (this.phase === "tool") {
      this._toolTick();
      return;
    }
    if (this.phase === "start") {
      this.phaseT += STEP;
      const aiTurn = this.cfg.vs === "ai" && this.cfg.mode !== "train" && this.turnTeam !== this.playerTeam;
      if (this.watch && (this._quiet() || this.phaseT > (aiTurn ? 1.1 : 2.4))) {
        this.watch = null;
        this._lookAt(this.cur);
      }
      const ready = aiTurn ? 0.45 : 1.05;
      if (this.phaseT > ready && this.inputLock <= 0 && !this.watch) {
        this._enterControl();
      } else if (this.phaseT > (aiTurn ? 1.3 : 2.8)) {
        this._enterControl();
      }
      return;
    }
    if (this.phase === "control") {
      const shotHeld = this.charging || this.shotStarted;
      if (this.cfg.mode !== "train" && !shotHeld) this.timer -= STEP;
      if (!shotHeld && this.timer <= 5 && this.timer > 0 && ((this.timer * 2) | 0) !== (((this.timer + STEP) * 2) | 0)) Sfx.clock();
      if (this.timer <= 0 && !shotHeld) {
        this._log("回合超时，交换行动方", this.turnTeam, "turn");
        this.phase = "end";
        this.phaseT = 0;
      }
      return;
    }
    if (this.phase === "action") {
      this.phaseT += STEP;
      if (this._quiet() || this.phaseT > 6) {
        if (this.skipRetreat || !this.cur || !this.cur.alive) {
          this.phase = "end";
          this.phaseT = 0;
        } else {
          this.phase = "retreat";
          this.retreat = this.cfg.mode === "train" ? 0.2 : RETREAT;
          this.phaseT = 0;
          this._setHudDim(false);
        }
      }
      return;
    }
    if (this.phase === "retreat") {
      if (this.skipRetreat || !this.cur || !this.cur.alive) {
        this.phase = "end";
        this.phaseT = 0;
        return;
      }
      if (this.phaseT === 0) this._banner("还可走位 " + (this.retreat | 0) + " 秒");
      this.phaseT += STEP;
      this.retreat -= STEP;
      if (this.watch && this._quiet()) {
        this.watch = null;
        this._lookAt(this.cur);
      }
      if (this.retreat <= 0 && (this._quiet() || this.phaseT > RETREAT + 2.2)) {
        this.phase = "end";
        this.phaseT = 0;
      }
      return;
    }
    if (this.phase === "end") {
      this.phaseT += STEP;
      if (this.phaseT > 0.35) this._nextTurn();
    }
  }

  _toolTick() {
    const w = this.cur;
    if (!w || !w.alive) {
      this.toolT = 0;
      this._afterShot(true);
      return;
    }
    this.toolT -= STEP;
    const d = aimDir(w);
    // 喷火枪/钻头对前方 22px 内虫子每 0.1s 造成 4-8 伤害
    this.toolHitT = (this.toolHitT || 0) - STEP;
    if (this.toolHitT <= 0) {
      this.toolHitT = 0.1;
      const fx = w.x + d.x * 18;
      const fy = w.y - 8 + d.y * 14;
      for (const o of this._worms()) {
        if (!o.alive || o === w) continue;
        if (Math.hypot(o.x - fx, o.y - 10 - fy) < 22) {
          this._hurt(o, 4 + (this.rng() * 5 | 0), d.x * 1.2, -1.2, this.weapon === "drill" ? "被钻到" : "被烧到");
        }
      }
    }
    if (this.weapon === "torch") {
      if (w.y + d.y * 1.15 > this.t.waterY - 24) {
        this.toolT = 0;
        this._afterShot(true);
        return;
      }
      w.x += d.x * 1.15;
      w.y += d.y * 1.15;
      this.t.torchLine(w.x, w.y - 8, w.x + d.x * 22, w.y - 8 + d.y * 22, 9);
      this.particles.push({
        x: w.x + d.x * 16,
        y: w.y - 8 + d.y * 16,
        vx: d.x * 1.6 + (this.rng() - 0.5),
        vy: d.y * 1.6 - 0.6,
        life: 0.22,
        color: this.rng() < 0.5 ? "#ff7a3a" : "#ffe56a",
        size: 3 + this.rng() * 3,
      });
    } else if (this.weapon === "drill") {
      if (w.y > this.t.waterY - 30) {
        this.toolT = 0;
        this._afterShot(true);
        return;
      }
      w.y += 1.55;
      this.t.carve(w.x, w.y - 4, 10);
      this.particles.push({
        x: w.x + (this.rng() - 0.5) * 8,
        y: w.y,
        vx: (this.rng() - 0.5) * 1.4,
        vy: -1.2 - this.rng(),
        life: 0.28,
        color: "#c4a06a",
        size: 2 + this.rng() * 2,
      });
    }
    if (this.toolT <= 0) this._afterShot(true);
  }

  _nextTurn() {
    if (this.ended) return;
    this.charging = false;
    this.pending = null;
    if (this.cur) this.cur.rope = null;
    const alive0 = this.teams[0].filter((w) => w.alive).length;
    const alive1 = this.teams[1].filter((w) => w.alive).length;
    if (!alive0 || !alive1) return;
    if (this.cfg.mode === "train") {
      this.turnTeam = this.playerTeam;
      if (!this.cur || !this.cur.alive || this.cur.team !== this.playerTeam) {
        this.cur = this.teams[this.playerTeam].find((w) => w.alive);
      }
      this._beginTurn();
      return;
    }
    this.turnTeam = 1 - this.turnTeam;
    if (this.turnTeam === this.playerTeam) {
      this.round += 1;
      if (!this.sudden && this.cfg.mode === "classic" && this.round > 12) {
        this.sudden = true;
        this._banner("突然死亡！");
        for (const w of this._worms()) if (w.alive) w.hp = Math.min(w.hp, 1);
      }
      if (this.sudden) {
        this.t.waterY = Math.max(220, this.t.waterY - 10);
        this.waterRise += 10;
      }
      if (this.round % 2 === 0) this._dropCrate();
    }
    this._rollWind();
    this.cur = this._pickWorm(this.turnTeam);
    this.weapon = this.ammo.bazooka > 0 ? "bazooka" : WEAPON_LIST.find((w) => this.ammo[w.id] > 0).id;
    this._beginTurn();
  }

  _pickWorm(team) {
    const list = this.teams[team].filter((w) => w.alive);
    const used = this.usedWorms[team];
    let pool = list.filter((w) => !used.includes(w));
    if (!pool.length) {
      this.usedWorms[team] = [];
      pool = list;
    }
    const w = pool[0];
    this.usedWorms[team].push(w);
    return w;
  }

  _canPickUnit() {
    if (this.ended) return false;
    if (this.phase !== "control" && this.phase !== "start") return false;
    if (this.cfg.vs === "ai" && this.cfg.mode !== "train" && this.turnTeam !== this.playerTeam) return false;
    if (this.cfg.vs === "hotseat" && this.cfg.mode !== "train" && this.cfg.hotseatPick !== "manual") return false;
    if (!this.cur) return false;
    if (this.shotStarted) return false;
    if (this.cfg.mode === "train") return true;
    if (this.inputLock > 0) return false;
    if (this.cur.moved) return false;
    return true;
  }

  _switchWorm() {
    if (!this._canPickUnit()) return;
    const list = this.teams[this.turnTeam].filter((w) => w.alive);
    if (list.length < 2) return;
    const i = list.indexOf(this.cur);
    this.cur = list[(i + 1) % list.length];
    this.cur.invuln = 0.25;
    this._lookAt(this.cur);
    this._banner(this.cur.name + " 出击", 1600, this.turnTeam);
    Sfx.click();
  }

  _trySelectUnit(wx, wy) {
    const peeking = !!this.peek;
    const team = peeking ? this.peek.team : this.turnTeam;
    let best = null;
    let bd = 40;
    for (const w of this.teams[team] || []) {
      if (!w.alive) continue;
      const d = Math.hypot(w.x - wx, w.y - 12 - wy);
      if (d < bd) {
        bd = d;
        best = w;
      }
    }
    if (!best) return false;
    if (peeking) this.peek = null;
    const canPick = this._canPickUnit() && team === this.turnTeam;
    if (canPick && best !== this.cur) {
      this.cur = best;
      this.cur.invuln = 0.25;
      this._lookAt(this.cur);
      this._banner(best.name + " 出击", 1600, team);
      Sfx.select();
      return true;
    }
    this._lookAt(best);
    return peeking;
  }

  _dropCrate() {
    const x = 80 + this.rng() * (WORLD_W - 160);
    this.crates.push({
      x,
      y: 12,
      vy: 0.35,
      kind: this.rng() < 0.38 ? "health" : "weapon",
      grounded: false,
      chute: true,
      sway: this.rng() * Math.PI * 2,
    });
  }

  _rollWind(force) {
    if (!force && this.windHold > 0) {
      this.windHold -= 1;
      return;
    }
    let w = (this.rng() * 2 - 1) * WIND_MAX;
    w = Math.round(w * 10) / 10;
    if (Math.abs(w) < 0.8) w += w >= 0 ? 1.2 : -1.2;
    if (w > WIND_MAX) w = WIND_MAX;
    if (w < -WIND_MAX) w = -WIND_MAX;
    this.wind = Math.round(w * 10) / 10;
    this.windHold = 1;
    const dir = this.wind > 0.05 ? "→" : this.wind < -0.05 ? "←" : "·";
    this._log("风力 " + dir + " " + Math.abs(this.wind).toFixed(1), this.turnTeam, "wind");
  }

  _checkWin() {
    const a0 = this.teams[0].some((w) => w.alive);
    const a1 = this.teams[1].some((w) => w.alive);
    if (a0 && a1) return;
    const wasEnded = this.ended;
    this.ended = true;
    this.winner = a0 ? 0 : a1 ? 1 : -1;
    if (!wasEnded) {
      if (this.winner === 0) Sfx.win();
      else Sfx.lose();
    }
    const title = this.winner < 0 ? "同归于尽" : this.winner === 0 ? "美军获胜" : "伊军获胜";
    this._banner(title, 1600, this.winner >= 0 ? this.winner : null);
    if (this._winTimer) clearTimeout(this._winTimer);
    this._winTimer = setTimeout(() => {
      this._winTimer = null;
      if (!this.running) return;
      this.pause();
      this.hooks.onGameOver && this.hooks.onGameOver(this.winner, title);
    }, 900);
  }

  _banner(t, ms, team) {
    if (team == null) team = this.turnTeam;
    this.hooks.onBanner && this.hooks.onBanner(t, ms, team);
  }
  _log(t, team, kind) {
    if (team == null) team = this.turnTeam;
    this.hooks.onLog && this.hooks.onLog(t, team, kind);
  }

  _lookAt(o) {
    if (!o) return;
    this.peek = null;
    this.camT.x = o.x;
    this.camT.y = o.y - 100;
  }

  focusTeam(team) {
    const list = this.teams[team].filter((w) => w.alive);
    if (!list.length) return;
    if (!this.peek) {
      this.peek = {
        team,
        t: 2,
        hold: 0,
        saved: { x: this.camX, y: this.camY, tx: this.camT.x, ty: this.camT.y, zoom: this.zoom },
      };
    } else {
      this.peek.team = team;
      this.peek.t = 2;
      this.peek.hold = 0;
    }
    const i = this.peekIdx[team] % list.length;
    this.peekIdx[team] = i + 1;
    const w = list[i];
    this.peek.target = w;
    this.peek.done = false;
    this.camT.x = w.x;
    this.camT.y = w.y - 100;
  }

  _camera() {
    if (this.peek) {
      if (this.peek.done) {
        this.peek.hold -= STEP;
        if (this.peek.hold <= 0) this.peek = null;
      } else {
        this.peek.t -= STEP;
        const w = this.peek.target;
        if (w && w.alive) {
          this.camT.x = w.x;
          this.camT.y = w.y - 100;
        }
        if (this.peek.t <= 0) {
          const s = this.peek.saved;
          this.camT.x = s.tx;
          this.camT.y = s.ty;
          this.zoom = s.zoom;
          this.peek.done = true;
          this.peek.hold = 0.4;
        }
      }
    } else {
      const shot = this.projectiles.length ? this.projectiles[this.projectiles.length - 1] : null;
      const plane = this.planes.length ? this.planes[this.planes.length - 1] : null;
      if (this.jetOn && this.cur && this.cur.alive && !this.pointer.drag && !this.pinch && !this.miniDrag) {
        this.camHold = false;
        this.camT.x = this.cur.x;
        this.camT.y = this.cur.y - 80;
      } else if (shot) {
        this.camT.x = shot.x;
        this.camT.y = shot.y - 40;
      } else if (plane) {
        this.camT.x = plane.x;
        this.camT.y = plane.y + 40;
      } else if (this.watch && this.phase !== "control" && !this.pointer.drag && !this.pinch && !this.miniDrag) {
        this.camT.x = this.watch.x;
        this.camT.y = this.watch.y - 40;
      } else if (!this.camHold && this.cur && this.cur.alive && !this.pointer.drag && !this.pinch && (this.phase === "control" || this.phase === "start" || this.phase === "retreat")) {
        const bias = this.vh > this.vw * 1.15 ? 64 : 36;
        this.camT.x = this.cur.x + bias;
        this.camT.y = this.cur.y - 100;
      }
    }
    const camK = this.jetOn ? 0.22 : 0.12;
    this.camX = lerp(this.camX, this.camT.x, camK);
    this.camY = lerp(this.camY, this.camT.y, camK);
  }

  /* ---------- AI ---------- */
  _aiApplyPlan(plan) {
    const A = this.ai;
    A.plan = plan;
    if (!plan) return;
    A.aimTo = clamp(plan.aim, -80, 80);
    A.pow = clamp(plan.power || 80, 40, 100);
    A.face = plan.face || this.cur.facing || 1;
    A.walkT = plan.walk || 0;
    A.walks = plan.noFire ? (A.walks || 0) + 1 : 0;
    if (plan.wep) this.weapon = plan.wep;
  }

  _aiReposition() {
    const A = this.ai;
    A.stage = 4;
    A.t = 0;
    A.walkT = 0.55 + this.rng() * 0.45;
    A.face = this.rng() < 0.55 ? A.face : -A.face;
    if (A.plan && A.plan.target) {
      A.face = A.plan.target.x >= this.cur.x ? 1 : -1;
      if (this._muzzleBlocked(this.cur)) A.face = -A.face;
    }
  }

  _aiAbort() {
    const me = this.cur;
    if (!me || !me.alive || this.phase !== "control") return;
    this.charging = false;
    this.shotStarted = false;
    this.pending = null;
    this.pendingMark = null;
    this._setHudDim(false);
    this._log(me.name + " 放弃开火", this.turnTeam);
    this._skip();
  }

  _aiTick() {
    if (!this.cur || !this.cur.alive) return;
    const A = this.ai;
    if (!A) return;
    A.t += STEP;
    A.life = (A.life || 0) + STEP;
    if (A.stage === 3 && this.phase === "control" && A.t > 0.35) {
      this._aiAbort();
      return;
    }
    if (A.stage < 3 && A.life > 9) {
      this._aiAbort();
      return;
    }
    if (A.stage === 0 && A.t > 0.1) {
      this._aiApplyPlan(this._aiPlan());
      A.stage = A.walkT > 0.05 ? 4 : 1;
      A.t = 0;
    }
    if (A.stage === 4) {
      if (A.plan && A.plan.crate) {
        const c = this._aiNearbyCrate(this.cur);
        if (!c || A.t > 1.2) {
          A.skipCrate = true;
          this._aiApplyPlan(this._aiPlan());
          A.stage = A.walkT > 0.05 ? 4 : 1;
          A.t = 0;
          return;
        }
        A.face = c.x >= this.cur.x ? 1 : -1;
      }
      const px = this.cur.x;
      const py = this.cur.y;
      this._walk(A.face);
      if (!A.jumped && Math.abs(this.cur.x - px) < 0.05 && Math.abs(this.cur.y - py) < 0.05) {
        A.jumped = true;
        this._jump(false);
      }
      if (A.t >= A.walkT || A.t > 1.2) {
        this._aiApplyPlan(this._aiPlan());
        A.stage = A.walkT > 0.05 ? 4 : 1;
        A.t = 0;
      }
      return;
    }
    if (A.stage === 1) {
      if (A.plan && A.plan.skip) {
        this._aiAbort();
        return;
      }
      if (this.cur.facing !== A.face) this._walk(A.face);
      this.cur.aim = lerp(this.cur.aim, A.aimTo, this.cfg.diff === "easy" ? 0.28 : 0.55);
      if (A.plan && A.plan.target) {
        this.pointer.worldX = A.plan.target.x;
        this.pointer.worldY = A.plan.target.y - 10;
      }
      if (this.weapon === "airstrike" || this.weapon === "teleport") {
        if (A.t > 0.28 && A.plan && A.plan.target) {
          const t = A.plan.target;
          const spot = this.weapon === "teleport" ? this._aiTeleportSpot(this.cur, t) : { x: t.x, y: t.y - 14 };
          if (!spot) {
            this.weapon = "bazooka";
            this._aiReposition();
            return;
          }
          this.pending = this.weapon;
          this.pendingMark = null;
          this._worldClick(spot.x, spot.y);
          if (this.pendingMark) this._worldClick(spot.x, spot.y);
          if (this.pending) {
            this.pending = null;
            this.pendingMark = null;
            A.tries = (A.tries || 0) + 1;
            if (A.tries < 3) {
              this.weapon = "bazooka";
              this._aiReposition();
            } else this._aiAbort();
            return;
          }
          A.stage = 3;
        }
        return;
      }
      if (this.weapon === "homing" && A.plan && A.plan.target) {
        this.homeTarget = A.plan.target;
        this.homeLocked = true;
      }
      if (["punch", "bat", "dynamite", "shotgun", "uzi"].includes(this.weapon)) {
        if (A.t > 0.22) {
          if (this._muzzleBlocked(this.cur) && this.weapon !== "punch" && this.weapon !== "bat" && this.weapon !== "dynamite") {
            A.tries = (A.tries || 0) + 1;
            if (A.tries < 3) this._aiReposition();
            else this._aiAbort();
            return;
          }
          this._tryFire();
          A.stage = this.phase === "control" ? 1 : 3;
          if (A.stage === 1) {
            A.tries = (A.tries || 0) + 1;
            if (A.tries < 3) this._aiReposition();
            else this._aiAbort();
          }
        }
        return;
      }
      if (this._muzzleBlocked(this.cur)) {
        if (A.t > 0.35) {
          A.tries = (A.tries || 0) + 1;
          if (A.tries < 4) this._aiReposition();
          else this._aiAbort();
        }
        return;
      }
      if ((Math.abs(this.cur.aim - A.aimTo) < 2.2 && A.t > 0.16) || A.t > 1.15) {
        A.stage = 2;
        A.t = 0;
        this._beginCharge();
        if (!this.charging) {
          A.tries = (A.tries || 0) + 1;
          if (A.tries < 4) this._aiReposition();
          else this._aiAbort();
        }
      }
    }
    if (A.stage === 2) {
      if (!this.charging) {
        A.tries = (A.tries || 0) + 1;
        if (A.tries < 4) this._aiReposition();
        else this._aiAbort();
        return;
      }
      if (this.power >= A.pow - 1) {
        this._releaseCharge();
        A.stage = 3;
      }
    }
  }

  _aiPlan() {
    const me = this.cur;
    const foes = this.teams[1 - me.team].filter((e) => e.alive);
    if (!foes.length) return null;
    foes.sort((a, b) => {
      const da = Math.hypot(a.x - me.x, a.y - me.y);
      const db = Math.hypot(b.x - me.x, b.y - me.y);
      return a.hp - b.hp || da - db;
    });
    const best = foes[0];
    const bestD = Math.hypot(best.x - me.x, best.y - me.y);
    let near = best;
    let nearD = bestD;
    for (const f of foes) {
      const d = Math.hypot(f.x - me.x, f.y - me.y);
      if (d < nearD) {
        nearD = d;
        near = f;
      }
    }
    const chase = bestD > 240 && nearD < bestD - 120 ? near : best;
    const chaseD = Math.hypot(chase.x - me.x, chase.y - me.y);
    const face = chase.x >= me.x ? 1 : -1;
    me.facing = face;

    const crate = this.ai && this.ai.skipCrate ? null : this._aiNearbyCrate(me);
    if (crate && (this.ai.walks || 0) < 1) {
      const cd = Math.hypot(crate.x - me.x, crate.y - me.y);
      if (cd > 15) {
        return {
          aim: 30,
          power: 70,
          face: crate.x >= me.x ? 1 : -1,
          wep: "bazooka",
          target: best,
          walk: clamp(cd / 70, 0.45, 1.2),
          crate: true,
        };
      }
    }

    if (chaseD < 46) {
      return { aim: 40, power: 10, face, wep: "punch", target: chase, walk: 0 };
    }
    if (chaseD < 54 && this.ammo.bat > 0) {
      return { aim: 12, power: 10, face, wep: "bat", target: chase, walk: 0 };
    }
    if (chaseD < 95 && this.ammo.shotgun > 0) {
      const ang = (Math.atan2(-(chase.y - 10 - (me.y - 16)), chase.x - me.x) * 180) / Math.PI;
      return { aim: clamp(Math.abs(ang), -70, 70), power: 10, face, wep: "shotgun", target: chase, walk: 0 };
    }
    if (chaseD < 110 && this.ammo.uzi > 0) {
      const ang = (Math.atan2(-(chase.y - 10 - (me.y - 16)), chase.x - me.x) * 180) / Math.PI;
      return { aim: clamp(Math.abs(ang), -70, 70), power: 10, face, wep: "uzi", target: chase, walk: 0 };
    }

    if (this.ammo.homing > 0 && this._muzzleBlocked(me)) {
      return { aim: 36, power: 88, face, wep: "homing", target: best, walk: 0 };
    }

    const easy = this.cfg.diff === "easy";
    const cand = this._aiBestShot(me, foes);
    if (cand) {
      const gate = this._aiBlast(cand.wep) * (easy ? 1.2 : 1.02);
      if (cand.dist <= gate) {
        const errA = easy ? 2.5 : this.cfg.diff === "hard" ? 0.4 : 1.2;
        const errP = easy ? 4 : this.cfg.diff === "hard" ? 0.8 : 2.5;
        return {
          aim: cand.aim + (this.rng() - 0.5) * errA,
          power: cand.power + (this.rng() - 0.5) * errP,
          face: cand.face,
          wep: cand.wep,
          target: cand.target,
          walk: 0,
        };
      }
    }

    if (this.ammo.airstrike > 0 && bestD > 220) {
      return { aim: 20, power: 10, face, wep: "airstrike", target: best, walk: 0 };
    }
    // AI 埋雷：移动过一次后，敌人在 200-400px 范围内，且没有好的直瞄射击角度
    if (this.ammo.mine > 0 && (this.ai.walks || 0) >= 1 && bestD > 200 && bestD < 400) {
      const noGoodShot = !cand || cand.dist > this._aiBlast(cand.wep) * (this.cfg.diff === "easy" ? 1.2 : 1.02);
      const mineCount = this.t.mines.filter((m) => !m.boom).length;
      if (noGoodShot && mineCount < 3) {
        return { aim: 30, power: 10, face, wep: "mine", target: best, walk: 0 };
      }
    }
    if (this.ammo.homing > 0) {
      return { aim: 36, power: 88, face, wep: "homing", target: best, walk: 0 };
    }
    if (this.ammo.teleport > 0 && chaseD > 380 && (this.ai.walks || 0) >= 1) {
      const spot = this._aiTeleportSpot(me, chase);
      if (spot && Math.hypot(spot.x - me.x, spot.y - me.y) <= TELEPORT_RANGE) {
        return { aim: 28, power: 82, face, wep: "teleport", target: chase, walk: 0 };
      }
    }
    if ((this.ai.walks || 0) < 4) {
      return { aim: 45, power: 80, face, wep: "bazooka", target: chase, walk: chaseD > 500 ? 1.9 : 1.1, noFire: true };
    }
    return { aim: 45, power: 80, face, wep: "bazooka", target: chase, walk: 0, skip: true };
  }

  _aiBlast(wep) {
    if (wep === "holy") return 92;
    if (wep === "bazooka") return 50;
    return 44;
  }

  _aiSim(me, face, aim, power, wep, fast) {
    const rad = (aim * Math.PI) / 180;
    const dx = face * Math.cos(rad);
    const dy = -Math.sin(rad);
    const thrown = wep !== "bazooka";
    const sp = shotSpeed(wep, power);
    const off = thrown ? 24 : 28;
    let x = me.x + dx * off;
    let y = me.y - (thrown ? 16 : 18) + dy * off;
    let vx = dx * sp;
    let vy = dy * sp;
    let fuse = wep === "holy" ? 3 : this.fuseSet;
    const wf = wep === "holy" ? 0.12 : wep === "bazooka" ? 1 : wep === "grenade" ? 0.06 : 0.4;
    const bounce = wep === "bazooka" ? 0 : wep === "holy" ? 0.28 : 0.62;
    const maxT = thrown ? 300 : 170;
    let airT = 0;
    for (let i = 0; i < maxT; i++) {
      airT += STEP;
      vx += windPush(this.wind, wf, airT);
      vy += GRAVITY;
      const steps = fast ? 1 : Math.min(16, Math.max(1, Math.ceil(Math.hypot(vx, vy)) || 1));
      let hit = null;
      for (let s = 0; s < steps; s++) {
        x += vx / steps;
        y += vy / steps;
        if (x < -80 || x > WORLD_W + 80 || y < -200) return { x, y, blast: false };
        if (y > this.t.waterY + 6) {
          hit = { x, y };
          break;
        }
        if (this.t.solid(x, y)) {
          if (!bounce) {
            hit = { x, y };
            break;
          }
          let nx = (this.t.solid(x + 2, y) ? 1 : 0) - (this.t.solid(x - 2, y) ? 1 : 0);
          let ny = (this.t.solid(x, y + 2) ? 1 : 0) - (this.t.solid(x, y - 2) ? 1 : 0);
          const nl = Math.hypot(nx, ny) || 1;
          const ux = nx / nl;
          const uy = ny / nl;
          const dot = vx * ux + vy * uy;
          vx = (vx - 2 * dot * ux) * bounce;
          vy = (vy - 2 * dot * uy) * bounce;
          x -= ux * 3;
          y -= uy * 3;
          if (Math.hypot(vx, vy) < 0.8) {
            vx = 0;
            vy = 0;
          }
        }
      }
      if (hit) return { x: hit.x, y: hit.y, blast: true };
      if (thrown) {
        fuse -= STEP;
        if (fuse <= 0) return { x, y, blast: true };
      }
    }
    return { x, y, blast: false };
  }

  _aiShotDist(me, face, aim, power, target, wep, fast) {
    const sim = this._aiSim(me, face, aim, power, wep, fast);
    if (!sim.blast) return 1e9;
    const blast = this._aiBlast(wep);
    const margin = wep === "bazooka" ? 12 : 26;
    if (Math.hypot(sim.x - me.x, sim.y - (me.y - 10)) < blast + margin) return 1e9;
    let pen = 0;
    for (const a of this.teams[me.team]) {
      if (!a.alive || a === me) continue;
      if (Math.hypot(sim.x - a.x, sim.y - (a.y - 10)) < blast + 6) pen += 150;
    }
    return Math.hypot(sim.x - target.x, sim.y - (target.y - 10)) + pen;
  }

  _aiSearch(me, target, wep, coarse, seed) {
    const near = target.x >= me.x ? 1 : -1;
    const faces = seed ? [seed.face] : [near, -near];
    const aimStep = coarse ? 8 : this.cfg.diff === "hard" ? 0.5 : 1;
    const powStep = coarse ? 12 : this.cfg.diff === "hard" ? 1 : 2;
    const aimLo = coarse ? 8 : Math.max(4, seed.aim - 6);
    const aimHi = coarse ? 80 : Math.min(84, seed.aim + 6);
    const powLo = coarse ? 40 : Math.max(20, seed.power - 10);
    const powHi = coarse ? 100 : Math.min(100, seed.power + 10);
    let best = null;
    for (const f of faces) {
      for (let aim = aimLo; aim <= aimHi; aim += aimStep) {
        for (let power = powLo; power <= powHi; power += powStep) {
          const dist = this._aiShotDist(me, f, aim, power, target, wep, coarse);
          if (!best || dist < best.dist) best = { aim, power, face: f, dist };
        }
      }
    }
    return best;
  }

  _aiBestShot(me, foes) {
    const easy = this.cfg.diff === "easy";
    const weps = ["bazooka"];
    if (this.ammo.grenade > 0) weps.push("grenade");
    if (!easy && this.ammo.holy > 0) weps.push("holy");
    if (!easy && this.ammo.cluster > 0) weps.push("cluster");
    if (!easy && this.ammo.banana > 0) weps.push("banana");
    const cost = { bazooka: 0, grenade: 12, holy: 6, cluster: 8, banana: 10 };
    const list = easy
      ? [foes.slice().sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0]]
      : foes;
    const cands = [];
    for (let i = 0; i < list.length; i++) {
      const foe = list[i];
      for (const wep of weps) {
        if (i > 0 && wep !== "bazooka") continue;
        const coarse = this._aiSearch(me, foe, wep, true, null);
        if (!coarse) continue;
        const bonus = (1 - foe.hp / 100) * 10;
        cands.push({ ...coarse, wep, target: foe, score: coarse.dist + cost[wep] - bonus });
      }
    }
    cands.sort((a, b) => a.score - b.score);
    let best = null;
    for (const c of cands.slice(0, 2)) {
      const fine = this._aiSearch(me, c.target, c.wep, false, c);
      if (!fine) continue;
      const bonus = (1 - c.target.hp / 100) * 10;
      const score = fine.dist + cost[c.wep] - bonus;
      if (!best || score < best.score) {
        best = { aim: fine.aim, power: fine.power, face: fine.face, wep: c.wep, target: c.target, dist: fine.dist, score };
      }
    }
    if (best) return best;
    return cands[0] || null;
  }

  _aiNearbyCrate(me) {
    let best = null;
    let bestD = 210;
    for (let i = 0; i < this.crates.length; i++) {
      const c = this.crates[i];
      if (c.dead) continue;
      if (c.y > this.t.waterY - 12) continue;
      const d = Math.hypot(c.x - me.x, c.y - me.y);
      if (d >= bestD) continue;
      if (c.grounded && Math.abs(c.y - me.y) > 40) continue;
      if (c.grounded && this._frontWall(me, c.x >= me.x ? 1 : -1) && Math.abs(c.x - me.x) < 48) continue;
      bestD = d;
      best = c;
    }
    return best;
  }

  _aiTeleportSpot(me, target) {
    const now = Math.hypot(target.x - me.x, target.y - me.y);
    if (now < 280) return null;
    const dir = me.x < target.x ? -1 : 1;
    for (const dist of [140, 180, 220, 100]) {
      const x = target.x + dir * dist;
      const y = target.y;
      if (this.t.solid(x, y) || this.t.solid(x, y - 12) || y >= this.t.waterY - 24) continue;
      const after = Math.hypot(target.x - x, target.y - y);
      if (after < now - 100) return { x, y };
    }
    return null;
  }

  /* ---------- input pointer ---------- */
  _bindPointer() {
    const cv = this.cv;
    cv.style.touchAction = "none";
    cv.oncontextmenu = (e) => e.preventDefault();
    cv.onpointerdown = (e) => {
      try {
        cv.setPointerCapture(e.pointerId);
      } catch (err) {}
      this.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.ptrs.size >= 2) {
        this._startPinch();
        this.pointer.down = false;
        this.pointer.drag = false;
        this.pointer.ignoreTap = true;
        return;
      }
      const r = cv.getBoundingClientRect();
      this.pointer.down = true;
      this.pointer.px = e.clientX;
      this.pointer.py = e.clientY;
      this.pointer.drag = false;
      this._updPtr(e, r);
      this.pointer.charge = false;
      this.pointer.ignoreTap = false;
      this.teamBarTap = -1;
      const teamHit = this._hitTeamBar(e.clientX, e.clientY);
      if (teamHit >= 0) {
        this.teamBarTap = teamHit;
        this.pointer.ignoreTap = true;
        this.miniDrag = false;
        this.windDrag = false;
      } else if (this._hitMini(e.clientX, e.clientY)) {
        this.miniDrag = true;
        this.pointer.ignoreTap = true;
        this.pointer.drag = true;
        this._miniLook(e.clientX, e.clientY);
      } else if (this._hitWind(e.clientX, e.clientY)) {
        this.windDrag = true;
        this.pointer.ignoreTap = true;
        this.pointer.drag = true;
        this._setWindFromPointer(e.clientX);
      } else {
        this.miniDrag = false;
        this.windDrag = false;
      }
    };
    cv.onpointermove = (e) => {
      if (this.ptrs.has(e.pointerId)) this.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.ptrs.size >= 2 && this.pinch) {
        this._updatePinch();
        return;
      }
      if (this.teamBarTap >= 0) return;
      if (this.miniDrag) {
        this._miniLook(e.clientX, e.clientY);
        return;
      }
      if (this.windDrag) {
        this._setWindFromPointer(e.clientX);
        return;
      }
      const r = cv.getBoundingClientRect();
      this._updPtr(e, r);
      if (this.projectiles.some((p) => p.homing)) return;
      if (!this.pointer.down) return;
      const dx = e.clientX - this.pointer.px;
      const dy = e.clientY - this.pointer.py;
      if (Math.abs(dx) + Math.abs(dy) > 10 || e.buttons === 2) {
        this.pointer.drag = true;
        this.camHold = true;
        const z = this._view().z;
        this.camT.x -= dx / z;
        this.camT.y -= dy / z;
        this.camX = this.camT.x;
        this.camY = this.camT.y;
        this.pointer.px = e.clientX;
        this.pointer.py = e.clientY;
      }
    };
    this._ptrUp = (e) => {
      if (e && e.pointerId != null) this.ptrs.delete(e.pointerId);
      if (this.ptrs.size < 2) this.pinch = null;
      if (this.ptrs.size === 0) {
        const tap =
          this.pointer.down &&
          !this.pointer.drag &&
          !this.pointer.ignoreTap &&
          !(e && (e.type === "pointercancel" || e.type === "touchcancel"));
        const wx = this.pointer.worldX;
        const wy = this.pointer.worldY;
        this.pointer.down = false;
        this.pointer.charge = false;
        this.pointer.drag = false;
        this.pointer.ignoreTap = false;
        this.miniDrag = false;
        this.windDrag = false;
        if (this.teamBarTap >= 0) {
          const team = this.teamBarTap;
          this.teamBarTap = -1;
          if (!(e && (e.type === "pointercancel" || e.type === "touchcancel"))) this._tapTeamBar(team);
          return;
        }
        this.teamBarTap = -1;
        if (!tap) return;
        if (this._homingTap(wx, wy)) return;
        if (this.pending && this.phase === "control" && this.inputLock <= 0) {
          this._worldClick(wx, wy);
          return;
        }
        this._trySelectUnit(wx, wy);
      }
    };
    cv.onpointerup = this._ptrUp;
    cv.onpointercancel = this._ptrUp;
    window.addEventListener("pointerup", this._ptrUp);
    this._onWheel = (e) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) {
        this._zoomAt(e.clientX, e.clientY, e.deltaY > 0 ? 0.9 : 1.1);
        return;
      }
      if (this.cur && this.cur.alive && (this.phase === "control" || this.phase === "retreat" || this.phase === "start")) {
        this.cur.aim = clamp(this.cur.aim - Math.sign(e.deltaY) * 4, -90, 90);
      }
    };
    if (window.wfListen) window.wfListen(cv, "wheel", this._onWheel, false);
    else {
      try {
        cv.addEventListener("wheel", this._onWheel, { passive: false });
      } catch (err) {
        cv.addEventListener("wheel", this._onWheel, false);
      }
    }
    if (!window.PointerEvent) {
      const fake = (touch, buttons) => ({
        pointerId: touch.identifier + 2,
        clientX: touch.clientX,
        clientY: touch.clientY,
        pointerType: "touch",
        button: 0,
        buttons: buttons,
        preventDefault: function () {},
      });
      const onStart = (e) => {
        e.preventDefault();
        for (let i = 0; i < e.changedTouches.length; i++) cv.onpointerdown(fake(e.changedTouches[i], 1));
      };
      const onMove = (e) => {
        e.preventDefault();
        for (let i = 0; i < e.changedTouches.length; i++) cv.onpointermove(fake(e.changedTouches[i], 1));
      };
      const end = (e) => {
        for (let i = 0; i < e.changedTouches.length; i++) this._ptrUp(fake(e.changedTouches[i], 0));
      };
      const cancel = (e) => {
        for (let i = 0; i < e.changedTouches.length; i++) {
          const f = fake(e.changedTouches[i], 0);
          f.type = "pointercancel";
          this._ptrUp(f);
        }
      };
      const listen = window.wfListen || function (el, t, fn) { el.addEventListener(t, fn, false); };
      listen(cv, "touchstart", onStart, false);
      listen(cv, "touchmove", onMove, false);
      listen(cv, "touchend", end, false);
      listen(cv, "touchcancel", cancel, false);
      this._touchUnbind.push(() => {
        cv.removeEventListener("touchstart", onStart);
        cv.removeEventListener("touchmove", onMove);
        cv.removeEventListener("touchend", end);
        cv.removeEventListener("touchcancel", cancel);
      });
    }
  }

  _hitTeamBar(clientX, clientY) {
    const bars = this.hudBars;
    if (!bars || !bars.length || !this.cv) return -1;
    const r = this.cv.getBoundingClientRect();
    const x = clientX - r.left;
    const y = clientY - r.top;
    for (let i = 0; i < bars.length; i++) {
      const b = bars[i];
      if (x >= b.x && y >= b.y && x <= b.x + b.w && y <= b.y + b.h) return b.team;
    }
    return -1;
  }

  _tapTeamBar(team) {
    const now = performance.now();
    if (this._teamTapAt && now - this._teamTapAt < 280 && this._teamTapTeam === team) return;
    this._teamTapAt = now;
    this._teamTapTeam = team;
    if (team === this.turnTeam && this._canPickUnit()) {
      this._switchWorm();
      return;
    }
    this.focusTeam(team);
  }

  _hitMini(clientX, clientY) {
    const m = this.miniRect;
    if (!m || !this.cv) return false;
    const r = this.cv.getBoundingClientRect();
    const x = clientX - r.left;
    const y = clientY - r.top;
    return x >= m.x && y >= m.y && x <= m.x + m.w && y <= m.y + m.h;
  }

  _hitWind(clientX, clientY) {
    if (this.cfg.mode !== "train") return false;
    const m = this.hudWind;
    if (!m || !this.cv) return false;
    const r = this.cv.getBoundingClientRect();
    const x = clientX - r.left;
    const y = clientY - r.top;
    return x >= m.x - 4 && y >= m.y - 8 && x <= m.x + m.w + 4 && y <= m.y + m.h + 10;
  }

  _setWindFromPointer(clientX) {
    const m = this.hudWind;
    if (!m || !this.cv) return;
    const r = this.cv.getBoundingClientRect();
    const u = clamp((clientX - r.left - m.x) / m.w, 0, 1);
    this.wind = Math.round((u * 2 - 1) * WIND_MAX * 10) / 10;
  }

  _miniLook(clientX, clientY) {
    const m = this.miniRect;
    if (!m || !this.cv) return;
    const r = this.cv.getBoundingClientRect();
    const u = clamp((clientX - r.left - m.x) / m.w, 0, 1);
    const v = clamp((clientY - r.top - m.y) / m.h, 0, 1);
    this.peek = null;
    this.camHold = true;
    this.camT.x = u * WORLD_W;
    this.camT.y = v * WORLD_H;
    this.camX = this.camT.x;
    this.camY = this.camT.y;
  }

  _ptrList() {
    const pts = [];
    this.ptrs.forEach((p) => pts.push(p));
    return pts;
  }

  _startPinch() {
    const pts = this._ptrList();
    if (pts.length < 2) return;
    const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
    const mx = (pts[0].x + pts[1].x) / 2;
    const my = (pts[0].y + pts[1].y) / 2;
    this.pinch = { dist, zoom: this.zoom, world: this._screenToWorld(mx, my) };
  }

  _updatePinch() {
    const pts = this._ptrList();
    if (pts.length < 2 || !this.pinch) return;
    const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
    this.zoom = clamp(this.pinch.zoom * (dist / this.pinch.dist), this._zoomMin(), 2.7);
    const mx = (pts[0].x + pts[1].x) / 2;
    const my = (pts[0].y + pts[1].y) / 2;
    this._centerWorldAt(this.pinch.world, mx, my);
  }

  _zoomAt(clientX, clientY, factor) {
    const world = this._screenToWorld(clientX, clientY);
    this.zoom = clamp(this.zoom * factor, this._zoomMin(), 2.7);
    this._centerWorldAt(world, clientX, clientY);
    this.camHold = true;
  }

  _zoomBy(factor) {
    const r = this.cv.getBoundingClientRect();
    this._zoomAt(r.left + this.vw / 2, r.top + this.vh / 2, factor);
  }

  _zoomReset() {
    this.zoom = 1;
    this.camHold = false;
    if (this.cur) this._lookAt(this.cur);
  }

  _screenToWorld(clientX, clientY) {
    const r = this.cv.getBoundingClientRect();
    const v = this._view();
    return {
      x: (clientX - r.left - v.ox) / v.z + v.x0,
      y: (clientY - r.top - v.oy) / v.z + v.y0,
    };
  }

  _centerWorldAt(world, clientX, clientY) {
    const r = this.cv.getBoundingClientRect();
    const z = this._baseZ() * this.zoom;
    this.camX = world.x - (clientX - r.left) / z + this.vw / (2 * z);
    this.camY = world.y - (clientY - r.top) / z + this.vh / (2 * z);
    this.camT.x = this.camX;
    this.camT.y = this.camY;
  }

  _updPtr(e, r) {
    this.pointer.x = e.clientX;
    this.pointer.y = e.clientY;
    const v = this._view();
    this.pointer.worldX = (e.clientX - r.left - v.ox) / v.z + v.x0;
    this.pointer.worldY = (e.clientY - r.top - v.oy) / v.z + v.y0;
  }

  resize() {
    let dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const box = this.cv.getBoundingClientRect();
    const vv = window.visualViewport;
    const w = Math.max(1, box.width || this.cv.clientWidth || (vv && vv.width) || window.innerWidth || 320);
    const h = Math.max(1, box.height || this.cv.clientHeight || (vv && vv.height) || window.innerHeight || 480);
    if (w * h * dpr * dpr > 3500000) dpr = Math.max(1, Math.sqrt(3500000 / (w * h)));
    this.cv.width = Math.max(1, (w * dpr) | 0);
    this.cv.height = Math.max(1, (h * dpr) | 0);
    this.dpr = dpr;
    this.vw = w;
    this.vh = h;
    this._needDraw = true;
  }

  _zoomMin() {
    return this.vh > this.vw * 1.15 ? 0.82 : 0.55;
  }

  _baseZ() {
    if (this.vh > this.vw * 1.15) {
      return Math.max(0.85, Math.min(this.vw / 460, this.vh / 600));
    }
    return Math.max(0.62, Math.min(this.vw / 920, this.vh / 520));
  }

  _view() {
    const z = this._baseZ() * this.zoom;
    const visW = this.vw / z;
    const visH = this.vh / z;
    let x0 = this.camX - visW / 2;
    let y0 = this.camY - visH / 2;
    const portrait = this.vh > this.vw * 1.15;
    const xPad = portrait ? 170 : 90;
    x0 = clamp(x0, -xPad, Math.max(0, WORLD_W - visW + xPad));
    const floor = portrait ? this.t.waterY + 52 : WORLD_H;
    if (visH >= floor) {
      y0 = floor - visH;
    } else {
      y0 = clamp(y0, 0, Math.max(0, WORLD_H - visH));
    }
    const sh = this.shake > 0.25 ? this.shake : 0;
    return {
      z,
      x0,
      y0,
      ox: sh ? Math.sin(this.time * 62) * sh : 0,
      oy: sh ? Math.cos(this.time * 74) * sh * 0.7 : 0,
    };
  }

  /* ---------- draw ---------- */
  draw() {
    const ctx = this.ctx;
    const dpr = this.dpr || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const th = this.t.theme;
    this._drawSky(ctx, th);

    const v = this._view();
    ctx.save();
    ctx.translate(v.ox, v.oy);
    ctx.scale(v.z, v.z);
    ctx.translate(-v.x0, -v.y0);

    this._drawSun(ctx);
    this._drawFar(ctx, th);
    this._drawClouds(ctx);
    const tw = this.t.w;
    const thgt = this.t.h;
    const sx = Math.max(0, v.x0 | 0);
    const sy = Math.max(0, v.y0 | 0);
    const sw = Math.min(tw - sx, (this.vw / v.z | 0) + 4);
    const sh = Math.min(thgt - sy, (this.vh / v.z | 0) + 4);
    if (sw > 0 && sh > 0) ctx.drawImage(this.t.canvas, sx, sy, sw, sh, sx, sy, sw, sh);
    this._drawTrees(ctx);
    this._drawAuthorMark(ctx);
    this._drawWater(ctx);
    this._drawMines(ctx);
    this._drawCrates(ctx);
    this._drawPlanes(ctx);
    for (const w of this._worms()) if (w.alive) this._drawWorm(ctx, w);
    this._drawTeleFx(ctx);
    this._drawProj(ctx);
    this._drawMuzzle(ctx);
    this._drawBlasts(ctx);
    this._drawParticles(ctx);
    if (this._canControl() && this.cur) this._drawAim(ctx, this.cur);
    if (this.weapon === "girder" && this._canControl()) this._drawGirderGhost(ctx);
    if (
      (this._canControl() && (this.pending || this.homeMark || this.homeTarget)) ||
      this.projectiles.some((p) => p.homing)
    ) {
      this._drawPendingMark(ctx);
    }
    ctx.restore();

    this._drawHud(ctx);
    if (this.hudDim && this.phase !== "control") this.hudDim = false;
    const shell = this.cv && this.cv.parentElement;
    if (shell && shell.classList) shell.classList.toggle("shot-fly", !!this.hudDim && this.phase === "control");
  }

  _drawSky(ctx, th) {
    const g = ctx.createLinearGradient(0, 0, 0, this.vh);
    g.addColorStop(0, th.skyTop);
    g.addColorStop(0.55, th.skyBot);
    g.addColorStop(1, th.skyBot);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, this.vw, this.vh);
  }

  _drawSun(ctx) {
    const sx = WORLD_W * 0.78;
    const sy = 110;
    const rg = ctx.createRadialGradient(sx, sy, 8, sx, sy, 120);
    rg.addColorStop(0, "rgba(255,244,180,0.95)");
    rg.addColorStop(0.16, "rgba(255,210,110,0.5)");
    rg.addColorStop(1, "rgba(255,210,110,0)");
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(sx, sy, 120, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffe56a";
    ctx.beginPath();
    ctx.arc(sx, sy, 22, 0, Math.PI * 2);
    ctx.fill();
  }

  _drawFar(ctx, th) {
    ctx.fillStyle = th.rock + "55";
    ctx.beginPath();
    ctx.moveTo(-40, this.t.waterY + 10);
    for (let x = 0; x <= WORLD_W + 80; x += 70) {
      const h = 40 + Math.abs(Math.sin(x * 0.01)) * 70;
      ctx.lineTo(x, this.t.waterY - h);
    }
    ctx.lineTo(WORLD_W + 40, this.t.waterY + 10);
    ctx.closePath();
    ctx.fill();
  }

  _drawClouds(ctx) {
    const th = this.t.theme;
    const shade = th.cloudShade || [160, 175, 190];
    const body = th.cloud || [255, 255, 255];
    const rgba = (rgb, a) => "rgba(" + rgb[0] + "," + rgb[1] + "," + rgb[2] + "," + a + ")";
    const view = this._view();
    const left = view.x0 - 80;
    const right = view.x0 + this.vw / view.z + 80;
    for (const c of this.clouds) {
      if (c.x < left || c.x > right) continue;
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.fillStyle = rgba(shade, 0.22 + c.shade);
      for (const p of c.puffs) {
        ctx.beginPath();
        ctx.ellipse(p.ox + 3, p.oy + 5, p.rx, p.ry * 0.85, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = rgba(body, 0.72);
      for (const p of c.puffs) {
        ctx.beginPath();
        ctx.ellipse(p.ox, p.oy, p.rx, p.ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = rgba(body, 0.42);
      for (const p of c.puffs) {
        ctx.beginPath();
        ctx.ellipse(p.ox - p.rx * 0.15, p.oy - p.ry * 0.28, p.rx * 0.55, p.ry * 0.45, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  _drawTrees(ctx) {
    const list = this.t.trees || [];
    const vw = this._view();
    const left = vw.x0 - 50;
    const right = vw.x0 + this.vw / vw.z + 50;
    for (const t of list) {
      if (t.x < left || t.x > right) continue;
      if (!this.t.solid(t.x, t.y - 4) && !this.t.solid(t.x, t.y - t.h * 0.45)) continue;
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.rotate(t.lean || 0);
      const kind = t.kind || "tree";
      if (kind === "branch") {
        ctx.strokeStyle = "#6a3e1a";
        ctx.lineWidth = 2.4;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(-4, -t.h * 0.45, 2, -t.h);
        ctx.stroke();
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-1, -t.h * 0.4);
        ctx.lineTo(-10, -t.h * 0.62);
        ctx.moveTo(1, -t.h * 0.55);
        ctx.lineTo(8, -t.h * 0.78);
        ctx.stroke();
      } else if (kind === "ice") {
        ctx.fillStyle = "rgba(210, 232, 255, 0.95)";
        ctx.strokeStyle = "#7ea8c8";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-t.r * 0.7, 0);
        ctx.lineTo(-t.r * 0.35, -t.h * 0.85);
        ctx.lineTo(t.r * 0.25, -t.h);
        ctx.lineTo(t.r * 0.75, -t.h * 0.35);
        ctx.lineTo(t.r * 0.4, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "rgba(255,255,255,0.55)";
        ctx.beginPath();
        ctx.moveTo(-t.r * 0.2, -t.h * 0.7);
        ctx.lineTo(t.r * 0.05, -t.h * 0.92);
        ctx.lineTo(t.r * 0.18, -t.h * 0.55);
        ctx.closePath();
        ctx.fill();
      } else if (kind === "rebar") {
        ctx.fillStyle = "#8a8680";
        ctx.fillRect(-t.r * 0.55, -t.h * 0.42, t.r * 1.1, t.h * 0.42);
        ctx.fillStyle = "#6e6a64";
        ctx.fillRect(-t.r * 0.55, -t.h * 0.42, t.r * 1.1, 4);
        ctx.strokeStyle = "#8a3a28";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(-t.r * 0.28, -t.h * 0.42);
        ctx.lineTo(-t.r * 0.22, -t.h * 0.92);
        ctx.moveTo(t.r * 0.2, -t.h * 0.42);
        ctx.lineTo(t.r * 0.32, -t.h);
        ctx.stroke();
        ctx.fillStyle = "#5a5650";
        ctx.fillRect(-t.r * 0.15, -t.h * 0.22, t.r * 0.55, t.h * 0.18);
      } else if (kind === "rock") {
        ctx.fillStyle = "#2a2428";
        ctx.beginPath();
        ctx.moveTo(-t.r, 0);
        ctx.lineTo(-t.r * 0.6, -t.h * 0.55);
        ctx.lineTo(t.r * 0.15, -t.h * 0.8);
        ctx.lineTo(t.r * 0.85, -t.h * 0.3);
        ctx.lineTo(t.r * 0.55, 0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "#c45a32";
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(-t.r * 0.2, -t.h * 0.15);
        ctx.lineTo(t.r * 0.1, -t.h * 0.5);
        ctx.lineTo(t.r * 0.45, -t.h * 0.22);
        ctx.stroke();
        ctx.fillStyle = "#3a3236";
        ctx.beginPath();
        ctx.moveTo(-t.r * 0.35, 0);
        ctx.lineTo(-t.r * 0.1, -t.h * 0.28);
        ctx.lineTo(t.r * 0.3, 0);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = "#6a4328";
        ctx.fillRect(-2.2, -t.h * 0.35, 4.4, t.h * 0.4);
        ctx.fillStyle = "#2f7a3c";
        ctx.beginPath();
        ctx.ellipse(0, -t.h * 0.55, t.r, t.r * 0.85, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#3d9a4a";
        ctx.beginPath();
        ctx.ellipse(-t.r * 0.35, -t.h * 0.62, t.r * 0.7, t.r * 0.6, -0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(t.r * 0.3, -t.h * 0.7, t.r * 0.65, t.r * 0.55, 0.25, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  _drawWater(ctx) {
    const y = this.t.waterY;
    const th = this.t.theme;
    ctx.fillStyle = th.water;
    ctx.fillRect(0, y + 6, WORLD_W, WORLD_H - y + 40);
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= WORLD_W; x += 8) {
      const yy = y + Math.sin(x * 0.028 + this.time * 2.1) * 3.4 + Math.sin(x * 0.01 + this.time * 0.8) * 2.2;
      ctx.lineTo(x, yy);
    }
    ctx.lineTo(WORLD_W, WORLD_H);
    ctx.lineTo(0, WORLD_H);
    ctx.closePath();
    ctx.fillStyle = th.waterHi + "cc";
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, y + 10);
    for (let x = 0; x <= WORLD_W; x += 12) {
      ctx.lineTo(x, y + 10 + Math.sin(x * 0.04 + this.time * 3) * 2);
    }
    ctx.strokeStyle = "rgba(255,255,255,0.28)";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.18)";
    for (let x = 40; x < WORLD_W; x += 90) {
      const fx = x + Math.sin(this.time + x) * 8;
      ctx.fillRect(fx, y + 3 + Math.sin(this.time * 4 + x) * 2, 10, 1.5);
    }
  }

  _drawMines(ctx) {
    for (const m of this.t.mines) {
      if (m.boom) continue;
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.fillStyle = m.fuse > 0 && ((this.time * 8) | 0) % 2 === 0 ? "#ffee66" : "#c43c2c";
      ctx.beginPath();
      ctx.arc(0, 0, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#2a1a0c";
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.strokeStyle = "#ddd";
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(0, -12);
      ctx.stroke();
      ctx.restore();
    }
  }

  _drawCrates(ctx) {
    for (const c of this.crates) {
      ctx.save();
      ctx.translate(c.x, c.y);
      if (c.chute && !c.grounded) {
        ctx.strokeStyle = "rgba(40,30,20,0.7)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-6, -8);
        ctx.lineTo(-16, -34);
        ctx.moveTo(6, -8);
        ctx.lineTo(16, -34);
        ctx.moveTo(0, -8);
        ctx.lineTo(0, -36);
        ctx.stroke();
        ctx.fillStyle = "#d4452c";
        ctx.beginPath();
        ctx.moveTo(-18, -32);
        ctx.quadraticCurveTo(0, -46, 18, -32);
        ctx.quadraticCurveTo(0, -28, -18, -32);
        ctx.fill();
        ctx.fillStyle = "#fff6d0";
        ctx.beginPath();
        ctx.moveTo(-6, -34);
        ctx.quadraticCurveTo(0, -42, 6, -34);
        ctx.quadraticCurveTo(0, -31, -6, -34);
        ctx.fill();
      }
      ctx.fillStyle = c.kind === "health" ? "#3d8a3a" : "#c9a227";
      ctx.fillRect(-8, -8, 16, 16);
      ctx.strokeStyle = "#2a1a0c";
      ctx.strokeRect(-8, -8, 16, 16);
      ctx.fillStyle = "#fff8e0";
      ctx.font = "bold 12px Trebuchet MS";
      ctx.textAlign = "center";
      ctx.fillText(c.kind === "health" ? "+" : "?", 0, 4);
      ctx.restore();
    }
  }

  _drawPlanes(ctx) {
    for (const p of this.planes) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(Math.sign(p.vx) || 1, 1);
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#1a1814";
      ctx.lineWidth = 1.1;
      ctx.fillStyle = "#3e463c";
      ctx.beginPath();
      ctx.moveTo(-42, 1);
      ctx.quadraticCurveTo(-40, -7, -18, -8);
      ctx.lineTo(30, -5);
      ctx.quadraticCurveTo(48, -1, 50, 2);
      ctx.quadraticCurveTo(46, 7, 28, 8);
      ctx.lineTo(-20, 8);
      ctx.quadraticCurveTo(-42, 6, -42, 1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#32382f";
      ctx.beginPath();
      ctx.moveTo(-6, 1);
      ctx.lineTo(-22, 26);
      ctx.lineTo(10, 26);
      ctx.lineTo(22, 1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-4, 1);
      ctx.lineTo(-14, -20);
      ctx.lineTo(8, -20);
      ctx.lineTo(18, 1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#252820";
      ctx.fillRect(-2, 22, 12, 5);
      ctx.fillRect(-2, -22, 12, 5);
      ctx.strokeRect(-2, 22, 12, 5);
      ctx.strokeRect(-2, -22, 12, 5);
      ctx.fillStyle = "#c43c2c";
      ctx.beginPath();
      ctx.moveTo(-36, -7);
      ctx.lineTo(-44, -22);
      ctx.lineTo(-28, -7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#8fd0ee";
      ctx.beginPath();
      ctx.ellipse(32, -1, 8, 4.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#2a2e28";
      ctx.fillRect(4, 2, 10, 3);
      ctx.restore();
    }
  }

  _drawMeleeGear(ctx, w) {
    const fx = w.meleeFx;
    const pose = this.phase === "control" || this.phase === "start" || this.phase === "retreat" || this.uziLeft > 0 || this.shotgunLeft > 0;
    const wep = fx ? fx.kind : this.weapon;
    const holdingMelee = !fx && w === this.cur && (wep === "bat" || wep === "punch") && pose;
    const holdingGun = !fx && w === this.cur && (wep === "shotgun" || wep === "uzi") && pose;
    if (!fx && !holdingMelee && !holdingGun) return;
    const kind = wep;
    const air = !!(fx && fx.air);
    const u = fx ? Math.min(1, fx.t / fx.dur) : 0;
    const ease = 1 - Math.pow(1 - u, 2);
    ctx.save();
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    if (kind === "shotgun" || kind === "uzi") {
      ctx.translate(7, -9);
      ctx.rotate((-(w.aim || 0) * Math.PI) / 180);
      if (kind === "shotgun") {
        ctx.fillStyle = "#6a4a2c";
        ctx.fillRect(-6, -4, 9, 9);
        ctx.strokeStyle = "#2a1608";
        ctx.lineWidth = 1.05;
        ctx.strokeRect(-6, -4, 9, 9);
        ctx.fillStyle = "#7a7a82";
        ctx.fillRect(2, -5, 20, 3);
        ctx.strokeRect(2, -5, 20, 3);
        ctx.fillRect(2, 1, 20, 3);
        ctx.strokeRect(2, 1, 20, 3);
        ctx.fillStyle = "#3a3a42";
        ctx.fillRect(20, -6, 3.5, 11);
        ctx.strokeRect(20, -6, 3.5, 11);
      } else {
        ctx.fillStyle = "#4a4a52";
        ctx.fillRect(-4, -4, 18, 7);
        ctx.strokeStyle = "#2a1608";
        ctx.lineWidth = 1.05;
        ctx.strokeRect(-4, -4, 18, 7);
        ctx.fillRect(12, -3, 8, 4);
        ctx.strokeRect(12, -3, 8, 4);
        ctx.fillStyle = "#2a2a30";
        ctx.fillRect(1, 3, 5, 9);
        ctx.strokeRect(1, 3, 5, 9);
        ctx.fillStyle = "#8a8a92";
        ctx.fillRect(-8, -3, 5, 5);
        ctx.strokeRect(-8, -3, 5, 5);
      }
      ctx.restore();
      return;
    }
    if (kind === "bat") {
      const ang = fx ? -2.05 + ease * 2.85 : -0.72;
      ctx.translate(5, -7);
      ctx.rotate(ang);
      ctx.fillStyle = "#6a3e1a";
      ctx.fillRect(-2, -2.2, 14, 4.4);
      ctx.fillStyle = "#c48a3a";
      ctx.beginPath();
      ctx.roundRect(10, -3.6, 22, 7.2, 3);
      ctx.fill();
      ctx.strokeStyle = "#3a2210";
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.fillStyle = "#e8d8a0";
      ctx.fillRect(8, -1.4, 3, 2.8);
    } else {
      const lift = fx ? -6 - ease * 22 : -4;
      ctx.translate(5, -8 + lift);
      ctx.rotate(fx ? -1.15 * ease : -0.55);
      ctx.fillStyle = "#f3c7a0";
      ctx.beginPath();
      ctx.roundRect(-5, -4, 11, 9, 3.5);
      ctx.fill();
      ctx.strokeStyle = "#8d6e63";
      ctx.lineWidth = 1.15;
      ctx.stroke();
      if (fx) {
        ctx.fillStyle = "rgba(255,120,40," + (0.85 - ease * 0.4) + ")";
        ctx.beginPath();
        ctx.moveTo(-4, 4);
        ctx.lineTo(2, 18 + ease * 10);
        ctx.lineTo(8, 4);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "rgba(255,230,120," + (0.7 - ease * 0.35) + ")";
        ctx.beginPath();
        ctx.moveTo(-1, 3);
        ctx.lineTo(2, 12 + ease * 6);
        ctx.lineTo(5, 3);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }

  _drawWorm(ctx, w, opt) {
    if (w.teleHide && !(opt && opt.force)) return;
    const px = opt && opt.x != null ? opt.x : w.x;
    const py = opt && opt.y != null ? opt.y : w.y;
    const ghost = !!(opt && opt.ghost);
    const active = !ghost && w === this.cur && (this.phase === "control" || this.phase === "retreat" || this.phase === "start");
    ctx.save();
    ctx.translate(px, py);
    if (opt && opt.alpha != null) ctx.globalAlpha *= opt.alpha;
    if (w.blink > 0 && ((this.time * 20) | 0) % 2 === 0) ctx.globalAlpha = 0.45;
    if (w.rope) {
      ctx.strokeStyle = "#e8d8a0";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.lineTo(w.rope.ax - px, w.rope.ay - py);
      ctx.stroke();
    }
    ctx.scale(w.facing, 1);
    const bob = w.grounded ? Math.sin(this.time * 6 + w.x) * 0.5 : 0;
    ctx.translate(0, bob);
    if (w.flipAng) {
      ctx.translate(0, -10);
      ctx.rotate(w.flipAng);
      ctx.translate(0, 10);
    }
    ctx.fillStyle = "rgba(0,0,0,0.28)";
    ctx.beginPath();
    ctx.ellipse(1, 3.5, 11, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
    const us = w.team === 0;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.strokeStyle = "#1a120c";
    ctx.lineWidth = 1.35;
    if (us) {
      ctx.fillStyle = "#c43b2c";
      ctx.beginPath();
      ctx.moveTo(-4, -10);
      ctx.quadraticCurveTo(-16, -6, -14, 6);
      ctx.lineTo(-6, 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#f4f0ea";
      ctx.fillRect(-13, -2, 8, 2);
    } else {
      ctx.fillStyle = "#2f6b3c";
      ctx.beginPath();
      ctx.moveTo(6, -12);
      ctx.quadraticCurveTo(14, -4, 8, 4);
      ctx.lineTo(3, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = us ? "#1e4fa0" : "#3f6e38";
    ctx.beginPath();
    ctx.roundRect(-8, -13, 16, 14, 4);
    ctx.fill();
    ctx.stroke();
    if (us) {
      ctx.fillStyle = "#c43b2c";
      ctx.fillRect(-8, -1, 16, 3);
      ctx.fillStyle = "#fff8e8";
      ctx.beginPath();
      ctx.moveTo(0, -11);
      ctx.lineTo(2.4, -7.4);
      ctx.lineTo(6.2, -7.4);
      ctx.lineTo(3.2, -5);
      ctx.lineTo(4.4, -1.4);
      ctx.lineTo(0, -3.4);
      ctx.lineTo(-4.4, -1.4);
      ctx.lineTo(-3.2, -5);
      ctx.lineTo(-6.2, -7.4);
      ctx.lineTo(-2.4, -7.4);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = "#c9a227";
      ctx.fillRect(-8, -5, 16, 2.2);
      ctx.fillStyle = "#2a2a28";
      ctx.fillRect(-3, -12, 6, 3);
    }
    ctx.fillStyle = us ? "#c43b2c" : "#1a1a18";
    ctx.beginPath();
    ctx.roundRect(-8, 0, 7, 9, 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(1, 0, 7, 9, 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = us ? "#e8b090" : "#c48a5a";
    ctx.beginPath();
    ctx.arc(-9, -8, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(9, -8, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#f3c7a0";
    ctx.beginPath();
    ctx.arc(0, -18, 8.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.ellipse(3.1, -19, 2.7, 3.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#1a120c";
    ctx.beginPath();
    ctx.arc(3.7, -19, 1.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#1a120c";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-3.5, -23.5);
    ctx.lineTo(-0.5, -21.5);
    ctx.moveTo(6.5, -23.5);
    ctx.lineTo(3.8, -21.6);
    ctx.stroke();
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-2, -14.2);
    ctx.quadraticCurveTo(2, -12.6, 6, -14.4);
    ctx.stroke();
    if (us) {
      ctx.fillStyle = "#1e4fa0";
      ctx.beginPath();
      ctx.ellipse(0, -24.5, 9.2, 6.2, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(-9.2, -24.5, 18.4, 5);
      ctx.strokeRect(-9.2, -24.5, 18.4, 5);
      ctx.fillStyle = "#fff8e8";
      ctx.font = "bold 9px Trebuchet MS";
      ctx.textAlign = "center";
      ctx.fillText("A", 0, -19.2);
      ctx.fillStyle = "#e8eef6";
      ctx.beginPath();
      ctx.moveTo(-9, -23);
      ctx.lineTo(-15, -18);
      ctx.lineTo(-8.5, -17);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = "#2f7a3c";
      ctx.beginPath();
      ctx.ellipse(0, -24, 9.4, 7, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(-9.6, -24, 19.2, 8);
      ctx.fillStyle = "#e8f2e4";
      ctx.fillRect(-9.6, -18.5, 19.2, 2.4);
      ctx.strokeRect(-9.6, -24, 19.2, 8);
      ctx.strokeStyle = "#245a2c";
      ctx.beginPath();
      ctx.moveTo(-9, -15);
      ctx.quadraticCurveTo(-13, -8, -7, -3);
      ctx.stroke();
    }
    this._drawMeleeGear(ctx, w);
    ctx.restore();

    if (ghost) return;

    ctx.save();
    ctx.font = "800 11px Trebuchet MS, PingFang SC, Microsoft YaHei, sans-serif";
    ctx.textAlign = "center";
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(20,12,4,0.7)";
    let nx = px;
    for (const o of this._worms()) {
      if (o === w || !o.alive) continue;
      if (Math.abs(o.x - px) < 26 && Math.abs(o.y - py) < 20 && o.x <= px) nx += 18;
    }
    ctx.strokeText(w.name, nx, py - 54);
    ctx.fillStyle = w.team ? "#b7e0b4" : "#b9d4ff";
    ctx.fillText(w.name, nx, py - 54);
    ctx.strokeText(String(Math.max(0, w.hp | 0)), nx, py - 42);
    ctx.fillStyle = w.hp < 25 ? "#ffee66" : "#fff8e0";
    ctx.fillText(String(Math.max(0, w.hp | 0)), nx, py - 42);
    if (active) {
      ctx.fillStyle = "#ffe56a";
      ctx.beginPath();
      ctx.moveTo(px, py - 64);
      ctx.lineTo(px - 6, py - 74);
      ctx.lineTo(px + 6, py - 74);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawAim(ctx, w) {
    const d = aimDir(w);
    const x0 = w.x + d.x * 18;
    const y0 = w.y - 10 + d.y * 18;
    ctx.strokeStyle = "rgba(255,32,24,0.95)";
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0 + d.x * 42, y0 + d.y * 42);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = "#2a1a0c";
    ctx.fillStyle = "#ffe56a";
    ctx.beginPath();
    ctx.arc(x0 + d.x * 46, y0 + d.y * 46, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.font = "bold 12px Trebuchet MS";
    ctx.fillStyle = "#fff8e0";
    ctx.strokeStyle = "#2a1a0c";
    ctx.lineWidth = 3;
    const label = (w.aim | 0) + "°";
    ctx.strokeText(label, w.x + w.facing * 22, w.y - 8);
    ctx.fillText(label, w.x + w.facing * 22, w.y - 8);
    if (["bazooka", "homing", "grenade", "cluster", "banana", "holy"].includes(this.weapon)) {
      const pow = this.charging ? this.power : 78;
      const sp = shotSpeed(this.weapon, pow);
      let px = w.x + d.x * 28;
      let py = w.y - 18 + d.y * 28;
      let vx = d.x * sp;
      let vy = d.y * sp;
      const charging = this.charging;
      const sz = charging ? 4.6 : 3.8;
      ctx.fillStyle = charging ? "#ff1a12" : "rgba(255,28,22,0.92)";
      ctx.strokeStyle = "rgba(90,0,0,0.9)";
      ctx.lineWidth = 1;
      for (let i = 0; i < 100; i++) {
        vx += windPush(this.wind, windFactor(this.weapon), i * STEP);
        vy += GRAVITY;
        px += vx;
        py += vy;
        if (i % 2 === 0) {
          ctx.fillRect(px - sz / 2, py - sz / 2, sz, sz);
          ctx.strokeRect(px - sz / 2, py - sz / 2, sz, sz);
        }
        if (py > this.t.waterY || this.t.solid(px, py)) break;
      }
    }
    if (this.charging) {
      const h = 96;
      const bw = 18;
      const p = this.power / 100;
      const bx = w.x + 18;
      const by = w.y - 22 - h;
      const rad = 9;
      ctx.fillStyle = "rgba(26, 18, 8, 0.72)";
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, h, rad);
      ctx.fill();
      ctx.strokeStyle = "#ffe9a8";
      ctx.lineWidth = 2;
      ctx.stroke();
      const col = p < 0.36 ? "#7dff6a" : p < 0.7 ? "#ffe56a" : "#ff5a3a";
      const fh = Math.max(rad, h * p);
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, h, rad);
      ctx.clip();
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.roundRect(bx + 2, by + h - fh, bw - 4, fh, rad - 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.38)";
      ctx.beginPath();
      ctx.roundRect(bx + 4, by + h - fh + 5, 5, Math.max(10, fh - 12), 3);
      ctx.fill();
      ctx.restore();
      ctx.font = "bold 12px Trebuchet MS";
      ctx.textAlign = "left";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#1a1208";
      ctx.fillStyle = "#fff8e0";
      const num = String(this.power | 0);
      ctx.strokeText(num, bx + 22, by + h - fh + 5);
      ctx.fillText(num, bx + 22, by + h - fh + 5);
    }
  }

  _drawAuthorMark(ctx) {
    const x = WORLD_W * 0.5;
    const y = this.t.waterY - 28;
    ctx.save();
    ctx.globalAlpha = 0.24;
    ctx.font = "bold 16px Trebuchet MS, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.strokeStyle = "rgba(20,14,8,0.4)";
    ctx.lineWidth = 1.5;
    ctx.strokeText("Harrybo", x, y);
    ctx.fillStyle = "#fff8e0";
    ctx.fillText("Harrybo", x, y);
    ctx.restore();
  }

  _drawPendingMark(ctx) {
    const mark = this.pendingMark || this.homeMark || this.homeTarget;
    const x = mark ? mark.x : this.pointer.worldX;
    const y = mark ? mark.y : this.pointer.worldY;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    ctx.save();
    ctx.strokeStyle = this.pending === "teleport" ? "#7dff6a" : "#ff3a28";
    ctx.fillStyle = this.pending === "teleport" ? "rgba(125,255,106,0.18)" : "rgba(255,40,28,0.16)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 22, y);
    ctx.lineTo(x + 22, y);
    ctx.moveTo(x, y - 22);
    ctx.lineTo(x, y + 22);
    ctx.stroke();
    ctx.restore();
  }

  _drawGirderGhost(ctx) {
    const w = this.cur;
    const d = aimDir(w);
    const x = w.x + d.x * 40;
    const y = w.y - 8 + d.y * 40;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(this.girderAng);
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = "#b08940";
    ctx.fillRect(-39, -5, 78, 10);
    ctx.restore();
  }

  _drawMuzzle(ctx) {
    const m = this.muzzle;
    if (!m) return;
    const k = Math.max(0, m.t / 0.16);
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.rotate(m.ang);
    ctx.fillStyle = "rgba(255,220,80," + (0.85 * k) + ")";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(18 * k, -7 * k);
    ctx.lineTo(28 * k, 0);
    ctx.lineTo(18 * k, 7 * k);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(255,120,40," + (0.7 * k) + ")";
    ctx.beginPath();
    ctx.arc(4, 0, 6 * k, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawRocket(ctx, p) {
    const ang = Math.atan2(p.vy, p.vx);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(ang);
    ctx.fillStyle = "rgba(255,160,40,0.85)";
    ctx.beginPath();
    ctx.moveTo(-16, 0);
    ctx.lineTo(-24, -5);
    ctx.lineTo(-24, 5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = p.kind === "homing" ? "#dfe6ee" : "#5a616a";
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(-10, -4.5);
    ctx.lineTo(-12, 0);
    ctx.lineTo(-10, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#2a1608";
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.fillStyle = "#c43b2c";
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(6, -3.6);
    ctx.lineTo(6, 3.6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#3a3a42";
    ctx.beginPath();
    ctx.moveTo(-8, -4.2);
    ctx.lineTo(-14, -8);
    ctx.lineTo(-11, -4);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-8, 4.2);
    ctx.lineTo(-14, 8);
    ctx.lineTo(-11, 4);
    ctx.closePath();
    ctx.fill();
    if (p.kind === "homing") {
      ctx.strokeStyle = "#d4452c";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(4, 0, 7, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  _strokeBanana(ctx, scale) {
    const s = scale || 1;
    ctx.save();
    ctx.scale(s, s);
    ctx.beginPath();
    ctx.moveTo(-8.2, 3.6);
    ctx.bezierCurveTo(-7, -8.5, 5.5, -10.5, 9.2, -2.2);
    ctx.bezierCurveTo(9.6, 0.4, 3.2, -1.6, -5.4, 6.2);
    ctx.closePath();
    const g = ctx.createLinearGradient(-2, -9, 4, 6);
    g.addColorStop(0, "#fff38a");
    g.addColorStop(0.45, "#ffe14a");
    g.addColorStop(1, "#d4a018");
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = "#8a5a12";
    ctx.lineWidth = 1.05;
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,220,0.55)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-3, -2);
    ctx.quadraticCurveTo(2, -5.5, 6, -1.5);
    ctx.stroke();
    ctx.fillStyle = "#5a3a12";
    ctx.beginPath();
    ctx.roundRect(-9.4, 1.6, 3.6, 4.4, 1.2);
    ctx.fill();
    ctx.fillStyle = "#6a4814";
    ctx.beginPath();
    ctx.ellipse(8.4, -2.6, 1.7, 1.4, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawProj(ctx) {
    for (const p of this.projectiles) {
      if (p.kind === "bazooka" || p.kind === "homing" || p.kind === "strike") {
        this._drawRocket(ctx, p);
        continue;
      }
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.spin || 0);
      if (p.kind === "banana" || p.kind === "peel") {
        this._strokeBanana(ctx, p.kind === "peel" ? 0.72 : 1);
      } else if (p.kind === "holy") {
        ctx.fillStyle = "#d4af37";
        ctx.beginPath();
        ctx.arc(0, 0, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.fillRect(-1.5, -5, 3, 8);
      } else {
        ctx.fillStyle = p.kind === "dynamite" ? "#c43c2c" : "#2f7a38";
        ctx.beginPath();
        ctx.arc(0, 0, (p.r || 3) + 1, 0, Math.PI * 2);
        ctx.fill();
        if (p.kind === "grenade" || p.kind === "cluster") {
          ctx.strokeStyle = "#1a3018";
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = "#6a6a70";
          ctx.fillRect(-3, -7, 6, 4);
        }
      }
      ctx.restore();
    }
  }

  _drawBlasts(ctx) {
    for (const b of this.blasts) {
      const fade = Math.max(0, 1 - b.t / 0.35);
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,210,70," + (0.28 * fade) + ")";
      ctx.fill();
    }
  }

  _drawParticles(ctx) {
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, p.size, p.size);
    }
    ctx.globalAlpha = 1;
    for (const f of this.floaters) {
      ctx.globalAlpha = Math.max(0, f.t);
      ctx.font = "bold 13px Trebuchet MS";
      ctx.textAlign = "center";
      ctx.fillStyle = f.col;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
  }

  _cssLen(name, fallback) {
    const raw = String(getComputedStyle(document.documentElement).getPropertyValue(name) || "").trim();
    const ch = raw.charCodeAt(0);
    if (!raw || ch < 45 || ch > 57) return fallback;
    const value = parseFloat(raw);
    return Number.isFinite(value) ? value : fallback;
  }

  _hudChrome() {
    const topSafe = this._cssLen("--android-safe-top", this._cssLen("--safe-top", 0));
    const leftSafe = this._cssLen("--android-safe-left", this._cssLen("--safe-left", 0));
    const rightSafe = this._cssLen("--android-safe-right", this._cssLen("--safe-right", 0));
    const cv = this.cv.getBoundingClientRect();
    const box = (id) => {
      const el = document.getElementById(id);
      if (!el) return null;
      const b = el.getBoundingClientRect();
      if (b.width < 2 || b.height < 2) return null;
      return { x: b.left - cv.left, y: b.top - cv.top, w: b.width, h: b.height };
    };
    const mute = box("mute-btn");
    const pause = box("pause-btn");
    let btnTop = topSafe + 8;
    let btnBottom = btnTop + 48;
    let btnLeft = this.vw - rightSafe - 8 - 104;
    if (mute && pause) {
      btnTop = Math.min(mute.y, pause.y);
      btnBottom = Math.max(mute.y + mute.h, pause.y + pause.h);
      btnLeft = Math.min(mute.x, pause.x);
    } else if (mute || pause) {
      const b = mute || pause;
      btnTop = b.y;
      btnBottom = b.y + b.h;
      btnLeft = b.x;
    }
    return { topSafe, leftSafe, rightSafe, btnTop, btnBottom, btnLeft };
  }

  _placeHit(id, x, y, w, h) {
    const el = document.getElementById(id);
    if (!el || !this.cv) return;
    const shell = this.cv.parentElement;
    const c = this.cv.getBoundingClientRect();
    const s = shell ? shell.getBoundingClientRect() : c;
    el.style.left = c.left - s.left + x + "px";
    el.style.top = c.top - s.top + y + "px";
    el.style.width = w + "px";
    el.style.height = h + "px";
  }

  _drawHud(ctx) {
    const chrome = this._hudChrome();
    const barW = this._cssLen("--team-bar-width", 176);
    const edge = 8;
    const clockR = 16;
    const barX = chrome.leftSafe + edge;
    const barY = chrome.btnTop;
    const portrait = this.vh > this.vw * 1.15;
    const hp0 = this.teams[0].reduce((s, w) => s + Math.max(0, w.hp), 0);
    const hp1 = this.teams[1].reduce((s, w) => s + Math.max(0, w.hp), 0);
    this._teamBar(ctx, barX, barY + 2, hp0, this.teams[0].length * (this.sudden ? 1 : WORM_HP), "#1e4fa0", "美军", barW);
    this._teamBar(ctx, barX, barY + 28, hp1, this.teams[1].length * (this.sudden ? 1 : WORM_HP), "#2f6b3c", "伊军", barW);
    this._placeHit("bar-us", barX, barY + 2, barW, 26);
    this._placeHit("bar-ir", barX, barY + 28, barW, 26);
    this.hudBars = [
      { team: 0, x: barX, y: barY + 2, w: barW, h: 26 },
      { team: 1, x: barX, y: barY + 28, w: barW, h: 26 },
    ];

    let miniW;
    let miniH;
    let miniX;
    let miniY;
    let clockX;
    let clockY;
    let windX;
    let windY;
    let windW;
    let hintX;
    let hintY;
    let hintAlign;
    const rightEdge = this.vw - chrome.rightSafe - edge;
    if (portrait) {
      miniW = Math.max(112, Math.min(barW, this.vw * 0.42));
      miniH = Math.max(44, Math.round((miniW * WORLD_H) / WORLD_W));
      miniX = barX;
      miniY = barY + 56 + 6;
      clockX = rightEdge - clockR;
      clockY = chrome.btnBottom + 8 + clockR;
      windW = Math.min(110, Math.max(88, this.vw * 0.26));
      windX = rightEdge - windW;
      windY = clockY + clockR + 6;
      hintX = rightEdge;
      hintY = windY + 42;
      hintAlign = "right";
    } else {
      miniW = Math.min(168, Math.max(96, this.vw * 0.17));
      windW = Math.min(118, Math.max(90, this.vw * 0.13));
      miniH = Math.max(40, Math.round((miniW * WORLD_H) / WORLD_W));
      miniX = barX;
      miniY = Math.max(barY + 56 + 6, chrome.btnBottom + 8);
      clockX = rightEdge - clockR;
      clockY = Math.max(miniY + miniH / 2, chrome.btnBottom + 8 + clockR);
      if (clockX + clockR > chrome.btnLeft - 6 && clockY - clockR < chrome.btnBottom) {
        clockY = chrome.btnBottom + 8 + clockR;
      }
      windX = clockX - clockR - 8 - windW;
      windY = clockY - 14;
      if (windX < miniX + miniW + 10) {
        miniW = Math.max(80, windX - 10 - miniX);
        miniH = Math.max(36, Math.round((miniW * WORLD_H) / WORLD_W));
      }
      hintX = this.vw / 2;
      hintY = Math.max(miniY + miniH, windY + 28) + 16;
      hintAlign = "center";
    }
    this.miniRect = { x: miniX, y: miniY, w: miniW, h: miniH };
    this.hudWind = { x: windX, y: windY, w: windW, h: 28 };
    this._drawMiniMap(ctx, miniX, miniY, miniW, miniH);

    ctx.fillStyle = "rgba(42,26,12,0.55)";
    ctx.beginPath();
    ctx.roundRect(windX, windY, windW, 28, 10);
    ctx.fill();
    ctx.fillStyle = "#ffe9a8";
    ctx.font = "800 13px Trebuchet MS, PingFang SC, Microsoft YaHei, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillText("风力 " + (this.wind > 0.05 ? "→ " : this.wind < -0.05 ? "← " : "") + Math.abs(this.wind).toFixed(1), windX + windW / 2, windY + 19);
    const mag = Math.min(1, Math.abs(this.wind) / WIND_MAX);
    ctx.fillStyle = this.wind >= 0 ? "#ffb07a" : "#7ed0ff";
    const barMid = windX + windW / 2;
    ctx.fillRect(this.wind >= 0 ? barMid : barMid - windW * 0.38 * mag, windY + 22, windW * 0.38 * mag, 4);
    if (this.cfg.mode === "train") {
      const kn = windX + ((this.wind / WIND_MAX) * 0.5 + 0.5) * windW;
      ctx.fillStyle = "#fff8e0";
      ctx.beginPath();
      ctx.arc(kn, windY + 14, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#1a1208";
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    const tleft = Math.max(0, this.phase === "retreat" ? this.retreat : this.timer);
    this.hudClock = { x: clockX, y: clockY, r: 16 };
    ctx.fillStyle = "rgba(42,26,12,0.55)";
    ctx.beginPath();
    ctx.arc(clockX, clockY, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = tleft < 6 ? "#ff5a3a" : "#ffe56a";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(clockX, clockY, 14, -Math.PI / 2, -Math.PI / 2 + (tleft / Math.max(1, this.turnTime)) * Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#fff8e0";
    ctx.font = "800 13px Trebuchet MS, PingFang SC, Microsoft YaHei, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(this.cfg.mode === "train" ? "∞" : String(tleft | 0), clockX, clockY + 4);
    let hint = "";
    if (this.peek && this.peek.target && this.peek.target.alive) {
      hint = "查看 " + TEAM_NAME[this.peek.team] + " · " + this.peek.target.name;
    } else if (this.introLeft <= 0 && this._canPickUnit() && this.teams[this.turnTeam].filter((u) => u.alive).length > 1) {
      hint = "点队员或 Tab 换人";
    }
    this.hudHint = hint;
    if (hint) {
      const hintTeam = this.peek && this.peek.target ? this.peek.team : this.turnTeam;
      this._drawHudPill(ctx, hintX, hintY, hint, hintAlign, hintTeam);
    }

    if (this.jetOn || this.jetFuel > 0) {
      ctx.fillStyle = "rgba(20,12,6,0.62)";
      ctx.beginPath();
      const fuelY = portrait ? miniY + miniH + 8 : barY + 56;
      ctx.roundRect(barX, fuelY, barW, 18, 6);
      ctx.fill();
      ctx.fillStyle = this.jetFuel < 25 ? "#ff5a3a" : "#7ed0ff";
      ctx.beginPath();
      ctx.roundRect(barX + 4, fuelY + 3, (barW - 8) * clamp(this.jetFuel / 100, 0, 1), 12, 4);
      ctx.fill();
      ctx.fillStyle = "#fff8e0";
      ctx.font = "800 13px Trebuchet MS, PingFang SC, Microsoft YaHei, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText("燃料 " + Math.max(0, this.jetFuel | 0), barX + 8, fuelY + 13);
    }
  }

  _drawHudPill(ctx, x, y, text, align, team) {
    ctx.save();
    ctx.font = "800 13px Trebuchet MS, PingFang SC, Microsoft YaHei, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const tw = ctx.measureText(text).width;
    const bw = Math.min(this.vw - 24, Math.max(132, tw + 28));
    const left = align === "right" ? x - bw : x - bw / 2;
    ctx.fillStyle = team === 1 ? "rgba(20,42,24,0.62)" : team === 0 ? "rgba(18,32,58,0.62)" : "rgba(42,26,12,0.55)";
    ctx.beginPath();
    ctx.roundRect(left, y - 11, bw, 22, 8);
    ctx.fill();
    ctx.fillStyle = team === 1 ? "#b7e0b4" : team === 0 ? "#b9d4ff" : "#ffe9a8";
    ctx.fillText(text, left + bw / 2, y + 0.5);
    ctx.restore();
  }

  _drawMiniMap(ctx, x, y, w, h) {
    ctx.save();
    ctx.fillStyle = "rgba(10, 18, 30, 0.72)";
    ctx.strokeStyle = "rgba(255, 248, 224, 0.32)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(x - 3, y - 3, w + 6, h + 6, 10);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 6);
    ctx.clip();
    const th = this.t.theme;
    ctx.fillStyle = th.skyTop || "#7ec8ee";
    ctx.fillRect(x, y, w, h);
    try {
      ctx.drawImage(this.t.canvas, x, y, w, h);
    } catch (err) {}
    const waterH = Math.max(4, h * (1 - this.t.waterY / WORLD_H));
    ctx.fillStyle = th.water || "#1d6fa3";
    ctx.globalAlpha = 0.55;
    ctx.fillRect(x, y + h - waterH, w, waterH);
    ctx.globalAlpha = 1;
    const sx = w / WORLD_W;
    const sy = h / WORLD_H;
    for (const wr of this._worms()) {
      if (!wr.alive) continue;
      const px = x + wr.x * sx;
      const py = y + wr.y * sy;
      const on = wr === this.cur;
      ctx.beginPath();
      ctx.arc(px, py, on ? 4.2 : 3, 0, Math.PI * 2);
      ctx.fillStyle = wr.team ? "#3f9a3a" : "#3a7adf";
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = on ? "#ffca28" : "rgba(0,0,0,0.55)";
      ctx.stroke();
      if (on) {
        const pulse = (Math.sin(this.time * 4) + 1) / 2;
        ctx.beginPath();
        ctx.arc(px, py, 6 + pulse * 3, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(255,202,40," + (0.5 - pulse * 0.35) + ")";
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
    }
    for (const c of this.crates) {
      ctx.fillStyle = c.kind === "health" ? "#7bed9f" : "#ffca28";
      ctx.fillRect(x + c.x * sx - 1.8, y + c.y * sy - 1.8, 3.6, 3.6);
    }
    const view = this._view();
    const visW = this.vw / view.z;
    const visH = this.vh / view.z;
    ctx.strokeStyle = "rgba(255,255,255,0.88)";
    ctx.lineWidth = 1.4;
    ctx.strokeRect(x + view.x0 * sx, y + view.y0 * sy, visW * sx, visH * sy);
    ctx.restore();
  }

  _drawTeleFx(ctx) {
    const fx = this.teleFx;
    const w = this.cur;
    if (!fx || !w) return;
    const u = fx.t / fx.dur;
    const fadeOut = clamp(1 - u / 0.42, 0, 1);
    if (fadeOut > 0.02) {
      this._drawWorm(ctx, w, { x: fx.fromX, y: fx.fromY, alpha: fadeOut, ghost: true, force: true });
    }
    const inn = clamp((u - 0.28) / 0.5, 0, 1);
    if (inn > 0) {
      const ring = (u - 0.28) * 64;
      ctx.save();
      ctx.strokeStyle = "rgba(125,255,106," + (1 - inn) * 0.95 + ")";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(fx.toX, fx.toY - 10, 10 + ring, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = "rgba(255,248,224," + (1 - inn) * 0.7 + ")";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(fx.toX, fx.toY - 10, 4 + ring * 0.55, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      this._drawWorm(ctx, w, { x: fx.toX, y: fx.toY, alpha: inn, force: true });
    }
  }

  _teamBar(ctx, x, y, hp, max, col, name, width = 176) {
    ctx.fillStyle = "rgba(20,12,6,0.62)";
    ctx.beginPath();
    ctx.roundRect(x, y, width, 24, 8);
    ctx.fill();
    const w = (width - 8) * clamp(hp / Math.max(1, max), 0, 1);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.roundRect(x + 4, y + 4, Math.max(0, w), 16, 5);
    ctx.fill();
    ctx.fillStyle = "#fff8e0";
    ctx.font = "800 13px Trebuchet MS, PingFang SC, Microsoft YaHei, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(name + "  " + (hp | 0), x + 10, y + 16);
  }
}
