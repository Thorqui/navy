import { Vector2D } from './physics.js';

export class Planet {
  constructor(project) {
    this.id = project.id;
    this.name = project.planetName;
    this.title = project.title;
    this.radius = project.planetRadius;
    
    // Orbit coordinates around (0, 0)
    this.orbitRadius = project.orbitRadius;
    this.orbitSpeed = project.orbitSpeed;
    this.orbitAngle = Math.random() * Math.PI * 2;
    this.pos = new Vector2D(
      Math.cos(this.orbitAngle) * this.orbitRadius,
      Math.sin(this.orbitAngle) * this.orbitRadius
    );
    
    this.color = project.color; // visual secondary accent color
    this.planetColor = project.planetColor; // primary core color
    this.type = project.planetType;

    // Gravity field properties
    this.gravityRadius = this.radius * 5;
    this.gravityMass = this.radius * 20;

    // Progress state
    this.unlocked = false;
    this.enemySpawned = false;

    // Custom atmospheric ring rotation
    this.ringRotation = Math.random() * Math.PI;
    this.pulseState = 0;

    // Damage state
    this.damageLevel = 0;   // 0 = pristine, 1 = critical
    this.hitFlash = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    // Deterministic crack geometry seeded at construction
    this.crackSeeds = Array.from({ length: 6 }, () => ({
      angle: Math.random() * Math.PI * 2,
      length: 0.5 + Math.random() * 0.45,
      branch: Math.random() * 0.4 - 0.2,
      branchLen: 0.2 + Math.random() * 0.25
    }));

    // Orbiting rocks (asteroids) for selected planets
    this.asteroids = [];
    if (this.id === 'planet-omega' || this.id === 'planet-vulcan' || this.id === 'planet-zenith') {
      const asteroidCount = 3 + Math.floor(Math.random() * 3); // 3 to 5 rocks
      for (let i = 0; i < asteroidCount; i++) {
        this.asteroids.push({
          orbitRadius: this.radius + 24 + Math.random() * 26,
          orbitSpeed: (0.012 + Math.random() * 0.018) * (Math.random() < 0.5 ? 1 : -1), // CW or CCW
          orbitAngle: Math.random() * Math.PI * 2,
          radius: 3.5 + Math.random() * 4.5,
          pos: new Vector2D(0, 0),
          color: '#8D6E63', // Grey/brown rock color
          strokeColor: '#5D4037',
          // Irregular octagon points
          points: Array.from({ length: 8 }, (_, idx) => {
            const angle = (idx / 8) * Math.PI * 2;
            const distScale = 0.65 + Math.random() * 0.45;
            return { x: Math.cos(angle) * distScale, y: Math.sin(angle) * distScale };
          })
        });
      }
    }
  }

  registerHit(currentHp, maxHp) {
    this.damageLevel = Math.max(this.damageLevel, 1 - currentHp / maxHp);
    this.hitFlash = 22;
  }

  update() {
    // 1. Orbital position calculation
    this.orbitAngle += this.orbitSpeed;
    this.pos.x = Math.cos(this.orbitAngle) * this.orbitRadius;
    this.pos.y = Math.sin(this.orbitAngle) * this.orbitRadius;

    // Pulsate gravity rings visually
    this.pulseState += 0.02;

    // Damage shake decay
    if (this.hitFlash > 0) {
      this.hitFlash--;
      const intensity = (this.hitFlash / 22) * 4 * this.damageLevel;
      this.shakeX = (Math.random() - 0.5) * intensity;
      this.shakeY = (Math.random() - 0.5) * intensity;
    } else {
      this.shakeX = 0;
      this.shakeY = 0;
    }

    // Update asteroids coordinates relative to planet pos
    this.asteroids.forEach(ast => {
      ast.orbitAngle += ast.orbitSpeed;
      ast.pos.x = this.pos.x + Math.cos(ast.orbitAngle) * ast.orbitRadius;
      ast.pos.y = this.pos.y + Math.sin(ast.orbitAngle) * ast.orbitRadius;
    });
  }

