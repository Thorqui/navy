import { PROJECTS_DATA } from './data.js';

export class DialogManager {
  constructor(engine, onOpenCallback, onCloseCallback) {
    this.engine = engine;
    this.onOpen = onOpenCallback;
    this.onClose = onCloseCallback;

    // Elements cache
    this.overlay = document.getElementById('project-dialog');
    this.header = document.getElementById('project-dialog-header');
    this.badgeType = document.getElementById('project-planet-type');
    this.title = document.getElementById('project-title');
    this.subtitle = document.getElementById('project-subtitle');
    this.desc = document.getElementById('project-description');
    this.date = document.getElementById('project-date');
    this.role = document.getElementById('project-role');
    this.tagsContainer = document.getElementById('project-tags');
    this.techDesc = document.getElementById('project-tech-desc');
    this.linkDemo = document.getElementById('project-link-demo');
    this.linkRepo = document.getElementById('project-link-repo');

    this.closeBtn = document.getElementById('project-close-btn');
    this.tabButtons = document.querySelectorAll('.md3-tabs .tab-btn');
    this.tabContents = document.querySelectorAll('.project-body .tab-content');

    this.currentPlanetId = null;

    this.setupEventListeners();
  }

  setupEventListeners() {
    this.closeBtn.addEventListener('click', () => this.close());
    
    // Setup tab button toggles
    this.tabButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        const targetTab = btn.dataset.tab;
        this.switchTab(targetTab);
      });
    });

    // Close on overlay backing click
    this.overlay.addEventListener('click', (e) => {
      if (e.target === this.overlay) {
        this.close();
      }
    });

    // Close on escape key
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !this.overlay.classList.contains('hidden')) {
        this.close();
      }
    });
  }

  open(planetId) {
    const data = PROJECTS_DATA.find(p => p.id === planetId);
    if (!data) return;

    this.currentPlanetId = planetId;

    // Populate data
    this.title.textContent = data.title;
    this.subtitle.textContent = data.subtitle;
    this.badgeType.textContent = data.planetType;
    this.desc.textContent = data.description;
    this.date.textContent = data.date;
    this.role.textContent = data.role;
    this.techDesc.textContent = data.techDesc;
    
    // Set up href targets
    this.linkDemo.href = data.demoLink;
    this.linkRepo.href = data.repoLink;

    // Dynamically style header card backdrop color matching planet visual theme
    this.header.style.backgroundColor = data.planetColor;
    // Add planetary shadow style
    this.header.style.backgroundImage = `radial-gradient(ellipse at center, rgba(255,255,255,0.06) 0%, rgba(0,0,0,0.6) 100%)`;

    // Populate tech stack badges
    this.tagsContainer.innerHTML = '';
    data.tags.forEach(t => {
      const tagSpan = document.createElement('div');
      tagSpan.className = 'tech-tag';
      tagSpan.innerHTML = `
        <span class="material-symbols-outlined" style="font-size: 16px;">${t.icon}</span>
        <span>${t.name}</span>
      `;
      this.tagsContainer.appendChild(tagSpan);
    });

    // Reset tabs back to "overview"
    this.switchTab('overview');

    // Show overlay
    this.overlay.classList.remove('hidden');
    
    // Execute callback
    if (this.onOpen) this.onOpen();
  }

  close() {
    const planetId = this.currentPlanetId;
    this.overlay.classList.add('hidden');
    
    // Execute callback to resume game engine loop
    if (this.onClose) this.onClose(planetId);
    this.currentPlanetId = null;
  }

  switchTab(tabId) {
    // Toggle buttons
    this.tabButtons.forEach(btn => {
      if (btn.dataset.tab === tabId) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });

    // Toggle contents
    this.tabContents.forEach(content => {
      if (content.id === `tab-${tabId}`) {
        content.classList.add('active');
      } else {
        content.classList.remove('active');
      }
    });
  }
}
