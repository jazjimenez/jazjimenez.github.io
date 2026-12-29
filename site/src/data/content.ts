// All of the site's content lives here. Edit this file to update the site.
// Anything marked TODO is a placeholder waiting for your real details.

export type Link = { label: string; url: string }

export type Project = {
  id: string
  title: string
  tagline: string
  year: string
  role: string
  status?: string
  summary: string[]
  highlights: string[]
  stack: string[]
  links: Link[]
  /** Desktop app to open from this project's window, if any. */
  app?: 'tagabaybay'
}

export type Credential = {
  title: string
  issuer: string
  date: string
  detail?: string
  url?: string
}

export const profile = {
  name: 'Jaztin Jacob Jimenez',
  shortName: 'Jaztin',
  headline: 'Software developer: backend and databases, with a research streak in Filipino NLP.',
  location: 'Manila, Philippines',
  school: 'De La Salle University, College of Computer Studies',
  about: [
    "Hi, I'm Jaztin. I like the parts of software you don't see: how data is shaped, stored, queried and moved around. Database design and backend systems are where I'm happiest.",
    'I also do research on language technology for Filipino, a low-resource language that still gets far less attention from NLP tools than it deserves. My work so far covers loanword spelling (TagaBaybay, published at IEEE TENCON 2026) and, for my thesis, a pipeline for building a Filipino-English code-switched audio-visual speech dataset.',
    "I want to build things that help the Philippine community, especially around language, culture and inclusive technology. Outside class I build and run the website of Archers Network, DLSU's student TV network, and I chaired a shared task on Philippine language similarity at AILRIC 2026.",
    'Outside of code: films and music, probably in that order. (TODO: add a line or two in your own voice.)',
  ],
  interests: ['Database design', 'Backend systems', 'Data pipelines', 'Filipino NLP', 'Speech & audio-visual data', 'Films', 'Music'],
  email: 'jaztin.jcj@gmail.com',
  /** Shown as written; the tel: link uses the digits. */
  phone: '+63 928 228 8177',
  links: [
    { label: 'GitHub', url: 'https://github.com/jazjimenez' },
    { label: 'LinkedIn', url: 'https://www.linkedin.com/in/jazjimenez' },
  ] as Link[],
  /** Put your resume at site/public/resume.pdf */
  resume: 'resume.pdf',
  /** The live site (used for search engines, link previews and the machine-readable profile). */
  siteUrl: 'https://jazjimenez.github.io/',
  /** One-paragraph summary: the first thing a recruiter (or an AI screener) reads. */
  summary:
    "Computer Science student (Software Technology) at De La Salle University (expected to graduate August 2027), focused on backend development and database design, with research in Filipino natural language processing. Co-author of TagaBaybay, a rule-based system for respelling English loanwords in Filipino, published at IEEE TENCON 2026. For my thesis, helped build an 11.3-hour Filipino-English audio-visual speech corpus and fine-tuned AV-HuBERT on it. Senior Full-Stack Web Developer at Archers Network, DLSU's student TV network: built the website's content management system and backend, and deployed it on AWS. Built the PostgreSQL database for a poultry-farm client's records system, and chaired the Philippine Language Similarity shared task at AILRIC 2026. AWS Certified Cloud Practitioner.",
  /** What you're looking for. Text in "(TODO …)" is hidden from the public page. */
  lookingFor: 'Backend, database or data engineering roles, internship or entry-level. (TODO: confirm the role types and your availability date)',
  spokenLanguages: ['English', 'Filipino'],
}

export type SkillGroup = { group: string; items: string[] }

