/**
 * Rich, structured portfolio data for the 3D Interactive Portfolio World.
 * Customize any section below to personalize your island!
 */

export const ABOUT_ME = {
  name: 'Aaditya Raj',
  role: 'Software Engineer & Technical Engineer (Full-Stack • Systems)',
  location: 'Bangalore, Karnataka, India',
  resumeUrl: '/resume.pdf',
  portfolioUrl: 'https://aaditya-raj.netlify.app/',
  bio: 'Results-driven Software Engineer and Technical Engineer with a strong foundation in full-stack web development, system diagnostics, and root-cause troubleshooting. Proven track record of building scalable applications using React, Node.js, and MongoDB while optimizing enterprise systems infrastructure for major clients like HP. Currently pursuing an M.Tech in Computer Science and Engineering.',
  storyHighlights: [
    'Perform advanced diagnostics & troubleshooting for 100+ HP enterprise laptops, workstations, and servers with 90%+ first-pass resolution',
    'Reduced repeat system incidents by 20% through root-cause analysis and improved cross-team resolution efficiency by 15%',
    'Built an AI-powered AMS Dashboard in React & OpenAI, boosting workflow productivity up to 4x',
    'Resolved 50+ daily technical customer issues at 95%+ CSAT and 90%+ first-contact resolution',
  ],
  education: {
    degree: 'M.Tech. in Computer Science & Engineering (Expected 2027)',
    school: 'Reva University, Bangalore • B.E. CSE, M S Engineering College (July 2024)',
    period: '2020 – 2027',
    focus: 'Full-Stack Web Systems, Machine Learning, Cloud & IT Infrastructure',
  },
  interests: [
    'Gaming',
    'Drawing',
    'Writing',
    'Singing',
  ],
  quickFacts: [
    { label: 'Experience', value: '2.5+ Years' },
    { label: 'Specialty', value: 'React, Node.js & Systems' },
    { label: 'Education', value: 'M.Tech CSE (Pursuing)' },
    { label: 'Location', value: 'Bangalore, India' },
  ],
}

export const PROJECTS = [
  {
    id: 'ams-dashboard',
    title: 'AMS Dashboard',
    tagline: 'AI-powered React workspace for case tracking & smart email management',
    description:
      'Built a full-fledged AI-powered React application to support and streamline work processes with case tracking, template management, smart text extraction, and advanced email management.',
    techStack: ['React', 'Tailwind CSS', 'OpenAI'],
    depthLayer: 0.1,
    fishColor: '#38BDF8',
    accentColor: '#7DD3FC',
    emblem: 'code',
    liveUrl: 'https://aaditya-raj.netlify.app',
    repoUrl: 'https://github.com/Adi-3000',
    highlights: [
      'Increased workflow productivity by up to 4x with automated text extraction',
      'Integrated OpenAI-assisted smart email drafting and template management',
      'Streamlined end-to-end case tracking in a responsive Tailwind CSS interface',
    ],
  },
  {
    id: 'sp-tracker',
    title: 'SP Tracker Extension',
    tagline: 'Chrome extension streamlining SharePoint access & lookup speed',
    description:
      'Developed a custom Chrome extension using JavaScript and Chrome Extension APIs to simplify SharePoint navigation and accelerate enterprise information retrieval.',
    techStack: ['JavaScript', 'Chrome Extension API'],
    depthLayer: 0.3,
    fishColor: '#A855F7',
    accentColor: '#D8B4FE',
    emblem: 'gem',
    liveUrl: 'https://aaditya-raj.netlify.app',
    repoUrl: 'https://github.com/Adi-3000',
    highlights: [
      'Reduced information retrieval time by 70% across SharePoint workflows',
      'Lightweight browser-native popup and quick-search integration',
      'Built for fast daily enterprise operations with zero friction',
    ],
  },
  {
    id: 'neon-vanguard',
    title: 'Neon Vanguard Game',
    tagline: 'Real-time multiplayer arcade game powered by React & WebSockets',
    description:
      'Developed a real-time multiplayer arcade game using React, HTML5 Canvas, and WebSockets supporting synchronized gameplay for multiple concurrent players.',
    techStack: ['React', 'HTML5 Canvas', 'WebSockets'],
    depthLayer: 0.5,
    fishColor: '#F59E0B',
    accentColor: '#FCD34D',
    emblem: 'ring',
    liveUrl: 'https://aaditya-raj.netlify.app',
    repoUrl: 'https://github.com/Adi-3000',
    highlights: [
      'Synchronized low-latency multiplayer state across concurrent players via WebSockets',
      'Smooth 60fps arcade rendering loop built with HTML5 Canvas',
      'Responsive player controls and real-time score/match updates',
    ],
  },
  {
    id: 'gossip-chats',
    title: 'Chat App (Gossip Chats)',
    tagline: 'Real-time chat platform with WebRTC voice/video & AI assistance',
    description:
      'Built a real-time communication platform supporting text messaging, WebRTC voice/video calling, AI assistance, and media sharing for 100+ concurrent users.',
    techStack: ['React', 'Firebase', 'WebRTC'],
    depthLayer: 0.7,
    fishColor: '#EC4899',
    accentColor: '#F9A8D4',
    emblem: 'star',
    liveUrl: 'https://aaditya-raj.netlify.app',
    repoUrl: 'https://github.com/Adi-3000',
    highlights: [
      'Peer-to-peer WebRTC voice and video calling inside the browser',
      'Built-in AI assistant and instant media sharing backed by Firebase',
      'Tested and scaled cleanly for 100+ concurrent active users',
    ],
  },
  {
    id: 'medibuddy',
    title: 'MediBuddy (Patient System)',
    tagline: 'Full-stack healthcare & patient records management platform',
    description:
      'Created a healthcare management system that digitized patient records, scheduling, and clinical workflows using PHP, MySQL, and Bootstrap.',
    techStack: ['HTML', 'CSS', 'JavaScript', 'Bootstrap', 'PHP', 'MySQL'],
    depthLayer: 0.9,
    fishColor: '#10B981',
    accentColor: '#6EE7B7',
    emblem: 'compass',
    liveUrl: 'https://aaditya-raj.netlify.app',
    repoUrl: 'https://github.com/Adi-3000',
    highlights: [
      'Digitized patient records and reduced manual administrative effort by 70%',
      'Structured relational MySQL schema for fast patient lookup',
      'Clean responsive Bootstrap UI for staff and clinic operations',
    ],
  },
]

