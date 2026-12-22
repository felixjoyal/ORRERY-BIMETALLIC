(() => {
  "use strict";

  const CANVAS_WIDTH = 960;
  const CANVAS_HEIGHT = 540;
  const MAX_DT = 0.05;
  const CX = CANVAS_WIDTH / 2;
  const CY = CANVAS_HEIGHT / 2;

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  // Lightweight Web Audio API sound synthesizer
  let audioCtx = null;
  function ensureAudio() {
    if (!audioCtx && (window.AudioContext || window.webkitAudioContext)) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
  }

  function playSound(type) {
    ensureAudio();
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);

    if (type === "jump") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.12);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.start(now);
      osc.stop(now + 0.15);
    } else if (type === "tileWarn") {
      osc.type = "square";
      osc.frequency.setValueAtTime(520, now);
      gain.gain.setValueAtTime(0.04, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.start(now);
      osc.stop(now + 0.09);
    } else if (type === "tileDrop") {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.22);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.start(now);
      osc.stop(now + 0.25);
    } else if (type === "hit") {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(180, now);
      osc.frequency.exponentialRampToValueAtTime(75, now + 0.16);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.start(now);
      osc.stop(now + 0.19);
    } else {
      osc.type = "sine";
      osc.frequency.setValueAtTime(type === "solved" ? 587 : 440, now);
      osc.frequency.exponentialRampToValueAtTime(type === "solved" ? 880 : 660, now + 0.18);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.start(now);
      osc.stop(now + 0.23);
    }
  }

  function configureCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(CANVAS_WIDTH * dpr);
    canvas.height = Math.floor(CANVAS_HEIGHT * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // Explicit telemetry / state variables
  const telemetry = {
    playerPosition: { x: 210, y: 486 },
    playerVelocity: { vx: 0, vy: 0 },
    currentTemperature: 0.5,
    heatThreshold: { min: 0.4, max: 0.72 },
    epicycleAngle: [],
    rotationDirection: [],
    latchState: [],
    tileCountdown: [],
    collisionState: { onGround: true, overRemovedTile: false, onPlatform: false, obstacleHit: false },
    puzzleProgress: 0,
    gameStatus: "playing",
  };

  function syncTelemetry(collisionInfo) {
    telemetry.playerPosition = { x: player.x, y: player.y };
    telemetry.playerVelocity = { vx: player.vx, vy: player.vy };
    telemetry.currentTemperature = state.temperature;
    telemetry.heatThreshold = {
      min: state.mechanisms[1].targetMin,
      max: state.mechanisms[1].targetMax,
    };
    telemetry.epicycleAngle = state.planets.map((p) => p.epicycleAngle);
    telemetry.rotationDirection = state.planets.map((p) =>
      p.epicycleSpeed * state.speed >= 0 ? "CW" : "CCW"
    );
    telemetry.latchState = state.mechanisms.map((m) =>
      m.engaged ? "engaged" : m.unlocked ? "unlocked" : "locked"
    );
    telemetry.tileCountdown = state.unstableTiles.map((t) => +t.countdown.toFixed(2));
    if (collisionInfo) telemetry.collisionState = collisionInfo;
    telemetry.puzzleProgress =
      state.mechanisms.filter((m) => m.engaged).length / state.mechanisms.length;
    telemetry.gameStatus = state.puzzleSolved
      ? "solved"
      : state.paused
        ? "paused"
        : "playing";
  }

  // Observatory state
  const FLOOR_Y = 486;

  const state = {
    mode: "START", // "START" | "PLAYING" | "PAUSED" | "LEVEL COMPLETE" | "GAME OVER"
    time: 0,
    speed: 1,
    paused: false,
    puzzleSolved: false,
    passageEntered: false,
    currentObjective: 0,
    feedback: "",
    feedbackColor: "#fde047",
    feedbackTimer: 0,
    temperature: 0.5, // 0.0 (cool) to 1.0 (hot)
    mechanisms: [
      { name: "Epicycle Drive", temp: 0.42, targetMin: 0.35, targetMax: 0.65, phase: 0.0, rate: 0.38, latchX: 320, unlocked: false, engaged: false },
      { name: "Bimetallic Coil", temp: 0.55, targetMin: 0.40, targetMax: 0.72, phase: 1.4, rate: 0.45, latchX: 480, unlocked: false, engaged: false },
      { name: "Astrolabe Core", temp: 0.30, targetMin: 0.45, targetMax: 0.78, phase: 2.7, rate: 0.31, latchX: 640, unlocked: false, engaged: false },
    ],
    unstableTiles: [
      { x: 245, w: 62, instability: 0, phase: 0, triggered: false, countdown: 2.0, removed: false, respawnTimer: 0 },
      { x: 400, w: 58, instability: 0, phase: 1.2, triggered: false, countdown: 2.0, removed: false, respawnTimer: 0 },
      { x: 560, w: 62, instability: 0, phase: 2.4, triggered: false, countdown: 2.0, removed: false, respawnTimer: 0 },
      { x: 725, w: 64, instability: 0, phase: 0.7, triggered: false, countdown: 2.0, removed: false, respawnTimer: 0 },
    ],
    platforms: [
      { x: 160, y: 418, w: 110, h: 10 },
      { x: 480, y: 388, w: 120, h: 10 },
      { x: 775, y: 418, w: 110, h: 10 },
    ],
    obstacles: [
      { x: 360, baseY: FLOOR_Y - 18, y: FLOOR_Y - 18, w: 22, h: 24, amp: 26, speed: 2.2, phase: 0 },
      { x: 600, baseY: FLOOR_Y - 18, y: FLOOR_Y - 18, w: 22, h: 24, amp: 26, speed: 2.6, phase: 1.8 },
    ],
    stars: [],
    gears: [],
    rings: [],
    planets: [],
  };

  // Controllable player sprite
  const input = {
    left: false,
    right: false,
    jump: false,
  };

  const player = {
    x: 210,
    y: FLOOR_Y,
    vx: 0,
    vy: 0,
    facing: 1, // 1 = right, -1 = left
    onGround: true,
    anim: "idle", // "idle" | "walk" | "jump" | "interact"
    animTime: 0,
    interactTimer: 0,
    maxSpeed: 250,
    accel: 1650,
    friction: 1400,
    minX: 48,
    maxX: CANVAS_WIDTH - 48,
    jumpForce: -430,
    gravity: 1150,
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

    // Mechanical brass planets with independent, periodically reversing epicycle arms
    state.planets = [
      { name: "Mercury", orbit: 74, size: 7, speed: 1.45, angle: 0.4, epicycleRadius: 16, epicycleSpeed: -3.2, epicycleAngle: 0.2, reverseInterval: 4.0, reverseTimer: 0, body: "#c99a5b", band: "#f1d39b", hasRing: false },
      { name: "Venus", orbit: 116, size: 11, speed: 0.92, angle: 2.1, epicycleRadius: 20, epicycleSpeed: 2.1, epicycleAngle: 1.4, reverseInterval: 5.5, reverseTimer: 0, body: "#d49b4b", band: "#ffe0a3", hasRing: false },
      { name: "Terra", orbit: 158, size: 13, speed: 0.62, angle: 4.0, epicycleRadius: 22, epicycleSpeed: -1.75, epicycleAngle: 2.8, reverseInterval: 6.5, reverseTimer: 0, body: "#4f7c82", band: "#8ec5c9", hasRing: false, moon: true },
      { name: "Mars", orbit: 198, size: 10, speed: 0.44, angle: 1.1, epicycleRadius: 26, epicycleSpeed: 1.55, epicycleAngle: 0.9, reverseInterval: 7.5, reverseTimer: 0, body: "#b55d3d", band: "#e58c68", hasRing: false },
      { name: "Saturnus", orbit: 235, size: 16, speed: 0.27, angle: 5.1, epicycleRadius: 28, epicycleSpeed: -1.15, epicycleAngle: 4.2, reverseInterval: 9.0, reverseTimer: 0, body: "#c79a4c", band: "#f4d58d", hasRing: true },
    ];
  }

  // Controls: A/D or Left/Right to walk, W/Up/Space to jump, E/F to interact, P to pause, R to reverse
  window.addEventListener("keydown", (e) => {
    if (e.code === "ArrowLeft" || e.code === "KeyA") input.left = true;
    if (e.code === "ArrowRight" || e.code === "KeyD") input.right = true;
    if (e.code === "ArrowUp" || e.code === "KeyW" || e.code === "Space") {
      if (player.onGround && player.interactTimer <= 0) {
        player.vy = player.jumpForce;
        player.onGround = false;
      }
    }
    if (e.code === "KeyE" || e.code === "KeyF") {
      if (state.mode !== "PLAYING") return;
      if (player.onGround && player.interactTimer <= 0) {
        player.interactTimer = 0.48;
        player.animTime = 0;

        const planetTargets = [state.planets[0], state.planets[2], state.planets[4]];
        const latchIdx = state.mechanisms.findIndex((m) => Math.abs(player.x - m.latchX) < 38);
        if (latchIdx !== -1) {
          const m = state.mechanisms[latchIdx];
          const p = planetTargets[latchIdx];
          const aligned = Math.sin(p.angle) > 0.35;
          if (m.engaged) {
            setFeedback(`${m.name.toUpperCase()} ALREADY ENGAGED`, "#fde047");
          } else if (latchIdx !== state.currentObjective) {
            setFeedback(`OUT OF ORDER: ACTIVATE ${state.mechanisms[state.currentObjective].name.toUpperCase()}`, "#f87171");
            playSound("hit");
          } else if (!m.unlocked) {
            setFeedback("LOCKED: WAIT FOR OPTIMAL TEMPERATURE", "#f87171");
            playSound("hit");
          } else if (!aligned) {
            setFeedback("NOT ALIGNED: WAIT FOR PLANETARY ARM", "#f87171");
            playSound("hit");
          } else {
            m.engaged = true;
            state.currentObjective += 1;
            state.puzzleSolved = state.currentObjective >= state.mechanisms.length;
            setFeedback(
              state.puzzleSolved
                ? "ALL MECHANISMS ALIGNED! ENTER THE PASSAGE"
                : `${m.name.toUpperCase()} ENGAGED!`,
              "#4ade80"
            );
            playSound(state.puzzleSolved ? "solved" : "latch");
          }
        } else {
          state.speed = state.speed === 1 ? 2.25 : 1;
        }
      }
    }
    if (e.code === "Enter" && state.mode !== "PLAYING") {
      if (state.mode === "START") state.mode = "PLAYING";
      else resetGame();
    }
    if (e.code === "KeyP" && (state.mode === "PLAYING" || state.mode === "PAUSED")) {
      state.paused = !state.paused;
      state.mode = state.paused ? "PAUSED" : "PLAYING";
    } else if (e.code === "KeyR" && state.mode === "PLAYING") {
      state.speed = -state.speed;
    }
  });

  window.addEventListener("keyup", (e) => {
    if (e.code === "ArrowLeft" || e.code === "KeyA") input.left = false;
    if (e.code === "ArrowRight" || e.code === "KeyD") input.right = false;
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
    // Epicycle pivot on the main deferent ring
    const ex = CX + Math.cos(p.angle) * p.orbit;
    const ey = CY + Math.sin(p.angle) * p.orbit;
    // Planet position at the tip of the rotating epicycle arm
    const px = ex + Math.cos(p.epicycleAngle) * p.epicycleRadius;
    const py = ey + Math.sin(p.epicycleAngle) * p.epicycleRadius;

    ctx.save();
    // Main brass deferent arm from center to epicycle pivot
    ctx.strokeStyle = "rgba(212, 166, 86, 0.35)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(CX, CY);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    // Subtle epicycle guide ring
    ctx.strokeStyle = "rgba(212, 166, 86, 0.22)";
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(ex, ey, p.epicycleRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Rotating epicycle arm from pivot to planet
    ctx.strokeStyle = "#d4a656";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(px, py);
    ctx.stroke();

    // Brass epicycle pivot hub
    ctx.fillStyle = "#b8893e";
    ctx.beginPath();
    ctx.arc(ex, ey, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#f0cb82";
    ctx.lineWidth = 1;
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

  function drawMechanicalNetwork() {
    // Map each mechanism to a planetary epicycle pivot
    const planetTargets = [state.planets[0], state.planets[2], state.planets[4]];
    const bimetallicNode = { x: 785, y: 285 };

    ctx.save();
    state.mechanisms.forEach((m, idx) => {
      const p = planetTargets[idx];
      const ex = CX + Math.cos(p.angle) * p.orbit;
      const ey = CY + Math.sin(p.angle) * p.orbit;
      const lx = m.latchX;
      const ly = FLOOR_Y - 14;

      const active = m.unlocked || m.engaged;
      const color = m.engaged ? "#fde047" : m.unlocked ? "#4ade80" : "rgba(184, 137, 62, 0.2)";

      ctx.strokeStyle = color;
      ctx.lineWidth = active ? 2.4 : 1;

      if (active) {
        ctx.shadowColor = color;
        ctx.shadowBlur = m.engaged ? 12 : 7;
        ctx.setLineDash([7, 6]);
        ctx.lineDashOffset = -state.time * (m.engaged ? 48 : 26);
      } else {
        ctx.shadowBlur = 0;
        ctx.setLineDash([]);
      }

      // Latch -> Epicycle pivot
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.quadraticCurveTo(lx, (ly + ey) * 0.5, ex, ey);
      ctx.stroke();

      // Latch -> Bimetallic thermal node
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.quadraticCurveTo((lx + bimetallicNode.x) * 0.5, FLOOR_Y - 70, bimetallicNode.x, bimetallicNode.y + 40);
      ctx.stroke();
    });

    ctx.setLineDash([]);
    ctx.restore();
  }

  function drawPlatforms() {
    for (const plat of state.platforms) {
      const x = plat.x - plat.w / 2;
      ctx.save();
      ctx.fillStyle = "#3a2814";
      ctx.strokeStyle = "#d4a656";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x, plat.y, plat.w, plat.h, 3);
      ctx.fill();
      ctx.stroke();

      // Rivets
      ctx.fillStyle = "#e5ba68";
      ctx.beginPath();
      ctx.arc(x + 8, plat.y + plat.h / 2, 2, 0, Math.PI * 2);
      ctx.arc(x + plat.w - 8, plat.y + plat.h / 2, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawObstacles() {
    for (const obs of state.obstacles) {
      const x = obs.x - obs.w / 2;
      const y = obs.y - obs.h / 2;
      ctx.save();
      ctx.fillStyle = "#7f1d1d";
      ctx.strokeStyle = "#f87171";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x, y, obs.w, obs.h, 4);
      ctx.fill();
      ctx.stroke();

      // Brass hazard stripe
      ctx.fillStyle = "#eab308";
      ctx.fillRect(x + 4, y + obs.h / 2 - 2, obs.w - 8, 4);
      ctx.restore();
    }
  }

  function drawUnstableTiles() {
    // Update unstable floor tiles (2s countdown -> temporary removal)
    for (const tile of state.unstableTiles) {
      const x = tile.x - tile.w / 2;

      if (tile.removed) {
        // Open gap in the catwalk
        ctx.save();
        ctx.fillStyle = "#090604";
        ctx.fillRect(x, FLOOR_Y - 1, tile.w, CANVAS_HEIGHT - FLOOR_Y + 2);
        ctx.strokeStyle = "rgba(184, 137, 62, 0.35)";
        ctx.setLineDash([4, 4]);
        ctx.strokeRect(x, FLOOR_Y, tile.w, 12);
        ctx.restore();
        continue;
      }

      const active = tile.instability > 0.02;
      const jitterY = active ? Math.sin(tile.phase) * 2.5 * tile.instability : 0;
      const y = FLOOR_Y + jitterY;

      ctx.save();
      // Recessed brass grate tile
      ctx.fillStyle = active
        ? `rgba(${Math.round(80 + tile.instability * 140)}, ${Math.round(32 + tile.instability * 25)}, 18, 0.95)`
        : "#24180d";
      ctx.strokeStyle = active ? "#f87171" : "#8c6530";
      ctx.lineWidth = active ? 2 : 1.5;
      ctx.beginPath();
      ctx.roundRect(x, y, tile.w, 12, 2);
      ctx.fill();
      ctx.stroke();

      // Warning seam & countdown when triggered
      if (active) {
        ctx.strokeStyle = `rgba(253, 224, 71, ${(0.4 + 0.6 * tile.instability).toFixed(2)})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x + 8, y + 6);
        ctx.lineTo(x + tile.w * 0.45, y + 3);
        ctx.lineTo(x + tile.w * 0.7, y + 9);
        ctx.lineTo(x + tile.w - 8, y + 5);
        ctx.stroke();
      }

      if (tile.triggered) {
        ctx.font = "600 10px Georgia, serif";
        ctx.textAlign = "center";
        ctx.fillStyle = "#fde047";
        ctx.fillText(`${Math.max(0, tile.countdown).toFixed(1)}s`, tile.x, y - 6);
      }
      ctx.restore();
    }
  }

  function drawCircuitLatches() {
    for (const m of state.mechanisms) {
      const x = m.latchX;
      const y = FLOOR_Y;
      const near = Math.abs(player.x - x) < 38;

      ctx.save();
      // Pedestal housing
      ctx.fillStyle = "#24180d";
      ctx.strokeStyle = m.unlocked ? "#4ade80" : "#8c6530";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x - 14, y - 28, 28, 28, 4);
      ctx.fill();
      ctx.stroke();

      // Latch lever (tilts up when unlocked/engaged)
      ctx.save();
      ctx.translate(x, y - 14);
      ctx.rotate(m.engaged ? 0.55 : m.unlocked ? -0.35 : -0.85);
      ctx.strokeStyle = m.engaged ? "#fde047" : m.unlocked ? "#4ade80" : "#f87171";
      ctx.lineWidth = 3.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -14);
      ctx.stroke();
      ctx.restore();

      // Status LED
      ctx.fillStyle = m.engaged ? "#fde047" : m.unlocked ? "#4ade80" : "#f87171";
      ctx.beginPath();
      ctx.arc(x, y - 6, 3, 0, Math.PI * 2);
      ctx.fill();

      // Prompt when player is near
      if (near) {
        const planetTargets = [state.planets[0], state.planets[2], state.planets[4]];
        const idx = state.mechanisms.indexOf(m);
        const aligned = Math.sin(planetTargets[idx].angle) > 0.35;
        ctx.font = "600 10px Georgia, serif";
        ctx.textAlign = "center";
        ctx.fillStyle = m.engaged ? "#fde047" : m.unlocked && aligned ? "#4ade80" : "#f87171";
        const label = m.engaged
          ? "[E] ENGAGED"
          : !m.unlocked
            ? "LOCKED (TEMP)"
            : aligned
              ? "[E] ENGAGE!"
              : "WAIT FOR ARM";
        ctx.fillText(label, x, y - 36);
      }
      ctx.restore();
    }
  }

  function drawPlayer() {
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.scale(player.facing, 1);

    const t = player.animTime;
    let bob = 0;
    let legSwing = 0;
    let armSwing = 0;
    let bodyTilt = 0;

    if (player.anim === "idle") {
      bob = Math.sin(t * 2.6) * 1.6;
    } else if (player.anim === "walk") {
      bob = Math.abs(Math.sin(t * 10)) * -3.2;
      legSwing = Math.sin(t * 10) * 0.65;
      armSwing = -Math.sin(t * 10) * 0.55;
      bodyTilt = 0.06;
    } else if (player.anim === "jump") {
      bob = -2;
      legSwing = player.vy < 0 ? 0.35 : -0.25;
      armSwing = -0.85;
      bodyTilt = player.vy < 0 ? -0.06 : 0.08;
    } else if (player.anim === "interact") {
      const p = Math.sin((t / 0.48) * Math.PI);
      bob = -p * 2;
      armSwing = -1.25 * p;
      bodyTilt = 0.1 * p;
    }

    // Shadow on brass catwalk
    ctx.fillStyle = "rgba(0, 0, 0, 0.42)";
    const shadowScale = player.onGround ? 1 : Math.max(0.45, 1 - (FLOOR_Y - player.y) / 140);
    ctx.beginPath();
    ctx.ellipse(0, 0, 14 * shadowScale, 4 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(0, bob);
    ctx.rotate(bodyTilt);

    // Back leg
    ctx.save();
    ctx.translate(-3, -16);
    ctx.rotate(-legSwing);
    ctx.strokeStyle = "#8a622c";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 14);
    ctx.stroke();
    ctx.restore();

    // Front leg
    ctx.save();
    ctx.translate(3, -16);
    ctx.rotate(legSwing);
    ctx.strokeStyle = "#c99a4b";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 14);
    ctx.stroke();
    ctx.restore();

    // Torso (brass-trimmed astronomer coat)
    ctx.fillStyle = "#3f2c1a";
    ctx.strokeStyle = "#d4a656";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-9, -36, 18, 22, 5);
    ctx.fill();
    ctx.stroke();

    // Head & brass goggles
    ctx.fillStyle = "#e6c99a";
    ctx.beginPath();
    ctx.arc(0, -45, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#b8893e";
    ctx.stroke();

    // Glowing goggle lens
    ctx.fillStyle = "#7dd3fc";
    ctx.beginPath();
    ctx.arc(4, -46, 2.6, 0, Math.PI * 2);
    ctx.fill();

    // Front arm + brass tool
    ctx.save();
    ctx.translate(4, -32);
    ctx.rotate(armSwing);
    ctx.strokeStyle = "#d4a656";
    ctx.lineWidth = 4.2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 13);
    ctx.stroke();

    if (player.anim === "interact") {
      // Glowing astrolabe spark
      ctx.fillStyle = "#fde047";
      ctx.shadowColor = "rgba(253, 224, 71, 0.85)";
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(2, 16, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.restore();
  }

  function drawBimetallicSystem() {
    const temp = state.temperature;
    const baseX = 785;
    const baseY = 285;
    const bend = (temp - 0.5) * 34; // Flexes left when cool, right when hot

    // Thermal color interpolation (cool blue-steel -> warm amber -> hot crimson)
    const thermalColor =
      temp < 0.5
        ? `rgb(${Math.round(96 + temp * 2 * 149)}, ${Math.round(165 - temp * 2 * 7)}, ${Math.round(250 - temp * 2 * 190)})`
        : `rgb(${Math.round(245 - (temp - 0.5) * 2 * 6)}, ${Math.round(158 - (temp - 0.5) * 2 * 90)}, ${Math.round(60 - (temp - 0.5) * 2 * 10)})`;

    ctx.save();

    // Animated thermal conduit connecting central gear to bimetallic anchor
    ctx.strokeStyle = thermalColor;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([6, 6]);
    ctx.lineDashOffset = -state.time * 28;
    ctx.beginPath();
    ctx.moveTo(CX + 44, CY);
    ctx.quadraticCurveTo(650, CY + 25, baseX, baseY + 48);
    ctx.stroke();
    ctx.setLineDash([]);

    // Anchor housing
    ctx.fillStyle = "#2b1d0e";
    ctx.strokeStyle = "#b8893e";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(baseX - 18, baseY + 40, 36, 18, 4);
    ctx.fill();
    ctx.stroke();

    // Bimetallic strip: Brass layer (left) + Steel/Copper layer (right)
    const tipX = baseX + bend;
    const tipY = baseY - 46;

    // Brass layer
    ctx.strokeStyle = "#d4a656";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(baseX - 2, baseY + 40);
    ctx.quadraticCurveTo(baseX - 2 + bend * 0.35, baseY, tipX - 2, tipY);
    ctx.stroke();

    // Contrasting metal layer (shifts with thermal state)
    ctx.strokeStyle = thermalColor;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(baseX + 3, baseY + 40);
    ctx.quadraticCurveTo(baseX + 3 + bend * 0.35, baseY, tipX + 3, tipY);
    ctx.stroke();

    // Animated linkage rod from bimetallic tip to upper-right gear
    const gearX = 805;
    const gearY = 125;
    ctx.strokeStyle = "#e5ba68";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(gearX, gearY + 34);
    ctx.stroke();

    // Glowing pivot joint at bimetallic tip
    ctx.fillStyle = thermalColor;
    ctx.shadowColor = thermalColor;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(tipX, tipY, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Thermal gauge indicator bar
    const gx = 852;
    const gy = 235;
    const gh = 100;
    ctx.fillStyle = "rgba(18, 13, 8, 0.8)";
    ctx.strokeStyle = "#b8893e";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(gx, gy, 14, gh, 7);
    ctx.fill();
    ctx.stroke();

    const fillH = Math.max(8, temp * (gh - 6));
    ctx.fillStyle = thermalColor;
    ctx.beginPath();
    ctx.roundRect(gx + 3, gy + gh - 3 - fillH, 8, fillH, 4);
    ctx.fill();

    ctx.fillStyle = "#e5ba68";
    ctx.font = "10px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText(`${Math.round(180 + temp * 320)}K`, gx + 7, gy - 8);
    ctx.textAlign = "left";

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
    ctx.fillText(
      `${status}  •  A/D or Arrows: Walk  •  Space/W: Jump  •  E: Interact  •  P: Pause`,
      34,
      CANVAS_HEIGHT - 20
    );

    // Planetary arm motion state panel (top-left)
    const panelX = 24;
    const panelY = 54;
    ctx.fillStyle = "rgba(18, 13, 8, 0.72)";
    ctx.strokeStyle = "rgba(212, 166, 86, 0.35)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(panelX, panelY, 176, 118, 6);
    ctx.fill();
    ctx.stroke();

    ctx.font = "600 11px Georgia, serif";
    ctx.fillStyle = "#e5ba68";
    ctx.fillText("EPICYCLE MOTION", panelX + 10, panelY + 18);

    ctx.font = "11px Georgia, serif";
    state.planets.forEach((p, idx) => {
      const y = panelY + 36 + idx * 17;
      const effectiveSpeed = p.epicycleSpeed * state.speed;
      const dirLabel = state.paused ? "PAUSED" : effectiveSpeed >= 0 ? "CW  ↻" : "CCW ↺";
      ctx.fillStyle = "#d9cdb8";
      ctx.textAlign = "left";
      ctx.fillText(p.name, panelX + 10, y);
      ctx.fillStyle = state.paused ? "#94a3b8" : effectiveSpeed >= 0 ? "#fde047" : "#7dd3fc";
      ctx.textAlign = "right";
      ctx.fillText(dirLabel, panelX + 166, y);
    });
    ctx.textAlign = "left";

    // Thermal Monitor & Circuit Latch panel (top-right)
    const tPanelX = CANVAS_WIDTH - 234;
    const tPanelY = 24;
    ctx.fillStyle = "rgba(18, 13, 8, 0.78)";
    ctx.strokeStyle = "rgba(212, 166, 86, 0.35)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(tPanelX, tPanelY, 210, 146, 6);
    ctx.fill();
    ctx.stroke();

    ctx.font = "600 11px Georgia, serif";
    ctx.fillStyle = "#e5ba68";
    ctx.fillText("THERMAL & LATCH MONITOR", tPanelX + 10, tPanelY + 18);

    state.mechanisms.forEach((m, idx) => {
      const y = tPanelY + 36 + idx * 36;
      const inTarget = m.temp >= m.targetMin && m.temp <= m.targetMax;
      const kelvin = Math.round(180 + m.temp * 320);
      const barColor = inTarget ? "#4ade80" : m.temp < m.targetMin ? "#60a5fa" : "#f87171";
      const latchText = m.engaged ? "ENGAGED" : m.unlocked ? "UNLOCKED" : "LOCKED";
      const latchColor = m.engaged ? "#fde047" : m.unlocked ? "#4ade80" : "#f87171";

      ctx.font = "11px Georgia, serif";
      ctx.fillStyle = "#d9cdb8";
      ctx.textAlign = "left";
      ctx.fillText(`${m.name} (${kelvin}K)`, tPanelX + 10, y);

      ctx.fillStyle = latchColor;
      ctx.textAlign = "right";
      ctx.fillText(latchText, tPanelX + 200, y);

      // Progress bar with target threshold bracket
      const bx = tPanelX + 10;
      const by = y + 6;
      const bw = 190;
      ctx.fillStyle = "rgba(255, 255, 255, 0.1)";
      ctx.fillRect(bx, by, bw, 6);

      // Target threshold zone
      ctx.fillStyle = "rgba(74, 222, 128, 0.28)";
      ctx.fillRect(bx + m.targetMin * bw, by - 1, (m.targetMax - m.targetMin) * bw, 8);

      // Current heat level
      ctx.fillStyle = barColor;
      ctx.fillRect(bx, by, Math.max(2, m.temp * bw), 6);
    });
    ctx.textAlign = "left";

    // Unstable tile countdown readout (bottom-right)
    const activeTile = state.unstableTiles.find((t) => t.triggered && !t.removed);
    const removedCount = state.unstableTiles.filter((t) => t.removed).length;
    ctx.font = "600 12px Georgia, serif";
    ctx.textAlign = "right";
    if (activeTile) {
      ctx.fillStyle = "#fde047";
      ctx.fillText(`UNSTABLE TILE: ${Math.max(0, activeTile.countdown).toFixed(1)}s`, CANVAS_WIDTH - 24, CANVAS_HEIGHT - 20);
    } else if (removedCount > 0) {
      ctx.fillStyle = "#f87171";
      ctx.fillText(`GAP OPEN (${removedCount})`, CANVAS_WIDTH - 24, CANVAS_HEIGHT - 20);
    } else {
      ctx.fillStyle = "#4ade80";
      ctx.fillText("TILES: STABLE", CANVAS_WIDTH - 24, CANVAS_HEIGHT - 20);
    }
    ctx.textAlign = "left";

    // Puzzle completion progress bar (top-center)
    const engagedCount = state.mechanisms.filter((m) => m.engaged).length;
    const totalCount = state.mechanisms.length;
    const progW = 200;
    const progX = CX - progW / 2;
    const progY = 20;

    if (state.puzzleSolved) {
      ctx.save();
      ctx.fillStyle = "rgba(18, 13, 8, 0.85)";
      ctx.strokeStyle = "#fde047";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(CX - 170, 18, 340, 34, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#fde047";
      ctx.font = "700 14px Georgia, serif";
      ctx.textAlign = "center";
      ctx.fillText("CELESTIAL ALIGNMENT COMPLETE!", CX, 40);
      ctx.restore();
    } else {
      ctx.save();
      ctx.fillStyle = "rgba(18, 13, 8, 0.78)";
      ctx.strokeStyle = "rgba(212, 166, 86, 0.35)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(progX - 10, progY - 2, progW + 20, 32, 6);
      ctx.fill();
      ctx.stroke();

      ctx.font = "600 10px Georgia, serif";
      ctx.fillStyle = "#e5ba68";
      ctx.textAlign = "center";
      ctx.fillText(`PUZZLE PROGRESS: ${engagedCount}/${totalCount}`, CX, progY + 11);

      ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
      ctx.fillRect(progX, progY + 17, progW, 6);
      ctx.fillStyle = "#fde047";
      ctx.fillRect(progX, progY + 17, (engagedCount / totalCount) * progW, 6);
      ctx.restore();
    }
  }

  function updatePlayer(dt) {
    if (player.interactTimer > 0) {
      player.interactTimer = Math.max(0, player.interactTimer - dt);
      // Smoothly slow down during interaction
      if (player.vx > 0) player.vx = Math.max(0, player.vx - player.friction * dt);
      else if (player.vx < 0) player.vx = Math.min(0, player.vx + player.friction * dt);
    } else {
      const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      if (dir !== 0) {
        player.facing = dir;
        player.vx += dir * player.accel * dt;
        player.vx = Math.max(-player.maxSpeed, Math.min(player.maxSpeed, player.vx));
      } else {
        if (player.vx > 0) player.vx = Math.max(0, player.vx - player.friction * dt);
        else if (player.vx < 0) player.vx = Math.min(0, player.vx + player.friction * dt);
      }
    }

    player.x += player.vx * dt;
    if (player.x <= player.minX) {
      player.x = player.minX;
      player.vx = 0;
    } else if (player.x >= player.maxX) {
      player.x = player.maxX;
      player.vx = 0;
    }

    for (const obs of state.obstacles) {
      obs.y = obs.baseY - Math.abs(Math.sin(state.time * obs.speed + obs.phase)) * obs.amp;
    }
    // Update unstable floor tiles (2s countdown -> temporary removal)
    for (const tile of state.unstableTiles) {
      if (tile.removed) {
        tile.respawnTimer -= dt;
        if (tile.respawnTimer <= 0) {
          tile.removed = false;
          tile.triggered = false;
          tile.countdown = 2.0;
          tile.instability = 0;
        }
        continue;
      }

      const steppedOn = player.onGround && Math.abs(player.x - tile.x) <= tile.w / 2;
      if (steppedOn && !tile.triggered) {
        tile.triggered = true;
        tile.countdown = 2.0;
        playSound("tileWarn");
      }

      if (tile.triggered) {
        tile.countdown -= dt;
        tile.instability = Math.min(1, 1 - tile.countdown / 2.0 + 0.25);
        tile.phase += dt * 36;
        if (tile.countdown <= 0) {
          tile.removed = true;
          tile.respawnTimer = 3.5;
          playSound("tileDrop");
        }
      } else {
        tile.instability = Math.max(0, tile.instability - dt * 2.0);
      }
    }

    // Check floor, platform, and unstable tile collisions
    const prevY = player.y;
    const overRemovedTile = state.unstableTiles.some(
      (t) => t.removed && Math.abs(player.x - t.x) <= t.w / 2
    );

    const standingPlatform = state.platforms.find(
      (plat) =>
        Math.abs(player.x - plat.x) <= plat.w / 2 + 6 &&
        prevY <= plat.y + 4 &&
        player.y + player.vy * dt >= plat.y &&
        player.vy >= 0
    );

    if (player.onGround && !standingPlatform && overRemovedTile && Math.abs(player.y - FLOOR_Y) < 4) {
      player.onGround = false;
    }

    if (!player.onGround) {
      player.vy += player.gravity * dt;
      player.y += player.vy * dt;

      if (standingPlatform) {
        player.y = standingPlatform.y;
        player.vy = 0;
        player.onGround = true;
      } else if (!overRemovedTile && player.y >= FLOOR_Y && player.y <= FLOOR_Y + 24 && player.vy >= 0) {
        player.y = FLOOR_Y;
        player.vy = 0;
        player.onGround = true;
      } else if (player.y > CANVAS_HEIGHT + 40) {
        state.mode = "GAME OVER";
        playSound("tileDrop");
      }
    } else if (player.y < FLOOR_Y) {
      // Walked off an elevated platform
      const stillOnPlat = state.platforms.some(
        (plat) => Math.abs(player.x - plat.x) <= plat.w / 2 + 6 && Math.abs(player.y - plat.y) < 4
      );
      if (!stillOnPlat) {
        player.onGround = false;
      }
    }

    // Mechanical obstacle AABB collision (knockback)
    let obstacleHit = false;
    for (const obs of state.obstacles) {
      const hitX = Math.abs(player.x - obs.x) < obs.w / 2 + 10;
      const hitY = player.y > obs.y - obs.h / 2 && player.y - 44 < obs.y + obs.h / 2;
      if (hitX && hitY) {
        obstacleHit = true;
        playSound("hit");
        const pushDir = player.x < obs.x ? -1 : 1;
        player.vx = pushDir * 240;
        player.vy = -210;
        player.onGround = false;
      }
    }

    syncTelemetry({
      onGround: player.onGround,
      overRemovedTile,
      onPlatform: Boolean(standingPlatform) || (player.onGround && player.y < FLOOR_Y),
      obstacleHit,
    });

    // Select animation state
    let nextAnim = "idle";
    if (player.interactTimer > 0) nextAnim = "interact";
    else if (!player.onGround) nextAnim = "jump";
    else if (Math.abs(player.vx) > 8) nextAnim = "walk";

    if (nextAnim !== player.anim) {
      player.anim = nextAnim;
      player.animTime = 0;
    } else {
      player.animTime += dt;
    }
  }

  function setFeedback(text, color = "#fde047") {
    state.feedback = text;
    state.feedbackColor = color;
    state.feedbackTimer = 2.2;
  }

  function resetGame() {
    state.mode = "PLAYING";
    state.paused = false;
    state.puzzleSolved = false;
    state.passageEntered = false;
    state.currentObjective = 0;
    state.feedback = "";
    state.feedbackTimer = 0;
    state.speed = 1;
    player.x = 210;
    player.y = FLOOR_Y;
    player.vx = 0;
    player.vy = 0;
    player.onGround = true;
    for (const m of state.mechanisms) {
      m.engaged = false;
      m.unlocked = false;
    }
    for (const t of state.unstableTiles) {
      t.removed = false;
      t.triggered = false;
      t.countdown = 2.0;
      t.instability = 0;
      t.respawnTimer = 0;
    }
  }

  function drawStateOverlay() {
    if (state.feedbackTimer > 0 && state.mode === "PLAYING") {
      ctx.save();
      ctx.font = "700 13px Georgia, serif";
      ctx.textAlign = "center";
      ctx.fillStyle = state.feedbackColor;
      ctx.shadowColor = "rgba(0,0,0,0.9)";
      ctx.shadowBlur = 6;
      ctx.fillText(state.feedback, CX, FLOOR_Y - 108);
      ctx.restore();
    }

    if (state.mode === "PLAYING") return;

    ctx.save();
    ctx.fillStyle = "rgba(9, 6, 4, 0.72)";
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    ctx.textAlign = "center";

    let title = "";
    let subtitle = "";
    let hint = "";
    if (state.mode === "START") {
      title = "CELESTIAL OBSERVATORY";
      subtitle = "Align planetary arms and thermal latches in sequence to unlock the passage.";
      hint = "Press ENTER to Start";
    } else if (state.mode === "PAUSED") {
      title = "PAUSED";
      subtitle = "Observatory clockwork halted.";
      hint = "Press P to Resume";
    } else if (state.mode === "LEVEL COMPLETE") {
      title = "LEVEL COMPLETE";
      subtitle = "You unlocked and entered the Ancient Brass Passage!";
      hint = "Press ENTER to Play Again";
    } else if (state.mode === "GAME OVER") {
      title = "GAME OVER";
      subtitle = "You fell through an unstable observatory tile.";
      hint = "Press ENTER to Try Again";
    }

    ctx.fillStyle = state.mode === "GAME OVER" ? "#f87171" : "#fde047";
    ctx.font = "700 40px Georgia, serif";
    ctx.fillText(title, CX, CY - 24);
    ctx.fillStyle = "#e6d5b8";
    ctx.font = "16px Georgia, serif";
    ctx.fillText(subtitle, CX, CY + 14);
    ctx.fillStyle = "#7dd3fc";
    ctx.font = "600 15px Georgia, serif";
    ctx.fillText(hint, CX, CY + 52);
    ctx.restore();
  }

  function update(dt) {
    if (state.feedbackTimer > 0) {
      state.feedbackTimer = Math.max(0, state.feedbackTimer - dt);
    }
    for (const s of state.stars) {
      s.phase += s.speed * dt;
    }
    if (state.mode !== "PLAYING") return;

    updatePlayer(dt);

    if (state.paused) return;

    const scaledDt = dt * state.speed;
    state.time += scaledDt;
    for (const m of state.mechanisms) {
      m.temp = 0.5 + 0.42 * Math.sin(state.time * m.rate + m.phase);
      m.unlocked = m.temp >= m.targetMin && m.temp <= m.targetMax;
    }
    state.temperature = state.mechanisms[1].temp;

    for (const p of state.planets) {
      p.angle += p.speed * scaledDt;
      p.epicycleAngle += p.epicycleSpeed * scaledDt;
      p.reverseTimer += Math.abs(scaledDt);
      if (p.reverseTimer >= p.reverseInterval) {
        p.reverseTimer = 0;
        p.epicycleSpeed = -p.epicycleSpeed;
      }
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
    // Subtle lower alignment zone arc for the timing puzzle
    ctx.save();
    ctx.strokeStyle = "rgba(74, 222, 128, 0.22)";
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(CX, CY, 252, 0.35, Math.PI - 0.35);
    ctx.stroke();
    ctx.restore();

    drawBimetallicSystem();
    drawMechanicalNetwork();

    // Brass observatory catwalk floor
    ctx.fillStyle = "#1a120a";
    ctx.fillRect(0, FLOOR_Y, CANVAS_WIDTH, CANVAS_HEIGHT - FLOOR_Y);
    ctx.strokeStyle = "#b8893e";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, FLOOR_Y);
    ctx.lineTo(CANVAS_WIDTH, FLOOR_Y);
    ctx.stroke();

    drawPlatforms();
    drawUnstableTiles();
    drawObstacles();
    // Final Brass Passage doorway (right side of catwalk)
    const gateX = 885;
    ctx.save();
    ctx.fillStyle = state.puzzleSolved ? "rgba(253, 224, 71, 0.25)" : "#1a120a";
    ctx.strokeStyle = state.puzzleSolved ? "#fde047" : "#8c6530";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(gateX - 22, FLOOR_Y - 78, 44, 78, [22, 22, 0, 0]);
    ctx.fill();
    ctx.stroke();

    if (!state.puzzleSolved) {
      // Sealed brass bars
      ctx.strokeStyle = "#b8893e";
      ctx.lineWidth = 2;
      for (let bx = -10; bx <= 10; bx += 10) {
        ctx.beginPath();
        ctx.moveTo(gateX + bx, FLOOR_Y - 68);
        ctx.lineTo(gateX + bx, FLOOR_Y);
        ctx.stroke();
      }
    } else if (Math.abs(player.x - gateX) < 30 && !state.passageEntered) {
      state.passageEntered = true;
      state.mode = "LEVEL COMPLETE";
      playSound("solved");
    }
    ctx.font = "600 9px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillStyle = state.puzzleSolved ? "#fde047" : "#c49d5a";
    ctx.fillText(state.puzzleSolved ? "PASSAGE OPEN" : "SEALED", gateX, FLOOR_Y - 86);
    ctx.restore();

    drawCircuitLatches();
    drawPlayer();
    drawHUD();
    drawStateOverlay();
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
