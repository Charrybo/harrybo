import { Sfx } from "./audio.js";
import { Battle, WEAPON_LIST } from "./game.js";
import { themeList } from "./terrain.js";
import { drawWeaponIcon, makeWeaponCanvas } from "./wepicons.js";

const IN_ANDROID = window.__WORMFRONT_ANDROID__ === true;
document.documentElement.classList.toggle("android-shell", IN_ANDROID);

const WEP_GROUPS = [
  { title: "炮弹", ids: ["bazooka", "homing", "airstrike"] },
  { title: "投掷爆破", ids: ["grenade", "cluster", "banana", "holy", "dynamite"] },
  { title: "枪械近战", ids: ["shotgun", "uzi", "bat", "punch"] },
  { title: "工具", ids: ["rope", "jetpack", "torch", "drill", "teleport", "girder"] },
  { title: "其他", ids: ["skip", "surrender"] },
];

const $ = (id) => document.getElementById(id);
if (IN_ANDROID) {
  const qrImg = $("qr-img");
  const qrBig = $("qr-big");
  const qrCap = $("qr-cap");
  if (qrImg) {
    qrImg.src = "assets/qr-wechat.png";
    qrImg.alt = "微信扫码";
  }
  if (qrBig) {
    qrBig.src = "assets/qr-wechat.png";
    qrBig.alt = "微信扫码";
  }
  if (qrCap) qrCap.textContent = "微信扫码";
}
const screens = {
  menu: $("screen-menu"),
  setup: $("screen-setup"),
  how: $("screen-how"),
  game: $("screen-game"),
  result: $("screen-result"),
};

function relabel() {
  if (typeof window.__paintLabels !== "function") return;
  requestAnimationFrame(function () {
    window.__paintLabels();
    setTimeout(window.__paintLabels, 50);
  });
}

function show(name) {
  Object.keys(screens).forEach((k) => screens[k].classList.toggle("hidden", k !== name));
  relabel();
}

const state = {
  mode: "classic",
  vs: "ai",
  diff: "normal",
  count: 4,
  turnTime: 30,
  map: "random",
  side: 0,
  hotseatPick: "auto",
  orient: "landscape",
  last: null,
};

let battle = null;
let resultTimer = 0;

function chips(el, items, key) {
  el.innerHTML = "";
  items.forEach((it) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "chip" + (state[key] === it.v ? " on" : "");
    b.setAttribute("data-label", it.l);
    b.setAttribute("aria-label", it.l);
    b.onclick = () => {
      state[key] = it.v;
      chips(el, items, key);
      syncSideRow();
      syncOrientGate();
      Sfx.click();
    };
    el.appendChild(b);
  });
}

function fillSetup() {
  chips($("opt-mode"), [
    { v: "classic", l: "经典对战" },
    { v: "blitz", l: "急速战" },
    { v: "sudden", l: "突然死亡" },
  ], "mode");
  chips($("opt-vs"), [
    { v: "ai", l: "打电脑" },
    { v: "hotseat", l: "双人轮流" },
  ], "vs");
  syncSideRow();
  chips($("opt-diff"), [
    { v: "easy", l: "简单" },
    { v: "normal", l: "普通" },
    { v: "hard", l: "困难" },
  ], "diff");
  chips($("opt-count"), [
    { v: 2, l: "2 人" },
    { v: 3, l: "3 人" },
    { v: 4, l: "4 人" },
  ], "count");
  chips($("opt-time"), [
    { v: 30, l: "30 秒" },
    { v: 45, l: "45 秒" },
    { v: 60, l: "60 秒" },
  ], "turnTime");
  chips($("opt-orient"), [
    { v: "landscape", l: "横屏（推荐）" },
    { v: "portrait", l: "竖屏" },
  ], "orient");
  chips($("opt-map"), [{ v: "random", l: "随机" }].concat(themeList().map((t) => ({ v: t.id, l: t.name }))), "map");
}

