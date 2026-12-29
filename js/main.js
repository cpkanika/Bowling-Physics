/**
 * 2D Bowling Environment: Background, Lane, Boundaries & Pin Area
 */

const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");
const container = document.getElementById("game-container");
const angleSlider = document.getElementById("angle-slider");
const angleValueEl = document.getElementById("angle-value");
const spinButtons = document.querySelectorAll(".spin-btn");
const spinDirLabel = document.getElementById("spin-dir-label");
const spinSlider = document.getElementById("spin-slider");
const spinValueEl = document.getElementById("spin-value");
const launchBtn = document.getElementById("launch-btn");
const resetBtn = document.getElementById("reset-btn");
const levelValueEl = document.getElementById("level-value");
const timerRowEl = document.getElementById("timer-row");
const timerValueEl = document.getElementById("timer-value");
const scoreValueEl = document.getElementById("score-value");
const attemptValueEl = document.getElementById("attempt-value");
const remainingValueEl = document.getElementById("remaining-value");
const hudAngleValueEl = document.getElementById("hud-angle-value");
const hudSpinValueEl = document.getElementById("hud-spin-value");
const tutorialBanner = document.getElementById("tutorial-banner");
const tutorialTextEl = document.getElementById("tutorial-text");
const tutorialSkipBtn = document.getElementById("tutorial-skip");
const feedbackBanner = document.getElementById("feedback-banner");
const endScreenEl = document.getElementById("end-screen");
const endTitleEl = document.getElementById("end-title");
const endMessageEl = document.getElementById("end-message");
const endScoreEl = document.getElementById("end-score");
const replayBtn = document.getElementById("replay-btn");
const retryLevelBtn = document.getElementById("retry-level-btn");

let feedbackTimeoutId = null;

const MIN_ANGLE = -35;
const MAX_ANGLE = 35;
const BASE_LAUNCH_SPEED = 520;

/**
 * Level definitions.
 * Level 1 is an introductory level: stable lane, simple 6-pin triangle, and active bumpers.
 */
function getLevelConfig(level) {
  if (level === 1) {
    return {
      name: "Introductory",
      rows: 3, // 3-2-1 = 6 pins
      hasBumpers: true,
      laneFriction: 0.992,
    };
  }
  return {
    name: `Level ${level}`,
    rows: 4, // 4-3-2-1 = 10 pins
    hasBumpers: false,
    laneFriction: 0.992,
  };
}

const gameState = {
  isRunning: false,
  lastTime: 0,
  width: 0,
  height: 0,
  launchAngle: 0,
  spinDirection: 0, // -1 = Left, 0 = None, 1 = Right
  spinStrength: 0,  // 0 to 100
  level: 1,
  score: 0,
  attempt: 1,
  pinsAtAttemptStart: 10,
  lastRollKnocked: 0,
  attemptActive: false,
  tutorialStep: 0, // 0: angle, 1: spin, 2: launch, 3: scoring, 4: done
  lastShiftOffset: 0,
  timeRemaining: 0,
  isGameOver: false,
};

const LEVEL_2_TIME_LIMIT = 30;

const TUTORIAL_STEPS = [
  "Step 1/4 — Angle: Use the Launch Angle slider or ← / → keys to aim.",
  "Step 2/4 — Spin: Pick Left or Right spin and adjust Spin Strength to curve.",
  "Step 3/4 — Launch: Press Space or click Launch to roll your first shot!",
  "Step 4/4 — Scoring: Knock down pins to score! 2 attempts per frame; clear all to level up.",
];

/**
 * Update the automated tutorial banner for the current step.
 * @param {number} step
 */
function setTutorialStep(step) {
  gameState.tutorialStep = step;
  if (step >= TUTORIAL_STEPS.length) {
    tutorialBanner.classList.add("hidden");
    return;
  }
  tutorialBanner.classList.remove("hidden");
  tutorialTextEl.textContent = TUTORIAL_STEPS[step];
}

/**
 * 2D Bowling Ball sprite with positioning, movement, and rendering.
 */
class BowlingBall {
  constructor() {
    this.x = 0;
    this.y = 0;
    this.radius = 14;
    this.vx = 0;
    this.vy = 0;
    this.ax = 0;
    this.ay = 0;
    this.friction = 0.992;
    this.isMoving = false;
    launchBtn.disabled = false;
  }

  /**
   * Place the ball at the starting position on the approach.
   * @param {ReturnType<typeof getAlleyLayout>} layout
   */
  reset(layout) {
    this.radius = Math.max(layout.laneWidth * 0.055, 11);
    this.x = layout.laneLeft + layout.laneWidth / 2;
    this.y = layout.foulLineY + (layout.alleyBottom - layout.foulLineY) * 0.5;
    this.vx = 0;
    this.vy = 0;
    this.ax = 0;
    this.ay = 0;
    this.isMoving = false;
    launchBtn.disabled = false;
  }

