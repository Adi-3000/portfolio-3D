/**
 * Rich, structured portfolio data for the 3D Interactive Portfolio World.
 * Customize any section below to personalize your island!
 */

export const ABOUT_ME = {
  name: 'Alex Mercer',
  role: 'Creative Technologist & Full-Stack Engineer',
  location: 'San Francisco, CA',
  bio: 'I build expressive web applications, real-time 3D worlds, and developer tools that feel tactile and alive. Blending systems engineering with playful interaction design, I love turning complex workflows into intuitive visual experiences.',
  storyHighlights: [
    'Built real-time WebGL & React Three Fiber experiences serving 150k+ monthly visitors',
    'Led frontend architecture for a collaborative cloud IDE and design-system platform',
    'Open-source contributor focused on procedural graphics, shaders, and UI motion',
    'Speaker on interactive storytelling and 60fps browser performance',
  ],
  education: {
    degree: 'B.S. in Computer Science & Interactive Media',
    school: 'University of California, Berkeley',
    period: '2016 – 2020',
    focus: 'Computer Graphics, Human-Computer Interaction, Distributed Systems',
  },
  interests: [
    'Procedural 3D Worlds',
    'GLSL Shaders',
    'Game Feel & Micro-interactions',
    'Spatial Audio',
    'Trail Running',
    'Specialty Coffee',
  ],
  quickFacts: [
    { label: 'Experience', value: '5+ Years' },
    { label: 'Specialty', value: 'React, Three.js & TypeScript' },
    { label: 'Status', value: 'Open to Exciting Roles' },
    { label: 'Favorite Biome', value: 'Sunlit Archipelago' },
  ],
}

