import { Vector2D, checkCircleCollision } from './physics.js';

class EnemyLaser {
  constructor(x, y, angle, speed, color) {
    this.pos = new Vector2D(x, y);
    this.vel = new Vector2D(Math.cos(angle) * speed, Math.sin(angle) * speed);
    this.radius = 3;
    this.color = color;
    this.life = 80;
    this.damage = 6;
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

export class Enemy {
  constructor(planet, x = null, y = null) {
    this.planet = planet === 'flagship' ? null : planet; // Can be null for wandering space pirates!
    
    // Spawn enemy at a random angle outside the planet core or at specific coordinates
    if (planet === 'flagship') {
      this.pos = new Vector2D(x || 1000, y || 1000);
      this.anchor = new Vector2D(this.pos.x, this.pos.y);
      this.detectionRadius = 2500;
      this.color = '#B3261E'; // Hostile red
      this.laserColor = '#FF1744'; // Glowing laser red
    } else if (planet) {
      const spawnAngle = Math.random() * Math.PI * 2;
      const spawnDist = planet.radius + 60;
      this.pos = new Vector2D(
        planet.pos.x + Math.cos(spawnAngle) * spawnDist,
        planet.pos.y + Math.sin(spawnAngle) * spawnDist
      );
      this.anchor = planet.pos;
      this.detectionRadius = planet.gravityRadius;
      this.color = '#F2B8B5'; // M3 Hostile red
      this.laserColor = '#FF8A80'; // Bright light red
    } else {
      // Roaming pirate
      this.pos = new Vector2D(x || 0, y || 0);
      this.anchor = new Vector2D(this.pos.x, this.pos.y);
      this.detectionRadius = 280; // range of sight
      this.color = '#FFAB40'; // Space Pirate Orange
      this.laserColor = '#FFD54F'; // Yellow lasers
    }

    this.vel = new Vector2D(0, 0);
    
    // Choose ship types: scout, fighter, cruiser, pirate, flagship
    if (planet === 'flagship') {
      this.enemyType = 'flagship';
    } else if (planet) {
      const types = ['scout', 'fighter', 'cruiser'];
      const pIdx = planet.orbitIndex || 0;
      this.enemyType = types[pIdx % 3];
    } else {
      this.enemyType = 'pirate';
    }

    // Adjust ship stats by type
    if (this.enemyType === 'scout') {
      this.radius = 9;
      this.speed = 2.7;
      this.maxHealth = 35;
    } else if (this.enemyType === 'fighter') {
      this.radius = 12;
      this.speed = 2.1;
      this.maxHealth = 45;
    } else if (this.enemyType === 'cruiser') {
      this.radius = 17;
      this.speed = 1.4;
      this.maxHealth = 65;
    } else if (this.enemyType === 'flagship') {
      this.radius = 34;
      this.speed = 1.0;
      this.maxHealth = 300;
    } else {
      // pirate
      this.radius = 13;
      this.speed = 2.4;
      this.maxHealth = 50;
    }
    
    this.health = this.maxHealth;
    this.angle = 0;
    
    // Combat
    this.shootCooldown = 0;
    this.maxCooldown = this.enemyType === 'scout' ? 45 : (this.enemyType === 'cruiser' ? 70 : 55);
    this.lasers = [];
    this.patrolAngle = Math.random() * Math.PI * 2;
  }

  update(player, particles, engine) {
    // 1. Follow Player or Patrol
    const distToPlayer = this.pos.distance(player.pos);
    const playerDistToAnchor = player.pos.distance(this.anchor);
    
    // Stop chasing if player wanders too far from the sentinel's planet
    const isPlayerWithinLeash = !this.planet || playerDistToAnchor < this.detectionRadius * 1.15;
    
    // Calculate angle towards player
    this.angle = Math.atan2(player.pos.y - this.pos.y, player.pos.x - this.pos.x);

    if (distToPlayer < this.detectionRadius && player.health > 0 && isPlayerWithinLeash) {
      // Chase player: steering vector
      const desired = new Vector2D(player.pos.x - this.pos.x, player.pos.y - this.pos.y);
      desired.normalize().multiply(this.speed);
      
      // Interpolate velocity
      this.vel.set(
        this.vel.x * 0.95 + desired.x * 0.05,
        this.vel.y * 0.95 + desired.y * 0.05
      );
      this.pos.add(this.vel);

      // Fire weapon at player
      if (this.shootCooldown <= 0) {
        this.shoot(particles);
      }
    } else {
      // Orbit anchor point (patrol mode)
      this.patrolAngle += 0.012;
      const radius = this.planet ? (this.planet.radius + 70) : 120;
      const targetX = this.anchor.x + Math.cos(this.patrolAngle) * radius;
      const targetY = this.anchor.y + Math.sin(this.patrolAngle) * radius;
      
      const desired = new Vector2D(targetX - this.pos.x, targetY - this.pos.y);
      desired.normalize().multiply(this.speed * 0.8);
      
      this.vel.set(
        this.vel.x * 0.9 + desired.x * 0.1,
        this.vel.y * 0.9 + desired.y * 0.1
      );
      this.pos.add(this.vel);
    }

    // Cooldown ticks
    if (this.shootCooldown > 0) this.shootCooldown--;

    // Update lasers
    for (let i = this.lasers.length - 1; i >= 0; i--) {
      const l = this.lasers[i];
      l.update();
      
      // Check laser hitting player
      if (checkCircleCollision(l.pos, l.radius, player.pos, player.radius)) {
        player.takeDamage(l.damage);
        if (particles) {
          particles.emitShieldRipple(player.pos.x, player.pos.y, '#A8C7FA', player.radius);
          particles.emitExplosion(l.pos.x, l.pos.y, '#A8C7FA', 4);
        }
        if (engine) {
          engine.screenShake = 6;
        }
        this.lasers.splice(i, 1);
        continue;
      }

      if (l.life <= 0) {
        this.lasers.splice(i, 1);
      }
    }
  }

  shoot(particles) {
    this.shootCooldown = this.maxCooldown + Math.random() * 15; // slightly randomize delay
    
    // Spawn projectile from front center of the drone
    const bulletX = this.pos.x + Math.cos(this.angle) * this.radius;
    const bulletY = this.pos.y + Math.sin(this.angle) * this.radius;
    const bulletSpeed = 6.5;
    
    if (this.enemyType === 'flagship') {
      // Triple fire spread!
      const angles = [this.angle - 0.25, this.angle, this.angle + 0.25];
      angles.forEach(ang => {
        const l = new EnemyLaser(bulletX, bulletY, ang, bulletSpeed, this.laserColor);
        l.damage = 10; // Boss deals slightly more damage per hit
        this.lasers.push(l);
        if (particles) {
          particles.emitWeaponSpark(bulletX, bulletY, ang, this.laserColor);
        }
      });
    } else {
      const l = new EnemyLaser(bulletX, bulletY, this.angle, bulletSpeed, this.laserColor);
      this.lasers.push(l);
      if (particles) {
        particles.emitWeaponSpark(bulletX, bulletY, this.angle, this.laserColor);
      }
    }
  }

  takeDamage(amount, particles) {
    this.health -= amount;
    if (this.health < 0) this.health = 0;
    
    if (particles) {
      particles.emitExplosion(this.pos.x, this.pos.y, this.color, 5);
    }
  }

  draw(ctx, camera) {
    const sx = this.pos.x - camera.x;
    const sy = this.pos.y - camera.y;

    // Draw active lasers
    for (const l of this.lasers) {
      l.draw(ctx, camera);
    }

    // Draw spaceship hull based on enemyType
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(this.angle);

    ctx.shadowBlur = 10;
    ctx.shadowColor = this.color;
    ctx.fillStyle = this.color;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.4)';
    ctx.lineWidth = 1.2;

    if (this.enemyType === 'scout') {
      // 1. Sleek capsule scout
      ctx.beginPath();
      ctx.ellipse(0, 0, this.radius * 1.2, this.radius * 0.75, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      
      // Teal side wings
      ctx.fillStyle = '#00E5FF';
      ctx.beginPath();
      ctx.moveTo(-this.radius * 0.3, -this.radius * 0.7);
      ctx.lineTo(-this.radius * 0.8, -this.radius * 1.3);
      ctx.lineTo(this.radius * 0.2, -this.radius * 0.7);
      ctx.closePath();
      ctx.moveTo(-this.radius * 0.3, this.radius * 0.7);
      ctx.lineTo(-this.radius * 0.8, this.radius * 1.3);
      ctx.lineTo(this.radius * 0.2, this.radius * 0.7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Glowing lens
      ctx.fillStyle = '#E0F7FA';
      ctx.beginPath();
      ctx.arc(this.radius * 0.6, 0, 2.5, 0, Math.PI * 2);
      ctx.fill();

    } else if (this.enemyType === 'fighter') {
      // 2. Interceptor fighter
      ctx.beginPath();
      ctx.moveTo(this.radius * 1.1, 0);
      ctx.lineTo(-this.radius * 0.2, -this.radius * 0.5);
      ctx.lineTo(-this.radius * 0.9, -this.radius * 0.9);
      ctx.lineTo(-this.radius * 0.6, -this.radius * 0.25);
      ctx.lineTo(-this.radius * 0.6, this.radius * 0.25);
      ctx.lineTo(-this.radius * 0.9, this.radius * 0.9);
      ctx.lineTo(-this.radius * 0.2, this.radius * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Thruster flare
      ctx.fillStyle = '#40C4FF';
      ctx.beginPath();
      const flare = 4 + Math.random() * 5;
      ctx.moveTo(-this.radius * 0.6, -3);
      ctx.lineTo(-this.radius * 0.6 - flare, 0);
      ctx.lineTo(-this.radius * 0.6, 3);
      ctx.closePath();
      ctx.fill();

      // Cockpit dome
      ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.beginPath();
      ctx.ellipse(this.radius * 0.2, 0, 4, 2, 0, 0, Math.PI * 2);
      ctx.fill();

    } else if (this.enemyType === 'cruiser') {
      // 3. Heavy armored cruiser
      ctx.beginPath();
      ctx.moveTo(this.radius * 1.2, 0);
      ctx.lineTo(this.radius * 0.5, -this.radius * 0.45);
      ctx.lineTo(-this.radius * 0.5, -this.radius * 0.8);
      ctx.lineTo(-this.radius * 1.0, -this.radius * 0.4);
      ctx.lineTo(-this.radius * 0.7, 0);
      ctx.lineTo(-this.radius * 1.0, this.radius * 0.4);
      ctx.lineTo(-this.radius * 0.5, this.radius * 0.8);
      ctx.lineTo(this.radius * 0.5, this.radius * 0.45);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Core engine flare
      ctx.fillStyle = '#FF9100';
      const flare1 = 5 + Math.random() * 6;
      ctx.beginPath();
      ctx.moveTo(-this.radius * 0.85, -this.radius * 0.25);
      ctx.lineTo(-this.radius * 0.85 - flare1, -this.radius * 0.25);
      ctx.lineTo(-this.radius * 0.85, -this.radius * 0.05);
      ctx.closePath();
      ctx.moveTo(-this.radius * 0.85, this.radius * 0.05);
      ctx.lineTo(-this.radius * 0.85 - flare1, this.radius * 0.25);
      ctx.lineTo(-this.radius * 0.85, this.radius * 0.25);
      ctx.closePath();
      ctx.fill();

      // Glowing crystal core
      ctx.fillStyle = '#FF5252';
      ctx.beginPath();
      ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();

    } else if (this.enemyType === 'flagship') {
      // 5. Flagship Dreadnought
      ctx.beginPath();
      ctx.moveTo(this.radius * 1.3, 0); // nose
      ctx.lineTo(-this.radius * 0.2, -this.radius * 0.5);
      ctx.lineTo(-this.radius * 0.4, -this.radius * 0.9); // back wing left
      ctx.lineTo(-this.radius * 1.2, -this.radius * 0.9); // back wing tip left
      ctx.lineTo(-this.radius * 0.8, -this.radius * 0.3);
      ctx.lineTo(-this.radius * 1.0, 0); // center rear
      ctx.lineTo(-this.radius * 0.8, this.radius * 0.3);
      ctx.lineTo(-this.radius * 1.2, this.radius * 0.9); // back wing tip right
      ctx.lineTo(-this.radius * 0.4, this.radius * 0.9); // back wing right
      ctx.lineTo(-this.radius * 0.2, this.radius * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Giant glowing engine flare
      ctx.fillStyle = '#FF3D00';
      const flareSize = 10 + Math.random() * 12;
      ctx.beginPath();
      ctx.moveTo(-this.radius * 1.0, -this.radius * 0.15);
      ctx.lineTo(-this.radius * 1.0 - flareSize, 0);
      ctx.lineTo(-this.radius * 1.0, this.radius * 0.15);
      ctx.closePath();
      ctx.fill();

      // Wing flares
      ctx.fillStyle = '#FF9100';
      ctx.beginPath();
      ctx.moveTo(-this.radius * 1.2, -this.radius * 0.8);
      ctx.lineTo(-this.radius * 1.2 - flareSize * 0.5, -this.radius * 0.8);
      ctx.lineTo(-this.radius * 1.2, -this.radius * 0.7);
      ctx.closePath();
      ctx.moveTo(-this.radius * 1.2, this.radius * 0.7);
      ctx.lineTo(-this.radius * 1.2 - flareSize * 0.5, this.radius * 0.8);
      ctx.lineTo(-this.radius * 1.2, this.radius * 0.8);
      ctx.closePath();
      ctx.fill();

      // Giant cockpit eye
      ctx.fillStyle = '#E0F7FA';
      ctx.beginPath();
      ctx.arc(this.radius * 0.5, 0, 8, 0, Math.PI * 2);
      ctx.fill();
      
      // Pupil looking at player
      ctx.fillStyle = '#FF1744';
      ctx.beginPath();
      ctx.arc(this.radius * 0.5 + 3, 0, 4, 0, Math.PI * 2);
      ctx.fill();

    } else {
      // 4. Pirate Raider (Bat-wing dagger)
      ctx.beginPath();
      ctx.moveTo(this.radius * 1.1, 0);
      ctx.lineTo(-this.radius * 0.2, -this.radius * 0.6);
      ctx.lineTo(-this.radius * 1.1, -this.radius * 0.9);
      ctx.lineTo(-this.radius * 0.5, -this.radius * 0.2);
      ctx.lineTo(-this.radius * 0.7, 0);
      ctx.lineTo(-this.radius * 0.5, this.radius * 0.2);
      ctx.lineTo(-this.radius * 1.1, this.radius * 0.9);
      ctx.lineTo(-this.radius * 0.2, this.radius * 0.6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Pirate orange engine core
      ctx.fillStyle = '#FFD54F';
      ctx.beginPath();
      ctx.arc(-this.radius * 0.15, 0, 3, 0, Math.PI * 2);
      ctx.fill();

      // Cockpit laser window shield
      ctx.fillStyle = '#FF1744';
      ctx.beginPath();
      ctx.moveTo(this.radius * 0.3, -2);
      ctx.lineTo(this.radius * 0.7, 0);
      ctx.lineTo(this.radius * 0.3, 2);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();

    // Draw health bar overlay above ship
    if (this.health < this.maxHealth) {
      const barWidth = 24;
      const barHeight = 3;
      const bx = sx - barWidth / 2;
      const by = sy - this.radius - 8;

      ctx.save();
      // Background bar
      ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
      ctx.fillRect(bx, by, barWidth, barHeight);
      
      // Health filling
      const healthRatio = this.health / this.maxHealth;
      ctx.fillStyle = this.color;
      ctx.fillRect(bx, by, barWidth * healthRatio, barHeight);
      ctx.restore();
    }
  }
}