  /**
   * Launch the ball using angle-based direction and initial speed.
   * @param {number} angleDeg - Launch angle in degrees
   * @param {number} speed - Initial speed (px/s)
   */
  launch(angleDeg, speed = BASE_LAUNCH_SPEED) {
    if (this.isMoving || gameState.isGameOver) return;
    const rad = (angleDeg * Math.PI) / 180;
    this.vx = Math.sin(rad) * speed;
    this.vy = -Math.cos(rad) * speed;
    this.ax = 0;
    this.ay = 0;
    this.isMoving = true;
    launchBtn.disabled = true;

    gameState.attemptActive = true;
    gameState.pinsAtAttemptStart = pins.filter((p) => p.state === "standing").length;
    if (gameState.tutorialStep <= 2) {
      setTutorialStep(3);
    }
  }

  /**
   * Update ball acceleration, velocity, friction, spin curve, and position.
   * @param {number} dt
   * @param {ReturnType<typeof getAlleyLayout>} layout
   */
  update(dt, layout) {
    if (!this.isMoving) return;

    const speed = Math.hypot(this.vx, this.vy);

    // Spin-based lateral acceleration (hook) scaled by forward speed
    if (gameState.spinDirection !== 0 && gameState.spinStrength > 0) {
      const speedFactor = Math.min(speed / BASE_LAUNCH_SPEED, 1);
      this.ax =
        gameState.spinDirection * (gameState.spinStrength / 100) * 240 * speedFactor;
    } else {
      this.ax = 0;
    }

    // Integrate acceleration into velocity
    this.vx += this.ax * dt;
    this.vy += this.ay * dt;

    // Apply surface friction (higher in gutters)
    const levelCfg = getLevelConfig(gameState.level);
    const inGutter = this.x < layout.laneLeft || this.x > layout.laneRight;
    const surfaceFriction = inGutter ? 0.975 : levelCfg.laneFriction;
    const damping = Math.pow(surfaceFriction, dt * 60);
    this.vx *= damping;
    this.vy *= damping;

    // Integrate velocity into position
    this.x += this.vx * dt;
    this.y += this.vy * dt;

    // Bumpers on introductory level keep the ball on the lane; otherwise clamp to outer walls
    if (levelCfg.hasBumpers) {
      const minLaneX = layout.laneLeft + this.radius;
      const maxLaneX = layout.laneRight - this.radius;
      if (this.x < minLaneX) {
        this.x = minLaneX;
        this.vx = Math.abs(this.vx) * 0.85;
      } else if (this.x > maxLaneX) {
        this.x = maxLaneX;
        this.vx = -Math.abs(this.vx) * 0.85;
      }
    } else {
      const minX = layout.alleyLeft + layout.wallWidth + this.radius;
      const maxX =
        layout.alleyLeft + layout.totalAlleyWidth - layout.wallWidth - this.radius;
      if (this.x < minX) {
        this.x = minX;
        this.vx = 0;
      } else if (this.x > maxX) {
        this.x = maxX;
        this.vx = 0;
      }
    }

    // Stop at top of alley or when speed is negligible
    const updatedSpeed = Math.hypot(this.vx, this.vy);
    if (this.y - this.radius <= layout.alleyTop || updatedSpeed < 8) {
      this.vx = 0;
      this.vy = 0;
      this.ax = 0;
      this.ay = 0;
      this.isMoving = false;
      launchBtn.disabled = false;
    }
  }