function syncOrientGate() {
  const gate = $("rotate-gate");
  if (!gate) return;
  const intro = $("screen-intro");
  const introOn = intro && intro.className.indexOf("hidden") < 0;
  const inGame = screens.game && screens.game.className.indexOf("hidden") < 0;
  const preferLand = state.orient !== "portrait";
  const isPort = window.innerHeight >= window.innerWidth;
  const show = !introOn && inGame && preferLand && isPort;
  gate.classList.toggle("hidden", !show);
  gate.setAttribute("aria-hidden", show ? "false" : "true");
  if (show) {
    if (battle && !battle.paused) {
      battle.pause();
      gate._wfAutoPaused = true;
    }
  } else if (gate._wfAutoPaused) {
    gate._wfAutoPaused = false;
    if (battle) battle.resume();
  }
}
window.syncOrientGate = syncOrientGate;

function syncSideRow() {
  const hotseat = state.vs === "hotseat" && state.mode !== "train";
  if (hotseat) {
    if (state.hotseatPick !== "manual") state.hotseatPick = "auto";
    $("lbl-side").textContent = "轮换";
    $("lbl-side").style.display = "";
    $("opt-side").style.display = "";
    chips($("opt-side"), [
      { v: "auto", l: "自动顺序" },
      { v: "manual", l: "手动选人" },
    ], "hotseatPick");
    return;
  }
  if (state.side !== 0 && state.side !== 1) state.side = 0;
  $("lbl-side").textContent = "阵营";
  if (state.mode === "train") state.mode = "classic";
  const show = state.vs === "ai";
  $("lbl-side").style.display = show ? "" : "none";
  $("opt-side").style.display = show ? "" : "none";
  if (show) {
    chips($("opt-side"), [
      { v: 0, l: "美军" },
      { v: 1, l: "伊军" },
    ], "side");
  }
}

function isTouch() {
  try {
    if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) return true;
  } catch (e) {}
  return (navigator.maxTouchPoints || 0) > 0 || "ontouchstart" in window;
}

function buildWeapons() {
  let surrenderArm = 0;
  const grid = $("weapon-grid");
  grid.innerHTML = "";
  const byId = Object.fromEntries(WEAPON_LIST.map((w) => [w.id, w]));
  WEP_GROUPS.forEach((g) => {
    const cat = document.createElement("div");
    cat.className = "wep-cat";
    cat.setAttribute("data-label", g.title);
    grid.appendChild(cat);
    const row = document.createElement("div");
    row.className = "wep-row";
    g.ids.forEach((id) => {
      const w = byId[id];
      const b = document.createElement("button");
      b.type = "button";
      b.className = "wep";
      b.dataset.id = id;
      b.appendChild(makeWeaponCanvas(id, 96, 64));
      const ammo = document.createElement("span");
      ammo.className = "ammo";
      ammo.setAttribute("data-label", w.ammo === Infinity ? "∞" : String(w.ammo));
      b.appendChild(ammo);
      const nm = document.createElement("span");
      nm.className = "nm";
      nm.setAttribute("data-label", w.name);
      b.appendChild(nm);
      b.onclick = () => {
        if (!battle) return;
        if (id !== "surrender") {
          surrenderArm = 0;
          document.querySelectorAll(".wep.confirm").forEach((el) => {
            el.classList.remove("confirm");
            const n = el.querySelector(".nm");
            if (n) n.setAttribute("data-label", "投降");
          });
          battle.selectWeapon(id);
          $("weapon-panel").classList.remove("open");
          return;
        }
        if (surrenderArm && Date.now() - surrenderArm < 3000) {
          surrenderArm = 0;
          battle._doSurrender();
          $("weapon-panel").classList.remove("open");
          return;
        }
        surrenderArm = Date.now();
        b.classList.add("confirm");
        const nm = b.querySelector(".nm");
        if (nm) nm.setAttribute("data-label", "再点一次");
        setTimeout(() => {
          if (!surrenderArm) return;
          surrenderArm = 0;
          b.classList.remove("confirm");
          if (nm) nm.setAttribute("data-label", "投降");
        }, 3000);
      };
      row.appendChild(b);
    });
    grid.appendChild(row);
  });
}