/** Skills, grouped (from the CV's track record, plus what this site itself is built with). */
export const skills: SkillGroup[] = [
  { group: 'Backend & data', items: ['Relational database design and modelling', 'SQL', 'PostgreSQL', 'MongoDB', 'Node.js / Express', 'Content management systems', 'Data pipelines'] },
  { group: 'Cloud', items: ['AWS (Certified Cloud Practitioner)'] },
  { group: 'Programming languages', items: ['Python', 'Java', 'Kotlin', 'C', 'C++', 'JavaScript', 'TypeScript', 'Rust', 'SQL', 'HTML', 'CSS'] },
  { group: 'Frontend', items: ['React', 'Tailwind CSS', 'Three.js'] },
  { group: 'Testing & process', items: ['Automated testing (JUnit 5, Playwright, GitHub Actions CI)', 'Agile / Scrum', 'Requirements analysis'] },
  { group: 'Research & NLP', items: ['Rule-based NLP', 'spaCy and NLTK', 'Grapheme-to-phoneme conversion', 'Evaluation and error analysis', 'Speech and audio-visual datasets'] },
  { group: 'Tools', items: ['Git and GitHub', 'Blender (Python scripting)'] },
]

export type Role = { org: string; orgNote?: string; role: string; dates: string; place: string; points: string[]; link?: Link }

/** Jobs, org positions and academic service, newest first. */
export const experience: Role[] = [
  {
    org: 'Archers Network',
    orgNote: 'The official online television network of De La Salle University',
    role: 'Senior Full-Stack Web Developer',
    dates: 'Aug 2026 – present',
    place: 'Manila',
    points: ["Developed the website's content management system and connected the backend to the frontend.", 'Run orientations for incoming interns and assign their tasks.'],
  },
  {
    org: 'AILRIC 2026 (AI in Language Research International Conference)',
    orgNote: 'Co-organized by De La Salle University and the University of San Carlos',
    role: 'Shared Task Chair',
    dates: 'Aug 2026',
    place: 'University of San Carlos, Cebu',
    points: [
      'Chaired the Philippine Language Similarity shared task, in which participants measured and clustered similarity between Philippine languages.',
      'Ran peer review for 6 submissions from 18 authors (13 reviews in all), recruiting and coordinating 2 subreviewers; all 6 were accepted for poster presentation.',
      'Also served on the Student Research Workshop committee.',
    ],
    link: { label: 'Conference site', url: 'https://sites.google.com/dlsu.edu.ph/ailric-2026/home' },
  },
  {
    org: 'Archers Network',
    orgNote: 'The official online television network of De La Salle University',
    role: 'Website Manager · Co-Department Head for Website',
    dates: '2025 – 2026',
    place: 'Manila',
    points: [
      "Designed and implemented the backend logic and database of the organization's website.",
      "Set up the website team's Scrum workflow and oversaw frontend and backend development.",
      'Deployed the website on AWS.',
    ],
  },
  {
    org: 'DLSU Harlequin Theatre Guild',
    orgNote: 'The premier theater organization of De La Salle University – Manila',
    role: 'Public Relations Head',
    dates: '2024 – 2026',
    place: 'Manila',
    points: [
      "Strategized the guild's marketing plans and closed 30+ partnerships.",
      'Led all four PR divisions (Internals, Externals, Sponsorships, Media Partnerships) and their team leaders for DLS2K24: Candelabra.',
      'Handled documents such as memoranda of agreement and proposal letters.',
    ],
  },
  {
    org: 'DLSU ACM Student Chapter',
    role: 'Associate, Publications Committee',
    dates: '2024 – 2025',
    place: 'Manila',
    points: ["Designed creative publications for the organization's Annual Recruitment Week and CCS Week."],
  },
]

export type Education = { school: string; degree: string; dates: string; notes?: string[] }

export const education: Education[] = [
  {
    school: 'De La Salle University, Manila',
    degree: 'BS Computer Science, Major in Software Technology',
    dates: '2023 – Aug 2027 (expected)',
    notes: [
      "First Honors Dean's List: AY 2026–2027 Term 1; AY 2025–2026 Term 3",
      "Second Honors Dean's List: AY 2025–2026 Term 1; AY 2024–2025 Term 2",
      'Undergraduate thesis: Corpus-Switch, a code-switched Filipino-English audio-visual speech dataset pipeline',
    ],
  },
]