export const PROJECTS = [
  {
    id: 'aether-canvas',
    title: 'Aether Canvas',
    tagline: 'Multiplayer node-based shader & procedural texture studio in the browser',
    description:
      'A real-time collaborative WebGL2 node graph where artists and engineers wire procedural noise, SDFs, and PBR maps together with instant GPU preview and GLSL code export.',
    techStack: ['React', 'Three.js', 'WebGL2', 'TypeScript', 'Yjs', 'WebSockets'],
    depthLayer: 0.08,
    fishColor: '#38BDF8',
    accentColor: '#7DD3FC',
    emblem: 'code',
    liveUrl: 'https://example.com/aether-canvas',
    repoUrl: 'https://github.com/example/aether-canvas',
    highlights: [
      'Sub-16ms live shader recompilation with zero-allocation uniform updates',
      'CRDT-powered multi-cursor editing for up to 24 simultaneous creators',
      'One-click export to Three.js ShaderMaterial and standard GLSL',
    ],
  },
  {
    id: 'prism-vault',
    title: 'Prism Vault',
    tagline: 'End-to-end encrypted design token & component registry',
    description:
      'A zero-knowledge design-system hub that syncs Figma variables, Tailwind themes, and React primitives across monorepos with automated visual diffing.',
    techStack: ['Next.js', 'TypeScript', 'Tailwind CSS', 'PostgreSQL', 'WebCrypto'],
    depthLayer: 0.24,
    fishColor: '#A855F7',
    accentColor: '#D8B4FE',
    emblem: 'gem',
    liveUrl: 'https://example.com/prism-vault',
    repoUrl: 'https://github.com/example/prism-vault',
    highlights: [
      'Automated PR previews with pixel-level regression heatmaps',
      'Client-side AES-GCM encryption for enterprise brand assets',
      'Adopted by 18 product teams, cutting UI drift by 64%',
    ],
  },
  {
    id: 'chronos-orbit',
    title: 'Chronos Orbit',
    tagline: 'Spatial timeline & milestone planner for distributed engineering teams',
    description:
      'Transforms dense sprint backlogs and release dependencies into an interactive orbital map so teams can spot bottlenecks and critical paths at a glance.',
    techStack: ['React', 'D3.js', 'Canvas 2D', 'Node.js', 'GraphQL'],
    depthLayer: 0.42,
    fishColor: '#F59E0B',
    accentColor: '#FCD34D',
    emblem: 'ring',
    liveUrl: 'https://example.com/chronos-orbit',
    repoUrl: 'https://github.com/example/chronos-orbit',
    highlights: [
      'Smooth 60fps zoomable timeline handling 5,000+ linked milestones',
      'Bidirectional sync with GitHub Issues and Linear',
      'Smart critical-path highlighter with what-if schedule simulation',
    ],
  },
  {
    id: 'voxel-forge',
    title: 'Voxel Forge',
    tagline: 'Browser-based isometric diorama & low-poly mesh generator',
    description:
      'A tactile creative tool for sculpting stylized low-poly islands, cottages, and props with greedy-meshing optimization and instant glTF export.',
    techStack: ['React Three Fiber', 'Three.js', 'Web Workers', 'Zustand', 'Vite'],
    depthLayer: 0.60,
    fishColor: '#10B981',
    accentColor: '#6EE7B7',
    emblem: 'cube',
    liveUrl: 'https://example.com/voxel-forge',
    repoUrl: 'https://github.com/example/voxel-forge',
    highlights: [
      'Off-thread greedy meshing reduces triangle counts by up to 82%',
      'Procedural ambient occlusion baking directly into vertex colors',
      'Exports lightweight .glb assets ready for web games',
    ],
  },
  {
    id: 'lumina-audio',
    title: 'Lumina Audio',
    tagline: 'Generative ambient soundscape engine for focus & interactive worlds',
    description:
      'A Web Audio API synthesizer that weaves adaptive harmonic pads, field recordings, and reactive chimes responding to user motion and time of day.',
    techStack: ['Web Audio API', 'TypeScript', 'AudioWorklet', 'React', 'WebAssembly'],
    depthLayer: 0.78,
    fishColor: '#EC4899',
    accentColor: '#F9A8D4',
    emblem: 'star',
    liveUrl: 'https://example.com/lumina-audio',
    repoUrl: 'https://github.com/example/lumina-audio',
    highlights: [
      'Custom AudioWorklet DSP pipeline with < 4ms scheduling jitter',
      'Spatialized 3D panning tied to virtual camera orientation',
      'Zero external audio samples required—100% procedural synthesis',
    ],
  },
  {
    id: 'abyssal-atlas',
    title: 'Abyssal Atlas',
    tagline: 'Interactive bathymetric ocean-trench explorer & telemetry visualizer',
    description:
      'Streams real-time oceanographic buoy telemetry onto a high-resolution 3D seabed terrain with depth-layered thermal and current visualizations.',
    techStack: ['Three.js', 'WebGL', 'Python', 'FastAPI', 'Deck.gl'],
    depthLayer: 0.94,
    fishColor: '#2CC8DB',
    accentColor: '#67E8F9',
    emblem: 'compass',
    liveUrl: 'https://example.com/abyssal-atlas',
    repoUrl: 'https://github.com/example/abyssal-atlas',
    highlights: [
      'Streams 100k+ bathymetric elevation tiles with progressive LOD',
      'Custom depth-fog & caustic post-processing pass',
      'Featured in WebGL Showcase for scientific data storytelling',
    ],
  },
]

export const SKILLS = [
  {
    id: 'frontend-3d',
    title: 'Frontend & Creative 3D',
    crystalColor: '#2CC8DB',
    runeSymbol: '◈',
    items: [
      { name: 'React & Next.js', level: 96 },
      { name: 'Three.js / R3F', level: 92 },
      { name: 'TypeScript', level: 94 },
      { name: 'GLSL Shaders', level: 84 },
      { name: 'Tailwind CSS & Motion', level: 95 },
    ],
  },
  {
    id: 'backend-systems',
    title: 'Backend & Real-Time Systems',
    crystalColor: '#E8B84B',
    runeSymbol: '❖',
    items: [
      { name: 'Node.js & Express', level: 90 },
      { name: 'Python & FastAPI', level: 85 },
      { name: 'PostgreSQL & Redis', level: 86 },
      { name: 'WebSockets & CRDTs', level: 88 },
      { name: 'GraphQL / REST APIs', level: 91 },
    ],
  },
  {
    id: 'graphics-tooling',
    title: 'Graphics, Perf & Tooling',
    crystalColor: '#A855F7',
    runeSymbol: '✦',
    items: [
      { name: 'WebGL2 & WebGPU', level: 82 },
      { name: 'Web Audio API', level: 80 },
      { name: 'Vite & Build Optimization', level: 92 },
      { name: '60fps Profiling & Memory', level: 90 },
      { name: 'Figma & Design Systems', level: 88 },
    ],
  },
  {
    id: 'cloud-craft',
    title: 'Cloud & Engineering Craft',
    crystalColor: '#34D399',
    runeSymbol: '⬡',
    items: [
      { name: 'Docker & CI/CD', level: 85 },
      { name: 'AWS / Cloudflare Workers', level: 84 },
      { name: 'Automated Testing (Playwright/Vitest)', level: 89 },
      { name: 'Accessibility (WCAG AA)', level: 91 },
    ],
  },
]