function refreshWeapons() {
  if (!battle) return;
  const wep = WEAPON_LIST.find((x) => x.id === battle.weapon);
  document.querySelectorAll(".wep").forEach((el) => {
    const id = el.dataset.id;
    const n = battle.ammo[id];
    el.querySelector(".ammo").setAttribute("data-label", n === Infinity ? "∞" : String(n));
    el.classList.toggle("empty", n <= 0);
    el.classList.toggle("cur", battle.weapon === id);
  });
  const name = wep ? wep.name : "";
  const ammo = battle.ammo[battle.weapon];
  const ammoS = ammo === Infinity ? "∞" : String(ammo);
  $("wep-now-name").setAttribute("data-label", name);
  $("weapon-btn").setAttribute("aria-label", name);
  $("wep-now-ammo").setAttribute("data-label", ammoS);
  $("wep-head-cur").setAttribute("data-label", "当前：" + name);
  const icon = $("wep-now-icon");
  if (icon) {
    const ictx = icon.getContext("2d");
    if (ictx) drawWeaponIcon(ictx, battle.weapon, icon.width, icon.height);
  }
  const fuse = $("wep-fuse");
  if (["grenade", "cluster", "banana"].indexOf(battle.weapon) >= 0) {
    fuse.classList.remove("hidden");
    fuse.setAttribute("data-label", "引信 " + battle.fuseSet + " 秒 · 点此切换");
    relabel();
  } else {
    fuse.classList.add("hidden");
  }
}

function banner(text, ms, team) {
  const el = $("banner");
  el.textContent = text;
  el.classList.add("show");
  el.classList.toggle("big", (ms || 0) > 2000);
  el.classList.toggle("team-us", team === 0);
  el.classList.toggle("team-ir", team === 1);
  clearTimeout(banner._t);
  banner._t = setTimeout(() => {
    el.classList.remove("show");
    el.classList.remove("big");
    el.classList.remove("team-us");
    el.classList.remove("team-ir");
  }, ms || 1600);
}

function logKind(text, kind) {
  if (kind) return kind;
  const s = String(text || "");
  if (/阵亡|落水|投降/.test(s)) return "kill";
  if (/先手|出击|跳过|时间到|走位|回合|轮到/.test(s)) return "turn";
  if (/风力/.test(s)) return "wind";
  if (/空投|补给|急救/.test(s)) return "pickup";
  if (/被炸|打空|受伤|升龙|分裂/.test(s)) return "hurt";
  return "";
}

function log(text, team, kind) {
  const el = $("log");
  const n = document.createElement("div");
  const k = logKind(text, kind);
  n.className = "log-line" + (k ? " " + k : "") + (team === 1 ? " team-ir" : team === 0 ? " team-us" : "");
  n.textContent = text;
  if (el.firstChild) el.insertBefore(n, el.firstChild);
  else el.appendChild(n);
  while (el.childNodes.length > 4 && el.lastChild) el.removeChild(el.lastChild);
}

function startBattle(cfg) {
  stopBattle();
  state.last = cfg;
  document.body.classList.toggle("desktop", !isTouch());
  show("game");
  $("pause-overlay").classList.add("hidden");
  $("weapon-panel").classList.remove("open");
  $("log").innerHTML = "";
  const cv = $("game");
  battle = new Battle(cv, cfg, {
    onBanner: banner,
    onLog: log,
    onWeapon: refreshWeapons,
    onToggleWeapons: () => $("weapon-panel").classList.toggle("open"),
    onGameOver(winner, title) {
      $("result-title").textContent = title;
      $("result-sub").textContent =
        winner === 0 ? "美军拿下了这条战线" : winner === 1 ? "伊军守住了阵地" : "战场上已经没有活口";
      clearTimeout(resultTimer);
      resultTimer = setTimeout(() => show("result"), 400);
    },
  });
  buildWeapons();
  refreshWeapons();
  window.__battle = battle;
  setTimeout(() => {
    if (battle) battle.start();
  }, 200);
  Sfx.unlock();
  syncOrientGate();
}

