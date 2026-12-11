import { buildInitialChaptersForProposal } from '../lib/grantChapters';
import type {
  AuthUser,
  AutoFillSession,
  ChatMessage,
  GrantOpportunity,
  GrantProposal,
  LanguageCode,
  NgoProfile,
  Tenant,
  TenantMember,
  TenantPlan,
  TenantWorkspaceData,
  WorkspaceSettings,
} from '../types';

export const INITIAL_NGO_PROFILE: NgoProfile = {
  legalName: 'CleanWater Collective',
  ein: '84-2910482',
  taxStatus: '501(c)(3) Verified',
  ueiNumber: 'K8M2N9P4Q7R1',
  foundedYear: 2016,
  operatingBudget: '$3.4M',
  overheadRatio: '88% program / 12% admin',
  programDirector: 'Jordan Davis',
  directorInitials: 'JD',
  directorRole: 'Grant Manager',
  contactEmail: 'grants@cleanwatercollective.org',
  phone: '+1 (202) 555-0148',
  website: 'https://cleanwatercollective.org',
  headquartersLocation: 'Nairobi, Kenya & Washington, D.C.',
  missionNarrative:
    'CleanWater Collective is a 501(c)(3) non-governmental organization founded in 2016, dedicated to expanding climate-resilient potable water access across rural East Africa. Over the past 8 years, we have installed 142 solar-powered filtration stations serving 185,000+ residents, achieving a 94% five-year operational uptime rate and reducing waterborne illness incidence by 62% in partner districts. Our audited FY2024 operating budget is $3.4M with an 88% program-to-overhead efficiency ratio.',
  documents: [
    {
      id: 'doc-1',
      name: '501c3_Determination.pdf',
      type: 'pdf',
      category: 'Tax & Legal',
      size: '420 KB',
      updatedAt: 'Jan 12, 2026',
      verified: true,
      summary: 'IRS 501(c)(3) public charity determination letter · EIN 84-2910482',
    },
    {
      id: 'doc-2',
      name: 'FY25_Master_Budget.xlsx',
      type: 'xlsx',
      category: 'Master Budget',
      size: '1.1 MB',
      updatedAt: 'Nov 03, 2026',
      verified: true,
      summary: '$3.4M audited operating budget · 88% program allocation',
    },
    {
      id: 'doc-3',
      name: '2025_Impact_Deck.pdf',
      type: 'slides',
      category: 'Pitch Deck',
      size: '3.8 MB',
      updatedAt: 'Oct 19, 2026',
      verified: true,
      summary: '142 solar filtration stations · 185,000+ residents served · 94% uptime',
    },
    {
      id: 'doc-4',
      name: 'USAID_Water_Resilience_2024_Award.pdf',
      type: 'pdf',
      category: 'Past Grant',
      size: '1.7 MB',
      updatedAt: 'Aug 14, 2026',
      verified: true,
      summary: 'Successfully completed $220,000 18-month solar micro-grid grant',
    },
    {
      id: 'doc-5',
      name: 'FY24_Audited_Financial_Statements.pdf',
      type: 'pdf',
      category: 'Financial Statement',
      size: '2.4 MB',
      updatedAt: 'Sep 28, 2026',
      verified: true,
      summary: 'Unqualified GAAP audit opinion · Zero material findings',
    },
  ],
};

