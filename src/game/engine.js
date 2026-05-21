import { Vector2D, calculateGravity, checkCircleCollision } from './physics.js';
import { Player } from './player.js';
import { Planet } from './planet.js';
import { Enemy } from './enemy.js';
import { ParticleSystem } from './particles.js';
import { PROJECTS_DATA } from '../ui/data.js';

export class GameEngine {
  constructor(canvasId, uiCallbacks) {
    this.canvas = document.getElementById(canvasId);
    this.ctx = this.canvas.getContext('2d');
    
    // UI HUD update callback functions
    this.uiCallbacks = uiCallbacks;

    // Game limits
    this.galaxyRadius = 15000;

    // Entities
    this.player = new Player(150, 150); // Start near the solar core
    this.planets = PROJECTS_DATA.map(p => new Planet(p));
    this.enemies = []; // Spawns dynamically
    this.deepSpaceAsteroids = []; // Procedural drifting rocks in deep space
    this.debris = []; // Physics chunks from destroyed enemies
    this.particles = new ParticleSystem();
    this.powerUps = []; // Active powerups dropped in space

    // Easter Egg: Space Cat Astronaut capsule
    this.spaceCat = {
      pos: new Vector2D(1100, -1100),
      radius: 24,
      rotation: 0,
      visited: false
    };

    // Easter Egg: Retro Arkanoid Arcade Cabinet Station
    this.arkanoidAnomaly = {
      pos: new Vector2D(-3000, -3000),
      radius: 40,
      rotation: 0
    };

    // Camera viewport offset
    this.camera = new Vector2D(0, 0);
    this.screenShake = 0;
    this.cameraZoom = 1.0;
    this.cameraZoomTarget = 1.0;

    // Score, Credits & Combos
    this.score = 0;
    this.credits = 0;
    this.comboCount = 0;
    this.comboTimer = 0;
    this.slowMoTimer = 0;
    this._slowMoFrame = 0;
    this.upgrades = { maxSpeed: 0, maxHealth: 0, damage: 0, shieldRegen: 0 };

    // Achievements & hidden easter egg tracking
    this.achievements = new Set();
    this.totalKills = 0;
    this.continuousTurboFrames = 0;
    this.asteroidChainKills = 0; // medium/small splits destroyed in sequence

    // Audio context (Web Audio API for synthesised retro sounds)
    this.audioCtx = null;
    this.soundEnabled = true;

    // Running state
    this.isRunning = false;
    this.gameState = 'menu'; // 'menu', 'intro', or 'playing'
    this.flashAlpha = 0;

    // Track locked/unlocked progress
    this.loadProgress();

    this.resizeCanvas();
    this.particles.initStars(this.canvas.width * 2, this.canvas.height * 2, 400);

    // Bind event listeners
    window.addEventListener('resize', () => this.resizeCanvas());
    window.addEventListener('click', (e) => {
      if (this.gameState === 'intro') {
        const mx = e.clientX;
        const my = e.clientY;
        const btnX = this.canvas.width - 150;
        const btnY = 25;
        const btnW = 120;
        const btnH = 34;
        if (mx >= btnX && mx <= btnX + btnW && my >= btnY && my <= btnY + btnH) {
          this.exitWormhole();
        }
      }
    });

    // Spawn initial roaming pirates
    for (let i = 0; i < 3; i++) {
      this.spawnRoamingEnemy();
    }
  }

  resizeCanvas() {
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
    
    // Center camera initially on player
    this.camera.x = this.player.pos.x - this.canvas.width / 2;
    this.camera.y = this.player.pos.y - this.canvas.height / 2;
  }

  start() {
    if (!this.isRunning) {
      this.isRunning = true;
      if (this.gameState === 'menu') {
        this.initWormholeTutorial();
      }
      this.loop();
    }
  }

  stop() {
    this.isRunning = false;
  }

  toggleSound(enabled) {
    this.soundEnabled = enabled;
  }

  loadProgress() {
    const saved = localStorage.getItem('space_portfolio_unlocked');
    if (saved) {
      const unlockedIds = JSON.parse(saved);
      this.planets.forEach(p => {
        if (unlockedIds.includes(p.id)) {
          p.unlocked = true;
        }
      });
    }

    const savedScore = localStorage.getItem('space_arcade_score');
    this.score = savedScore ? parseInt(savedScore, 10) : 0;

    const savedCredits = localStorage.getItem('space_arcade_credits');
    this.credits = savedCredits ? parseInt(savedCredits, 10) : 0;

    const savedUpgrades = localStorage.getItem('space_arcade_upgrades');
    this.upgrades = savedUpgrades ? JSON.parse(savedUpgrades) : { maxSpeed: 0, maxHealth: 0, damage: 0, shieldRegen: 0 };

    this.flagshipSpawned = localStorage.getItem('space_arcade_flagship_spawned') === 'true';
    this.applyUpgrades();
    this.updateHUDProgress();
  }

  saveProgress() {
    const unlockedIds = this.planets.filter(p => p.unlocked).map(p => p.id);
    localStorage.setItem('space_portfolio_unlocked', JSON.stringify(unlockedIds));
    localStorage.setItem('space_arcade_score', this.score);
    localStorage.setItem('space_arcade_credits', this.credits);
    localStorage.setItem('space_arcade_upgrades', JSON.stringify(this.upgrades));
    localStorage.setItem('space_arcade_flagship_spawned', this.flagshipSpawned);
    this.updateHUDProgress();
  }

  applyUpgrades() {
    if (!this.player) return;
    this.player.maxSpeed = 6.5 + this.upgrades.maxSpeed * 0.5;
    this.player.maxHealth = 100 + this.upgrades.maxHealth * 20;
    this.player.maxShield = 100 + this.upgrades.maxHealth * 20; // shield scales with health upgrades too!
    this.player.shieldRegenRate = 0.15 + this.upgrades.shieldRegen * 0.05;
    this.player.damageLevelMultiplier = 1.0 + this.upgrades.damage * 0.15;
  }

  resetProgress() {
    this.planets.forEach(p => {
      p.unlocked = false;
      p.enemySpawned = false;
    });
    this.enemies = [];
    this.deepSpaceAsteroids = [];
    this.debris = [];
    this.powerUps = [];
    if (this.spaceCat) this.spaceCat.visited = false;
    
    this.score = 0;
    this.credits = 0;
    this.upgrades = { maxSpeed: 0, maxHealth: 0, damage: 0, shieldRegen: 0 };
    this.flagshipSpawned = false;
    this.applyUpgrades();
    
    localStorage.removeItem('space_portfolio_unlocked');
    localStorage.removeItem('space_arcade_flagship_spawned');
    localStorage.removeItem('space_arcade_score');
    localStorage.removeItem('space_arcade_credits');
    localStorage.removeItem('space_arcade_upgrades');
    
    this.player.respawn(150, 150);
    this.playSynthSound('respawn');
    this.updateHUDProgress();
    
    // Spawn initial roaming pirates
    for (let i = 0; i < 3; i++) {
      this.spawnRoamingEnemy();
    }
  }

  spawnRoamingEnemy() {
    let anchorX = 0;
    let anchorY = 0;
    
    // Spawn around player if they are far from the core
    if (this.player && this.player.pos.magnitude() > 1000) {
      anchorX = this.player.pos.x;
      anchorY = this.player.pos.y;
    }

    const angle = Math.random() * Math.PI * 2;
    // Spawn between 550px (just offscreen) and 1000px away
    const dist = 550 + Math.random() * 450;
    const x = anchorX + Math.cos(angle) * dist;
    const y = anchorY + Math.sin(angle) * dist;

    // Make sure it is within the galaxy limit
    if (new Vector2D(x, y).magnitude() < this.galaxyRadius) {
      // Avoid spawning right on top of player
      if (this.player.pos.distance(new Vector2D(x, y)) > 260) {
        const pirate = new Enemy(null, x, y);
        this.enemies.push(pirate);
      }
    }
  }

  spawnDeepSpaceAsteroid() {
    let anchorX = 0;
    let anchorY = 0;
    
    if (this.player && this.player.pos.magnitude() > 1000) {
      anchorX = this.player.pos.x;
      anchorY = this.player.pos.y;
    }

    const angle = Math.random() * Math.PI * 2;
    const dist = 600 + Math.random() * 500;
    const x = anchorX + Math.cos(angle) * dist;
    const y = anchorY + Math.sin(angle) * dist;

    // Drifting velocity
    const driftAngle = Math.random() * Math.PI * 2;
    const driftSpeed = 0.2 + Math.random() * 0.4;
    const vel = new Vector2D(Math.cos(driftAngle) * driftSpeed, Math.sin(driftAngle) * driftSpeed);

    if (new Vector2D(x, y).magnitude() < this.galaxyRadius) {
      this.deepSpaceAsteroids.push(this._makeAsteroid(x, y, vel.x, vel.y, 'large'));
    }
  }

  _makeAsteroid(x, y, vx, vy, size) {
    const sizeMap = { large: { r: 9 + Math.random() * 7, hp: 2 }, medium: { r: 4 + Math.random() * 4, hp: 1 }, small: { r: 2 + Math.random() * 2.5, hp: 1 } };
    const s = sizeMap[size] || sizeMap.large;
    return {
      pos: new Vector2D(x, y),
      vel: new Vector2D(vx, vy),
      radius: s.r,
      rotation: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * (size === 'large' ? 0.02 : 0.05),
      color: size === 'large' ? '#8D6E63' : size === 'medium' ? '#A1887F' : '#BCAAA4',
      strokeColor: size === 'large' ? '#5D4037' : '#795548',
      size,
      hp: s.hp,
      hitFlash: 0,
      points: Array.from({ length: 8 }, (_, idx) => {
        const a = (idx / 8) * Math.PI * 2;
        const d = 0.6 + Math.random() * 0.45;
        return { x: Math.cos(a) * d, y: Math.sin(a) * d };
      })
    };
  }

