import { Vector2D } from './physics.js';

class Particle {
  constructor(x, y, vx, vy, color, size, maxLife, type = 'normal') {
    this.pos = new Vector2D(x, y);
    this.vel = new Vector2D(vx, vy);
    this.color = color;
    this.size = size;
    this.life = maxLife;
    this.maxLife = maxLife;
    this.type = type; // 'normal', 'glow', 'star', 'text'
    this.textString = '';
  }

  update() {
    this.pos.add(this.vel);
    
    if (this.type === 'explosion') {
      this.vel.multiply(0.96);
    }
    
    this.life--;
  }

  draw(ctx, camera) {
    const sx = this.pos.x - camera.x;
    const sy = this.pos.y - camera.y;

    const ratio = this.life / this.maxLife;
    const alpha = Math.max(0, ratio);

    ctx.save();
    
    if (this.type === 'text') {
      ctx.fillStyle = this.color;
      ctx.globalAlpha = alpha;
      ctx.font = `bold ${this.size}px Outfit, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowBlur = 4;
      ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
      ctx.fillText(this.textString, sx, sy);
    } else {
      if (this.type === 'glow') {
        ctx.shadowBlur = this.size * 1.5;
        ctx.shadowColor = this.color;
      }

      ctx.fillStyle = this.color;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(sx, sy, this.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

export class ParticleSystem {
  constructor() {
    this.particles = [];
    this.stars = [];
    this.shootingStars = [];
  }

  initStars(galaxyWidth, galaxyHeight, count = 1000) {
    this.stars = [];
    for (let i = 0; i < count; i++) {
      this.stars.push({
        x: Math.random() * galaxyWidth - galaxyWidth / 2,
        y: Math.random() * galaxyHeight - galaxyHeight / 2,
        size: Math.random() * 1.5 + 0.5,
        color: `rgba(${200 + Math.floor(Math.random() * 55)}, ${200 + Math.floor(Math.random() * 55)}, 255, ${Math.random() * 0.7 + 0.3})`,
        parallax: Math.random() * 0.4 + 0.1 // speed multiplier relative to camera movement
      });
    }
  }

  update(screenWidth = 800, screenHeight = 600) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.update();
      if (p.life <= 0) {
        this.particles.splice(i, 1);
      }
    }

    // Update Shooting Stars
    this.updateShootingStars(screenWidth, screenHeight);
  }

  updateShootingStars(width, height) {
    // Spawning check
    if (Math.random() < 0.003 && this.shootingStars.length < 2) {
      // Spawn a shooting star drifting diagonally
      this.shootingStars.push({
        pos: new Vector2D(Math.random() * (width + 200), -50),
        vel: new Vector2D(-5 - Math.random() * 4, 5 + Math.random() * 4),
        length: 45 + Math.random() * 45,
        life: 140,
        maxLife: 140,
        color: Math.random() < 0.5 ? '#80DEEA' : '#B39DDB' // Cyan or Light Purple
      });
    }

    for (let i = this.shootingStars.length - 1; i >= 0; i--) {
      const ss = this.shootingStars[i];
      ss.pos.add(ss.vel);
      ss.life--;
      if (ss.life <= 0 || ss.pos.x < -200 || ss.pos.y > height + 100) {
        this.shootingStars.splice(i, 1);
      }
    }
  }

  drawShootingStars(ctx) {
    ctx.save();
    for (const ss of this.shootingStars) {
      const ratio = ss.life / ss.maxLife;
      ctx.strokeStyle = ss.color;
      ctx.globalAlpha = ratio * 0.7;
      ctx.lineWidth = 1.5;
      
      ctx.beginPath();
      ctx.moveTo(ss.pos.x, ss.pos.y);
      ctx.lineTo(ss.pos.x - ss.vel.x * 2.5, ss.pos.y - ss.vel.y * 2.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawStars(ctx, camera, screenWidth, screenHeight) {
    ctx.save();
    // Render static and parallax stars
    for (const star of this.stars) {
      // Calculate parallax position relative to camera
      // Parallax star offsets
      let sx = (star.x - camera.x * star.parallax) % screenWidth;
      let sy = (star.y - camera.y * star.parallax) % screenHeight;
      
      // Keep stars looping in the visible viewport
      if (sx < 0) sx += screenWidth;
      if (sy < 0) sy += screenHeight;

      ctx.fillStyle = star.color;
      ctx.beginPath();
      ctx.arc(sx, sy, star.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawParticles(ctx, camera) {
    for (const p of this.particles) {
      // Basic offscreen check
      const sx = p.pos.x - camera.x;
      const sy = p.pos.y - camera.y;
      if (sx > -50 && sx < ctx.canvas.width + 50 && sy > -50 && sy < ctx.canvas.height + 50) {
        p.draw(ctx, camera);
      }
    }
  }

  // --- Emitters ---

  emitThruster(x, y, angle, speed) {
    // Engine flame particles flow backwards from ship orientation
    const backAngle = angle + Math.PI + (Math.random() * 0.4 - 0.2);
    const speedMultiplier = speed * 0.5 + Math.random() * 2;
    const vx = Math.cos(backAngle) * speedMultiplier;
    const vy = Math.sin(backAngle) * speedMultiplier;
    
    // Electric blue thruster gradient
    const colors = [
      '#5B8AF0', // Electric blue
      '#3D6EDB', // Deep blue
      '#8AAEFF', // Light blue
      '#2A4A80'  // Dark blue
    ];
    const color = colors[Math.floor(Math.random() * colors.length)];
    const size = Math.random() * 3 + 1;
    const life = Math.random() * 20 + 10;
    
    this.particles.push(new Particle(x, y, vx, vy, color, size, life, 'normal'));
  }

  emitExplosion(x, y, baseColor, count = 25) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 5 + 1;
      const vx = Math.cos(angle) * speed;
      const vy = Math.sin(angle) * speed;
      const size = Math.random() * 4 + 1.5;
      const life = Math.random() * 30 + 15;
      
      const type = Math.random() > 0.4 ? 'glow' : 'explosion';
      this.particles.push(new Particle(x, y, vx, vy, baseColor, size, life, type));
    }
  }

  emitShieldRipple(x, y, color, radius) {
    // Emit a ring of particles expanding outwards slowly
    const count = 12;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const vx = Math.cos(angle) * 0.5;
      const vy = Math.sin(angle) * 0.5;
      const px = x + Math.cos(angle) * radius;
      const py = y + Math.sin(angle) * radius;
      const size = Math.random() * 2 + 1;
      const life = Math.random() * 15 + 10;
      
      this.particles.push(new Particle(px, py, vx, vy, color, size, life, 'glow'));
    }
  }

  emitWeaponSpark(x, y, angle, color) {
    const sparkAngle = angle + (Math.random() * 0.6 - 0.3);
    const speed = Math.random() * 3 + 2;
    const vx = Math.cos(sparkAngle) * speed;
    const vy = Math.sin(sparkAngle) * speed;
    const size = Math.random() * 1.5 + 0.5;
    const life = Math.random() * 10 + 5;
    
    this.particles.push(new Particle(x, y, vx, vy, color, size, life, 'normal'));
  }

  emitSpeedTrail(x, y, angle, speed) {
    if (speed < 1.4) return;
    const count = speed > 5 ? 2 : 1;
    for (let i = 0; i < count; i++) {
      const spread = (Math.random() - 0.5) * 0.5;
      const vx = Math.cos(angle + Math.PI + spread) * (0.2 + Math.random() * 0.3);
      const vy = Math.sin(angle + Math.PI + spread) * (0.2 + Math.random() * 0.3);
      const alpha = 0.35 + Math.random() * 0.25;
      const r = Math.floor(30 + Math.random() * 40);
      const g = Math.floor(55 + Math.random() * 50);
      const b = Math.floor(130 + Math.random() * 80);
      const color = `rgba(${r},${g},${b},${alpha.toFixed(2)})`;
      this.particles.push(new Particle(x, y, vx, vy, color, 1.2 + Math.random() * 0.9, 22 + Math.random() * 14, 'glow'));
    }
  }

  emitTurbo(x, y, angle, speed) {
    const backAngle = angle + Math.PI + (Math.random() * 0.4 - 0.2);
    const speedMultiplier = speed * 0.7 + Math.random() * 4 + 3;
    const vx = Math.cos(backAngle) * speedMultiplier;
    const vy = Math.sin(backAngle) * speedMultiplier;
    
    const colors = ['#00E5FF', '#80DEEA', '#FFFFFF', '#00B0FF'];
    const color = colors[Math.floor(Math.random() * colors.length)];
    const size = Math.random() * 4.5 + 1.5;
    const life = Math.random() * 25 + 15;
    
    this.particles.push(new Particle(x, y, vx, vy, color, size, life, 'glow'));
  }

  emitFloatingText(x, y, text, color = '#FFFFFF', size = 12) {
    const vx = (Math.random() - 0.5) * 1.2;
    const vy = -1.6 - Math.random() * 1.2; // float upwards
    const life = 60; // 1 second
    
    const p = new Particle(x, y, vx, vy, color, size, life, 'text');
    p.textString = text;
    this.particles.push(p);
  }
}
