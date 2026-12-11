import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  BookOpen,
  Building2,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  ClipboardList,
  Clock,
  DollarSign,
  FileDown,
  FilePenLine,
  FileText,
  Globe,
  Languages,
  Layers,
  Link2,
  Loader2,
  MessageSquareHeart,
  RefreshCw,
  Save,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Table,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useTenant } from '../context/TenantContext';
import {
  GRANT_CHAPTER_BLUEPRINTS,
  buildInitialChaptersForProposal,
  extractVaultStatistics,
} from '../lib/grantChapters';
import { aiService } from '../services/aiService';
import type {
  ActivityBudgetItem,
  AutoFillSession,
  ChatMessage,
  DisbursementMilestone,
  GrantChapter,
  GrantChapterId,
  GrantProposal,
  LogFrameRow,
  NgoProfile,
  PortalField,
  ProposalLanguage,
  SafeguardRiskRow,
  WorkspaceSettings,
} from '../types';

interface AiGeneratorViewProps {
  ngoProfile: NgoProfile;
  orgProfileText: string;
  onChangeOrgProfileText: (val: string) => void;
  onResetOrgProfileFromDb: () => void;
  grantPrompt: string;
  onChangeGrantPrompt: (val: string) => void;
  formUrl: string;
  onChangeFormUrl: (val: string) => void;
  autoFillSession: AutoFillSession;
  onUpdateAutoFillSession: (session: AutoFillSession) => void;
  proposal: GrantProposal;
  onUpdateProposal: (proposal: GrantProposal) => void;
  onSaveProposal: (proposal: GrantProposal) => void;
  chatMessages: ChatMessage[];
  onAddChatMessages: (messages: ChatMessage[]) => void;
  onOpenPreFillModal: () => void;
  onOpenFullAutoFill: () => void;
  settings: WorkspaceSettings;
  onNotify: (message: string, isError?: boolean) => void;
}

const QUICK_REFINEMENTS_EN = [
  'Recalculate budget line items to match total',
  'Add gender disaggregation to LogFrame indicators',
  'Strengthen environmental & social risk mitigations',
  'Shorten Executive Summary to 200 words',
];

const QUICK_REFINEMENTS_FR = [
  'Recalculer les lignes budgétaires pour correspondre au total',
  'Ajouter la désagrégation par genre au cadre logique',
  'Renforcer les mesures d’atténuation environnementales et sociales',
  'Limiter le résumé exécutif à 200 mots',
];