function stopBattle() {
  clearTimeout(resultTimer);
  if (battle) {
    battle.destroy();
    battle = null;
  }
  window.__battle = null;
  syncOrientGate();
}

if ($("title-plate") && $("author-credit")) {
  $("title-plate").onclick = () => {
    $("author-credit").classList.toggle("show");
  };
}
$("qr-box").onclick = () => {
  $("qr-pop").classList.remove("hidden");
};
$("qr-pop-close").onclick = () => $("qr-pop").classList.add("hidden");
(function setupServiceWorker() {
  if (IN_ANDROID || !("serviceWorker" in navigator)) return;
  const host = location.hostname || "";
  const onCloud =
    /tcloudbaseapp|tcb\.qcloud|cloudbase|qcloud\.la/i.test(host);
  if (onCloud) {
    navigator.serviceWorker.getRegistrations().then(function (regs) {
      regs.forEach(function (r) {
        r.unregister();
      });
    });
    return;
  }
  const swUrl = new URL("sw.js", document.baseURI || location.href);
  navigator.serviceWorker.register(swUrl.href).catch(function () {});
})();
$("btn-play").onclick = () => {
  Sfx.unlock();
  Sfx.click();
  fillSetup();
  show("setup");
};
$("btn-train").onclick = () => {
  Sfx.unlock();
  startBattle({
    mode: "train",
    vs: "hotseat",
    diff: "normal",
    count: 3,
    turnTime: 999,
    map: "random",
    hotseatPick: "manual",
  });
};
$("btn-how").onclick = () => {
  Sfx.click();
  show("how");
};
$("btn-how-back").onclick = () => show("menu");
if ($("btn-use-portrait")) {
  $("btn-use-portrait").onclick = () => {
    state.orient = "portrait";
    fillSetup();
    syncOrientGate();
    Sfx.click();
  };
}
window.addEventListener("resize", syncOrientGate);
window.addEventListener("orientationchange", () => setTimeout(syncOrientGate, 80));
$("btn-setup-back").onclick = () => show("menu");
$("btn-setup-go").onclick = () => {
  Sfx.unlock();
  startBattle(Object.assign({}, state));
};
$("btn-again").onclick = () => startBattle(Object.assign({}, state.last || state));
$("btn-result-menu").onclick = () => {
  stopBattle();
  show("menu");
};
$("pause-btn").onclick = () => {
  if (!battle) return;
  battle.pause();
  $("pause-overlay").classList.remove("hidden");
  relabel();
};
$("btn-resume").onclick = () => {
  $("pause-overlay").classList.add("hidden");
  if (battle) battle.resume();
};
$("btn-quit").onclick = () => {
  stopBattle();
  $("pause-overlay").classList.add("hidden");
  show("menu");
};
$("btn-exit").onclick = () => {
  stopBattle();
  $("pause-overlay").classList.add("hidden");
  if (IN_ANDROID) {
    location.href = "https://app.wormfront.local/__app/exit";
    return;
  }
  show("menu");
  try {
    window.close();
  } catch (e) {}
};
$("mute-btn").onclick = () => {
  const m = Sfx.toggleMute();
  $("mute-btn").setAttribute("data-label", m ? "静音" : "声开");
  $("mute-btn").setAttribute("aria-label", m ? "静音" : "声开");
};
$("wep-fuse").onclick = (e) => {
  e.preventDefault();
  e.stopPropagation();
  if (battle) battle.cycleFuse();
};
$("weapon-btn").onclick = () => {
  $("weapon-panel").classList.toggle("open");
  relabel();
};
$("wep-close").onclick = () => $("weapon-panel").classList.remove("open");
$("bar-us").onclick = (e) => {
  e.preventDefault();
  e.stopPropagation();
  if (battle) battle._tapTeamBar(0);
};
$("bar-ir").onclick = (e) => {
  e.preventDefault();
  e.stopPropagation();
  if (battle) battle._tapTeamBar(1);
};