export const SKILLS = [
  {
    id: 'frontend-design',
    title: 'Frontend & UI/UX',
    crystalColor: '#2CC8DB',
    runeSymbol: '◈',
    items: [
      { name: 'React.js & Next.js', level: 92 },
      { name: 'JavaScript & HTML5/CSS', level: 94 },
      { name: 'Bootstrap & Tailwind CSS', level: 90 },
      { name: 'UI/UX Design & Figma', level: 88 },
    ],
  },
  {
    id: 'backend-db',
    title: 'Backend & Databases',
    crystalColor: '#E8B84B',
    runeSymbol: '❖',
    items: [
      { name: 'Node.js & Express.js', level: 88 },
      { name: 'MongoDB & SQL / MySQL', level: 86 },
      { name: 'WebSockets & WebRTC', level: 84 },
      { name: 'Firebase & REST APIs', level: 88 },
    ],
  },
  {
    id: 'languages-cs',
    title: 'Languages & CS Core',
    crystalColor: '#A855F7',
    runeSymbol: '✦',
    items: [
      { name: 'Python', level: 86 },
      { name: 'Java & C / C++', level: 84 },
      { name: 'Data Structures & Algorithms (DSA)', level: 86 },
      { name: 'Machine Learning (ML)', level: 80 },
    ],
  },
  {
    id: 'cloud-systems',
    title: 'Cloud, DevOps & Systems',
    crystalColor: '#34D399',
    runeSymbol: '⬡',
    items: [
      { name: 'Docker & Google Cloud (GCP)', level: 82 },
      { name: 'Enterprise Hardware & OS Diagnostics', level: 94 },
      { name: 'Firmware & Security Patching', level: 92 },
      { name: 'Root-Cause Analysis & Troubleshooting', level: 95 },
    ],
  },
]

export const EXPERIENCE = [
  {
    id: 'exp-jules2watt',
    period: 'Sep. 2025 – Present',
    role: 'Technical Engineer (Client: HP)',
    company: 'Jules2watt',
    location: 'Bangalore, Karnataka',
    summary:
      'Leading enterprise diagnostics, firmware compliance, and root-cause engineering across 100+ HP laptops, workstations, and servers.',
    achievements: [
      'Resolve hardware, firmware, OS, and configuration issues with 90%+ first-pass resolution rates',
      'Conduct root-cause analysis of recurring failures, reducing repeat incidents by 20%',
      'Collaborate across engineering teams to resolve critical system failures, boosting efficiency by 15%',
    ],
  },
  {
    id: 'exp-concentrix',
    period: 'Sep. 2023 – Sep. 2025',
    role: 'Advisor I',
    company: 'Concentrix Daksh Services India Pvt Ltd',
    location: 'Bangalore, Karnataka',
    summary:
      'Delivered high-volume technical troubleshooting and customer resolution across enterprise accounts.',
    achievements: [
      'Resolved 50+ customer issues daily while maintaining 95%+ CSAT and exceeding quality targets',
      'Achieved a 90%+ first-contact resolution rate, minimizing escalations',
    ],
  },
  {
    id: 'exp-varcons',
    period: 'Aug. 2023 – Dec. 2023',
    role: 'Full Stack Developer Intern',
    company: 'Varcons Technology Pvt Ltd',
    location: 'Bangalore, Karnataka',
    summary:
      'Developed full-stack web features, API integrations, and optimized database workflows.',
    achievements: [
      'Contributed to 3+ production web application modules using modern frontend and backend stacks',
      'Integrated APIs, optimized database operations, and shipped scalable features on schedule',
    ],
  },
  {
    id: 'exp-education-certs',
    period: '2020 – Expected 2027',
    role: 'M.Tech & B.E. in Computer Science + Certifications',
    company: 'Reva University & M S Engineering College',
    location: 'Bangalore, Karnataka',
    summary:
      'Pursuing M.Tech CSE (Reva University, Expected 2027) following B.E. CSE (M S Engineering College, July 2024).',
    achievements: [
      'Salesforce Innovator (2026) • Google Cloud Machine Learning Engineer Path (Nov. 2025)',
      'IT Infrastructure Automation & Scalability (2023) • Infosys JavaScript & freeCodeCamp Responsive Web Design',
    ],
  },
]

export const CONTACT = {
  headline: 'Send a Carrier Pigeon',
  availability: 'Open to Software Engineering, Full-Stack Web, and Technical Systems roles.',
  email: 'meadityaraj39@gmail.com',
  github: 'https://github.com/Adi-3000',
  linkedin: 'https://www.linkedin.com/in/aadi3000',
  x: 'https://aaditya-raj.netlify.app',
  location: 'Bangalore, Karnataka, India • +91 9006740549',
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
