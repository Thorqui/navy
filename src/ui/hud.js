export class HUDManager {
  constructor(engine) {
    this.engine = engine;
    this.minimapCanvas = document.getElementById('minimapCanvas');
    this.minimapCtx = this.minimapCanvas.getContext('2d');
    
    // Alert timeouts
    this.alertTimeout = null;

    // HUD element cache
    this.elements = {
      hullVal: document.getElementById('hull-value'),
      hullBar: document.getElementById('hull-bar'),
      shieldVal: document.getElementById('shield-value'),
      shieldBar: document.getElementById('shield-bar'),
      weaponVal: document.getElementById('weapon-value'),
      weaponBar: document.getElementById('weapon-bar'),
      turboVal: document.getElementById('turbo-value'),
      turboBar: document.getElementById('turbo-bar'),
      unlockedCount: document.getElementById('unlocked-count'),
      totalCount: document.getElementById('total-count'),
      systemAlert: document.getElementById('system-alert'),
      alertMessage: document.getElementById('alert-message'),
      actionPrompt: document.getElementById('action-prompt'),
      actionBtnText: document.getElementById('action-btn-text'),
      scoreVal: document.getElementById('hud-score'),
      creditsVal: document.getElementById('hud-credits')
    };

    // Shop Elements & Listeners
    this.shopModal = document.getElementById('shop-modal');
    this.shopCloseBtn = document.getElementById('shop-close-btn');
    this.shopTrigger = document.getElementById('hud-shop-trigger');
    this.shopCreditsValue = document.getElementById('shop-credits-value');

    if (this.shopTrigger) {
      this.shopTrigger.addEventListener('click', () => this.openShop());
    }
    if (this.shopCloseBtn) {
      this.shopCloseBtn.addEventListener('click', () => this.closeShop());
    }

    // Set up buy buttons
    const upgradeTypes = ['maxSpeed', 'maxHealth', 'damage', 'shieldRegen'];
    upgradeTypes.forEach(type => {
      const btn = document.getElementById(`buy-${type}-btn`);
      if (btn) {
        btn.addEventListener('click', () => this.buyUpgrade(type));
      }
    });

    // Make hudManager accessible globally
    window.hudManager = this;
  }

  updateHUDStats(stats) {
    // Score & Credits
    if (this.elements.scoreVal) {
      this.elements.scoreVal.textContent = this.engine.score || 0;
    }
    if (this.elements.creditsVal) {
      this.elements.creditsVal.textContent = this.engine.credits || 0;
    }

    // Hull
    const hullPct = Math.round(stats.health);
    this.elements.hullVal.textContent = `${hullPct}%`;
    this.elements.hullBar.style.width = `${hullPct}%`;
    
    // Shield
    const shieldPct = Math.round(stats.shield);
    this.elements.shieldVal.textContent = `${shieldPct}%`;
    this.elements.shieldBar.style.width = `${shieldPct}%`;
    
    // Weapon Energy status
    const weaponPct = Math.round(stats.weapon);
    
    if (stats.isCharging) {
      const chargePct = Math.round(stats.spaceCharge);
      this.elements.weaponBar.style.width = `${chargePct}%`;
      this.elements.weaponBar.className = "stat-bar-fill orange-charge animate-pulse";
      this.elements.weaponVal.textContent = `CARGANDO BOMBA: ${chargePct}%`;
      this.elements.weaponVal.style.color = '#FF5722';
    } else {
      this.elements.weaponBar.style.width = `${weaponPct}%`;
      this.elements.weaponBar.className = "stat-bar-fill tertiary";
      this.elements.weaponVal.style.color = ''; // reset color override
      
      if (weaponPct < 25) {
        this.elements.weaponVal.textContent = "Bajo de Energía";
        this.elements.weaponVal.className = "stat-label text-error";
      } else if (weaponPct >= 100) {
        this.elements.weaponVal.textContent = "Listo";
        this.elements.weaponVal.className = "stat-label text-tertiary";
      } else {
        this.elements.weaponVal.textContent = "Recargando...";
        this.elements.weaponVal.className = "stat-label text-secondary";
      }
    }

    // Turbo Speed Boost status
    const turboPct = Math.round(stats.turboFuel);
    this.elements.turboBar.style.width = `${turboPct}%`;
    if (stats.turboCooldownActive) {
      this.elements.turboBar.className = "stat-bar-fill turbo-depleted animate-pulse";
      this.elements.turboVal.textContent = `RECALENTADO: ${turboPct}%`;
      this.elements.turboVal.style.color = '#FF1744';
    } else {
      this.elements.turboBar.className = "stat-bar-fill turbo-boost";
      this.elements.turboVal.textContent = `${turboPct}%`;
      this.elements.turboVal.style.color = '';
    }
  }

  updateProgress(unlocked, total) {
    this.elements.unlockedCount.textContent = unlocked;
    this.elements.totalCount.textContent = total;
  }

  showSystemAlert(message) {
    // Clear existing timer if alert is triggered again
    if (this.alertTimeout) {
      clearTimeout(this.alertTimeout);
    }

    this.elements.systemAlert.classList.remove('hidden');
    this.elements.alertMessage.textContent = message;

    // Slide up warning banner after 3.5 seconds
    this.alertTimeout = setTimeout(() => {
      this.elements.systemAlert.classList.add('hidden');
    }, 3500);
  }

  toggleCombatAlert(active, planetName = "") {
    if (active) {
      this.elements.systemAlert.classList.remove('hidden');
      this.elements.alertMessage.textContent = `Defensas enemigas patrullando en órbita de ${planetName}. ¡Fuego libre!`;
    } else {
      // Allow general alerts to slide out naturally, but end combat alerts immediately if safe
      if (this.elements.alertMessage.textContent.includes("defensas") || this.elements.alertMessage.textContent.includes("hostil")) {
        this.elements.systemAlert.classList.add('hidden');
      }
    }
  }

  toggleDockPrompt(active, planet = null) {
    if (active && planet) {
      this.elements.actionPrompt.classList.remove('hidden');
      this.elements.actionBtnText.textContent = `Acoplar a ${planet.name}`;
      
      // Store current planet on action button datasets for reference
      this.elements.actionPrompt.dataset.planetId = planet.id;
    } else {
      this.elements.actionPrompt.classList.add('hidden');
      delete this.elements.actionPrompt.dataset.planetId;
    }
  }

  drawMinimap() {
    const ctx = this.minimapCtx;
    const center = this.minimapCanvas.width / 2; // 65px
    const radarRange = 3000;
    const scale = center / radarRange; // scale coordinates: 65 / 3000

    ctx.clearRect(0, 0, this.minimapCanvas.width, this.minimapCanvas.height);

    // 1. Draw absolute boundaries ring
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(center, center, center - 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Helper to draw a relative point on radar
    const drawRadarPoint = (pos, color, dotSize, isStroke = false, strokeColor = '') => {
      const relX = pos.x - this.engine.player.pos.x;
      const relY = pos.y - this.engine.player.pos.y;
      const dist = Math.sqrt(relX * relX + relY * relY);

      if (dist < radarRange) {
        const rx = center + relX * scale;
        const ry = center + relY * scale;

        ctx.save();
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(rx, ry, dotSize, 0, Math.PI * 2);
        ctx.fill();
        if (isStroke) {
          ctx.strokeStyle = strokeColor;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(rx, ry, dotSize + 1.5, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      } else {
        // Draw pinned border indicator (very small and translucent)
        const angleToObj = Math.atan2(relY, relX);
        const rx = center + Math.cos(angleToObj) * (center - 3);
        const ry = center + Math.sin(angleToObj) * (center - 3);
        
        ctx.save();
        ctx.fillStyle = color.startsWith('#') ? color + "55" : color; // semi-transparent
        ctx.beginPath();
        ctx.arc(rx, ry, 1, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    };

    // 2. Draw Sun center indicator
    drawRadarPoint({ x: 0, y: 0 }, '#FFB300', 4);

    // 3. Draw Planets dots
    this.engine.planets.forEach(p => {
      drawRadarPoint(p.pos, p.color, p.unlocked ? 3.5 : 2.5, !p.unlocked, '#F2B8B5');
    });

    // 4. Draw enemies red dots
    this.engine.enemies.forEach(e => {
      const color = e.enemyType === 'flagship' ? '#FF1744' : (e.planet ? '#FF5252' : '#FFAB40');
      const dotSize = e.enemyType === 'flagship' ? 3.5 : 2;
      drawRadarPoint(e.pos, color, dotSize);
    });

    // 5. Draw Player spaceship indicator (blinking cyan dot)
    ctx.save();
    // Pulse animation factor based on engine state
    const flash = Math.floor(Date.now() / 250) % 2 === 0;
    ctx.fillStyle = flash ? '#A8C7FA' : 'rgba(168, 199, 250, 0.4)';
    ctx.beginPath();
    ctx.arc(center, center, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  openShop() {
    this.shopModal.classList.remove('hidden');
    this.renderShop();
    this.engine.isRunning = false; 
  }

  closeShop() {
    this.shopModal.classList.add('hidden');
    this.engine.start();
  }

  renderShop() {
    if (!this.shopModal) return;
    
    this.shopCreditsValue.textContent = `${this.engine.credits} cr`;

    const upgradeTypes = ['maxSpeed', 'maxHealth', 'damage', 'shieldRegen'];
    upgradeTypes.forEach(type => {
      const lvl = this.engine.upgrades[type] || 0;
      
      const bar = document.getElementById(`level-${type}`);
      if (bar) {
        const cells = bar.querySelectorAll('.level-cell');
        cells.forEach((cell, idx) => {
          if (idx < lvl) {
            cell.classList.add('filled');
            cell.style.backgroundColor = 'var(--md-sys-color-primary)';
          } else {
            cell.classList.remove('filled');
            cell.style.backgroundColor = '';
          }
        });
      }

      const text = document.getElementById(`level-${type}-text`);
      if (text) {
        text.textContent = lvl >= 5 ? 'MAX' : `Nvl ${lvl}`;
      }

      const btn = document.getElementById(`buy-${type}-btn`);
      if (btn) {
        const priceLabel = btn.querySelector('.price-lbl');
        if (lvl >= 5) {
          btn.disabled = true;
          if (priceLabel) priceLabel.textContent = 'COMPLETADO';
          btn.style.opacity = '0.5';
          btn.style.cursor = 'not-allowed';
        } else {
          const basePrices = { maxSpeed: 100, maxHealth: 120, damage: 150, shieldRegen: 100 };
          const price = basePrices[type] + lvl * 50;
          btn.disabled = this.engine.credits < price;
          if (priceLabel) priceLabel.textContent = `${price} cr`;
          btn.style.opacity = this.engine.credits < price ? '0.5' : '1';
          btn.style.cursor = this.engine.credits < price ? 'not-allowed' : 'pointer';
        }
      }
    });
  }

  buyUpgrade(type) {
    const lvl = this.engine.upgrades[type] || 0;
    if (lvl >= 5) return;

    const basePrices = { maxSpeed: 100, maxHealth: 120, damage: 150, shieldRegen: 100 };
    const price = basePrices[type] + lvl * 50;

    if (this.engine.credits >= price) {
      this.engine.credits -= price;
      this.engine.upgrades[type] = lvl + 1;
      
      this.engine.applyUpgrades();
      
      if (type === 'maxHealth') {
        this.engine.player.health = this.engine.player.maxHealth;
        this.engine.player.shield = this.engine.player.maxShield;
      }

      this.engine.playSynthSound('unlock');
      this.engine.saveProgress();
      this.renderShop();
    }
  }
}