export const INITIAL_GRANTS: GrantOpportunity[] = [
  {
    id: 'grant-1',
    title: 'Global Clean Water Initiative',
    funder: 'Global Water Alliance',
    categories: ['Climate', 'Foundation'],
    matchScore: 96,
    eligibilityStatus: 'Eligible',
    eligibilityCriteria: [
      { criterion: 'Registered 501(c)(3) or equivalent NGO', met: true, evidence: 'IRS Determination PDF verified' },
      { criterion: 'Minimum 3 years water infrastructure track record', met: true, evidence: '8 years active (142 stations)' },
      { criterion: 'Audited annual financial statements available', met: true, evidence: 'FY24 Audited Financials in Vault' },
    ],
    deadline: 'Jan 15, 2027',
    daysLeft: 37,
    amount: 150000,
    duration: '12 Months',
    summary:
      'Supports decentralized solar-powered potable water filtration and community-led maintenance boards in drought-prone regions.',
    rfpPrompt:
      'Funder: Global Water Alliance — Global Clean Water Initiative (2027 Cycle). Award Ceiling: $150,000 over 12 months. Focus Area: Decentralized solar filtration stations with community governance. Required deliverables: 1) Hydrological site assessments across 8 villages, 2) Installation of 8 solar filtration micro-grids, 3) Training of 24 local water technicians, and 4) Semi-annual uptime & water quality telemetry.',
    portalUrl: 'https://portal.globalwateralliance.org/apply/clean-water-2027',
  },
  {
    id: 'grant-2',
    title: 'USAID Community Resilience Fund',
    funder: 'U.S. Agency for International Development',
    categories: ['Government', 'Climate'],
    matchScore: 95,
    eligibilityStatus: 'Eligible',
    eligibilityCriteria: [
      { criterion: 'Active SAM.gov UEI registration', met: true, evidence: 'UEI K8M2N9P4Q7R1 active' },
      { criterion: 'Prior federal or institutional water award', met: true, evidence: 'USAID 2024 Past Grant on file' },
      { criterion: 'Program-to-overhead ratio >= 80%', met: true, evidence: '88% program ratio verified' },
    ],
    deadline: 'Jan 28, 2027',
    daysLeft: 50,
    amount: 250000,
    duration: '18 Months',
    summary:
      'Federal cooperative agreement funding climate-adaptive water infrastructure and accredited technician capacity building.',
    rfpPrompt:
      'Funder: Global Resilience & Infrastructure Fund (2027 Cycle). Award Ceiling: $250,000 over 18 months. Focus Area: Climate-adaptive community water infrastructure with local maintenance capacity building. Required deliverables: 1) Baseline hydrological & community needs assessment, 2) Deployment of at least 12 solar-powered micro-grids, 3) Training of 36 local technicians, and 4) Quarterly M&E reporting with transparent unit-cost breakdown.',
    portalUrl: 'https://grants.gov/apply/global-resilience-2025',
  },
  {
    id: 'grant-3',
    title: 'Ford Foundation Civic Tech Grant',
    funder: 'Ford Foundation',
    categories: ['Foundation', 'Education'],
    matchScore: 91,
    eligibilityStatus: 'Eligible',
    eligibilityCriteria: [
      { criterion: 'Nonprofit 501(c)(3) status', met: true, evidence: 'EIN 84-2910482 verified' },
      { criterion: 'Open-data or civic telemetry component', met: true, evidence: 'IoT flow telemetry documented in Pitch Deck' },
      { criterion: 'Annual operating budget under $10M', met: true, evidence: 'FY24 Budget $3.4M' },
    ],
    deadline: 'Feb 12, 2027',
    daysLeft: 65,
    amount: 175000,
    duration: '15 Months',
    summary:
      'Funds open-source telemetry dashboards, rural STEM technician apprenticeships, and transparent public utility reporting.',
    rfpPrompt:
      'Funder: Ford Foundation — Civic Tech & Infrastructure Transparency Grant. Award Ceiling: $175,000 over 15 months. Focus Area: Open-source water telemetry dashboards paired with youth technical education. Required deliverables: 1) Public water-uptime open data portal, 2) Accredited STEM vocational cohorts for 40 rural youth, and 3) Participatory municipal reporting frameworks.',
    portalUrl: 'https://fordfoundation.org/grants/civic-tech-apply',
  },
  {
    id: 'grant-4',
    title: 'Spencer Foundation Education Equity Grant',
    funder: 'Spencer Foundation',
    categories: ['Foundation', 'Education'],
    matchScore: 84,
    eligibilityStatus: 'Review Required',
    eligibilityCriteria: [
      { criterion: 'Registered 501(c)(3) education or research entity', met: true, evidence: '501(c)(3) status verified' },
      { criterion: 'Primary focus on K-12 or higher-ed pedagogy', met: false, evidence: 'Org mission centers on adult technician vocational training' },
      { criterion: 'Longitudinal learning evaluation design', met: true, evidence: 'M&E framework adaptable in proposal' },
    ],
    deadline: 'Feb 24, 2027',
    daysLeft: 77,
    amount: 100000,
    duration: '12 Months',
    summary:
      'Supports field-based vocational training curricula for community engineering and public health literacy.',
    rfpPrompt:
      'Funder: Spencer Foundation — Education Equity & Applied STEM Grant. Award Ceiling: $100,000 over 12 months. Focus Area: Community technical literacy and school-adjacent water sanitation education. Required deliverables: 1) Localized curriculum in solar maintenance & water hygiene, 2) Training workshops across 18 rural schools, and 3) Longitudinal learning outcome evaluation.',
    portalUrl: 'https://spencer.org/apply/education-equity-2027',
  },
  {
    id: 'grant-5',
    title: 'EPA Environmental Justice Collaborative Grant',
    funder: 'U.S. Environmental Protection Agency',
    categories: ['Government', 'Climate'],
    matchScore: 93,
    eligibilityStatus: 'Eligible',
    eligibilityCriteria: [
      { criterion: 'Active SAM.gov UEI & federal compliance', met: true, evidence: 'UEI K8M2N9P4Q7R1 verified' },
      { criterion: 'Community water quality remediation focus', met: true, evidence: '62% waterborne illness reduction recorded' },
      { criterion: 'Audited financials & cost-share clarity', met: true, evidence: 'FY24 Audit & FY25 Budget on file' },
    ],
    deadline: 'Mar 04, 2027',
    daysLeft: 85,
    amount: 300000,
    duration: '24 Months',
    summary:
      'Multi-year capital and monitoring awards for underserved communities facing acute groundwater contamination and scarcity.',
    rfpPrompt:
      'Funder: U.S. Environmental Protection Agency — Environmental Justice Collaborative Grant. Award Ceiling: $300,000 over 24 months. Focus Area: Safe drinking water remediation, automated testing sensors, and local stewardship coalitions. Required deliverables: 1) Contaminant baseline lab verification, 2) 15 automated filtration & dosing stations, 3) Community water safety boards, and 4) Quarterly EPA compliance reporting.',
    portalUrl: 'https://grants.gov/apply/epa-ej-collaborative-2027',
  },
  {
    id: 'grant-6',
    title: 'NSF STEM Workforce Pathways Grant',
    funder: 'National Science Foundation',
    categories: ['Government', 'Education'],
    matchScore: 82,
    eligibilityStatus: 'Review Required',
    eligibilityCriteria: [
      { criterion: 'Active SAM.gov UEI registration', met: true, evidence: 'UEI K8M2N9P4Q7R1 active' },
      { criterion: 'Accredited U.S. workforce credentialing partner', met: false, evidence: 'Requires domestic community college MOU attachment' },
      { criterion: 'Demonstrated technician training pipeline', met: true, evidence: '142 stations with local operator training' },
    ],
    deadline: 'Mar 19, 2027',
    daysLeft: 100,
    amount: 250000,
    duration: '24 Months',
    summary:
      'Expands hands-on renewable energy and hydrological engineering fellowships for underrepresented rural technicians.',
    rfpPrompt:
      'Funder: National Science Foundation — STEM Workforce Pathways Grant. Award Ceiling: $250,000 over 24 months. Focus Area: Applied solar-hydrology technician pipelines and certification labs. Required deliverables: 1) Two regional mobile training labs, 2) 60 certified technicians placed in salaried municipal roles, and 3) Annual NSF workforce outcome reports.',
    portalUrl: 'https://research.gov/nsf-stem-pathways-apply',
  },
];

