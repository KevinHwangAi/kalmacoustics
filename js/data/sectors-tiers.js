/**
 * 6 Core Commercial, Institutional & Covered Semi-Outdoor Sectors
 * + 4 Acoustic Wall Cross-Section Engineering Tiers
 * + 5 Factory & Product Engineering Short Reels
 */

export const SECTORS = [
  {
    id: 'office',
    tag: '01 · CORPORATE WORKSPACES',
    title: 'Grade-A Corporate Offices',
    headline: 'Add Executive Call & Meeting Rooms in 2 Hours — Zero Drywall Permits.',
    summary:
      'Open-plan headquarters suffer constant phone cross-talk and chronically overbooked boardrooms. KalmSpace modular pods install over existing carpet in a single afternoon without triggering building management renovation permits, fire-sprinkler rewiring, or gypsum dust.',
    metrics: [
      { value: '~2 Hrs', label: '2-Person Assembly' },
      { value: '100%', label: 'Relocatable Asset' },
      { value: '$0', label: 'Custom CAD Mold Fee' },
    ],
    recommendedModels: ['KS-S', 'KS-M1', 'KS-L', 'KS-XL'],
    recommendedTier: 'Level 2 Standard Executive (48mm) or Level 3 High-Isolation',
    image: './assets/products/clean/ks-l.jpg',
  },
  {
    id: 'government',
    tag: '02 · PUBLIC SECTOR & CIVIC HALLS',
    title: 'Government & Civic Service Halls',
    headline: 'Dignified Citizen Advisory & Confidential Tax / Legal Consultation Booths.',
    summary:
      'Municipal service halls, ministries, and banking centers handle sensitive citizen records inside high-echo marble concourses. Our turnkey 2-person and 4-person pods create instant speech privacy while keeping clean sightlines through full-height tempered safety glass.',
    metrics: [
      { value: 'Turnkey', label: 'Dual Sofas + Table' },
      { value: 'B1 Grade', label: 'Fire-Retardant Felt' },
      { value: 'OEM', label: 'Tender Spec Support' },
    ],
    recommendedModels: ['KS-M2', 'KS-L', 'KS-XL'],
    recommendedTier: 'Level 2 Standard Executive (48mm) or Full-Aluminum Shell',
    image: './assets/products/clean/ks-m2.jpg',
  },
  {
    id: 'healthcare',
    tag: '03 · HOSPITALS & TELEHEALTH',
    title: 'Hospitals & Healthcare Clinics',
    headline: 'Confidential Doctor-Patient Telehealth, Psychological Counseling & Case Boards.',
    summary:
      'Outpatient wings and digital clinics increasingly run remote specialist consultations and multidisciplinary case reviews. KalmSpace cabins shield patient confidentiality with wipe-clean powder-coated frames, continuous fresh-air circulation, and flicker-free 4000K medical-neutral lighting.',
    metrics: [
      { value: '2–3 Min', label: 'Full Cabin Air Cycle' },
      { value: '4000K', label: 'High-CRI Natural LED' },
      { value: '110–240V', label: 'Pre-Wired Medical IT' },
    ],
    recommendedModels: ['KS-M1', 'KS-M2', 'KS-XL'],
    recommendedTier: 'Level 3 High-Isolation Flagship (60mm+ Double Glass)',
    image: './assets/products/clean/ks-m1.jpg',
  },
  {
    id: 'education',
    tag: '04 · HIGHER EDUCATION & LIBRARIES',
    title: 'Schools, Universities & Libraries',
    headline: 'Quiet Study Pods, Language Testing Cabins & Faculty Mentoring Suites.',
    summary:
      'University libraries and international campuses face peak demand for online oral exams, remote thesis defenses, and 1-on-1 academic advising. Heavy-duty commercial door hinges and magnetic acoustic gaskets endure thousands of daily student cycles.',
    metrics: [
      { value: 'Heavy-Duty', label: 'Commercial Hinges' },
      { value: 'CAT6 + USB-C', label: 'Exam-Ready Ports' },
      { value: 'Custom RAL', label: 'Campus Brand Colors' },
    ],
    recommendedModels: ['KS-S', 'KS-M1', 'KS-L'],
    recommendedTier: 'Level 1 Lite Commercial (25mm) or Level 2 Standard (48mm)',
    image: './assets/products/clean/ks-s.jpg',
  },
  {
    id: 'livestream',
    tag: '05 · BROADCAST & CREATOR AGENCIES',
    title: 'Livestream & Recording Studios',
    headline: 'Multi-Room Broadcast Acoustics Without Permanent Studio Leasehold Loss.',
    summary:
      'MCN livestream networks, podcast producers, and e-commerce studios often deploy 5 to 20 booths side-by-side. Level-3 perimeter damping prevents hosts from bleeding into adjacent mics, while S-labyrinth silent airflow keeps creators cool for 4-hour broadcasts.',
    metrics: [
      { value: 'Zero Echo', label: 'Fluted Acoustic Felt' },
      { value: 'Silent Air', label: 'S-Labyrinth Ducting' },
      { value: 'Relocatable', label: 'Zero Leasehold Loss' },
    ],
    recommendedModels: ['KS-STUDIO', 'KS-M1', 'KS-S'],
    recommendedTier: 'Level 3 High-Isolation Flagship (60mm+ Perimeter Damping)',
    image: './assets/products/clean/ks-studio.jpg',
  },
  {
    id: 'semi-outdoor',
    tag: '06 · SHELTERED ARCHITECTURAL ZONES',
    title: 'Covered Atriums & Shaded Terraces',
    headline: 'Unmodified Sleek Rounded-Corner Silhouette Clad in Full Anodized Aluminum.',
    summary:
      'Business parks, hotel verandas, and shaded campus walkways often have underutilized covered semi-outdoor plazas. Without altering the clean flush rounded-corner single-door frame, our full-aluminum exterior cladding resists ambient humidity while boosting wall surface density.',
    metrics: [
      { value: 'All-Aluminum', label: 'Anodized Outer Shell' },
      { value: 'Flush Frame', label: 'No Bulky Roof Awning' },
      { value: '1P – 6P', label: 'Built-to-Order Sizes' },
    ],
    recommendedModels: ['KS-ALU', 'KS-L'],
    recommendedTier: 'Full-Aluminum Metallic Clad Flagship',
    image: './assets/products/clean/ks-alu.jpg',
  },
];

