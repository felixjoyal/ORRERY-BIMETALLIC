(() => {
  "use strict";

  // 1. Canvas setup & dimensions
  const CANVAS_WIDTH = 960;
  const CANVAS_HEIGHT = 540;
  const MAX_DT = 0.05; // Clamp frame delta to keep motion stable

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  function configureCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(CANVAS_WIDTH * dpr);
    canvas.height = Math.floor(CANVAS_HEIGHT * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // 2. Input state
  const input = {
    left: false,
    right: false,
    pointerX: null,
  };

  window.addEventListener("keydown", (event) => {
    if (event.code === "ArrowLeft" || event.code === "KeyA") input.left = true;
    if (event.code === "ArrowRight" || event.code === "KeyD") input.right = true;

    if (event.code === "Space" || event.code === "Enter") {
      if (state.mode !== "playing") {
        startGame();
      }
    }
  });

  window.addEventListener("keyup", (event) => {
    if (event.code === "ArrowLeft" || event.code === "KeyA") input.left = false;
    if (event.code === "ArrowRight" || event.code === "KeyD") input.right = false;
  });

  canvas.addEventListener("pointermove", (event) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = CANVAS_WIDTH / rect.width;
    input.pointerX = (event.clientX - rect.left) * scaleX;
  });

  canvas.addEventListener("pointerleave", () => {
    input.pointerX = null;
  });

  canvas.addEventListener("pointerdown", () => {
    if (state.mode !== "playing") {
      startGame();
    }
  });

  window.addEventListener("resize", configureCanvas);

  // 3. Game state & initialization
  const STORAGE_KEY = "starlight_catcher_best_v1";

  const state = {
    mode: "title", // "title" | "playing" | "gameover"
    score: 0,
    best: Number(localStorage.getItem(STORAGE_KEY) || 0),
    lives: 3,
    elapsed: 0,
    spawnTimer: 0,
    shake: 0,
    player: {
      x: CANVAS_WIDTH / 2,
      y: CANVAS_HEIGHT - 54,
      width: 96,
      height: 18,
      speed: 520,
    },
    items: [],
    particles: [],
    bgStars: [],
  };

  function createBackgroundStars(count = 72) {
    const stars = [];
    for (let i = 0; i < count; i += 1) {
      stars.push({
        x: Math.random() * CANVAS_WIDTH,
        y: Math.random() * (CANVAS_HEIGHT - 80),
        radius: 0.7 + Math.random() * 1.8,
        alpha: 0.3 + Math.random() * 0.65,
        twinkleSpeed: 1 + Math.random() * 2.5,
        phase: Math.random() * Math.PI * 2,
      });
    }
    return stars;
  }

  function initGame() {
    configureCanvas();
    state.bgStars = createBackgroundStars();
    state.mode = "title";
    state.score = 0;
    state.lives = 3;
    state.elapsed = 0;
    state.spawnTimer = 0.6;
    state.shake = 0;
    state.items = [];
    state.particles = [];
    state.player.x = CANVAS_WIDTH / 2;
  }

  function startGame() {
    state.mode = "playing";
    state.score = 0;
    state.lives = 3;
    state.elapsed = 0;
    state.spawnTimer = 0.4;
    state.shake = 0;
    state.items = [];
    state.particles = [];
    state.player.x = CANVAS_WIDTH / 2;
  }

  // 4. Entities & helpers
  function spawnItem() {
    const hazardChance = Math.min(0.45, 0.22 + state.elapsed * 0.004);
    const isHazard = Math.random() < hazardChance;
    const radius = isHazard ? 14 + Math.random() * 10 : 10 + Math.random() * 4;
    const baseSpeed = isHazard ? 190 : 155;
    const speedRamp = Math.min(260, state.elapsed * 6);

    state.items.push({
      type: isHazard ? "hazard" : "star",
      x: 32 + Math.random() * (CANVAS_WIDTH - 64),
      y: -radius - 8,
      radius,
      vy: baseSpeed + speedRamp + Math.random() * 65,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 3.5,
    });
  }

  function spawnBurst(x, y, color, count = 12) {
    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const speed = 70 + Math.random() * 170;
      state.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.4 + Math.random() * 0.25,
        maxLife: 0.65,
        size: 2 + Math.random() * 3,
        color,
      });
    }
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  // 5. Update step
  function update(dt) {
    // Always animate background twinkling
    for (const star of state.bgStars) {
      star.phase += star.twinkleSpeed * dt;
    }

    if (state.shake > 0) {
      state.shake = Math.max(0, state.shake - dt * 28);
    }

    // Update particles even on game over so final bursts finish cleanly
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const p = state.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 180 * dt;
      p.life -= dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }

    if (state.mode !== "playing") return;

    state.elapsed += dt;

    // Player movement (keyboard overrides pointer when held)
    const p = state.player;
    const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (moveDir !== 0) {
      p.x += moveDir * p.speed * dt;
    } else if (input.pointerX !== null) {
      const delta = input.pointerX - p.x;
      p.x += clamp(delta * 10 * dt, -p.speed * dt, p.speed * dt);
    }
    p.x = clamp(p.x, p.width / 2 + 12, CANVAS_WIDTH - p.width / 2 - 12);

    // Spawn falling stars and hazards
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnItem();
      const nextInterval = Math.max(0.28, 0.85 - state.elapsed * 0.012);
      state.spawnTimer = nextInterval * (0.8 + Math.random() * 0.4);
    }

    // Update falling items & check collisions
    const halfW = p.width / 2;
    const halfH = p.height / 2;

    for (let i = state.items.length - 1; i >= 0; i -= 1) {
      const item = state.items[i];
      item.y += item.vy * dt;
      item.rot += item.vRot * dt;

      const closestX = clamp(item.x, p.x - halfW, p.x + halfW);
      const closestY = clamp(item.y, p.y - halfH, p.y + halfH);
      const dx = item.x - closestX;
      const dy = item.y - closestY;
      const hit = dx * dx + dy * dy <= item.radius * item.radius;

      if (hit) {
        if (item.type === "star") {
          state.score += 10;
          if (state.score > state.best) {
            state.best = state.score;
            localStorage.setItem(STORAGE_KEY, String(state.best));
          }
          spawnBurst(item.x, item.y, "#fde047", 12);
        } else {
          state.lives -= 1;
          state.shake = 10;
          spawnBurst(item.x, item.y, "#f87171", 16);
          if (state.lives <= 0) {
            state.mode = "gameover";
          }
        }
        state.items.splice(i, 1);
        continue;
      }

      if (item.y - item.radius > CANVAS_HEIGHT) {
        if (item.type === "star") {
          state.lives -= 1;
          state.shake = 6;
          if (state.lives <= 0) {
            state.mode = "gameover";
          }
        }
        state.items.splice(i, 1);
      }
    }
  }

  // 6. Rendering
  function drawBackground() {
    const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
    grad.addColorStop(0, "#0b1428");
    grad.addColorStop(0.55, "#111f3f");
    grad.addColorStop(1, "#1b2847");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Subtle moon glow
    const glow = ctx.createRadialGradient(760, 120, 10, 760, 120, 220);
    glow.addColorStop(0, "rgba(186, 230, 253, 0.22)");
    glow.addColorStop(1, "rgba(186, 230, 253, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(540, 0, 420, 340);

    // Twinkling stars
    for (const s of state.bgStars) {
      const a = s.alpha * (0.6 + 0.4 * Math.sin(s.phase));
      ctx.fillStyle = `rgba(226, 232, 240, ${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    // Horizon ground strip
    ctx.fillStyle = "#0b1222";
    ctx.fillRect(0, CANVAS_HEIGHT - 28, CANVAS_WIDTH, 28);
    ctx.strokeStyle = "rgba(56, 189, 248, 0.28)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, CANVAS_HEIGHT - 28);
    ctx.lineTo(CANVAS_WIDTH, CANVAS_HEIGHT - 28);
    ctx.stroke();
  }

  function drawStar(x, y, radius, rotation) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.fillStyle = "#fde047";
    ctx.shadowColor = "rgba(253, 224, 71, 0.7)";
    ctx.shadowBlur = 12;
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const r = i % 2 === 0 ? radius : radius * 0.45;
      const angle = (Math.PI / 5) * i - Math.PI / 2;
      if (i === 0) ctx.moveTo(Math.cos(angle) * r, Math.sin(angle) * r);
      else ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawHazard(x, y, radius, rotation) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.fillStyle = "#ef4444";
    ctx.strokeStyle = "#fca5a5";
    ctx.lineWidth = 2;
    ctx.shadowColor = "rgba(239, 68, 68, 0.55)";
    ctx.shadowBlur = 10;
    ctx.beginPath();
    const sides = 7;
    for (let i = 0; i < sides; i += 1) {
      const angle = (Math.PI * 2 * i) / sides;
      const r = i % 2 === 0 ? radius : radius * 0.78;
      if (i === 0) ctx.moveTo(Math.cos(angle) * r, Math.sin(angle) * r);
      else ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawPlayer() {
    const p = state.player;
    ctx.save();
    ctx.shadowColor = "rgba(56, 189, 248, 0.65)";
    ctx.shadowBlur = 14;
    ctx.fillStyle = "#38bdf8";
    ctx.beginPath();
    ctx.roundRect(p.x - p.width / 2, p.y - p.height / 2, p.width, p.height, 9);
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.fillStyle = "rgba(224, 242, 254, 0.85)";
    ctx.beginPath();
    ctx.roundRect(p.x - p.width / 2 + 12, p.y - p.height / 2 + 3, p.width - 24, 4, 2);
    ctx.fill();
    ctx.restore();
  }

  function drawParticles() {
    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawHUD() {
    ctx.fillStyle = "#e6eefc";
    ctx.font = "600 18px system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(`Score: ${state.score}`, 22, 34);
    ctx.fillStyle = "#94a3b8";
    ctx.font = "500 15px system-ui, sans-serif";
    ctx.fillText(`Best: ${state.best}`, 22, 56);

    ctx.textAlign = "right";
    ctx.fillStyle = "#f87171";
    ctx.font = "600 18px system-ui, sans-serif";
    ctx.fillText("♥".repeat(Math.max(0, state.lives)), CANVAS_WIDTH - 22, 34);
  }

  function drawOverlay(title, subtitle, hint) {
    ctx.fillStyle = "rgba(7, 11, 20, 0.56)";
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    ctx.textAlign = "center";
    ctx.fillStyle = "#f8fafc";
    ctx.font = "700 44px system-ui, sans-serif";
    ctx.fillText(title, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 - 28);

    ctx.fillStyle = "#cbd5e1";
    ctx.font = "500 18px system-ui, sans-serif";
    ctx.fillText(subtitle, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 12);

    ctx.fillStyle = "#38bdf8";
    ctx.font = "600 16px system-ui, sans-serif";
    ctx.fillText(hint, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 54);
  }

  function render() {
    ctx.save();
    if (state.shake > 0) {
      const dx = (Math.random() - 0.5) * state.shake;
      const dy = (Math.random() - 0.5) * state.shake;
      ctx.translate(dx, dy);
    }

    drawBackground();

    for (const item of state.items) {
      if (item.type === "star") drawStar(item.x, item.y, item.radius, item.rot);
      else drawHazard(item.x, item.y, item.radius, item.rot);
    }

    drawPlayer();
    drawParticles();
    drawHUD();

    if (state.mode === "title") {
      drawOverlay(
        "Starlight Catcher",
        "Move with Arrow/WASD keys or your pointer. Catch stars, dodge red rocks.",
        "Click or press Space / Enter to start"
      );
    } else if (state.mode === "gameover") {
      drawOverlay(
        "Game Over",
        `Score: ${state.score}   •   Best: ${state.best}`,
        "Click or press Space / Enter to play again"
      );
    }

    ctx.restore();
  }

  // 7. Main rendering loop
  let lastTime = 0;

  function loop(timestamp) {
    if (!lastTime) lastTime = timestamp;
    const dt = Math.min(MAX_DT, (timestamp - lastTime) / 1000);
    lastTime = timestamp;

    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  initGame();
  requestAnimationFrame(loop);
})();