export const projects: Project[] = [
  {
    id: 'tagabaybay',
    title: 'TagaBaybay',
    tagline: 'Orthographic nativization of English loanwords into Filipino',
    year: '2026',
    role: 'Researcher & developer, co-author · MangoCats Research Group, DLSU',
    status: 'Published at IEEE TENCON 2026 (Bali, Indonesia)',
    summary: [
      'When English words are borrowed into Filipino they get respelled: "computer" becomes "kompyuter", "schedule" becomes "iskedyul". TagaBaybay does this automatically with a rule-based rewrite cascade built from the official KWF orthography guidelines and phonological descriptions of Filipino — no parallel training corpus required.',
      'Each word is split into graphemes, checked against an English pronouncing dictionary, converted to sounds, and rewritten by priority-ordered, context-sensitive rules. Words outside the dictionary (like drug and brand names) go through a spelling-based cascade instead.',
    ],
    highlights: [
      'Gold standard of 2,319 English–Filipino loanword pairs',
      '5.14% character error rate in the paper (5-vowel), 4.05% under 3-vowel evaluation',
      'Later versions improved this to 3.34% / 2.63%',
      'Beats a regex baseline (20.38%) and a zero-shot LLM given the same rules (15.54%)',
      'My part: the morphology module (spaCy- and NLTK-based morpheme segmentation with better suffix handling), morphology-aware phoneme-to-grapheme alignment in the G2P pipeline, and the validation scripts and tests for evaluation',
    ],
    stack: ['Rust', 'Python', 'spaCy', 'NLTK', 'Rule-based NLP', 'G2P (CMUdict)'],
    links: [
      { label: 'GitHub repository', url: 'https://github.com/Mango-Cats/tagabaybay' },
      { label: 'Project website', url: 'https://mango-cats.github.io/tagabaybay-docs/web/' },
    ],
    app: 'tagabaybay',
  },
  {
    id: 'avsr-pipeline',
    title: 'Corpus-Switch',
    tagline: 'Undergraduate thesis: the first code-switched Filipino-English audio-visual speech corpus, and the models trained on it',
    year: '2026',
    role: 'Researcher, co-author · thesis team of 4',
    status: 'In progress · preliminary results',
    summary: [
      'Audio-visual speech recognition (AVSR) uses both the sound of speech and the movement of the lips. Datasets for it barely exist for Filipino, and even less for the Filipino-English code-switching people actually speak every day.',
      'Corpus-Switch builds that dataset from online video. Videos are screened, converted, synchronized and mouth-tracked; a LoRA-fine-tuned MMS-LLaMA writes the transcripts; people review the words it is least sure of; and the corrected text is force-aligned to the audio. The result is 11.3 hours of Taglish speech in 8,314 segments from 21 videos, split so no speaker, video or show is on both sides.',
      'To check the corpus is actually usable, I fine-tuned AV-HuBERT Large on it to recognize speech from lips only, audio only, and both.',
    ],
    highlights: [
      'Corpus: 11.3 hours, 8,314 segments; 8.7 hours of human-corrected training data',
      'Fine-tuned AV-HuBERT Large (477M parameters) on one A100: 37.8% WER on unseen speakers, and adding video cut WER by 4.3 points over audio alone (preliminary, one test video)',
      "Built the labeler's fine-tuning set: 708 segments annotated twice, blind (κ 0.95), taking MMS-LLaMA from 130.9% to 23.8% WER",
      "Built the 363-segment gold standard: agreement rose from Cohen's κ 0.72 to 1.00 and word-timing disagreement fell to 14.6 ms; an outside validator matched the team",
      'Co-built the confidence-guided review of 90,329 words, which cut WER from 23.6% to 8.1%',
      'Proposal presented at the AILRIC 2026 Student Research Workshop, Cebu; advised by Nathaniel Oco',
    ],
    stack: ['Python', 'PyTorch', 'AV-HuBERT', 'MMS-LLaMA', 'LoRA', 'Forced alignment', 'Svelte', 'FastAPI'],
    links: [],
  },
  {
    id: 'org-website',
    title: 'Archers Network Website',
    tagline: "The website of Archers Network, De La Salle University's official online TV network",
    year: '2025',
    role: 'Senior Full-Stack Web Developer · Website Manager',
    status: 'Live, in development',
    summary: [
      "Archers Network is DLSU's student-run online television network. I've worked on its website since 2025: first designing the backend logic and database, then co-heading the website team, and now as senior full-stack developer.",
      "I developed the site's content management system and connected the backend to the frontend, set up the team's Scrum workflow, and deployed the site on AWS. I also onboard the new intern developers.",
    ],
    highlights: [
      'Backend logic and database design for the whole site',
      'Content management system, connected end to end',
      'Deployed on AWS',
      "Set up the website team's Scrum workflow; run intern orientations",
    ],
    stack: ['Backend & database design', 'CMS', 'AWS', 'Scrum'],
    links: [],
  },
  {
    id: 'hakbang',
    title: 'Hakbang',
    tagline: 'A train-to-hire job matching platform concept, with a clickable prototype',
    year: '2026',
    role: 'Co-founder & CMO · course startup venture (CCINOV8)',
    status: 'Concept & prototype',
    summary: [
      'Hakbang matches fresh graduates with verified employers who train them and then hire them. We wrote a full business plan for it as a startup course venture, and I built the clickable prototype.',
      'The prototype covers the job seeker, employer and admin flows in Filipino and English. As CMO I also planned job seeker acquisition for the #UnangHakbang campaign: social media, campus events and referrals.',
    ],
    highlights: [
      'Prototype built in React, TypeScript and Tailwind',
      'Playwright end-to-end and accessibility tests',
      'Bilingual: Filipino and English',
    ],
    stack: ['React', 'TypeScript', 'Tailwind CSS', 'Vite', 'Zustand', 'Playwright', 'axe-core'],
    links: [
      { label: 'Live prototype', url: 'https://jazjimenez.github.io/hakbang-demo/' },
      { label: 'GitHub repository', url: 'https://github.com/jazjimenez/hakbang-demo' },
    ],
  },
  {
    id: 'db-poultry',
    title: 'DB Poultry',
    tagline: 'A records system replacing a poultry farm’s logbooks for supplies, mortality and expenses',
    year: '2025',
    role: 'QA, developer, database designer & analyst · team of 9, Scrum',
    status: 'Completed for the client',
    summary: [
      'DB Poultry is a poultry farm in Tanauan City, Batangas. Our team built them a Java/Kotlin desktop application, backed by a PostgreSQL database, to replace their paper logbooks for supplies, flock mortality and expenses.',
      'I gathered the client’s requirements and wrote them up as the Software Requirements Specification, designed and built the database, and built, tested and designed the user flows for supply tracking, flock mortality, mortality charts and expense reports. We worked in three-week Scrum sprints.',
    ],
    highlights: [
      'A real client: a working poultry farm in Batangas',
      'PostgreSQL database for supplies, flock mortality and supply pricing',
      'Automated testing with JUnit 5 and GitHub Actions CI on every push',
      'Wrote the Software Requirements Specification from client interviews',
    ],
    stack: ['Java', 'Kotlin', 'JavaFX', 'PostgreSQL', 'Gradle', 'JUnit 5', 'GitHub Actions'],
    links: [{ label: 'GitHub repository', url: 'https://github.com/DB-Poultry/DB-Poultry' }],
  },
  {
    id: 'onrecord',
    title: 'OnRecord',
    tagline: 'A music review site and forum',
    year: '2025',
    role: 'Full-stack developer · team of 5',
    summary: [
      'A place to look music up and talk about it: a music database with star-rated reviews and a community forum on top.',
      'Built as a server-rendered web app on Node.js and Express, with a MongoDB database through Mongoose, Handlebars templates, and bcrypt-hashed passwords for user accounts.',
    ],
    highlights: [
      'Built the home page, navigation and user profiles with favorites, followers and star-rated reviews',
      'Per-user song likes, and search across user and admin pages',
      'Session-based admin user management',
    ],
    stack: ['JavaScript', 'Node.js', 'Express', 'MongoDB', 'Mongoose', 'Handlebars', 'bcrypt'],
    links: [{ label: 'GitHub repository', url: 'https://github.com/jazjimenez/OnRecord' }],
  },
]