  _spawnEnemyDebris(enemy) {
    const count = 3 + Math.floor(Math.random() * 2);
    const baseColor = enemy.color || '#F2B8B5';
    const life = 400 + Math.floor(Math.random() * 200);
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.5 + Math.random() * 2.5;
      const r = 3 + Math.random() * 4;
      this.debris.push({
        pos: new Vector2D(enemy.pos.x + (Math.random() - 0.5) * 8, enemy.pos.y + (Math.random() - 0.5) * 8),
        vel: new Vector2D(Math.cos(angle) * speed, Math.sin(angle) * speed),
        radius: r,
        rotation: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.1,
        color: baseColor,
        strokeColor: 'rgba(0,0,0,0.6)',
        life,
        maxLife: life,
        points: Array.from({ length: 6 }, (_, idx) => {
          const a = (idx / 6) * Math.PI * 2;
          const d = 0.5 + Math.random() * 0.6;
          return { x: Math.cos(a) * d, y: Math.sin(a) * d };
        })
      });
    }
  }

  _triggerAchievement(id, label, emoji = '★') {
    if (this.achievements.has(id)) return;
    this.achievements.add(id);
    const msg = `[LOGRO DESBLOQUEADO] ${emoji} ${label}`;
    if (this.uiCallbacks.onSystemAlert) this.uiCallbacks.onSystemAlert(msg);
    this.particles.emitFloatingText(
      this.player.pos.x, this.player.pos.y - 40,
      `${emoji} ${label}`, '#FFD700', 11
    );
    this.flashAlpha = 0.2;
  }

  awardPoints(points, x, y) {
    this.comboCount++;
    this.comboTimer = 180; // 3 seconds window
    const multiplier = Math.min(5, Math.floor(this.comboCount / 3) + 1);
    const finalPoints = points * multiplier;

    this.score += finalPoints;
    this.credits += Math.round(finalPoints * 0.1); // 10% of points as credits

    const color = multiplier > 1 ? '#00E5FF' : '#FFD54F';
    const text = multiplier > 1 ? `+${finalPoints} (x${multiplier} Combo!)` : `+${finalPoints}`;
    this.particles.emitFloatingText(x, y, text, color, 14);

    // Hidden achievement: first time reaching ×5 combo
    if (multiplier >= 5) {
      this._triggerAchievement('combo_legend', 'COMBO LEYENDA — ×5 destrucciones en cadena', '⚡');
    }

    this.saveProgress();
  }

  updateHUDProgress() {
    const unlockedCount = this.planets.filter(p => p.unlocked).length;
    if (this.uiCallbacks && this.uiCallbacks.onProgressUpdate) {
      this.uiCallbacks.onProgressUpdate(unlockedCount, this.planets.length);
    }
  }

  undockPlayer(planetId) {
    const planet = this.planets.find(p => p.id === planetId);
    if (!planet) return;

    // Compute radial vector pointing away from planet center
    let pushDir = new Vector2D(this.player.pos.x - planet.pos.x, this.player.pos.y - planet.pos.y);
    let dist = pushDir.magnitude();
    
    if (dist < 2) {
      // If docked at the center, eject the ship in the direction it's pointing!
      pushDir.set(Math.cos(this.player.angle), Math.sin(this.player.angle));
    } else {
      pushDir.normalize();
    }
    
    // Position the ship outside the planet core radius + 60px immediately
    // This guarantees the ship breaks free from the docking radius (planet.radius + 40)
    const launchDist = planet.radius + 60;
    this.player.pos.set(
      planet.pos.x + pushDir.x * launchDist,
      planet.pos.y + pushDir.y * launchDist
    );

    // Apply high propulsion impulse speed (7.2) outwards
    pushDir.multiply(7.2);
    this.player.vel.set(pushDir.x, pushDir.y);
    
    // Inject thrust exhaust particles opposite to the launch direction
    if (this.particles) {
      const launchAngle = Math.atan2(pushDir.y, pushDir.x);
      for (let i = 0; i < 20; i++) {
        // Emit trail particles behind the ship
        const tailX = this.player.pos.x - Math.cos(launchAngle) * this.player.radius;
        const tailY = this.player.pos.y - Math.sin(launchAngle) * this.player.radius;
        this.particles.emitThruster(tailX, tailY, launchAngle + Math.PI, 6);
      }
    }
    
    this.playSynthSound('respawn'); // Sound feedback
  }

  // Synthesize game sound effects using Web Audio API to avoid external static files dependency errors
  initAudio() {
    if (!this.audioCtx) {
      this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume();
    }
  }

  playSynthSound(type) {
    if (!this.soundEnabled) return;
    this.initAudio();
    if (!this.audioCtx) return;

    try {
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();
      osc.connect(gain);
      gain.connect(this.audioCtx.destination);

      const now = this.audioCtx.currentTime;

      if (type === 'shoot') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(880, now);
        osc.frequency.exponentialRampToValueAtTime(110, now + 0.12);
        gain.gain.setValueAtTime(0.12, now);
        gain.gain.linearRampToValueAtTime(0.01, now + 0.12);
        osc.start(now);
        osc.stop(now + 0.12);
      } else if (type === 'explosion') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(180, now);
        osc.frequency.exponentialRampToValueAtTime(30, now + 0.35);
        gain.gain.setValueAtTime(0.3, now);
        gain.gain.linearRampToValueAtTime(0.01, now + 0.35);
        osc.start(now);
        osc.stop(now + 0.35);
      } else if (type === 'hit') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(300, now);
        osc.frequency.setValueAtTime(150, now + 0.05);
        gain.gain.setValueAtTime(0.15, now);
        gain.gain.linearRampToValueAtTime(0.01, now + 0.08);
        osc.start(now);
        osc.stop(now + 0.08);
      } else if (type === 'unlock') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.setValueAtTime(659, now + 0.1);
        osc.frequency.setValueAtTime(880, now + 0.2);
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.linearRampToValueAtTime(0.01, now + 0.35);
        osc.start(now);
        osc.stop(now + 0.35);
      } else if (type === 'meow') {
        // Meow sound: starts mid pitch, bends up quickly, then slides down
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(600, now);
        osc.frequency.quadraticRampToValueAtTime(850, now + 0.12);
        osc.frequency.exponentialRampToValueAtTime(450, now + 0.4);
        gain.gain.setValueAtTime(0.18, now);
        gain.gain.linearRampToValueAtTime(0.01, now + 0.4);
        osc.start(now);
        osc.stop(now + 0.4);
      } else if (type === 'respawn') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(150, now);
        osc.frequency.exponentialRampToValueAtTime(600, now + 0.6);
        gain.gain.setValueAtTime(0.15, now);
        gain.gain.linearRampToValueAtTime(0.01, now + 0.6);
        osc.start(now);
        osc.stop(now + 0.6);
      }
    } catch (e) {
      console.warn("Audio Context error: ", e);
    }
  }

  // Main loop
  loop() {
    if (!this.isRunning) return;

    if (this.slowMoTimer > 0) {
      this.slowMoTimer--;
      this._slowMoFrame++;
      // Render every frame but only update logic every 4th — creates 25% speed effect
      if (this._slowMoFrame % 4 !== 0) {
        this.draw();
        requestAnimationFrame(() => this.loop());
        return;
      }
    }

    this.update();
    this.draw();

    requestAnimationFrame(() => this.loop());
  }

  update() {
    if (this.flashAlpha > 0) {
      this.flashAlpha -= 0.02;
    }

    if (this.gameState === 'intro') {
      this.updateWormhole();
      return;
    }

    if (this.gameState === 'arkanoid') {
      this.updateArkanoid();
      return;
    }

    // 0. Periodic Deep Space Pirate & Asteroid Spawner
    this.frameCounter = (this.frameCounter || 0) + 1;
    if (this.frameCounter % 350 === 0) {
      const roamingCount = this.enemies.filter(e => !e.planet).length;
      if (roamingCount < 6) {
        this.spawnRoamingEnemy();
      }
    }
    if (this.frameCounter % 250 === 0) {
      if (this.deepSpaceAsteroids.length < 10) {
        this.spawnDeepSpaceAsteroid();
      }
    }

    // Decay Combo timer
    if (this.comboTimer > 0) {
      this.comboTimer--;
      if (this.comboTimer <= 0) {
        this.comboCount = 0;
      }
    }

    // Check Flagship spawn
    if (!this.flagshipSpawned && this.planets.filter(p => p.unlocked).length === 3) {
      this.flagshipSpawned = true;
      const spawnAngle = Math.random() * Math.PI * 2;
      const spawnDist = 1100;
      const bx = Math.cos(spawnAngle) * spawnDist;
      const by = Math.sin(spawnAngle) * spawnDist;
      
      const boss = new Enemy('flagship', bx, by);
      this.enemies.push(boss);

      this.player.setEmotion('fear', 180);
      this.playSynthSound('unlock');
      this.screenShake = 30; // heavy shake on warp-in
      this.particles.emitExplosion(bx, by, '#FF1744', 60);

      if (this.uiCallbacks.onSystemAlert) {
        this.uiCallbacks.onSystemAlert("¡ALERTA MÁXIMA! Crucero de Batalla Pirata detectado bloqueando el sector. ¡Destrúyelo!");
      }
      this.saveProgress();
    }

    // 1. Particle System update
    this.particles.update(this.canvas.width, this.canvas.height);

    // 2. Planets orbiting update
    this.planets.forEach(p => p.update());

    // 3. Gravity Attraction on Player
    const combinedGravity = new Vector2D(0, 0);
    this.planets.forEach(p => {
      const gForce = calculateGravity(p.pos, p.gravityMass, this.player.pos, p.gravityRadius);
      combinedGravity.add(gForce);
    });
    // Apply gravity forces directly to player velocity
    this.player.vel.add(combinedGravity);

    // 4. Update Player
    this.player.update(this.particles);

    // Keep player inside galaxy boundary
    const distFromCore = this.player.pos.magnitude();
    if (distFromCore > this.galaxyRadius) {
      // Repel player inwards
      const inwardDir = this.player.pos.clone().multiply(-1).normalize();
      this.player.vel.add(inwardDir.multiply(0.5));
      
      // Flash warning on screen HUD
      if (this.uiCallbacks.onSystemAlert) {
        this.uiCallbacks.onSystemAlert("Borde del sector estelar alcanzado. Vuelta forzada iniciada.");
      }
    }

    // Check player fire request via click (normal lasers)
    if (this.player.keys['leftclick']) {
      const shot = this.player.shootLaser();
      if (shot) {
        this.playSynthSound('shoot');
      }
    }

    // Process Space bar charging and launch
    const spaceShot = this.player.updateSpaceWeapon(this.particles);
    if (spaceShot) {
      if (spaceShot.isBomb) {
        this.playSynthSound('unlock');
        this.playSynthSound('shoot');
      } else {
        this.playSynthSound('shoot');
      }
    }

    // 5. Spawn and Update Enemies
    let inCombatZone = false;
    let closestPlanetInCombat = null;

    this.planets.forEach(p => {
      // Check if player entered gravity orbit zone of locked planet
      if (!p.unlocked) {
        const distToPlanet = this.player.pos.distance(p.pos);
        
        if (distToPlanet < p.gravityRadius) {
          inCombatZone = true;
          closestPlanetInCombat = p;

          // Spawn guarding drone if not spawned yet
          if (!p.enemySpawned) {
            p.enemySpawned = true;
            const enemy = new Enemy(p);
            this.enemies.push(enemy);
            
            this.playSynthSound('hit');
            if (this.uiCallbacks.onSystemAlert) {
              this.uiCallbacks.onSystemAlert(`Sistemas de defensa activados cerca de ${p.name}!`);
            }
          }
        }
      }
    });

    // Notify HUD UI of combat banner alert
    if (inCombatZone && closestPlanetInCombat && this.uiCallbacks.onToggleCombatAlert) {
      this.uiCallbacks.onToggleCombatAlert(true, closestPlanetInCombat.name);
    } else if (this.uiCallbacks.onToggleCombatAlert) {
      this.uiCallbacks.onToggleCombatAlert(false);
    }

    // Update active enemies
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const enemy = this.enemies[i];
      enemy.update(this.player, this.particles, this);

      // Check collision between enemy drone and player ship
      if (checkCircleCollision(enemy.pos, enemy.radius, this.player.pos, this.player.radius)) {
        this.player.takeDamage(20);
        this.player.setEmotion('hit', 50);
        enemy.takeDamage(30, this.particles);
        this.playSynthSound('hit');
        this.particles.emitExplosion(enemy.pos.x, enemy.pos.y, '#F2B8B5', 8);
        this.particles.emitShieldRipple(this.player.pos.x, this.player.pos.y, '#A8C7FA', this.player.radius);
        this.screenShake = 12;
      }

      // Check player lasers colliding with enemies
      for (let j = this.player.lasers.length - 1; j >= 0; j--) {
        const l = this.player.lasers[j];
        if (checkCircleCollision(l.pos, l.radius, enemy.pos, enemy.radius)) {
          enemy.takeDamage(l.damage, this.particles);
          // Planet reacts to guardian taking damage
          if (enemy.planet) enemy.planet.registerHit(enemy.health, enemy.maxHealth);
          this.playSynthSound('hit');
          this.particles.emitExplosion(l.pos.x, l.pos.y, l.color, 4);
          this.screenShake = l.isBomb ? 14 : 4;
          
          if (!l.isBomb) {
            this.player.lasers.splice(j, 1);
          }
          
          // Enemy Destroyed check
          if (enemy.health <= 0) {
            this.player.setEmotion('excited', 45);
            this.playSynthSound('explosion');
            this.particles.emitExplosion(enemy.pos.x, enemy.pos.y, enemy.color, 35);
            this.screenShake = 20; // Big shake on kill!
            if (enemy.planet) {
              enemy.planet.unlocked = true;
              enemy.planet.damageLevel = 0; // planet "heals" on liberation
              enemy.planet.hitFlash = 0;
              this.playSynthSound('unlock');
              this.awardPoints(500, enemy.pos.x, enemy.pos.y);
              // Bullet-time moment + big flash on planet unlock
              this.flashAlpha = 0.55;
              this.slowMoTimer = 22;
              this._slowMoFrame = 0;

              if (this.uiCallbacks.onSystemAlert) {
                this.uiCallbacks.onSystemAlert(`Sistemas de seguridad pirateados en ${enemy.planet.name}. Datos desbloqueados!`);
              }
            } else if (enemy.enemyType === 'flagship') {
              // Flagship destroyed!
              this.awardPoints(2000, enemy.pos.x, enemy.pos.y);
              this.flashAlpha = 0.7;
              this.slowMoTimer = 35;
              this._slowMoFrame = 0;
              // Spawn multiple power-ups!
              const types = ['triple', 'mega', 'shield'];
              types.forEach((t, idx) => {
                this.powerUps.push(new PowerUp(enemy.pos.x + (idx - 1) * 35, enemy.pos.y + (idx - 1) * 35, t));
              });
              if (this.uiCallbacks.onSystemAlert) {
                this.uiCallbacks.onSystemAlert("¡CRUCERO DE BATALLA DESTRUIDO! Has pacificado el sector y obtenido tecnología experimental.");
              }
            } else {
              // Space Pirate eliminated
              this.player.shield = Math.min(this.player.maxShield, this.player.shield + 30);
              this.player.health = Math.min(this.player.maxHealth, this.player.health + 10);
              this.awardPoints(150, enemy.pos.x, enemy.pos.y);
              if (this.uiCallbacks.onSystemAlert) {
                this.uiCallbacks.onSystemAlert("Dron pirata neutralizado. Energía de escudo reabastecida.");
              }
            }
            
            // Spawn physics debris chunks from destroyed enemy hull
            this._spawnEnemyDebris(enemy);

            // Kill tracking + hidden achievements
            this.totalKills++;
            if (this.totalKills === 10) {
              this._triggerAchievement('fleet_hunter', 'CAZADOR DE FLOTAS — 10 naves eliminadas', '💀');
            } else if (this.totalKills === 50) {
              this._triggerAchievement('ace_pilot', 'AS DEL ESPACIO — 50 enemigos destruidos', '🚀');
            }

            // Remove enemy
            this.enemies.splice(i, 1);
            break;
          }
        }
      }
    }

    // 5b. Update and Collide Orbiting Asteroids
    this.planets.forEach(p => {
      for (let i = p.asteroids.length - 1; i >= 0; i--) {
        const ast = p.asteroids[i];

        // Player colliding with asteroid
        if (checkCircleCollision(this.player.pos, this.player.radius, ast.pos, ast.radius)) {
          this.player.takeDamage(10);
          this.playSynthSound('hit');
          this.particles.emitExplosion(ast.pos.x, ast.pos.y, ast.color, 8);
          this.particles.emitShieldRipple(this.player.pos.x, this.player.pos.y, '#A8C7FA', this.player.radius);
          this.screenShake = 8;
          // Delete asteroid
          p.asteroids.splice(i, 1);
          continue;
        }

        // Player lasers colliding with asteroid
        for (let j = this.player.lasers.length - 1; j >= 0; j--) {
          const l = this.player.lasers[j];
          if (checkCircleCollision(l.pos, l.radius, ast.pos, ast.radius)) {
            this.playSynthSound('hit');
            this.particles.emitExplosion(ast.pos.x, ast.pos.y, ast.color, 12);
            this.screenShake = l.isBomb ? 14 : 5;
            
            // Award points!
            this.awardPoints(35, ast.pos.x, ast.pos.y);

            // 35% chance to drop a power-up capsule
            if (Math.random() < 0.35) {
              const types = ['triple', 'mega', 'shield'];
              const randType = types[Math.floor(Math.random() * types.length)];
              this.powerUps.push(new PowerUp(ast.pos.x, ast.pos.y, randType));
            }

            // Delete asteroid
            p.asteroids.splice(i, 1);
            
            // Lasers get destroyed, but Plasma Bombs pierce through!
            if (!l.isBomb) {
              this.player.lasers.splice(j, 1);
            }
            break;
          }
        }
      }
    });

    // 5b.2 Update and Collide Drifting Deep Space Asteroids
    for (let i = this.deepSpaceAsteroids.length - 1; i >= 0; i--) {
      const ast = this.deepSpaceAsteroids[i];
      ast.pos.add(ast.vel);
      ast.rotation += ast.rotSpeed;
      if (ast.hitFlash > 0) ast.hitFlash--;

      // Remove if too far from player (e.g. 2200px) or outside galaxy boundaries
      const distToPlayer = this.player.pos.distance(ast.pos);
      if (distToPlayer > 2200 || ast.pos.magnitude() > this.galaxyRadius) {
        this.deepSpaceAsteroids.splice(i, 1);
        continue;
      }

      // Player colliding with deep space asteroid
      if (checkCircleCollision(this.player.pos, this.player.radius, ast.pos, ast.radius)) {
        this.player.takeDamage(10);
        this.playSynthSound('hit');
        this.particles.emitExplosion(ast.pos.x, ast.pos.y, ast.color, 8);
        this.particles.emitShieldRipple(this.player.pos.x, this.player.pos.y, '#A8C7FA', this.player.radius);
        this.screenShake = 8;
        this.deepSpaceAsteroids.splice(i, 1);
        continue;
      }

      // Player lasers colliding with deep space asteroid
      for (let j = this.player.lasers.length - 1; j >= 0; j--) {
        const l = this.player.lasers[j];
        if (checkCircleCollision(l.pos, l.radius, ast.pos, ast.radius)) {
          this.playSynthSound('hit');
          this.particles.emitExplosion(ast.pos.x, ast.pos.y, ast.color, 12);
          this.screenShake = l.isBomb ? 14 : 5;

          ast.hp -= l.isBomb ? 2 : 1;
          ast.hitFlash = 14;

          if (ast.hp <= 0) {
            this.awardPoints(35, ast.pos.x, ast.pos.y);

            // Asteroid splitting: large → 2 medium → 2 small → destroy
            if (ast.size === 'large' || ast.size === 'medium') {
              const childSize = ast.size === 'large' ? 'medium' : 'small';
              for (let s = 0; s < 2; s++) {
                const a = Math.random() * Math.PI * 2;
                const spd = ast.vel.magnitude() * 1.4 + 0.4;
                this.deepSpaceAsteroids.push(this._makeAsteroid(
                  ast.pos.x + Math.cos(a) * ast.radius * 0.4,
                  ast.pos.y + Math.sin(a) * ast.radius * 0.4,
                  Math.cos(a) * spd,
                  Math.sin(a) * spd,
                  childSize
                ));
              }
              this.asteroidChainKills++;
            } else {
              // Small asteroid fully pulverized — check chain achievement
              this.asteroidChainKills++;
              if (this.asteroidChainKills >= 5) {
                this._triggerAchievement('pulverizer', 'PULVERIZADOR — Cadena de asteroides destruida', '💥');
              }
            }

            // Power-up drop only on large asteroids
            if (ast.size === 'large' && Math.random() < 0.35) {
              const types = ['triple', 'mega', 'shield'];
              this.powerUps.push(new PowerUp(ast.pos.x, ast.pos.y, types[Math.floor(Math.random() * types.length)]));
            }

            this.deepSpaceAsteroids.splice(i, 1);
          }

          if (!l.isBomb) {
            this.player.lasers.splice(j, 1);
          }
          break;
        }
      }
    }

    // 5b.3 Update Debris Chunks from destroyed enemies
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.pos.add(d.vel);
      d.vel.multiply(0.995);
      d.rotation += d.rotSpeed;
      d.life--;

      if (d.life <= 0) {
        this.debris.splice(i, 1);
        continue;
      }

      // Can be shot by player lasers
      let removed = false;
      for (let j = this.player.lasers.length - 1; j >= 0; j--) {
        const l = this.player.lasers[j];
        if (checkCircleCollision(l.pos, l.radius, d.pos, d.radius)) {
          this.playSynthSound('hit');
          this.particles.emitExplosion(d.pos.x, d.pos.y, d.color, 5);
          this.awardPoints(15, d.pos.x, d.pos.y);
          this.debris.splice(i, 1);
          if (!l.isBomb) this.player.lasers.splice(j, 1);
          removed = true;
          break;
        }
      }
      if (removed) continue;
    }

    // 5c. Update Space Cat Easter Egg
    if (this.spaceCat) {
      this.spaceCat.rotation += 0.015;
      if (!this.spaceCat.visited) {
        const distToCat = this.player.pos.distance(this.spaceCat.pos);
        if (distToCat < 120) {
          this.spaceCat.visited = true;
          this.player.health = this.player.maxHealth;
          this.player.shield = this.player.maxShield;
          this.playSynthSound('meow');
          this.particles.emitExplosion(this.spaceCat.pos.x, this.spaceCat.pos.y, '#FF4081', 30);
          this.awardPoints(1000, this.spaceCat.pos.x, this.spaceCat.pos.y);
          
          if (this.uiCallbacks.onSystemAlert) {
            this.uiCallbacks.onSystemAlert("[EASTER EGG] ¡Señal de maullidos! Encontraste al Michi Astronauta flotando en su cápsula. ¡Sistemas reparados al 100%!");
          }
        }
      }
    }

    // 5c.2 Update Arkanoid Easter Egg Anomaly
    if (this.arkanoidAnomaly) {
      this.arkanoidAnomaly.rotation += 0.008;
      const distToAnomaly = this.player.pos.distance(this.arkanoidAnomaly.pos);
      if (distToAnomaly < 150) {
        if (this.player.keys['enter']) {
          this.playSynthSound('respawn');
          this.initArkanoidEasterEgg();
        }
      }
    }

    // 5d. Update dropped Power-Up capsules in space
    for (let i = this.powerUps.length - 1; i >= 0; i--) {
      const pu = this.powerUps[i];
      pu.update();

      // Check collision with player
      if (checkCircleCollision(this.player.pos, this.player.radius, pu.pos, pu.radius)) {
        this.playSynthSound('unlock');

        if (pu.type === 'shield') {
          this.player.shield = this.player.maxShield;
          if (this.uiCallbacks.onSystemAlert) {
            this.uiCallbacks.onSystemAlert("¡SUPER ESCUDO! Escudos restaurados al 100%.");
          }
        } else if (pu.type === 'triple') {
          this.player.powerUpType = 'triple';
          this.player.powerUpTimer = 600;
          if (this.uiCallbacks.onSystemAlert) {
            this.uiCallbacks.onSystemAlert("¡CAÑÓN TRIPLE ADQUIRIDO! Fuego de dispersión activo.");
          }
        } else if (pu.type === 'mega') {
          this.player.powerUpType = 'mega';
          this.player.powerUpTimer = 600;
          if (this.uiCallbacks.onSystemAlert) {
            this.uiCallbacks.onSystemAlert("¡MEGA COHETE! Aumento de tamaño, doble daño e inmunidad temporal.");
          }
        }

        this.particles.emitExplosion(pu.pos.x, pu.pos.y, pu.color, 15);
        this.powerUps.splice(i, 1);
        continue;
      }

      if (pu.life <= 0) {
        this.powerUps.splice(i, 1);
      }
    }

    // If player health drops to zero, trigger respawn near solar core
    if (this.player.health <= 0) {
      this.playSynthSound('explosion');
      this.particles.emitExplosion(this.player.pos.x, this.player.pos.y, '#D0BCFF', 40);
      
      // Respawn near the sun
      this.player.respawn(150, 150);
      
      if (this.uiCallbacks.onSystemAlert) {
        this.uiCallbacks.onSystemAlert("Blindaje destruido. Unidad de emergencia teletransportada a la órbita solar.");
      }
    }

    // 6. Docking Prompts & Proximity checking
    let nearDockablePlanet = null;
    this.planets.forEach(p => {
      if (p.unlocked) {
        const dist = this.player.pos.distance(p.pos);
        // Can dock if player is very close (inside planet radius + 40px)
        if (dist < p.radius + 40) {
          nearDockablePlanet = p;
        }
      }
    });

    if (nearDockablePlanet && this.uiCallbacks.onToggleDockPrompt) {
      this.uiCallbacks.onToggleDockPrompt(true, nearDockablePlanet);
    } else if (this.uiCallbacks.onToggleDockPrompt) {
      this.uiCallbacks.onToggleDockPrompt(false);
    }

    // 7. Update camera position to follow player smoothly
    const targetCamX = this.player.pos.x - this.canvas.width / 2;
    const targetCamY = this.player.pos.y - this.canvas.height / 2;
    this.camera.x += (targetCamX - this.camera.x) * 0.08;
    this.camera.y += (targetCamY - this.camera.y) * 0.08;

    // Dynamic zoom: tighter in combat, pulled back in open space
    const nearestEnemy = this.enemies.reduce((best, e) => {
      const d = this.player.pos.distance(e.pos);
      return d < best ? d : best;
    }, Infinity);
    this.cameraZoomTarget = nearestEnemy < 380 ? 1.18 : (nearestEnemy < 700 ? 1.06 : 0.92);
    this.cameraZoom += (this.cameraZoomTarget - this.cameraZoom) * 0.025;

    // Decay camera screen shake
    if (this.screenShake > 0.05) {
      this.screenShake *= 0.9;
    } else {
      this.screenShake = 0;
    }

    // 8. Update real-time HUD stats
    if (this.uiCallbacks.onHUDUpdate) {
      this.uiCallbacks.onHUDUpdate({
        health: this.player.health,
        maxHealth: this.player.maxHealth,
        shield: this.player.shield,
        maxShield: this.player.maxShield,
        weapon: this.player.weaponCharge,
        spaceCharge: this.player.spaceCharge,
        isCharging: this.player.isCharging,
        turboFuel: this.player.turboFuel,
        turboCooldownActive: this.player.turboCooldownActive
      });
    }

    // Turbo duration achievement (300 frames ≈ 5 seconds at 60fps)
    if (this.player.isBoosting && !this.player.turboCooldownActive) {
      this.continuousTurboFrames++;
      if (this.continuousTurboFrames >= 300) {
        this._triggerAchievement('speed_demon', 'VELOCISTA — Turbo sostenido 5 segundos', '🔥');
      }
    } else {
      this.continuousTurboFrames = 0;
    }
  }

  draw() {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    if (this.gameState === 'intro') {
      this.drawWormhole();
      return;
    }

    if (this.gameState === 'arkanoid') {
      this.drawArkanoid();
      return;
    }

    // 1. Draw Parallax Space Stars (static background)
    this.particles.drawStars(this.ctx, this.camera, this.canvas.width, this.canvas.height);
    this.particles.drawShootingStars(this.ctx);
    this.drawNebula();

    // Save context for camera shake + zoom
    this.ctx.save();
    // Zoom around screen center so HUD elements outside this block are unaffected
    const W = this.canvas.width, H = this.canvas.height;
    this.ctx.translate(W / 2, H / 2);
    this.ctx.scale(this.cameraZoom, this.cameraZoom);
    this.ctx.translate(-W / 2, -H / 2);
    if (this.screenShake > 0) {
      const shakeX = (Math.random() - 0.5) * this.screenShake;
      const shakeY = (Math.random() - 0.5) * this.screenShake;
      this.ctx.translate(shakeX, shakeY);
    }

    // 2. Draw Solar System boundary edge line
    this.drawSystemBoundary();

    // 3. Draw Planets Orbits Lines
    this.planets.forEach(p => p.drawOrbitLine(this.ctx, this.camera));

    // 4. Draw Central Sun (Glowing yellow-orange core star)
    this.drawSun();

    // 5. Draw Planets
    this.planets.forEach(p => p.draw(this.ctx, this.camera));

    // 6. Draw Enemies
    this.enemies.forEach(e => e.draw(this.ctx, this.camera));

    // 6.5 Draw Power-Up items floating in space
    this.powerUps.forEach(pu => pu.draw(this.ctx, this.camera));

    // 6.7 Draw Drifting Deep Space Asteroids
    this.deepSpaceAsteroids.forEach(ast => {
      const ax = ast.pos.x - this.camera.x;
      const ay = ast.pos.y - this.camera.y;

      if (ax > -50 && ax < this.canvas.width + 50 && ay > -50 && ay < this.canvas.height + 50) {
        this.ctx.save();
        this.ctx.translate(ax, ay);
        this.ctx.rotate(ast.rotation);
        this.ctx.fillStyle = ast.color;
        this.ctx.strokeStyle = ast.strokeColor;
        this.ctx.lineWidth = 1;

        this.ctx.beginPath();
        ast.points.forEach((pt, idx) => {
          const px = pt.x * ast.radius;
          const py = pt.y * ast.radius;
          if (idx === 0) this.ctx.moveTo(px, py);
          else this.ctx.lineTo(px, py);
        });
        this.ctx.closePath();
        this.ctx.fill();
        this.ctx.stroke();

        // Hit flash overlay
        if (ast.hitFlash > 0) {
          const fa = (ast.hitFlash / 14) * 0.55;
          this.ctx.fillStyle = `rgba(255,200,80,${fa.toFixed(2)})`;
          this.ctx.shadowBlur = ast.radius * 1.2;
          this.ctx.shadowColor = '#FFCC44';
          this.ctx.beginPath();
          this.ctx.arc(0, 0, ast.radius + 1, 0, Math.PI * 2);
          this.ctx.fill();
        }

        this.ctx.restore();
      }
    });

    // 6.75 Draw Enemy Debris
    this.debris.forEach(d => {
      const dx = d.pos.x - this.camera.x;
      const dy = d.pos.y - this.camera.y;

      if (dx > -50 && dx < this.canvas.width + 50 && dy > -50 && dy < this.canvas.height + 50) {
        const alpha = Math.min(1, (d.life / d.maxLife) * 3);
        this.ctx.save();
        this.ctx.globalAlpha = alpha;
        this.ctx.translate(dx, dy);
        this.ctx.rotate(d.rotation);
        this.ctx.fillStyle = d.color;
        this.ctx.strokeStyle = d.strokeColor;
        this.ctx.lineWidth = 0.8;

        this.ctx.beginPath();
        d.points.forEach((pt, idx) => {
          const px = pt.x * d.radius;
          const py = pt.y * d.radius;
          if (idx === 0) this.ctx.moveTo(px, py);
          else this.ctx.lineTo(px, py);
        });
        this.ctx.closePath();
        this.ctx.fill();
        this.ctx.stroke();
        this.ctx.restore();
      }
    });

    // 7. Draw Particles
    this.particles.drawParticles(this.ctx, this.camera);

    // 7.5 Draw Space Cat Easter Egg
    this.drawSpaceCat();

    // 7.6 Draw Arkanoid Anomaly
    this.drawArkanoidAnomaly();

    // 8. Draw Player Space Fighter
    this.player.draw(this.ctx, this.camera);

    // Restore camera shake context
    this.ctx.restore();

    // 8.5 Draw Offscreen Indicators
    this.drawOffscreenIndicators();

    // 9. Draw Minimap / Radar HUD overlay (does not shake)
    this.drawMinimap();

    // 9.5 Combo multiplier HUD
    if (this.comboCount >= 3 && this.comboTimer > 0) {
      const mult = Math.min(5, Math.floor(this.comboCount / 3) + 1);
      const progress = this.comboTimer / 180;
      const cw = this.canvas.width;
      const fadeAlpha = Math.min(1, progress * 4);
      const colors = ['', '', '#00E5FF', '#00E5FF', '#FF8C00', '#FFD700'];
      const glowC = colors[mult] || '#FFD700';

      this.ctx.save();
      this.ctx.globalAlpha = fadeAlpha;
      this.ctx.textAlign = 'center';
      this.ctx.textBaseline = 'middle';
      this.ctx.font = `900 ${28 + mult * 5}px "Space Grotesk", sans-serif`;
      this.ctx.shadowBlur = 24;
      this.ctx.shadowColor = glowC;
      this.ctx.fillStyle = glowC;
      this.ctx.fillText(`× ${mult}  COMBO`, cw / 2, 112);

      // Timer bar
      this.ctx.shadowBlur = 0;
      const barW = 110;
      this.ctx.fillStyle = 'rgba(0,0,0,0.45)';
      this.ctx.beginPath();
      this.ctx.roundRect(cw / 2 - barW / 2, 128, barW, 4, 2);
      this.ctx.fill();
      this.ctx.fillStyle = glowC;
      this.ctx.shadowBlur = 6;
      this.ctx.shadowColor = glowC;
      this.ctx.beginPath();
      this.ctx.roundRect(cw / 2 - barW / 2, 128, barW * progress, 4, 2);
      this.ctx.fill();
      this.ctx.restore();
    }

    // Draw Arkanoid Prompt if player is near the cabinet
    if (this.arkanoidAnomaly) {
      const distToAnomaly = this.player.pos.distance(this.arkanoidAnomaly.pos);
      if (distToAnomaly < 150) {
        this.ctx.save();
        this.ctx.fillStyle = '#FFFFFF';
        this.ctx.strokeStyle = '#00E5FF';
        this.ctx.lineWidth = 2.5;
        this.ctx.font = 'bold 15px Outfit';
        this.ctx.textAlign = 'center';
        this.ctx.shadowBlur = 8;
        this.ctx.shadowColor = '#00E5FF';
        
        const pulse = 1.0 + 0.08 * Math.sin(Date.now() * 0.006);
        this.ctx.translate(this.canvas.width / 2, this.canvas.height / 2 - 120);
        this.ctx.scale(pulse, pulse);
        
        this.ctx.fillText("🕹️ PULSA [ENTER] PARA INICIAR EL SIMULADOR ARKANOID 🕹️", 0, 0);
        this.ctx.restore();
      }
    }
  }

  drawNebula() {
    const w = this.canvas.width;
    const h = this.canvas.height;
    const cx = w / 2;
    const cy = h / 2;

    this.ctx.save();
    this.ctx.globalCompositeOperation = 'screen';

    // Layer 1 — distant galaxy dust (slow parallax 0.008)
    const ox1 = this.camera.x * 0.008;
    const oy1 = this.camera.y * 0.008;
    const neb1 = this.ctx.createRadialGradient(
      cx * 0.25 - ox1, cy * 0.55 - oy1, 60,
      cx * 0.25 - ox1, cy * 0.55 - oy1, cx * 0.9
    );
    neb1.addColorStop(0, 'rgba(30, 55, 140, 0.055)');
    neb1.addColorStop(0.5, 'rgba(20, 35, 90, 0.025)');
    neb1.addColorStop(1, 'rgba(0,0,0,0)');
    this.ctx.fillStyle = neb1;
    this.ctx.fillRect(0, 0, w, h);

    const neb2 = this.ctx.createRadialGradient(
      cx * 1.75 - ox1, cy * 1.4 - oy1, 40,
      cx * 1.75 - ox1, cy * 1.4 - oy1, cx * 0.75
    );
    neb2.addColorStop(0, 'rgba(90, 40, 18, 0.045)');
    neb2.addColorStop(0.55, 'rgba(55, 25, 10, 0.02)');
    neb2.addColorStop(1, 'rgba(0,0,0,0)');
    this.ctx.fillStyle = neb2;
    this.ctx.fillRect(0, 0, w, h);

    // Layer 2 — mid nebula (medium parallax 0.02)
    const ox2 = this.camera.x * 0.02;
    const oy2 = this.camera.y * 0.02;
    const neb3 = this.ctx.createRadialGradient(
      cx * 1.1 - ox2, cy * 0.2 - oy2, 30,
      cx * 1.1 - ox2, cy * 0.2 - oy2, cx * 0.55
    );
    neb3.addColorStop(0, 'rgba(20, 60, 80, 0.04)');
    neb3.addColorStop(1, 'rgba(0,0,0,0)');
    this.ctx.fillStyle = neb3;
    this.ctx.fillRect(0, 0, w, h);

    // Layer 3 — close foreground dust (aggressive parallax 0.065, subtle teal-violet)
    const ox3 = this.camera.x * 0.065;
    const oy3 = this.camera.y * 0.065;
    const neb4 = this.ctx.createRadialGradient(
      cx * 0.6 - ox3, cy * 1.2 - oy3, 20,
      cx * 0.6 - ox3, cy * 1.2 - oy3, cx * 0.45
    );
    neb4.addColorStop(0, 'rgba(40, 15, 70, 0.035)');
    neb4.addColorStop(0.6, 'rgba(20, 8, 40, 0.012)');
    neb4.addColorStop(1, 'rgba(0,0,0,0)');
    this.ctx.fillStyle = neb4;
    this.ctx.fillRect(0, 0, w, h);

    const neb5 = this.ctx.createRadialGradient(
      cx * 1.5 - ox3, cy * 0.4 - oy3, 15,
      cx * 1.5 - ox3, cy * 0.4 - oy3, cx * 0.35
    );
    neb5.addColorStop(0, 'rgba(0, 50, 60, 0.03)');
    neb5.addColorStop(1, 'rgba(0,0,0,0)');
    this.ctx.fillStyle = neb5;
    this.ctx.fillRect(0, 0, w, h);

    this.ctx.globalCompositeOperation = 'source-over';
    this.ctx.restore();
  }

  drawSun() {
    const sx = 0 - this.camera.x;
    const sy = 0 - this.camera.y;
    const sunRadius = 68;

    if (sx > -200 && sx < this.canvas.width + 200 && sy > -200 && sy < this.canvas.height + 200) {
      this.ctx.save();

      // Wide soft halo
      const halo = this.ctx.createRadialGradient(sx, sy, sunRadius, sx, sy, sunRadius * 3.8);
      halo.addColorStop(0, 'rgba(255, 175, 60, 0.1)');
      halo.addColorStop(0.45, 'rgba(255, 120, 20, 0.04)');
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      this.ctx.fillStyle = halo;
      this.ctx.beginPath();
      this.ctx.arc(sx, sy, sunRadius * 3.8, 0, Math.PI * 2);
      this.ctx.fill();

      // Star body
      this.ctx.shadowBlur = 28;
      this.ctx.shadowColor = '#FF9020';
      const grad = this.ctx.createRadialGradient(sx, sy, 0, sx, sy, sunRadius);
      grad.addColorStop(0, '#FFFFFF');
      grad.addColorStop(0.18, '#FFF8E0');
      grad.addColorStop(0.55, '#FFB347');
      grad.addColorStop(0.88, '#FF7200');
      grad.addColorStop(1, 'rgba(255,80,0,0)');
      this.ctx.fillStyle = grad;
      this.ctx.beginPath();
      this.ctx.arc(sx, sy, sunRadius, 0, Math.PI * 2);
      this.ctx.fill();

      // Thin precision corona rings
      this.ctx.shadowBlur = 0;
      [1.4, 1.75, 2.2].forEach((mult, i) => {
        this.ctx.strokeStyle = `rgba(255, 145, 40, ${0.13 - i * 0.035})`;
        this.ctx.lineWidth = 1;
        this.ctx.setLineDash([]);
        this.ctx.beginPath();
        this.ctx.arc(sx, sy, sunRadius * mult, 0, Math.PI * 2);
        this.ctx.stroke();
      });

      this.ctx.restore();
    }
  }

  drawSystemBoundary() {
    const sx = 0 - this.camera.x;
    const sy = 0 - this.camera.y;

    this.ctx.save();
    this.ctx.strokeStyle = 'rgba(91, 138, 240, 0.12)';
    this.ctx.lineWidth = 1.5;
    this.ctx.setLineDash([12, 18]);
    this.ctx.beginPath();
    this.ctx.arc(sx, sy, this.galaxyRadius, 0, Math.PI * 2);
    this.ctx.stroke();
    this.ctx.setLineDash([]);

    this.ctx.font = '500 9px "JetBrains Mono", monospace';
    this.ctx.fillStyle = 'rgba(91, 138, 240, 0.3)';
    this.ctx.textAlign = 'center';
    this.ctx.fillText("SECTOR BOUNDARY — ALPHA QUADRANT", sx, sy - this.galaxyRadius + 18);
    this.ctx.restore();
  }

  drawSpaceCat() {
    if (!this.spaceCat) return;
    const sx = this.spaceCat.pos.x - this.camera.x;
    const sy = this.spaceCat.pos.y - this.camera.y;

    // Check if on screen
    if (sx > -100 && sx < this.canvas.width + 100 && sy > -100 && sy < this.canvas.height + 100) {
      this.ctx.save();
      this.ctx.translate(sx, sy);
      this.ctx.rotate(this.spaceCat.rotation);

      // Glass bubble outer glow
      this.ctx.shadowBlur = this.spaceCat.visited ? 10 : 25;
      this.ctx.shadowColor = this.spaceCat.visited ? '#A8C7FA' : '#FF4081';

      // 1. Draw glowing outer glass sphere
      this.ctx.beginPath();
      this.ctx.arc(0, 0, this.spaceCat.radius, 0, Math.PI * 2);
      this.ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
      this.ctx.strokeStyle = this.spaceCat.visited ? '#A8C7FA' : '#FF4081';
      this.ctx.lineWidth = 2.5;
      this.ctx.fill();
      this.ctx.stroke();

      // 2. Draw metallic frame base
      this.ctx.beginPath();
      this.ctx.arc(0, 16, 12, 0, Math.PI, false);
      this.ctx.fillStyle = '#9E9E9E';
      this.ctx.fill();

      // 3. Draw Kitty Face inside!
      // Head
      this.ctx.beginPath();
      this.ctx.arc(0, 3, 9, 0, Math.PI * 2);
      this.ctx.fillStyle = '#ECEFF1'; // White cat color
      this.ctx.fill();

      // Ears (Triangles)
      this.ctx.fillStyle = '#CFD8DC';
      this.ctx.beginPath();
      this.ctx.moveTo(-7, -4);
      this.ctx.lineTo(-9, -11);
      this.ctx.lineTo(-2, -6);
      this.ctx.closePath();
      this.ctx.fill();
      // Inner ear pink
      this.ctx.fillStyle = '#FF8A80';
      this.ctx.beginPath();
      this.ctx.moveTo(-6, -5);
      this.ctx.lineTo(-7.5, -9);
      this.ctx.lineTo(-3.5, -6);
      this.ctx.closePath();
      this.ctx.fill();

      // Right Ear
      this.ctx.fillStyle = '#CFD8DC';
      this.ctx.beginPath();
      this.ctx.moveTo(7, -4);
      this.ctx.lineTo(9, -11);
      this.ctx.lineTo(2, -6);
      this.ctx.closePath();
      this.ctx.fill();
      // Inner ear pink
      this.ctx.fillStyle = '#FF8A80';
      this.ctx.beginPath();
      this.ctx.moveTo(6, -5);
      this.ctx.lineTo(7.5, -9);
      this.ctx.lineTo(3.5, -6);
      this.ctx.closePath();
      this.ctx.fill();

      // Eyes (glowing cyan beads)
      this.ctx.fillStyle = '#00E5FF';
      this.ctx.beginPath();
      this.ctx.arc(-3, 2, 1.5, 0, Math.PI * 2);
      this.ctx.arc(3, 2, 1.5, 0, Math.PI * 2);
      this.ctx.fill();

      // Nose / Mouth
      this.ctx.strokeStyle = '#37474F';
      this.ctx.lineWidth = 1;
      this.ctx.beginPath();
      this.ctx.moveTo(0, 4);
      this.ctx.lineTo(0.5, 5);
      this.ctx.moveTo(0, 4);
      this.ctx.lineTo(-0.5, 5);
      this.ctx.stroke();

      // Glass specular reflection shine
      this.ctx.beginPath();
      this.ctx.arc(-8, -8, 4, 0, Math.PI * 2);
      this.ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      this.ctx.fill();

      this.ctx.restore();

      // Draw floating indicator text above if not visited
      if (!this.spaceCat.visited) {
        this.ctx.save();
        this.ctx.font = '10px Outfit';
        this.ctx.fillStyle = '#FF4081';
        this.ctx.textAlign = 'center';
        this.ctx.shadowBlur = 4;
        this.ctx.shadowColor = '#000000';
        this.ctx.fillText("¿¿Miau??", sx, sy - this.spaceCat.radius - 12);
        this.ctx.restore();
      }
    }
  }

  drawArkanoidAnomaly() {
    if (!this.arkanoidAnomaly) return;
    const sx = this.arkanoidAnomaly.pos.x - this.camera.x;
    const sy = this.arkanoidAnomaly.pos.y - this.camera.y;

    // Check if on screen
    if (sx > -100 && sx < this.canvas.width + 100 && sy > -100 && sy < this.canvas.height + 100) {
      this.ctx.save();
      this.ctx.translate(sx, sy);
      this.ctx.rotate(this.arkanoidAnomaly.rotation);

      // Neon outer glow
      this.ctx.shadowBlur = 20;
      this.ctx.shadowColor = '#00E5FF';

      // Draw Arcade Cabinet Outline
      this.ctx.fillStyle = '#12121A';
      this.ctx.strokeStyle = '#D0BCFF';
      this.ctx.lineWidth = 3;
      
      this.ctx.beginPath();
      // Cabinet top, front marquee angle, control panel protrude, bottom base
      this.ctx.moveTo(-20, -35);
      this.ctx.lineTo(20, -35);
      this.ctx.lineTo(20, -15);
      this.ctx.lineTo(28, -5); // Control panel edge
      this.ctx.lineTo(20, 5);
      this.ctx.lineTo(20, 35);
      this.ctx.lineTo(-20, 35);
      this.ctx.lineTo(-20, 5);
      this.ctx.lineTo(-28, -5); // Control panel edge
      this.ctx.lineTo(-20, -15);
      this.ctx.closePath();
      this.ctx.fill();
      this.ctx.stroke();

      // Screen (CRT glow)
      this.ctx.fillStyle = '#002430';
      this.ctx.strokeStyle = '#00E5FF';
      this.ctx.lineWidth = 1.5;
      this.ctx.beginPath();
      this.ctx.roundRect(-14, -26, 28, 18, 2);
      this.ctx.fill();
      this.ctx.stroke();

      // Mini screen graphics (Breakout bricks rendering in tiny form)
      this.ctx.fillStyle = '#FF5252';
      this.ctx.fillRect(-10, -22, 6, 3);
      this.ctx.fillStyle = '#00E5FF';
      this.ctx.fillRect(-2, -22, 6, 3);
      this.ctx.fillStyle = '#E040FB';
      this.ctx.fillRect(6, -22, 4, 3);
      // Little paddle & ball
      this.ctx.fillStyle = '#FFFFFF';
      this.ctx.fillRect(-5, -12, 10, 1.5);
      this.ctx.beginPath();
      this.ctx.arc(1, -15, 1, 0, Math.PI * 2);
      this.ctx.fill();

      // Joystick & Buttons on control panel
      this.ctx.fillStyle = '#FF1744'; // Red joystick ball
      this.ctx.beginPath();
      this.ctx.arc(-10, -2, 2.5, 0, Math.PI * 2);
      this.ctx.fill();
      
      this.ctx.strokeStyle = '#FFFFFF'; // stick
      this.ctx.lineWidth = 1;
      this.ctx.beginPath();
      this.ctx.moveTo(-10, 1);
      this.ctx.lineTo(-10, -1);
      this.ctx.stroke();

      this.ctx.fillStyle = '#00E676'; // green button
      this.ctx.beginPath();
      this.ctx.arc(8, -1, 1.5, 0, Math.PI * 2);
      this.ctx.fill();

      this.ctx.fillStyle = '#00E5FF'; // blue button
      this.ctx.beginPath();
      this.ctx.arc(14, -1, 1.5, 0, Math.PI * 2);
      this.ctx.fill();

      this.ctx.restore();
    }
  }

  drawMinimap() {
    const size = 120;
    const padding = 20;
    const mx = this.canvas.width - size / 2 - padding;
    const my = this.canvas.height - size / 2 - padding;
    const r = size / 2;

    this.ctx.save();
    
    // Disable shadow effects for HUD rendering performance
    this.ctx.shadowBlur = 0;

    // 1. Draw outer circular glass card
    this.ctx.beginPath();
    this.ctx.arc(mx, my, r, 0, Math.PI * 2);
    this.ctx.fillStyle = 'rgba(20, 20, 25, 0.75)';
    this.ctx.fill();
    this.ctx.lineWidth = 1.5;
    this.ctx.strokeStyle = 'rgba(208, 188, 255, 0.4)';
    this.ctx.stroke();

    // Draw grid rings
    this.ctx.strokeStyle = 'rgba(208, 188, 255, 0.1)';
    this.ctx.lineWidth = 1;
    this.ctx.beginPath();
    this.ctx.arc(mx, my, r * 0.5, 0, Math.PI * 2);
    this.ctx.stroke();

    // Scale factor mapping local proximity (radarRange = 3000) to map radius (r = 60)
    const radarRange = 3000;
    const scale = r / radarRange;

    // Helper to draw a relative point on radar
    const drawRadarPoint = (pos, color, dotSize) => {
      const relX = pos.x - this.player.pos.x;
      const relY = pos.y - this.player.pos.y;
      const dist = Math.sqrt(relX * relX + relY * relY);

      if (dist < radarRange) {
        const rx = mx + relX * scale;
        const ry = my + relY * scale;

        this.ctx.save();
        this.ctx.fillStyle = color;
        this.ctx.beginPath();
        this.ctx.arc(rx, ry, dotSize, 0, Math.PI * 2);
        this.ctx.fill();
        this.ctx.restore();
      } else {
        // Draw pinned border indicator (very small and translucent)
        const angleToObj = Math.atan2(relY, relX);
        const rx = mx + Math.cos(angleToObj) * (r - 3);
        const ry = my + Math.sin(angleToObj) * (r - 3);
        
        this.ctx.save();
        this.ctx.fillStyle = color.startsWith('#') ? color + "66" : color; // semi-transparent
        this.ctx.beginPath();
        this.ctx.arc(rx, ry, 1.2, 0, Math.PI * 2);
        this.ctx.fill();
        this.ctx.restore();
      }
    };

    // 2. Draw Sun
    drawRadarPoint(new Vector2D(0, 0), '#FFE082', 4);

    // 3. Draw Planets
    this.planets.forEach(p => {
      drawRadarPoint(p.pos, p.planetColor || '#D0BCFF', 3.5);
    });

    // 4. Draw Orbiting Asteroids
    this.planets.forEach(p => {
      p.asteroids.forEach(ast => {
        drawRadarPoint(ast.pos, '#8D6E63', 1);
      });
    });

    // 4.5 Draw Deep Space Asteroids
    this.deepSpaceAsteroids.forEach(ast => {
      drawRadarPoint(ast.pos, '#8D6E63', 1);
    });

    // 4.6 Draw Debris
    this.debris.forEach(d => {
      drawRadarPoint(d.pos, 'rgba(200,120,80,0.5)', 1);
    });

    // 5. Draw Enemies
    this.enemies.forEach(e => {
      const color = e.enemyType === 'flagship' ? '#FF1744' : (e.planet ? '#FF5252' : '#FFAB40');
      const dotSize = e.enemyType === 'flagship' ? 4 : 2.5;
      drawRadarPoint(e.pos, color, dotSize);
    });

    // 6. Draw Easter Egg Space Cat
    if (this.spaceCat) {
      const color = this.spaceCat.visited ? '#A8C7FA' : '#FF4081';
      drawRadarPoint(this.spaceCat.pos, color, 3);
    }

    // 6.5 Draw Easter Egg Arkanoid Anomaly on radar
    if (this.arkanoidAnomaly) {
      drawRadarPoint(this.arkanoidAnomaly.pos, '#00E5FF', 3);
    }

    // 7. Draw Player (Centered at the center of the radar, pointing in player.angle)
    this.ctx.save();
    this.ctx.translate(mx, my);
    this.ctx.rotate(this.player.angle);
    this.ctx.fillStyle = '#D0BCFF';
    this.ctx.beginPath();
    this.ctx.moveTo(5, 0);
    this.ctx.lineTo(-4, -4);
    this.ctx.lineTo(-4, 4);
    this.ctx.closePath();
    this.ctx.fill();
    this.ctx.restore();

    // 8. Draw Title Label "Radar"
    this.ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    this.ctx.font = '700 8px Outfit';
    this.ctx.textAlign = 'center';
    this.ctx.fillText('RADAR PROX.', mx, my - r + 14);

    this.ctx.restore();
  }

  drawOffscreenIndicators() {
    const margin = 35;
    
    // 1. Planets indicators
    this.planets.forEach(p => {
      const sx = p.pos.x - this.camera.x;
      const sy = p.pos.y - this.camera.y;
      
      // Check if offscreen
      if (sx < 0 || sx > this.canvas.width || sy < 0 || sy > this.canvas.height) {
        const clampX = Math.max(margin, Math.min(this.canvas.width - margin, sx));
        const clampY = Math.max(margin, Math.min(this.canvas.height - margin, sy));
        const angle = Math.atan2(sy - clampY, sx - clampX);
        
        this.ctx.save();
        this.ctx.translate(clampX, clampY);
        this.ctx.rotate(angle);
        
        // Draw pointing arrow
        this.ctx.fillStyle = p.planetColor || '#D0BCFF';
        this.ctx.strokeStyle = '#FFFFFF';
        this.ctx.lineWidth = 1;
        this.ctx.beginPath();
        this.ctx.moveTo(12, 0);
        this.ctx.lineTo(-4, -8);
        this.ctx.lineTo(-4, 8);
        this.ctx.closePath();
        this.ctx.fill();
        this.ctx.stroke();
        this.ctx.restore();
        
        // Draw text label next to the arrow
        this.ctx.save();
        this.ctx.fillStyle = '#FFFFFF';
        this.ctx.font = 'bold 9px Outfit';
        this.ctx.textAlign = 'center';
        this.ctx.textBaseline = 'middle';
        this.ctx.shadowBlur = 4;
        this.ctx.shadowColor = '#000000';
        
        // Position text offset from arrow
        const tx = clampX + Math.cos(angle) * -18;
        const ty = clampY + Math.sin(angle) * -18;
        this.ctx.fillText(p.name.substring(0, 3).toUpperCase(), tx, ty);
        this.ctx.restore();
      }
    });

    // 2. Flagship boss indicator
    this.enemies.forEach(e => {
      if (e.enemyType === 'flagship') {
        const sx = e.pos.x - this.camera.x;
        const sy = e.pos.y - this.camera.y;
        
        if (sx < 0 || sx > this.canvas.width || sy < 0 || sy > this.canvas.height) {
          const clampX = Math.max(margin, Math.min(this.canvas.width - margin, sx));
          const clampY = Math.max(margin, Math.min(this.canvas.height - margin, sy));
          const angle = Math.atan2(sy - clampY, sx - clampX);
          
          this.ctx.save();
          this.ctx.translate(clampX, clampY);
          this.ctx.rotate(angle);
          
          this.ctx.fillStyle = '#FF1744'; // Ominous red for boss
          this.ctx.strokeStyle = '#FFFFFF';
          this.ctx.lineWidth = 1.5;
          this.ctx.beginPath();
          this.ctx.moveTo(15, 0);
          this.ctx.lineTo(-6, -10);
          this.ctx.lineTo(-6, 10);
          this.ctx.closePath();
          this.ctx.fill();
          this.ctx.stroke();
          this.ctx.restore();
          
          // Draw "JEFE" label
          this.ctx.save();
          this.ctx.fillStyle = '#FF1744';
          this.ctx.font = '900 10px Outfit';
          this.ctx.textAlign = 'center';
          this.ctx.textBaseline = 'middle';
          this.ctx.shadowBlur = 6;
          this.ctx.shadowColor = '#000000';
          
          const tx = clampX + Math.cos(angle) * -24;
          const ty = clampY + Math.sin(angle) * -24;
          this.ctx.fillText("JEFE", tx, ty);
          this.ctx.restore();
        }
      }
    });

    // 3. Space Cat indicator (if near and not visited)
    if (this.spaceCat && !this.spaceCat.visited) {
      const dist = this.player.pos.distance(this.spaceCat.pos);
      if (dist < 600) {
        const sx = this.spaceCat.pos.x - this.camera.x;
        const sy = this.spaceCat.pos.y - this.camera.y;
        
        if (sx < 0 || sx > this.canvas.width || sy < 0 || sy > this.canvas.height) {
          const clampX = Math.max(margin, Math.min(this.canvas.width - margin, sx));
          const clampY = Math.max(margin, Math.min(this.canvas.height - margin, sy));
          const angle = Math.atan2(sy - clampY, sx - clampX);
          
          this.ctx.save();
          this.ctx.translate(clampX, clampY);
          this.ctx.rotate(angle);
          
          this.ctx.fillStyle = '#FF4081'; // Neon pink for space cat!
          this.ctx.strokeStyle = '#FFFFFF';
          this.ctx.lineWidth = 1;
          this.ctx.beginPath();
          this.ctx.moveTo(12, 0);
          this.ctx.lineTo(-4, -8);
          this.ctx.lineTo(-4, 8);
          this.ctx.closePath();
          this.ctx.fill();
          this.ctx.stroke();
          this.ctx.restore();
          
          // Draw emoji label
          this.ctx.save();
          this.ctx.font = '12px Outfit';
          this.ctx.textAlign = 'center';
          this.ctx.textBaseline = 'middle';
          this.ctx.shadowBlur = 4;
          this.ctx.shadowColor = '#000000';
          
          const tx = clampX + Math.cos(angle) * -18;
          const ty = clampY + Math.sin(angle) * -18;
          this.ctx.fillText("🐱", tx, ty);
          this.ctx.restore();
        }
      }
    }

    // 4. Arkanoid Anomaly indicator (if within 1200px range)
    if (this.arkanoidAnomaly) {
      const dist = this.player.pos.distance(this.arkanoidAnomaly.pos);
      if (dist < 1200) {
        const sx = this.arkanoidAnomaly.pos.x - this.camera.x;
        const sy = this.arkanoidAnomaly.pos.y - this.camera.y;
        
        if (sx < 0 || sx > this.canvas.width || sy < 0 || sy > this.canvas.height) {
          const clampX = Math.max(margin, Math.min(this.canvas.width - margin, sx));
          const clampY = Math.max(margin, Math.min(this.canvas.height - margin, sy));
          const angle = Math.atan2(sy - clampY, sx - clampX);
          
          this.ctx.save();
          this.ctx.translate(clampX, clampY);
          this.ctx.rotate(angle);
          
          this.ctx.fillStyle = '#00E5FF'; // Cyan for arcade
          this.ctx.strokeStyle = '#FFFFFF';
          this.ctx.lineWidth = 1;
          this.ctx.beginPath();
          this.ctx.moveTo(12, 0);
          this.ctx.lineTo(-4, -8);
          this.ctx.lineTo(-4, 8);
          this.ctx.closePath();
          this.ctx.fill();
          this.ctx.stroke();
          this.ctx.restore();
          
          // Draw arcade emoji label
          this.ctx.save();
          this.ctx.font = '12px Outfit';
          this.ctx.textAlign = 'center';
          this.ctx.textBaseline = 'middle';
          this.ctx.shadowBlur = 4;
          this.ctx.shadowColor = '#000000';
          
          const tx = clampX + Math.cos(angle) * -18;
          const ty = clampY + Math.sin(angle) * -18;
          this.ctx.fillText("🕹️", tx, ty);
          this.ctx.restore();
        }
      }
    }
  }

  initArkanoidEasterEgg() {
    this.gameState = 'arkanoid';
    
    // Hide main HUD (adds the 'in-wormhole' class which hides HUD bars)
    const hudEl = document.getElementById('hud');
    if (hudEl) {
      hudEl.classList.add('in-wormhole');
    }

    // Set up paddle
    this.arkanoidPaddle = {
      x: this.canvas.width / 2,
      y: this.canvas.height - 80,
      width: 140,
      height: 12,
      speed: 10
    };

    // Set up ball
    this.arkanoidBall = {
      x: this.canvas.width / 2,
      y: this.canvas.height - 120,
      vx: 4.5,
      vy: -5.5,
      radius: 8.5,
      active: true
    };

    // Set up brick grid
    this.arkanoidCrystals = [];
    const cols = 8;
    const rows = 4;
    const padding = 12;
    const totalPaddingWidth = padding * (cols + 1);
    const availableWidth = this.canvas.width - totalPaddingWidth;
    const brickWidth = Math.max(70, Math.min(130, availableWidth / cols));
    const brickHeight = 22;
    
    const startX = (this.canvas.width - (cols * brickWidth + (cols - 1) * padding)) / 2;
    const startY = 150;
    
    const colors = ['#FF8A80', '#D0BCFF', '#00E5FF', '#00E676']; // Pink, Purple, Cyan, Green
    const hpValues = [3, 2, 2, 1];
    
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        this.arkanoidCrystals.push({
          x: startX + c * (brickWidth + padding),
          y: startY + r * (brickHeight + padding),
          w: brickWidth,
          h: brickHeight,
          hp: hpValues[r],
          maxHp: hpValues[r],
          color: colors[r]
        });
      }
    }
  }

  updateArkanoid() {
    // 1. Particle System update (for sparkles on hits/shatters)
    this.particles.update(this.canvas.width, this.canvas.height);

    // 2. Paddle movement (A/D, Arrow keys, or Mouse)
    const hw = this.arkanoidPaddle.width / 2;
    if (this.player.keys['a'] || this.player.keys['arrowleft']) {
      this.arkanoidPaddle.x -= this.arkanoidPaddle.speed;
    } else if (this.player.keys['d'] || this.player.keys['arrowright']) {
      this.arkanoidPaddle.x += this.arkanoidPaddle.speed;
    } else {
      // Smooth slide to mouse pointer position
      const targetX = this.player.mouseCanvasX;
      this.arkanoidPaddle.x += (targetX - this.arkanoidPaddle.x) * 0.18;
    }
    this.arkanoidPaddle.x = Math.max(hw, Math.min(this.canvas.width - hw, this.arkanoidPaddle.x));

    // 3. Ball movement & physics
    const b = this.arkanoidBall;
    b.x += b.vx;
    b.y += b.vy;

    // Side wall collision
    if (b.x < b.radius) {
      b.x = b.radius;
      b.vx = Math.abs(b.vx);
      this.playSynthSound('hit');
    } else if (b.x > this.canvas.width - b.radius) {
      b.x = this.canvas.width - b.radius;
      b.vx = -Math.abs(b.vx);
      this.playSynthSound('hit');
    }

    // Top wall collision (below retro title panel)
    if (b.y < b.radius + 120) {
      b.y = b.radius + 120;
      b.vy = Math.abs(b.vy);
      this.playSynthSound('hit');
    }

    // Paddle collision
    if (b.y >= this.arkanoidPaddle.y - b.radius &&
        b.y <= this.arkanoidPaddle.y + this.arkanoidPaddle.height + b.radius &&
        b.x >= this.arkanoidPaddle.x - hw &&
        b.x <= this.arkanoidPaddle.x + hw) {
      
      b.vy = -Math.abs(b.vy);
      // Change bounce angle based on where it hit the paddle
      const relHit = (b.x - this.arkanoidPaddle.x) / hw;
      b.vx = relHit * 6.5;
      
      this.playSynthSound('hit');
      this.particles.emitShieldRipple(b.x, b.y, '#00E5FF', 14);
    }

    // Fall out bottom (Lose / return to space)
    if (b.y > this.canvas.height + 40) {
      this.exitArkanoidEasterEgg(false);
      return;
    }

    // 4. Brick collisions
    for (let i = this.arkanoidCrystals.length - 1; i >= 0; i--) {
      const c = this.arkanoidCrystals[i];
      
      const closestX = Math.max(c.x, Math.min(b.x, c.x + c.w));
      const closestY = Math.max(c.y, Math.min(b.y, c.y + c.h));
      
      const dx = b.x - closestX;
      const dy = b.y - closestY;
      const dist = Math.hypot(dx, dy);
      
      if (dist < b.radius) {
        // Bounce ball (simple axis check)
        if (b.x < c.x || b.x > c.x + c.w) {
          b.vx = -b.vx;
        } else {
          b.vy = -b.vy;
        }
        
        c.hp--;
        this.particles.emitExplosion(closestX, closestY, c.color, 8);
        this.playSynthSound('hit');
        
        if (c.hp <= 0) {
          this.particles.emitExplosion(c.x + c.w / 2, c.y + c.h / 2, c.color, 18);
          this.arkanoidCrystals.splice(i, 1);
          this.playSynthSound('unlock');
        }
        break;
      }
    }

    // 5. Win condition
    if (this.arkanoidCrystals.length === 0) {
      this.exitArkanoidEasterEgg(true);
    }

    // 6. Escape to quit early
    if (this.player.keys['escape']) {
      this.exitArkanoidEasterEgg(false);
    }
  }

  drawArkanoid() {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    // Dark grid background
    this.ctx.fillStyle = '#0B0A10';
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    // Neon grid lines
    this.ctx.strokeStyle = 'rgba(0, 229, 255, 0.04)';
    this.ctx.lineWidth = 1;
    for (let x = 0; x < this.canvas.width; x += 40) {
      this.ctx.beginPath();
      this.ctx.moveTo(x, 0);
      this.ctx.lineTo(x, this.canvas.height);
      this.ctx.stroke();
    }
    for (let y = 0; y < this.canvas.height; y += 40) {
      this.ctx.beginPath();
      this.ctx.moveTo(0, y);
      this.ctx.lineTo(this.canvas.width, y);
      this.ctx.stroke();
    }

    // Border surrounding playfield
    this.ctx.strokeStyle = 'rgba(208, 188, 255, 0.25)';
    this.ctx.lineWidth = 4;
    this.ctx.beginPath();
    this.ctx.moveTo(10, this.canvas.height);
    this.ctx.lineTo(10, 115);
    this.ctx.lineTo(this.canvas.width - 10, 115);
    this.ctx.lineTo(this.canvas.width - 10, this.canvas.height);
    this.ctx.stroke();

    // Draw Bricks
    this.arkanoidCrystals.forEach(c => {
      this.ctx.save();
      // Alpha based on HP
      this.ctx.fillStyle = c.color + (c.hp === 3 ? '66' : (c.hp === 2 ? '4D' : '33'));
      this.ctx.strokeStyle = c.color;
      this.ctx.lineWidth = 1.8;
      
      this.ctx.beginPath();
      this.ctx.roundRect(c.x, c.y, c.w, c.h, 4);
      this.ctx.fill();
      this.ctx.stroke();

      // Top specular highlight line
      this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
      this.ctx.lineWidth = 1;
      this.ctx.beginPath();
      this.ctx.moveTo(c.x + 3, c.y + 3);
      this.ctx.lineTo(c.x + c.w - 3, c.y + 3);
      this.ctx.stroke();
      this.ctx.restore();
    });

    // Draw Paddle (Retro glow bar)
    const pad = this.arkanoidPaddle;
    this.ctx.save();
    this.ctx.fillStyle = '#00E5FF';
    this.ctx.strokeStyle = '#FFFFFF';
    this.ctx.lineWidth = 1.5;
    this.ctx.shadowColor = '#00E5FF';
    this.ctx.shadowBlur = 12;
    this.ctx.beginPath();
    this.ctx.roundRect(pad.x - pad.width / 2, pad.y, pad.width, pad.height, 6);
    this.ctx.fill();
    this.ctx.stroke();
    this.ctx.restore();

    // Draw Ball (Retro glow orb)
    const b = this.arkanoidBall;
    this.ctx.save();
    this.ctx.fillStyle = '#FFFFFF';
    this.ctx.strokeStyle = '#00E5FF';
    this.ctx.lineWidth = 2.0;
    this.ctx.shadowColor = '#00E5FF';
    this.ctx.shadowBlur = 10;
    this.ctx.beginPath();
    this.ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
    this.ctx.fill();
    this.ctx.stroke();
    this.ctx.restore();

    // Draw particle sparkles
    this.particles.drawParticles(this.ctx, { x: 0, y: 0 });

    // CRT Arcade cabinet glass screen curvature/scanline overlay effect
    this.ctx.save();
    this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.025)';
    this.ctx.lineWidth = 1;
    for (let sy = 0; sy < this.canvas.height; sy += 3) {
      this.ctx.beginPath();
      this.ctx.moveTo(0, sy);
      this.ctx.lineTo(this.canvas.width, sy);
      this.ctx.stroke();
    }
    this.ctx.restore();

    // Text instructions
    this.ctx.save();
    this.ctx.textAlign = 'center';
    
    // Header
    this.ctx.fillStyle = '#D0BCFF';
    this.ctx.font = 'bold 18px Outfit';
    this.ctx.fillText("🕹️ ZONA RETRO: MINIARKANOID 🕹️", this.canvas.width / 2, 42);

    this.ctx.fillStyle = '#B39DDB';
    this.ctx.font = '600 11px Outfit';
    this.ctx.fillText("Usa el RATÓN (o A/D / Flechas) para rebotar la esfera y romper los cristales", this.canvas.width / 2, 68);
    this.ctx.fillText("Pulsa ESCAPE para abortar y salir al espacio exterior", this.canvas.width / 2, 88);

    // Remaining count indicator
    this.ctx.fillStyle = '#00E676';
    this.ctx.font = '800 13px monospace';
    this.ctx.fillText(`ANOMALÍAS CRISTALINAS RESTANTES: ${this.arkanoidCrystals.length}`, this.canvas.width / 2, 108);

    this.ctx.restore();
  }

  exitArkanoidEasterEgg(victory) {
    this.gameState = 'playing';

    // Restore HUD display
    const hudEl = document.getElementById('hud');
    if (hudEl) {
      hudEl.classList.remove('in-wormhole');
    }

    // Clear player keys to prevent sticky key issues
    this.player.keys = {};

    if (victory) {
      this.credits += 500;
      this.score += 2500;
      this.playSynthSound('unlock');
      
      // Spawn massive beautiful particle burst around ship
      for (let pIdx = 0; pIdx < 80; pIdx++) {
        this.particles.emitExplosion(this.player.pos.x, this.player.pos.y, '#00E676', 50);
      }

      if (this.uiCallbacks.onSystemAlert) {
        this.uiCallbacks.onSystemAlert("[EASTER EGG] ¡SIMULADOR SUPERADO! +500 Créditos y +2500 Puntos otorgados.");
      }
    } else {
      if (this.uiCallbacks.onSystemAlert) {
        this.uiCallbacks.onSystemAlert("Simulación Arkanoid terminada. Retorno a los mandos del caza.");
      }
    }
  }

  initWormholeTutorial() {
    this.gameState = 'intro';
    const hudEl = document.getElementById('hud');
    if (hudEl) hudEl.classList.add('in-wormhole');

    this.introState = 'combat';
    this.introWave = 0;
    this.introTotalWaves = 2;

    // Intro ship controls (separate from physics engine)
    this.introShip = {
      x: this.canvas.width / 2,
      y: this.canvas.height - 110,
      lastFire: 0,
      hitFlash: 0
    };

    // Set player avatar + clear physics state
    this.player.pos.x = this.introShip.x;
    this.player.pos.y = this.introShip.y;
    this.player.vel.x = 0;
    this.player.vel.y = 0;
    this.player.angle = -Math.PI / 2;
    this.player.lasers = [];
    this.player.bombs = [];
    this.player.setEmotion('excited', 9999);

    // Two-layer scrolling star field
    this.introStars = [];
    for (let i = 0; i < 90; i++) {
      this.introStars.push({ x: Math.random() * this.canvas.width, y: Math.random() * this.canvas.height, vy: 0.5 + Math.random() * 1.0, r: 0.4 + Math.random() * 0.9, a: 0.25 + Math.random() * 0.45 });
    }
    for (let i = 0; i < 28; i++) {
      this.introStars.push({ x: Math.random() * this.canvas.width, y: Math.random() * this.canvas.height, vy: 1.8 + Math.random() * 2.0, r: 1.0 + Math.random() * 1.8, a: 0.55 + Math.random() * 0.4 });
    }

    this.introLasers = [];
    this.introEnemyLasers = [];
    this.introEnemies = [];
    this.introParticles = [];

    // Wormhole portal state
    this.introPortal = { x: this.canvas.width / 2, y: 90, radius: 0, active: false, rot: 0 };

    this.introWarpActive = false;
    this.introWarpTimer = 0;
    this.introFlash = 0;

    this._spawnIntroWave(0);
  }

  _spawnIntroWave(waveIndex) {
    this.introEnemies = [];
    this.introEnemyLasers = [];
    const W = this.canvas.width;

    const waveDefs = [
      { count: 8,  cols: 8, hp: 1 },
      { count: 10, cols: 5, hp: 1 }
    ];
    const def = waveDefs[Math.min(waveIndex, waveDefs.length - 1)];
    const spacing = Math.min(74, (W - 80) / def.cols);

    for (let i = 0; i < def.count; i++) {
      const col = i % def.cols;
      const row = Math.floor(i / def.cols);
      const startX = W / 2 - (def.cols - 1) * spacing / 2;
      const x = startX + col * spacing;
      const stagger = Math.abs(col - (def.cols - 1) / 2) * 16;
      const y = -70 - row * 58 - stagger;
      const isElite = waveIndex > 0 && (col === 0 || col === def.cols - 1);

      this.introEnemies.push({
        x, y,
        formX: x,
        formY: 68 + row * 58,
        vx: 0, vy: 2.0 + Math.random() * 0.7,
        hp: isElite ? 2 : 1,
        maxHp: isElite ? 2 : 1,
        isElite,
        inFormation: false,
        diveTimer: 220 + i * 22 + Math.random() * 80,
        isDiving: false,
        diveVx: 0, diveVy: 0,
        fireTimer: 110 + Math.random() * 110,
        oscT: Math.random() * Math.PI * 2,
        dead: false
      });
    }
  }


  exitWormhole() {
    this.gameState = 'playing';
    
    // Remove class from HUD to restore game status controls
    const hudEl = document.getElementById('hud');
    if (hudEl) {
      hudEl.classList.remove('in-wormhole');
    }

    this.player.respawn(150, 150);
    this.flashAlpha = 1.0;
    this.screenShake = 20;
    this.playSynthSound('respawn');

    if (this.uiCallbacks.onSystemAlert) {
      this.uiCallbacks.onSystemAlert("¡HIPERESPACIO ESTABILIZADO! Sector Alpha alcanzado.");
    }
    
    // Spawn initial roaming pirates around new sector
    this.enemies = [];
    this.deepSpaceAsteroids = [];
    this.debris = [];
    for (let i = 0; i < 3; i++) {
      this.spawnRoamingEnemy();
    }
    
    this.saveProgress();
  }

  updateWormhole() {
    const W = this.canvas.width;
    const H = this.canvas.height;

    // Decay screen shake
    if (this.screenShake > 0) this.screenShake *= 0.9;

    // Update scrolling stars
    for (const s of this.introStars) {
      s.y += s.vy;
      if (s.y > H + 4) s.y = -4;
    }

    if (this.introWarpActive) {
      this._updateIntroWarp(W, H);
      return;
    }

    // Player ship movement
    const keys = this.player.keys;
    const isBoosting = keys['shift'];
    const spd = isBoosting ? 14 : 9;

    if (keys['a'] || keys['arrowleft']) {
      this.introShip.x -= spd;
    } else if (keys['d'] || keys['arrowright']) {
      this.introShip.x += spd;
    } else {
      this.introShip.x += (this.player.mouseCanvasX - this.introShip.x) * 0.11;
    }
    if (keys['w'] || keys['arrowup']) {
      this.introShip.y -= spd;
    } else if (keys['s'] || keys['arrowdown']) {
      this.introShip.y += spd;
    }
    this.introShip.x = Math.max(38, Math.min(W - 38, this.introShip.x));
    this.introShip.y = Math.max(H * 0.42, Math.min(H - 55, this.introShip.y));

    // Sync player avatar (for draw call)
    this.player.pos.x = this.introShip.x;
    this.player.pos.y = this.introShip.y;
    this.player.angle = -Math.PI / 2;
    this.player.isBoosting = isBoosting;

    // Manually tick emotion timer
    if (this.player.emotionTimer > 0) {
      this.player.emotionTimer--;
      if (this.player.emotionTimer <= 0) {
        this.player.emotionState = 'excited';
        this.player.emotionTimer = 9999;
      }
    }
    if (this.introShip.hitFlash > 0) this.introShip.hitFlash--;

    // Fire player lasers
    const isFiring = keys['space'] || keys['leftclick'];
    const now = Date.now();
    if (isFiring && now - this.introShip.lastFire > 155) {
      this.introShip.lastFire = now;
      this.introLasers.push({ x: this.introShip.x - 16, y: this.introShip.y - 18, vy: -15 });
      this.introLasers.push({ x: this.introShip.x + 16, y: this.introShip.y - 18, vy: -15 });
      this.playSynthSound('shoot');
    }

    // Update player lasers
    for (let i = this.introLasers.length - 1; i >= 0; i--) {
      this.introLasers[i].y += this.introLasers[i].vy;
      if (this.introLasers[i].y < -12) this.introLasers.splice(i, 1);
    }

    // Update enemies
    const alive = this.introEnemies.filter(e => !e.dead);
    for (const e of alive) {
      e.oscT += 0.022;

      if (!e.inFormation) {
        e.y += e.vy;
        if (e.y >= e.formY) { e.y = e.formY; e.x = e.formX; e.inFormation = true; }
      } else if (e.isDiving) {
        e.x += e.diveVx;
        e.y += e.diveVy;
        e.diveVy *= 1.015;
        if (e.y > H + 60) {
          e.y = -60; e.x = e.formX; e.isDiving = false; e.inFormation = false;
          e.vy = 2.0 + Math.random() * 0.5;
          e.diveTimer = 180 + Math.random() * 120;
        }
      } else {
        e.x = e.formX + Math.sin(e.oscT) * 30;
        e.diveTimer--;
        if (e.diveTimer <= 0) {
          e.isDiving = true;
          const dx = this.introShip.x - e.x;
          const dy = this.introShip.y - e.y;
          const d = Math.hypot(dx, dy) || 1;
          e.diveVx = (dx / d) * 3.5;
          e.diveVy = 5.5;
        }
        e.fireTimer--;
        if (e.fireTimer <= 0) {
          e.fireTimer = 85 + Math.random() * 100;
          const dx = this.introShip.x - e.x;
          const dy = this.introShip.y - e.y;
          const d = Math.hypot(dx, dy) || 1;
          this.introEnemyLasers.push({ x: e.x, y: e.y + 12, vx: (dx / d) * 4.2, vy: (dy / d) * 4.2 });
        }
      }
    }

    // Update enemy lasers
    for (let i = this.introEnemyLasers.length - 1; i >= 0; i--) {
      const el = this.introEnemyLasers[i];
      el.x += el.vx; el.y += el.vy;
      if (el.x < -12 || el.x > W + 12 || el.y > H + 12 || el.y < -12) this.introEnemyLasers.splice(i, 1);
    }

    // Player laser vs enemy collision
    for (let li = this.introLasers.length - 1; li >= 0; li--) {
      const l = this.introLasers[li];
      let hit = false;
      for (const e of alive) {
        if (Math.hypot(l.x - e.x, l.y - e.y) < 24) {
          e.hp--;
          hit = true;
          this.introParticles.push({ x: l.x, y: l.y, vx: 0, vy: 0, life: 14, maxLife: 14, r: 2, color: e.isElite ? '#FF8C00' : '#00E5FF' });
          if (e.hp <= 0) {
            e.dead = true;
            this.awardPoints(150, e.x, e.y);
            this.playSynthSound('unlock');
            for (let p = 0; p < 9; p++) {
              const a = Math.random() * Math.PI * 2;
              const sp = 1.4 + Math.random() * 2.8;
              this.introParticles.push({ x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 32, maxLife: 32, r: 1.5 + Math.random() * 2, color: e.isElite ? '#FF8C00' : '#00E5FF' });
            }
          }
          break;
        }
      }
      if (hit) this.introLasers.splice(li, 1);
    }

    // Enemy laser vs player collision
    if (this.introShip.hitFlash <= 0) {
      for (let i = this.introEnemyLasers.length - 1; i >= 0; i--) {
        const el = this.introEnemyLasers[i];
        if (Math.hypot(el.x - this.introShip.x, el.y - this.introShip.y) < 22) {
          this.introEnemyLasers.splice(i, 1);
          this.introShip.hitFlash = 42;
          this.screenShake = 7;
          this.player.setEmotion('hit', 38);
          this.playSynthSound('hit');
        }
      }
    }

    // Update particles
    for (let i = this.introParticles.length - 1; i >= 0; i--) {
      const p = this.introParticles[i];
      p.x += p.vx; p.y += p.vy;
      p.life--;
      if (p.life <= 0) this.introParticles.splice(i, 1);
    }

    // Portal rotation
    this.introPortal.rot += 0.018;

    // Wave clear check
    if (this.introEnemies.length > 0 && this.introEnemies.every(e => e.dead)) {
      this.introWave++;
      if (this.introWave >= this.introTotalWaves) {
        this.introPortal.active = true;
        this.introWarpActive = true;
        this.introWarpTimer = 200;
        this.player.setEmotion('excited', 9999);
        this.playSynthSound('respawn');
        if (this.uiCallbacks && this.uiCallbacks.onSystemAlert) {
          this.uiCallbacks.onSystemAlert('¡SECTOR DESPEJADO! Abriendo túnel de gusano...');
        }
      } else {
        this._spawnIntroWave(this.introWave);
      }
    }
  }

  _updateIntroWarp(W, H) {
    // Grow portal
    if (this.introPortal.radius < 95) this.introPortal.radius += 2.5;
    this.introPortal.rot += 0.03;

    // Ship flies toward portal
    this.introShip.x += (this.introPortal.x - this.introShip.x) * 0.03;
    this.introShip.y += (this.introPortal.y - this.introShip.y) * 0.03;
    this.player.pos.x = this.introShip.x;
    this.player.pos.y = this.introShip.y;
    this.player.angle = -Math.PI / 2;
    this.player.isBoosting = true;

    this.screenShake = Math.min((200 - this.introWarpTimer) / 22, 9);
    this.introWarpTimer--;

    if (this.introWarpTimer <= 35) {
      this.introFlash = Math.min(1, this.introFlash + 0.03);
    }
    if (this.introWarpTimer <= 0) this.exitWormhole();
  }

  drawWormhole() {
    const W = this.canvas.width;
    const H = this.canvas.height;
    const ctx = this.ctx;

    // Apply screen shake transform
    ctx.save();
    if (this.screenShake > 0.5) {
      ctx.translate((Math.random() - 0.5) * this.screenShake, (Math.random() - 0.5) * this.screenShake);
    }

    // 1. Space background
    ctx.fillStyle = '#05050C';
    ctx.fillRect(0, 0, W, H);

    // Nebula blobs
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const nb1 = ctx.createRadialGradient(W * 0.22, H * 0.3, 10, W * 0.22, H * 0.3, W * 0.45);
    nb1.addColorStop(0, 'rgba(20, 40, 120, 0.22)');
    nb1.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = nb1;
    ctx.fillRect(0, 0, W, H);
    const nb2 = ctx.createRadialGradient(W * 0.8, H * 0.55, 10, W * 0.8, H * 0.55, W * 0.42);
    nb2.addColorStop(0, 'rgba(70, 15, 90, 0.18)');
    nb2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = nb2;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();

    // 2. Scrolling stars
    for (const s of this.introStars) {
      ctx.globalAlpha = s.a;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 3. Wormhole portal
    if (this.introPortal.active && this.introPortal.radius > 2) {
      const { x: px, y: py, radius: pr, rot } = this.introPortal;
      ctx.save();

      // Outer diffuse glow
      const glow = ctx.createRadialGradient(px, py, pr * 0.5, px, py, pr * 2.2);
      glow.addColorStop(0, 'rgba(0, 200, 255, 0.14)');
      glow.addColorStop(0.5, 'rgba(80, 100, 240, 0.08)');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(px, py, pr * 2.2, 0, Math.PI * 2);
      ctx.fill();

      // Inner event horizon gradient
      const horiz = ctx.createRadialGradient(px, py, 0, px, py, pr * 0.92);
      horiz.addColorStop(0, 'rgba(220, 240, 255, 0.95)');
      horiz.addColorStop(0.25, 'rgba(60, 160, 230, 0.75)');
      horiz.addColorStop(0.6, 'rgba(20, 40, 120, 0.45)');
      horiz.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = horiz;
      ctx.beginPath();
      ctx.arc(px, py, pr * 0.92, 0, Math.PI * 2);
      ctx.fill();

      // Spinning outer ring segments
      ctx.strokeStyle = '#00E5FF';
      ctx.lineWidth = 3;
      ctx.shadowBlur = 20;
      ctx.shadowColor = '#00E5FF';
      for (let seg = 0; seg < 6; seg++) {
        const a0 = rot + (seg / 6) * Math.PI * 2;
        const a1 = a0 + Math.PI / 7;
        ctx.beginPath();
        ctx.arc(px, py, pr, a0, a1);
        ctx.stroke();
      }
      // Counter-rotating inner ring
      ctx.strokeStyle = '#A080FF';
      ctx.lineWidth = 1.8;
      ctx.shadowColor = '#A080FF';
      for (let seg = 0; seg < 4; seg++) {
        const a0 = -rot * 0.7 + (seg / 4) * Math.PI * 2;
        const a1 = a0 + Math.PI / 5.5;
        ctx.beginPath();
        ctx.arc(px, py, pr * 0.68, a0, a1);
        ctx.stroke();
      }
      ctx.shadowBlur = 0;
      ctx.restore();
    }

    // 4. Enemy lasers
    ctx.save();
    ctx.shadowBlur = 9;
    ctx.shadowColor = '#FF3030';
    for (const el of this.introEnemyLasers) {
      ctx.fillStyle = '#FF5050';
      ctx.beginPath();
      ctx.arc(el.x, el.y, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FF9090';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(el.x, el.y);
      ctx.lineTo(el.x - el.vx * 2, el.y - el.vy * 2);
      ctx.stroke();
    }
    ctx.restore();

    // 5. Player lasers
    ctx.save();
    ctx.shadowBlur = 12;
    ctx.shadowColor = '#00E5FF';
    ctx.strokeStyle = '#00E5FF';
    ctx.lineWidth = 3;
    for (const l of this.introLasers) {
      ctx.beginPath();
      ctx.moveTo(l.x, l.y);
      ctx.lineTo(l.x, l.y + 16);
      ctx.stroke();
    }
    ctx.restore();

    // 6. Enemies
    for (const e of this.introEnemies) {
      if (e.dead) continue;
      ctx.save();
      ctx.translate(e.x, e.y);
      if (e.isDiving) {
        ctx.rotate(Math.atan2(e.diveVy, e.diveVx) + Math.PI / 2);
      }
      ctx.shadowBlur = 10;
      ctx.shadowColor = e.isElite ? '#FF8C00' : '#7C4DFF';

      // Body
      ctx.fillStyle = e.isElite ? '#231200' : '#161828';
      ctx.strokeStyle = e.isElite ? '#FF8C00' : '#7C4DFF';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, -20);
      ctx.lineTo(-11, 2);
      ctx.lineTo(-8, 12);
      ctx.lineTo(0, 8);
      ctx.lineTo(8, 12);
      ctx.lineTo(11, 2);
      ctx.closePath();
      ctx.fill(); ctx.stroke();

      // Wings
      ctx.fillStyle = e.isElite ? '#180900' : '#0E1020';
      ctx.beginPath();
      ctx.moveTo(-11, 2); ctx.lineTo(-28, 10); ctx.lineTo(-11, 12); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(11, 2); ctx.lineTo(28, 10); ctx.lineTo(11, 12); ctx.closePath();
      ctx.fill(); ctx.stroke();

      // Cockpit
      ctx.fillStyle = e.isElite ? '#FF8C00' : '#7C4DFF';
      ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.ellipse(0, -6, 4, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      // Engine glow
      ctx.fillStyle = e.isElite ? '#FF4400' : '#4040FF';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(0, 12, 3 + Math.random() * 1.5, 0, Math.PI * 2);
      ctx.fill();

      // HP bar for elites
      if (e.isElite && e.maxHp > 1) {
        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(-12, 18, 24, 3);
        ctx.fillStyle = '#FF8C00';
        ctx.fillRect(-12, 18, 24 * (e.hp / e.maxHp), 3);
      }
      ctx.restore();
    }

    // 7. Particles (hit sparks / explosions)
    for (const p of this.introParticles) {
      ctx.globalAlpha = p.life / p.maxLife;
      ctx.fillStyle = p.color;
      ctx.shadowBlur = 5;
      ctx.shadowColor = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;

    // 8. Player ship (flash on hit)
    const showShip = this.introShip.hitFlash <= 0 || Math.floor(this.introShip.hitFlash / 5) % 2 === 0;
    if (showShip) {
      this.player.draw(ctx, { x: 0, y: 0 });
    }

    ctx.restore(); // end screen shake

    // 9. HUD overlay (no shake)
    ctx.save();

    // Top bar background
    ctx.fillStyle = 'rgba(5, 8, 18, 0.75)';
    ctx.fillRect(0, 0, W, 68);
    ctx.strokeStyle = 'rgba(91, 138, 240, 0.2)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, 68); ctx.lineTo(W, 68);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    // Sub-title
    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(91, 138, 240, 0.7)';
    ctx.fillText('COMBATE DE ACCESO — SECTOR BLOTHOR ALPHA', W / 2, 10);

    // Wave / status title
    ctx.font = 'bold 19px "Space Grotesk", sans-serif';
    ctx.fillStyle = '#FFFFFF';
    if (this.introWarpActive) {
      ctx.fillText('SECTOR DESPEJADO — ACTIVANDO HIPERESPACIO', W / 2, 28);
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.fillStyle = '#00E5FF';
      const sec = Math.max(1, Math.ceil(this.introWarpTimer / 60));
      ctx.fillText('SALTANDO EN ' + sec + '...', W / 2, 52);
    } else {
      ctx.fillText('OLEADA ' + (this.introWave + 1) + ' DE ' + this.introTotalWaves, W / 2, 28);
      const alive = this.introEnemies.filter(e => !e.dead).length;
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.fillStyle = alive > 0 ? '#00E5FF' : '#80E8D0';
      ctx.fillText('ENEMIGOS RESTANTES: ' + alive, W / 2, 52);
    }

    // Bottom hint
    ctx.font = '600 10px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(138, 156, 192, 0.5)';
    ctx.fillText('MOUSE o WASD para mover  ·  CLICK o ESPACIO para disparar', W / 2, H - 18);

    // Skip button (same coordinates as original click handler)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.strokeStyle = 'rgba(208, 188, 255, 0.4)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(W - 150, 25, 120, 34, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 11px Outfit';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SALTAR INTRO', W - 90, 42);

    ctx.restore();

    // 10. Warp flash overlay
    if (this.introFlash > 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, ' + Math.min(this.introFlash, 1) + ')';
      ctx.fillRect(0, 0, W, H);
    }
  }

}

class PowerUp {
  constructor(x, y, type) {
    this.pos = new Vector2D(x, y);
    this.type = type; // 'triple', 'mega', 'shield'
    this.radius = 11;
    this.life = 660; // 11 seconds to pick it up
    this.rotation = Math.random() * Math.PI * 2;
    this.color = type === 'triple' ? '#00E5FF' : (type === 'mega' ? '#FF1744' : '#00E676');
  }

  update() {
    this.rotation += 0.025;
    this.life--;
  }

  draw(ctx, camera) {
    const sx = this.pos.x - camera.x;
    const sy = this.pos.y - camera.y;

    const pulse = 1.0 + 0.12 * Math.sin(Date.now() * 0.007);

    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(this.rotation);

    ctx.shadowBlur = 10 * pulse;
    ctx.shadowColor = this.color;

    ctx.strokeStyle = this.color;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, this.radius * pulse, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = 'rgba(30, 30, 40, 0.6)';
    ctx.fill();

    ctx.fillStyle = this.color;
    if (this.type === 'triple') {
      ctx.beginPath();
      ctx.arc(-3, 2, 1.8, 0, Math.PI * 2);
      ctx.arc(3, 2, 1.8, 0, Math.PI * 2);
      ctx.arc(0, -3.2, 1.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (this.type === 'mega') {
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('M', 0, 0);
    } else {
      ctx.fillRect(-1.5, -5.5, 3, 11);
      ctx.fillRect(-5.5, -1.5, 11, 3);
    }

    ctx.restore();
  }
}
