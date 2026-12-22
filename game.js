(() => {
  "use strict";

  const CANVAS_WIDTH = 960;
  const CANVAS_HEIGHT = 540;
  const MAX_DT = 0.05;
  const CX = CANVAS_WIDTH / 2;
  const CY = CANVAS_HEIGHT / 2;

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  function configureCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(CANVAS_WIDTH * dpr);
    canvas.height = Math.floor(CANVAS_HEIGHT * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // Observatory state
  const state = {
    time: 0,
    speed: 1,
    paused: false,
    stars: [],
    gears: [],
    rings: [],
    planets: [],
  };

  function createStars(count = 95) {
    const stars = [];
    for (let i = 0; i < count; i += 1) {
      stars.push({
        x: Math.random() * CANVAS_WIDTH,
        y: Math.random() * CANVAS_HEIGHT,
        r: 0.6 + Math.random() * 1.5,
        alpha: 0.25 + Math.random() * 0.65,
        phase: Math.random() * Math.PI * 2,
        speed: 0.8 + Math.random() * 1.8,
      });
    }
    return stars;
  }

  function initObservatory() {
    configureCanvas();
    state.stars = createStars();

    // Interlocking astronomical gears
    state.gears = [
      { x: 155, y: 120, r: 58, teeth: 18, speed: 0.35, color: "#8c6530", rim: "#d4a656" },
      { x: 245, y: 162, r: 38, teeth: 12, speed: -0.525, color: "#6e4d23", rim: "#c49345" },
      { x: 805, y: 125, r: 64, teeth: 20, speed: -0.28, color: "#7f5b2b", rim: "#d9ab5a" },
      { x: 720, y: 180, r: 34, teeth: 11, speed: 0.509, color: "#674821", rim: "#be8c3f" },
      { x: 150, y: 420, r: 52, teeth: 16, speed: -0.32, color: "#785527", rim: "#cfa04e" },
      { x: 810, y: 415, r: 50, teeth: 16, speed: 0.34, color: "#855e2c", rim: "#d4a656" },
      // Central drive gear beneath the sun
      { x: CX, y: CY, r: 44, teeth: 14, speed: 0.45, color: "#9c7236", rim: "#e5ba68" },
    ];

    // Rotating armillary / zodiac rings
    state.rings = [
      { r: 235, width: 10, speed: 0.08, ticks: 72, dashed: false, alpha: 0.85 },
      { r: 198, width: 6, speed: -0.13, ticks: 48, dashed: true, alpha: 0.72 },
      { r: 158, width: 8, speed: 0.19, ticks: 36, dashed: false, alpha: 0.8 },
      { r: 116, width: 5, speed: -0.25, ticks: 24, dashed: true, alpha: 0.7 },
      { r: 74, width: 5, speed: 0.33, ticks: 16, dashed: false, alpha: 0.78 },
    ];

    // Mechanical brass planets
    state.planets = [
      { name: "Mercury", orbit: 74, size: 7, speed: 1.45, angle: 0.4, body: "#c99a5b", band: "#f1d39b", hasRing: false },
      { name: "Venus", orbit: 116, size: 11, speed: 0.92, angle: 2.1, body: "#d49b4b", band: "#ffe0a3", hasRing: false },
      { name: "Terra", orbit: 158, size: 13, speed: 0.62, angle: 4.0, body: "#4f7c82", band: "#8ec5c9", hasRing: false, moon: true },
      { name: "Mars", orbit: 198, size: 10, speed: 0.44, angle: 1.1, body: "#b55d3d", band: "#e58c68", hasRing: false },
      { name: "Saturnus", orbit: 235, size: 16, speed: 0.27, angle: 5.1, body: "#c79a4c", band: "#f4d58d", hasRing: true },
    ];
  }

  // Controls: Space/Click pauses, ArrowUp/Down adjusts speed, R reverses
  window.addEventListener("keydown", (e) => {
    if (e.code === "Space") {
      state.paused = !state.paused;
    } else if (e.code === "ArrowUp") {
      state.speed = Math.min(4, +(state.speed + 0.25).toFixed(2));
    } else if (e.code === "ArrowDown") {
      state.speed = Math.max(0.25, +(state.speed - 0.25).toFixed(2));
    } else if (e.code === "KeyR") {
      state.speed = -state.speed;
    }
  });

  canvas.addEventListener("pointerdown", () => {
    state.paused = !state.paused;
  });

  window.addEventListener("resize", configureCanvas);

  // Drawing helpers
  function drawBackground() {
    const bg = ctx.createRadialGradient(CX, CY, 30, CX, CY, 540);
    bg.addColorStop(0, "#24190e");
    bg.addColorStop(0.55, "#140e09");
    bg.addColorStop(1, "#090604");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Subtle astronomical starfield
    for (const s of state.stars) {
      const a = s.alpha * (0.65 + 0.35 * Math.sin(s.phase));
      ctx.fillStyle = `rgba(248, 227, 178, ${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Engraved celestial coordinate grid
    ctx.save();
    ctx.strokeStyle = "rgba(212, 166, 86, 0.12)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, CY);
    ctx.lineTo(CANVAS_WIDTH, CY);
    ctx.moveTo(CX, 0);
    ctx.lineTo(CX, CANVAS_HEIGHT);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(CX, CY, 270, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawGear(g, angle) {
    ctx.save();
    ctx.translate(g.x, g.y);
    ctx.rotate(angle);

    const outerR = g.r + 7;
    const innerR = g.r - 4;
    const step = (Math.PI * 2) / g.teeth;

    // Gear teeth
    ctx.fillStyle = g.color;
    ctx.strokeStyle = g.rim;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < g.teeth; i += 1) {
      const a0 = i * step;
      const a1 = a0 + step * 0.22;
      const a2 = a0 + step * 0.48;
      const a3 = a0 + step * 0.7;
      if (i === 0) ctx.moveTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
      else ctx.lineTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
      ctx.lineTo(Math.cos(a1) * outerR, Math.sin(a1) * outerR);
      ctx.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
      ctx.lineTo(Math.cos(a3) * innerR, Math.sin(a3) * innerR);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cutout spokes
    ctx.fillStyle = "#120d08";
    const spokes = 6;
    for (let i = 0; i < spokes; i += 1) {
      const a = (Math.PI * 2 * i) / spokes;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * (g.r * 0.55), Math.sin(a) * (g.r * 0.55), g.r * 0.17, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(229, 186, 104, 0.45)";
      ctx.stroke();
    }

    // Center hub & axle rivet
    ctx.fillStyle = g.rim;
    ctx.beginPath();
    ctx.arc(0, 0, g.r * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#3a2812";
    ctx.beginPath();
    ctx.arc(0, 0, g.r * 0.08, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawRing(ring, angle) {
    ctx.save();
    ctx.translate(CX, CY);
    ctx.rotate(angle);
    ctx.globalAlpha = ring.alpha;

    ctx.strokeStyle = "#b8893e";
    ctx.lineWidth = ring.width;
    if (ring.dashed) ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, ring.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Degree tick marks
    ctx.strokeStyle = "#f0cb82";
    ctx.lineWidth = 1.2;
    for (let i = 0; i < ring.ticks; i += 1) {
      const a = (Math.PI * 2 * i) / ring.ticks;
      const len = i % 3 === 0 ? 8 : 4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (ring.r - len), Math.sin(a) * (ring.r - len));
      ctx.lineTo(Math.cos(a) * (ring.r + len * 0.4), Math.sin(a) * (ring.r + len * 0.4));
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawSun() {
    ctx.save();
    ctx.translate(CX, CY);

    // Warm brass/amber aura
    const aura = ctx.createRadialGradient(0, 0, 8, 0, 0, 56);
    aura.addColorStop(0, "rgba(255, 224, 130, 0.95)");
    aura.addColorStop(0.5, "rgba(234, 162, 54, 0.45)");
    aura.addColorStop(1, "rgba(234, 162, 54, 0)");
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, 56, 0, Math.PI * 2);
    ctx.fill();

    // Mechanical sun sphere
    const sunGrad = ctx.createRadialGradient(-6, -6, 3, 0, 0, 22);
    sunGrad.addColorStop(0, "#fff4c2");
    sunGrad.addColorStop(0.65, "#eab349");
    sunGrad.addColorStop(1, "#9a6318");
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#f7d788";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  function drawPlanet(p) {
    const px = CX + Math.cos(p.angle) * p.orbit;
    const py = CY + Math.sin(p.angle) * p.orbit;

    // Brass mechanical arm from center to planet
    ctx.save();
    ctx.strokeStyle = "rgba(212, 166, 86, 0.35)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(CX, CY);
    ctx.lineTo(px, py);
    ctx.stroke();

    // Planet body
    const grad = ctx.createRadialGradient(px - p.size * 0.3, py - p.size * 0.3, 2, px, py, p.size);
    grad.addColorStop(0, p.band);
    grad.addColorStop(0.65, p.body);
    grad.addColorStop(1, "#2b1d0e");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(px, py, p.size, 0, Math.PI * 2);
    ctx.fill();

    // Brass bezel around planet
    ctx.strokeStyle = "#e5ba68";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Saturn-style mechanical ring
    if (p.hasRing) {
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(-0.35);
      ctx.strokeStyle = "#e9c476";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size * 1.8, p.size * 0.55, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Moon for Terra
    if (p.moon) {
      const ma = state.time * 3.2;
      const mx = px + Math.cos(ma) * (p.size + 10);
      const my = py + Math.sin(ma) * (p.size + 10);
      ctx.fillStyle = "#d9cdb8";
      ctx.beginPath();
      ctx.arc(mx, my, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawDecorativeMachinery() {
    // Corner brass brackets with rivets
    const corners = [
      [18, 18, 1, 1],
      [CANVAS_WIDTH - 18, 18, -1, 1],
      [18, CANVAS_HEIGHT - 18, 1, -1],
      [CANVAS_WIDTH - 18, CANVAS_HEIGHT - 18, -1, -1],
    ];
    ctx.strokeStyle = "#b8893e";
    ctx.fillStyle = "#e5ba68";
    ctx.lineWidth = 2;

    for (const [x, y, sx, sy] of corners) {
      ctx.beginPath();
      ctx.moveTo(x, y + 32 * sy);
      ctx.lineTo(x, y);
      ctx.lineTo(x + 32 * sx, y);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(x + 8 * sx, y + 8 * sy, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Swinging brass pendulum on the left
    const pendAngle = Math.sin(state.time * 1.8) * 0.22;
    ctx.save();
    ctx.translate(72, 220);
    ctx.rotate(pendAngle);
    ctx.strokeStyle = "#c99a4b";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 120);
    ctx.stroke();
    ctx.fillStyle = "#e5ba68";
    ctx.beginPath();
    ctx.arc(0, 120, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Astrolabe sighting needle on the right
    ctx.save();
    ctx.translate(CANVAS_WIDTH - 72, CY);
    ctx.rotate(Math.sin(state.time * 0.5) * 0.35);
    ctx.strokeStyle = "#d4a656";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -58);
    ctx.lineTo(0, 58);
    ctx.stroke();
    ctx.fillStyle = "#e5ba68";
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawHUD() {
    ctx.fillStyle = "#f3dfb6";
    ctx.font = "600 16px Georgia, serif";
    ctx.textAlign = "left";
    ctx.fillText("ANCIENT BRASS CELESTIAL OBSERVATORY", 34, 38);

    ctx.fillStyle = "#c49d5a";
    ctx.font = "13px Georgia, serif";
    const status = state.paused ? "PAUSED" : `SPEED ${state.speed.toFixed(2)}x`;
    ctx.fillText(`${status}  •  Click/Space: Pause  •  Up/Down: Speed  •  R: Reverse`, 34, CANVAS_HEIGHT - 26);
  }

  function update(dt) {
    for (const s of state.stars) {
      s.phase += s.speed * dt;
    }
    if (state.paused) return;

    const scaledDt = dt * state.speed;
    state.time += scaledDt;

    for (const p of state.planets) {
      p.angle += p.speed * scaledDt;
    }
  }

  function render() {
    drawBackground();

    for (const g of state.gears) {
      drawGear(g, state.time * g.speed);
    }

    for (const ring of state.rings) {
      drawRing(ring, state.time * ring.speed);
    }

    drawSun();

    for (const p of state.planets) {
      drawPlanet(p);
    }

    drawDecorativeMachinery();
    drawHUD();
  }

  let lastTime = 0;
  function loop(timestamp) {
    if (!lastTime) lastTime = timestamp;
    const dt = Math.min(MAX_DT, (timestamp - lastTime) / 1000);
    lastTime = timestamp;

    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  initObservatory();
  requestAnimationFrame(loop);
})();
