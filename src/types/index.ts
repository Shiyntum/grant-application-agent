// ============================================================================
// 1. NAVIGATION & ROUTING
// ============================================================================
export type AppRoute =
  | 'dashboard'
  | 'matchmaker'
  | 'generator'
  | 'tracker'
  | 'autofill'
  | 'database'
  | 'team'
  | 'settings'
  | 'admin';

export type LanguageCode = 'en' | 'fr';

export type ProposalLanguage = 'en' | 'fr' | 'bilingual';

export type TenantPlan = 'Starter' | 'Growth NGO' | 'Enterprise Consortium';

export type UserRole = 'Owner' | 'Grant Manager' | 'Program Director' | 'Reviewer';

export type GrantCategory = 'Foundation' | 'Government' | 'Climate' | 'Education';

// ============================================================================
// 2. MULTI-TENANCY, TEAM & WORKSPACE
// ============================================================================
export interface AuthUser {
  id: string;
  name: string;
  email: string;
  initials: string;
}

export interface TenantMember {
  id: string;
  userId?: string;
  name: string;
  email: string;
  initials: string;
  role: UserRole;
  status: 'Active' | 'Invited';
  joinedAt: string;
}

export interface TenantUsage {
  aiGenerationsUsed: number;
  aiGenerationsLimit: number;
  vaultStorageUsedMb: number;
  vaultStorageLimitMb: number;
  seatsLimit: number;
}

export interface Tenant {
  id: string;
  slug: string;
  name: string;
  plan: TenantPlan;
  region: string;
  primaryLanguage: LanguageCode;
  createdAt: string;
  usage: TenantUsage;
}

// ============================================================================
// 3. KNOWLEDGE VAULT & NGO PROFILE
// ============================================================================
export type VaultDocumentCategory =
  | 'Past Grant'
  | 'Master Budget'
  | 'Pitch Deck'
  | 'Financial Statement'
  | 'Tax & Legal';

export interface NgoDocument {
  id: string;
  name: string;
  type: 'pdf' | 'xlsx' | 'slides' | 'doc';
  category: VaultDocumentCategory;
  size: string;
  updatedAt: string;
  verified: boolean;
  summary?: string;
}

export interface NgoProfile {
  legalName: string;
  ein: string;
  taxStatus: string;
  ueiNumber: string;
  foundedYear: number;
  operatingBudget: string;
  overheadRatio: string;
  programDirector: string;
  directorInitials: string;
  directorRole: string;
  contactEmail: string;
  phone: string;
  website: string;
  headquartersLocation: string;
  missionNarrative: string;
  documents: NgoDocument[];
}

// ============================================================================
// 4. GRANT MATCHMAKER & ELIGIBILITY
// ============================================================================
export interface EligibilityCriterion {
  criterion: string;
  met: boolean;
  evidence: string;
}

export interface GrantOpportunity {
  id: string;
  title: string;
  funder: string;
  categories: GrantCategory[];
  matchScore: number;
  eligibilityStatus: 'Eligible' | 'Review Required';
  eligibilityCriteria: EligibilityCriterion[];
  deadline: string;
  daysLeft: number;
  amount: number;
  duration: string;
  summary: string;
  rfpPrompt: string;
  portalUrl: string;
  saved?: boolean;
  applied?: boolean;
}

// ============================================================================
// 5. INSTITUTIONAL SCHEMAS (ADAPTATION FUND / OECD-DAC STANDARDS)
// ============================================================================

/**
 * OECD-DAC / Adaptation Fund Strategic Results Framework (LogFrame)
 * Modeled after Adaptation Fund Direct Access Small Grants Guidelines
 */
export interface LogFrameRow {
  component: string;
  outputOrOutcome: string;
  indicator: string; // Must support sex/gender disaggregated metrics
  baseline: string;
  milestone: string; // Mid-term target
  target: string;    // Final project target
  meansOfVerification: string;
  risksAndAssumptions: string;
}

/**
 * Granular Activity-Based Budget Item (GAAP / UN Standards)
 * Covers unit costs, quantities, execution cost caps (<=9.5%), and mgmt fees (<=8.5%)
 */
export type InstitutionalBudgetCategory =
  | 'Direct Hardware & Works'
  | 'Capacity & Training'
  | 'Operations & Telemetry'
  | 'Project Execution Costs (Cap 9.5%)'
  | 'Implementing Entity Fee (Cap 8.5%)';

export interface ActivityBudgetItem {
  componentNumber: number;
  activityCode: string; // e.g., '1.1.1'
  description: string;
  budgetCategory: InstitutionalBudgetCategory | string;
  unitType: string;     // e.g., 'Systems', 'Workshops', 'Trainees', 'Months'
  unitQuantity: number;
  unitCost: number;
  totalCost: number;
}

/**
 * Time-Bound Milestone Tranche Disbursement Schedule
 */
export interface DisbursementMilestone {
  trancheNumber: number;
  triggerMilestone: string; // e.g., 'Agreement signing & inception plan'
  targetMonth: string;      // e.g., 'Month 1', 'Month 6', 'Month 12'
  percentage: number;       // e.g., 40, 40, 20
  amount: number;
}

/**
 * Environmental and Social Policy (ESP) Risk Assessment Matrix
 * Required for screening compliance, equity, human rights, and vulnerable groups
 */
export type SafeguardRiskLevel = 'Very Low' | 'Low' | 'Moderate' | 'High';
export type SafeguardImpactLevel = 'Low' | 'Medium' | 'High' | 'Very High';