export const INITIAL_PROPOSAL: GrantProposal = {
  id: 'prop-initial',
  title: 'Climate-Resilient Rural Water Micro-Grids — Global Resilience Fund 2027',
  funderName: 'Global Resilience & Infrastructure Fund',
  requestedAmount: '$250,000',
  duration: '18 Months',
  confidenceScore: 96,
  wordCount: 280,
  language: 'en',
  executiveSummary:
    'Every dry season in rural Rift Valley districts, women and school-age girls walk up to two hours before sunrise to reach seasonal boreholes that often run dry or carry waterborne pathogens. CleanWater Collective is requesting $250,000 over 18 months from the Global Resilience & Infrastructure Fund to change that daily reality for roughly 18,000 residents across 12 drought-prone villages.\n\nOver the past eight years, our field teams have built 142 solar-powered filtration stations serving more than 185,000 people—maintaining a 94% five-year uptime rate and cutting reported waterborne illness by 62% in partner clinics. Rather than dropping hardware and leaving, we pair each solar micro-grid with salaried local stewardship: 36 residents will graduate as certified pump and telemetry technicians backed by village maintenance reserves.',
  projectPlan: [
    {
      phaseLabel: 'Phase 1 · Months 1–4',
      title: 'Hydrological & Community Groundwork',
      summary:
        'Map aquifers across 12 partner villages, run baseline water-quality tests with local clinics, and sign joint stewardship charters with village water boards.',
    },
    {
      phaseLabel: 'Phase 2 · Months 5–12',
      title: 'Solar Micro-Grid Installation',
      summary:
        'Commission 12 solar pumping and UV-filtration kiosks equipped with cellular flow sensors and automated chlorination.',
    },
    {
      phaseLabel: 'Phase 3 · Months 13–18',
      title: 'Local Technician Handover & Audit',
      summary:
        'Certify 36 community operators, seed local spare-parts reserve funds, and publish transparent quarterly health and uptime audits.',
    },
  ],
  budget: [
    {
      category: 'Hardware & Solar Micro-Grids',
      description: '12 solar pumping & filtration units ($12,500/unit)',
      amount: 150000,
    },
    {
      category: 'Technician Training',
      description: 'Accredited curriculum & toolkits for 36 local operators',
      amount: 42000,
    },
    {
      category: 'Hydrological & M&E',
      description: 'Baseline surveys, IoT telemetry, and quarterly audits',
      amount: 33000,
    },
    {
      category: 'Program Administration',
      description: '10% indirect & compliance overhead',
      amount: 25000,
    },
  ],
  totalBudget: 250000,
  humanizedMode: true,
  vaultMetricsInjected: true,
  chapters: buildInitialChaptersForProposal({
    title: 'Climate-Resilient Rural Water Micro-Grids — Global Resilience Fund 2027',
    funderName: 'Global Resilience & Infrastructure Fund',
    requestedAmount: '$250,000',
    duration: '18 Months',
    executiveSummary:
      'Every dry season in rural Rift Valley districts, women and school-age girls walk up to two hours before sunrise to reach seasonal boreholes that often run dry or carry waterborne pathogens. CleanWater Collective is requesting $250,000 over 18 months from the Global Resilience & Infrastructure Fund to change that daily reality for roughly 18,000 residents across 12 drought-prone villages.\n\nOver the past eight years, our field teams have built 142 solar-powered filtration stations serving more than 185,000 people—maintaining a 94% five-year uptime rate and cutting reported waterborne illness by 62% in partner clinics. Rather than dropping hardware and leaving, we pair each solar micro-grid with salaried local stewardship: 36 residents will graduate as certified pump and telemetry technicians backed by village maintenance reserves.',
    projectPlan: [
      {
        phaseLabel: 'Phase 1 · Months 1–4',
        title: 'Hydrological & Community Groundwork',
        summary:
          'Map aquifers across 12 partner villages, run baseline water-quality tests with local clinics, and sign joint stewardship charters with village water boards.',
      },
      {
        phaseLabel: 'Phase 2 · Months 5–12',
        title: 'Solar Micro-Grid Installation',
        summary:
          'Commission 12 solar pumping and UV-filtration kiosks equipped with cellular flow sensors and automated chlorination.',
      },
      {
        phaseLabel: 'Phase 3 · Months 13–18',
        title: 'Local Technician Handover & Audit',
        summary:
          'Certify 36 community operators, seed local spare-parts reserve funds, and publish transparent quarterly health and uptime audits.',
      },
    ],
    budget: [
      {
        category: 'Hardware & Solar Micro-Grids',
        description: '12 solar pumping & filtration units ($12,500/unit)',
        amount: 150000,
      },
      {
        category: 'Technician Training',
        description: 'Accredited curriculum & toolkits for 36 local operators',
        amount: 42000,
      },
      {
        category: 'Hydrological & M&E',
        description: 'Baseline surveys, IoT telemetry, and quarterly audits',
        amount: 33000,
      },
      {
        category: 'Program Administration',
        description: '10% indirect & compliance overhead',
        amount: 25000,
      },
    ],
    ngoProfile: INITIAL_NGO_PROFILE,
    language: 'en',
  }),
  updatedAt: new Date().toISOString(),
  status: 'Draft Ready',
};

export const INITIAL_CHAT_MESSAGES: ChatMessage[] = [
  {
    id: 'msg-1',
    role: 'user',
    content:
      'Keep the Executive Summary warm, grounded in field reality, and under 200 words for the portal cap.',
    timestamp: 'Just now',
  },
  {
    id: 'msg-2',
    role: 'assistant',
    content:
      'Done—the Executive Summary opens with the human reality in Rift Valley districts, keeps all verified Knowledge Vault numbers intact, and fits cleanly under the 200-word portal limit.',
    updatedSections: ['Executive Summary'],
    timestamp: 'Just now',
  },
];

