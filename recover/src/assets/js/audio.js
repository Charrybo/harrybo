export const Sfx = (() => {
  let ctx = null;
  let muted = false;

  function ac() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
      } catch (e) {
        return null;
      }
    }
    if (ctx.state === "suspended" && ctx.resume) {
      try {
        ctx.resume();
      } catch (e2) {}
    }
    return ctx;
  }

  function beep(freq, dur, type, gain, slide) {
    if (muted) return;
    const c = ac();
    if (!c) return;
    const o = c.createOscillator();
    const g = c.createGain ? c.createGain() : c.createGainNode();
    o.type = type || "square";
    try {
      o.frequency.setValueAtTime(freq, c.currentTime);
    } catch (e0) {
      o.frequency.value = freq;
    }
    try {
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, slide), c.currentTime + dur);
    } catch (e1) {}
    try {
      g.gain.setValueAtTime(gain != null ? gain : 0.06, c.currentTime);
    } catch (eG) {
      g.gain.value = gain != null ? gain : 0.06;
    }
    try {
      g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
    } catch (e2) {
      try {
        g.gain.linearRampToValueAtTime(0.001, c.currentTime + dur);
      } catch (e3) {}
    }
    o.connect(g);
    g.connect(c.destination);
    try {
      if (o.start) o.start();
      else o.noteOn(0);
    } catch (e4) {}
    try {
      if (o.stop) o.stop(c.currentTime + dur + 0.02);
      else o.noteOff(c.currentTime + dur + 0.02);
    } catch (e5) {}
  }

  function noise(dur, gain, hp) {
    if (muted) return;
    const c = ac();
    if (!c) return;
    const n = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, n, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = c.createBufferSource();
    src.buffer = buf;
    const g = c.createGain ? c.createGain() : c.createGainNode();
    g.gain.value = gain != null ? gain : 0.08;
    const f = c.createBiquadFilter();
    f.type = hp ? "highpass" : "lowpass";
    f.frequency.value = hp || 800;
    src.connect(f);
    f.connect(g);
    g.connect(c.destination);
    try {
      if (src.start) src.start();
      else src.noteOn(0);
    } catch (eN) {}
  }

  return {
    unlock() {
      ac();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
    click() {
      beep(880, 0.05, "square", 0.04);
    },
    select() {
      beep(520, 0.07, "square", 0.05);
    },
    jump() {
      beep(280, 0.12, "square", 0.06, 520);
    },
    backflip() {
      beep(220, 0.18, "square", 0.06, 660);
    },
    charge() {
      beep(190, 0.04, "sine", 0.012);
    },
    fire() {
      noise(0.12, 0.1, 900);
      beep(240, 0.14, "sawtooth", 0.06, 70);
    },
    bounce() {
      beep(220, 0.05, "triangle", 0.025);
    },
    explode() {
      noise(0.42, 0.16, 180);
      beep(70, 0.38, "sine", 0.09, 32);
    },
    bigExplode() {
      noise(0.62, 0.2, 120);
      beep(48, 0.55, "sine", 0.11, 22);
    },
    splash() {
      noise(0.25, 0.08, 900);
      beep(240, 0.18, "sine", 0.04, 80);
    },
    hit() {
      beep(160, 0.08, "square", 0.07);
    },
    death() {
      beep(300, 0.35, "triangle", 0.07, 80);
    },
    crate() {
      beep(700, 0.1, "square", 0.05);
      setTimeout(() => beep(920, 0.1, "square", 0.05), 80);
    },
    clock() {
      beep(980, 0.04, "square", 0.03);
    },
    win() {
      [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.18, "square", 0.06), i * 140));
    },
    lose() {
      [392, 330, 262].forEach((f, i) => setTimeout(() => beep(f, 0.22, "triangle", 0.06), i * 180));
    },
    holy() {
      [523, 659, 784].forEach((f, i) => setTimeout(() => beep(f, 0.16, "sine", 0.05), i * 220));
    },
    whoosh() {
      beep(420, 0.2, "sawtooth", 0.04, 180);
    },
    rope() {
      beep(340, 0.08, "triangle", 0.05);
    },
  };
})();
