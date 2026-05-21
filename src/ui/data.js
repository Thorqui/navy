export const PROJECTS_DATA = [
  {
    id: 'planet-omega',
    planetName: 'Omega Prime',
    title: 'Aegis Sentinel - Ciberseguridad IA',
    subtitle: 'Plataforma de detección de intrusiones en tiempo real',
    category: 'Inteligencia Artificial / Backend',
    description: 'Aegis Sentinel es un sistema autónomo que monitoriza flujos de red corporativos para detectar anomalías y ciberataques de día cero. Utiliza un modelo híbrido RandomForest-LSTM entrenado con millones de firmas para identificar amenazas en menos de 50ms y tomar acciones de mitigación automatizadas.',
    date: 'Febrero 2026',
    role: 'Lead AI Engineer',
    tags: [
      { name: 'Python', icon: 'terminal' },
      { name: 'TensorFlow', icon: 'psychology' },
      { name: 'FastAPI', icon: 'bolt' },
      { name: 'Docker', icon: 'grid_view' },
      { name: 'Redis', icon: 'database' }
    ],
    techDesc: 'La arquitectura se compone de agentes de recolección en Go de alta eficiencia que envían datos a un bus Redis. Un microservicio en FastAPI ejecuta la inferencia paralela optimizada mediante tensores TensorRT. Cuenta con un dashboard de control interactivo que se comunica mediante WebSockets.',
    demoLink: 'https://github.com/example/aegis-sentinel-demo',
    repoLink: 'https://github.com/example/aegis-sentinel',
    color: '#D0BCFF', // Lavender
    planetColor: '#6750A4',
    planetRadius: 40,
    orbitRadius: 280,
    orbitSpeed: 0.0008,
    planetType: 'Gaseoso Radioactivo'
  },
  {
    id: 'planet-vulcan',
    planetName: 'Vulcano-4',
    title: 'Helios Grid - Smart Energy Tracker',
    subtitle: 'Plataforma de analítica IoT de paneles solares residenciales',
    category: 'Internet de las Cosas (IoT) / Web',
    description: 'Helios Grid unifica la telemetría recolectada de inversores fotovoltaicos para ofrecer visualizaciones predictivas sobre consumo, almacenamiento en baterías y venta de excedentes de energía a la red general. Incluye un algoritmo de predicción meteorológica para estimar la carga del día siguiente.',
    date: 'Noviembre 2025',
    role: 'Frontend Architect',
    tags: [
      { name: 'React', icon: 'widgets' },
      { name: 'TypeScript', icon: 'integration_instructions' },
      { name: 'GraphQL', icon: 'hub' },
      { name: 'D3.js', icon: 'monitoring' },
      { name: 'AWS IoT', icon: 'cloud' }
    ],
    techDesc: 'Desarrollado bajo una arquitectura modular de microfrontends para escalar el sistema de reporte corporativo. La telemetría en crudo pasa por AWS IoT Core hacia TimescaleDB. Usamos D3.js para la renderización fluida de gráficos de líneas de tiempo con más de 100,000 puntos históricos interactivos.',
    demoLink: 'https://github.com/example/helios-grid-demo',
    repoLink: 'https://github.com/example/helios-grid',
    color: '#FFB3D1', // Neon Pink
    planetColor: '#B3261E',
    planetRadius: 32,
    orbitRadius: 480,
    orbitSpeed: 0.0004,
    planetType: 'Volcánico Alta Densidad'
  },
  {
    id: 'planet-gaia',
    planetName: 'Gaia Oasis',
    title: 'EcoSphere Engine - Simulador Ecológico',
    subtitle: 'Modelado interactivo tridimensional de ecosistemas terrestres',
    category: 'Desarrollo de Videojuegos / Simulación',
    description: 'EcoSphere es una herramienta de simulación científica donde los usuarios pueden diseñar microclimas, plantar flora variada, introducir fauna de distintas escalas y observar el balance del ecosistema frente a factores climáticos inducidos o desastres naturales.',
    date: 'Julio 2025',
    role: 'Graphics & Engine Programmer',
    tags: [
      { name: 'WebGL', icon: 'texture' },
      { name: 'Three.js', icon: 'deployed_code' },
      { name: 'GLSL', icon: 'wb_sunny' },
      { name: 'WebAssembly', icon: 'memory' }
    ],
    techDesc: 'El motor físico de colisiones y el algoritmo de propagación genética vegetal están compilados en WebAssembly desde código nativo en Rust para garantizar 60 FPS en navegadores web. El sombreador atmosférico de dispersión de Rayleigh está programado íntegramente en shaders GLSL personalizados.',
    demoLink: 'https://github.com/example/ecosphere-engine-demo',
    repoLink: 'https://github.com/example/ecosphere-engine',
    color: '#A8C7FA', // Cyan Blue
    planetColor: '#0061A4',
    planetRadius: 48,
    orbitRadius: 700,
    orbitSpeed: 0.00025,
    planetType: 'Océano Templado'
  },
  {
    id: 'planet-zenith',
    planetName: 'Zenith Prime',
    title: 'Nova Pay - Pasarela DeFi Multicadena',
    subtitle: 'Protocolo de pagos cripto instantáneos y de bajo coste',
    category: 'Blockchain / FinTech',
    description: 'Nova Pay es un agregador de contratos inteligentes que optimiza las rutas de liquidez a través de diversos creadores de mercado automatizados (AMM). Facilita compras de e-commerce con criptomonedas con conversión instantánea a monedas estables locales minimizando el deslizamiento de precio.',
    date: 'Marzo 2025',
    role: 'Blockchain Smart Contract Lead',
    tags: [
      { name: 'Solidity', icon: 'shield_lock' },
      { name: 'Ethers.js', icon: 'currency_exchange' },
      { name: 'SvelteKit', icon: 'layers' },
      { name: 'TailwindCSS', icon: 'palette' }
    ],
    techDesc: 'Despliegue de contratos inteligentes optimizados en gas en redes Ethereum, Arbitrum y Polygon utilizando Foundry. El sistema de firma multifirma fuera de cadena se gestiona con algoritmos criptográficos ECDSA en AWS Lambda seguras para prevenir ataques de intermediarios (MITM).',
    demoLink: 'https://github.com/example/nova-pay-demo',
    repoLink: 'https://github.com/example/nova-pay',
    color: '#FFD8E4', // Soft warm rose
    planetColor: '#625B71',
    planetRadius: 28,
    orbitRadius: 920,
    orbitSpeed: 0.00015,
    planetType: 'Cristalino Desértico'
  }
];