export const INITIAL_AUTOFILL_SESSION: AutoFillSession = {
  formUrl: 'https://grants.gov/apply/global-resilience-2025',
  portalName: 'Grants.gov — Global Resilience 2027',
  connected: true,
  mappedCount: 7,
  totalFields: 7,
  lastScanned: 'Just now',
  officerPreFillReady: false,
  attachments: [
    '501c3_Determination.pdf',
    'FY25_Master_Budget.xlsx',
    '2025_Impact_Deck.pdf',
  ],
  fields: [
    {
      id: 'legalName',
      label: 'Organization Legal Name',
      required: true,
      source: 'Knowledge Vault · Profile',
      sourceKind: 'database',
      value: 'CleanWater Collective',
      type: 'text',
    },
    {
      id: 'einStatus',
      label: 'EIN / Tax-Exempt Status',
      required: true,
      source: '501c3_Determination.pdf',
      sourceKind: 'document',
      value: '84-2910482 • 501(c)(3) Verified',
      type: 'text',
    },
    {
      id: 'ueiNumber',
      label: 'SAM.gov UEI Number',
      required: true,
      source: 'SAM.gov Registration',
      sourceKind: 'sam',
      value: 'K8M2N9P4Q7R1',
      type: 'text',
    },
    {
      id: 'projectTitle',
      label: 'Project Title',
      required: true,
      source: 'AI Proposal Draft',
      sourceKind: 'ai',
      value: 'Climate-Resilient Rural Water Micro-Grids',
      helperText: 'Max 100 chars',
      type: 'text',
    },
    {
      id: 'requestedAmount',
      label: 'Requested Funding Amount',
      required: true,
      source: 'FY25_Master_Budget.xlsx',
      sourceKind: 'budget',
      value: '$250,000',
      type: 'text',
    },
    {
      id: 'projectDuration',
      label: 'Performance Period',
      required: true,
      source: 'AI Proposal Draft',
      sourceKind: 'ai',
      value: '18 Months (Q1 2027 – Q2 2028)',
      type: 'text',
    },
    {
      id: 'executiveSummary',
      label: 'Executive Summary',
      required: true,
      source: 'AI Adapted · Word Limit Met',
      sourceKind: 'ai',
      value: INITIAL_PROPOSAL.executiveSummary,
      maxWords: 200,
      type: 'textarea',
      fullWidth: true,
    },
  ],
};

export const INITIAL_SETTINGS: WorkspaceSettings = {
  darkMode: false,
  defaultTone: 'Warm Executive Narrative',
  defaultWordLimit: 250,
  defaultProposalLanguage: 'en',
  humanizedWriterMode: true,
  injectVaultStatistics: true,
  includeIndirectOverhead: true,
  defaultOverheadPercent: 10,
  autoSyncDatabase: true,
};

// -----------------------------------------------------------------------------
// Tenant 2: Bilingual Francophone NGO — Horizon Éducation Afrique
// -----------------------------------------------------------------------------
const HORIZON_PROFILE: NgoProfile = {
  legalName: 'Horizon Éducation Afrique',
  ein: 'RNA-W751204982',
  taxStatus: 'ONG Reconnue d’Utilité Publique',
  ueiNumber: 'FR92HORIZON441',
  foundedYear: 2018,
  operatingBudget: '$1.85M',
  overheadRatio: '86% programme / 14% gestion',
  programDirector: 'Amélie Laurent',
  directorInitials: 'AL',
  directorRole: 'Program Director',
  contactEmail: 'subventions@horizon-afrique.org',
  phone: '+221 33 821 44 19',
  website: 'https://horizon-afrique.org',
  headquartersLocation: 'Dakar, Sénégal & Montréal, Canada',
  missionNarrative:
    "Horizon Éducation Afrique accompagne depuis 2018 l'alphabétisation numérique et l'accès à l'énergie solaire dans 64 écoles rurales au Sénégal et en Côte d'Ivoire. Nos équipes locales ont formé 410 enseignants et équipé 14 200 élèves, avec un taux de rétention scolaire en hausse de 38% chez les jeunes filles. Budget audité 2025 : 1,85 M$ avec 86% affectés directement aux programmes terrain.",
  documents: [
    {
      id: 'hdoc-1',
      name: 'Statuts_ONG_Horizon_2025.pdf',
      type: 'pdf',
      category: 'Tax & Legal',
      size: '510 KB',
      updatedAt: 'Feb 04, 2026',
      verified: true,
      summary: 'Agrément officiel ONG & enregistrement RNA-W751204982',
    },
    {
      id: 'hdoc-2',
      name: 'Budget_Previsionnel_2026_FR_EN.xlsx',
      type: 'xlsx',
      category: 'Master Budget',
      size: '920 KB',
      updatedAt: 'Oct 12, 2026',
      verified: true,
      summary: 'Budget audité 1,85 M$ · 86% affectation programmes scolaires',
    },
    {
      id: 'hdoc-3',
      name: 'Rapport_Impact_Ecoles_Solaires.pdf',
      type: 'slides',
      category: 'Pitch Deck',
      size: '3.1 MB',
      updatedAt: 'Nov 10, 2026',
      verified: true,
      summary: '64 écoles équipées · 14 200 élèves · +38% rétention filles',
    },
  ],
};