  drawOrbitLine(ctx, camera) {
    // Drawn centered on the sun (0, 0)
    const sx = 0 - camera.x;
    const sy = 0 - camera.y;

    ctx.save();
    ctx.strokeStyle = 'rgba(91, 138, 240, 0.07)';
    ctx.lineWidth = 1;
    ctx.setLineDash([6, 12]);
    ctx.beginPath();
    ctx.arc(sx, sy, this.orbitRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  draw(ctx, camera) {
    const sx = this.pos.x - camera.x + this.shakeX;
    const sy = this.pos.y - camera.y + this.shakeY;

    // 1. Draw Gravity Ring Field
    ctx.save();
    const pulseFactor = 0.05 * Math.sin(this.pulseState);
    const gRadius = this.gravityRadius * (1 + pulseFactor);
    
    if (this.unlocked) {
      // Safe, inviting gravity ring (faint glowing teal/cyan blue)
      ctx.strokeStyle = 'rgba(168, 199, 250, 0.15)';
      ctx.setLineDash([4, 12]);
    } else {
      // Warning hostile zone ring (pulsing orange/red)
      ctx.strokeStyle = 'rgba(242, 184, 181, 0.25)';
      ctx.setLineDash([6, 6]);
    }
    
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(sx, sy, gRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // 2. Draw Planet Sphere with Volumetric Lighting
    // Light source is at (0,0) (the Sun), so light angle points from (0,0) to planet pos
    const lightAngle = Math.atan2(this.pos.y, this.pos.x) + Math.PI; // pointing inwards

    ctx.save();
    
    // Draw atmospheric glow glow
    ctx.shadowBlur = this.radius * 0.7;
    ctx.shadowColor = this.color;
    
    // Planet base circle
    ctx.fillStyle = this.planetColor;
    ctx.beginPath();
    ctx.arc(sx, sy, this.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Volumetric shadow overlay
    // Create a shadow gradient offset away from the Sun
    ctx.save();
    const shadowOffsetDist = this.radius * 0.25;
    const shadowX = sx + Math.cos(lightAngle + Math.PI) * shadowOffsetDist;
    const shadowY = sy + Math.sin(lightAngle + Math.PI) * shadowOffsetDist;
    
    const volumeGrad = ctx.createRadialGradient(
      sx + Math.cos(lightAngle) * (this.radius * 0.3),
      sy + Math.sin(lightAngle) * (this.radius * 0.3),
      this.radius * 0.1,
      shadowX,
      shadowY,
      this.radius * 1.1
    );
    volumeGrad.addColorStop(0, 'rgba(255, 255, 255, 0.15)'); // sun reflection highlight
    volumeGrad.addColorStop(0.5, 'rgba(0, 0, 0, 0)');
    volumeGrad.addColorStop(1, 'rgba(0, 0, 0, 0.9)'); // deep space shadow
    
    ctx.fillStyle = volumeGrad;
    ctx.beginPath();
    ctx.arc(sx, sy, this.radius + 0.5, 0, Math.PI * 2); // slightly larger to prevent artifacts
    ctx.fill();
    ctx.restore();

    // 2.5 Damage effects
    if (this.damageLevel > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(sx, sy, this.radius, 0, Math.PI * 2);
      ctx.clip();

      // Heat tint overlay: orange → red as damage increases
      const heatAlpha = this.damageLevel * 0.45;
      const r = Math.round(255);
      const g = Math.round(100 * (1 - this.damageLevel));
      ctx.fillStyle = `rgba(${r},${g},0,${heatAlpha.toFixed(2)})`;
      ctx.fillRect(sx - this.radius - 2, sy - this.radius - 2, this.radius * 2 + 4, this.radius * 2 + 4);

      // Crack lines (drawn clipped to planet circle)
      const crackAlpha = Math.min(1, this.damageLevel * 1.4);
      ctx.strokeStyle = `rgba(255,180,50,${(crackAlpha * 0.7).toFixed(2)})`;
      ctx.lineWidth = 1.1;
      ctx.shadowBlur = 4;
      ctx.shadowColor = '#FF8800';
      const visibleCracks = Math.ceil(this.crackSeeds.length * this.damageLevel);
      for (let ci = 0; ci < visibleCracks; ci++) {
        const cs = this.crackSeeds[ci];
        const startX = sx + Math.cos(cs.angle) * this.radius * 0.15;
        const startY = sy + Math.sin(cs.angle) * this.radius * 0.15;
        const endX = sx + Math.cos(cs.angle) * this.radius * cs.length;
        const endY = sy + Math.sin(cs.angle) * this.radius * cs.length;
        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.lineTo(endX, endY);
        // Branch
        const midX = (startX + endX) / 2;
        const midY = (startY + endY) / 2;
        const bAngle = cs.angle + cs.branch;
        ctx.moveTo(midX, midY);
        ctx.lineTo(midX + Math.cos(bAngle) * this.radius * cs.branchLen, midY + Math.sin(bAngle) * this.radius * cs.branchLen);
        ctx.stroke();
      }
      ctx.shadowBlur = 0;

      // Hit flash — white burst
      if (this.hitFlash > 12) {
        const flashAlpha = ((this.hitFlash - 12) / 10) * 0.5;
        ctx.fillStyle = `rgba(255,200,100,${flashAlpha.toFixed(2)})`;
        ctx.fillRect(sx - this.radius - 2, sy - this.radius - 2, this.radius * 2 + 4, this.radius * 2 + 4);
      }
      ctx.restore();

      // Damage glow ring (replaces normal atmosphere)
      if (this.damageLevel > 0.3) {
        ctx.save();
        const glowR = this.radius * (1.1 + 0.08 * Math.sin(this.pulseState * 3));
        ctx.shadowBlur = this.radius * 0.8 * this.damageLevel;
        ctx.shadowColor = this.damageLevel > 0.7 ? '#FF2200' : '#FF6600';
        ctx.strokeStyle = this.damageLevel > 0.7 ? 'rgba(255,50,0,0.35)' : 'rgba(255,120,0,0.28)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sx, sy, glowR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 3. Draw Planet specific traits (e.g. Saturn Rings)
    if (this.id === 'planet-zenith') {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(this.ringRotation);
      ctx.strokeStyle = 'rgba(255, 216, 228, 0.3)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      // Ellipse ring
      ctx.ellipse(0, 0, this.radius * 1.7, this.radius * 0.2, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    
    if (this.id === 'planet-omega') {
      // Draw grid pattern lines on it
      ctx.save();
      ctx.strokeStyle = 'rgba(208, 188, 255, 0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(sx, sy, this.radius * 0.7, 0, Math.PI, true);
      ctx.stroke();
      ctx.restore();
    }

    // 4. Planet labels — monospace, technical
    ctx.save();
    ctx.font = '500 9px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(192, 208, 255, 0.82)';
    ctx.textAlign = 'center';
    ctx.shadowBlur = 6;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
    ctx.fillText(this.name.toUpperCase(), sx, sy - this.radius - 10);

    // Status dot indicator
    const dotY = sy + this.radius + 13;
    ctx.shadowBlur = 0;
    if (this.unlocked) {
      ctx.fillStyle = '#80E8D0';
      ctx.shadowBlur = 6;
      ctx.shadowColor = '#80E8D0';
      ctx.beginPath();
      ctx.arc(sx, dotY, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(128, 232, 208, 0.35)';
      ctx.lineWidth = 1;
      ctx.shadowBlur = 0;
      ctx.beginPath();
      ctx.arc(sx, dotY, 5.5, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.strokeStyle = 'rgba(255, 107, 107, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(sx - 3.5, dotY - 3.5);
      ctx.lineTo(sx + 3.5, dotY + 3.5);
      ctx.moveTo(sx + 3.5, dotY - 3.5);
      ctx.lineTo(sx - 3.5, dotY + 3.5);
      ctx.stroke();
    }
    ctx.restore();

    // Draw Orbiting Asteroids
    this.asteroids.forEach(ast => {
      const ax = ast.pos.x - camera.x;
      const ay = ast.pos.y - camera.y;

      ctx.save();
      ctx.translate(ax, ay);
      ctx.fillStyle = ast.color;
      ctx.strokeStyle = ast.strokeColor;
      ctx.lineWidth = 1;
      
      // Draw a custom rocky polygon shape
      ctx.beginPath();
      ast.points.forEach((p, idx) => {
        const px = p.x * ast.radius;
        const py = p.y * ast.radius;
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    });
  }
}
