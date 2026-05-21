import { Vector2D } from './physics.js';

class Laser {
  constructor(x, y, angle, speed, color, radius = 3, damage = 25) {
    this.pos = new Vector2D(x, y);
    this.vel = new Vector2D(Math.cos(angle) * speed, Math.sin(angle) * speed);
    this.radius = radius;
    this.color = color;
    this.life = 60; // Alive for 60 frames (~1 sec)
    this.damage = damage;
  }

  update() {
    this.pos.add(this.vel);
    this.life--;
  }

  draw(ctx, camera) {
    const sx = this.pos.x - camera.x;
    const sy = this.pos.y - camera.y;

    ctx.save();
    ctx.shadowBlur = 8;
    ctx.shadowColor = this.color;
    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.arc(sx, sy, this.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

class PlasmaBomb {
  constructor(x, y, angle, speed, color, radius, damage) {
    this.pos = new Vector2D(x, y);
    this.vel = new Vector2D(Math.cos(angle) * speed, Math.sin(angle) * speed);
    this.radius = radius;
    this.color = color;
    this.life = 90; // Bombs drift longer
    this.damage = damage;
    this.isBomb = true;
    this.pulseState = 0;
  }

  update() {
    this.pos.add(this.vel);
    this.life--;
    this.pulseState += 0.15;
  }

  draw(ctx, camera) {
    const sx = this.pos.x - camera.x;
    const sy = this.pos.y - camera.y;

    ctx.save();
    const size = this.radius * (1.0 + 0.15 * Math.sin(this.pulseState));
    
    // Glowing neon shadow
    ctx.shadowBlur = size * 1.5;
    ctx.shadowColor = this.color;
    
    // Radial plasma gradient
    const grad = ctx.createRadialGradient(sx, sy, size * 0.15, sx, sy, size);
    grad.addColorStop(0, '#FFFFFF'); // Bright center
    grad.addColorStop(0.35, this.color); // Orange glow
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(sx, sy, size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

export class Player {
  constructor(x, y) {
    this.pos = new Vector2D(x, y);
    this.vel = new Vector2D(0, 0);
    this.acc = new Vector2D(0, 0);
    
    this.radius = 18; // Slightly larger for the cool rocket shape
    this.angle = -Math.PI / 2; // Pointing upwards initially
    
    // Physics coefficients (Reduced sensitivity based on feedback)
    this.rotationSpeed = 0.045; // Smoother turning (was 0.07)
    this.thrustPower = 0.09;    // Less twitchy acceleration (was 0.15)
    this.friction = 0.965;      // Stronger braking / less slide (was 0.985)
    this.maxSpeed = 6.5;
    
    // Stats
    this.maxHealth = 100;
    this.health = 100;
    this.maxShield = 100;
    this.shield = 100;
    this.shieldRegenRate = 0.15;
    this.damageLevelMultiplier = 1.0;
    
    // Weapons & Charging Mechanics
    this.weaponCharge = 100;
    this.weaponRechargeRate = 0.6;
    this.laserCost = 12;
    this.shootCooldown = 0;
    this.maxCooldown = 12; // Frames between shots
    this.lasers = [];
    
    this.spaceCharge = 0; // Megabomb charge level (0 to 100)
    this.isCharging = false;
    
    // Shield ripple flash effect
    this.shieldAlpha = 0;
    this.shieldRegenDelay = 180; // 3 seconds after damage
    this.shieldRegenTimer = 0;

    // Joystick controls (used on mobile)
    this.joystickActive = false;
    this.joystickVector = new Vector2D(0, 0);

    // Eye gaze direction variables
    this.eyeLookTimer = 0;
    this.eyeLookInterval = 120;
    this.targetPupilOffset = new Vector2D(0, 0);
    this.currentPupilOffset = new Vector2D(0, 0);

    // Emotion state machine
    this.emotionState = 'neutral';
    this.emotionTimer = 0;
    this.currentTopLid = 0.08;
    this.currentBotLid = 0.08;

    // Power-up states
    this.powerUpType = null;
    this.powerUpTimer = 0;

    // Turbo Boost stats
    this.turboFuel = 100;
    this.turboCooldownActive = false;
    this.isBoosting = false;

    // Keyboard controls state
    this.keys = {};
    this.setupInput();
  }

  setupInput() {
    this.mouseCanvasX = window.innerWidth / 2;
    this.mouseCanvasY = window.innerHeight / 2;

    window.addEventListener('keydown', (e) => {
      let keyName = e.key.toLowerCase();
      if (e.key === ' ') keyName = 'space';
      this.keys[keyName] = true;
    });
    window.addEventListener('keyup', (e) => {
      let keyName = e.key.toLowerCase();
      if (e.key === ' ') keyName = 'space';
      this.keys[keyName] = false;
    });

    window.addEventListener('mousemove', (e) => {
      this.mouseCanvasX = e.clientX;
      this.mouseCanvasY = e.clientY;
    });

    window.addEventListener('touchmove', (e) => {
      if (e.touches && e.touches.length > 0) {
        this.mouseCanvasX = e.touches[0].clientX;
        this.mouseCanvasY = e.touches[0].clientY;
      }
    }, { passive: true });
  }

  takeDamage(amount) {
    if (this.powerUpType === 'mega') return; // Invulnerable!
    this.shieldRegenTimer = 0; // reset regen delay timer
    
    if (this.shield > 0) {
      this.shield -= amount;
      this.shieldAlpha = 1.0; // fully visible shield bubble
      if (this.shield < 0) {
        this.health += this.shield; // remaining damage goes to health
        this.shield = 0;
      }
    } else {
      this.health -= amount;
    }
    
    if (this.health < 0) this.health = 0;
  }

  respawn(spawnX, spawnY) {
    this.pos.set(spawnX, spawnY);
    this.vel.set(0, 0);
    this.acc.set(0, 0);
    this.angle = -Math.PI / 2;
    this.health = this.maxHealth;
    this.shield = this.maxShield;
    this.weaponCharge = 100;
    this.lasers = [];
    this.spaceCharge = 0;
    this.isCharging = false;
    this.powerUpType = null;
    this.powerUpTimer = 0;
    this.turboFuel = 100;
    this.turboCooldownActive = false;
    this.isBoosting = false;
  }

  setEmotion(state, duration = 90) {
    if (this.emotionState === state) {
      this.emotionTimer = Math.max(this.emotionTimer, duration);
      return;
    }
    this.emotionState = state;
    this.emotionTimer = duration;
  }

  shootLaser() {
    if (this.shootCooldown <= 0 && this.weaponCharge >= this.laserCost) {
      this.shootCooldown = this.maxCooldown;
      this.weaponCharge -= this.laserCost;

      const noseX = this.pos.x + Math.cos(this.angle) * this.radius;
      const noseY = this.pos.y + Math.sin(this.angle) * this.radius;
      
      const laserColor = this.powerUpType === 'triple' ? '#00E5FF' : (this.powerUpType === 'mega' ? '#00E5FF' : '#D0BCFF');
      const laserSpeed = 10;
      
      const lRad = this.powerUpType === 'mega' ? 6.5 : 3;
      const lDmg = (this.powerUpType === 'mega' ? 50 : 25) * this.damageLevelMultiplier;

      if (this.powerUpType === 'triple') {
        const angles = [this.angle - 0.2, this.angle, this.angle + 0.2];
        angles.forEach(ang => {
          const l = new Laser(noseX, noseY, ang, laserSpeed, laserColor, lRad, lDmg);
          this.lasers.push(l);
        });
      } else {
        const l = new Laser(noseX, noseY, this.angle, laserSpeed, laserColor, lRad, lDmg);
        this.lasers.push(l);
      }
      
      return { x: noseX, y: noseY, angle: this.angle, color: laserColor, isBomb: false };
    }
    return null;
  }

  updateSpaceWeapon(particles) {
    let shotResult = null;

    if (this.keys['space']) {
      // Charging Mega Plasma Bomb!
      this.isCharging = true;
      if (this.weaponCharge >= 0.85 && this.spaceCharge < 100) {
        this.spaceCharge = Math.min(100, this.spaceCharge + 1.8);
        this.weaponCharge = Math.max(0, this.weaponCharge - 0.7);
      }

    } else {
      // Space key released
      if (this.isCharging) {
        const noseX = this.pos.x + Math.cos(this.angle) * this.radius;
        const noseY = this.pos.y + Math.sin(this.angle) * this.radius;

        if (this.spaceCharge >= 20) {
          // Fire Plasma Bomb!
          const bombColor = '#00E5FF'; // Electric Cyan
          const bombRadius = 5 + (this.spaceCharge / 100) * 14;
          const bombDamage = (25 + (this.spaceCharge / 100) * 95) * this.damageLevelMultiplier;
          const bombSpeed = 7.5 - (this.spaceCharge / 100) * 2.5; // heavier bomb is slightly slower
          
          const bomb = new PlasmaBomb(noseX, noseY, this.angle, bombSpeed, bombColor, bombRadius, bombDamage);
          this.lasers.push(bomb);

          shotResult = {
            x: noseX,
            y: noseY,
            angle: this.angle,
            color: bombColor,
            isBomb: true
          };
        } else {
          // Simple tap: fire normal laser
          shotResult = this.shootLaser();
        }

        // Reset
        this.spaceCharge = 0;
        this.isCharging = false;
      }
    }

    return shotResult;
  }

  update(particles) {
    // 1. Core Physics & Input processing
    let thrusting = false;

    // Turbo Logic
    const isHoldingTurbo = this.keys['shift'] || this.keys['turbo_button'];
    if (this.turboCooldownActive && this.turboFuel >= 25) {
      this.turboCooldownActive = false;
    }
    if (this.turboFuel <= 0) {
      this.turboCooldownActive = true;
    }
    this.isBoosting = isHoldingTurbo && !this.turboCooldownActive && this.turboFuel > 0;

    let currentMaxSpeed = this.maxSpeed;

    if (this.isBoosting) {
      this.turboFuel = Math.max(0, this.turboFuel - 1.25);
      this.acc.set(Math.cos(this.angle), Math.sin(this.angle)).multiply(this.thrustPower * 2.8);
      thrusting = true;
      currentMaxSpeed = this.maxSpeed * 1.9;
    } else {
      this.turboFuel = Math.min(100, this.turboFuel + 0.35);

      if (this.joystickActive && this.joystickVector.magnitude() > 0.1) {
        this.angle = this.joystickVector.angle();
        const intensity = Math.min(1.0, this.joystickVector.magnitude());
        this.acc.set(Math.cos(this.angle), Math.sin(this.angle)).multiply(this.thrustPower * intensity);
        thrusting = true;
      } else {
        const turnLeft = this.keys['a'] || this.keys['arrowleft'];
        const turnRight = this.keys['d'] || this.keys['arrowright'];
        const moveForward = this.keys['w'] || this.keys['arrowup'];
        const moveBackward = this.keys['s'] || this.keys['arrowdown'];

        if (turnLeft) {
          this.angle -= this.rotationSpeed;
        }
        if (turnRight) {
          this.angle += this.rotationSpeed;
        }

        if (moveForward) {
          this.acc.set(Math.cos(this.angle), Math.sin(this.angle)).multiply(this.thrustPower);
          thrusting = true;
        } else if (moveBackward) {
          this.vel.multiply(0.92);
          this.acc.set(0, 0);
        } else {
          this.acc.set(0, 0);
        }
      }
    }

    // Apply Acceleration
    this.vel.add(this.acc);
    this.vel.limit(currentMaxSpeed);
    
    // Apply Friction / Damping
    this.vel.multiply(this.friction);
    
    // Apply Velocity to Position
    this.pos.add(this.vel);

    // Particle emission for engine thruster flames
    const spd = this.vel.magnitude();
    const tailX = this.pos.x - Math.cos(this.angle) * this.radius;
    const tailY = this.pos.y - Math.sin(this.angle) * this.radius;
    if (particles) {
      // Persistent speed trail — always on when moving
      particles.emitSpeedTrail(tailX, tailY, this.angle, spd);
      // Thruster flames — only when actively thrusting
      if (thrusting) {
        if (this.isBoosting) {
          particles.emitTurbo(tailX, tailY, this.angle, spd);
        } else {
          particles.emitThruster(tailX, tailY, this.angle, spd);
        }
      }
    }

    // Emotion timer decay
    if (this.emotionTimer > 0) {
      this.emotionTimer--;
      if (this.emotionTimer <= 0) this.emotionState = 'neutral';
    }

    // Auto-detect persistent emotions from game state
    if (this.emotionState === 'neutral') {
      if (this.health < 25) {
        this.emotionState = 'fear';
        this.emotionTimer = 30;
      } else if (this.isBoosting) {
        this.emotionState = 'excited';
        this.emotionTimer = 10;
      }
    }

    // Per-emotion gaze config
    const _ec = ({
      neutral: { range: 2.2, iMin: 80,  iMax: 180, tLid: 0.08, bLid: 0.08 },
      fear:    { range: 3.0, iMin: 18,  iMax: 55,  tLid: 0.0,  bLid: 0.0  },
      angry:   { range: 1.8, iMin: 120, iMax: 220, tLid: 0.40, bLid: 0.30 },
      sad:     { range: 1.5, iMin: 150, iMax: 300, tLid: 0.28, bLid: 0.10 },
      excited: { range: 3.5, iMin: 12,  iMax: 45,  tLid: 0.0,  bLid: 0.0  },
      hit:     { range: 1.0, iMin: 100, iMax: 200, tLid: 0.0,  bLid: 0.0  },
    })[this.emotionState] || { range: 2.2, iMin: 80, iMax: 180, tLid: 0.08, bLid: 0.08 };

    // Lerp eyelids toward target
    this.currentTopLid += (_ec.tLid - this.currentTopLid) * 0.08;
    this.currentBotLid += (_ec.bLid - this.currentBotLid) * 0.08;

    // Update eye gaze direction
    this.eyeLookTimer++;
    if (this.eyeLookTimer > this.eyeLookInterval) {
      this.eyeLookTimer = 0;
      this.eyeLookInterval = _ec.iMin + Math.random() * (_ec.iMax - _ec.iMin);
      const r = Math.random();
      const range = _ec.range;
      if (r < 0.25) {
        this.targetPupilOffset.set(-range, 0);
      } else if (r < 0.5) {
        this.targetPupilOffset.set(range, 0);
      } else if (r < 0.7) {
        this.targetPupilOffset.set((Math.random() - 0.5) * range, Math.random() > 0.5 ? -range * 0.6 : range * 0.6);
      } else {
        this.targetPupilOffset.set(0, 0);
      }
      if (this.emotionState === 'sad') this.targetPupilOffset.y += 0.8;
    }

    // Smoothly lerp pupil toward target
    this.currentPupilOffset.x += (this.targetPupilOffset.x - this.currentPupilOffset.x) * 0.12;
    this.currentPupilOffset.y += (this.targetPupilOffset.y - this.currentPupilOffset.y) * 0.12;

    // 2. Weapon logic
    if (this.shootCooldown > 0) this.shootCooldown--;
    
    // Recharge weapon energy if not firing
    if (this.weaponCharge < 100) {
      this.weaponCharge = Math.min(100, this.weaponCharge + this.weaponRechargeRate);
    }

    // Power-up Timer ticking
    if (this.powerUpTimer > 0) {
      this.powerUpTimer--;
      if (this.powerUpTimer <= 0) {
        this.powerUpType = null;
        if (this.uiCallbacks && this.uiCallbacks.onSystemAlert) {
          this.uiCallbacks.onSystemAlert("Mejora especial agotada.");
        }
      }
    }

    // Update active lasers
    for (let i = this.lasers.length - 1; i >= 0; i--) {
      const l = this.lasers[i];
      l.update();
      if (l.life <= 0) {
        this.lasers.splice(i, 1);
      }
    }

    // 3. Shield & Health recovery
    if (this.shieldRegenTimer < this.shieldRegenDelay) {
      this.shieldRegenTimer++;
    } else if (this.shield < this.maxShield) {
      this.shield = Math.min(this.maxShield, this.shield + this.shieldRegenRate);
    }

    // Fade shield bubble visual representation
    if (this.shieldAlpha > 0) {
      this.shieldAlpha -= 0.03;
    }
  }

  draw(ctx, camera) {
    // World coordinates to screen translation
    const sx = this.pos.x - camera.x;
    const sy = this.pos.y - camera.y;

    // Draw active lasers
    for (const l of this.lasers) {
      l.draw(ctx, camera);
    }

    const thrusting = (this.keys['w'] || this.keys['arrowup'] || (this.joystickActive && this.joystickVector.magnitude() > 0.1));

    // --- SLEEK INTERCEPTOR ---
    ctx.save();
    ctx.translate(sx, sy);

    // Power-up orbital ring
    if (this.powerUpType) {
      ctx.save();
      ctx.strokeStyle = this.powerUpType === 'triple' ? '#00E5FF' : (this.powerUpType === 'mega' ? '#FF5555' : '#80E8D0');
      ctx.lineWidth = 1.2;
      ctx.setLineDash([3, 6]);
      ctx.rotate(Date.now() * 0.003);
      ctx.beginPath();
      const ringRad = this.radius * (this.powerUpType === 'mega' ? 1.75 : 1.4);
      ctx.arc(0, 0, ringRad, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.rotate(this.angle);

    if (this.powerUpType === 'mega') {
      ctx.scale(1.5, 1.5);
    }

    // 1. Twin engine exhausts
    if (thrusting) {
      const flameLen = this.isBoosting ? (22 + Math.random() * 14) : (10 + Math.random() * 7);
      const flameColor = this.isBoosting ? '#00E5FF' : '#5B8AF0';
      const innerColor = this.isBoosting ? '#FFFFFF' : '#9BBCF0';
      ctx.save();
      ctx.shadowBlur = 18;
      ctx.shadowColor = flameColor;

      const gradL = ctx.createLinearGradient(-12, -4, -12 - flameLen, -4);
      gradL.addColorStop(0, innerColor);
      gradL.addColorStop(0.25, flameColor);
      gradL.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gradL;
      ctx.beginPath();
      ctx.moveTo(-12, -5.5);
      ctx.lineTo(-12 - flameLen, -4 - flameLen * 0.12);
      ctx.lineTo(-12 - flameLen, -4 + flameLen * 0.12);
      ctx.lineTo(-12, -2.5);
      ctx.closePath();
      ctx.fill();

      const gradR = ctx.createLinearGradient(-12, 4, -12 - flameLen, 4);
      gradR.addColorStop(0, innerColor);
      gradR.addColorStop(0.25, flameColor);
      gradR.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gradR;
      ctx.beginPath();
      ctx.moveTo(-12, 2.5);
      ctx.lineTo(-12 - flameLen, 4 - flameLen * 0.12);
      ctx.lineTo(-12 - flameLen, 4 + flameLen * 0.12);
      ctx.lineTo(-12, 5.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 2. Main hull — swept delta wing silhouette
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#141928';
    ctx.strokeStyle = '#1F2E48';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(18, 0);     // nose tip
    ctx.lineTo(5, -5);     // body-wing shoulder L
    ctx.lineTo(-5, -13);   // left wing tip
    ctx.lineTo(-12, -6);   // engine pod outer L
    ctx.lineTo(-14, -4);   // engine pod L
    ctx.lineTo(-14, 4);    // engine pod R
    ctx.lineTo(-12, 6);    // engine pod outer R
    ctx.lineTo(-5, 13);    // right wing tip
    ctx.lineTo(5, 5);      // body-wing shoulder R
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 3. Leading-edge accent glow lines
    ctx.shadowBlur = 8;
    ctx.shadowColor = '#5B8AF0';
    ctx.strokeStyle = 'rgba(91, 138, 240, 0.75)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(-5, -13);
    ctx.moveTo(18, 0);
    ctx.lineTo(-5, 13);
    ctx.stroke();

    // 4. Centre body panel
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#1C2840';
    ctx.strokeStyle = '#283E5C';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(13, 0);
    ctx.lineTo(4, -4.5);
    ctx.lineTo(-10, -4.5);
    ctx.lineTo(-10, 4.5);
    ctx.lineTo(4, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 5. Engine pods
    ctx.fillStyle = '#0C1422';
    ctx.strokeStyle = '#1A2840';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.roundRect(-13.5, -7, 7, 4, 1);
    ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(-13.5, 3, 7, 4, 1);
    ctx.fill(); ctx.stroke();

    // 6. Engine aperture glow
    const enginePower = thrusting ? (0.7 + Math.random() * 0.3) : 0.3;
    ctx.shadowBlur = thrusting ? 10 : 4;
    ctx.shadowColor = this.isBoosting ? '#00E5FF' : '#5B8AF0';
    ctx.fillStyle = this.isBoosting
      ? `rgba(0,229,255,${enginePower})`
      : `rgba(91,138,240,${enginePower})`;
    ctx.beginPath();
    ctx.arc(-13, -5, 2, 0, Math.PI * 2);
    ctx.arc(-13, 5, 2, 0, Math.PI * 2);
    ctx.fill();

    // 7. Cockpit eye — large expressive porthole
    const _eyeCfg = ({
      neutral: { iC: '#3B6FE0', iB: '#5B8AF0', pF: 0.50 },
      fear:    { iC: '#7AABF0', iB: '#A8CCFF', pF: 0.72 },
      angry:   { iC: '#C03818', iB: '#E05030', pF: 0.34 },
      sad:     { iC: '#3A58A0', iB: '#5878C0', pF: 0.42 },
      excited: { iC: '#40C890', iB: '#68E8B8', pF: 0.58 },
      hit:     { iC: '#A0B8F8', iB: '#D0DCFF', pF: 0.76 },
    })[this.emotionState] || { iC: '#3B6FE0', iB: '#5B8AF0', pF: 0.50 };

    const ex = 3, ey = 0, eyeR = 7;
    const px = this.currentPupilOffset.x;
    const py = this.currentPupilOffset.y;

    // Porthole metal frame
    ctx.fillStyle = '#0A1420';
    ctx.strokeStyle = '#253555';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(ex, ey, eyeR + 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Glow ring around porthole
    ctx.shadowBlur = 16;
    ctx.shadowColor = _eyeCfg.iB;
    ctx.strokeStyle = _eyeCfg.iB + 'AA';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(ex, ey, eyeR + 0.6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Interior clipped to eye circle
    ctx.save();
    ctx.beginPath();
    ctx.arc(ex, ey, eyeR, 0, Math.PI * 2);
    ctx.clip();

    // Sclera (deep space dark)
    ctx.fillStyle = '#020810';
    ctx.fillRect(ex - eyeR - 2, ey - eyeR - 2, eyeR * 2 + 4, eyeR * 2 + 4);

    // Iris radial gradient
    const _irisG = ctx.createRadialGradient(ex, ey, 0, ex, ey, eyeR * 0.92);
    _irisG.addColorStop(0, _eyeCfg.iB);
    _irisG.addColorStop(0.55, _eyeCfg.iC);
    _irisG.addColorStop(1, '#000816');
    ctx.fillStyle = _irisG;
    ctx.beginPath();
    ctx.arc(ex, ey, eyeR * 0.88, 0, Math.PI * 2);
    ctx.fill();

    // Pupil
    ctx.fillStyle = '#000B1E';
    ctx.beginPath();
    ctx.arc(ex + px, ey + py, eyeR * _eyeCfg.pF, 0, Math.PI * 2);
    ctx.fill();

    // Primary specular highlight
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.beginPath();
    ctx.arc(ex + px * 0.25 - 1.5, ey + py * 0.25 - 2.0, eyeR * 0.16, 0, Math.PI * 2);
    ctx.fill();

    // Secondary small glint
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.arc(ex + px * 0.3 + 2, ey + py * 0.3 + 1.8, eyeR * 0.07, 0, Math.PI * 2);
    ctx.fill();

    // Top eyelid — hull colour covers from top down
    if (this.currentTopLid > 0.005) {
      const tY = ey - eyeR + this.currentTopLid * eyeR * 2;
      ctx.fillStyle = '#141928';
      ctx.fillRect(ex - eyeR - 2, ey - eyeR - 2, eyeR * 2 + 4, tY - (ey - eyeR) + 2);
    }

    // Bottom eyelid
    if (this.currentBotLid > 0.005) {
      const bY = ey + eyeR - this.currentBotLid * eyeR * 2;
      ctx.fillStyle = '#141928';
      ctx.fillRect(ex - eyeR - 2, bY, eyeR * 2 + 4, eyeR + 3);
    }

    ctx.restore(); // end eye clip

    // 8. Fuselage spine
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(91, 138, 240, 0.2)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(-10, 0);
    ctx.lineTo(16, 0);
    ctx.stroke();

    ctx.restore(); // end spaceship transform

    // Shield bubble
    if (this.shieldAlpha > 0.05 && this.shield > 0) {
      ctx.save();
      ctx.strokeStyle = `rgba(91, 138, 240, ${this.shieldAlpha * 0.9})`;
      ctx.shadowBlur = 14;
      ctx.shadowColor = '#5B8AF0';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(sx, sy, this.radius * 1.55, 0, Math.PI * 2);
      ctx.stroke();

      const shieldGrad = ctx.createRadialGradient(sx, sy, this.radius, sx, sy, this.radius * 1.55);
      shieldGrad.addColorStop(0, 'rgba(91, 138, 240, 0)');
      shieldGrad.addColorStop(1, `rgba(91, 138, 240, ${this.shieldAlpha * 0.1})`);
      ctx.fillStyle = shieldGrad;
      ctx.beginPath();
      ctx.arc(sx, sy, this.radius * 1.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}
