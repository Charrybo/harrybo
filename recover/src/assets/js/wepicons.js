function fs(ctx, fill) {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.stroke();
}

function grad(ctx, x0, y0, x1, y1, a, b) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, a);
  g.addColorStop(1, b);
  return g;
}

const ICONS = {
  bazooka(ctx) {
    ctx.fillStyle = "#5a4630";
    ctx.fillRect(-26, 4, 8, 14);
    ctx.strokeRect(-26, 4, 8, 14);
    ctx.beginPath();
    ctx.moveTo(-20, -7);
    ctx.lineTo(10, -7);
    ctx.quadraticCurveTo(16, -7, 16, 0);
    ctx.quadraticCurveTo(16, 7, 10, 7);
    ctx.lineTo(-20, 7);
    ctx.closePath();
    fs(ctx, grad(ctx, 0, -7, 0, 7, "#6b7a4a", "#3d4a28"));
    ctx.beginPath();
    ctx.moveTo(14, -7);
    ctx.lineTo(28, 0);
    ctx.lineTo(14, 7);
    ctx.closePath();
    fs(ctx, grad(ctx, 14, 0, 28, 0, "#d4452c", "#8a2018"));
    ctx.fillStyle = "#2a1608";
    ctx.fillRect(-2, -12, 8, 5);
    ctx.strokeRect(-2, -12, 8, 5);
    ctx.beginPath();
    ctx.arc(2, -14, 3, 0, Math.PI * 2);
    fs(ctx, "#c9a06a");
  },
  homing(ctx) {
    ctx.beginPath();
    ctx.ellipse(0, 0, 18, 7, 0, 0, Math.PI * 2);
    fs(ctx, grad(ctx, 0, -7, 0, 7, "#e8eef4", "#8aa0b4"));
    ctx.beginPath();
    ctx.moveTo(16, -6);
    ctx.lineTo(28, 0);
    ctx.lineTo(16, 6);
    ctx.closePath();
    fs(ctx, "#d4452c");
    ctx.fillStyle = "#3a4a5a";
    ctx.beginPath();
    ctx.moveTo(-16, 0);
    ctx.lineTo(-24, -10);
    ctx.lineTo(-18, 0);
    ctx.lineTo(-24, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = "#d4452c";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(4, 0, 16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(4, -20);
    ctx.lineTo(4, -12);
    ctx.moveTo(4, 12);
    ctx.lineTo(4, 20);
    ctx.moveTo(-12, 0);
    ctx.lineTo(-4, 0);
    ctx.moveTo(12, 0);
    ctx.lineTo(20, 0);
    ctx.stroke();
    ctx.strokeStyle = "#2a1608";
  },
  airstrike(ctx) {
    ctx.fillStyle = "#3e463c";
    ctx.beginPath();
    ctx.moveTo(-28, 1);
    ctx.quadraticCurveTo(-26, -8, -10, -8);
    ctx.lineTo(16, -5);
    ctx.quadraticCurveTo(30, -1, 32, 2);
    ctx.quadraticCurveTo(28, 7, 16, 8);
    ctx.lineTo(-12, 8);
    ctx.quadraticCurveTo(-28, 6, -28, 1);
    ctx.closePath();
    fs(ctx, "#3e463c");
    ctx.fillStyle = "#32382f";
    ctx.beginPath();
    ctx.moveTo(-4, 1);
    ctx.lineTo(-16, 20);
    ctx.lineTo(8, 20);
    ctx.lineTo(16, 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-2, 1);
    ctx.lineTo(-10, -16);
    ctx.lineTo(6, -16);
    ctx.lineTo(14, 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#252820";
    ctx.fillRect(0, 16, 8, 4);
    ctx.fillRect(0, -18, 8, 4);
    ctx.fillStyle = "#c43c2c";
    ctx.beginPath();
    ctx.moveTo(-24, -7);
    ctx.lineTo(-30, -20);
    ctx.lineTo(-18, -7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#8fd0ee";
    ctx.beginPath();
    ctx.ellipse(20, 0, 6, 3.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  },
  grenade(ctx) {
    ctx.beginPath();
    ctx.ellipse(0, 4, 12, 14, 0, 0, Math.PI * 2);
    fs(ctx, grad(ctx, -8, -6, 8, 16, "#5aaa4a", "#245a28"));
    ctx.strokeStyle = "#1a3018";
    for (let i = -8; i <= 8; i += 5) {
      ctx.beginPath();
      ctx.moveTo(i, -8);
      ctx.lineTo(i, 16);
      ctx.stroke();
    }
    ctx.strokeStyle = "#2a1608";
    ctx.fillStyle = "#6a6a70";
    ctx.fillRect(-5, -16, 10, 8);
    ctx.strokeRect(-5, -16, 10, 8);
    ctx.beginPath();
    ctx.arc(8, -16, 3, 0, Math.PI * 2);
    fs(ctx, "#d4af37");
    ctx.beginPath();
    ctx.moveTo(4, -12);
    ctx.lineTo(16, -4);
    ctx.lineWidth = 2;
    ctx.stroke();
  },
  cluster(ctx) {
    ctx.beginPath();
    ctx.ellipse(-4, 0, 10, 12, 0, 0, Math.PI * 2);
    fs(ctx, "#2f7a38");
    ctx.fillStyle = "#6a6a70";
    ctx.fillRect(-8, -16, 8, 6);
    const dots = [
      [12, -6],
      [16, 6],
      [8, 14],
    ];
    dots.forEach(([x, y]) => {
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      fs(ctx, "#3d8a3a");
    });
  },
  banana(ctx) {
    ctx.rotate(-0.4);
    ctx.beginPath();
    ctx.moveTo(-16, 6);
    ctx.quadraticCurveTo(-6, -16, 10, -10);
    ctx.quadraticCurveTo(18, -6, 16, 2);
    ctx.quadraticCurveTo(4, -6, -10, 10);
    ctx.closePath();
    fs(ctx, grad(ctx, 0, -14, 0, 10, "#ffe56a", "#d4a21a"));
    ctx.fillStyle = "#5a3a12";
    ctx.fillRect(-18, 2, 6, 8);
    ctx.strokeRect(-18, 2, 6, 8);
  },
  holy(ctx) {
    ctx.beginPath();
    ctx.ellipse(0, 2, 13, 15, 0, 0, Math.PI * 2);
    fs(ctx, grad(ctx, -10, -10, 10, 16, "#ffe9a0", "#c9a227"));
    ctx.strokeStyle = "#fff8e0";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(0, 10);
    ctx.moveTo(-7, 0);
    ctx.lineTo(7, 0);
    ctx.stroke();
    ctx.strokeStyle = "#d4af37";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, -16, 12, 5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "#2a1608";
    ctx.lineWidth = 1.8;
  },
  shotgun(ctx) {
    ctx.rotate(-0.18);
    ctx.fillStyle = "#4a3424";
    ctx.beginPath();
    ctx.moveTo(-26, 2);
    ctx.lineTo(-8, -2);
    ctx.lineTo(-4, 10);
    ctx.lineTo(-22, 14);
    ctx.closePath();
    fs(ctx, "#6a4a2c");
    ctx.fillStyle = "#6a6a72";
    ctx.fillRect(-6, -6, 32, 4);
    ctx.strokeRect(-6, -6, 32, 4);
    ctx.fillRect(-6, 0, 32, 4);
    ctx.strokeRect(-6, 0, 32, 4);
    ctx.fillStyle = "#3a3a42";
    ctx.fillRect(24, -7, 6, 12);
    ctx.strokeRect(24, -7, 6, 12);
  },
  uzi(ctx) {
    ctx.fillStyle = "#4a4a52";
    ctx.fillRect(-10, -8, 28, 10);
    ctx.strokeRect(-10, -8, 28, 10);
    ctx.fillRect(16, -6, 12, 5);
    ctx.strokeRect(16, -6, 12, 5);
    ctx.fillRect(-4, 2, 8, 16);
    ctx.strokeRect(-4, 2, 8, 16);
    ctx.fillStyle = "#2a2a30";
    ctx.fillRect(2, 2, 7, 14);
    ctx.strokeRect(2, 2, 7, 14);
    ctx.fillStyle = "#8a8a92";
    ctx.fillRect(-16, -6, 8, 6);
    ctx.strokeRect(-16, -6, 8, 6);
  },
  bat(ctx) {
    ctx.rotate(-0.85);
    ctx.fillStyle = "#6a3e1a";
    ctx.fillRect(-22, -3, 16, 6);
    ctx.strokeRect(-22, -3, 16, 6);
    ctx.fillStyle = "#c48a3a";
    ctx.beginPath();
    ctx.roundRect(-8, -5, 32, 10, 4);
    ctx.fill();
    ctx.strokeStyle = "#3a2210";
    ctx.stroke();
    ctx.fillStyle = "#e8d8a0";
    ctx.fillRect(-10, -2, 5, 4);
    ctx.strokeRect(-10, -2, 5, 4);
  },
  punch(ctx) {
    ctx.fillStyle = "#ff6a2a";
    ctx.beginPath();
    ctx.moveTo(-8, 4);
    ctx.lineTo(-4, -18);
    ctx.lineTo(0, -6);
    ctx.lineTo(4, -22);
    ctx.lineTo(8, -8);
    ctx.lineTo(11, -16);
    ctx.lineTo(10, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#ffe56a";
    ctx.beginPath();
    ctx.moveTo(-3, 2);
    ctx.lineTo(0, -14);
    ctx.lineTo(3, 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#f3c7a0";
    ctx.beginPath();
    ctx.roundRect(-9, 2, 18, 16, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#e8b090";
    ctx.fillRect(-7, 6, 3, 9);
    ctx.fillRect(-2, 6, 3, 9);
    ctx.fillRect(3, 6, 3, 9);
  },
  dynamite(ctx) {
    for (let i = 0; i < 3; i++) {
      const x = -12 + i * 10;
      ctx.fillStyle = "#d4452c";
      ctx.fillRect(x, -8, 8, 22);
      ctx.strokeRect(x, -8, 8, 22);
      ctx.fillStyle = "#fff4c4";
      ctx.fillRect(x + 1, -6, 6, 3);
    }
    ctx.strokeStyle = "#5a3a12";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(8, -8);
    ctx.quadraticCurveTo(16, -18, 10, -24);
    ctx.stroke();
    ctx.fillStyle = "#ffb04a";
    ctx.beginPath();
    ctx.arc(10, -24, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#2a1608";
  },
  rope(ctx) {
    ctx.strokeStyle = "#c9a227";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(-8, 6, 10, 0.2, Math.PI * 1.7);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-6, 6, 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "#2a1608";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, -2);
    ctx.lineTo(16, -16);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(12, -18);
    ctx.lineTo(22, -10);
    ctx.lineTo(18, -6);
    ctx.lineTo(8, -14);
    ctx.closePath();
    fs(ctx, "#8a8a92");
  },
  jetpack(ctx) {
    ctx.fillStyle = "#4a4a52";
    ctx.fillRect(-10, -12, 20, 18);
    ctx.strokeRect(-10, -12, 20, 18);
    ctx.fillStyle = "#7eb7ff";
    ctx.fillRect(-6, -8, 5, 10);
    ctx.fillRect(1, -8, 5, 10);
    ctx.fillStyle = "#ff8d4a";
    ctx.beginPath();
    ctx.moveTo(-8, 6);
    ctx.lineTo(-4, 20);
    ctx.lineTo(0, 8);
    ctx.lineTo(4, 20);
    ctx.lineTo(8, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  },
  torch(ctx) {
    ctx.fillStyle = "#4a4a52";
    ctx.fillRect(-18, -4, 22, 10);
    ctx.strokeRect(-18, -4, 22, 10);
    ctx.fillRect(-10, 6, 8, 12);
    ctx.strokeRect(-10, 6, 8, 12);
    ctx.fillStyle = "#ffb04a";
    ctx.beginPath();
    ctx.moveTo(4, -10);
    ctx.lineTo(28, -2);
    ctx.lineTo(10, 2);
    ctx.lineTo(24, 8);
    ctx.lineTo(4, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#fff4c4";
    ctx.beginPath();
    ctx.moveTo(8, -4);
    ctx.lineTo(22, 0);
    ctx.lineTo(8, 4);
    ctx.closePath();
    ctx.fill();
  },
  drill(ctx) {
    ctx.fillStyle = "#c9a227";
    ctx.fillRect(-10, -8, 20, 16);
    ctx.strokeRect(-10, -8, 20, 16);
    ctx.fillStyle = "#4a4a52";
    ctx.fillRect(-16, -4, 8, 8);
    ctx.strokeRect(-16, -4, 8, 8);
    ctx.beginPath();
    ctx.moveTo(-4, 8);
    ctx.lineTo(4, 8);
    ctx.lineTo(1, 24);
    ctx.lineTo(-1, 24);
    ctx.closePath();
    fs(ctx, "#8a8a92");
    ctx.fillStyle = "#6a4a2c";
    ctx.fillRect(-18, -18, 8, 14);
    ctx.strokeRect(-18, -18, 8, 14);
    ctx.fillRect(10, -18, 8, 14);
    ctx.strokeRect(10, -18, 8, 14);
  },
  teleport(ctx) {
    ctx.strokeStyle = "#2d6db3";
    ctx.lineWidth = 2.2;
    for (let i = 3; i >= 1; i--) {
      ctx.beginPath();
      ctx.ellipse(0, 0, 6 * i, 4 * i, -0.4, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = "#7eb7ff";
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#ffe56a";
    ctx.lineWidth = 1.6;
    [
      [-18, -12],
      [16, -14],
      [18, 12],
      [-16, 14],
    ].forEach(([x, y]) => {
      ctx.beginPath();
      ctx.moveTo(x - 3, y);
      ctx.lineTo(x + 3, y);
      ctx.moveTo(x, y - 3);
      ctx.lineTo(x, y + 3);
      ctx.stroke();
    });
    ctx.strokeStyle = "#2a1608";
  },
  girder(ctx) {
    ctx.save();
    ctx.rotate(-0.2);
    ctx.fillStyle = "#c9a06a";
    ctx.fillRect(-24, -8, 48, 6);
    ctx.strokeRect(-24, -8, 48, 6);
    ctx.fillRect(-24, 4, 48, 6);
    ctx.strokeRect(-24, 4, 48, 6);
    ctx.fillRect(-4, -8, 8, 18);
    ctx.strokeRect(-4, -8, 8, 18);
    ctx.fillStyle = "#8a6a32";
    for (let x = -20; x <= 20; x += 10) {
      ctx.beginPath();
      ctx.arc(x, -5, 1.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, 7, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  },
  skip(ctx) {
    ctx.fillStyle = "#2a1608";
    ctx.beginPath();
    ctx.moveTo(-16, -12);
    ctx.lineTo(-2, 0);
    ctx.lineTo(-16, 12);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-2, -12);
    ctx.lineTo(14, 0);
    ctx.lineTo(-2, 12);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#c9a227";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(18, 8, 8, -0.2, Math.PI * 1.4);
    ctx.stroke();
  },
  surrender(ctx) {
    ctx.fillStyle = "#6a4a2c";
    ctx.fillRect(-12, -20, 4, 40);
    ctx.strokeRect(-12, -20, 4, 40);
    ctx.beginPath();
    ctx.moveTo(-8, -18);
    ctx.lineTo(20, -10);
    ctx.lineTo(-8, -2);
    ctx.closePath();
    fs(ctx, "#fff8e8");
    ctx.strokeStyle = "#cc3b2a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-2, -16);
    ctx.lineTo(12, -6);
    ctx.moveTo(12, -16);
    ctx.lineTo(-2, -6);
    ctx.stroke();
    ctx.strokeStyle = "#2a1608";
  },
};

export function drawWeaponIcon(ctx, id, w, h) {
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.translate(w / 2, h / 2 + 1);
  const s = Math.min(w / 72, h / 52);
  ctx.scale(s, s);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = "#2a1608";
  const fn = ICONS[id] || ICONS.bazooka;
  fn(ctx);
  ctx.restore();
}

export function makeWeaponCanvas(id, w, h) {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext("2d");
  if (ctx) drawWeaponIcon(ctx, id, w, h);
  return cv;
}