function bindPtr(el, down, up, move) {
  if (window.wfBindPtr) {
    window.wfBindPtr(el, down, up, move);
    return;
  }
  el.addEventListener("pointerdown", down);
  if (up) {
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
  }
  if (move) el.addEventListener("pointermove", move);
}

document.querySelectorAll("#touch .tbtn").forEach((b) => {
  const act = b.getAttribute("data-act");
  const down = (e) => {
    e.preventDefault();
    e.stopPropagation();
    Sfx.unlock();
    try {
      if (b.setPointerCapture && e.pointerId != null) b.setPointerCapture(e.pointerId);
    } catch (err) {}
    if (battle) battle.setAct(act, true);
  };
  const up = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (battle) battle.setAct(act, false);
  };
  bindPtr(b, down, up);
});

const aimSlide = $("aim-slide");
function aimFromEvent(e) {
  const r = aimSlide.getBoundingClientRect();
  const t = (e.clientY - r.top) / Math.max(1, r.height);
  if (battle) battle.setAimSlide(t);
}
bindPtr(
  aimSlide,
  (e) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      if (aimSlide.setPointerCapture && e.pointerId != null) aimSlide.setPointerCapture(e.pointerId);
    } catch (err) {}
    Sfx.unlock();
    aimFromEvent(e);
  },
  null,
  (e) => {
    if (e.buttons || e.pressure > 0) {
      e.preventDefault();
      e.stopPropagation();
      aimFromEvent(e);
    }
  }
);

window.addEventListener("keydown", (e) => {
  if (!battle) return;
  const code = window.wfKeyCode(e);
  if (
    ["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Tab", "Equal", "Minus", "Digit0", "NumpadAdd", "NumpadSubtract"].indexOf(
      code
    ) >= 0
  )
    e.preventDefault();
  if (code === "Escape") {
    if (!$("pause-overlay").classList.contains("hidden")) {
      $("btn-resume").click();
    } else if ($("weapon-panel").classList.contains("open")) {
      $("weapon-panel").classList.remove("open");
    } else {
      $("pause-btn").click();
    }
    return;
  }
  battle.setKey(code, true);
});
window.addEventListener("keyup", (e) => {
  if (battle) battle.setKey(window.wfKeyCode(e), false);
});

const unlockOnce = () => {
  Sfx.unlock();
  window.removeEventListener("pointerdown", unlockOnce);
  window.removeEventListener("touchstart", unlockOnce);
  window.removeEventListener("mousedown", unlockOnce);
};
window.addEventListener("pointerdown", unlockOnce);
window.addEventListener("touchstart", unlockOnce);
window.addEventListener("mousedown", unlockOnce);

window.WormfrontApp = Object.freeze({
  back() {
    const qrPop = $("qr-pop");
    if (qrPop && !qrPop.classList.contains("hidden")) {
      qrPop.classList.add("hidden");
      return true;
    }
    if (!$("screen-setup").classList.contains("hidden") || !$("screen-how").classList.contains("hidden")) {
      show("menu");
      return true;
    }
    if (!$("screen-result").classList.contains("hidden")) {
      stopBattle();
      show("menu");
      return true;
    }
    if (!$("screen-game").classList.contains("hidden")) {
      if ($("weapon-panel").classList.contains("open")) {
        $("weapon-panel").classList.remove("open");
      } else if (!$("pause-overlay").classList.contains("hidden")) {
        $("btn-resume").click();
      } else {
        $("pause-btn").click();
      }
      return true;
    }
    return false;
  }
});

fillSetup();
show("menu");
window.__wfReady = 1;