const HORIZON_GRANTS: GrantOpportunity[] = [
  {
    id: 'hgrant-1',
    title: 'Fonds Francophonie & Éducation Numérique',
    funder: 'Agence Française de Développement (AFD)',
    categories: ['Government', 'Education'],
    matchScore: 97,
    eligibilityStatus: 'Eligible',
    eligibilityCriteria: [
      { criterion: 'Statut associatif / ONG reconnu en Afrique de l’Ouest', met: true, evidence: 'Agrément Sénégal & statuts dans le coffre' },
      { criterion: 'Expérience >= 5 ans en éducation rurale', met: true, evidence: '8 ans d’activité · 64 écoles équipées' },
      { criterion: 'États financiers certifiés disponibles', met: true, evidence: 'Budget audité 1,85 M$ enregistré' },
    ],
    deadline: 'Feb 05, 2027',
    daysLeft: 57,
    amount: 210000,
    duration: '18 Months',
    summary:
      'Finance le déploiement de salles informatiques solaires bilingues (français / langues nationales) et la formation continue des enseignants.',
    rfpPrompt:
      'Bailleur : AFD — Fonds Francophonie & Éducation Numérique 2027. Plafond : 210 000 $ sur 18 mois. Objectif : Équiper 20 collèges ruraux en kits solaires éducatifs et former 120 enseignants à la pédagogie numérique bilingue, avec suivi trimestriel de la rétention scolaire des filles.',
    portalUrl: 'https://portail.afd.fr/subventions/education-numerique-2027',
  },
  {
    id: 'hgrant-2',
    title: 'Global Partnership for Girls’ STEM Futures',
    funder: 'UNESCO & Global Education Coalition',
    categories: ['Foundation', 'Education'],
    matchScore: 93,
    eligibilityStatus: 'Eligible',
    eligibilityCriteria: [
      { criterion: 'Documented girls retention outcomes', met: true, evidence: '+38% female retention recorded in Impact Deck' },
      { criterion: 'Bilingual French/English reporting capability', met: true, evidence: 'Dakar & Montreal bilingual team' },
    ],
    deadline: 'Mar 11, 2027',
    daysLeft: 91,
    amount: 160000,
    duration: '12 Months',
    summary:
      'Supports STEM mentorship clubs, solar lab kits, and bilingual digital literacy curricula for adolescent girls in West Africa.',
    rfpPrompt:
      'Funder: UNESCO Global Education Coalition. Ceiling: $160,000 over 12 months. Deliverables: 15 rural girls STEM hubs, bilingual teacher guides, and 12-month learning outcome evaluation.',
    portalUrl: 'https://unesco.org/grants/girls-stem-2027',
  },
];

const HORIZON_PROPOSAL: GrantProposal = {
  id: 'prop-horizon-1',
  title: 'Classes Solaires Bilingues — Fonds AFD Éducation 2027',
  funderName: 'Agence Française de Développement (AFD)',
  requestedAmount: '$210,000',
  duration: '18 Months',
  confidenceScore: 97,
  wordCount: 210,
  language: 'fr',
  executiveSummary:
    "À la tombée de la nuit dans de nombreux collèges ruraux du Sénégal, les élèves n'ont ni lumière fiable ni accès aux outils numériques qui conditionnent leur réussite au brevet. Horizon Éducation Afrique sollicite 210 000 $ sur 18 mois auprès de l'AFD pour équiper 20 établissements ruraux en kits solaires pédagogiques et accompagner 120 enseignants.\n\nDepuis 2018, nos équipes de terrain ont connecté 64 écoles et touché 14 200 élèves, contribuant à une hausse mesurée de 38% du maintien scolaire des jeunes filles. Notre approche privilégie la proximité : chaque école désigne deux référents locaux formés à la maintenance solaire et aux ressources éducatives bilingues.",
  projectPlan: [
    {
      phaseLabel: 'Phase 1 · Mois 1–4',
      title: 'Diagnostic scolaire & co-construction',
      summary:
        'Audit énergétique de 20 collèges partenaires et validation des parcours pédagogiques bilingues avec les inspections académiques.',
    },
    {
      phaseLabel: 'Phase 2 · Mois 5–13',
      title: 'Déploiement solaire & formation',
      summary:
        'Installation de 20 classes numériques autonomes et ateliers pratiques pour 120 enseignants et 40 techniciens locaux.',
    },
    {
      phaseLabel: 'Phase 3 · Mois 14–18',
      title: 'Suivi d’impact & pérennisation',
      summary:
        'Mesure semestrielle des acquis et remise de rapports d’impact audités aux comités de gestion scolaire.',
    },
  ],
  budget: [
    {
      category: 'Kits solaires & tablettes bilingues',
      description: '20 classes autonomes équipées et installées',
      amount: 120000,
    },
    {
      category: 'Formation des enseignants',
      description: 'Ateliers pédagogiques pour 120 enseignants ruraux',
      amount: 45000,
    },
    {
      category: 'Suivi-évaluation & audit',
      description: 'Enquêtes longitudinales et maintenance préventive',
      amount: 24000,
    },
    {
      category: 'Gestion & conformité (10%)',
      description: 'Frais administratifs et audit financier',
      amount: 21000,
    },
  ],
  totalBudget: 210000,
  humanizedMode: true,
  vaultMetricsInjected: true,
  chapters: buildInitialChaptersForProposal({
    title: 'Classes Solaires Bilingues — Fonds AFD Éducation 2027',
    funderName: 'Agence Française de Développement (AFD)',
    requestedAmount: '$210,000',
    duration: '18 Months',
    executiveSummary:
      "À la tombée de la nuit dans de nombreux collèges ruraux du Sénégal, les élèves n'ont ni lumière fiable ni accès aux outils numériques qui conditionnent leur réussite au brevet. Horizon Éducation Afrique sollicite 210 000 $ sur 18 mois auprès de l'AFD pour équiper 20 établissements ruraux en kits solaires pédagogiques et accompagner 120 enseignants.\n\nDepuis 2018, nos équipes de terrain ont connecté 64 écoles et touché 14 200 élèves, contribuant à une hausse mesurée de 38% du maintien scolaire des jeunes filles. Notre approche privilégie la proximité : chaque école désigne deux référents locaux formés à la maintenance solaire et aux ressources éducatives bilingues.",
    projectPlan: [
      {
        phaseLabel: 'Phase 1 · Mois 1–4',
        title: 'Diagnostic scolaire & co-construction',
        summary:
          'Audit énergétique de 20 collèges partenaires et validation des parcours pédagogiques bilingues avec les inspections académiques.',
      },
      {
        phaseLabel: 'Phase 2 · Mois 5–13',
        title: 'Déploiement solaire & formation',
        summary:
          'Installation de 20 classes numériques autonomes et ateliers pratiques pour 120 enseignants et 40 techniciens locaux.',
      },
      {
        phaseLabel: 'Phase 3 · Mois 14–18',
        title: 'Suivi d’impact & pérennisation',
        summary:
          'Mesure semestrielle des acquis et remise de rapports d’impact audités aux comités de gestion scolaire.',
      },
    ],
    budget: [
      {
        category: 'Kits solaires & tablettes bilingues',
        description: '20 classes autonomes équipées et installées',
        amount: 120000,
      },
      {
        category: 'Formation des enseignants',
        description: 'Ateliers pédagogiques pour 120 enseignants ruraux',
        amount: 45000,
      },
      {
        category: 'Suivi-évaluation & audit',
        description: 'Enquêtes longitudinales et maintenance préventive',
        amount: 24000,
      },
      {
        category: 'Gestion & conformité (10%)',
        description: 'Frais administratifs et audit financier',
        amount: 21000,
      },
    ],
    ngoProfile: HORIZON_PROFILE,
    language: 'fr',
  }),
  updatedAt: new Date().toISOString(),
  status: 'Draft Ready',
};

