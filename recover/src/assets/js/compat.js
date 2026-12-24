(function () {
  function blockCopy(e) {
    e.preventDefault();
    return false;
  }
  ["contextmenu", "selectstart", "copy", "cut", "dragstart"].forEach(function (ev) {
    document.addEventListener(ev, blockCopy, true);
  });

  function ancestorHidden(el) {
    var p = el;
    while (p && p.nodeType === 1) {
      var d = window.getComputedStyle(p);
      if (d.display === "none" || d.visibility === "hidden") return true;
      p = p.parentElement;
    }
    return false;
  }

  function fillSpaced(ctx, text, x, y, ls) {
    if (!ls) {
      ctx.fillText(text, x, y);
      return;
    }
    var total = 0;
    var i;
    for (i = 0; i < text.length; i++) total += ctx.measureText(text.charAt(i)).width;
    total += ls * Math.max(0, text.length - 1);
    var cx = x - total / 2;
    var align = ctx.textAlign;
    ctx.textAlign = "left";
    for (i = 0; i < text.length; i++) {
      ctx.fillText(text.charAt(i), cx, y);
      cx += ctx.measureText(text.charAt(i)).width + ls;
    }
    ctx.textAlign = align;
  }

  var labelRo = null;
  if (typeof ResizeObserver !== "undefined") {
    labelRo = new ResizeObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) paintLabel(entries[i].target);
    });
  }

  function watchLabel(el) {
    if (!labelRo || !el || el.__lblRo) return;
    el.__lblRo = 1;
    try {
      labelRo.observe(el);
    } catch (eRo) {}
  }

  function paintLabel(el) {
    if (!el || !el.getAttribute) return;
    var label = el.getAttribute("data-label");
    if (label == null) return;
    watchLabel(el);
    if (ancestorHidden(el)) return;
    var cv = null;
    var kids = el.children;
    for (var i = 0; i < kids.length; i++) {
      if (kids[i].className && String(kids[i].className).indexOf("lbl-cv") >= 0) {
        cv = kids[i];
        break;
      }
    }
    if (!cv) {
      cv = document.createElement("canvas");
      cv.className = "lbl-cv";
      cv.setAttribute("aria-hidden", "true");
      el.insertBefore(cv, el.firstChild);
    }
    var cs = window.getComputedStyle(el);
    var size = cs.fontSize || "15px";
    var weight = cs.fontWeight || "800";
    var family = cs.fontFamily || "sans-serif";
    var font = weight + " " + size + " " + family;
    var ctx = cv.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.font = font;
    var tw = 0;
    try {
      tw = ctx.measureText(label).width;
    } catch (eMeas) {}
    var px = parseFloat(size) || 15;
    var ls = parseFloat(cs.letterSpacing);
    if (!isFinite(ls)) ls = 0;
    if (ls && label.length > 1) tw += ls * (label.length - 1);
    var padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
    var padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
    var contentW = (el.clientWidth || 0) - padX;
    var contentH = (el.clientHeight || 0) - padY;
    var cssW = String(cs.width || "");
    var fillParent = cssW.indexOf("%") >= 0;
    if (!fillParent && label && tw > 4 && contentW < 8) {
      var want = Math.ceil(tw + padX + 12);
      if ((parseFloat(el.style.minWidth) || 0) < want) el.style.minWidth = want + "px";
    }
    if (label && px > 4 && contentH < px) {
      var wantH = Math.ceil(px * 1.4 + padY);
      if ((parseFloat(el.style.minHeight) || 0) < wantH) el.style.minHeight = wantH + "px";
    }
    var w = el.clientWidth || el.offsetWidth;
    var h = el.clientHeight || el.offsetHeight;
    if (w < 8 || h < 8) return;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var pw = Math.max(1, Math.ceil(w * dpr));
    var ph = Math.max(1, Math.ceil(h * dpr));
    if (cv.width !== pw) cv.width = pw;
    if (cv.height !== ph) cv.height = ph;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    var drawPx = px;
    var maxW = Math.max(8, w - 10);
    if (tw > maxW && tw > 0) {
      drawPx = Math.max(9, px * (maxW / tw));
      font = weight + " " + drawPx + "px " + family;
      ls = ls * (drawPx / px);
    }
    ctx.font = font;
    ctx.fillStyle = cs.color || "#1a1c16";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    fillSpaced(ctx, label, w / 2, h / 2 + 0.5, ls);
  }

  function paintAllLabels() {
    var nodes = document.querySelectorAll("[data-label]");
    for (var i = 0; i < nodes.length; i++) paintLabel(nodes[i]);
  }
  window.__paintLabels = paintAllLabels;

  function bootLabels() {
    paintAllLabels();
    requestAnimationFrame(paintAllLabels);
    setTimeout(paintAllLabels, 60);
    setTimeout(paintAllLabels, 300);
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(paintAllLabels).catch(function () {});
    }
    if (typeof MutationObserver !== "undefined") {
      var mo = new MutationObserver(function () {
        paintAllLabels();
      });
      mo.observe(document.documentElement, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ["data-label"],
      });
    }
    window.addEventListener("resize", function () {
      setTimeout(paintAllLabels, 40);
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bootLabels);
  else bootLabels();

  var C = typeof CanvasRenderingContext2D !== "undefined" ? CanvasRenderingContext2D.prototype : null;
  if (C && !C.roundRect) {
    C.roundRect = function (x, y, w, h, r) {
      if (w < 0) {
        x += w;
        w = -w;
      }
      if (h < 0) {
        y += h;
        h = -h;
      }
      r = Math.max(0, Math.min(r || 0, w / 2, h / 2));
      this.moveTo(x + r, y);
      this.arcTo(x + w, y, x + w, y + h, r);
      this.arcTo(x + w, y + h, x, y + h, r);
      this.arcTo(x, y + h, x, y, r);
      this.arcTo(x, y, x + w, y, r);
      this.closePath();
      return this;
    };
  }
  if (C && !C.ellipse) {
    C.ellipse = function (x, y, rx, ry, rot, a0, a1, ccw) {
      this.save();
      this.translate(x, y);
      this.rotate(rot || 0);
      this.scale(rx || 0.0001, ry || 0.0001);
      this.arc(0, 0, 1, a0 || 0, a1 == null ? Math.PI * 2 : a1, ccw);
      this.restore();
    };
  }

  if (!Object.assign) {
    Object.assign = function (t) {
      if (t == null) throw new TypeError("assign");
      var to = Object(t);
      for (var i = 1; i < arguments.length; i++) {
        var s = arguments[i];
        if (s == null) continue;
        for (var k in s) if (Object.prototype.hasOwnProperty.call(s, k)) to[k] = s[k];
      }
      return to;
    };
  }
  if (!Object.fromEntries) {
    Object.fromEntries = function (it) {
      var o = {};
      if (it && typeof it.forEach === "function") {
        it.forEach(function (p) {
          o[p[0]] = p[1];
        });
      } else if (it && typeof it.length === "number") {
        for (var i = 0; i < it.length; i++) o[it[i][0]] = it[i][1];
      }
      return o;
    };
  }
  if (!Object.entries) {
    Object.entries = function (o) {
      var r = [];
      for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) r.push([k, o[k]]);
      return r;
    };
  }
  if (!Object.values) {
    Object.values = function (o) {
      var r = [];
      for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) r.push(o[k]);
      return r;
    };
  }
  if (!Object.keys) {
    Object.keys = function (o) {
      var r = [];
      for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) r.push(k);
      return r;
    };
  }

  if (!String.prototype.startsWith) {
    String.prototype.startsWith = function (s) {
      return this.indexOf(s) === 0;
    };
  }
  if (!String.prototype.includes) {
    String.prototype.includes = function (s) {
      return this.indexOf(s) >= 0;
    };
  }
  if (!String.prototype.padStart) {
    String.prototype.padStart = function (n, ch) {
      var s = String(this);
      ch = ch == null ? " " : String(ch);
      while (s.length < n) s = ch + s;
      return s;
    };
  }
  if (!Array.prototype.includes) {
    Array.prototype.includes = function (v) {
      return this.indexOf(v) >= 0;
    };
  }
  if (!Array.prototype.find) {
    Array.prototype.find = function (fn) {
      for (var i = 0; i < this.length; i++) if (fn(this[i], i, this)) return this[i];
    };
  }
  if (!Array.prototype.findIndex) {
    Array.prototype.findIndex = function (fn) {
      for (var i = 0; i < this.length; i++) if (fn(this[i], i, this)) return i;
      return -1;
    };
  }
  if (!Array.from) {
    Array.from = function (a) {
      if (!a) return [];
      if (typeof a.length === "number") return Array.prototype.slice.call(a);
      var r = [];
      if (typeof a.forEach === "function") {
        a.forEach(function (v) {
          r.push(v);
        });
        return r;
      }
      return r;
    };
  }
  if (typeof NodeList !== "undefined" && NodeList.prototype && !NodeList.prototype.forEach) {
    NodeList.prototype.forEach = Array.prototype.forEach;
  }
  if (typeof DOMTokenList !== "undefined" && DOMTokenList.prototype) {
    try {
      var probe = document.createElement("div");
      probe.classList.add("a");
      probe.classList.toggle("a", true);
      if (!probe.classList.contains("a")) {
        var origToggle = DOMTokenList.prototype.toggle;
        DOMTokenList.prototype.toggle = function (token, force) {
          if (arguments.length > 1) {
            if (force) this.add(token);
            else this.remove(token);
            return !!force;
          }
          return origToggle.call(this, token);
        };
      }
    } catch (eToggle) {}
  }
  if (typeof Element !== "undefined" && Element.prototype) {
    if (!Element.prototype.matches) {
      Element.prototype.matches =
        Element.prototype.webkitMatchesSelector ||
        Element.prototype.msMatchesSelector ||
        function (sel) {
          var n = (this.parentNode || document).querySelectorAll(sel);
          for (var i = 0; i < n.length; i++) if (n[i] === this) return true;
          return false;
        };
    }
    if (!Element.prototype.closest) {
      Element.prototype.closest = function (sel) {
        var el = this;
        while (el && el.nodeType === 1) {
          if (el.matches(sel)) return el;
          el = el.parentElement || el.parentNode;
          if (el && el.nodeType !== 1) break;
        }
        return null;
      };
    }
    if (!Element.prototype.remove) {
      Element.prototype.remove = function () {
        if (this.parentNode) this.parentNode.removeChild(this);
      };
    }
    if (!Element.prototype.prepend) {
      Element.prototype.prepend = function (node) {
        this.insertBefore(node, this.firstChild);
      };
    }
  }
  if (!Number.isFinite) {
    Number.isFinite = function (n) {
      return typeof n === "number" && isFinite(n);
    };
  }
  if (!Number.isNaN) {
    Number.isNaN = function (n) {
      return typeof n === "number" && isNaN(n);
    };
  }
  if (!Math.hypot) {
    Math.hypot = function () {
      var s = 0;
      for (var i = 0; i < arguments.length; i++) s += arguments[i] * arguments[i];
      return Math.sqrt(s);
    };
  }
  if (!Math.sign) {
    Math.sign = function (n) {
      n = +n;
      if (n > 0) return 1;
      if (n < 0) return -1;
      return n;
    };
  }
  if (!Math.imul) {
    Math.imul = function (a, b) {
      var ah = (a >>> 16) & 0xffff;
      var al = a & 0xffff;
      var bh = (b >>> 16) & 0xffff;
      var bl = b & 0xffff;
      return (al * bl + (((ah * bl + al * bh) << 16) >>> 0)) | 0;
    };
  }
  if (!Math.trunc) {
    Math.trunc = function (n) {
      return n < 0 ? Math.ceil(n) : Math.floor(n);
    };
  }
  if (!window.requestAnimationFrame) {
    window.requestAnimationFrame = function (fn) {
      return setTimeout(function () {
        fn(Date.now());
      }, 16);
    };
  }
  if (!window.cancelAnimationFrame) {
    window.cancelAnimationFrame = function (id) {
      clearTimeout(id);
    };
  }
  if (typeof performance === "undefined") window.performance = {};
  if (!performance.now) {
    var t0 = Date.now();
    performance.now = function () {
      return Date.now() - t0;
    };
  }

  var passiveOk = false;
  try {
    var opts = Object.defineProperty({}, "passive", {
      get: function () {
        passiveOk = true;
        return false;
      },
    });
    window.addEventListener("t", null, opts);
    window.removeEventListener("t", null, opts);
  } catch (ePass) {}
  window.wfListen = function (el, type, fn, wantPassive) {
    if (!el) return;
    if (wantPassive === false) {
      try {
        el.addEventListener(type, fn, passiveOk ? { passive: false } : false);
        return;
      } catch (e1) {}
    }
    el.addEventListener(type, fn, false);
  };

  var KEY_MAP = {
    8: "Backspace",
    9: "Tab",
    13: "Enter",
    16: "ShiftLeft",
    17: "ControlLeft",
    18: "AltLeft",
    27: "Escape",
    32: "Space",
    37: "ArrowLeft",
    38: "ArrowUp",
    39: "ArrowRight",
    40: "ArrowDown",
    81: "KeyQ",
    69: "KeyE",
    82: "KeyR",
    87: "KeyW",
    65: "KeyA",
    83: "KeyS",
    68: "KeyD",
    48: "Digit0",
    49: "Digit1",
    50: "Digit2",
    51: "Digit3",
    52: "Digit4",
    61: "Equal",
    107: "NumpadAdd",
    109: "NumpadSubtract",
    173: "Minus",
    187: "Equal",
    189: "Minus",
    53: "Digit5",
  };
  window.wfKeyCode = function (e) {
    if (e && e.code) return e.code;
    var k = (e && (e.keyCode || e.which)) || 0;
    if (KEY_MAP[k]) return KEY_MAP[k];
    if (k >= 65 && k <= 90) return "Key" + String.fromCharCode(k);
    if (k >= 48 && k <= 57) return "Digit" + String.fromCharCode(k);
    return "";
  };

  function synthPtr(src, buttons, orig) {
    return {
      pointerId: src.identifier != null ? src.identifier + 2 : 1,
      clientX: src.clientX,
      clientY: src.clientY,
      pointerType: src.identifier != null ? "touch" : "mouse",
      button: 0,
      buttons: buttons,
      pressure: buttons ? 0.5 : 0,
      preventDefault: function () {
        if (orig && orig.preventDefault) orig.preventDefault();
      },
      stopPropagation: function () {
        if (orig && orig.stopPropagation) orig.stopPropagation();
      },
    };
  }

  window.wfBindPtr = function (el, downFn, upFn, moveFn) {
    if (!el) return;
    if (window.PointerEvent) {
      el.addEventListener("pointerdown", downFn);
      if (upFn) {
        el.addEventListener("pointerup", upFn);
        el.addEventListener("pointercancel", upFn);
      }
      if (moveFn) el.addEventListener("pointermove", moveFn);
      return;
    }
    var tracking = false;
    var lastTouch = 0;
    var onStart = function (e) {
      var isTouch = !!(e.changedTouches && e.changedTouches.length);
      if (!isTouch && Date.now() - lastTouch < 700) return;
      if (isTouch) lastTouch = Date.now();
      if (e.preventDefault) e.preventDefault();
      tracking = true;
      var t = isTouch ? e.changedTouches[0] : e;
      downFn(synthPtr(t, 1, e));
    };
    var onEnd = function (e) {
      if (!tracking) return;
      var isTouch = !!(e.changedTouches && e.changedTouches.length);
      if (!isTouch && Date.now() - lastTouch < 700) return;
      tracking = false;
      if (!upFn) return;
      var t = isTouch ? e.changedTouches[0] : e;
      upFn(synthPtr(t, 0, e));
    };
    var onMove = function (e) {
      if (!moveFn || !tracking) return;
      if (e.preventDefault) e.preventDefault();
      var t = e.changedTouches ? e.changedTouches[0] : e;
      moveFn(synthPtr(t, 1, e));
    };
    window.wfListen(el, "touchstart", onStart, false);
    window.wfListen(document, "touchend", onEnd, false);
    window.wfListen(document, "touchcancel", onEnd, false);
    if (moveFn) window.wfListen(el, "touchmove", onMove, false);
    el.addEventListener("mousedown", onStart, false);
    window.addEventListener("mouseup", onEnd, false);
    if (moveFn) {
      window.addEventListener(
        "mousemove",
        function (e) {
          if (tracking) onMove(e);
        },
        false
      );
    }
  };

  function syncOri() {
    var w = window.innerWidth || 0;
    var h = window.innerHeight || 0;
    if (window.visualViewport && window.visualViewport.height) h = window.visualViewport.height;
    var p = h >= w;
    var shortSide = w < h ? w : h;
    var r = document.documentElement;
    if (r.classList) {
      r.classList.toggle("is-portrait", p);
      r.classList.toggle("is-landscape", !p);
      r.classList.toggle("compact", shortSide < 360 || (!p && h < 390));
    }
    r.style.height = h + "px";
    r.style.setProperty("--app-height", h + "px");
    if (document.body) document.body.style.height = h + "px";
    if (typeof window.syncOrientGate === "function") window.syncOrientGate();
    else if (typeof window.wfSyncOrient === "function") window.wfSyncOrient();
  }
  syncOri();
  window.addEventListener("resize", syncOri);
  window.addEventListener("orientationchange", function () {
    setTimeout(syncOri, 60);
    setTimeout(syncOri, 300);
  });
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", syncOri);
  }
  function finishIntro() {
    var layer = document.getElementById("screen-intro");
    var v = document.getElementById("intro-video");
    if (!layer || layer.className.indexOf("hidden") >= 0) return;
    try {
      if (v) {
        v.pause();
        v.removeAttribute("src");
        while (v.firstChild) v.removeChild(v.firstChild);
        v.load();
      }
    } catch (eFin) {}
    layer.className += " hidden";
    var hero = window.matchMedia && window.matchMedia("(orientation: portrait)").matches
      ? "assets/hero-portrait.jpg"
      : "assets/hero.jpg";
    var img = new Image();
    img.src = hero;
    var t = new Image();
    t.src = "assets/title.png";
  }
  window.__wfFinishIntro = finishIntro;

  (function startIntro() {
    var layer = document.getElementById("screen-intro");
    var v = document.getElementById("intro-video");
    if (!layer || !v) return;
    var started = false;
    function play() {
      if (started && !v.paused) return;
      started = true;
      v.muted = true;
      v.playsInline = true;
      var p = v.play();
      if (p && p.then) {
        p.then(function () {
          v.muted = false;
          if (v.paused) {
            v.muted = true;
            v.play();
          }
        }).catch(function () {
          v.muted = true;
          if (v.play) v.play().catch(function () {});
        });
      }
    }
    v.addEventListener("ended", finishIntro);
    var retries = 0;
    v.addEventListener("error", function () {
      if (retries++ < 2) {
        started = false;
        try {
          v.load();
        } catch (eLoad) {}
        setTimeout(play, 250);
      }
    });
    layer.addEventListener("click", finishIntro);
    if (v.readyState >= 2) play();
    else {
      v.addEventListener("canplay", play);
      v.addEventListener("loadeddata", play);
    }
  })();

  window.wfListen(
    document,
    "touchmove",
    function (e) {
      var g = document.getElementById("screen-game");
      if (g && g.className.indexOf("hidden") < 0) {
        var t = e.target;
        if (t && t.closest && t.closest("#weapon-panel")) return;
        e.preventDefault();
      }
    },
    false
  );
})();