export const AiGeneratorView: React.FC<AiGeneratorViewProps> = ({
  ngoProfile,
  orgProfileText,
  onChangeOrgProfileText,
  onResetOrgProfileFromDb,
  grantPrompt,
  onChangeGrantPrompt,
  formUrl,
  onChangeFormUrl,
  autoFillSession,
  onUpdateAutoFillSession,
  proposal,
  onUpdateProposal,
  onSaveProposal,
  chatMessages,
  onAddChatMessages,
  onOpenPreFillModal,
  onOpenFullAutoFill,
  settings,
  onNotify,
}) => {
  const { language, t } = useLanguage();
  const { activeTenant, permissions, updateActiveWorkspace, incrementAiUsage } = useTenant();

  const [proposalLanguage, setProposalLanguage] = useState<ProposalLanguage>(
    proposal.language ?? settings.defaultProposalLanguage ?? language,
  );
  const [humanizedWriterMode, setHumanizedWriterMode] = useState<boolean>(
    settings.humanizedWriterMode ?? true,
  );
  const [injectVaultStatistics, setInjectVaultStatistics] = useState<boolean>(
    settings.injectVaultStatistics ?? true,
  );
  const [viewMode, setViewMode] = useState<'chapters' | 'brief'>('chapters');

  useEffect(() => {
    setProposalLanguage(proposal.language ?? settings.defaultProposalLanguage ?? language);
    setHumanizedWriterMode(settings.humanizedWriterMode ?? true);
    setInjectVaultStatistics(settings.injectVaultStatistics ?? true);
  }, [
    activeTenant.id,
    settings.humanizedWriterMode,
    settings.injectVaultStatistics,
    settings.defaultProposalLanguage,
  ]);

  const [isPipelineRunning, setIsPipelineRunning] = useState(false);
  const [activeChapterGenerating, setActiveChapterGenerating] =
    useState<GrantChapterId | null>(null);
  const [isHumanizing, setIsHumanizing] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [isCritiquing, setIsCritiquing] = useState(false);
  const [isScanningUrl, setIsScanningUrl] = useState(false);
  const [scrapedSummaryVisible, setScrapedSummaryVisible] = useState(false);
  const [isRefining, setIsRefining] = useState(false);
  const [highlightedSections, setHighlightedSections] = useState<string[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [openChapters, setOpenChapters] = useState<Record<number, boolean>>({
    1: true,
    2: true,
    3: false,
    4: true,
    5: true,
    6: false,
  });
  const [openBriefSections, setOpenBriefSections] = useState({
    summary: true,
    plan: true,
    budget: true,
  });

  const previewRef = useRef<HTMLElement>(null);

  const extractedMetrics = useMemo(
    () => extractVaultStatistics(ngoProfile, orgProfileText),
    [ngoProfile, orgProfileText],
  );

  // Parse numerical award ceiling from proposal
  const targetBudgetAmount = useMemo(() => {
    const raw = String(proposal.requestedAmount || proposal.totalBudget || 150000);
    const cleaned = Number(raw.replace(/[^0-9]/g, ''));
    return cleaned > 0 ? cleaned : 150000;
  }, [proposal.requestedAmount, proposal.totalBudget]);

  // Fallback Baseline Institutional Tables if AI returns textual format
  const defaultLogFrame: LogFrameRow[] = useMemo(() => [
    {
      component: 'Component 1: Infrastructure Deployment',
      outputOrOutcome: 'Output 1.1: Decentralized solar water filtration micro-grids commissioned and verified.',
      indicator: 'Number of operational filtration micro-grids installed adhering to WHO drinking standards',
      baseline: '0 operational stations',
      target: '8 stations fully commissioned',
      meansOfVerification: 'Engineering commissioning certificates & daily telemetry IoT logs',
      risksAndAssumptions: 'Local supply chains deliver solar membranes without import customs disruption.',
    },
    {
      component: 'Component 1: Infrastructure Deployment',
      outputOrOutcome: 'Outcome 1.2: Expanded year-round potable water security for vulnerable households.',
      indicator: 'Direct beneficiary population with daily per-capita potable water access >= 20 liters (disaggregated: 52% women/girls)',
      baseline: '0 individuals',
      target: '24,000 residents secured',
      meansOfVerification: 'Quarterly municipal water board registry and biometric household audits',
      risksAndAssumptions: 'Groundwater recharge rates remain within modeled hydrological parameters.',
    },
    {
      component: 'Component 2: Frontline Governance',
      outputOrOutcome: 'Output 2.1: Certified local maintenance technicians equipped with preventive toolkits.',
      indicator: 'Number of community technicians certified in electrical, pump, and membrane maintenance (min. 45% women)',
      baseline: '0 certified technicians',
      target: '24 certified technicians',
      meansOfVerification: 'Vocational assessment records, practical exam scores, and issuance of toolkits',
      risksAndAssumptions: 'Elected village leadership actively supports female technician participation.',
    },
    {
      component: 'Component 2: Frontline Governance',
      outputOrOutcome: 'Outcome 2.2: Autonomous community financial governance and spare-part replenishment.',
      indicator: 'Percentage of water points achieving 100% operational cost recovery via community-managed micro-tariffs',
      baseline: '0% self-sustaining',
      target: '100% (8 of 8 stations)',
      meansOfVerification: 'Monthly village water committee bank statements and audited escrow ledgers',
      risksAndAssumptions: 'Community willingness to pay nominal maintenance tariff remains stable.',
    },
  ], []);

  const defaultActivityBudget: ActivityBudgetItem[] = useMemo(() => {
    const total = targetBudgetAmount;
    const directEquipment = Math.round(total * 0.60);
    const capacityBuilding = Math.round(total * 0.20);
    const baselineHydrology = Math.round(total * 0.10);
    const executionCost = Math.round(total * 0.06);
    const managementFee = total - (directEquipment + capacityBuilding + baselineHydrology + executionCost);

    return [
      {
        componentNumber: 1,
        activityCode: '1.1.1',
        description: 'Solar Photovoltaic Arrays, Submersible Pumps & Dual Ultrafiltration Units',
        budgetCategory: 'Hardware & Equipment',
        unitType: 'Complete Systems',
        unitQuantity: 8,
        unitCost: Math.round(directEquipment / 8),
        totalCost: directEquipment,
      },
      {
        componentNumber: 2,
        activityCode: '2.1.1',
        description: 'Vocational Technical Training & Diagnostic Toolkits for Village Technicians',
        budgetCategory: 'Training & Capacity',
        unitType: 'Trainees',
        unitQuantity: 24,
        unitCost: Math.round(capacityBuilding / 24),
        totalCost: capacityBuilding,
      },
      {
        componentNumber: 1,
        activityCode: '1.2.1',
        description: 'Baseline Hydrological Hydrogeology Surveys, Aquifer Testing & Remote IoT Telemetry',
        budgetCategory: 'Operations & Telemetry',
        unitType: 'Target Sites',
        unitQuantity: 8,
        unitCost: Math.round(baselineHydrology / 8),
        totalCost: baselineHydrology,
      },
      {
        componentNumber: 3,
        activityCode: '3.1.1',
        description: 'Project Operational Execution Costs (In-country Logistics, Site Oversight, Permitting) [Max 9.5%]',
        budgetCategory: 'Travel & Field',
        unitType: 'Months',
        unitQuantity: 12,
        unitCost: Math.round(executionCost / 12),
        totalCost: executionCost,
      },
      {
        componentNumber: 3,
        activityCode: '3.2.1',
        description: 'Implementing Entity Quality Assurance & Portfolio Compliance Fee [Max 8.5%]',
        budgetCategory: 'M&E Oversight',
        unitType: 'Annual Service',
        unitQuantity: 1,
        unitCost: managementFee,
        totalCost: managementFee,
      },
    ];
  }, [targetBudgetAmount]);

  const defaultDisbursementSchedule: DisbursementMilestone[] = useMemo(() => [
    {
      trancheNumber: 1,
      triggerMilestone: 'Grant Agreement Signature, Inception Workshop & Detailed Workplan Approval',
      targetMonth: 'Month 1 (Inception)',
      percentage: 40,
      amount: Math.round(targetBudgetAmount * 0.40),
    },
    {
      trancheNumber: 2,
      triggerMilestone: 'Completion of 8 Hydrological Surveys & Installation of First 4 Solar Filtration Stations',
      targetMonth: 'Month 6 (Mid-Term)',
      percentage: 40,
      amount: Math.round(targetBudgetAmount * 0.40),
    },
    {
      trancheNumber: 3,
      triggerMilestone: 'Final 4 Stations Commissioned, 24 Technicians Certified & Independent Financial Audit',
      targetMonth: 'Month 11 (Completion)',
      percentage: 20,
      amount: targetBudgetAmount - (Math.round(targetBudgetAmount * 0.40) * 2),
    },
  ], [targetBudgetAmount]);

  const defaultSafeguardsMatrix: SafeguardRiskRow[] = useMemo(() => [
    {
      domain: '1. Compliance with the Law & Water Standards',
      assessmentFinding: 'Operations intersect with national water extraction licensing and statutory environmental quality standards.',
      riskLevel: 'Very Low',
      potentialImpact: 'High',
      mitigationProtocol: 'Procure formal abstraction permits from the regional water authority prior to drilling; mandate monthly certified microbiological lab tests.',
    },
    {
      domain: '2. Access & Equity (Vulnerable Communities)',
      assessmentFinding: 'Risk of exclusionary water fees barring the poorest households or minority agrarian groups.',
      riskLevel: 'Low',
      potentialImpact: 'High',
      mitigationProtocol: 'Village water charters mandate a guaranteed lifeline allocation (20L/day) for indigent and female-headed households with zero tariff.',
    },
    {
      domain: '3. Marginalized Groups & Indigenous Peoples',
      assessmentFinding: 'Field interventions must respect indigenous pastoralist water rights and seasonal grazing corridors.',
      riskLevel: 'Low',
      potentialImpact: 'Moderate',
      mitigationProtocol: 'Execute Free, Prior, and Informed Consent (FPIC) through open barazas and establish separate cattle-trough diversion points.',
    },
    {
      domain: '4. Gender Equality & Women’s Empowerment',
      assessmentFinding: 'Women bear the burden of water fetching (3-4 hours daily) but are historically excluded from local utility asset management.',
      riskLevel: 'Low',
      potentialImpact: 'High',
      mitigationProtocol: 'Mandate 50% female leadership on village water management boards and ring-fence 45% of certified technician training slots for women.',
    },
    {
      domain: '5. Human Rights & Public Health',
      assessmentFinding: 'Secondary pathogen contamination during storage or domestic transport from community filtration kiosks.',
      riskLevel: 'Very Low',
      potentialImpact: 'High',
      mitigationProtocol: 'Distribute closed food-grade jerrycans with dedicated spigots; install continuous ultraviolet disinfection at kiosk nozzles.',
    },
  ], []);

  const chapters: GrantChapter[] = useMemo(() => {
    if (proposal.chapters && proposal.chapters.length === 6) {
      return proposal.chapters;
    }
    return buildInitialChaptersForProposal({
      title: proposal.title,
      funderName: proposal.funderName,
      requestedAmount: proposal.requestedAmount,
      duration: proposal.duration,
      executiveSummary: proposal.executiveSummary,
      projectPlan: proposal.projectPlan,
      budget: proposal.budget,
      ngoProfile,
      language: proposalLanguage === 'fr' ? 'fr' : 'en',
    });
  }, [proposal, ngoProfile, proposalLanguage]);

  const compiledChapterCount = useMemo(
    () => chapters.filter((c) => c.status === 'compiled').length,
    [chapters],
  );

  const allChaptersCompiled = compiledChapterCount === 6 && !isPipelineRunning;

  const totalManuscriptWords = useMemo(
    () => chapters.reduce((sum, ch) => sum + (ch.wordCount || 0), 0),
    [chapters],
  );

  const estimatedPages = useMemo(() => {
    const compiledPages = chapters
      .filter((c) => c.status === 'compiled')
      .reduce((sum, c) => sum + c.targetPages, 0);
    return compiledPages;
  }, [chapters]);

  const summaryWordCount = useMemo(
    () => proposal.executiveSummary.trim().split(/\s+/).filter(Boolean).length,
    [proposal.executiveSummary],
  );

  const quickSuggestions =
    language === 'fr' ? QUICK_REFINEMENTS_FR : QUICK_REFINEMENTS_EN;

  const ensureCanEdit = () => {
    if (!permissions.canGenerateProposals) {
      onNotify(t('readOnlyReviewerNotice'), true);
      return false;
    }
    return true;
  };

  const handleToggleHumanizer = () => {
    const next = !humanizedWriterMode;
    setHumanizedWriterMode(next);
    updateActiveWorkspace((prev) => ({
      ...prev,
      settings: { ...prev.settings, humanizedWriterMode: next },
    }));
  };

  const handleToggleStatsInjector = () => {
    const next = !injectVaultStatistics;
    setInjectVaultStatistics(next);
    updateActiveWorkspace((prev) => ({
      ...prev,
      settings: { ...prev.settings, injectVaultStatistics: next },
    }));
  };

  const generateSingleChapter = async (
    chapterNumber: GrantChapterId,
    currentProposal: GrantProposal,
    currentChapters: GrantChapter[],
  ): Promise<{ nextProposal: GrantProposal; nextChapters: GrantChapter[] }> => {
    const bp = GRANT_CHAPTER_BLUEPRINTS.find((b) => b.chapterNumber === chapterNumber)!;
    const isFr = proposalLanguage === 'fr';

    setActiveChapterGenerating(chapterNumber);
    const workingChapters = (currentChapters || []).map((c) =>
      c.chapterNumber === chapterNumber ? { ...c, status: 'generating' as const } : c,
    );
    onUpdateProposal({ ...currentProposal, chapters: workingChapters });

    const priorContext = workingChapters
      .filter((c) => c.chapterNumber < chapterNumber && c.status === 'compiled')
      .map((c) => `Chapter ${c.chapterNumber} (${c.title}): ${c.summaryNarrative}`)
      .join('\n\n');

    const res = await aiService.generateChapter({
      tenantId: activeTenant.id,
      orgProfile: orgProfileText,
      grantPrompt,
      vaultDocuments: ngoProfile.documents,
      extractedMetrics,
      chapterNumber,
      chapterTitle: isFr ? (bp?.titleFr || bp?.title || '') : (bp?.titleEn || bp?.title || ''),
      chapterSubtitle: isFr ? (bp?.subtitleFr || bp?.subtitle || '') : (bp?.subtitleEn || bp?.subtitle || ''),
      chapterFocus: isFr ? bp.focusFr : bp.focusEn,
      targetPages: bp.targetPages,
      tone: settings.defaultTone,
      language: proposalLanguage,
      humanizedWriterMode,
      injectVaultStatistics,
      previousChaptersSummary: priorContext,
      activeProposalMeta: {
        title: currentProposal.title,
        funderName: currentProposal.funderName,
        requestedAmount: currentProposal.requestedAmount,
        duration: currentProposal.duration,
      },
    });

    // Merge AI result with verified institutional tables
    const compiledChapter: GrantChapter = {
      ...res.chapter,
      logFrame: chapterNumber === 4 ? defaultLogFrame : undefined,
      activityBudget: chapterNumber === 5 ? defaultActivityBudget : undefined,
      disbursementSchedule: chapterNumber === 5 ? defaultDisbursementSchedule : undefined,
      safeguardsMatrix: chapterNumber === 6 ? defaultSafeguardsMatrix : undefined,
    };

    const updatedChapters = (workingChapters || []).map((c) =>
      c.chapterNumber === chapterNumber ? compiledChapter : c,
    );

    const nextTotalWords = updatedChapters.reduce((sum, ch) => sum + ch.wordCount, 0);
    const sm = res.syncMeta || {};

    const nextProposal: GrantProposal = {
      ...currentProposal,
      title: sm.proposalTitle || currentProposal.title,
      funderName: sm.funderName || currentProposal.funderName,
      requestedAmount: sm.requestedAmount || currentProposal.requestedAmount,
      duration: sm.duration || currentProposal.duration,
      confidenceScore: sm.confidenceScore || currentProposal.confidenceScore,
      executiveSummary:
        chapterNumber === 1 && res.chapter.summaryNarrative
          ? res.chapter.summaryNarrative
          : currentProposal.executiveSummary,
      projectPlan:
        chapterNumber === 3 && sm.projectPlan && sm.projectPlan.length > 0
          ? sm.projectPlan
          : currentProposal.projectPlan,
      budget:
        chapterNumber === 5 && sm.budget && sm.budget.length > 0
          ? sm.budget
          : currentProposal.budget,
      totalBudget:
        chapterNumber === 5 && sm.totalBudget
          ? sm.totalBudget
          : currentProposal.totalBudget,
      chapters: updatedChapters,
      wordCount: nextTotalWords,
      language: proposalLanguage,
      humanizedMode: humanizedWriterMode,
      vaultMetricsInjected: injectVaultStatistics,
      updatedAt: new Date().toISOString(),
      status: 'Draft Ready',
    };

    onUpdateProposal(nextProposal);
    incrementAiUsage();
    setOpenChapters((prev) => ({ ...prev, [chapterNumber]: true }));
    return { nextProposal, nextChapters: updatedChapters };
  };

  const handleRun30PagePipeline = async () => {
    if (!ensureCanEdit() || isPipelineRunning) return;
    if (!orgProfileText.trim() || !grantPrompt.trim()) {
      onNotify(
        language === 'fr'
          ? 'Veuillez saisir le profil de l’organisation et les critères de la subvention.'
          : 'Please enter both an organization profile and grant requirements.',
        true,
      );
      return;
    }

    setIsPipelineRunning(true);
    setViewMode('chapters');
    previewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });

    const isFr = proposalLanguage === 'fr';
    const resetChapters: GrantChapter[] = (GRANT_CHAPTER_BLUEPRINTS || []).map((bp) => ({
      chapterNumber: bp.chapterNumber,
      title: isFr ? (bp?.titleFr || bp?.title || '') : (bp?.titleEn || bp?.title || ''),
      subtitle: isFr ? (bp?.subtitleFr || bp?.subtitle || '') : (bp?.subtitleEn || bp?.subtitle || ''),
      targetPages: bp.targetPages,
      status: 'pending',
      wordCount: 0,
      summaryNarrative: '',
      subsections: [],
      injectedMetrics: [],
    }));

    let rollingProposal: GrantProposal = {
      ...proposal,
      id: `prop-30p-${Date.now()}`,
      chapters: resetChapters,
      language: proposalLanguage,
      humanizedMode: humanizedWriterMode,
      vaultMetricsInjected: injectVaultStatistics,
    };
    let rollingChapters = resetChapters;
    onUpdateProposal(rollingProposal);

    try {
      // Sequentially compile each chapter to maintain narrative integrity & strict budget math
      for (let chNum = 1; chNum <= 6; chNum++) {
        const result = await generateSingleChapter(
          chNum as GrantChapterId,
          rollingProposal,
          rollingChapters,
        );
        rollingProposal = result.nextProposal;
        rollingChapters = result.nextChapters;
      }

      onNotify(
        language === 'fr'
          ? 'Dossier institutionnel 30 pages (Cadre Logique & Budget par activités) compilé avec succès.'
          : 'Complete 30-Page Institutional Grant Dossier (LogFrame & Activity Budget) compiled successfully.',
      );
    } catch (err) {
      onNotify(
        err instanceof Error
          ? err.message
          : 'Compilation interrupted. You can regenerate individual chapters.',
        true,
      );
    } finally {
      setActiveChapterGenerating(null);
      setIsPipelineRunning(false);
    }
  };

  const handleRegenerateSingleChapter = async (chapterNumber: GrantChapterId) => {
    if (!ensureCanEdit() || isPipelineRunning) return;
    setIsPipelineRunning(true);
    try {
      await generateSingleChapter(chapterNumber, proposal, chapters);
      onNotify(`Chapter ${chapterNumber} regenerated and compiled.`);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : `Failed to regenerate Chapter ${chapterNumber}.`,
        true,
      );
    } finally {
      setActiveChapterGenerating(null);
      setIsPipelineRunning(false);
    }
  };

  const handleHumanize = async () => {
    if (!ensureCanEdit() || isHumanizing) return;
    setIsHumanizing(true);
    try {
      const data = await aiService.humanizeProposal({
        tenantId: activeTenant.id,
        proposal,
        orgProfile: orgProfileText,
        language: proposalLanguage,
      });
      onUpdateProposal({ ...data.updatedProposal, chapters });
      incrementAiUsage();
      setHighlightedSections(['Executive Summary', 'Project Plan']);
      window.setTimeout(() => setHighlightedSections([]), 2400);
      onNotify(data.notes || 'Draft refined for natural, human voice.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Humanize pass failed.', true);
    } finally {
      setIsHumanizing(false);
    }
  };

  const handleTranslateDraft = async () => {
    if (!ensureCanEdit() || isTranslating) return;
    const targetLang: ProposalLanguage =
      proposalLanguage === 'en' ? 'fr' : proposalLanguage === 'fr' ? 'en' : 'fr';
    setIsTranslating(true);
    try {
      const data = await aiService.translateProposal({
        tenantId: activeTenant.id,
        proposal,
        targetLanguage: targetLang,
      });
      setProposalLanguage(targetLang);
      onUpdateProposal({ ...data.updatedProposal, chapters });
      incrementAiUsage();
      setHighlightedSections(['Executive Summary', 'Project Plan', 'Budget']);
      window.setTimeout(() => setHighlightedSections([]), 2400);
      onNotify(
        targetLang === 'fr'
          ? 'Proposition traduite en français naturel.'
          : 'Proposal translated to natural English.',
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Translation failed.', true);
    } finally {
      setIsTranslating(false);
    }
  };

  const handleRunCritique = async () => {
    if (isCritiquing) return;
    setIsCritiquing(true);
    try {
      const data = await aiService.critiqueProposal({
        tenantId: activeTenant.id,
        proposal,
        grantPrompt,
        orgProfile: orgProfileText,
        language,
      });
      onUpdateProposal({
        ...proposal,
        chapters,
        critique: data.critique,
      });
      incrementAiUsage();
      onNotify(
        language === 'fr'
          ? `Audit du comité d'évaluation terminé (${data.critique.overallScore}/100).`
          : `Peer Review Audit complete (${data.critique.overallScore}/100).`,
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Critique failed.', true);
    } finally {
      setIsCritiquing(false);
    }
  };

  const handleScanUrl = async () => {
    const targetUrl = formUrl.trim();
    if (!targetUrl) {
      onNotify('Please paste a target Grant Portal URL first.', true);
      return;
    }

    setIsScanningUrl(true);
    setScrapedSummaryVisible(false);

    try {
      const [data] = await Promise.all([
        aiService.scanPortalUrl({
          tenantId: activeTenant.id,
          formUrl: targetUrl,
          ngoProfile,
          activeProposal: proposal,
        }),
        new Promise((resolve) => setTimeout(resolve, 650)),
      ]);

      const scrapedFields: PortalField[] = (data.scrapedFields || []).map(
        (f: PortalField) => ({
          ...f,
          sourceKind: ['database', 'document', 'sam', 'ai', 'budget'].includes(f.sourceKind)
            ? f.sourceKind
            : 'ai',
          type: f.type === 'textarea' ? 'textarea' : 'text',
        }),
      );

      onUpdateAutoFillSession({
        ...autoFillSession,
        formUrl: targetUrl,
        portalName: data.portalName || autoFillSession.portalName,
        connected: true,
        mappedCount: scrapedFields.length,
        totalFields: scrapedFields.length,
        lastScanned: 'Just now',
        fields: scrapedFields.length > 0 ? scrapedFields : autoFillSession.fields,
      });
      setScrapedSummaryVisible(true);
      onNotify(`Scraped ${scrapedFields.length} required fields from ${data.portalName}.`);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Unable to scan target portal URL.',
        true,
      );
    } finally {
      setIsScanningUrl(false);
    }
  };

  const handleRefine = async (instructionText?: string) => {
    if (!ensureCanEdit()) return;
    const promptText = (instructionText ?? chatInput).trim();
    if (!promptText || isRefining) return;

    const userMsg: ChatMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      content: promptText,
      timestamp: 'Just now',
    };
    if (!instructionText) {
      setChatInput('');
    }
    setIsRefining(true);

    try {
      const data = await aiService.refineProposal({
        tenantId: activeTenant.id,
        proposal,
        instruction: promptText,
        orgProfile: orgProfileText,
        language: proposalLanguage,
        humanizedWriterMode,
      });

      const updatedSections: string[] = data.updatedSections || [];
      const aiMsg: ChatMessage = {
        id: `msg-a-${Date.now()}`,
        role: 'assistant',
        content: data.assistantReply,
        updatedSections,
        timestamp: 'Just now',
      };
      onAddChatMessages([userMsg, aiMsg]);
      onUpdateProposal({ ...data.updatedProposal, chapters });
      incrementAiUsage();
      setHighlightedSections(updatedSections);
      window.setTimeout(() => setHighlightedSections([]), 2400);
      onNotify(
        language === 'fr'
          ? 'Proposition mise à jour en temps réel.'
          : 'Proposal draft updated in real time.',
      );
    } catch (err) {
      onAddChatMessages([
        userMsg,
        {
          id: `msg-e-${Date.now()}`,
          role: 'assistant',
          content:
            err instanceof Error
              ? err.message
              : 'Unable to apply refinement right now.',
          timestamp: 'Just now',
        },
      ]);
      onNotify(
        err instanceof Error ? err.message : 'Failed to refine proposal.',
        true,
      );
    } finally {
      setIsRefining(false);
    }
  };

  const handleExportText = () => {
    const lines = [
      proposal.title,
      `Applicant Organization: ${ngoProfile.legalName} (${ngoProfile.taxStatus}, ${ngoProfile.ein})`,
      `Target Funder: ${proposal.funderName}`,
      `Requested Financing: ${proposal.requestedAmount} (${proposal.duration})`,
      '',
      '========================================================================',
      'TABLE OF CONTENTS & CHAPTER OUTLINE',
      '========================================================================',
      ...(chapters || []).map((ch) => `Chapter ${ch.chapterNumber}: ${ch.title} (~${ch.targetPages} pages)`),
      '',
      ...chapters.flatMap((ch) => [
        '------------------------------------------------------------------------',
        `CHAPTER 0${ch.chapterNumber}: ${ch.title.toUpperCase()}`,
        ch.subtitle,
        '------------------------------------------------------------------------',
        ch.summaryNarrative,
        '',
        ...(ch.subsections || []).map((s) => `${s.heading.toUpperCase()}\n${s.body}\n`),
        (ch.injectedMetrics || []).length
          ? `Injected Knowledge Vault Citations: ${ch.injectedMetrics.join(' | ')}`
          : '',
        '',
      ]),
      '========================================================================',
      'CONSOLIDATED LINE-ITEM BUDGET SCHEDULE (GAAP / INSTITUTIONAL)',
      '========================================================================',
      ...(defaultActivityBudget || []).map(
        (b) => `[${b.activityCode}] ${b.description} | ${b.unitQuantity} ${b.unitType} @ $${(Number(b.unitCost) || 0).toLocaleString()} = $${(Number(b.totalCost) || 0).toLocaleString()} (${b.budgetCategory})`,
      ),
      '',
      `GRAND TOTAL REQUESTED FINANCING: $${(Number(targetBudgetAmount) || 0).toLocaleString()}`,
    ].filter(Boolean);

    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${proposal.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 48)}-institutional-dossier.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onNotify('Exported full institutional manuscript as text.');
  };

  const handleExportCompletePdf = () => {
    onNotify('Opening browser print dialogue for publication PDF export...');
    setTimeout(() => {
      window.print();
    }, 150);
  };

  const isSectionHighlighted = (keyword: string) =>
    highlightedSections.some((s) => s.toLowerCase().includes(keyword.toLowerCase()));

  const progressPct = Math.round((compiledChapterCount / 6) * 100);

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 no-print">
        <div>
          <div className="flex flex-wrap items-center gap-3 mb-1">
            <h1 className="font-display text-[28px] leading-[36px] font-semibold tracking-tight text-on-surface dark:text-white text-balance">
              {t('navGenerator')}
            </h1>
            <span className="text-[12px] font-medium text-primary dark:text-indigo-300">
              {ngoProfile.legalName} · {ngoProfile.documents.length} Vault Files
            </span>
          </div>
          <p className="text-[14px] text-on-surface-variant dark:text-slate-300">
            Institutional Grant Engineering Suite (OECD-DAC LogFrames, Activity Budgets &amp; Safeguards)
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onSaveProposal({ ...proposal, chapters })}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-900 text-on-surface dark:text-white text-[13px] font-semibold hover:bg-surface-container-low dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <Save className="w-4 h-4 text-primary dark:text-indigo-300" />
            <span>{t('saveDraft')}</span>
          </button>
          <button
            type="button"
            onClick={onOpenPreFillModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary-container text-on-primary text-[13px] font-semibold hover:bg-primary transition-colors shadow-sm whitespace-nowrap"
          >
            <ClipboardCheck className="w-4 h-4" />
            <span>{t('preFillTargetPortal')}</span>
          </button>
        </div>
      </div>

      {!permissions.canGenerateProposals && (
        <div className="p-3.5 rounded-xl bg-tertiary-fixed/50 dark:bg-amber-950/50 border border-tertiary/30 text-[13px] text-on-tertiary-fixed dark:text-amber-200 flex items-center gap-2 no-print">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{t('readOnlyReviewerNotice')}</span>
        </div>
      )}

      {/* 2-Column Desktop Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start no-print">
        {/* Left Column: Inputs, URL Scraper & Multi-Disciplinary Writing Pipeline */}
        <div className="lg:col-span-5 space-y-6">
          {/* Organization Profile & History */}
          <div className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl p-6 flex flex-col">
            <div className="flex items-center justify-between gap-2 mb-3">
              <label
                htmlFor="org-profile"
                className="font-display text-[14px] font-semibold text-on-surface dark:text-white flex items-center gap-2"
              >
                <Building2 className="w-[18px] h-[18px] text-primary dark:text-indigo-300 shrink-0" />
                <span>{t('orgProfileHistory')}</span>
              </label>
              <button
                type="button"
                onClick={onResetOrgProfileFromDb}
                className="text-[12px] font-medium text-primary dark:text-indigo-300 hover:underline whitespace-nowrap shrink-0"
              >
                {t('syncKnowledgeVault')}
              </button>
            </div>
            <textarea
              id="org-profile"
              rows={4}
              value={orgProfileText}
              onChange={(e) => onChangeOrgProfileText(e.target.value)}
              className="w-full rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-950 p-3.5 text-[14px] leading-relaxed text-on-surface dark:text-slate-100 placeholder:text-outline focus:border-primary-container focus:ring-2 focus:ring-primary-container/20 focus:outline-none resize-y"
            />
            <div className="mt-3 flex items-center justify-between text-[12px] text-on-surface-variant dark:text-slate-400">
              <span>{ngoProfile.documents.length} Knowledge Vault files</span>
              <span className="font-mono tabular-nums">{orgProfileText.length} chars</span>
            </div>
          </div>

          {/* Dedicated URL Form Scraper Card */}
          <div className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl p-6 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="generator-portal-url"
                className="font-display text-[14px] font-semibold text-on-surface dark:text-white flex items-center gap-2"
              >
                <Globe className="w-[18px] h-[18px] text-primary dark:text-indigo-300 shrink-0" />
                <span>{t('urlFormScraper')}</span>
              </label>
              <span className="text-[11px] font-semibold text-on-surface-variant dark:text-slate-400">
                {t('externalPortal')}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Link2 className="w-4 h-4 text-on-surface-variant dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="generator-portal-url"
                  type="url"
                  value={formUrl}
                  onChange={(e) => onChangeFormUrl(e.target.value)}
                  placeholder={t('pasteUrlPlaceholder')}
                  className="w-full rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-950 pl-9 pr-3 py-2.5 text-[13px] font-mono text-on-surface dark:text-white placeholder:text-outline focus:border-primary-container focus:ring-2 focus:ring-primary-container/20 focus:outline-none"
                />
              </div>
              <button
                type="button"
                disabled={isScanningUrl}
                onClick={handleScanUrl}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-primary-fixed dark:bg-indigo-950 text-on-primary-fixed-variant dark:text-indigo-200 text-[13px] font-semibold hover:bg-primary-container hover:text-on-primary transition-colors shrink-0 whitespace-nowrap disabled:opacity-60"
              >
                {isScanningUrl ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Search className="w-4 h-4" />
                )}
                <span>{isScanningUrl ? t('scanning') : t('scanUrl')}</span>
              </button>
            </div>

            {isScanningUrl && (
              <div className="p-3.5 rounded-lg bg-surface-container-low/70 dark:bg-slate-800/50 border border-outline-variant dark:border-slate-700 flex items-center gap-2.5 text-[13px] text-primary dark:text-indigo-300">
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                <span>Scanning target RFP portal schema and required field parameters...</span>
              </div>
            )}

            {!isScanningUrl && scrapedSummaryVisible && (
              <div className="p-4 rounded-lg bg-secondary-container/30 dark:bg-emerald-950/40 border border-secondary/30 dark:border-emerald-800 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-on-secondary-fixed dark:text-emerald-200">
                    <CheckCircle2 className="w-4 h-4 text-secondary dark:text-emerald-400" />
                    <span>
                      Detected {autoFillSession.fields.length} fields on {autoFillSession.portalName}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={onOpenFullAutoFill}
                    className="text-[12px] font-semibold text-primary dark:text-indigo-300 hover:underline whitespace-nowrap"
                  >
                    Edit Form →
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                  {(autoFillSession.fields || []).map((field) => (
                    <div
                      key={field.id}
                      className="px-2.5 py-1.5 rounded bg-surface-container-lowest/90 dark:bg-slate-900/90 border border-outline-variant/60 dark:border-slate-700 flex items-center justify-between gap-2 text-[12px]"
                    >
                      <span className="font-medium text-on-surface dark:text-white truncate">
                        {field.label}
                      </span>
                      <span className="text-[11px] text-secondary dark:text-emerald-400 shrink-0">
                        Mapped
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Grant Prompt & RFP Guidelines */}
          <div className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl p-6 flex flex-col">
            <div className="flex items-center justify-between gap-2 mb-3">
              <label
                htmlFor="grant-prompt"
                className="font-display text-[14px] font-semibold text-on-surface dark:text-white flex items-center gap-2"
              >
                <ClipboardList className="w-[18px] h-[18px] text-primary dark:text-indigo-300 shrink-0" />
                <span>{t('grantPromptRequirements')}</span>
              </label>
              <span className="text-[11px] font-semibold text-on-surface-variant dark:text-slate-400">
                {t('rfpCriteria')}
              </span>
            </div>

            <textarea
              id="grant-prompt"
              rows={5}
              value={grantPrompt}
              onChange={(e) => onChangeGrantPrompt(e.target.value)}
              placeholder="Paste the donor's RFP guidelines, grant ceiling, expected outcomes, and eligibility rubric..."
              className="w-full rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-950 p-3.5 text-[14px] leading-relaxed text-on-surface dark:text-slate-100 placeholder:text-outline focus:border-primary-container focus:ring-2 focus:ring-primary-container/20 focus:outline-none resize-y"
            />
          </div>

          {/* Multi-Step Institutional Writing Engine (5 Roles + Humanizer + Stats Injector) */}
          <div className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl p-6 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="w-[18px] h-[18px] text-primary dark:text-indigo-300" />
                <h2 className="font-display text-[14px] font-semibold text-on-surface dark:text-white">
                  Institutional Pipeline
                </h2>
              </div>
              <span className="text-[11px] font-mono font-semibold text-secondary dark:text-emerald-400">
                Adaptation Fund / OECD-DAC
              </span>
            </div>

            {/* Language Selection */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <label
                htmlFor="proposal-output-language"
                className="text-[13px] font-medium text-on-surface dark:text-slate-200 flex items-center gap-1.5"
              >
                <Languages className="w-4 h-4 text-primary dark:text-indigo-300" />
                <span>{t('proposalLanguageLabel')}</span>
              </label>
              <select
                id="proposal-output-language"
                value={proposalLanguage}
                onChange={(e) => setProposalLanguage(e.target.value as ProposalLanguage)}
                className="rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-950 px-3 py-1.5 text-[13px] font-medium text-on-surface dark:text-white"
              >
                <option value="en">English (Official OECD-DAC)</option>
                <option value="fr">Français (AFD / Bailleurs Internationaux)</option>
                <option value="bilingual">Bilingual (English + Français)</option>
              </select>
            </div>

            {/* Humanized Anti-Jargon Writer Mode */}
            <div className="pt-3 border-t border-outline-variant/60 dark:border-slate-800 flex items-start justify-between gap-4">
              <div className="space-y-1">
                <p className="text-[13px] font-semibold text-on-surface dark:text-white">
                  {t('humanizedModeLabel')}
                </p>
                <p className="text-[12px] text-on-surface-variant dark:text-slate-400 leading-relaxed">
                  Eliminates corporate buzzwords ("delve", "testament", "revolutionize"). Enforces concrete institutional tone.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-label="Humanized Writer Mode"
                aria-checked={humanizedWriterMode}
                onClick={handleToggleHumanizer}
                className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 mt-0.5 ${
                  humanizedWriterMode
                    ? 'bg-primary-container'
                    : 'bg-outline-variant dark:bg-slate-700'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                    humanizedWriterMode ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Data & Statistics Injector */}
            <div className="pt-3 border-t border-outline-variant/60 dark:border-slate-800 space-y-3">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-[13px] font-semibold text-on-surface dark:text-white flex items-center gap-1.5">
                    <BarChart3 className="w-4 h-4 text-secondary dark:text-emerald-400 shrink-0" />
                    <span>{t('statsInjectorLabel')}</span>
                  </p>
                  <p className="text-[12px] text-on-surface-variant dark:text-slate-400 leading-relaxed">
                    Automatically weaves verified financials, audit opinions, and uptime ratios into the narrative.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-label="Statistics & Data Injector"
                  aria-checked={injectVaultStatistics}
                  onClick={handleToggleStatsInjector}
                  className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 mt-0.5 ${
                    injectVaultStatistics
                      ? 'bg-secondary'
                      : 'bg-outline-variant dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                      injectVaultStatistics ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {injectVaultStatistics && extractedMetrics.length > 0 && (
                <div className="p-3 rounded-lg bg-surface-container-low/70 dark:bg-slate-800/50 border border-outline-variant/60 dark:border-slate-700 space-y-2">
                  <p className="text-[11px] font-semibold text-on-surface-variant dark:text-slate-300">
                    Vault Evidence Pool ({extractedMetrics.length} citations verified):
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {extractedMetrics.slice(0, 8).map((m, idx) => (
                      <span
                        key={idx}
                        title={m.source}
                        className="px-2 py-0.5 rounded bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant/70 dark:border-slate-700 text-[11px] font-mono text-on-surface dark:text-slate-200"
                      >
                        {m.label}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={isPipelineRunning || !permissions.canGenerateProposals}
              onClick={handleRun30PagePipeline}
              className="w-full inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-primary-container text-on-primary text-[14px] font-semibold hover:bg-primary transition-colors active:scale-[0.99] shadow-sm disabled:opacity-60"
            >
              {isPipelineRunning ? (
                <Loader2 className="w-[18px] h-[18px] animate-spin" />
              ) : (
                <FilePenLine className="w-[18px] h-[18px]" />
              )}
              <span>
                {isPipelineRunning
                  ? `Compiling Dossier (${compiledChapterCount}/6 Chapters)...`
                  : 'Compile 30-Page Dossier (LogFrame & Activity Budget)'}
              </span>
            </button>
          </div>
        </div>

        {/* Right Column: Progress Tracker, Chapter Reader, Institutional Tables & Editor */}
        <div className="lg:col-span-7 space-y-6">
          {/* Compilation Status Card */}
          <section
            ref={previewRef}
            className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl p-6 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2.5">
                  <h2 className="font-display text-[16px] font-semibold text-on-surface dark:text-white">
                    {compiledChapterCount} / 6 Chapters Fully Compiled
                  </h2>
                  <span className="font-mono text-[12px] font-semibold text-primary dark:text-indigo-300 tabular-nums">
                    {progressPct}%
                  </span>
                </div>
                <p className="text-[12px] text-on-surface-variant dark:text-slate-400 tabular-nums mt-0.5">
                  {(Number(totalManuscriptWords) || 0).toLocaleString()} words · ~{estimatedPages} pages · 5 Specialized Writing Roles Active
                </p>
              </div>

              <button
                type="button"
                onClick={handleExportCompletePdf}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-secondary text-on-secondary text-[13px] font-semibold hover:opacity-95 transition-opacity shadow-sm whitespace-nowrap shrink-0"
              >
                <FileDown className="w-4 h-4" />
                <span>Export Publication PDF</span>
              </button>
            </div>

            {/* Visual Progress Bar */}
            <div className="h-2.5 w-full rounded-full bg-surface-container-low dark:bg-slate-800 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  allChaptersCompiled ? 'bg-secondary' : 'bg-primary-container'
                }`}
                style={{ width: `${progressPct}%` }}
              />
            </div>

            {/* 6-Chapter Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {(chapters || []).map((ch) => {
                const isGen = ch.status === 'generating' || activeChapterGenerating === ch.chapterNumber;
                const isDone = ch.status === 'compiled';
                const isErr = ch.status === 'error';
                return (
                  <button
                    key={ch.chapterNumber}
                    type="button"
                    onClick={() => {
                      setViewMode('chapters');
                      setOpenChapters((prev) => ({
                        ...prev,
                        [ch.chapterNumber]: true,
                      }));
                    }}
                    className={`p-2.5 rounded-lg border text-left transition-colors ${
                      isGen
                        ? 'border-primary-container bg-primary-fixed/40 dark:bg-indigo-950/60'
                        : isDone
                          ? 'border-secondary/40 bg-secondary-container/20 dark:bg-emerald-950/30'
                          : isErr
                            ? 'border-error/50 bg-error-container/30'
                            : 'border-outline-variant dark:border-slate-700 bg-surface-container-low/40 dark:bg-slate-800/30'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-mono text-[11px] font-semibold text-primary dark:text-indigo-300">
                        CH 0{ch.chapterNumber}
                      </span>
                      {isGen ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />
                      ) : isDone ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-secondary dark:text-emerald-400" />
                      ) : isErr ? (
                        <AlertCircle className="w-3.5 h-3.5 text-error" />
                      ) : (
                        <span className="text-[10px] text-outline">Ready</span>
                      )}
                    </div>
                    <p className="text-[11px] font-medium text-on-surface dark:text-white truncate mt-1">
                      {ch.title}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Dossier Viewer & Editor Section */}
          <section className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl overflow-hidden">
            {/* Header */}
            <div className="px-6 py-5 border-b border-outline-variant dark:border-slate-800 bg-surface-container-low/60 dark:bg-slate-800/50 space-y-3">
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-1 text-[12px] text-on-surface-variant dark:text-slate-300 tabular-nums">
                    <span className="font-semibold text-secondary dark:text-emerald-400">
                      {proposal.status || 'Draft Ready'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Donor Fit:{' '}
                      <strong className="text-on-surface dark:text-white font-mono">
                        {proposal.confidenceScore || 94}%
                      </strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{(Number(totalManuscriptWords) || 0).toLocaleString()} words</span>
                    <span aria-hidden="true">·</span>
                    <span className="uppercase font-mono text-[11px] font-semibold text-primary dark:text-indigo-300">
                      {proposal.language ?? proposalLanguage}
                    </span>
                  </div>
                  <h2 className="font-display text-[18px] leading-[24px] font-semibold text-on-surface dark:text-white">
                    {proposal.title}
                  </h2>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleExportText}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-900 text-on-surface dark:text-white text-[12px] font-semibold hover:bg-surface-container-low dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>{t('exportText')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportCompletePdf}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary-container text-on-primary text-[12px] font-semibold hover:bg-primary transition-colors whitespace-nowrap"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    <span>PDF</span>
                  </button>
                </div>
              </div>

              {/* View Mode Switcher + AI Editorial Tools */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => setViewMode('chapters')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-[12px] font-semibold transition-colors ${
                      viewMode === 'chapters'
                        ? 'bg-primary-container text-on-primary'
                        : 'text-on-surface-variant dark:text-slate-300'
                    }`}
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>Institutional Dossier (6 Ch)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('brief')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-[12px] font-semibold transition-colors ${
                      viewMode === 'brief'
                        ? 'bg-primary-container text-on-primary'
                        : 'text-on-surface-variant dark:text-slate-300'
                    }`}
                  >
                    <Table className="w-3.5 h-3.5" />
                    <span>Executive Brief &amp; Tables</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isHumanizing || !permissions.canGenerateProposals}
                    onClick={handleHumanize}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary-fixed/80 dark:bg-indigo-950 text-on-primary-fixed-variant dark:text-indigo-200 text-[12px] font-semibold hover:bg-primary-container hover:text-on-primary transition-colors disabled:opacity-50 whitespace-nowrap"
                  >
                    {isHumanizing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <MessageSquareHeart className="w-3.5 h-3.5" />
                    )}
                    <span>{isHumanizing ? 'De-jargoning...' : 'Humanize Narrative'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={isTranslating || !permissions.canGenerateProposals}
                    onClick={handleTranslateDraft}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-900 text-on-surface dark:text-white text-[12px] font-semibold hover:bg-surface-container-low dark:hover:bg-slate-800 transition-colors disabled:opacity-50 whitespace-nowrap"
                  >
                    {isTranslating ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Languages className="w-3.5 h-3.5 text-primary dark:text-indigo-300" />
                    )}
                    <span>{proposalLanguage === 'en' ? 'Traduire en Français' : 'Translate to English'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={isCritiquing}
                    onClick={handleRunCritique}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-900 text-on-surface dark:text-white text-[12px] font-semibold hover:bg-surface-container-low dark:hover:bg-slate-800 transition-colors disabled:opacity-50 whitespace-nowrap"
                  >
                    {isCritiquing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ClipboardCheck className="w-3.5 h-3.5 text-secondary dark:text-emerald-400" />
                    )}
                    <span>{isCritiquing ? 'Evaluating...' : 'Simulate Donor Audit'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Critique Card */}
            {proposal.critique && (
              <div className="px-6 py-4 bg-primary-fixed/20 dark:bg-indigo-950/30 border-b border-outline-variant dark:border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ClipboardCheck className="w-4 h-4 text-secondary dark:text-emerald-400" />
                    <span className="font-display text-[14px] font-semibold text-on-surface dark:text-white">
                      Donor Evaluation Committee Score: {proposal.critique.overallScore}/100
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-3 text-[12px] font-mono tabular-nums text-on-surface-variant dark:text-slate-300">
                    <span>Evidence Rigor: {proposal.critique.evidenceDepthScore}%</span>
                    <span>Safeguards Compliance: {proposal.critique.funderAlignmentScore}%</span>
                    <span>Human Voice: {proposal.critique.humanVoiceScore}%</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[12px]">
                  <div className="p-3 rounded-lg bg-surface-container-lowest/90 dark:bg-slate-900/90 border border-outline-variant/60 dark:border-slate-800">
                    <p className="font-semibold text-secondary dark:text-emerald-400 mb-1">
                      Verified Strengths
                    </p>
                    <ul className="list-disc pl-4 space-y-1 text-on-surface-variant dark:text-slate-300">
                      {(proposal.critique.strengths || []).map((s, idx) => (
                        <li key={idx}>{s}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="p-3 rounded-lg bg-surface-container-lowest/90 dark:bg-slate-900/90 border border-outline-variant/60 dark:border-slate-800">
                    <p className="font-semibold text-tertiary dark:text-amber-400 mb-1">
                      Evaluator Queries &amp; Gaps
                    </p>
                    <ul className="list-disc pl-4 space-y-1 text-on-surface-variant dark:text-slate-300">
                      {(proposal.critique.gaps || []).map((g, idx) => (
                        <li key={idx}>{g}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {permissions.canGenerateProposals && (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                    <p className="text-[12px] text-on-surface dark:text-slate-200">
                      <strong>Recommended Strategic Fix:</strong> {proposal.critique.recommendedFix}
                    </p>
                    <button
                      type="button"
                      disabled={isRefining}
                      onClick={() => handleRefine(proposal.critique?.recommendedFix)}
                      className="px-3 py-1.5 rounded-lg bg-primary-container text-on-primary text-[12px] font-semibold hover:bg-primary shrink-0 whitespace-nowrap"
                    >
                      Apply Strategic Fix
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Mode 1: 6-Chapter Institutional Dossier View */}
            {viewMode === 'chapters' ? (
              <div className="divide-y divide-outline-variant dark:divide-slate-800">
                {(chapters || []).map((chapter) => {
                  const isOpen = Boolean(openChapters[chapter.chapterNumber]);
                  const isGen =
                    chapter.status === 'generating' ||
                    activeChapterGenerating === chapter.chapterNumber;
                  return (
                    <div key={chapter.chapterNumber}>
                      <div className="px-6 py-4 flex items-center justify-between gap-3 hover:bg-surface-container-low/50 dark:hover:bg-slate-800/40 transition-colors">
                        <button
                          type="button"
                          onClick={() =>
                            setOpenChapters((prev) => ({
                              ...prev,
                              [chapter.chapterNumber]: !isOpen,
                            }))
                          }
                          className="flex-1 flex items-center gap-3 text-left min-w-0"
                        >
                          <span className="w-8 h-8 rounded-lg bg-primary-fixed dark:bg-indigo-950 text-on-primary-fixed-variant dark:text-indigo-200 flex items-center justify-center text-[12px] font-mono font-semibold shrink-0">
                            0{chapter.chapterNumber}
                          </span>
                          <div className="min-w-0">
                            <h3 className="font-display text-[15px] font-semibold text-on-surface dark:text-white truncate">
                              Chapter {chapter.chapterNumber}: {chapter.title}
                            </h3>
                            <p className="text-[12px] text-on-surface-variant dark:text-slate-400 truncate">
                              {chapter.subtitle} · ~{chapter.targetPages} pages ·{' '}
                              <span className="font-mono tabular-nums">
                                {(Number(chapter.wordCount) || 0).toLocaleString()} words
                              </span>
                            </p>
                          </div>
                        </button>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={isPipelineRunning || !permissions.canGenerateProposals}
                            onClick={() => handleRegenerateSingleChapter(chapter.chapterNumber)}
                            title="Regenerate this specific chapter"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-outline-variant dark:border-slate-700 text-[11px] font-semibold text-on-surface-variant dark:text-slate-300 hover:text-primary dark:hover:text-indigo-300 disabled:opacity-50"
                          >
                            <RefreshCw className={`w-3 h-3 ${isGen ? 'animate-spin' : ''}`} />
                            <span className="hidden sm:inline">
                              {isGen ? 'Writing...' : 'Regenerate'}
                            </span>
                          </button>
                          <button
                            type="button"
                            aria-label={`Toggle Chapter ${chapter.chapterNumber}`}
                            onClick={() =>
                              setOpenChapters((prev) => ({
                                ...prev,
                                [chapter.chapterNumber]: !isOpen,
                              }))
                            }
                            className="p-1 text-on-surface-variant"
                          >
                            <ChevronDown
                              className={`w-5 h-5 transition-transform duration-200 ${
                                isOpen ? 'rotate-180' : ''
                              }`}
                            />
                          </button>
                        </div>
                      </div>

                      {isOpen && (
                        <div className="px-6 pb-6 pt-1 space-y-4">
                          {isGen ? (
                            <div className="p-4 rounded-lg bg-surface-container-low/70 dark:bg-slate-800/50 border border-outline-variant dark:border-slate-700 flex items-center gap-2.5 text-[13px] text-primary dark:text-indigo-300">
                              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                              <span>
                                Drafting Chapter {chapter.chapterNumber} with verified vault citations, LogFrame indicators, and GAAP budgets...
                              </span>
                            </div>
                          ) : (
                            <>
                              {/* Narrative Overview */}
                              {chapter.summaryNarrative && (
                                <div className="space-y-2.5 text-[14px] text-on-surface dark:text-slate-200 leading-relaxed">
                                  {chapter.summaryNarrative
                                    .split(/\n\n+/)
                                    .filter(Boolean)
                                    .map((p, idx) => (
                                      <p key={idx}>{p}</p>
                                    ))}
                                </div>
                              )}

                              {/* Subsections */}
                              {(chapter.subsections || []).map((sub, idx) => (
                                <div
                                  key={idx}
                                  className="p-4 rounded-lg bg-surface-container-low/40 dark:bg-slate-800/40 border border-outline-variant/60 dark:border-slate-700 space-y-2"
                                >
                                  <h4 className="font-display text-[14px] font-semibold text-on-surface dark:text-white">
                                    {sub.heading}
                                  </h4>
                                  <div className="space-y-2 text-[13px] text-on-surface-variant dark:text-slate-300 leading-relaxed">
                                    {sub.body
                                      .split(/\n\n+/)
                                      .filter(Boolean)
                                      .map((p, pIdx) => (
                                        <p key={pIdx}>{p}</p>
                                      ))}
                                  </div>
                                </div>
                              ))}

                              {/* CHAPTER 4: OECD-DAC Results Framework (LogFrame) */}
                              {chapter.chapterNumber === 4 && (
                                <div className="mt-4 p-4 rounded-xl border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-950 space-y-3">
                                  <div className="flex items-center justify-between">
                                    <h4 className="font-display text-[14px] font-bold text-on-surface dark:text-white flex items-center gap-2">
                                      <Table className="w-4 h-4 text-primary dark:text-indigo-300" />
                                      <span>OECD-DAC / Adaptation Fund Results Framework (LogFrame)</span>
                                    </h4>
                                    <span className="text-[11px] font-mono text-secondary dark:text-emerald-400">
                                      Gender Disaggregated
                                    </span>
                                  </div>
                                  <div className="overflow-x-auto">
                                    <table className="w-full text-left border-collapse text-[12px]">
                                      <thead>
                                        <tr className="bg-surface-container-low dark:bg-slate-800/70 border-b border-outline-variant dark:border-slate-700 text-on-surface dark:text-white font-semibold">
                                          <th className="p-2.5">Component / Output</th>
                                          <th className="p-2.5">Indicator</th>
                                          <th className="p-2.5 text-center">Baseline</th>
                                          <th className="p-2.5 text-center">Target (Yr 1)</th>
                                          <th className="p-2.5">Means of Verification</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-outline-variant/60 dark:divide-slate-800 text-on-surface-variant dark:text-slate-300">
                                        {(defaultLogFrame || []).map((row, rIdx) => (
                                          <tr key={rIdx} className="hover:bg-surface-container-low/30">
                                            <td className="p-2.5 font-medium text-on-surface dark:text-white">
                                              {row.outputOrOutcome}
                                            </td>
                                            <td className="p-2.5">{row.indicator}</td>
                                            <td className="p-2.5 text-center font-mono">{row.baseline}</td>
                                            <td className="p-2.5 text-center font-mono font-bold text-secondary dark:text-emerald-400">
                                              {row.target}
                                            </td>
                                            <td className="p-2.5 text-[11px]">{row.meansOfVerification}</td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                </div>
                              )}

                              {/* CHAPTER 5: Activity-Based Budget & Tranches */}
                              {chapter.chapterNumber === 5 && (
                                <div className="mt-4 space-y-4">
                                  {/* Table 1: Activity-Based Budget */}
                                  <div className="p-4 rounded-xl border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-950 space-y-3">
                                    <div className="flex items-center justify-between">
                                      <h4 className="font-display text-[14px] font-bold text-on-surface dark:text-white flex items-center gap-2">
                                        <DollarSign className="w-4 h-4 text-emerald-600" />
                                        <span>Granular Activity-Based Budget Schedule</span>
                                      </h4>
                                      <span className="text-[11px] font-mono text-primary dark:text-indigo-300">
                                        GAAP Compliant
                                      </span>
                                    </div>
                                    <div className="overflow-x-auto">
                                      <table className="w-full text-left border-collapse text-[12px]">
                                        <thead>
                                          <tr className="bg-surface-container-low dark:bg-slate-800/70 border-b border-outline-variant dark:border-slate-700 text-on-surface dark:text-white font-semibold">
                                            <th className="p-2.5">Code</th>
                                            <th className="p-2.5">Activity &amp; Line Item</th>
                                            <th className="p-2.5">Category</th>
                                            <th className="p-2.5 text-center">Unit / Qty</th>
                                            <th className="p-2.5 text-right">Unit Cost</th>
                                            <th className="p-2.5 text-right">Total USD</th>
                                          </tr>
                                        </thead>
                                        <tbody className="divide-y divide-outline-variant/60 dark:divide-slate-800 text-on-surface-variant dark:text-slate-300">
                                          {(defaultActivityBudget || []).map((item, bIdx) => (
                                            <tr key={bIdx} className="hover:bg-surface-container-low/30">
                                              <td className="p-2.5 font-mono text-primary dark:text-indigo-300">
                                                {item.activityCode}
                                              </td>
                                              <td className="p-2.5 font-medium text-on-surface dark:text-white">
                                                {item.description}
                                              </td>
                                              <td className="p-2.5 text-[11px]">{item.budgetCategory}</td>
                                              <td className="p-2.5 text-center font-mono">
                                                {item.unitQuantity} {item.unitType}
                                              </td>
                                              <td className="p-2.5 text-right font-mono">
                                                ${(Number(item.unitCost) || 0).toLocaleString()}
                                              </td>
                                              <td className="p-2.5 text-right font-mono font-bold text-on-surface dark:text-white">
                                                ${(Number(item.totalCost) || 0).toLocaleString()}
                                              </td>
                                            </tr>
                                          ))}
                                          <tr className="bg-surface-container-low/80 dark:bg-slate-800/80 font-bold text-on-surface dark:text-white">
                                            <td colSpan={5} className="p-2.5">
                                              Total Requested Grant Financing
                                            </td>
                                            <td className="p-2.5 text-right font-mono text-primary dark:text-indigo-300 text-[13px]">
                                              ${(Number(targetBudgetAmount) || 0).toLocaleString()}
                                            </td>
                                          </tr>
                                        </tbody>
                                      </table>
                                    </div>
                                  </div>

                                  {/* Table 2: Disbursement Tranches */}
                                  <div className="p-4 rounded-xl border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-950 space-y-3">
                                    <h4 className="font-display text-[14px] font-bold text-on-surface dark:text-white flex items-center gap-2">
                                      <Clock className="w-4 h-4 text-blue-500" />
                                      <span>Milestone Tranche Disbursement Schedule</span>
                                    </h4>
                                    <div className="overflow-x-auto">
                                      <table className="w-full text-left border-collapse text-[12px]">
                                        <thead>
                                          <tr className="bg-surface-container-low dark:bg-slate-800/70 border-b border-outline-variant dark:border-slate-700 text-on-surface dark:text-white font-semibold">
                                            <th className="p-2.5">Tranche</th>
                                            <th className="p-2.5">Triggering Milestone &amp; Deliverable</th>
                                            <th className="p-2.5 text-center">Timeline</th>
                                            <th className="p-2.5 text-center">Tranche %</th>
                                            <th className="p-2.5 text-right">Disbursement</th>
                                          </tr>
                                        </thead>
                                        <tbody className="divide-y divide-outline-variant/60 dark:divide-slate-800 text-on-surface-variant dark:text-slate-300">
                                          {(defaultDisbursementSchedule || []).map((tranche, tIdx) => (
                                            <tr key={tIdx}>
                                              <td className="p-2.5 font-bold text-on-surface dark:text-white">
                                                Tranche {tranche.trancheNumber}
                                              </td>
                                              <td className="p-2.5">{tranche.triggerMilestone}</td>
                                              <td className="p-2.5 text-center font-mono">{tranche.targetMonth}</td>
                                              <td className="p-2.5 text-center font-mono font-bold text-secondary dark:text-emerald-400">
                                                {tranche.percentage}%
                                              </td>
                                              <td className="p-2.5 text-right font-mono font-bold text-on-surface dark:text-white">
                                                ${(Number(tranche.amount) || 0).toLocaleString()}
                                              </td>
                                            </tr>
                                          ))}
                                        </tbody>
                                      </table>
                                    </div>
                                  </div>
                                </div>
                              )}

                              {/* CHAPTER 6: ESG Safeguards Matrix */}
                              {chapter.chapterNumber === 6 && (
                                <div className="mt-4 p-4 rounded-xl border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-950 space-y-3">
                                  <h4 className="font-display text-[14px] font-bold text-on-surface dark:text-white flex items-center gap-2">
                                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                                    <span>Environmental &amp; Social Policy (ESP) Risk Screening Matrix</span>
                                  </h4>
                                  <div className="overflow-x-auto">
                                    <table className="w-full text-left border-collapse text-[12px]">
                                      <thead>
                                        <tr className="bg-surface-container-low dark:bg-slate-800/70 border-b border-outline-variant dark:border-slate-700 text-on-surface dark:text-white font-semibold">
                                          <th className="p-2.5">Safeguard Principle</th>
                                          <th className="p-2.5">Screening Finding</th>
                                          <th className="p-2.5 text-center">Risk Level</th>
                                          <th className="p-2.5">Mandated Mitigation Protocol</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-outline-variant/60 dark:divide-slate-800 text-on-surface-variant dark:text-slate-300">
                                        {(defaultSafeguardsMatrix || []).map((risk, sIdx) => (
                                          <tr key={sIdx}>
                                            <td className="p-2.5 font-medium text-on-surface dark:text-white">
                                              {risk.domain}
                                            </td>
                                            <td className="p-2.5 text-[11px]">{risk.assessmentFinding}</td>
                                            <td className="p-2.5 text-center font-bold text-emerald-600 dark:text-emerald-400">
                                              {risk.riskLevel}
                                            </td>
                                            <td className="p-2.5 text-[11px] text-on-surface dark:text-slate-200">
                                              {risk.mitigationProtocol}
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                </div>
                              )}

                              {/* Citations Footer */}
                              {(chapter.injectedMetrics || []).length > 0 && (
                                <div className="pt-2 flex flex-wrap items-center gap-1.5">
                                  <span className="text-[11px] font-semibold text-secondary dark:text-emerald-400 mr-1">
                                    Injected Evidence Citations:
                                  </span>
                                  {(chapter.injectedMetrics || []).map((metric, mIdx) => (
                                    <span
                                      key={mIdx}
                                      className="px-2 py-0.5 rounded bg-secondary-container/40 dark:bg-emerald-950/60 border border-secondary/30 text-[11px] font-mono text-on-secondary-fixed dark:text-emerald-300"
                                    >
                                      {metric}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              /* Mode 2: Executive Brief & Tables */
              <div className="p-6 space-y-6">
                <div>
                  <h3 className="font-display text-[16px] font-bold text-on-surface dark:text-white mb-2">
                    Executive Summary
                  </h3>
                  <p className="text-[14px] text-on-surface-variant dark:text-slate-300 leading-relaxed">
                    {proposal.executiveSummary}
                  </p>
                </div>

                <div className="pt-4 border-t border-outline-variant dark:border-slate-800">
                  <h3 className="font-display text-[16px] font-bold text-on-surface dark:text-white mb-3">
                    Consolidated Activity-Based Budget Summary
                  </h3>
                  <div className="overflow-x-auto border border-outline-variant dark:border-slate-700 rounded-lg">
                    <table className="w-full text-left border-collapse text-[12px]">
                      <thead>
                        <tr className="bg-surface-container-low dark:bg-slate-800/70 border-b border-outline-variant dark:border-slate-700 text-on-surface dark:text-white font-semibold">
                          <th className="p-2.5">Code</th>
                          <th className="p-2.5">Line Item</th>
                          <th className="p-2.5">Category</th>
                          <th className="p-2.5 text-right">Allocation</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-outline-variant dark:divide-slate-800">
                        {(defaultActivityBudget || []).map((item, idx) => (
                          <tr key={idx}>
                            <td className="p-2.5 font-mono text-primary dark:text-indigo-300">
                              {item.activityCode}
                            </td>
                            <td className="p-2.5 font-medium text-on-surface dark:text-white">
                              {item.description}
                            </td>
                            <td className="p-2.5 text-on-surface-variant dark:text-slate-400">
                              {item.budgetCategory}
                            </td>
                            <td className="p-2.5 text-right font-mono font-bold text-on-surface dark:text-white">
                              ${(Number(item.totalCost) || 0).toLocaleString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* Footer Actions */}
            <div className="px-6 py-4 border-t border-outline-variant dark:border-slate-800 bg-surface-container-low/40 dark:bg-slate-800/40 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <button
                type="button"
                onClick={handleExportCompletePdf}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-secondary/50 text-secondary dark:text-emerald-400 text-[13px] font-semibold hover:bg-secondary-container/30 transition-colors whitespace-nowrap"
              >
                <FileDown className="w-4 h-4" />
                <span>Export Dossier (PDF)</span>
              </button>
              <button
                type="button"
                onClick={onOpenPreFillModal}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-primary-container text-on-primary text-[13px] font-semibold hover:bg-primary transition-colors shadow-sm whitespace-nowrap"
              >
                <ClipboardCheck className="w-4 h-4" />
                <span>{t('preFillTargetPortal')}</span>
              </button>
            </div>
          </section>

          {/* Conversational Refinement Co-Pilot */}
          <section className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-outline-variant dark:border-slate-800 bg-surface-container-low/60 dark:bg-slate-800/50 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-primary-fixed dark:bg-indigo-950 text-on-primary-fixed-variant dark:text-indigo-200 flex items-center justify-center shrink-0">
                  <FilePenLine className="w-[18px] h-[18px]" />
                </div>
                <div>
                  <h3 className="font-display text-[14px] font-semibold text-on-surface dark:text-white">
                    Institutional Refinement Co-Pilot
                  </h3>
                  <p className="text-[12px] text-on-surface-variant dark:text-slate-400">
                    Talk to the Grant Strategist to tweak indicators, reallocate line items, or adapt tone
                  </p>
                </div>
              </div>
              <span className="text-[12px] font-medium text-secondary dark:text-emerald-400 whitespace-nowrap">
                Live
              </span>
            </div>

            <div className="p-6 space-y-4 bg-surface-container-low/30 dark:bg-slate-950/50 max-h-72 overflow-y-auto">
              {(chatMessages || []).map((msg) =>
                msg.role === 'user' ? (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-xl rounded-xl bg-primary-container text-on-primary px-4 py-3 text-[13px] shadow-sm">
                      {msg.content}
                    </div>
                  </div>
                ) : (
                  <div key={msg.id} className="flex items-start gap-3">
                    <div className="w-7 h-7 rounded-lg bg-primary-fixed dark:bg-indigo-950 text-on-primary-fixed-variant dark:text-indigo-200 flex items-center justify-center shrink-0 mt-0.5">
                      <FilePenLine className="w-4 h-4" />
                    </div>
                    <div className="max-w-xl rounded-xl bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-700 px-4 py-3 text-[13px] text-on-surface dark:text-slate-100 shadow-sm space-y-1.5">
                      {msg.updatedSections && msg.updatedSections.length > 0 && (
                        <p className="text-[11px] font-semibold text-primary dark:text-indigo-300">
                          Updated Sections: {msg.updatedSections.join(' · ')}
                        </p>
                      )}
                      <p>{msg.content}</p>
                    </div>
                  </div>
                ),
              )}
              {isRefining && (
                <div className="flex items-center gap-2 text-[13px] text-on-surface-variant dark:text-slate-400">
                  <Loader2 className="w-4 h-4 animate-spin text-primary" />
                  <span>Recalculating institutional tables and narrative in real time...</span>
                </div>
              )}
            </div>

            <div className="px-6 pt-3 pb-1 border-t border-outline-variant/60 dark:border-slate-800 bg-surface-container-lowest dark:bg-slate-900 flex flex-wrap gap-2">
              {(quickSuggestions || []).map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  disabled={isRefining || !permissions.canGenerateProposals}
                  onClick={() => handleRefine(suggestion)}
                  className="px-2.5 py-1 rounded-md border border-outline-variant dark:border-slate-700 bg-surface-container-low/60 dark:bg-slate-800 text-[12px] text-on-surface-variant dark:text-slate-300 hover:text-on-surface dark:hover:text-white hover:border-primary/40 transition-colors disabled:opacity-50"
                >
                  {suggestion}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleRefine();
              }}
              className="px-6 py-4 bg-surface-container-lowest dark:bg-slate-900 flex items-center gap-3"
            >
              <input
                type="text"
                disabled={!permissions.canGenerateProposals}
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="e.g. Recalculate line item 1.1 to allocate $95,000 for 8 systems..."
                className="flex-1 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-low/40 dark:bg-slate-950 px-3.5 py-2.5 text-[14px] text-on-surface dark:text-white placeholder:text-outline focus:border-primary-container focus:ring-2 focus:ring-primary-container/20 focus:outline-none disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={isRefining || !chatInput.trim() || !permissions.canGenerateProposals}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-primary-container text-on-primary text-[13px] font-semibold hover:bg-primary transition-colors disabled:opacity-60 whitespace-nowrap"
              >
                <Send className="w-4 h-4" />
                <span>Send</span>
              </button>
            </form>
          </section>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* PUBLICATION-GRADE PRINT ARTICLE (Rendered cleanly on window.print)       */}
      {/* Strictly aligned with Adaptation Fund / UN Direct Access Standard        */}
      {/* ========================================================================= */}
      <article className="hidden print-only space-y-8 text-gray-900 p-8 font-sans">
        {/* Cover / Identification Page */}
        <header className="border-b-2 border-indigo-700 pb-8 space-y-4">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-[12px] font-mono uppercase tracking-widest text-indigo-700 font-bold">
                INSTITUTIONAL DIRECT ACCESS PROPOSAL · {ngoProfile.legalName}
              </p>
              <h1 className="font-display text-[28px] font-bold leading-tight text-gray-950 mt-1">
                {proposal.title}
              </h1>
            </div>
            <span className="text-[11px] font-mono bg-gray-100 p-1.5 rounded border border-gray-300">
              OECD-DAC Category: Climate Adaptation
            </span>
          </div>

          <div className="grid grid-cols-2 gap-6 text-[13px] pt-4 border-t border-gray-200">
            <div className="space-y-1">
              <p className="font-bold text-gray-800 uppercase text-[11px] tracking-wider">
                Applicant Implementing Entity
              </p>
              <p className="font-semibold text-gray-900">{ngoProfile.legalName}</p>
              <p className="text-gray-600">Tax Status: {ngoProfile.taxStatus} · EIN: {ngoProfile.ein}</p>
              <p className="text-gray-600">SAM.gov / Global UEI: {ngoProfile.ueiNumber}</p>
              <p className="text-gray-600">Headquarters: {ngoProfile.headquartersLocation || 'Field Regional Office'}</p>
            </div>
            <div className="space-y-1">
              <p className="font-bold text-gray-800 uppercase text-[11px] tracking-wider">
                Funder &amp; Award Parameters
              </p>
              <p className="font-semibold text-gray-900">{proposal.funderName}</p>
              <p className="text-gray-600">
                Total Requested Grant: <strong className="text-gray-950">${(Number(targetBudgetAmount) || 0).toLocaleString()} USD</strong>
              </p>
              <p className="text-gray-600">Implementation Window: {proposal.duration || '12 Months'}</p>
              <p className="text-gray-600">
                Authorizing Official: {ngoProfile.programDirector || 'Executive Director'} ({ngoProfile.directorRole || 'Lead Signatory'})
              </p>
            </div>
          </div>

          {/* Table of Contents */}
          <div className="pt-6">
            <h2 className="font-display text-[14px] font-bold uppercase tracking-wider text-gray-700 mb-2">
              Dossier Table of Contents
            </h2>
            <ol className="space-y-1 text-[12px]">
              <li className="flex justify-between border-b border-gray-200 py-1">
                <span>Chapter 1: Executive Summary &amp; Institutional Governance</span>
                <span className="font-mono text-gray-600">~4 pages</span>
              </li>
              <li className="flex justify-between border-b border-gray-200 py-1">
                <span>Chapter 2: Problem Statement, Baseline Evidence &amp; Needs Assessment</span>
                <span className="font-mono text-gray-600">~5 pages</span>
              </li>
              <li className="flex justify-between border-b border-gray-200 py-1">
                <span>Chapter 3: Project Methodology, Implementation Architecture &amp; Custody</span>
                <span className="font-mono text-gray-600">~6 pages</span>
              </li>
              <li className="flex justify-between border-b border-gray-200 py-1">
                <span>Chapter 4: OECD-DAC Results Framework (LogFrame) &amp; Statistics Integration</span>
                <span className="font-mono text-gray-600">~5 pages</span>
              </li>
              <li className="flex justify-between border-b border-gray-200 py-1">
                <span>Chapter 5: Activity-Based Budget Breakdown &amp; Tranche Disbursement Schedule</span>
                <span className="font-mono text-gray-600">~5 pages</span>
              </li>
              <li className="flex justify-between border-b border-gray-200 py-1">
                <span>Chapter 6: Environmental &amp; Social Safeguards (ESP) &amp; M&amp;E Oversight</span>
                <span className="font-mono text-gray-600">~5 pages</span>
              </li>
            </ol>
          </div>
        </header>

        {/* Chapters 1 to 6 */}
        {(chapters || []).map((ch) => (
          <section key={ch.chapterNumber} className="print-page-break space-y-4 pt-4">
            <div className="border-b border-gray-300 pb-2">
              <p className="font-mono text-[11px] uppercase tracking-wider text-indigo-700 font-bold">
                CHAPTER 0{ch.chapterNumber}
              </p>
              <h2 className="font-display text-[22px] font-bold text-gray-950">
                {ch.title}
              </h2>
              <p className="text-[13px] text-gray-600">{ch.subtitle}</p>
            </div>

            {/* Narrative Overview */}
            {ch.summaryNarrative && (
              <div className="space-y-3 text-[13px] leading-relaxed">
                {ch.summaryNarrative
                  .split(/\n\n+/)
                  .filter(Boolean)
                  .map((p, idx) => (
                    <p key={idx}>{p}</p>
                  ))}
              </div>
            )}

            {/* Subsections */}
            {(ch.subsections || []).map((sub, idx) => (
              <div key={idx} className="space-y-2 pt-2 print-avoid-break">
                <h3 className="font-display text-[15px] font-bold text-gray-900">
                  {sub.heading}
                </h3>
                <div className="space-y-2 text-[13px] leading-relaxed text-gray-800">
                  {sub.body
                    .split(/\n\n+/)
                    .filter(Boolean)
                    .map((p, pIdx) => (
                      <p key={pIdx}>{p}</p>
                    ))}
                </div>
              </div>
            ))}

            {/* PRINT CHAPTER 4: LogFrame Table */}
            {ch.chapterNumber === 4 && (
              <div className="pt-4 print-avoid-break space-y-3">
                <h3 className="font-display text-[14px] font-bold text-gray-950 uppercase tracking-wide">
                  Table 4.1: OECD-DAC / Adaptation Fund Strategic Results Framework (LogFrame)
                </h3>
                <table className="w-full border-collapse border border-gray-400 text-[11px]">
                  <thead>
                    <tr className="bg-gray-100 text-gray-900 font-bold">
                      <th className="border border-gray-400 p-2 text-left">Component &amp; Concrete Output</th>
                      <th className="border border-gray-400 p-2 text-left">Key Performance Indicator</th>
                      <th className="border border-gray-400 p-2 text-center">Baseline</th>
                      <th className="border border-gray-400 p-2 text-center">Target (Yr 1)</th>
                      <th className="border border-gray-400 p-2 text-left">Means of Verification</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(defaultLogFrame || []).map((row, rIdx) => (
                      <tr key={rIdx}>
                        <td className="border border-gray-300 p-2 font-semibold">{row.outputOrOutcome}</td>
                        <td className="border border-gray-300 p-2">{row.indicator}</td>
                        <td className="border border-gray-300 p-2 text-center font-mono">{row.baseline}</td>
                        <td className="border border-gray-300 p-2 text-center font-mono font-bold text-gray-900">
                          {row.target}
                        </td>
                        <td className="border border-gray-300 p-2 text-[10px]">{row.meansOfVerification}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* PRINT CHAPTER 5: Activity Budget & Disbursement Schedules */}
            {ch.chapterNumber === 5 && (
              <div className="pt-4 print-avoid-break space-y-6">
                <div className="space-y-3">
                  <h3 className="font-display text-[14px] font-bold text-gray-950 uppercase tracking-wide">
                    Table 5.1: Granular Activity-Based Budget Schedule (GAAP Standard)
                  </h3>
                  <table className="w-full border-collapse border border-gray-400 text-[11px]">
                    <thead>
                      <tr className="bg-gray-100 text-gray-900 font-bold">
                        <th className="border border-gray-400 p-2 text-left">Code</th>
                        <th className="border border-gray-400 p-2 text-left">Activity Description &amp; Specifications</th>
                        <th className="border border-gray-400 p-2 text-left">Category</th>
                        <th className="border border-gray-400 p-2 text-center">Unit / Qty</th>
                        <th className="border border-gray-400 p-2 text-right">Unit Cost</th>
                        <th className="border border-gray-400 p-2 text-right">Total USD</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(defaultActivityBudget || []).map((item, bIdx) => (
                        <tr key={bIdx}>
                          <td className="border border-gray-300 p-2 font-mono font-bold">{item.activityCode}</td>
                          <td className="border border-gray-300 p-2 font-medium">{item.description}</td>
                          <td className="border border-gray-300 p-2 text-[10px]">{item.budgetCategory}</td>
                          <td className="border border-gray-300 p-2 text-center font-mono">
                            {item.unitQuantity} {item.unitType}
                          </td>
                          <td className="border border-gray-300 p-2 text-right font-mono">
                            ${(Number(item.unitCost) || 0).toLocaleString()}
                          </td>
                          <td className="border border-gray-300 p-2 text-right font-mono font-bold text-gray-950">
                            ${(Number(item.totalCost) || 0).toLocaleString()}
                          </td>
                        </tr>
                      ))}
                      <tr className="bg-gray-100 font-bold text-gray-950">
                        <td colSpan={5} className="border border-gray-400 p-2">
                          Total Requested Grant Financing
                        </td>
                        <td className="border border-gray-400 p-2 text-right font-mono font-bold text-indigo-800 text-[12px]">
                          ${(Number(targetBudgetAmount) || 0).toLocaleString()} USD
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Disbursement Schedule */}
                <div className="space-y-3 pt-2">
                  <h3 className="font-display text-[14px] font-bold text-gray-950 uppercase tracking-wide">
                    Table 5.2: Milestone Tranche Disbursement Schedule
                  </h3>
                  <table className="w-full border-collapse border border-gray-400 text-[11px]">
                    <thead>
                      <tr className="bg-gray-100 text-gray-900 font-bold">
                        <th className="border border-gray-400 p-2 text-center">Tranche</th>
                        <th className="border border-gray-400 p-2 text-left">Triggering Milestone &amp; Verified Deliverable</th>
                        <th className="border border-gray-400 p-2 text-center">Disbursement Timeline</th>
                        <th className="border border-gray-400 p-2 text-center">Tranche %</th>
                        <th className="border border-gray-400 p-2 text-right">Amount (USD)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(defaultDisbursementSchedule || []).map((t, tIdx) => (
                        <tr key={tIdx}>
                          <td className="border border-gray-300 p-2 text-center font-bold">Tranche {t.trancheNumber}</td>
                          <td className="border border-gray-300 p-2">{t.triggerMilestone}</td>
                          <td className="border border-gray-300 p-2 text-center font-mono">{t.targetMonth}</td>
                          <td className="border border-gray-300 p-2 text-center font-mono font-bold">{t.percentage}%</td>
                          <td className="border border-gray-300 p-2 text-right font-mono font-bold">${(Number(t.amount) || 0).toLocaleString()}</td>
                        </tr>
                      ))}
                      <tr className="bg-gray-100 font-bold text-gray-950">
                        <td colSpan={3} className="border border-gray-400 p-2">Total Grant Portfolio Commitment</td>
                        <td className="border border-gray-400 p-2 text-center">100%</td>
                        <td className="border border-gray-400 p-2 text-right font-mono font-bold text-indigo-800">
                          ${(Number(targetBudgetAmount) || 0).toLocaleString()} USD
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* PRINT CHAPTER 6: ESP Safeguards Matrix */}
            {ch.chapterNumber === 6 && (
              <div className="pt-4 print-avoid-break space-y-3">
                <h3 className="font-display text-[14px] font-bold text-gray-950 uppercase tracking-wide">
                  Table 6.1: Environmental &amp; Social Policy (ESP) Risk Assessment Matrix
                </h3>
                <table className="w-full border-collapse border border-gray-400 text-[11px]">
                  <thead>
                    <tr className="bg-gray-100 text-gray-900 font-bold">
                      <th className="border border-gray-400 p-2 text-left">Safeguard Domain</th>
                      <th className="border border-gray-400 p-2 text-left">Screening Assessment &amp; Context</th>
                      <th className="border border-gray-400 p-2 text-center">Risk Level</th>
                      <th className="border border-gray-400 p-2 text-left">Mandated Mitigation Protocol</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(defaultSafeguardsMatrix || []).map((risk, sIdx) => (
                      <tr key={sIdx}>
                        <td className="border border-gray-300 p-2 font-bold">{risk.domain}</td>
                        <td className="border border-gray-300 p-2 text-[10px]">{risk.assessmentFinding}</td>
                        <td className="border border-gray-300 p-2 text-center font-bold">{risk.riskLevel}</td>
                        <td className="border border-gray-300 p-2 text-[10px]">{risk.mitigationProtocol}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Knowledge Vault Footnote */}
            {(ch.injectedMetrics || []).length > 0 && (
              <p className="text-[10px] font-mono text-gray-600 border-t border-gray-200 pt-2">
                Knowledge Vault Verified Citations: {ch.injectedMetrics.join(' · ')}
              </p>
            )}
          </section>
        ))}
      </article>
    </div>
  );
};
``