const HORIZON_AUTOFILL: AutoFillSession = {
  formUrl: 'https://portail.afd.fr/subventions/education-numerique-2027',
  portalName: 'portail.afd.fr — Portail Subventions AFD',
  connected: true,
  mappedCount: 6,
  totalFields: 6,
  lastScanned: 'Just now',
  officerPreFillReady: false,
  attachments: [
    'Statuts_ONG_Horizon_2025.pdf',
    'Budget_Previsionnel_2026_FR_EN.xlsx',
    'Rapport_Impact_Ecoles_Solaires.pdf',
  ],
  fields: [
    {
      id: 'legalName',
      label: 'Organization Name',
      required: true,
      source: 'Knowledge Vault · Profile',
      sourceKind: 'database',
      value: 'Horizon Éducation Afrique',
      type: 'text',
    },
    {
      id: 'einStatus',
      label: 'Registration / Tax Status',
      required: true,
      source: 'Statuts_ONG_Horizon_2025.pdf',
      sourceKind: 'document',
      value: 'RNA-W751204982 • ONG Reconnue d’Utilité Publique',
      type: 'text',
    },
    {
      id: 'projectTitle',
      label: 'Project Title',
      required: true,
      source: 'AI Proposal Draft',
      sourceKind: 'ai',
      value: 'Classes Solaires Bilingues — Fonds AFD Éducation 2027',
      type: 'text',
    },
    {
      id: 'requestedAmount',
      label: 'Requested Funding Amount',
      required: true,
      source: 'Budget_Previsionnel_2026_FR_EN.xlsx',
      sourceKind: 'budget',
      value: '$210,000',
      type: 'text',
    },
    {
      id: 'executiveSummary',
      label: 'Executive Summary',
      required: true,
      source: 'AI Adapted · Word Limit Met',
      sourceKind: 'ai',
      value: HORIZON_PROPOSAL.executiveSummary,
      maxWords: 200,
      type: 'textarea',
      fullWidth: true,
    },
  ],
};

// -----------------------------------------------------------------------------
// SaaS Multi-Tenant Seed Data
// -----------------------------------------------------------------------------
export const DEFAULT_SAAS_USERS: AuthUser[] = [
  {
    id: 'user-jordan',
    name: 'Jordan Davis',
    email: 'jordan@cleanwatercollective.org',
    initials: 'JD',
  },
  {
    id: 'user-amelie',
    name: 'Amélie Laurent',
    email: 'amelie@horizon-afrique.org',
    initials: 'AL',
  },
  {
    id: 'user-marcus',
    name: 'Marcus Vance',
    email: 'marcus.vance@grantadvisor.org',
    initials: 'MV',
  },
];

export const INITIAL_TENANTS: Tenant[] = [
  {
    id: 'tenant-cleanwater',
    slug: 'cleanwater-collective',
    name: 'CleanWater Collective',
    plan: 'Growth NGO',
    region: 'East Africa & North America',
    primaryLanguage: 'en',
    createdAt: '2026-01-10T09:00:00.000Z',
    usage: {
      aiGenerationsUsed: 14,
      aiGenerationsLimit: 100,
      vaultStorageUsedMb: 9.4,
      vaultStorageLimitMb: 2048,
      seatsLimit: 10,
    },
  },
  {
    id: 'tenant-horizon',
    slug: 'horizon-education-afrique',
    name: 'Horizon Éducation Afrique',
    plan: 'Enterprise Consortium',
    region: 'West Africa & Francophonie',
    primaryLanguage: 'fr',
    createdAt: '2026-03-18T11:30:00.000Z',
    usage: {
      aiGenerationsUsed: 28,
      aiGenerationsLimit: 500,
      vaultStorageUsedMb: 4.5,
      vaultStorageLimitMb: 10240,
      seatsLimit: 25,
    },
  },
];