export const WALL_TIERS = [
  {
    code: 'TIER 01',
    name: 'Commercial Lite Core',
    quoteValue: 'Tier 01 · Commercial Lite (25mm)',
    shortChip: 'Tier 01 · Lite (25mm)',
    thickness: '25 mm Wall Profile',
    tag: 'Budget-Optimized Batch Fit-Out',
    image: './assets/tiers/tier1-lite.jpg',
    glassSpec: 'Single Tempered Safety Acoustic Glass (8–10 mm)',
    structure: 'Powder-coated steel/alu skin + high-density polyester acoustic absorption board',
    bestFor: 'Quiet libraries, call-center focus dividers & cost-sensitive multi-unit tenders',
  },
  {
    code: 'TIER 02 · CORE B2B',
    name: 'Executive Standard Core',
    quoteValue: 'Tier 02 · Executive Standard (48mm)',
    shortChip: 'Tier 02 · Standard (48mm)',
    thickness: '48 mm Multi-Layer Wall',
    tag: '80% Corporate & Civic Projects',
    featured: true,
    image: './assets/tiers/tier2-standard.jpg',
    glassSpec: 'Laminated / Double Tempered Safety Glass + Magnetic Perimeter Seal',
    structure: 'Metal outer shell + high-density acoustic core + internal air cavity + fluted felt liner',
    bestFor: 'Grade-A corporate offices, government service halls, HR & banking consultation pods',
  },
  {
    code: 'TIER 03 · PRO STUDIO',
    name: 'High-Isolation Damped Core',
    quoteValue: 'Tier 03 · High-Isolation Studio (60mm+)',
    shortChip: 'Tier 03 · Studio (60mm+)',
    thickness: '60 mm+ Damped Composite',
    tag: 'Clinical, VIP & Broadcast Grade',
    image: './assets/tiers/tier3-flagship.jpg',
    glassSpec: 'Double Hollow / Vacuum Tempered Acoustic Glass Assembly',
    structure: 'Outer armor + mass-loaded acoustic damping membrane + dual rockwool/PET core + felt finish',
    bestFor: 'Livestream & podcast studios, hospital telehealth clinics & confidential executive boards',
  },
  {
    code: 'FLAGSHIP SHELL',
    name: 'Full-Aluminum Metallic Clad',
    quoteValue: 'Flagship · Full-Aluminum Clad (60mm+)',
    shortChip: 'Full-Aluminum Shell',
    thickness: '60 mm+ Anodized Alu Armor',
    tag: 'Indoor & Covered Semi-Outdoor',
    image: './assets/tiers/tier4-aluminum.jpg',
    glassSpec: 'Double Hollow Tempered Safety Glass + Heavy-Duty Anodized Frame',
    structure: 'Full brushed/anodized aluminum exterior cladding + damped acoustic core + moisture-resistant seals',
    bestFor: 'Covered corporate atriums, shaded campus walkways, hotel verandas & flagship lobbies',
  },
];