  /**
   * Render the bowling ball sprite.
   * @param {CanvasRenderingContext2D} ctx
   */
  draw(ctx) {
    const { x, y, radius } = this;

    // Shadow
    ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    ctx.beginPath();
    ctx.arc(x + 3, y + 4, radius, 0, Math.PI * 2);
    ctx.fill();

    // Glossy ball body
    const grad = ctx.createRadialGradient(
      x - radius * 0.3,
      y - radius * 0.3,
      radius * 0.1,
      x,
      y,
      radius
    );
    grad.addColorStop(0, "#3b82f6");
    grad.addColorStop(0.55, "#1d4ed8");
    grad.addColorStop(1, "#0f172a");

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();

    // Finger holes
    ctx.fillStyle = "#020617";
    const holeR = Math.max(radius * 0.13, 1.8);
    const holes = [
      { dx: -radius * 0.2, dy: -radius * 0.15 },
      { dx: radius * 0.12, dy: -radius * 0.25 },
      { dx: radius * 0.05, dy: radius * 0.12 },
    ];
    for (const h of holes) {
      ctx.beginPath();
      ctx.arc(x + h.dx, y + h.dy, holeR, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

const ball = new BowlingBall();

/**
 * 2D Bowling Pin with individual position, visual states, and collision boundary.
 */
class BowlingPin {
  /**
   * @param {number} id - Pin number (1-10)
   * @param {number} x
   * @param {number} y
   * @param {number} radius
   */
  constructor(id, x, y, radius) {
    this.id = id;
    this.x = x;
    this.y = y;
    this.radius = radius;
    /** @type {"standing" | "hit" | "knocked"} */
    this.state = "standing";
    this.angle = 0;
    this.vx = 0;
    this.vy = 0;
    this.angularVelocity = 0;
  }

  /**
   * Update pin knockdown motion and transition from "hit" to "knocked".
   * @param {number} dt
   * @param {ReturnType<typeof getAlleyLayout>} layout
   */
  update(dt, layout) {
    if (this.state === "standing") return;

    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.angle += this.angularVelocity * dt;

    const damping = Math.pow(0.92, dt * 60);
    this.vx *= damping;
    this.vy *= damping;
    this.angularVelocity *= damping;

    // Keep pins inside alley bounds
    const minX = layout.alleyLeft + layout.wallWidth + this.radius;
    const maxX =
      layout.alleyLeft + layout.totalAlleyWidth - layout.wallWidth - this.radius;
    if (this.x < minX) {
      this.x = minX;
      this.vx *= -0.4;
    } else if (this.x > maxX) {
      this.x = maxX;
      this.vx *= -0.4;
    }
    if (this.y < layout.alleyTop + this.radius) {
      this.y = layout.alleyTop + this.radius;
      this.vy *= -0.4;
    }

    const speed = Math.hypot(this.vx, this.vy);
    if (this.state === "hit" && speed < 45) {
      this.state = "knocked";
    }
    if (speed < 4) {
      this.vx = 0;
      this.vy = 0;
      this.angularVelocity = 0;
    }
  }

  /**
   * Circular collision boundary for the pin.
   */
  getBounds() {
    return {
      x: this.x,
      y: this.y,
      radius: this.radius,
    };
  }

  /**
   * Render the pin according to its visual state.
   * @param {CanvasRenderingContext2D} ctx
   */
  draw(ctx) {
    const { x, y, radius, state, angle } = this;

    ctx.save();
    ctx.translate(x, y);

    if (state === "knocked") {
      ctx.globalAlpha = 0.45;
      ctx.rotate(angle || Math.PI / 3);
      // Fallen pin body
      ctx.fillStyle = "#e2e8f0";
      ctx.beginPath();
      ctx.ellipse(0, 0, radius * 1.4, radius * 0.75, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "#dc2626";
      ctx.lineWidth = Math.max(radius * 0.25, 1.5);
      ctx.beginPath();
      ctx.moveTo(-radius * 0.4, -radius * 0.65);
      ctx.lineTo(-radius * 0.4, radius * 0.65);
      ctx.stroke();

      ctx.restore();
      return;
    }

    if (state === "hit") {
      ctx.rotate(angle || 0.35);
    }

    // Pin shadow
    ctx.fillStyle = "rgba(0, 0, 0, 0.25)";
    ctx.beginPath();
    ctx.arc(2, 2, radius, 0, Math.PI * 2);
    ctx.fill();

    // Pin body
    ctx.fillStyle = state === "hit" ? "#fef08a" : "#f8fafc";
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();

    // Red neck stripe
    ctx.strokeStyle = "#dc2626";
    ctx.lineWidth = Math.max(radius * 0.28, 2);
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.55, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }
}

/** @type {BowlingPin[]} */
let pins = [];

/**
 * Create the 10-pin triangle formation with individual positions and boundaries.
 * @param {ReturnType<typeof getAlleyLayout>} layout
 */
function createPins(layout) {
  const { laneLeft, laneWidth, alleyTop, pinDeckHeight } = layout;
  const { rows } = getLevelConfig(gameState.level);
  const centerX = laneLeft + laneWidth / 2;
  const pinRadius = Math.max(laneWidth * 0.032, 6);
  const colSpacing = laneWidth * 0.16;
  const rowSpacing = pinDeckHeight * 0.2;
  const backRowY = alleyTop + pinDeckHeight * (rows === 3 ? 0.3 : 0.22);

  const newPins = [];
  let id = (rows * (rows + 1)) / 2;

  for (let row = 0; row < rows; row++) {
    const pinsInRow = rows - row;
    const y = backRowY + row * rowSpacing;
    const rowWidth = (pinsInRow - 1) * colSpacing;

    for (let col = 0; col < pinsInRow; col++) {
      const x = centerX - rowWidth / 2 + col * colSpacing;
      newPins.push(new BowlingPin(id--, x, y, pinRadius));
    }
  }

  return newPins;
}

/**
 * Resize the canvas to match its container's CSS size,
 * scaled by devicePixelRatio for sharp rendering on HiDPI displays.
 */
function resizeCanvas() {
  const rect = container.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;

  gameState.width = rect.width;
  gameState.height = rect.height;

  canvas.width = Math.floor(rect.width * dpr);
  canvas.height = Math.floor(rect.height * dpr);

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  if (!ball.isMoving) {
    const layout = getAlleyLayout(gameState.width, gameState.height);
    ball.reset(layout);
    pins = createPins(layout);
  }
}

/**
 * Compute responsive layout geometry for the bowling alley.
 * @param {number} width
 * @param {number} height
 */
function getAlleyLayout(width, height) {
  const baseLaneWidth = Math.min(width * 0.34, 340);
  const laneWidth = gameState.level >= 2 ? baseLaneWidth * 0.9 : baseLaneWidth;
  const gutterWidth = Math.max(laneWidth * 0.14, 18);
  const wallWidth = 10;
  const totalAlleyWidth = laneWidth + gutterWidth * 2 + wallWidth * 2;

  // Level 2+: gentle shifting lane geometry
  const shiftOffset =
    gameState.level >= 2
      ? Math.sin(performance.now() * 0.0012) * Math.min(width * 0.05, 36)
      : 0;

  const alleyLeft = (width - totalAlleyWidth) / 2 + shiftOffset;
  const laneLeft = alleyLeft + wallWidth + gutterWidth;
  const laneRight = laneLeft + laneWidth;

  const topMargin = Math.max(height * 0.05, 16);
  const bottomMargin = Math.max(height * 0.04, 12);
  const alleyTop = topMargin;
  const alleyBottom = height - bottomMargin;
  const alleyHeight = alleyBottom - alleyTop;

  const pinDeckHeight = alleyHeight * 0.22;
  const foulLineY = alleyBottom - alleyHeight * 0.16;

  return {
    laneWidth,
    gutterWidth,
    wallWidth,
    totalAlleyWidth,
    alleyLeft,
    laneLeft,
    laneRight,
    alleyTop,
    alleyBottom,
    alleyHeight,
    pinDeckHeight,
    foulLineY,
    shiftOffset,
  };
}

/**
 * Draw the arena background.
 */
function drawBackground(width, height) {
  const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
  bgGrad.addColorStop(0, "#090d16");
  bgGrad.addColorStop(1, "#162032");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);
}

/**
 * Draw the outer boundaries (walls) and gutters.
 */
function drawBoundariesAndGutters(layout) {
  const {
    alleyLeft,
    totalAlleyWidth,
    alleyTop,
    alleyHeight,
    wallWidth,
    gutterWidth,
    laneLeft,
    laneRight,
  } = layout;

  // Outer alley walls
  ctx.fillStyle = "#334155";
  ctx.fillRect(alleyLeft, alleyTop, wallWidth, alleyHeight);
  ctx.fillRect(
    alleyLeft + totalAlleyWidth - wallWidth,
    alleyTop,
    wallWidth,
    alleyHeight
  );

  // Left & right gutters
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(alleyLeft + wallWidth, alleyTop, gutterWidth, alleyHeight);
  ctx.fillRect(laneRight, alleyTop, gutterWidth, alleyHeight);

  // Subtle inner gutter rails (highlighted emerald bumpers on Level 1)
  const { hasBumpers } = getLevelConfig(gameState.level);
  ctx.strokeStyle = hasBumpers ? "#22c55e" : "#475569";
  ctx.lineWidth = hasBumpers ? 4 : 2;
  ctx.beginPath();
  ctx.moveTo(laneLeft, alleyTop);
  ctx.lineTo(laneLeft, alleyTop + alleyHeight);
  ctx.moveTo(laneRight, alleyTop);
  ctx.lineTo(laneRight, alleyTop + alleyHeight);
  ctx.stroke();
}

/**
 * Draw the wooden bowling lane, planks, foul line, and targeting arrows.
 */
function drawLane(layout) {
  const { laneLeft, laneWidth, alleyTop, alleyHeight, foulLineY } = layout;

  // Base wood gradient
  const woodGrad = ctx.createLinearGradient(laneLeft, 0, laneLeft + laneWidth, 0);
  woodGrad.addColorStop(0, "#d4a373");
  woodGrad.addColorStop(0.5, "#e6be8a");
  woodGrad.addColorStop(1, "#d4a373");
  ctx.fillStyle = woodGrad;
  ctx.fillRect(laneLeft, alleyTop, laneWidth, alleyHeight);

  // Subtle vertical wood planks
  const plankCount = 12;
  const plankWidth = laneWidth / plankCount;
  ctx.strokeStyle = "rgba(120, 72, 32, 0.16)";
  ctx.lineWidth = 1;
  for (let i = 1; i < plankCount; i++) {
    const x = laneLeft + i * plankWidth;
    ctx.beginPath();
    ctx.moveTo(x, alleyTop);
    ctx.lineTo(x, alleyTop + alleyHeight);
    ctx.stroke();
  }

  // Foul line
  ctx.fillStyle = "#dc2626";
  ctx.fillRect(laneLeft, foulLineY - 2, laneWidth, 4);

  // Targeting arrows (7 arrows in a chevron)
  const centerX = laneLeft + laneWidth / 2;
  const arrowBaseY = alleyTop + alleyHeight * 0.62;
  ctx.fillStyle = "rgba(15, 23, 42, 0.55)";
  for (let i = -3; i <= 3; i++) {
    const ax = centerX + i * (laneWidth * 0.1);
    const ay = arrowBaseY + Math.abs(i) * 8;
    ctx.beginPath();
    ctx.moveTo(ax, ay - 8);
    ctx.lineTo(ax - 4, ay + 4);
    ctx.lineTo(ax + 4, ay + 4);
    ctx.closePath();
    ctx.fill();
  }
}

/**
 * Draw the pin deck area and the 10-pin triangle formation.
 */
function drawPinArea(layout) {
  const { laneLeft, laneWidth, alleyTop, pinDeckHeight } = layout;

  // Pin deck backdrop
  ctx.fillStyle = "rgba(15, 23, 42, 0.18)";
  ctx.fillRect(laneLeft, alleyTop, laneWidth, pinDeckHeight);

  // Pin deck divider line
  ctx.strokeStyle = "rgba(15, 23, 42, 0.35)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(laneLeft, alleyTop + pinDeckHeight);
  ctx.lineTo(laneLeft + laneWidth, alleyTop + pinDeckHeight);
  ctx.stroke();

  for (const pin of pins) {
    pin.draw(ctx);
  }
}

/**
 * Update the launch angle (clamped) and sync the UI.
 * @param {number} angleDeg
 */
function setLaunchAngle(angleDeg) {
  const clamped = Math.max(MIN_ANGLE, Math.min(MAX_ANGLE, Math.round(angleDeg)));
  gameState.launchAngle = clamped;
  angleSlider.value = String(clamped);
  angleValueEl.textContent = `${clamped}°`;
  updateScoreboardUI();
  if (gameState.tutorialStep === 0 && clamped !== 0) {
    setTutorialStep(1);
  }
}

/**
 * Update spin direction (-1 left, 0 none, 1 right) and sync UI.
 * @param {number} dir
 */
function setSpinDirection(dir) {
  gameState.spinDirection = dir;
  spinDirLabel.textContent = dir === -1 ? "Left" : dir === 1 ? "Right" : "None";
  for (const btn of spinButtons) {
    btn.classList.toggle("active", Number(btn.dataset.spin) === dir);
  }
  updateScoreboardUI();
  if (gameState.tutorialStep === 1) {
    setTutorialStep(2);
  }
}

/**
 * Update spin strength (0-100) and sync UI.
 * @param {number} strength
 */
function setSpinStrength(strength) {
  const clamped = Math.max(0, Math.min(100, Math.round(strength)));
  gameState.spinStrength = clamped;
  spinSlider.value = String(clamped);
  spinValueEl.textContent = `${clamped}%`;
  updateScoreboardUI();
  if (gameState.tutorialStep === 1 && clamped > 0) {
    setTutorialStep(2);
  }
}

/**
 * Draw a visual spin indicator arc around the ball when spin is active.
 */
function drawSpinIndicator() {
  if (ball.isMoving || gameState.spinDirection === 0 || gameState.spinStrength === 0) {
    return;
  }

  const strengthRatio = gameState.spinStrength / 100;
  const arcRadius = ball.radius + 9;
  const isRight = gameState.spinDirection === 1;
  const startAngle = isRight ? -Math.PI * 0.75 : -Math.PI * 0.25;
  const sweep = Math.PI * (0.4 + 0.5 * strengthRatio);
  const endAngle = isRight ? startAngle + sweep : startAngle - sweep;

  ctx.save();
  ctx.strokeStyle = "#f59e0b";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, arcRadius, startAngle, endAngle, !isRight);
  ctx.stroke();

  // Arrowhead at end of arc
  const tipX = ball.x + Math.cos(endAngle) * arcRadius;
  const tipY = ball.y + Math.sin(endAngle) * arcRadius;
  const tangent = endAngle + (isRight ? Math.PI / 2 : -Math.PI / 2);

  ctx.fillStyle = "#f59e0b";
  ctx.beginPath();
  ctx.moveTo(tipX, tipY);
  ctx.lineTo(
    tipX - Math.cos(tangent - 0.5) * 7,
    tipY - Math.sin(tangent - 0.5) * 7
  );
  ctx.lineTo(
    tipX - Math.cos(tangent + 0.5) * 7,
    tipY - Math.sin(tangent + 0.5) * 7
  );
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Draw the aim guide line from the ball when stationary.
 */
function drawAimGuide() {
  if (ball.isMoving) return;

  const rad = (gameState.launchAngle * Math.PI) / 180;
  const guideLength = Math.max(gameState.height * 0.16, 70);
  const endX = ball.x + Math.sin(rad) * guideLength;
  const endY = ball.y - Math.cos(rad) * guideLength;

  ctx.save();
  ctx.strokeStyle = "rgba(56, 189, 248, 0.85)";
  ctx.lineWidth = 2.5;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.moveTo(ball.x, ball.y);
  ctx.lineTo(endX, endY);
  ctx.stroke();

  // Aim tip dot
  ctx.setLineDash([]);
  ctx.fillStyle = "#38bdf8";
  ctx.beginPath();
  ctx.arc(endX, endY, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Resolve ball-to-pin collisions with momentum transfer and knockdown.
 */
function handleBallPinCollisions() {
  if (!ball.isMoving) return;

  for (const pin of pins) {
    if (pin.state !== "standing") continue;

    const dx = pin.x - ball.x;
    const dy = pin.y - ball.y;
    const dist = Math.hypot(dx, dy);
    const minDist = ball.radius + pin.radius;

    if (dist < minDist && dist > 0.0001) {
      const nx = dx / dist;
      const ny = dy / dist;

      // Separate overlap
      const overlap = minDist - dist;
      pin.x += nx * overlap;
      pin.y += ny * overlap;

      // Transfer momentum from ball to pin
      const impactSpeed = Math.max(Math.hypot(ball.vx, ball.vy), 180);
      pin.vx = nx * impactSpeed * 0.95 + ball.vx * 0.25;
      pin.vy = ny * impactSpeed * 0.95 + ball.vy * 0.25;
      pin.angularVelocity = (nx * 10 - ny * 4) * (Math.random() > 0.5 ? 1 : -1);
      pin.state = "hit";

      // Slight ball deflection & energy loss
      ball.vx *= 0.92;
      ball.vy *= 0.92;
    }
  }
}

/**
 * Resolve pin-to-pin collisions for chain-reaction knockdowns.
 */
function handlePinPinCollisions() {
  for (let i = 0; i < pins.length; i++) {
    const p1 = pins[i];
    for (let j = i + 1; j < pins.length; j++) {
      const p2 = pins[j];

      if (p1.state === "standing" && p2.state === "standing") continue;

      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const dist = Math.hypot(dx, dy);
      const minDist = p1.radius + p2.radius;

      if (dist < minDist && dist > 0.0001) {
        const nx = dx / dist;
        const ny = dy / dist;
        const overlap = (minDist - dist) * 0.5;

        p1.x -= nx * overlap;
        p1.y -= ny * overlap;
        p2.x += nx * overlap;
        p2.y += ny * overlap;

        // Relative velocity along normal
        const rvx = p2.vx - p1.vx;
        const rvy = p2.vy - p1.vy;
        const velAlongNormal = rvx * nx + rvy * ny;

        if (velAlongNormal < 0) {
          const restitution = 0.75;
          const impulse = -(1 + restitution) * velAlongNormal * 0.5;

          p1.vx -= impulse * nx;
          p1.vy -= impulse * ny;
          p2.vx += impulse * nx;
          p2.vy += impulse * ny;

          if (p1.state === "standing") {
            p1.state = "hit";
            p1.angularVelocity = (Math.random() - 0.5) * 14;
          }
          if (p2.state === "standing") {
            p2.state = "hit";
            p2.angularVelocity = (Math.random() - 0.5) * 14;
          }
        }
      }
    }
  }
}

function updateScoreboardUI() {
  const remaining = pins.filter((p) => p.state === "standing").length;
  const spinDirText =
    gameState.spinDirection === -1
      ? "Left"
      : gameState.spinDirection === 1
      ? "Right"
      : "None";

  levelValueEl.textContent = String(gameState.level);
  scoreValueEl.textContent = String(gameState.score);
  attemptValueEl.textContent = `${gameState.attempt} / 2`;
  remainingValueEl.textContent = String(remaining);
  hudAngleValueEl.textContent = `${gameState.launchAngle}°`;
  hudSpinValueEl.textContent = `${spinDirText} (${gameState.spinStrength}%)`;

  if (gameState.level >= 2) {
    timerRowEl.classList.remove("hidden");
    const secs = Math.ceil(gameState.timeRemaining);
    timerValueEl.textContent = `${secs}s`;
    timerValueEl.classList.toggle("urgent", secs <= 10);
  } else {
    timerRowEl.classList.add("hidden");
  }
}

function showFeedback(message, isSuccess = false) {
  feedbackBanner.textContent = message;
  feedbackBanner.classList.remove("hidden", "success");
  if (isSuccess) {
    feedbackBanner.classList.add("success");
  }
  if (feedbackTimeoutId) {
    clearTimeout(feedbackTimeoutId);
  }
  feedbackTimeoutId = setTimeout(() => {
    feedbackBanner.classList.add("hidden");
  }, 3000);
}

function showEndScreen(isVictory, message) {
  gameState.isGameOver = true;
  launchBtn.disabled = true;
  endScreenEl.classList.remove("hidden", "victory", "failure");
  endScreenEl.classList.add(isVictory ? "victory" : "failure");
  endTitleEl.textContent = isVictory ? "Victory!" : "Time's Up!";
  endMessageEl.textContent = message;
  endScoreEl.textContent = String(gameState.score);
}

function hideEndScreen() {
  gameState.isGameOver = false;
  launchBtn.disabled = false;
  endScreenEl.classList.add("hidden");
}

/**
 * Finalize the current attempt once the ball and pins have settled.
 * @param {ReturnType<typeof getAlleyLayout>} layout
 */
function finalizeAttempt(layout) {
  if (!gameState.attemptActive || ball.isMoving) return;

  const pinsStillMoving = pins.some(
    (p) => p.state !== "standing" && (Math.abs(p.vx) > 0 || Math.abs(p.vy) > 0)
  );
  if (pinsStillMoving) return;

  gameState.attemptActive = false;
  const remaining = pins.filter((p) => p.state === "standing").length;
  const knockedThisRoll = gameState.pinsAtAttemptStart - remaining;

  gameState.score += knockedThisRoll;
  gameState.lastRollKnocked = knockedThisRoll;

  if (remaining === 0) {
    // Level completion condition: all pins cleared
    const completedLevel = gameState.level;
    const label = gameState.attempt === 1 ? "Strike!" : "Spare!";
    if (completedLevel >= 2) {
      ball.reset(layout);
      updateScoreboardUI();
      showEndScreen(
        true,
        `${label} You conquered Level ${completedLevel} and cleared all pins!`
      );
      return;
    }
    gameState.level += 1;
    gameState.attempt = 1;
    gameState.timeRemaining = LEVEL_2_TIME_LIMIT;
    pins = createPins(layout);
    showFeedback(
      `${label} Level ${completedLevel} Complete — Advancing to Level ${gameState.level}!`,
      true
    );
  } else if (gameState.attempt >= 2) {
    // Frame ended without clearing all pins: retry current level
    gameState.attempt = 1;
    if (gameState.level >= 2) {
      gameState.timeRemaining = LEVEL_2_TIME_LIMIT;
    }
    pins = createPins(layout);
    showFeedback(
      `Frame complete (${knockedThisRoll} knocked). ${remaining} left — retry Level ${gameState.level}!`
    );
  } else {
    // Advance to Attempt 2 with remaining standing pins
    gameState.attempt = 2;
    pins = pins.filter((p) => p.state === "standing");
    showFeedback(
      `${knockedThisRoll} pin${knockedThisRoll === 1 ? "" : "s"} knocked! ${remaining} remaining for Attempt 2.`
    );
  }

  ball.reset(layout);
  updateScoreboardUI();
  if (gameState.tutorialStep === 3) {
    setTutorialStep(4);
  }
}

/**
 * Return mid-lane obstacles for Level 2+ that deflect the ball.
 * @param {ReturnType<typeof getAlleyLayout>} layout
 */
function getObstacles(layout) {
  if (gameState.level < 2) return [];
  const { laneLeft, laneWidth, alleyTop, alleyHeight } = layout;
  const r = Math.max(laneWidth * 0.05, 10);
  const t = performance.now() * 0.0018;
  const sway = Math.sin(t) * (laneWidth * 0.12);

  return [
    {
      x: laneLeft + laneWidth * 0.35 + sway,
      y: alleyTop + alleyHeight * 0.48,
      radius: r,
    },
    {
      x: laneLeft + laneWidth * 0.65 - sway,
      y: alleyTop + alleyHeight * 0.38,
      radius: r,
    },
  ];
}

/**
 * Draw Level 2+ lane obstacles.
 * @param {ReturnType<typeof getAlleyLayout>} layout
 */
function drawObstacles(layout) {
  const obstacles = getObstacles(layout);
  for (const obs of obstacles) {
    ctx.save();
    ctx.fillStyle = "rgba(0, 0, 0, 0.3)";
    ctx.beginPath();
    ctx.arc(obs.x + 2, obs.y + 3, obs.radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#1e293b";
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(obs.x, obs.y, obs.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * Deflect the ball off Level 2+ obstacles.
 * @param {ReturnType<typeof getAlleyLayout>} layout
 */
function handleObstacleCollisions(layout) {
  if (!ball.isMoving) return;
  const obstacles = getObstacles(layout);

  for (const obs of obstacles) {
    const dx = ball.x - obs.x;
    const dy = ball.y - obs.y;
    const dist = Math.hypot(dx, dy);
    const minDist = ball.radius + obs.radius;

    if (dist < minDist && dist > 0.0001) {
      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = minDist - dist;
      ball.x += nx * overlap;
      ball.y += ny * overlap;

      const dot = ball.vx * nx + ball.vy * ny;
      if (dot < 0) {
        const restitution = 0.85;
        ball.vx -= (1 + restitution) * dot * nx;
        ball.vy -= (1 + restitution) * dot * ny;
      }
    }
  }
}

/**
 * Update game logic.
 * @param {number} dt - Delta time in seconds since last frame.
 */
function update(dt) {
  const layout = getAlleyLayout(gameState.width, gameState.height);
  const deltaShift = layout.shiftOffset - gameState.lastShiftOffset;
  gameState.lastShiftOffset = layout.shiftOffset;

  // Keep standing pins and stationary ball aligned with shifting lane geometry
  if (deltaShift !== 0) {
    for (const pin of pins) {
      if (pin.state === "standing") {
        pin.x += deltaShift;
      }
    }
    if (!ball.isMoving) {
      ball.x += deltaShift;
    }
  }

  ball.update(dt, layout);
  handleObstacleCollisions(layout);
  handleBallPinCollisions();
  handlePinPinCollisions();
  for (const pin of pins) {
    pin.update(dt, layout);
  }
  finalizeAttempt(layout);

  // Level 2+ countdown timer
  if (gameState.level >= 2 && !gameState.isGameOver) {
    if (gameState.timeRemaining > 0) {
      gameState.timeRemaining = Math.max(0, gameState.timeRemaining - dt);
      const secs = Math.ceil(gameState.timeRemaining);
      timerValueEl.textContent = `${secs}s`;
      timerValueEl.classList.toggle("urgent", secs <= 10);
    } else if (!ball.isMoving && !gameState.attemptActive) {
      showEndScreen(
        false,
        `Time expired on Level ${gameState.level} before clearing all pins.`
      );
    }
  }
}

/**
 * Render the 2D bowling environment.
 */
function render() {
  const { width, height } = gameState;
  const layout = getAlleyLayout(width, height);

  drawBackground(width, height);
  drawBoundariesAndGutters(layout);
  drawLane(layout);
  drawObstacles(layout);
  drawPinArea(layout);
  drawAimGuide();
  drawSpinIndicator();
  ball.draw(ctx);
}

/**
 * Main game loop driven by requestAnimationFrame.
 * @param {number} timestamp
 */
function gameLoop(timestamp) {
  if (!gameState.isRunning) return;

  const dt = Math.min((timestamp - gameState.lastTime) / 1000, 0.1);
  gameState.lastTime = timestamp;

  update(dt);
  render();

  requestAnimationFrame(gameLoop);
}

/**
 * Initialize canvas, listeners, and start the game loop.
 */
function init() {
  resizeCanvas();
  window.addEventListener("resize", resizeCanvas);

  angleSlider.addEventListener("input", (e) => {
    setLaunchAngle(Number(e.target.value));
  });

  for (const btn of spinButtons) {
    btn.addEventListener("click", () => {
      setSpinDirection(Number(btn.dataset.spin));
    });
  }

  spinSlider.addEventListener("input", (e) => {
    setSpinStrength(Number(e.target.value));
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
      setLaunchAngle(gameState.launchAngle - 2);
    } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
      setLaunchAngle(gameState.launchAngle + 2);
    } else if (e.key === " ") {
      e.preventDefault();
      ball.launch(gameState.launchAngle);
    } else if (e.key === "r" || e.key === "R") {
      const layout = getAlleyLayout(gameState.width, gameState.height);
      ball.reset(layout);
      pins = createPins(layout);
      gameState.level = 1;
      gameState.score = 0;
      gameState.attempt = 1;
      gameState.timeRemaining = 0;
      gameState.lastRollKnocked = 0;
      gameState.attemptActive = false;
      updateScoreboardUI();
    }
  });

  launchBtn.addEventListener("click", () => {
    ball.launch(gameState.launchAngle);
  });

  resetBtn.addEventListener("click", () => {
    const layout = getAlleyLayout(gameState.width, gameState.height);
    ball.reset(layout);
    pins = createPins(layout);
    gameState.score = 0;
    gameState.attempt = 1;
    gameState.lastRollKnocked = 0;
    gameState.attemptActive = false;
    updateScoreboardUI();
  });

  tutorialSkipBtn.addEventListener("click", () => {
    setTutorialStep(TUTORIAL_STEPS.length);
  });

  replayBtn.addEventListener("click", () => {
    const layout = getAlleyLayout(gameState.width, gameState.height);
    gameState.level = 1;
    gameState.score = 0;
    gameState.attempt = 1;
    gameState.timeRemaining = 0;
    gameState.attemptActive = false;
    pins = createPins(layout);
    ball.reset(layout);
    hideEndScreen();
    updateScoreboardUI();
  });

  retryLevelBtn.addEventListener("click", () => {
    const layout = getAlleyLayout(gameState.width, gameState.height);
    gameState.attempt = 1;
    gameState.timeRemaining = gameState.level >= 2 ? LEVEL_2_TIME_LIMIT : 0;
    gameState.attemptActive = false;
    pins = createPins(layout);
    ball.reset(layout);
    hideEndScreen();
    updateScoreboardUI();
  });

  setLaunchAngle(0);
  setTutorialStep(0);
  updateScoreboardUI();

  gameState.isRunning = true;
  gameState.lastTime = performance.now();
  requestAnimationFrame(gameLoop);
}

init();