export const INITIAL_TENANT_WORKSPACES: Record<string, TenantWorkspaceData> = {
  'tenant-cleanwater': {
    tenantId: 'tenant-cleanwater',
    ngoProfile: INITIAL_NGO_PROFILE,
    grants: INITIAL_GRANTS,
    activeProposal: INITIAL_PROPOSAL,
    savedProposals: [INITIAL_PROPOSAL],
    chatMessages: INITIAL_CHAT_MESSAGES,
    autoFillSession: INITIAL_AUTOFILL_SESSION,
    submissions: [],
    settings: INITIAL_SETTINGS,
    grantPrompt: INITIAL_GRANTS[1].rfpPrompt,
    orgProfileText: INITIAL_NGO_PROFILE.missionNarrative,
    members: [
      {
        id: 'mem-1',
        userId: 'user-jordan',
        name: 'Jordan Davis',
        email: 'jordan@cleanwatercollective.org',
        initials: 'JD',
        role: 'Grant Manager',
        status: 'Active',
        joinedAt: 'Jan 2026',
      },
      {
        id: 'mem-2',
        userId: 'user-amelie',
        name: 'Amélie Laurent',
        email: 'amelie@horizon-afrique.org',
        initials: 'AL',
        role: 'Program Director',
        status: 'Active',
        joinedAt: 'Mar 2026',
      },
      {
        id: 'mem-3',
        userId: 'user-marcus',
        name: 'Marcus Vance',
        email: 'marcus.vance@grantadvisor.org',
        initials: 'MV',
        role: 'Reviewer',
        status: 'Active',
        joinedAt: 'May 2026',
      },
    ],
  },
  'tenant-horizon': {
    tenantId: 'tenant-horizon',
    ngoProfile: HORIZON_PROFILE,
    grants: HORIZON_GRANTS,
    activeProposal: HORIZON_PROPOSAL,
    savedProposals: [HORIZON_PROPOSAL],
    chatMessages: [
      {
        id: 'hmsg-1',
        role: 'assistant',
        content:
          'Espace Horizon Éducation Afrique chargé. Vous pouvez rédiger en français, en anglais ou en édition bilingue.',
        timestamp: 'Just now',
      },
    ],
    autoFillSession: HORIZON_AUTOFILL,
    submissions: [],
    settings: {
      ...INITIAL_SETTINGS,
      defaultProposalLanguage: 'fr',
      defaultTone: 'Community Storytelling',
    },
    grantPrompt: HORIZON_GRANTS[0].rfpPrompt,
    orgProfileText: HORIZON_PROFILE.missionNarrative,
    members: [
      {
        id: 'hmem-1',
        userId: 'user-amelie',
        name: 'Amélie Laurent',
        email: 'amelie@horizon-afrique.org',
        initials: 'AL',
        role: 'Owner',
        status: 'Active',
        joinedAt: 'Mar 2026',
      },
      {
        id: 'hmem-2',
        userId: 'user-jordan',
        name: 'Jordan Davis',
        email: 'jordan@cleanwatercollective.org',
        initials: 'JD',
        role: 'Grant Manager',
        status: 'Active',
        joinedAt: 'Apr 2026',
      },
      {
        id: 'hmem-3',
        userId: 'user-marcus',
        name: 'Marcus Vance',
        email: 'marcus.vance@grantadvisor.org',
        initials: 'MV',
        role: 'Reviewer',
        status: 'Active',
        joinedAt: 'Jun 2026',
      },
    ],
  },
};

export function createBlankTenantBundle(params: {
  name: string;
  region: string;
  primaryLanguage: LanguageCode;
  plan: TenantPlan;
  owner: AuthUser;
  taxId?: string;
}): { tenant: Tenant; workspace: TenantWorkspaceData } {
  const id = `tenant-${Date.now()}`;
  const slug = params.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || id;

  const planQuotas: Record<TenantPlan, Tenant['usage']> = {
    Starter: {
      aiGenerationsUsed: 0,
      aiGenerationsLimit: 25,
      vaultStorageUsedMb: 0.2,
      vaultStorageLimitMb: 500,
      seatsLimit: 3,
    },
    'Growth NGO': {
      aiGenerationsUsed: 0,
      aiGenerationsLimit: 100,
      vaultStorageUsedMb: 0.2,
      vaultStorageLimitMb: 2048,
      seatsLimit: 10,
    },
    'Enterprise Consortium': {
      aiGenerationsUsed: 0,
      aiGenerationsLimit: 500,
      vaultStorageUsedMb: 0.2,
      vaultStorageLimitMb: 10240,
      seatsLimit: 25,
    },
  };

  const tenant: Tenant = {
    id,
    slug,
    name: params.name,
    plan: params.plan,
    region: params.region || 'Global',
    primaryLanguage: params.primaryLanguage,
    createdAt: new Date().toISOString(),
    usage: planQuotas[params.plan],
  };

  const isFr = params.primaryLanguage === 'fr';
  const mission = isFr
    ? `${params.name} œuvre dans la région ${params.region || 'internationale'} pour renforcer la résilience des communautés locales grâce à des programmes mesurables et gouvernés localement.`
    : `${params.name} operates across ${params.region || 'partner regions'} to deliver measurable, community-governed social and environmental programs.`;

  const ngoProfile: NgoProfile = {
    legalName: params.name,
    ein: params.taxId || '91-0048219',
    taxStatus: isFr ? 'ONG Enregistrée' : '501(c)(3) Nonprofit',
    ueiNumber: 'PENDING-UEI',
    foundedYear: 2022,
    operatingBudget: '$650K',
    overheadRatio: '85% program / 15% admin',
    programDirector: params.owner.name,
    directorInitials: params.owner.initials,
    directorRole: 'Owner',
    contactEmail: params.owner.email,
    phone: '+1 (555) 010-2000',
    website: `https://${slug}.org`,
    headquartersLocation: params.region || 'Global',
    missionNarrative: mission,
    documents: [],
  };

  const starterGrant: GrantOpportunity = {
    id: `grant-${id}-1`,
    title: isFr
      ? 'Subvention d’amorçage Innovation Communautaire'
      : 'Community Resilience & Capacity Starter Grant',
    funder: isFr ? 'Fondation Passerelles' : 'Civic Impact Foundation',
    categories: ['Foundation'],
    matchScore: 88,
    eligibilityStatus: 'Eligible',
    eligibilityCriteria: [
      {
        criterion: isFr ? 'Organisation à but non lucratif enregistrée' : 'Registered nonprofit entity',
        met: true,
        evidence: `${ngoProfile.legalName} (${ngoProfile.ein})`,
      },
    ],
    deadline: 'Mar 30, 2027',
    daysLeft: 110,
    amount: 75000,
    duration: '12 Months',
    summary: isFr
      ? 'Soutien aux projets pilotes de terrain avec suivi d’impact participatif.'
      : 'Seed funding for community-led field pilots and participatory monitoring.',
    rfpPrompt: isFr
      ? `Bailleur : Fondation Passerelles. Montant : 75 000 $ sur 12 mois. Programme : déploiement pilote pour ${params.name} dans la zone ${params.region}.`
      : `Funder: Civic Impact Foundation. Award: $75,000 over 12 months. Focus: Community pilot led by ${params.name} in ${params.region}.`,
    portalUrl: 'https://grants.example.org/apply/community-resilience-2027',
  };

  const starterProposal = buildProposalFromGrant(starterGrant, ngoProfile);

  const members: TenantMember[] = [
    {
      id: `mem-${Date.now()}`,
      userId: params.owner.id,
      name: params.owner.name,
      email: params.owner.email,
      initials: params.owner.initials,
      role: 'Owner',
      status: 'Active',
      joinedAt: 'Just now',
    },
  ];

  const workspace: TenantWorkspaceData = {
    tenantId: id,
    ngoProfile,
    grants: [starterGrant],
    activeProposal: starterProposal,
    savedProposals: [starterProposal],
    chatMessages: [
      {
        id: `msg-${Date.now()}`,
        role: 'assistant',
        content: isFr
          ? `Nouvel espace multi-tenant "${params.name}" prêt. Importez vos documents dans le coffre puis générez votre première proposition.`
          : `New multi-tenant workspace "${params.name}" is ready. Upload documents to your Knowledge Vault or generate your first proposal.`,
        timestamp: 'Just now',
      },
    ],
    autoFillSession: {
      ...INITIAL_AUTOFILL_SESSION,
      formUrl: starterGrant.portalUrl,
      portalName: `${starterGrant.funder} — Portal`,
      attachments: [],
      fields: [
        {
          id: 'legalName',
          label: 'Organization Legal Name',
          required: true,
          source: 'Knowledge Vault · Profile',
          sourceKind: 'database',
          value: ngoProfile.legalName,
          type: 'text',
        },
        {
          id: 'projectTitle',
          label: 'Project Title',
          required: true,
          source: 'AI Proposal Draft',
          sourceKind: 'ai',
          value: starterProposal.title,
          type: 'text',
        },
        {
          id: 'requestedAmount',
          label: 'Requested Funding Amount',
          required: true,
          source: 'AI Budget Table',
          sourceKind: 'budget',
          value: starterProposal.requestedAmount,
          type: 'text',
        },
        {
          id: 'executiveSummary',
          label: 'Executive Summary',
          required: true,
          source: 'AI Adapted · Word Limit Met',
          sourceKind: 'ai',
          value: starterProposal.executiveSummary,
          maxWords: 200,
          type: 'textarea',
          fullWidth: true,
        },
      ],
    },
    submissions: [],
    settings: {
      ...INITIAL_SETTINGS,
      defaultProposalLanguage: params.primaryLanguage,
    },
    grantPrompt: starterGrant.rfpPrompt,
    orgProfileText: ngoProfile.missionNarrative,
    members,
  };

  return { tenant, workspace };
}

