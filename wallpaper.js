/**
 * Living ASCII Portrait - Cinematic Showcase Engine
 * Features:
 * - Automated sequential showcase: displays portraits one-by-one in an infinite loop
 * - 4 DISTINCT, STUNNING OPENING ANIMATIONS:
 *   1. Park Sunlight       -> Solar Radial Bloom & Burning Embers (Concentric sunburst from faces)
 *   2. Cozy Close-up        -> Matrix Cascade Rain Stream (Top-down glowing digital rain reassembly)
 *   3. Grace & Glow         -> Chandelier Light Spiral (Top sconce light cone & inward constellation spiral)
 *   4. Golden Hour Ride     -> Kinetic Velocity Sweep (Horizontal speedline dissolve & window gleam)
 * - Full visibility guarantee: comfortable padding ensuring every head, body, hand & hem is visible
 * - Clean UI: bottom navigation removed completely; sleek minimal auto-fading title banner at top
 * - Dual independent living eyes with natural blinks & cursor gaze tracking
 * - Sinusoidal hair & braid physics reacting to wind drafts and cursor motion
 * - Spring-damper displacement physics & glowing ripple waves
 * - 60 FPS hardware-accelerated Canvas2D with secondary high-performance glow layer
 */
(() => {
  'use strict';

  const ROOT_DATA = window.PORTRAIT_DATA;
  if (!ROOT_DATA) {
    console.error('Portrait data missing from window.PORTRAIT_DATA');
    return;
  }

  const PORTRAITS = Array.isArray(ROOT_DATA.portraits) && ROOT_DATA.portraits.length > 0
    ? ROOT_DATA.portraits
    : [ROOT_DATA];

  let currentPortraitIndex = 0;

  // Region IDs
  const R_WOMAN_HAIR  = 1;
  const R_WOMAN_FACE  = 2;
  const R_WOMAN_EYES  = 3;
  const R_MAN_FACE    = 4;
  const R_MAN_EYES    = 5;
  const R_MAN_HAIR    = 6;
  const R_MAN_BODY    = 7;
  const R_WOMAN_BODY  = 8;
  const R_BG          = 9;
  const R_ACCENT      = 10;

  let COLS = PORTRAITS[0].cols || 144;
  let ROWS = PORTRAITS[0].rows || 144;
  const RAMP = PORTRAITS[0].ramp || ' .,:;-~=+*!?#%@08&$';
  const RAMP_LEN = RAMP.length;

  // Active portrait state
  let SRC_W = 576;
  let SRC_H = 1024;
  let CELL_W = SRC_W / COLS;
  let CELL_H = SRC_H / ROWS;
  let MAN_FC_X = 0;
  let MAN_FC_Y = 0;
  let WOMAN_FC_X = 0;
  let WOMAN_FC_Y = 0;
  let CENTER_X = 0;
  let CENTER_Y = 0;
  let ACTIVE_ANIM_TYPE = 'bloom';

  // Showcase Timeline Timings (Seconds per portrait cycle)
  const SHOWCASE_CYCLE_DUR = 14.0;
  const PHASE_OPEN_END     = 4.2;  // 0.0s - 4.2s: Distinct opening animation
  const PHASE_HOLD_END     = 7.8;  // 4.2s - 7.8s: Living presence & full appreciation
  const PHASE_ZOOM_IN_END  = 10.6; // 7.8s - 10.6s: Cinematic zoom onto smiling faces
  const PHASE_ZOOM_OUT_END = 12.6; // 10.6s - 12.6s: Smooth return to full framing
  const PHASE_DISSOLVE_END = 14.0; // 12.6s - 14.0s: Particle dissolve into next portrait

  // Canvas setup
  const canvas = document.getElementById('wallpaper');
  const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });

  // Secondary bloom/glow canvas (1/3 res for high performance)
  const glowCanvas = document.createElement('canvas');
  const glowCtx = glowCanvas.getContext('2d', { alpha: true });

  // Title Banner Elements
  const titleBox   = document.getElementById('showcase-banner');
  const titleIdx   = document.getElementById('showcase-index');
  const titleName  = document.getElementById('showcase-title');
  const titleAnim  = document.getElementById('showcase-anim');
  const pauseBadge = document.getElementById('pause-badge');
  const modeBadge  = document.getElementById('mode-badge');

  // Exact High-Definition Source Photographs
  const PORTRAIT_SRCS = [
    'assets/couple_1_park.jpg',
    'assets/couple_2_closeup.jpg',
    'assets/couple_3_standing.jpg',
    'assets/couple_4_train.jpg'
  ];
  const portraitImgs = PORTRAIT_SRCS.map((src) => {
    const img = new Image();
    img.src = src;
    return img;
  });

  // View Mode: 'photo' (100% Exact HD Photograph) or 'ascii' (Cyber Matrix ASCII)
  let viewMode = 'photo';
  function updateModeBadge() {
    if (modeBadge) {
      modeBadge.textContent = viewMode === 'photo' ? '🖼️ HD Photo' : '👾 ASCII Code';
    }
  }
  function toggleViewMode() {
    viewMode = viewMode === 'photo' ? 'ascii' : 'photo';
    updateModeBadge();
  }
  if (modeBadge) {
    modeBadge.addEventListener('click', toggleViewMode);
  }

  // Trailing cursor stardust sparkles
  const trailingSparks = [];
  const MAX_SPARKS = 45;

  // Math Helpers
  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function smoothstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function smootherstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  function hash01(a, b = 0) {
    const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123;
    return s - Math.floor(s);
  }

  // Pre-allocated cell storage (up to 25,000 cells)
  const MAX_CELLS = 25000;
  let currentN = 0;

  const cellCol     = new Uint8Array(MAX_CELLS);
  const cellRow     = new Uint8Array(MAX_CELLS);
  const cellRampIdx = new Uint8Array(MAX_CELLS);
  const cellLum     = new Uint8Array(MAX_CELLS);
  const cellRegion  = new Uint8Array(MAX_CELLS);
  const baseR       = new Uint8Array(MAX_CELLS);
  const baseG       = new Uint8Array(MAX_CELLS);
  const baseB       = new Uint8Array(MAX_CELLS);
  const cellHairW   = new Float32Array(MAX_CELLS);
  const cellDelay   = new Float32Array(MAX_CELLS);
  const seedA       = new Float32Array(MAX_CELLS);
  const seedB       = new Float32Array(MAX_CELLS);

  // Dynamic spring-damper cursor displacement per cell
  const curOffX     = new Float32Array(MAX_CELLS);
  const curOffY     = new Float32Array(MAX_CELLS);
  const curVelX     = new Float32Array(MAX_CELLS);
  const curVelY     = new Float32Array(MAX_CELLS);

  const occupiedGrid = new Uint8Array(200 * 200);

  // =========================================================================
  // CAMERA & RESPONSIVE VIEWPORT SYSTEM (100% Full Visibility Guarantee)
  // =========================================================================
  let vw = window.innerWidth;
  let vh = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  const camera = {
    scale: 1,
    offsetX: 0,
    offsetY: 0,
    baseScale: 1,
    targetScale: 1.65,
    zoomProgress: 0,
    manualZoomOverride: null,

    resize() {
      vw = window.innerWidth;
      vh = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.round(vw * dpr);
      canvas.height = Math.round(vh * dpr);
      canvas.style.width = vw + 'px';
      canvas.style.height = vh + 'px';

      glowCanvas.width = Math.max(1, Math.round(vw * 0.35));
      glowCanvas.height = Math.max(1, Math.round(vh * 0.35));

      // Keep generous padding so EVERY part (heads, bodies, hands, feet) is 100% visible
      const pad = 0.88;
      const sH = (vh * pad) / SRC_H;
      const sW = (vw * pad) / SRC_W;
      this.baseScale = Math.min(sH, sW);
      this.targetScale = this.baseScale * 1.08;
    },

    update(elapsed) {
      let zp = 0;
      if (this.manualZoomOverride !== null) {
        zp = this.manualZoomOverride;
      } else {
        // Automatic showcase zoom cycle
        if (elapsed >= PHASE_HOLD_END && elapsed < PHASE_ZOOM_IN_END) {
          zp = smootherstep(PHASE_HOLD_END, PHASE_ZOOM_IN_END, elapsed);
        } else if (elapsed >= PHASE_ZOOM_IN_END && elapsed < PHASE_ZOOM_OUT_END) {
          zp = 1.0 - smootherstep(PHASE_ZOOM_IN_END, PHASE_ZOOM_OUT_END, elapsed);
        } else {
          zp = 0;
        }
      }
      this.zoomProgress = zp;

      // Subtle living breathing pan & zoom drift
      const breathZoom = Math.sin(elapsed * 0.75) * 0.012;
      const breathPanX = Math.sin(elapsed * 0.45) * 2.8;
      const breathPanY = Math.cos(elapsed * 0.55) * 2.0;

      const curScale = (this.baseScale + (this.targetScale - this.baseScale) * zp) * (1 + breathZoom);

      // Base framing: perfectly centered on the entire couple
      const baseFocusX = SRC_W * 0.5;
      const baseFocusY = SRC_H * 0.50;

      // Zoom focus: centered directly on their smiling faces
      const zoomFocusX = CENTER_X + breathPanX;
      const zoomFocusY = CENTER_Y + 10 + breathPanY;

      const curFocusX = baseFocusX + (zoomFocusX - baseFocusX) * zp;
      const curFocusY = baseFocusY + (zoomFocusY - baseFocusY) * zp;

      this.scale = curScale;
      this.offsetX = vw * 0.5 - curFocusX * curScale;
      this.offsetY = vh * 0.5 - curFocusY * curScale;
    },

    screenToPortraitX(sx) {
      return (sx - this.offsetX) / this.scale;
    },

    screenToPortraitY(sy) {
      return (sy - this.offsetY) / this.scale;
    }
  };

  // =========================================================================
  // BACKDROP MATRIX GRID (Cool Slate Ambient Characters)
  // =========================================================================
  const BG_GLYPHS = ['.', ':', ';', '+', '~', 'x', '1', '0', '*', '-'];
  const backdrop = {
    draw(ctx, scale, offX, offY, elapsed) {
      if (elapsed < 0.3) return;
      const fade = smoothstep(0.3, 2.0, elapsed);

      const cellW = CELL_W * scale;
      const cellH = CELL_H * scale;
      const bgW = cellW * 2.2;
      const bgH = cellH * 2.0;

      const colsCount = Math.ceil(vw / bgW) + 2;
      const rowsCount = Math.ceil(vh / bgH) + 2;

      const fontSize = Math.max(7, bgH * 0.72);
      ctx.font = `400 ${fontSize.toFixed(1)}px "SF Mono", "Menlo", "Consolas", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (let r = 0; r < rowsCount; r++) {
        for (let c = 0; c < colsCount; c++) {
          const bx = c * bgW;
          const by = r * bgH;

          const pc = Math.floor((bx - offX) / cellW);
          const pr = Math.floor((by - offY) / cellH);

          let isOccupied = false;
          if (pr >= -1 && pr <= ROWS && pc >= -1 && pc <= COLS) {
            for (let dr = -1; dr <= 1; dr++) {
              for (let dc = -1; dc <= 1; dc++) {
                const tr = pr + dr;
                const tc = pc + dc;
                if (tr >= 0 && tr < ROWS && tc >= 0 && tc < COLS) {
                  if (occupiedGrid[tr * COLS + tc]) {
                    isOccupied = true;
                    break;
                  }
                }
              }
              if (isOccupied) break;
            }
          }

          if (isOccupied) continue;

          const glyph = BG_GLYPHS[(r * 7 + c * 13) % BG_GLYPHS.length];
          const shimmer = 0.5 + 0.5 * Math.sin(c * 0.35 + r * 0.42 + elapsed * 1.6);
          const alpha = (0.11 + 0.07 * shimmer) * fade;

          const cr = Math.round(24 * alpha + 10);
          const cg = Math.round(40 * alpha + 16);
          const cb = Math.round(70 * alpha + 26);

          ctx.fillStyle = `rgb(${cr},${cg},${cb})`;
          ctx.fillText(glyph, bx, by);
        }
      }
    }
  };

  // =========================================================================
  // DUAL LIVING EYE SYSTEM (Man & Woman)
  // =========================================================================
  function createEyeSubsystem(initialBlinkDelay) {
    return {
      blink: 0,
      blinkState: 'idle',
      blinkTimer: 0,
      nextBlinkIn: initialBlinkDelay,
      doubleBlinkPending: false,

      gazeX: 0,
      gazeY: 0,
      targetGazeX: 0,
      targetGazeY: 0,
      saccadeTimer: 2.0,

      reset(delay) {
        this.blink = 0;
        this.blinkState = 'idle';
        this.blinkTimer = 0;
        this.nextBlinkIn = delay;
        this.doubleBlinkPending = false;
        this.gazeX = 0;
        this.gazeY = 0;
        this.targetGazeX = 0;
        this.targetGazeY = 0;
      },

      update(dt, elapsed, cursor, faceX, faceY) {
        if (elapsed > 2.6) {
          if (this.blinkState === 'idle') {
            this.nextBlinkIn -= dt;
            if (this.nextBlinkIn <= 0) {
              this.blinkState = 'closing';
              this.blinkTimer = 0;
            }
          } else if (this.blinkState === 'closing') {
            const closeDur = 0.075;
            this.blinkTimer += dt;
            const p = clamp(this.blinkTimer / closeDur, 0, 1);
            this.blink = p * p * (2.2 - 1.2 * p);
            if (p >= 1) {
              this.blink = 1;
              this.blinkState = 'hold';
              this.blinkTimer = 0;
            }
          } else if (this.blinkState === 'hold') {
            const holdDur = 0.038;
            this.blinkTimer += dt;
            this.blink = 1;
            if (this.blinkTimer >= holdDur) {
              this.blinkState = 'opening';
              this.blinkTimer = 0;
            }
          } else if (this.blinkState === 'opening') {
            const openDur = 0.14;
            this.blinkTimer += dt;
            const p = clamp(this.blinkTimer / openDur, 0, 1);
            const inv = 1 - p;
            this.blink = inv * inv * inv;
            if (p >= 1) {
              this.blink = 0;
              this.blinkState = 'idle';
              if (this.doubleBlinkPending) {
                this.doubleBlinkPending = false;
                this.nextBlinkIn = 0.18 + Math.random() * 0.12;
              } else {
                this.nextBlinkIn = 2.8 + Math.random() * 3.6;
                this.doubleBlinkPending = Math.random() < 0.2;
              }
            }
          }
        }

        // Cursor gaze tracking
        if (cursor.active) {
          const dx = (cursor.px - faceX) / 380;
          const dy = (cursor.py - faceY) / 300;
          this.targetGazeX = clamp(dx, -0.32, 0.32);
          this.targetGazeY = clamp(dy, -0.22, 0.22);
        } else {
          this.saccadeTimer -= dt;
          if (this.saccadeTimer <= 0) {
            this.saccadeTimer = 1.5 + Math.random() * 2.2;
            this.targetGazeX = (Math.random() - 0.5) * 0.2;
            this.targetGazeY = (Math.random() - 0.5) * 0.12;
          }
        }

        const gazeDamp = 1 - Math.exp(-dt * 8.5);
        this.gazeX += (this.targetGazeX - this.gazeX) * gazeDamp;
        this.gazeY += (this.targetGazeY - this.gazeY) * gazeDamp;
      }
    };
  }

  const manEyes   = createEyeSubsystem(3.8);
  const womanEyes = createEyeSubsystem(4.6);

  // =========================================================================
  // HAIR & BREEZE SYSTEM
  // =========================================================================
  function computeWindState(t) {
    const gust = 0.75 + 0.25 * Math.sin(t * 0.42) + 0.15 * Math.sin(t * 0.77 + 1.2);
    const crossDraft = Math.sin(t * 0.35 + 0.5) * 0.5 + Math.cos(t * 0.6) * 0.28;
    return { gust, crossDraft };
  }

  // =========================================================================
  // INTERACTIVE CURSOR & RIPPLE DYNAMICS
  // =========================================================================
  const MAX_RIPPLES = 8;
  const ripples = [];

  const cursor = {
    sx: -9999,
    sy: -9999,
    px: -9999,
    py: -9999,
    prevPx: -9999,
    prevPy: -9999,
    vx: 0,
    vy: 0,
    speed: 0,
    active: false,
    rippleCooldown: 0,

    onMove(clientX, clientY) {
      this.sx = clientX;
      this.sy = clientY;
      this.active = true;
    },

    onLeave() {
      this.active = false;
      this.vx = 0;
      this.vy = 0;
      this.speed = 0;
    },

    update(dt) {
      this.rippleCooldown = Math.max(0, this.rippleCooldown - dt);

      if (this.active) {
        const nPx = camera.screenToPortraitX(this.sx);
        const nPy = camera.screenToPortraitY(this.sy);
        if (this.prevPx < -5000) {
          this.prevPx = nPx;
          this.prevPy = nPy;
        }
        const rawVx = (nPx - this.prevPx) / Math.max(dt, 0.008);
        const rawVy = (nPy - this.prevPy) / Math.max(dt, 0.008);
        const damp = 1 - Math.exp(-dt * 12);
        this.vx += (clamp(rawVx, -800, 800) - this.vx) * damp;
        this.vy += (clamp(rawVy, -800, 800) - this.vy) * damp;
        this.speed = Math.hypot(this.vx, this.vy);
        this.px = nPx;
        this.py = nPy;
        this.prevPx = nPx;
        this.prevPy = nPy;

        if (this.speed > 60 && this.rippleCooldown <= 0) {
          if (ripples.length >= MAX_RIPPLES) ripples.shift();
          ripples.push({
            x: nPx,
            y: nPy,
            radius: 8,
            maxRadius: 85 + Math.min(80, this.speed * 0.15),
            strength: Math.min(1.0, 0.35 + this.speed / 450),
            age: 0,
            life: 0.9,
          });
          this.rippleCooldown = 0.12;
        }
      } else {
        const decay = Math.exp(-dt * 6.5);
        this.vx *= decay;
        this.vy *= decay;
        this.speed *= decay;
        this.prevPx = -9999;
        this.prevPy = -9999;
      }

      for (let r = ripples.length - 1; r >= 0; r--) {
        const rp = ripples[r];
        rp.age += dt;
        const p = rp.age / rp.life;
        if (p >= 1) {
          ripples.splice(r, 1);
        } else {
          rp.radius = 8 + (rp.maxRadius - 8) * (1 - (1 - p) * (1 - p));
        }
      }
    }
  };

  // =========================================================================
  // SHOWCASE SEQUENCE CONTROLLER
  // =========================================================================
  let startTime = performance.now();
  let lastTime = startTime;
  let manualElapsed = null;
  let isPaused = false;
  let pauseTime = 0;

  function loadPortrait(index, isSwitch = false) {
    if (index < 0 || index >= PORTRAITS.length) return;
    currentPortraitIndex = index;
    const p = PORTRAITS[index];

    COLS = p.cols || 144;
    ROWS = p.rows || 144;
    SRC_W = p.srcW || 576;
    SRC_H = p.srcH || 1024;
    CELL_W = SRC_W / COLS;
    CELL_H = SRC_H / ROWS;

    ACTIVE_ANIM_TYPE = p.animType || 'bloom';

    MAN_FC_X = (p.manFace ? p.manFace.cx : 0.45) * SRC_W;
    MAN_FC_Y = (p.manFace ? p.manFace.cy : 0.30) * SRC_H;
    WOMAN_FC_X = (p.womanFace ? p.womanFace.cx : 0.55) * SRC_W;
    WOMAN_FC_Y = (p.womanFace ? p.womanFace.cy : 0.35) * SRC_H;
    CENTER_X = (p.center ? p.center[0] : 0.5) * SRC_W;
    CENTER_Y = (p.center ? p.center[1] : 0.32) * SRC_H;

    const rawCells = p.cells;
    currentN = Math.min(rawCells.length, MAX_CELLS);

    occupiedGrid.fill(0);
    curOffX.fill(0);
    curOffY.fill(0);
    curVelX.fill(0);
    curVelY.fill(0);

    for (let i = 0; i < currentN; i++) {
      const c = rawCells[i];
      const col   = c[0];
      const row   = c[1];
      const idx   = c[2];
      const lum   = c[3];
      const reg   = c[4];
      const rVal  = c[5];
      const gVal  = c[6];
      const bVal  = c[7];
      const hw    = c[8] / 100.0;
      const delay = c[9];

      cellCol[i]     = col;
      cellRow[i]     = row;
      cellRampIdx[i] = idx;
      cellLum[i]     = lum;
      cellRegion[i]  = reg;
      baseR[i]       = rVal;
      baseG[i]       = gVal;
      baseB[i]       = bVal;
      cellHairW[i]   = hw;
      cellDelay[i]   = delay;

      occupiedGrid[row * COLS + col] = 1;

      seedA[i] = hash01(col * 3.1 + row * 7.7 + i * 1.3 + index * 17.1);
      seedB[i] = hash01(row * 5.3 + col * 11.9 + i * 2.7 + index * 23.3);
    }

    camera.resize();
    manEyes.reset(3.5);
    womanEyes.reset(4.2);

    if (isSwitch) {
      manualElapsed = null;
      startTime = performance.now();
      lastTime = startTime;

      // Spawn initial shockwave from the portrait center
      if (ripples.length >= MAX_RIPPLES) ripples.shift();
      ripples.push({
        x: CENTER_X,
        y: CENTER_Y,
        radius: 4,
        maxRadius: 180,
        strength: 1.3,
        age: 0,
        life: 1.2,
      });
    }

    // Update banner text
    if (titleIdx) titleIdx.textContent = `0${index + 1} / 0${PORTRAITS.length}`;
    if (titleName) titleName.textContent = p.title || `Portrait ${index + 1}`;
    if (titleAnim) titleAnim.textContent = p.animName || 'Cinematic Reveal';
  }

  // =========================================================================
  // SISTER DEDICATION MESSAGE CONTROLLER
  // =========================================================================
  let isShowingSisterMessage = false;
  const sisterModal      = document.getElementById('sister-modal');
  const sisterCloseBtn   = document.getElementById('sister-close-btn');
  const btnReplayShowcase= document.getElementById('btn-replay-showcase');
  const btnEditSisterMsg = document.getElementById('btn-edit-sister-msg');
  const editBtnText      = document.getElementById('edit-btn-text');
  const sisterCard       = document.querySelector('.sister-card');
  const sisterTitleEl    = document.getElementById('sister-title');
  const sisterMsgEl      = document.getElementById('sister-message');
  const sisterSignoffEl  = document.getElementById('sister-signoff');

  // Load saved personalized message from localStorage
  try {
    const savedMsg = localStorage.getItem('sister_dedication_data');
    if (savedMsg) {
      const parsed = JSON.parse(savedMsg);
      if (parsed.title) sisterTitleEl.textContent = parsed.title;
      if (parsed.message) sisterMsgEl.textContent = parsed.message;
      if (parsed.signoff) sisterSignoffEl.textContent = parsed.signoff;
    }
  } catch (err) {
    console.warn('Could not read saved sister message', err);
  }

  function showSisterMessage() {
    isShowingSisterMessage = true;
    if (sisterModal) {
      sisterModal.style.display = 'flex';
      requestAnimationFrame(() => {
        sisterModal.classList.add('active');
      });
    }

    // Festive radiant shockwave
    if (ripples.length >= MAX_RIPPLES) ripples.shift();
    ripples.push({
      x: CENTER_X,
      y: CENTER_Y,
      radius: 10,
      maxRadius: 280,
      strength: 1.4,
      age: 0,
      life: 2.2,
    });
  }

  function hideSisterMessage() {
    isShowingSisterMessage = false;
    if (sisterModal) {
      sisterModal.classList.remove('active');
      setTimeout(() => {
        if (!isShowingSisterMessage) sisterModal.style.display = 'none';
      }, 700);
    }
  }

  function toggleSisterMessage() {
    if (isShowingSisterMessage) {
      hideSisterMessage();
      if (currentPortraitIndex >= PORTRAITS.length - 1) {
        loadPortrait(0, true);
      }
    } else {
      showSisterMessage();
    }
  }

  if (sisterCloseBtn) {
    sisterCloseBtn.addEventListener('click', () => {
      hideSisterMessage();
      loadPortrait(0, true);
    });
  }

  if (btnReplayShowcase) {
    btnReplayShowcase.addEventListener('click', () => {
      hideSisterMessage();
      loadPortrait(0, true);
    });
  }

  let isEditingSisterMsg = false;
  if (btnEditSisterMsg) {
    btnEditSisterMsg.addEventListener('click', () => {
      isEditingSisterMsg = !isEditingSisterMsg;
      if (isEditingSisterMsg) {
        if (sisterCard) sisterCard.classList.add('editing-mode');
        if (sisterTitleEl) sisterTitleEl.setAttribute('contenteditable', 'true');
        if (sisterMsgEl) sisterMsgEl.setAttribute('contenteditable', 'true');
        if (sisterSignoffEl) sisterSignoffEl.setAttribute('contenteditable', 'true');
        if (editBtnText) editBtnText.textContent = 'Save Message';
        if (sisterTitleEl) sisterTitleEl.focus();
      } else {
        if (sisterCard) sisterCard.classList.remove('editing-mode');
        if (sisterTitleEl) sisterTitleEl.removeAttribute('contenteditable');
        if (sisterMsgEl) sisterMsgEl.removeAttribute('contenteditable');
        if (sisterSignoffEl) sisterSignoffEl.removeAttribute('contenteditable');
        if (editBtnText) editBtnText.textContent = 'Personalize';

        try {
          const dataToSave = {
            title: sisterTitleEl ? sisterTitleEl.textContent.trim() : '',
            message: sisterMsgEl ? sisterMsgEl.textContent.trim() : '',
            signoff: sisterSignoffEl ? sisterSignoffEl.textContent.trim() : ''
          };
          localStorage.setItem('sister_dedication_data', JSON.stringify(dataToSave));
        } catch (err) {
          console.warn('Could not save sister message', err);
        }
      }
    });
  }

  // Floating celebration hearts when sister message is shown
  const HEARTS_COUNT = 30;
  const floatingHearts = [];
  for (let h = 0; h < HEARTS_COUNT; h++) {
    floatingHearts.push({
      x: Math.random() * 576,
      y: Math.random() * 1024,
      vy: 22 + Math.random() * 32,
      swayPhase: Math.random() * Math.PI * 2,
      swaySpeed: 1.2 + Math.random() * 1.5,
      char: ['♥', '❤', '✨', '✦', '★'][Math.floor(Math.random() * 5)],
      size: 11 + Math.random() * 12,
      opacity: 0.2 + Math.random() * 0.45,
      color: Math.random() > 0.4 ? 'rgba(244, 114, 182,' : 'rgba(251, 191, 36,'
    });
  }

  function advanceShowcase() {
    if (currentPortraitIndex >= PORTRAITS.length - 1) {
      // Completed full video showcase: reveal dedicated sister message!
      showSisterMessage();
      return;
    }
    const nextIdx = (currentPortraitIndex + 1) % PORTRAITS.length;
    loadPortrait(nextIdx, true);
  }

  function prevShowcase() {
    const prevIdx = (currentPortraitIndex - 1 + PORTRAITS.length) % PORTRAITS.length;
    loadPortrait(prevIdx, true);
  }

  // Pointer & Window Events
  window.addEventListener('pointermove', (e) => cursor.onMove(e.clientX, e.clientY), { passive: true });
  window.addEventListener('pointerdown', (e) => {
    cursor.onMove(e.clientX, e.clientY);
    if (ripples.length >= MAX_RIPPLES) ripples.shift();
    ripples.push({
      x: camera.screenToPortraitX(e.clientX),
      y: camera.screenToPortraitY(e.clientY),
      radius: 6,
      maxRadius: 150,
      strength: 1.1,
      age: 0,
      life: 1.1,
    });
  }, { passive: true });
  window.addEventListener('pointerleave', () => cursor.onLeave(), { passive: true });
  window.addEventListener('blur', () => cursor.onLeave(), { passive: true });

  // Keyboard Shortcuts
  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;

    if (e.code === 'Digit1' || e.code === 'Numpad1') {
      loadPortrait(0, true);
    } else if (e.code === 'Digit2' || e.code === 'Numpad2') {
      loadPortrait(1, true);
    } else if (e.code === 'Digit3' || e.code === 'Numpad3') {
      loadPortrait(2, true);
    } else if (e.code === 'Digit4' || e.code === 'Numpad4') {
      loadPortrait(3, true);
    } else if (e.code === 'ArrowLeft') {
      prevShowcase();
    } else if (e.code === 'ArrowRight') {
      advanceShowcase();
    } else if (e.code === 'KeyR') {
      startTime = performance.now();
      manualElapsed = null;
      if (ripples.length >= MAX_RIPPLES) ripples.shift();
      ripples.push({
        x: CENTER_X,
        y: CENTER_Y,
        radius: 6,
        maxRadius: 180,
        strength: 1.2,
        age: 0,
        life: 1.0,
      });
    } else if (e.code === 'KeyZ') {
      camera.manualZoomOverride = camera.manualZoomOverride === 1.0 ? 0.0 : 1.0;
    } else if (e.code === 'Space') {
      e.preventDefault();
      isPaused = !isPaused;
      if (pauseBadge) pauseBadge.style.display = isPaused ? 'block' : 'none';
      if (isPaused) {
        pauseTime = performance.now();
      } else {
        startTime += (performance.now() - pauseTime);
      }
    } else if (e.code === 'KeyM') {
      toggleSisterMessage();
    } else if (e.code === 'KeyA') {
      toggleViewMode();
    } else if (e.code === 'Escape' && isShowingSisterMessage) {
      hideSisterMessage();
      if (currentPortraitIndex >= PORTRAITS.length - 1) {
        loadPortrait(0, true);
      }
    }
  });

  // =========================================================================
  // MAIN SIMULATION & RENDER LOOP (60 FPS)
  // =========================================================================
  window.addEventListener('resize', () => camera.resize());

  const MAX_GLOW = 2800;
  const glowChar  = new Uint8Array(MAX_GLOW);
  const glowX     = new Float32Array(MAX_GLOW);
  const glowY     = new Float32Array(MAX_GLOW);
  const glowR     = new Uint8Array(MAX_GLOW);
  const glowG     = new Uint8Array(MAX_GLOW);
  const glowB     = new Uint8Array(MAX_GLOW);
  const glowAlpha = new Float32Array(MAX_GLOW);
  let glowCount = 0;

  function renderFrame(now) {
    if (!isPaused) {
      const rawDt = (now - lastTime) * 0.001;
      const dt = clamp(rawDt, 0.001, 0.05);
      lastTime = now;

      let elapsed = manualElapsed !== null ? manualElapsed : (now - startTime) * 0.001;

      // AUTOMATIC SHOWCASE SEQUENCE PROGRESSION
      if (manualElapsed === null && elapsed >= SHOWCASE_CYCLE_DUR) {
        if (!isShowingSisterMessage) {
          advanceShowcase();
          elapsed = 0;
        }
      }

      if (isShowingSisterMessage) {
        elapsed = 6.0; // Hold living appreciation state while message is displayed
      }

      // Banner Auto-Fade: Visible during 0.0s - 3.4s, then dissolves away
      if (titleBox) {
        if (elapsed < 3.4) {
          titleBox.classList.add('visible');
          titleBox.classList.remove('hidden');
        } else {
          titleBox.classList.remove('visible');
          titleBox.classList.add('hidden');
        }
      }

      camera.update(elapsed);
      cursor.update(dt);

      manEyes.update(dt, elapsed, cursor, MAN_FC_X, MAN_FC_Y);
      womanEyes.update(dt, elapsed, cursor, WOMAN_FC_X, WOMAN_FC_Y);

      const wind = computeWindState(elapsed);
      const hairFlowStrength = smoothstep(0.4, 4.2, elapsed);

      // Living breathing drift
      const liveRamp = smoothstep(3.0, 5.0, elapsed);
      const breathPhase = elapsed * 1.15;
      const bodyBreathY = Math.sin(breathPhase) * 0.65 * liveRamp;
      const headBreathY = Math.sin(breathPhase - 0.4) * 0.35 * liveRamp;
      const headBreathX = Math.sin(elapsed * 0.4) * 0.18 * liveRamp;

      glowCount = 0;

      const scale = camera.scale;
      const offX = camera.offsetX;
      const offY = camera.offsetY;
      const curRadius = 90;
      const curRadiusSq = curRadius * curRadius;
      const springK = 30.0;
      const damping = Math.exp(-dt * 8.0);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#05070c';
      ctx.fillRect(0, 0, vw, vh);

      // Pass 1: Backdrop matrix grid
      backdrop.draw(ctx, scale, offX, offY, elapsed);

      if (viewMode === 'photo') {
        const activeImg = portraitImgs[currentPortraitIndex];
        if (activeImg && activeImg.complete && activeImg.naturalWidth > 0) {
          const drawX = offX;
          const drawY = offY;
          const drawW = SRC_W * scale;
          const drawH = SRC_H * scale;

          const isDissolving = elapsed > PHASE_ZOOM_OUT_END;
          const dissolveP = isDissolving ? clamp((elapsed - PHASE_ZOOM_OUT_END) / (PHASE_DISSOLVE_END - PHASE_ZOOM_OUT_END), 0, 1) : 0;
          const photoAlpha = isDissolving ? (1.0 - dissolveP) : 1.0;

          // Opening reveal progression (0.0s - 3.4s)
          const openProg = clamp(elapsed / 3.4, 0, 1.0);

          ctx.save();
          if (openProg < 1.0) {
            if (ACTIVE_ANIM_TYPE === 'bloom') {
              // 1. Solar Radial Bloom (Park Sunlight)
              const easeProg = smoothstep(0, 1, openProg);
              const maxR = Math.hypot(drawW, drawH) * 0.85;
              const curR = easeProg * maxR;
              const fX = offX + (MAN_FC_X + WOMAN_FC_X) * 0.5 * scale;
              const fY = offY + (MAN_FC_Y + WOMAN_FC_Y) * 0.5 * scale;

              ctx.beginPath();
              ctx.arc(fX, fY, curR, 0, Math.PI * 2);
              ctx.clip();
              ctx.globalAlpha = photoAlpha;
              ctx.drawImage(activeImg, drawX, drawY, drawW, drawH);
              ctx.restore();

              // Glowing solar burning rim
              if (openProg < 0.95) {
                ctx.save();
                ctx.strokeStyle = `rgba(251, 191, 36, ${(1 - openProg).toFixed(2)})`;
                ctx.lineWidth = 4 * dpr;
                ctx.beginPath();
                ctx.arc(fX, fY, curR, 0, Math.PI * 2);
                ctx.stroke();

                for (let e = 0; e < 24; e++) {
                  const ang = (e / 24) * Math.PI * 2 + elapsed * 2.5;
                  const er = curR + (Math.sin(e * 7 + elapsed * 8) * 12);
                  const ex = fX + Math.cos(ang) * er;
                  const ey = fY + Math.sin(ang) * er;
                  ctx.fillStyle = e % 2 === 0 ? '#fde047' : '#fb923c';
                  ctx.beginPath();
                  ctx.arc(ex, ey, 2.5, 0, Math.PI * 2);
                  ctx.fill();
                }
                ctx.restore();
              }
            } else if (ACTIVE_ANIM_TYPE === 'matrix') {
              // 2. Matrix Cascade Cyber Stream (Cozy Close-up)
              const easeProg = smoothstep(0, 1, openProg);
              const wipeH = easeProg * (drawH + 40);

              ctx.beginPath();
              ctx.rect(drawX, drawY, drawW, wipeH);
              ctx.clip();
              ctx.globalAlpha = photoAlpha;
              ctx.drawImage(activeImg, drawX, drawY, drawW, drawH);
              ctx.restore();

              if (openProg < 0.95) {
                ctx.save();
                const frontY = drawY + wipeH;
                const grad = ctx.createLinearGradient(0, frontY - 25, 0, frontY + 5);
                grad.addColorStop(0, 'rgba(56, 189, 248, 0)');
                grad.addColorStop(0.8, 'rgba(52, 211, 153, 0.7)');
                grad.addColorStop(1, 'rgba(255, 255, 255, 0.9)');
                ctx.fillStyle = grad;
                ctx.fillRect(drawX, frontY - 15, drawW, 16);

                ctx.font = '600 12px monospace';
                ctx.fillStyle = '#34d399';
                for (let mx = drawX + 12; mx < drawX + drawW; mx += 26) {
                  const rChar = ['0', '1', '$', '#', '@'][Math.floor(Math.sin(mx + elapsed * 10) * 2 + 2)];
                  ctx.fillText(rChar, mx, frontY + (Math.sin(mx * 5 + elapsed * 15) * 18));
                }
                ctx.restore();
              }
            } else if (ACTIVE_ANIM_TYPE === 'spiral') {
              // 3. Constellation Spiral Convergence (Grace & Glow)
              const easeProg = smoothstep(0, 1, openProg);
              const maxR = Math.hypot(drawW, drawH) * 0.9;
              const curR = easeProg * maxR;
              const sX = offX + drawW * 0.5;
              const sY = offY + drawH * 0.45;

              ctx.beginPath();
              ctx.arc(sX, sY, curR, 0, Math.PI * 2);
              ctx.clip();
              ctx.globalAlpha = photoAlpha;
              ctx.drawImage(activeImg, drawX, drawY, drawW, drawH);
              ctx.restore();

              if (openProg < 0.95) {
                ctx.save();
                for (let s = 0; s < 30; s++) {
                  const theta = s * 0.55 + elapsed * 3.5;
                  const rad = (1 - easeProg) * 150 + (s / 30) * curR;
                  const sx = sX + Math.cos(theta) * rad;
                  const sy = sY + Math.sin(theta) * rad;
                  ctx.fillStyle = s % 3 === 0 ? '#fbcfe8' : '#fef08a';
                  ctx.font = '600 13px sans-serif';
                  ctx.fillText('✦', sx, sy);
                }
                ctx.restore();
              }
            } else if (ACTIVE_ANIM_TYPE === 'velocity') {
              // 4. Kinetic Velocity Sweep (Golden Hour Ride)
              const easeProg = smoothstep(0, 1, openProg);
              const wipeW = easeProg * (drawW + 40);

              ctx.beginPath();
              ctx.rect(drawX, drawY, wipeW, drawH);
              ctx.clip();
              ctx.globalAlpha = photoAlpha;
              ctx.drawImage(activeImg, drawX, drawY, drawW, drawH);
              ctx.restore();

              if (openProg < 0.95) {
                ctx.save();
                const frontX = drawX + wipeW;
                const grad = ctx.createLinearGradient(frontX - 35, 0, frontX + 10, 0);
                grad.addColorStop(0, 'rgba(251, 191, 36, 0)');
                grad.addColorStop(0.7, 'rgba(244, 114, 182, 0.6)');
                grad.addColorStop(1, 'rgba(255, 255, 255, 0.95)');
                ctx.fillStyle = grad;
                ctx.fillRect(frontX - 25, drawY, 28, drawH);
                ctx.restore();
              }
            }
          } else {
            // Full pristine, razor-sharp high-definition original photo
            ctx.globalAlpha = photoAlpha;
            ctx.drawImage(activeImg, drawX, drawY, drawW, drawH);
            ctx.restore();
          }

          // Trailing sparkling stardust on cursor motion
          if (cursor.active && (cursor.vx !== 0 || cursor.vy !== 0)) {
            if (trailingSparks.length < MAX_SPARKS && Math.random() > 0.4) {
              trailingSparks.push({
                x: cursor.sx,
                y: cursor.sy,
                vx: (Math.random() - 0.5) * 40,
                vy: (Math.random() - 0.5) * 40 - 18,
                life: 0.85,
                age: 0,
                color: Math.random() > 0.5 ? '#f472b6' : '#fbbf24',
                char: ['✨', '✦', '♥', '★'][Math.floor(Math.random() * 4)],
                size: 11 + Math.random() * 8
              });
            }
          }

          // Draw trailing sparkles
          if (trailingSparks.length > 0) {
            ctx.save();
            for (let sp = trailingSparks.length - 1; sp >= 0; sp--) {
              const spark = trailingSparks[sp];
              spark.age += dt;
              if (spark.age >= spark.life) {
                trailingSparks.splice(sp, 1);
                continue;
              }
              spark.x += spark.vx * dt;
              spark.y += spark.vy * dt;
              const sAlpha = 1.0 - spark.age / spark.life;
              ctx.globalAlpha = sAlpha;
              ctx.fillStyle = spark.color;
              ctx.font = `600 ${spark.size.toFixed(1)}px sans-serif`;
              ctx.fillText(spark.char, spark.x, spark.y);
            }
            ctx.restore();
          }

          // Shockwave ripples over photo
          if (ripples.length > 0) {
            ctx.save();
            for (let rpIdx = 0; rpIdx < ripples.length; rpIdx++) {
              const rp = ripples[rpIdx];
              const rpx = offX + rp.x * scale;
              const rpy = offY + rp.y * scale;
              const rpr = rp.radius * scale;
              const rpAlpha = Math.max(0, (1 - rp.age / rp.life) * 0.45);
              ctx.strokeStyle = `rgba(244, 114, 182, ${rpAlpha.toFixed(2)})`;
              ctx.lineWidth = 3 * dpr;
              ctx.beginPath();
              ctx.arc(rpx, rpy, rpr, 0, Math.PI * 2);
              ctx.stroke();
            }
            ctx.restore();
          }
        }
      } else {
        // Monospace font setup - perfectly fitted to cell bounds (0% horizontal overlap)
        const fontSize = Math.max(5.5, CELL_H * scale * 0.98);
        ctx.font = `600 ${fontSize.toFixed(2)}px "Consolas", "Courier New", "SF Mono", monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        // Transition dissolve factor at the end of showcase cycle
        const isDissolving = elapsed > PHASE_ZOOM_OUT_END;
        const dissolveP = isDissolving ? clamp((elapsed - PHASE_ZOOM_OUT_END) / (PHASE_DISSOLVE_END - PHASE_ZOOM_OUT_END), 0, 1) : 0;

        // ---------------------------------------------------------------------
        // PASS 2: MAIN ASCII CELL PASS WITH DISTINCT OPENING ANIMATIONS
        // ---------------------------------------------------------------------
      for (let i = 0; i < currentN; i++) {
        const col = cellCol[i];
        const row = cellRow[i];
        const reg = cellRegion[i];
        let charIdx = cellRampIdx[i];

        let px = (col + 0.5) * CELL_W;
        let py = (row + 0.5) * CELL_H;

        let r = baseR[i];
        let g = baseG[i];
        let b = baseB[i];
        let extraGlow = 0;

        // ===================================================================
        // 4 DISTINCT OPENING ANIMATIONS
        // ===================================================================

        if (ACTIVE_ANIM_TYPE === 'bloom') {
          // -----------------------------------------------------------------
          // 1. PARK SUNLIGHT: SOLAR RADIAL BLOOM & EMBERS
          // -----------------------------------------------------------------
          const tDelay = cellDelay[i];
          if (elapsed < tDelay) continue;

          const spawnAge = elapsed - tDelay;
          if (spawnAge < 0.65) {
            const fp = spawnAge / 0.65;
            const inv = 1 - fp;
            const ember = inv * inv;

            const gStep = Math.floor(elapsed * 18 + seedB[i] * 12) % RAMP_LEN;
            charIdx = Math.max(1, (charIdx + gStep) % RAMP_LEN);

            r = Math.min(255, Math.round(r + ember * (255 - r) + 40));
            g = Math.min(255, Math.round(g * (1 - ember) + ember * 205));
            b = Math.min(255, Math.round(b * (1 - ember) + ember * 80));
            extraGlow = ember * 0.85;

            px += (seedA[i] - 0.5) * 8.0 * inv;
            py += (seedB[i] - 0.5) * 8.0 * inv;
          }
        } else if (ACTIVE_ANIM_TYPE === 'matrix') {
          // -----------------------------------------------------------------
          // 2. COZY CLOSE-UP: MATRIX CASCADE RAIN STREAM
          // -----------------------------------------------------------------
          const colJitter = (seedA[i] - 0.5) * 8.0;
          const rainSpeed = 36.0; // rows per second
          const rainFront = (elapsed - 0.15) * rainSpeed + colJitter;
          const distToFront = rainFront - row;

          if (distToFront < 0) continue; // Rain droplet hasn't reached row yet

          if (distToFront < 5.0) {
            // Neon rain tip flash
            const tip = 1.0 - distToFront / 5.0;
            charIdx = Math.floor(elapsed * 26 + seedB[i] * 14) % RAMP_LEN;
            charIdx = Math.max(1, charIdx);

            // Shimmering cyan-magenta tip
            r = Math.min(255, Math.round(r * (1 - tip) + tip * 160));
            g = Math.min(255, Math.round(g * (1 - tip) + tip * 255));
            b = Math.min(255, Math.round(b * (1 - tip) + tip * 255));
            extraGlow = tip * 1.0;

            // Falling streak displacement
            py += -tip * CELL_H * 2.8;
          }
        } else if (ACTIVE_ANIM_TYPE === 'spiral') {
          // -----------------------------------------------------------------
          // 3. GRACE & GLOW: CONSTELLATION SPIRAL CONVERGENCE
          // -----------------------------------------------------------------
          const centerCol = 60;
          const centerRow = 54;
          const distFromCenter = Math.hypot((col - centerCol) * 0.85, row - centerRow);
          const coneDelay = 0.20 + distFromCenter / 36.0 + seedA[i] * 0.30;

          if (elapsed < coneDelay) continue;

          const spiralAge = elapsed - coneDelay;
          if (spiralAge < 0.85) {
            const spP = spiralAge / 0.85;
            const inv = 1 - spP;
            const angle = inv * 3.5 * Math.PI + seedB[i] * 6.28;
            const radius = inv * 45.0;

            px += Math.cos(angle) * radius;
            py += Math.sin(angle) * radius;

            charIdx = Math.max(1, (charIdx + Math.floor(elapsed * 20)) % RAMP_LEN);

            // Shimmering amber & gold gleam
            r = Math.min(255, Math.round(r + inv * 190));
            g = Math.min(255, Math.round(g + inv * 160));
            b = Math.min(255, Math.round(b + inv * 90));
            extraGlow = inv * 0.95;
          }
        } else if (ACTIVE_ANIM_TYPE === 'velocity') {
          // -----------------------------------------------------------------
          // 4. GOLDEN HOUR RIDE: KINETIC TRAIN VELOCITY SWEEP
          // -----------------------------------------------------------------
          const sweepSpeed = 48.0; // cols per second
          const sweepFront = (elapsed - 0.2) * sweepSpeed + (seedB[i] - 0.5) * 12.0;
          const distToWave = sweepFront - col;

          if (distToWave < 0) continue; // Velocity wave hasn't reached col yet

          if (distToWave < 9.0) {
            const streak = 1.0 - distToWave / 9.0;
            // High-speed horizontal displacement
            px += -streak * streak * 55.0 * (0.6 + seedA[i] * 0.8);

            charIdx = Math.max(1, (charIdx + Math.floor(elapsed * 24)) % RAMP_LEN);

            // Train window golden sparkle & plum glow
            r = Math.min(255, Math.round(r + streak * 220));
            g = Math.min(255, Math.round(g + streak * 180));
            b = Math.min(255, Math.round(b + streak * 80));
            extraGlow = streak * 1.1;
          }
        }

        // End of Cycle Dissolve Transition
        if (isDissolving) {
          const invD = 1 - dissolveP;
          px += (seedA[i] - 0.5) * dissolveP * dissolveP * 40.0;
          py += -dissolveP * 30.0; // float upwards like digital dust
          r = Math.round(r * invD);
          g = Math.round(g * invD);
          b = Math.round(b * invD);
          if (r < 10 && g < 10 && b < 10) continue;
        }

        // Flowing Hair & Braid Physics
        if (reg === R_WOMAN_HAIR) {
          const hw = cellHairW[i] * hairFlowStrength;
          const wave1 = Math.sin(py * 0.02 - elapsed * 1.8 + col * 0.2);
          const wave2 = Math.cos(py * 0.04 - elapsed * 2.8 + col * 0.35);
          px += (wave1 * 8.0 + wave2 * 3.0 + wind.crossDraft * 2.5) * hw * wind.gust;
          py += Math.cos(py * 0.02 - elapsed * 1.8) * 2.0 * hw;
        } else if (reg === R_MAN_HAIR) {
          const hw = cellHairW[i] * hairFlowStrength;
          const wave1 = Math.sin(py * 0.03 - elapsed * 1.6 + col * 0.3);
          px += (wave1 * 4.0 + wind.crossDraft * 1.8) * hw * wind.gust;
        }

        // Living Eye Animation (Blinking + Gaze tracking)
        if (reg === R_MAN_EYES || reg === R_WOMAN_EYES) {
          const eyeSub = reg === R_MAN_EYES ? manEyes : womanEyes;
          if (eyeSub.blink > 0.4) {
            charIdx = 6;
            r = Math.round(r * 0.85);
            g = Math.round(g * 0.82);
            b = Math.round(b * 0.82);
          } else {
            px += eyeSub.gazeX * CELL_W * 1.4;
            py += eyeSub.gazeY * CELL_H * 1.1;
            extraGlow += 0.25;
          }
        }

        // Living Breathing
        if (reg === R_MAN_FACE || reg === R_MAN_HAIR || reg === R_WOMAN_FACE || reg === R_WOMAN_HAIR) {
          px += headBreathX;
          py += headBreathY;
        } else if (reg === R_MAN_BODY || reg === R_WOMAN_BODY) {
          py += bodyBreathY;
        }

        // Interactive Cursor & Shockwave Physics
        let forceX = 0, forceY = 0, rippleGlint = 0;

        if (elapsed > 2.0 && !isDissolving) {
          const resp = (reg === R_WOMAN_HAIR) ? 1.6
            : (reg === R_MAN_HAIR) ? 1.2
            : (reg === R_MAN_EYES || reg === R_WOMAN_EYES) ? 0.2
            : (reg === R_MAN_FACE || reg === R_WOMAN_FACE) ? 0.4
            : 0.85;

          if (cursor.active) {
            const dx = px - cursor.px;
            const dy = py - cursor.py;
            const d2 = dx * dx + dy * dy;
            if (d2 < curRadiusSq && d2 > 0.001) {
              const dist = Math.sqrt(d2);
              const falloff = 1 - dist / curRadius;
              const smoothF = falloff * falloff * (3 - 2 * falloff);
              const nx = dx / dist;
              const ny = dy / dist;

              const push = 300 * smoothF * resp;
              forceX += nx * push - ny * push * 0.15;
              forceY += ny * push + nx * push * 0.15;

              if (reg === R_WOMAN_HAIR && cursor.speed > 15) {
                const drag = smoothF * 0.5 * cellHairW[i];
                forceX += cursor.vx * drag;
                forceY += cursor.vy * drag;
              }

              rippleGlint += smoothF * 25 * resp;
            }
          }

          // Shockwave ripple expansion
          for (let rpIdx = 0; rpIdx < ripples.length; rpIdx++) {
            const rp = ripples[rpIdx];
            const dx = px - rp.x;
            const dy = py - rp.y;
            const dist = Math.hypot(dx, dy);
            const band = Math.abs(dist - rp.radius);
            if (band < 24 && dist > 1) {
              const wave = Math.cos((band / 24) * Math.PI * 0.5);
              const env = (1 - rp.age / rp.life) * rp.strength * wave * wave;
              const nx = dx / dist;
              const ny = dy / dist;
              const rPush = 220 * env * resp;
              forceX += nx * rPush;
              forceY += ny * rPush;
              rippleGlint += env * 32;
            }
          }
        }

        // Spring-damper integration
        const vx = (curVelX[i] + (forceX - curOffX[i] * springK) * dt) * damping;
        const vy = (curVelY[i] + (forceY - curOffY[i] * springK) * dt) * damping;
        let ox = curOffX[i] + vx * dt;
        let oy = curOffY[i] + vy * dt;

        const maxDisp = (reg === R_WOMAN_HAIR || reg === R_MAN_HAIR) ? 28 : (reg === R_MAN_FACE || reg === R_WOMAN_FACE || reg === R_MAN_EYES || reg === R_WOMAN_EYES) ? 7.0 : 16;
        const dMag = Math.hypot(ox, oy);
        if (dMag > maxDisp) {
          const s = maxDisp / dMag;
          ox *= s;
          oy *= s;
        }

        curVelX[i] = vx;
        curVelY[i] = vy;
        curOffX[i] = ox;
        curOffY[i] = oy;

        px += ox;
        py += oy;

        if (rippleGlint > 0.5) {
          r = Math.min(255, Math.round(r + rippleGlint * 1.5));
          g = Math.min(255, Math.round(g + rippleGlint * 1.4));
          b = Math.min(255, Math.round(b + rippleGlint * 1.8));
          extraGlow += Math.min(0.4, rippleGlint / 80);
        }

        const sx = offX + px * scale;
        const sy = offY + py * scale;

        if (sx < -20 || sx > vw + 20 || sy < -20 || sy > vh + 20) continue;

        const char = RAMP[charIdx];
        if (char === ' ') continue;

        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillText(char, sx, sy);

        if (extraGlow > 0.30 && glowCount < MAX_GLOW) {
          glowChar[glowCount]  = charIdx;
          glowX[glowCount]     = sx;
          glowY[glowCount]     = sy;
          glowR[glowCount]     = r;
          glowG[glowCount]     = g;
          glowB[glowCount]     = b;
          glowAlpha[glowCount] = Math.min(1.0, extraGlow);
          glowCount++;
        }
      }

      // ---------------------------------------------------------------------
      // PASS 3: SECONDARY BLOOM / GLOW PASS
      // ---------------------------------------------------------------------
      if (glowCount > 0) {
        const gw = glowCanvas.width;
        const gh = glowCanvas.height;
        const gsx = gw / vw;
        const gsy = gh / vh;

        glowCtx.clearRect(0, 0, gw, gh);
        const gFontSize = Math.max(2.5, fontSize * gsy * 1.14);
        glowCtx.font = `600 ${gFontSize.toFixed(1)}px "SF Mono", "Menlo", "Consolas", monospace`;
        glowCtx.textAlign = 'center';
        glowCtx.textBaseline = 'middle';

        for (let j = 0; j < glowCount; j++) {
          const a = glowAlpha[j];
          if (a > 0.15) {
            glowCtx.fillStyle = `rgba(${glowR[j]},${glowG[j]},${glowB[j]},${a.toFixed(2)})`;
            glowCtx.fillText(RAMP[glowChar[j]], glowX[j] * gsx, glowY[j] * gsy);
          }
        }

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.35;
        if ('filter' in ctx) {
          ctx.filter = 'blur(4px)';
        }
        ctx.drawImage(glowCanvas, 0, 0, vw, vh);
        ctx.restore();
      }
      } // end else (viewMode === 'ascii')

      // ---------------------------------------------------------------------
      // PASS 4: FLOATING CELEBRATION HEARTS & PARTICLES (Sister Message active)
      // ---------------------------------------------------------------------
      if (isShowingSisterMessage) {
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (let h = 0; h < HEARTS_COUNT; h++) {
          const ht = floatingHearts[h];
          ht.y -= ht.vy * dt;
          if (ht.y < -20) {
            ht.y = SRC_H + 20;
            ht.x = Math.random() * SRC_W;
          }
          const sway = Math.sin(now * 0.002 * ht.swaySpeed + ht.swayPhase) * 18.0;
          const sx = offX + (ht.x + sway) * scale;
          const sy = offY + ht.y * scale;

          const fontSize = Math.max(9, ht.size * scale);
          ctx.font = `600 ${fontSize.toFixed(1)}px "SF Pro Display", -apple-system, sans-serif`;
          ctx.fillStyle = `${ht.color}${ht.opacity})`;
          ctx.fillText(ht.char, sx, sy);
        }
        ctx.restore();
      }
    }

    requestAnimationFrame(renderFrame);
  }

  // =========================================================================
  // INITIALIZATION & PROGRAMMATIC API
  // =========================================================================
  loadPortrait(currentPortraitIndex, false);

  window.__WALLPAPER__ = {
    loadPortrait,
    next: advanceShowcase,
    prev: prevShowcase,
    showSisterMessage,
    hideSisterMessage,
    toggleSisterMessage,
    toggleViewMode,
    getViewMode: () => viewMode,
    setViewMode: (m) => { viewMode = m; updateModeBadge(); },
    getActiveIndex: () => currentPortraitIndex,
    getPortraits: () => PORTRAITS.map((p) => ({ id: p.id, title: p.title, animType: p.animType, cells: p.cells.length })),
    setElapsed: (t) => { manualElapsed = t; },
    clearElapsed: () => { manualElapsed = null; startTime = performance.now(); },
    setZoom: (z) => { camera.manualZoomOverride = z; },
    clearZoom: () => { camera.manualZoomOverride = null; },
    setCursor: (x, y) => { cursor.onMove(x, y); },
    clearCursor: () => { cursor.onLeave(); },
    togglePause: () => {
      isPaused = !isPaused;
      if (pauseBadge) pauseBadge.style.display = isPaused ? 'block' : 'none';
      if (isPaused) pauseTime = performance.now();
      else startTime += (performance.now() - pauseTime);
    }
  };

  requestAnimationFrame(renderFrame);
})();