export const credentials: Credential[] = [
  {
    title: 'Orthographic Nativization as Rule-Based Rewrite Cascades',
    issuer: 'IEEE Region 10 Conference (TENCON 2026)',
    date: '2026',
    detail: 'Chua, Ganituen, Ching, Jimenez, Oco',
  },
  {
    title: 'AWS Certified Cloud Practitioner',
    issuer: 'Amazon Web Services',
    date: 'Aug 21, 2026',
    detail: 'Foundational · Valid until Aug 21, 2029',
    url: 'https://www.credly.com/badges/c3d8bdf8-5fbc-4fcd-b59e-c568a3e43f67',
  },
  {
    title: 'AWS Academy Graduate: Cloud Foundations',
    issuer: 'AWS Academy',
    date: 'Aug 9, 2026',
    url: 'https://www.credly.com/badges/9670cb56-2d0a-4fba-b67e-104c3641369a',
  },
  {
    title: "Dean's List: First Honors (AY 2026–2027 Term 1, AY 2025–2026 Term 3); Second Honors (AY 2025–2026 Term 1, AY 2024–2025 Term 2)",
    issuer: 'De La Salle University',
    date: '2025 – 2026',
  },
  {
    title: 'BS Computer Science, Major in Software Technology',
    issuer: 'De La Salle University',
    date: 'Expected Aug 2027',
  },
  { title: 'Responsive Web Design Developer Certification', issuer: 'freeCodeCamp', date: '2022' },
  { title: "Data Science Workshop: Professor Widom's Instructional Odyssey", issuer: 'De La Salle University', date: '2024' },
]

