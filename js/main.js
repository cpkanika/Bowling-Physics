/**
 * 2D Bowling Environment: Background, Lane, Boundaries & Pin Area
 */

const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");
const container = document.getElementById("game-container");

const gameState = {
  isRunning: false,
  lastTime: 0,
  width: 0,
  height: 0,
};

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
}

/**
 * Compute responsive layout geometry for the bowling alley.
 * @param {number} width
 * @param {number} height
 */
function getAlleyLayout(width, height) {
  const laneWidth = Math.min(width * 0.34, 340);
  const gutterWidth = Math.max(laneWidth * 0.14, 18);
  const wallWidth = 10;
  const totalAlleyWidth = laneWidth + gutterWidth * 2 + wallWidth * 2;

  const alleyLeft = (width - totalAlleyWidth) / 2;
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

  // Subtle inner gutter rails
  ctx.strokeStyle = "#475569";
  ctx.lineWidth = 2;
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

  // 10-pin triangle (4 rows: 4, 3, 2, 1 from back to front)
  const centerX = laneLeft + laneWidth / 2;
  const pinRadius = Math.max(laneWidth * 0.032, 6);
  const colSpacing = laneWidth * 0.16;
  const rowSpacing = pinDeckHeight * 0.2;
  const backRowY = alleyTop + pinDeckHeight * 0.22;

  for (let row = 0; row < 4; row++) {
    const pinsInRow = 4 - row;
    const y = backRowY + row * rowSpacing;
    const rowWidth = (pinsInRow - 1) * colSpacing;

    for (let col = 0; col < pinsInRow; col++) {
      const x = centerX - rowWidth / 2 + col * colSpacing;

      // Pin shadow
      ctx.fillStyle = "rgba(0, 0, 0, 0.25)";
      ctx.beginPath();
      ctx.arc(x + 2, y + 2, pinRadius, 0, Math.PI * 2);
      ctx.fill();

      // Pin body
      ctx.fillStyle = "#f8fafc";
      ctx.beginPath();
      ctx.arc(x, y, pinRadius, 0, Math.PI * 2);
      ctx.fill();

      // Red neck stripe
      ctx.strokeStyle = "#dc2626";
      ctx.lineWidth = Math.max(pinRadius * 0.28, 2);
      ctx.beginPath();
      ctx.arc(x, y, pinRadius * 0.55, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

/**
 * Update game logic.
 * @param {number} dt - Delta time in seconds since last frame.
 */
function update(dt) {
  void dt;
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
  drawPinArea(layout);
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

  gameState.isRunning = true;
  gameState.lastTime = performance.now();
  requestAnimationFrame(gameLoop);
}

init();