export interface SafeguardRiskRow {
  domain: string; // e.g., 'Compliance with Law', 'Access & Equity', 'Gender Equality'
  assessmentFinding: string;
  riskLevel: SafeguardRiskLevel;
  potentialImpact: SafeguardImpactLevel;
  mitigationProtocol: string;
}

/**
 * Budgeted Monitoring & Evaluation (M&E) Plan
 */
export interface BudgetedMeDeliverable {
  deliverable: string;
  responsibleLead: string;
  frequency: string;
  budgetCost: number;
}

// ============================================================================
// 6. SPECIALIZED GRANT WRITING TEAM ROLES
// ============================================================================
export type SpecialistWritingRole =
  | 'Chief Proposal Strategist'
  | 'Field Needs Analyst'
  | 'Technical Program Architect'
  | 'Senior M&E Specialist'
  | 'Chief Financial Officer'
  | 'ESG & Safeguards Compliance Officer';

export interface WritingTeamMember {
  role: SpecialistWritingRole;
  assignedChapters: GrantChapterId[];
  operationalFocus: string;
  toneGuidelines: string;
}

// ============================================================================
// 7. PROPOSAL MANUSCRIPT & 6-CHAPTER STRUCTURE
// ============================================================================
export type GrantChapterId = 1 | 2 | 3 | 4 | 5 | 6;

export type GrantChapterStatus = 'pending' | 'generating' | 'compiled' | 'error';

export interface GrantChapterSubsection {
  heading: string;
  body: string;
}

export interface GrantChapter {
  chapterNumber: GrantChapterId;
  title: string;
  subtitle: string;
  targetPages: number;
  status: GrantChapterStatus;
  wordCount: number;
  summaryNarrative: string;
  subsections: GrantChapterSubsection[];
  injectedMetrics: string[];
  // Structured Institutional Datasets (never text-only sketches)
  logFrame?: LogFrameRow[];
  activityBudget?: ActivityBudgetItem[];
  disbursementSchedule?: DisbursementMilestone[];
  safeguardsMatrix?: SafeguardRiskRow[];
  budgetedMePlan?: BudgetedMeDeliverable[];
  generatedAt?: string;
}

export interface ProjectPhase {
  phaseLabel: string;
  title: string;
  summary: string;
}

export interface BudgetItem {
  category: string;
  description: string;
  amount: number;
}

export interface ProposalCritique {
  overallScore: number;
  humanVoiceScore: number;
  evidenceDepthScore: number;
  funderAlignmentScore: number;
  strengths: string[];
  gaps: string[];
  recommendedFix: string;
  evaluatedAt: string;
}

export interface GrantProposal {
  id: string;
  title: string;
  funderName: string;
  requestedAmount: string;
  duration: string;
  confidenceScore: number;
  wordCount: number;
  language?: ProposalLanguage;
  executiveSummary: string;
  projectPlan: ProjectPhase[];
  budget: BudgetItem[];
  totalBudget: number;
  chapters?: GrantChapter[];
  humanizedMode?: boolean;
  vaultMetricsInjected?: boolean;
  updatedAt: string;
  status: 'Draft Ready' | 'Submitted' | 'In Review';
  critique?: ProposalCritique;
}

// ============================================================================
// 8. CHAT, AUTOFILL & WORKSPACE SETTINGS
// ============================================================================
export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  updatedSections?: string[];
  timestamp: string;
}

export interface PortalField {
  id: string;
  label: string;
  required: boolean;
  source: string;
  sourceKind: 'database' | 'document' | 'sam' | 'ai' | 'budget';
  value: string;
  helperText?: string;
  type: 'text' | 'textarea' | 'attachments';
  maxWords?: number;
  fullWidth?: boolean;
}

export interface AutoFillSession {
  formUrl: string;
  portalName: string;
  connected: boolean;
  mappedCount: number;
  totalFields: number;
  lastScanned: string;
  fields: PortalField[];
  attachments: string[];
  officerPreFillReady?: boolean;
  submittedAt?: string;
  confirmationCode?: string;
}

export interface WorkspaceSettings {
  darkMode: boolean;
  defaultTone:
    | 'Formal Institutional'
    | 'Data-Driven Impact'
    | 'Community Storytelling'
    | 'Warm Executive Narrative';
  defaultWordLimit: number;
  defaultProposalLanguage: ProposalLanguage;
  humanizedWriterMode: boolean;
  injectVaultStatistics: boolean;
  includeIndirectOverhead: boolean;
  defaultOverheadPercent: number;
  autoSyncDatabase: boolean;
}

export interface TenantWorkspaceData {
  tenantId: string;
  ngoProfile: NgoProfile;
  grants: GrantOpportunity[];
  activeProposal: GrantProposal;
  savedProposals: GrantProposal[];
  chatMessages: ChatMessage[];
  autoFillSession: AutoFillSession;
  submissions: AutoFillSession[];
  settings: WorkspaceSettings;
  grantPrompt: string;
  orgProfileText: string;
  members: TenantMember[];
}

// ============================================================================
// 9. NEON POSTGRESQL GRANT PROGRESSION TRACKER
// ============================================================================
export type GrantStage = 'Drafting' | 'Submitted' | 'First Stage Passed' | 'Awarded' | 'Rejected';

export interface TrackedGrant {
  id: string;
  tenant_id?: string;
  funder: string;
  title: string;
  amount: number;
  deadline: string;
  stage: GrantStage;
  notes?: string;
  is_automatic?: boolean;
  updated_at?: string;
}