export type Paper = { title: string; venue: string; authors: string; status?: string; links: Link[] }

/** Research papers — the stack of papers on the desk. */
export const papers: Paper[] = [
  {
    title: 'Orthographic Nativization as Rule-Based Rewrite Cascades',
    venue: 'IEEE Region 10 Conference (TENCON 2026), Bali, Indonesia, October 2026',
    authors: 'E. G. Chua, Z. R. Ganituen, J. E. Ching, J. J. Jimenez, N. Oco',
    status: 'Published · to appear in IEEE Xplore',
    links: [
      { label: 'Project website', url: 'https://mango-cats.github.io/tagabaybay-docs/web/' },
      { label: 'Code on GitHub', url: 'https://github.com/Mango-Cats/tagabaybay' },
    ],
  },
  {
    title: 'Corpus-Switch: Implementing an MLLM-Assisted Pipeline for the Construction of a Code-switched Audio-Visual Speech Dataset for Speech Recognition',
    venue: 'AILRIC 2026 Student Research Workshop, Cebu, Philippines (undergraduate thesis proposal)',
    authors: 'V. R. Balcita, M. K. Cu, S. K. Dimaunahan, J. J. Jimenez, N. Oco',
    status: 'In progress',
    links: [],
  },
]

export type Film = {
  title: string
  year: number
  url: string
  /** Official poster, loaded at runtime from TMDB's image CDN (falls back to `poster` colours if it can't load). */
  posterUrl: string
  poster: { top: string; bottom: string; accent: string }
}

