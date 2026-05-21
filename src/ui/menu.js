// Animated ship renderer for menu background
class MenuShipRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = null;
    this.running = false;
    this.frame = 0;
    this.driftT = 0;
    this.w = 0;
    this.h = 0;

    // Ship state
    this.shipX = 0;
    this.shipY = 0;
    this.shipAngle = -0.3;

    // Eye
    this.pupilX = 0;
    this.pupilY = 0;
    this.targetPupilX = 0;
    this.targetPupilY = 0;
    this.currentTopLid = 0.08;
    this.currentBotLid = 0.08;
    this.blinkTimer = 80;
    this.isBlinking = false;
    this.blinkPhase = 0;

    // Mouse (relative to canvas parent element)
    this.mouseX = -9999;
    this.mouseY = -9999;

    // Stars
    this.stars = [];
    // Nebula cloud data (drawn once)
    this.nebulae = [];

    // Mascot blink state
    this.mascotBlinkTimer = 180 + Math.floor(Math.random() * 160);
    this.mascotIsBlinking = false;
    this.mascotBlinkPhase = 0;
    this.mascotBlinkOpen = 1; // 0=closed, 1=open
    this.mascotOrbitPulse = 0;

    this._onMouseMove = this._onMouseMove.bind(this);
    this._onResize = this._onResize.bind(this);
  }

  start() {
    this._resize();
    this._initStars();
    this.canvas.parentElement.addEventListener('mousemove', this._onMouseMove);
    window.addEventListener('resize', this._onResize);
    this.running = true;
    this._loop();
  }

  stop() {
    this.running = false;
    this.canvas.parentElement.removeEventListener('mousemove', this._onMouseMove);
    window.removeEventListener('resize', this._onResize);
  }

  _onMouseMove(e) {
    const rect = this.canvas.getBoundingClientRect();
    this.mouseX = e.clientX - rect.left;
    this.mouseY = e.clientY - rect.top;
  }

  _onResize() {
    this._resize();
    this._initStars();
  }

  _resize() {
    const parent = this.canvas.parentElement;
    const w = parent.clientWidth;
    const h = parent.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = w * dpr;
    this.canvas.height = h * dpr;
    this.ctx = this.canvas.getContext('2d');
    this.ctx.scale(dpr, dpr);
    this.w = w;
    this.h = h;
    this.shipX = w * 0.5;
    this.shipY = h * 0.5;
  }

  _initStars() {
    this.stars = Array.from({ length: 160 }, () => ({
      x: Math.random() * this.w,
      y: Math.random() * this.h,
      r: Math.random() * 1.4 + 0.3,
      alpha: Math.random() * 0.55 + 0.2,
      phase: Math.random() * Math.PI * 2,
    }));

    this.nebulae = [
      { cx: this.w * 0.3, cy: this.h * 0.4, rx: this.w * 0.35, ry: this.h * 0.3, color: 'rgba(30,55,130,0.055)' },
      { cx: this.w * 0.7, cy: this.h * 0.6, rx: this.w * 0.3, ry: this.h * 0.35, color: 'rgba(80,30,120,0.04)' },
    ];
  }

  _loop() {
    if (!this.running) return;
    this._update();
    this._draw();
    requestAnimationFrame(() => this._loop());
  }

  _update() {
    this.frame++;
    this.driftT += 0.0055;

    const cx = this.w * 0.5;
    const cy = this.h * 0.5;
    const targetX = cx + Math.sin(this.driftT) * this.w * 0.22;
    const targetY = cy + Math.sin(this.driftT * 1.7) * this.h * 0.15;

    this.shipX += (targetX - this.shipX) * 0.018;
    this.shipY += (targetY - this.shipY) * 0.018;

    // Face direction of drift
    const dx = targetX - this.shipX;
    const dy = targetY - this.shipY;
    const tAngle = Math.atan2(dy, dx);
    let diff = tAngle - this.shipAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.shipAngle += diff * 0.035;

    // Eye tracks mouse position relative to ship in local space
    const hasMouse = this.mouseX > -999;
    if (hasMouse) {
      const relX = this.mouseX - this.shipX;
      const relY = this.mouseY - this.shipY;
      const cos = Math.cos(-this.shipAngle);
      const sin = Math.sin(-this.shipAngle);
      const localX = relX * cos - relY * sin;
      const localY = relX * sin + relY * cos;
      const dist = Math.sqrt(localX * localX + localY * localY);
      const maxOff = 2.5;
      if (dist > 1) {
        this.targetPupilX = Math.max(-maxOff, Math.min(maxOff, localX / 80 * maxOff));
        this.targetPupilY = Math.max(-maxOff, Math.min(maxOff, localY / 80 * maxOff));
      }
    } else {
      // Auto-wander when no mouse
      if (this.frame % 140 === 0) {
        const r = Math.random();
        this.targetPupilX = r < 0.3 ? -2.2 : r < 0.6 ? 2.2 : (Math.random() - 0.5) * 3;
        this.targetPupilY = (Math.random() - 0.5) * 1.8;
      }
    }

    this.pupilX += (this.targetPupilX - this.pupilX) * 0.09;
    this.pupilY += (this.targetPupilY - this.pupilY) * 0.09;

    // Mascot blink logic
    this.mascotOrbitPulse += 0.04;
    this.mascotBlinkTimer--;
    if (!this.mascotIsBlinking && this.mascotBlinkTimer <= 0) {
      this.mascotBlinkTimer = 200 + Math.floor(Math.random() * 240);
      this.mascotIsBlinking = true;
      this.mascotBlinkPhase = 0;
    }
    if (this.mascotIsBlinking) {
      this.mascotBlinkPhase++;
      if (this.mascotBlinkPhase <= 5) {
        this.mascotBlinkOpen = 1 - this.mascotBlinkPhase / 5;
      } else if (this.mascotBlinkPhase <= 9) {
        this.mascotBlinkOpen = 0;
      } else if (this.mascotBlinkPhase <= 14) {
        this.mascotBlinkOpen = (this.mascotBlinkPhase - 9) / 5;
      } else {
        this.mascotIsBlinking = false;
        this.mascotBlinkOpen = 1;
      }
    }

    // Ship blink logic
    this.blinkTimer--;
    if (!this.isBlinking && this.blinkTimer <= 0) {
      this.blinkTimer = 160 + Math.floor(Math.random() * 220);
      this.isBlinking = true;
      this.blinkPhase = 0;
    }
    if (this.isBlinking) {
      this.blinkPhase++;
      const progress = this.blinkPhase / 8;
      this.currentTopLid = progress < 0.5
        ? progress * 2 * 0.88
        : (1 - progress) * 2 * 0.88;
      if (this.blinkPhase >= 8) {
        this.isBlinking = false;
        this.currentTopLid = 0.08;
      }
    } else {
      this.currentTopLid += (0.08 - this.currentTopLid) * 0.06;
      this.currentBotLid += (0.08 - this.currentBotLid) * 0.06;
    }
  }

  _draw() {
    const { ctx, w, h } = this;

    ctx.fillStyle = '#08080F';
    ctx.fillRect(0, 0, w, h);

    // Nebula blobs
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const n of this.nebulae) {
      const g = ctx.createRadialGradient(n.cx, n.cy, 0, n.cx, n.cy, Math.max(n.rx, n.ry));
      g.addColorStop(0, n.color);
      g.addColorStop(1, 'transparent');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(n.cx, n.cy, n.rx, n.ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Stars with gentle twinkle
    ctx.save();
    for (const s of this.stars) {
      s.phase += 0.018;
      const a = s.alpha * (0.72 + 0.28 * Math.sin(s.phase));
      ctx.fillStyle = `rgba(200,212,255,${a.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Mascot (fixed, behind ship)
    this._drawMascot(ctx);

    // Ship at large scale
    const SCALE = 3.8;
    ctx.save();
    ctx.translate(this.shipX, this.shipY);
    ctx.scale(SCALE, SCALE);
    ctx.rotate(this.shipAngle);
    this._drawShip(ctx);
    ctx.restore();
  }

  _drawMascot(ctx) {
    // Fixed position: right-center area, clear of the glass panel
    const mx = this.w * 0.80;
    const my = this.h * 0.60;
    // Responsive scale: ~130px tall on a 900px screen
    const S = Math.min(this.w, this.h) * 0.073;
    const t = this.mascotOrbitPulse;
    const pulse = 0.75 + 0.25 * Math.sin(t);

    ctx.save();
    ctx.translate(mx, my);
    ctx.scale(S, S);

    // --- Back half of orbit ring (drawn behind body) ---
    ctx.save();
    ctx.rotate(-0.28);
    ctx.shadowBlur = 18 * pulse;
    ctx.shadowColor = '#C060FF';
    ctx.strokeStyle = `rgba(180, 80, 255, ${0.65 * pulse})`;
    ctx.lineWidth = 0.18;
    ctx.beginPath();
    ctx.ellipse(0, 0.12, 0.95, 0.28, 0, Math.PI, Math.PI * 2);
    ctx.stroke();
    // Bright core of back arc
    ctx.strokeStyle = `rgba(230, 160, 255, ${0.9 * pulse})`;
    ctx.lineWidth = 0.07;
    ctx.beginPath();
    ctx.ellipse(0, 0.12, 0.95, 0.28, 0, Math.PI * 1.2, Math.PI * 1.8);
    ctx.stroke();
    ctx.restore();

    // --- Body ambient glow ---
    ctx.save();
    const bodyGlow = ctx.createRadialGradient(0, 0, 0.1, 0, 0, 0.85);
    bodyGlow.addColorStop(0, 'rgba(150, 50, 220, 0.10)');
    bodyGlow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bodyGlow;
    ctx.beginPath();
    ctx.ellipse(0, 0, 0.85, 0.85, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // --- Main body ---
    ctx.save();
    ctx.shadowBlur = 12;
    ctx.shadowColor = '#8030C0';
    const bodyGrad = ctx.createRadialGradient(-0.12, -0.18, 0, 0, 0.06, 0.65);
    bodyGrad.addColorStop(0, '#1A1030');
    bodyGrad.addColorStop(0.6, '#0A060F');
    bodyGrad.addColorStop(1, '#050308');
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = `rgba(160, 60, 220, ${0.55 + 0.15 * pulse})`;
    ctx.lineWidth = 0.05;
    ctx.beginPath();
    ctx.ellipse(0, 0.08, 0.48, 0.60, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // --- Legs ---
    ctx.save();
    ctx.shadowBlur = 6;
    ctx.shadowColor = '#7020A0';
    ctx.fillStyle = '#0A060F';
    ctx.strokeStyle = 'rgba(140, 50, 200, 0.6)';
    ctx.lineWidth = 0.04;
    // Left leg
    ctx.beginPath();
    ctx.ellipse(-0.20, 0.63, 0.13, 0.16, -0.18, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    // Right leg
    ctx.beginPath();
    ctx.ellipse(0.20, 0.63, 0.13, 0.16, 0.18, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.restore();

    // --- Antenna ---
    ctx.save();
    ctx.shadowBlur = 10;
    ctx.shadowColor = '#D080FF';
    ctx.strokeStyle = `rgba(180, 100, 255, ${0.7 + 0.3 * pulse})`;
    ctx.lineWidth = 0.055;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0.04, -0.52);
    ctx.lineTo(0.10, -0.82);
    ctx.stroke();
    // Antenna ball
    ctx.fillStyle = `rgba(220, 140, 255, ${0.9 * pulse})`;
    ctx.shadowBlur = 20 * pulse;
    ctx.beginPath();
    ctx.arc(0.10, -0.87, 0.085, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // --- Eye white ---
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#F2F0FF';
    ctx.beginPath();
    ctx.arc(0, -0.06, 0.32, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // --- Iris + pupil (with blink) ---
    const open = this.mascotBlinkOpen;
    if (open > 0.04) {
      const irisR = 0.20 * open;
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(0, -0.06, 0.32, 0.32 * open, 0, 0, Math.PI * 2);
      ctx.clip();

      // Iris
      ctx.fillStyle = '#100820';
      ctx.beginPath();
      ctx.arc(0.04, -0.06, irisR, 0, Math.PI * 2);
      ctx.fill();

      // Iris colour ring
      ctx.strokeStyle = '#3010508';
      ctx.lineWidth = 0.02;
      ctx.beginPath();
      ctx.arc(0.04, -0.06, irisR * 0.82, 0, Math.PI * 2);
      ctx.stroke();

      // Main shine
      ctx.fillStyle = 'rgba(255,255,255,0.82)';
      ctx.beginPath();
      ctx.arc(-0.05, -0.13, 0.07, 0, Math.PI * 2);
      ctx.fill();
      // Small shine dot
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.arc(0.10, -0.01, 0.03, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    } else {
      // Closed eye — curved line
      ctx.save();
      ctx.strokeStyle = '#200A35';
      ctx.lineWidth = 0.06;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-0.22, -0.06);
      ctx.quadraticCurveTo(0, 0.06, 0.22, -0.06);
      ctx.stroke();
      ctx.restore();
    }

    // --- Front half of orbit ring (in front of body) ---
    ctx.save();
    ctx.rotate(-0.28);
    ctx.shadowBlur = 14 * pulse;
    ctx.shadowColor = '#C060FF';
    ctx.strokeStyle = `rgba(200, 100, 255, ${0.75 * pulse})`;
    ctx.lineWidth = 0.18;
    ctx.beginPath();
    ctx.ellipse(0, 0.12, 0.95, 0.28, 0, 0, Math.PI);
    ctx.stroke();
    // Bright core of front arc
    ctx.strokeStyle = `rgba(240, 180, 255, ${0.95 * pulse})`;
    ctx.lineWidth = 0.07;
    ctx.beginPath();
    ctx.ellipse(0, 0.12, 0.95, 0.28, 0, 0.15, Math.PI * 0.85);
    ctx.stroke();
    ctx.restore();

    ctx.restore(); // end mascot transform
  }

  _drawShip(ctx) {
    const thrusting = true;
    const flameLen = 7 + Math.random() * 5;
    const flameC = '#5B8AF0';
    const innerC = '#9BBCF0';

    // Engine exhausts
    ctx.save();
    ctx.shadowBlur = 10;
    ctx.shadowColor = flameC;
    ctx.globalAlpha = 0.65 + Math.random() * 0.3;

    for (const [signY, near, far] of [[-1, -5.5, -2.5], [1, 2.5, 5.5]]) {
      const gL = ctx.createLinearGradient(-12, 0, -12 - flameLen, 0);
      gL.addColorStop(0, innerC);
      gL.addColorStop(0.3, flameC);
      gL.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gL;
      ctx.beginPath();
      ctx.moveTo(-12, near);
      ctx.lineTo(-12 - flameLen, (near + far) / 2 - flameLen * 0.1 * signY);
      ctx.lineTo(-12 - flameLen, (near + far) / 2 + flameLen * 0.1 * signY);
      ctx.lineTo(-12, far);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Main hull
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#141928';
    ctx.strokeStyle = '#1F2E48';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(18, 0); ctx.lineTo(5, -5);   ctx.lineTo(-5, -13);
    ctx.lineTo(-12, -6); ctx.lineTo(-14, -4); ctx.lineTo(-14, 4);
    ctx.lineTo(-12, 6);  ctx.lineTo(-5, 13);  ctx.lineTo(5, 5);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    // Leading edge glow
    ctx.shadowBlur = 8;
    ctx.shadowColor = '#5B8AF0';
    ctx.strokeStyle = 'rgba(91,138,240,0.75)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(18, 0); ctx.lineTo(-5, -13);
    ctx.moveTo(18, 0); ctx.lineTo(-5, 13);
    ctx.stroke();

    // Centre body panel
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#1C2840';
    ctx.strokeStyle = '#283E5C';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(13, 0); ctx.lineTo(4, -4.5); ctx.lineTo(-10, -4.5);
    ctx.lineTo(-10, 4.5); ctx.lineTo(4, 4.5);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    // Engine pods
    ctx.fillStyle = '#0C1422';
    ctx.strokeStyle = '#1A2840';
    ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.roundRect(-13.5, -7, 7, 4, 1); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.roundRect(-13.5, 3, 7, 4, 1);  ctx.fill(); ctx.stroke();

    // Engine apertures
    const ep = 0.4 + Math.random() * 0.5;
    ctx.shadowBlur = thrusting ? 10 : 4;
    ctx.shadowColor = '#5B8AF0';
    ctx.fillStyle = `rgba(91,138,240,${ep})`;
    ctx.beginPath();
    ctx.arc(-13, -5, 2, 0, Math.PI * 2);
    ctx.arc(-13,  5, 2, 0, Math.PI * 2);
    ctx.fill();

    // Eye porthole
    this._drawEye(ctx);

    // Fuselage spine
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(91,138,240,0.2)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(-10, 0); ctx.lineTo(16, 0);
    ctx.stroke();
  }

  _drawEye(ctx) {
    const ex = 3, ey = 0, eyeR = 7;
    const px = this.pupilX;
    const py = this.pupilY;
    const iB = '#5B8AF0', iC = '#3B6FE0';
    const pF = 0.50;

    // Porthole frame
    ctx.fillStyle = '#0A1420';
    ctx.strokeStyle = '#253555';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(ex, ey, eyeR + 1.8, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();

    // Glow ring
    ctx.shadowBlur = 16;
    ctx.shadowColor = iB;
    ctx.strokeStyle = iB + 'AA';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(ex, ey, eyeR + 0.6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Interior (clipped)
    ctx.save();
    ctx.beginPath();
    ctx.arc(ex, ey, eyeR, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = '#020810';
    ctx.fillRect(ex - eyeR - 2, ey - eyeR - 2, eyeR * 2 + 4, eyeR * 2 + 4);

    const ig = ctx.createRadialGradient(ex, ey, 0, ex, ey, eyeR * 0.92);
    ig.addColorStop(0, iB); ig.addColorStop(0.55, iC); ig.addColorStop(1, '#000816');
    ctx.fillStyle = ig;
    ctx.beginPath();
    ctx.arc(ex, ey, eyeR * 0.88, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#000B1E';
    ctx.beginPath();
    ctx.arc(ex + px, ey + py, eyeR * pF, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.beginPath();
    ctx.arc(ex + px * 0.25 - 1.5, ey + py * 0.25 - 2, eyeR * 0.16, 0, Math.PI * 2);
    ctx.fill();

    if (this.currentTopLid > 0.005) {
      const tY = ey - eyeR + this.currentTopLid * eyeR * 2;
      ctx.fillStyle = '#141928';
      ctx.fillRect(ex - eyeR - 2, ey - eyeR - 2, eyeR * 2 + 4, tY - (ey - eyeR) + 2);
    }
    if (this.currentBotLid > 0.005) {
      const bY = ey + eyeR - this.currentBotLid * eyeR * 2;
      ctx.fillStyle = '#141928';
      ctx.fillRect(ex - eyeR - 2, bY, eyeR * 2 + 4, eyeR + 3);
    }

    ctx.restore();
  }
}

// -----------------------------------------------------------------

export class MenuManager {
  constructor(engine, onStartGameCallback) {
    this.engine = engine;
    this.onStartGame = onStartGameCallback;

    // Elements cache
    this.mainMenu = document.getElementById('main-menu');
    this.helpModal = document.getElementById('help-modal');
    this.btnStart = document.getElementById('btn-start-game');
    this.btnReset = document.getElementById('btn-reset');
    this.btnHelp = document.getElementById('btn-help');
    this.btnHelpClose = document.getElementById('help-close-btn');
    this.btnHelpCloseBottom = document.getElementById('btn-close-help');
    this.btnSound = document.getElementById('btn-toggle-sound');
    this.soundIcon = document.getElementById('sound-icon');

    this.controlKbCard = document.getElementById('control-kb');
    this.controlTouchCard = document.getElementById('control-touch');
    this.touchHUD = document.getElementById('touch-controls');

    this.controlMode = 'keyboard';

    // Ship preview renderer
    const shipCanvas = document.getElementById('menuShipCanvas');
    if (shipCanvas) {
      this.shipRenderer = new MenuShipRenderer(shipCanvas);
      this.shipRenderer.start();
    }

    this.setupEventListeners();
    this.setupKeyboardNav();
    this.detectTouchDevice();
  }

  detectTouchDevice() {
    const isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
    if (isTouch) this.switchControlMode('touch');
  }

  setupEventListeners() {
    this.btnStart.addEventListener('click', () => this._startGame());

    this.controlKbCard.addEventListener('click', () => this.switchControlMode('keyboard'));
    this.controlTouchCard.addEventListener('click', () => this.switchControlMode('touch'));

    this.btnSound.addEventListener('click', () => this.toggleSound());

    this.btnHelp.addEventListener('click', () => this.toggleHelpModal(true));
    this.btnHelpClose.addEventListener('click', () => this.toggleHelpModal(false));
    this.btnHelpCloseBottom.addEventListener('click', () => this.toggleHelpModal(false));

    this.btnReset.addEventListener('click', () => {
      if (confirm("¿Estás seguro de que quieres reiniciar tu progreso espacial? Todos los planetas volverán a bloquearse.")) {
        this.engine.resetProgress();
      }
    });
  }

  setupKeyboardNav() {
    window.addEventListener('keydown', (e) => {
      // Only act when menu is visible
      if (this.mainMenu.classList.contains('hidden')) return;

      const focused = document.activeElement;
      const onCard = focused === this.controlKbCard || focused === this.controlTouchCard;

      switch (e.key) {
        case 'ArrowLeft':
        case 'ArrowUp':
          e.preventDefault();
          this.switchControlMode('keyboard');
          this.controlKbCard.focus();
          break;
        case 'ArrowRight':
        case 'ArrowDown':
          e.preventDefault();
          if (onCard) {
            this.switchControlMode('touch');
            this.controlTouchCard.focus();
          }
          break;
        case 'Enter':
          if (focused === this.controlKbCard) {
            e.preventDefault();
            this.switchControlMode('keyboard');
          } else if (focused === this.controlTouchCard) {
            e.preventDefault();
            this.switchControlMode('touch');
          } else if (focused === this.btnStart || (!onCard && focused !== this.btnReset)) {
            e.preventDefault();
            this._startGame();
          }
          break;
        case ' ':
          if (focused === this.controlKbCard) { e.preventDefault(); this.switchControlMode('keyboard'); }
          else if (focused === this.controlTouchCard) { e.preventDefault(); this.switchControlMode('touch'); }
          break;
      }
    });
  }

  _startGame() {
    this.mainMenu.classList.add('hidden');
    if (this.shipRenderer) this.shipRenderer.stop();
    this.engine.initAudio();
    if (this.onStartGame) this.onStartGame(this.controlMode);
  }

  switchControlMode(mode) {
    this.controlMode = mode;
    if (mode === 'keyboard') {
      this.controlKbCard.classList.add('selected');
      this.controlKbCard.setAttribute('aria-checked', 'true');
      this.controlTouchCard.classList.remove('selected');
      this.controlTouchCard.setAttribute('aria-checked', 'false');
      this.touchHUD.classList.add('hidden');
      this.engine.player.joystickActive = false;
    } else {
      this.controlKbCard.classList.remove('selected');
      this.controlKbCard.setAttribute('aria-checked', 'false');
      this.controlTouchCard.classList.add('selected');
      this.controlTouchCard.setAttribute('aria-checked', 'true');
      this.touchHUD.classList.remove('hidden');
      this.engine.player.joystickActive = true;
    }
  }

  toggleSound() {
    const isEnabled = this.soundIcon.textContent === 'volume_up';
    if (isEnabled) {
      this.soundIcon.textContent = 'volume_off';
      this.engine.toggleSound(false);
    } else {
      this.soundIcon.textContent = 'volume_up';
      this.engine.toggleSound(true);
      this.engine.playSynthSound('hit');
    }
  }

  toggleHelpModal(open) {
    if (open) {
      this.helpModal.classList.remove('hidden');
    } else {
      this.helpModal.classList.add('hidden');
    }
  }
}

export default MenuManager;
