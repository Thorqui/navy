import { GameEngine } from './game/engine.js';
import { HUDManager } from './ui/hud.js';
import { DialogManager } from './ui/dialog.js';
import { MenuManager } from './ui/menu.js';
import { Vector2D } from './game/physics.js';

document.addEventListener('DOMContentLoaded', () => {
  let engine;
  let hud;
  let dialog;
  let menu;

  // Initialize UI Managers
  const onHUDUpdate = (stats) => {
    if (hud) hud.updateHUDStats(stats);
  };

  const onProgressUpdate = (unlocked, total) => {
    if (hud) hud.updateProgress(unlocked, total);
  };

  const onSystemAlert = (message) => {
    if (hud) hud.showSystemAlert(message);
  };

  const onToggleCombatAlert = (active, name) => {
    if (hud) hud.toggleCombatAlert(active, name);
  };

  const onToggleDockPrompt = (active, planet) => {
    if (hud) hud.toggleDockPrompt(active, planet);
  };

  // Create game engine instance
  engine = new GameEngine('gameCanvas', {
    onHUDUpdate,
    onProgressUpdate,
    onSystemAlert,
    onToggleCombatAlert,
    onToggleDockPrompt
  });

  // Create HUD & Dialog managers
  hud = new HUDManager(engine);
  
  dialog = new DialogManager(
    engine,
    () => engine.stop(), // onOpen
    (planetId) => {
      engine.start(); // onClose
      if (planetId) {
        engine.undockPlayer(planetId);
      } else {
        engine.player.vel.set(0, 0);
      }
    }
  );

  // Create Onboarding Menu Manager
  menu = new MenuManager(engine, (controlMode) => {
    // Show HUD
    document.getElementById('hud').classList.remove('hidden');

    // Set controls mode
    if (controlMode === 'touch') {
      setupVirtualJoystick();
      // Update dock tip text for touch users
      const tip = document.getElementById('action-tip');
      if (tip) tip.innerHTML = 'Pulsa el botón para acoplar';
    }

    // Start game engine loop
    engine.start();
    if (engine.gameState === 'playing') {
      hud.showSystemAlert("Despegue completado. Sector espacial inexplorado detectado.");
    }
  });

  // --- Keyboard 'E' Docking handler ---
  window.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 'e') {
      const prompt = document.getElementById('action-prompt');
      if (!prompt.classList.contains('hidden') && prompt.dataset.planetId) {
        dockWithPlanet(prompt.dataset.planetId);
      }
    }
  });

  // Dock button click trigger
  document.getElementById('action-btn').addEventListener('click', () => {
    const prompt = document.getElementById('action-prompt');
    if (prompt.dataset.planetId) {
      dockWithPlanet(prompt.dataset.planetId);
    }
  });

  function dockWithPlanet(planetId) {
    // Hide dock prompt
    hud.toggleDockPrompt(false);
    
    // Snap ship coordinates to planet center
    const planet = engine.planets.find(p => p.id === planetId);
    if (planet) {
      engine.player.pos.set(planet.pos.x, planet.pos.y);
      engine.player.vel.set(0, 0); // Cancel flight inertia
    }

    // Play landing synth whoosh sound
    engine.playSynthSound('respawn');

    // Display projects details card immediately
    dialog.open(planetId);
  }

  // Draw minimap in background on sync ticks
  setInterval(() => {
    if (engine && engine.isRunning) {
      hud.drawMinimap();
    }
  }, 100);

  // --- MOBILE VIRTUAL JOYSTICK SETUP ---
  function setupVirtualJoystick() {
    const zone = document.getElementById('joystick-zone');
    const outer = zone.querySelector('.joystick-outer');
    const knob = zone.querySelector('.joystick-knob');
    const fireBtn = document.getElementById('btn-shoot-touch');

    const maxDistance = 45; // outer circle radius constraints
    let joystickCenter = new Vector2D(0, 0);

    // Touch events for movement joystick
    zone.addEventListener('touchstart', (e) => {
      e.preventDefault();
      const rect = outer.getBoundingClientRect();
      // Center coordinates
      joystickCenter.set(rect.left + rect.width / 2, rect.top + rect.height / 2);
      
      engine.player.joystickActive = true;
      handleJoystickMove(e.targetTouches[0]);
    });

    zone.addEventListener('touchmove', (e) => {
      e.preventDefault();
      if (engine.player.joystickActive) {
        handleJoystickMove(e.targetTouches[0]);
      }
    });

    zone.addEventListener('touchend', (e) => {
      e.preventDefault();
      engine.player.joystickActive = false;
      engine.player.joystickVector.set(0, 0);
      knob.style.transform = 'translate3d(0px, 0px, 0px)';
    });

    function handleJoystickMove(touch) {
      const tx = touch.clientX;
      const ty = touch.clientY;

      let dx = tx - joystickCenter.x;
      let dy = ty - joystickCenter.y;
      
      const distance = Math.sqrt(dx * dx + dy * dy);

      if (distance > maxDistance) {
        // Constrain to radius
        dx = (dx / distance) * maxDistance;
        dy = (dy / distance) * maxDistance;
      }

      knob.style.transform = `translate3d(${dx}px, ${dy}px, 0px)`;

      // Map to player vector: normalized coordinates from -1.0 to 1.0
      engine.player.joystickVector.set(dx / maxDistance, dy / maxDistance);
    }

    // Touch events for shooting button (Support touch & hold)
    fireBtn.addEventListener('touchstart', (e) => {
      e.preventDefault();
      engine.player.keys['leftclick'] = true;
    });

    fireBtn.addEventListener('touchend', (e) => {
      e.preventDefault();
      engine.player.keys['leftclick'] = false;
    });

    // Turbo boost button
    const turboBtn = document.getElementById('btn-turbo-touch');
    if (turboBtn) {
      turboBtn.addEventListener('touchstart', (e) => {
        e.preventDefault();
        engine.player.keys['shift'] = true;
      });
      turboBtn.addEventListener('touchend', (e) => {
        e.preventDefault();
        engine.player.keys['shift'] = false;
      });
    }

    // Fire mouse/keyboard backups
    window.addEventListener('mousedown', (e) => {
      if (engine.isRunning && e.button === 0) {
        // Only trigger weapon click if not clicking active HUD overlays
        if (!e.target.closest('#hud') && !e.target.closest('.M3-card') && !e.target.closest('button')) {
          engine.player.keys['leftclick'] = true;
        }
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) {
        engine.player.keys['leftclick'] = false;
      }
    });
  }
});