export const letterboxd = {
  /** Favourite films (film pages on Letterboxd, not my profile). Poster colours are my own designs. */
  favorites: [
    { title: 'The Holdovers', year: 2023, url: 'https://letterboxd.com/film/the-holdovers/', posterUrl: 'https://image.tmdb.org/t/p/w500/VHSzNBTwxV8vh7wylo7O9CLdac.jpg', poster: { top: '#7a1f24', bottom: '#2a0b0e', accent: '#f1e6d0' } },
    { title: 'Dead Poets Society', year: 1989, url: 'https://letterboxd.com/film/dead-poets-society/', posterUrl: 'https://image.tmdb.org/t/p/w500/erzbMlcNHOdx24AXOcn2ZKA7R1q.jpg', poster: { top: '#2f4a33', bottom: '#0f1a12', accent: '#e8d9a8' } },
    { title: 'Hyphen', year: 2023, url: 'https://letterboxd.com/film/hyphen-2023-1/', posterUrl: 'https://image.tmdb.org/t/p/w500/aWywFJGglE75WIkOihIHg1l6716.jpg', poster: { top: '#c8742c', bottom: '#3a1e0c', accent: '#fbefd9' } },
    { title: 'Monster', year: 2023, url: 'https://letterboxd.com/film/monster-2023/', posterUrl: 'https://image.tmdb.org/t/p/w500/kvUJUyUGOhEoiWWNH04IXoExPE2.jpg', poster: { top: '#3c5a7a', bottom: '#111a26', accent: '#dfe8f0' } },
  ] as Film[],
}

/** Poster images courtesy of TMDB (required attribution). */
export const TMDB_CREDIT = 'Posters from TMDB. This site uses TMDB images but is not endorsed or certified by TMDB.'

export type StickyNote = { text: string; color: string }
export type Photo = { caption: string; /** put the image in site/public/corkboard/ and give its file name here */ src?: string }

/**
 * The corkboard above the desk (click it to zoom in). Drawn live from this list, so edits show up
 * without re-baking. TODO: rewrite the notes in your own words and add real photos.
 */
export const corkboard = {
  notes: [
    { text: 'Ship the thesis 🎓', color: '#ffe48a' },
    { text: 'TENCON 2026 → Bali ✈', color: '#ffb3c7' },
    { text: 'SELECT * FROM goals\nWHERE done = false;', color: '#b9f0c8' },
    { text: 'Learn: Blackbird\n(fingerpicking!)', color: '#ffd59e' },
    { text: 'Mabuhay! 👋', color: '#a8dcff' },
    { text: 'Call Lola\nevery Sunday', color: '#ffe48a' },
    { text: 'Backend > frontend\n(don\'t tell anyone)', color: '#d7c4ff' },
  ] as StickyNote[],
  photos: [
    { caption: 'Manila sunsets' }, // TODO: { caption: '…', src: 'manila.jpg' }
    { caption: 'MangoCats 🥭' },
    { caption: 'first gig' },
  ] as Photo[],
}

/** Personal extras shown when clicking objects in the room. */
export const roomExtras = {
  films: {
    title: 'My top 4 films',
    lines: ['My four favourite films: the posters on the wall.'],
    note: 'A Letterboxd-style app of my own is in the works. It will live in the dock.',
  },
  music: {
    title: 'On the record player',
    lines: ['TODO: an album you keep coming back to', 'TODO: what you listen to while coding'],
  },
  parol: {
    title: 'Parol',
    lines: ['The Filipino Christmas star lantern. Click it to switch the room between day and night.'],
  },
  papers: {
    title: 'Papers on my desk',
    lines: ['Research I have worked on, printed out, of course.'],
  },
  guitar: {
    title: 'Guitar',
    lines: ['TODO: what you like to play — a song you always come back to.'],
  },
  jeepney: {
    title: 'Jeepney',
    lines: ['The king of the road. Sakay na: hop on and it takes you back to the laptop.'],
  },
} as const