export function buildProposalFromGrant(
  grant: GrantOpportunity,
  ngoProfile: NgoProfile,
): GrantProposal {
  const total = grant.amount;
  const hardware = Math.round(total * 0.56);
  const training = Math.round(total * 0.18);
  const monitoring = Math.round(total * 0.16);
  const admin = total - hardware - training - monitoring;

  const executiveSummary = `${ngoProfile.legalName} respectfully requests $${(Number(total) || 0).toLocaleString()} over ${grant.duration} from ${grant.funder} for the ${grant.title}. As a ${ngoProfile.taxStatus} organization (ID ${ngoProfile.ein}) operating on a ${ngoProfile.operatingBudget} budget with ${ngoProfile.overheadRatio}, our field teams focus on practical, locally owned results that hold up long after a grant closes.\n\nAligned with ${grant.funder}'s priorities (${grant.summary}), this initiative combines direct program delivery with community technician training and transparent quarterly outcome reporting.`;

  const projectPlan = [
    {
      phaseLabel: 'Phase 1 · Discovery & Baseline',
      title: 'Site & Community Assessment',
      summary: `Complete baseline field assessments, stakeholder MOUs, and technical specifications tailored to ${grant.title} milestones.`,
    },
    {
      phaseLabel: 'Phase 2 · Core Delivery',
      title: 'Implementation & Deployment',
      summary: `Execute primary program deliverables for ${grant.funder} with real-time telemetry and milestone tracking.`,
    },
    {
      phaseLabel: 'Phase 3 · Sustainability & M&E',
      title: 'Capacity Handover & Reporting',
      summary:
        'Certify local operators, establish community stewardship committees, and deliver audited final impact reports.',
    },
  ];

  const budget = [
    {
      category: 'Primary Program Delivery',
      description: `Core infrastructure, equipment, and field execution for ${grant.title}`,
      amount: hardware,
    },
    {
      category: 'Capacity Building & Training',
      description: 'Accredited workshops, toolkits, and local technician stipends',
      amount: training,
    },
    {
      category: 'Monitoring, Evaluation & Telemetry',
      description: 'Baseline surveys, automated reporting, and impact verification',
      amount: monitoring,
    },
    {
      category: 'Indirect & Compliance Overhead',
      description: 'Program administration, audit compliance, and reporting',
      amount: admin,
    },
  ];

  const fullText = [
    executiveSummary,
    ...(projectPlan || []).map((p) => `${p.title} ${p.summary}`),
    ...(budget || []).map((b) => `${b.category} ${b.description}`),
  ].join(' ');

  return {
    id: `prop-${grant.id}-${Date.now()}`,
    title: `${grant.title} — ${grant.funder}`,
    funderName: grant.funder,
    requestedAmount: `$${(Number(total) || 0).toLocaleString()}`,
    duration: grant.duration,
    confidenceScore: grant.matchScore,
    wordCount: fullText.trim().split(/\s+/).filter(Boolean).length,
    language: 'en',
    executiveSummary,
    projectPlan,
    budget,
    totalBudget: total,
    humanizedMode: true,
    vaultMetricsInjected: true,
    chapters: buildInitialChaptersForProposal({
      title: `${grant.title} — ${grant.funder}`,
      funderName: grant.funder,
      requestedAmount: `$${(Number(total) || 0).toLocaleString()}`,
      duration: grant.duration,
      executiveSummary,
      projectPlan,
      budget,
      ngoProfile,
      language: 'en',
    }),
    updatedAt: new Date().toISOString(),
    status: 'Draft Ready',
  };
}