export const EXPERIENCE = [
  {
    id: 'exp-solstice',
    period: '2024 – Present',
    role: 'Senior Creative Technologist',
    company: 'Solstice Interactive',
    location: 'San Francisco, CA',
    summary:
      'Leading real-time 3D web experiences, interactive product launches, and high-craft frontend architecture.',
    achievements: [
      'Architected a modular React Three Fiber scene engine running at 60fps across desktop and mobile',
      'Reduced initial 3D bundle weight by 58% using procedural geometry and instanced rendering',
      'Mentored 6 engineers on WebGL performance, state synchronization, and UI polish',
    ],
  },
  {
    id: 'exp-kestrel',
    period: '2022 – 2024',
    role: 'Staff Frontend Engineer',
    company: 'Kestrel Cloud',
    location: 'Remote / Seattle, WA',
    summary:
      'Owned the visual workflow builder and collaborative canvas for a cloud automation platform.',
    achievements: [
      'Built a custom Canvas/WebGL node editor supporting 2,000+ nodes with zero frame drops',
      'Designed and shipped the company-wide accessible component library (45+ components)',
      'Cut median page load time from 2.8s to 0.9s through code-splitting and worker offloading',
    ],
  },
  {
    id: 'exp-harbor',
    period: '2020 – 2022',
    role: 'Full-Stack Software Engineer',
    company: 'Harbor Labs',
    location: 'Berkeley, CA',
    summary:
      'Developed full-stack TypeScript applications, real-time analytics dashboards, and API services.',
    achievements: [
      'Shipped live collaborative telemetry views powered by WebSockets and PostgreSQL',
      'Implemented automated visual regression and end-to-end test suites in CI',
      'Collaborated closely with designers to prototype interactive data visualizations',
    ],
  },
  {
    id: 'exp-berkeley',
    period: '2016 – 2020',
    role: 'B.S. Computer Science & Interactive Media',
    company: 'UC Berkeley',
    location: 'Berkeley, CA',
    summary:
      'Focused on computer graphics, human-computer interaction, and distributed systems.',
    achievements: [
      'Undergraduate Graphics Lab researcher building WebGL ray-marching demos',
      'Lead organizer for the annual Creative Coding & Game Jam (300+ participants)',
    ],
  },
]

export const CONTACT = {
  headline: 'Send a Carrier Pigeon',
  availability: 'Open to creative engineering, interactive 3D web, and senior frontend roles.',
  email: 'explorer@islandportfolio.dev',
  github: 'https://github.com/example',
  linkedin: 'https://linkedin.com/in/example',
  x: 'https://x.com/example',
  location: 'San Francisco, CA (Remote-friendly)',
}

export const WARP_ZONES = [
  {
    id: 'campfire',
    label: 'Campfire • About',
    position: [1.95, 0, 1.85],
    rotY: -0.55,
  },
  {
    id: 'fishing',
    label: 'Pier • Projects',
    position: [7.5, 0, 12.0],
    rotY: 0.15,
  },
  {
    id: 'shrine',
    label: 'Shrine • Skills',
    position: [-11.0, 0.7, -10.5],
    rotY: 2.35,
  },
  {
    id: 'tower',
    label: 'Tower • Experience',
    position: [11.0, 2.6, -10.8],
    rotY: -2.35,
  },
  {
    id: 'cropfarm',
    label: 'Farms',
    position: [-10.2, 0, 3.0],
    rotY: 1.55,
  },
]
