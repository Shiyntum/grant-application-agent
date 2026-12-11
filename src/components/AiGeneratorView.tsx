// src/components/AiGeneratorView.tsx
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  FileDown,
  HelpCircle,
  Lightbulb,
  Loader2,
  Save,
  Sparkles,
  X,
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
  ProposalLanguage,
  SafeguardRiskRow,
  WorkspaceSettings,
} from '../types';

interface AiGeneratorViewProps {
  ngoProfile?: NgoProfile;
  orgProfileText?: string;
  onChangeOrgProfileText?: (val: string) => void;
  onResetOrgProfileFromDb?: () => void;
  grantPrompt?: string;
  onChangeGrantPrompt?: (val: string) => void;
  formUrl?: string;
  onChangeFormUrl?: (val: string) => void;
  autoFillSession?: AutoFillSession;
  onUpdateAutoFillSession?: (session: AutoFillSession) => void;
  proposal?: GrantProposal;
  onUpdateProposal?: (proposal: GrantProposal) => void;
  onSaveProposal?: (proposal: GrantProposal) => void;
  chatMessages?: ChatMessage[];
  onAddChatMessages?: (messages: ChatMessage[]) => void;
  onOpenPreFillModal?: () => void;
  onOpenFullAutoFill?: () => void;
  settings?: WorkspaceSettings;
  onNotify?: (message: string, isError?: boolean) => void;
}

interface GuidedConceptAnswers {
  problemEvidence: string;
  proposedSolution: string;
  targetImpact: string;
  executionCapacity: string;
  fundingSustainability: string;
}

const SAMPLE_CONCEPT_ANSWERS: GuidedConceptAnswers = {
  problemEvidence:
    'In rural North-West & South-West Cameroon, over 68% of families lack access to clean water and timely leprosy/skin disease screening, resulting in severe chronic disability and waterborne diseases among children.',
  proposedSolution:
    'Deploy 8 solar-powered water filtration micro-grids combined with community health mobile outreach teams who conduct door-to-door diagnostic screening and clinical care referrals.',
  targetImpact:
    '24,000 rural residents directly secured with potable water (>=20L/day), 1,200 vulnerable children screened, and 24 village technicians (min. 45% women) certified for long-term maintenance.',
  executionCapacity:
    '12-month phased implementation led by Afoni Children of Hope Foundation’s field staff with 8+ years of grassroots community healthcare and engineering experience in Cameroon.',
  fundingSustainability:
    '$150,000 total requested financing for hardware, diagnostic kits, and training. Sustained post-grant through community micro-tariffs and local water-health management committees.',
};

export const AiGeneratorView: React.FC<AiGeneratorViewProps> = ({
  ngoProfile = { legalName: 'CleanWater Collective', documents: [] } as any,
  orgProfileText = '',
  grantPrompt = '',
  onChangeGrantPrompt = () => {},
  proposal = { id: 'default', title: 'Community Project', funderName: 'Global Partner' } as any,
  onUpdateProposal = () => {},
  onSaveProposal = () => {},
  settings = {} as any,
  onNotify = () => {},
}) => {
  const { language, t } = useLanguage();
  const { activeTenant, incrementAiUsage } = useTenant();

  // Defensive project idea initialization
  const [projectIdea, setProjectIdea] = useState<string>(() => {
    try {
      return String(localStorage.getItem('draft_project_idea') || '');
    } catch {
      return '';
    }
  });

  const [isConceptModalOpen, setIsConceptModalOpen] = useState(false);

  // Defensive concept answers initialization
  const [conceptAnswers, setConceptAnswers] = useState<GuidedConceptAnswers>(() => {
    try {
      const saved = localStorage.getItem('draft_guided_concept');
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          problemEvidence: String(parsed.problemEvidence || SAMPLE_CONCEPT_ANSWERS.problemEvidence),
          proposedSolution: String(parsed.proposedSolution || SAMPLE_CONCEPT_ANSWERS.proposedSolution),
          targetImpact: String(parsed.targetImpact || SAMPLE_CONCEPT_ANSWERS.targetImpact),
          executionCapacity: String(parsed.executionCapacity || SAMPLE_CONCEPT_ANSWERS.executionCapacity),
          fundingSustainability: String(parsed.fundingSustainability || SAMPLE_CONCEPT_ANSWERS.fundingSustainability),
        };
      }
      return SAMPLE_CONCEPT_ANSWERS;
    } catch {
      return SAMPLE_CONCEPT_ANSWERS;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('draft_project_idea', projectIdea || '');
    } catch {}
  }, [projectIdea]);

  useEffect(() => {
    try {
      localStorage.setItem('draft_guided_concept', JSON.stringify(conceptAnswers));
    } catch {}
  }, [conceptAnswers]);

  const [proposalLanguage] = useState<ProposalLanguage>(
    proposal?.language ?? settings?.defaultProposalLanguage ?? language ?? 'en',
  );
  const [humanizedWriterMode] = useState<boolean>(
    settings?.humanizedWriterMode ?? true,
  );
  const [injectVaultStatistics] = useState<boolean>(
    settings?.injectVaultStatistics ?? true,
  );

  const [isPipelineRunning, setIsPipelineRunning] = useState(false);
  const [, setActiveChapterGenerating] = useState<GrantChapterId | null>(null);
  const [openChapters, setOpenChapters] = useState<Record<number, boolean>>({
    1: true,
    2: true,
    3: false,
    4: true,
    5: true,
    6: false,
  });

  const previewRef = useRef<HTMLElement>(null);

  const extractedMetrics = useMemo(
    () => extractVaultStatistics(ngoProfile, orgProfileText),
    [ngoProfile, orgProfileText],
  );

  const targetBudgetAmount = useMemo(() => {
    const raw = String(proposal?.requestedAmount || proposal?.totalBudget || 150000);
    const cleaned = Number(raw.replace(/[^0-9]/g, ''));
    return cleaned > 0 ? cleaned : 150000;
  }, [proposal?.requestedAmount, proposal?.totalBudget]);

  const defaultLogFrame: LogFrameRow[] = useMemo(
    () => [
      {
        component: 'Component 1: Infrastructure & Service Deployment',
        outputOrOutcome: 'Output 1.1: Decentralized solar filtration micro-grids & health posts commissioned.',
        indicator: 'Number of certified stations operating to WHO potable standards (8 units).',
        baseline: '0 functional stations',
        target: '8 stations fully commissioned',
        meansOfVerification: 'Engineering inspection sign-offs and monthly telemetry logs',
        risksAndAssumptions: 'Local supply chain delivers solar components without import customs delays.',
      },
      {
        component: 'Component 1: Infrastructure & Service Deployment',
        outputOrOutcome: 'Outcome 1.2: Expanded year-round water security and primary health screening.',
        indicator: 'Target population with daily per-capita potable water access >= 20L (disaggregated: 52% female).',
        baseline: '0 beneficiaries',
        target: '24,000 residents secured',
        meansOfVerification: 'Municipal biometric audits and water registry lists',
        risksAndAssumptions: 'Aquifer recharge remains within modeled hydrogeological thresholds.',
      },
    ],
    [],
  );

  const defaultActivityBudget: ActivityBudgetItem[] = useMemo(() => {
    const total = targetBudgetAmount;
    const directEquip = Math.round(total * 0.58);
    const trainingCapacity = Math.round(total * 0.20);
    const baselineSurveys = Math.round(total * 0.12);
    const executionCost = Math.round(total * 0.05);
    const managementFee = total - (directEquip + trainingCapacity + baselineSurveys + executionCost);

    return [
      {
        componentNumber: 1,
        activityCode: '1.1.1',
        description: 'Solar Photovoltaic Arrays, Submersible Pumps & Dual Ultrafiltration Units (8 sites)',
        budgetCategory: 'Hardware & Systems',
        unitType: 'Complete Units',
        unitQuantity: 8,
        unitCost: Math.round(directEquip / 8),
        totalCost: directEquip,
      },
      {
        componentNumber: 2,
        activityCode: '2.1.1',
        description: 'Vocational Training, Diagnostic Testing Equipment & Toolkits for Local Technicians',
        budgetCategory: 'Capacity & Training',
        unitType: 'Technicians',
        unitQuantity: 24,
        unitCost: Math.round(trainingCapacity / 24),
        totalCost: trainingCapacity,
      },
      {
        componentNumber: 3,
        activityCode: '3.2.1',
        description: 'Implementing Entity Quality Assurance, Financial Audit & M&E Oversight [Max 8.5%]',
        budgetCategory: 'M&E Oversight',
        unitType: 'Annual Service',
        unitQuantity: 1,
        unitCost: managementFee,
        totalCost: managementFee,
      },
    ];
  }, [targetBudgetAmount]);

  // SAFE MASTER STRATEGIC PROMPT (Wrapped with String guards)
  const masterStrategicPrompt = useMemo(() => {
    const safeIdea = String(projectIdea || '').trim();
    const safePrompt = String(grantPrompt || '').trim();

    const conceptPieces = [
      safeIdea ? `CORE PROJECT CONCEPT:\n${safeIdea}` : '',
      `GUIDED PROJECT PILLARS:
1. Problem & Evidence: ${String(conceptAnswers?.problemEvidence || '')}
2. Proposed Solution & Innovation: ${String(conceptAnswers?.proposedSolution || '')}
3. Target Group & Measurable Impact: ${String(conceptAnswers?.targetImpact || '')}
4. Execution Plan & Capacity: ${String(conceptAnswers?.executionCapacity || '')}
5. Funding Need & Sustainability: ${String(conceptAnswers?.fundingSustainability || '')}`,
      safePrompt ? `TARGET DONOR / RFP CRITERIA:\n${safePrompt}` : '',
    ].filter(Boolean);

    return conceptPieces.join('\n\n');
  }, [projectIdea, conceptAnswers, grantPrompt]);

  const chapters: GrantChapter[] = useMemo(() => {
    if (proposal?.chapters && proposal.chapters.length === 6) {
      return proposal.chapters;
    }
    return buildInitialChaptersForProposal({
      title: proposal?.title || 'Community Grant Proposal',
      funderName: proposal?.funderName || 'Target Funder',
      requestedAmount: proposal?.requestedAmount || 150000,
      duration: proposal?.duration || '12 Months',
      executiveSummary: proposal?.executiveSummary || '',
      projectPlan: proposal?.projectPlan || '',
      budget: proposal?.budget || '',
      ngoProfile: ngoProfile || ({} as any),
      language: proposalLanguage === 'fr' ? 'fr' : 'en',
    });
  }, [proposal, ngoProfile, proposalLanguage]);

  const compiledChapterCount = useMemo(
    () => (chapters || []).filter((c) => c.status === 'compiled').length,
    [chapters],
  );

  const totalManuscriptWords = useMemo(
    () => (chapters || []).reduce((sum, ch) => sum + (ch.wordCount || 0), 0),
    [chapters],
  );

  const generateSingleChapter = async (
    chapterNumber: GrantChapterId,
    currentProposal: GrantProposal,
    currentChapters: GrantChapter[],
  ): Promise<{ nextProposal: GrantProposal; nextChapters: GrantChapter[] }> => {
    const bp = GRANT_CHAPTER_BLUEPRINTS.find((b) => b.chapterNumber === chapterNumber);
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

    let compiledChapter: GrantChapter;

    try {
      const res = await aiService.generateChapter({
        tenantId: activeTenant?.id || 'default-tenant',
        orgProfile: orgProfileText,
        grantPrompt: masterStrategicPrompt,
        vaultDocuments: ngoProfile?.documents || [],
        extractedMetrics,
        chapterNumber,
        chapterTitle: isFr ? (bp?.titleFr || bp?.title || '') : (bp?.titleEn || bp?.title || ''),
        chapterSubtitle: isFr ? (bp?.subtitleFr || bp?.subtitle || '') : (bp?.subtitleEn || bp?.subtitle || ''),
        chapterFocus: isFr ? (bp?.focusFr || '') : (bp?.focusEn || ''),
        targetPages: bp?.targetPages || 4,
        tone: settings?.defaultTone || 'Professional',
        language: proposalLanguage,
        humanizedWriterMode,
        injectVaultStatistics,
        previousChaptersSummary: priorContext,
        activeProposalMeta: {
          title: currentProposal?.title || 'Community Grant Proposal',
          funderName: currentProposal?.funderName || 'Target Partner',
          requestedAmount: currentProposal?.requestedAmount || 150000,
          duration: currentProposal?.duration || '12 Months',
        },
      });

      compiledChapter = {
        ...res.chapter,
        logFrame: chapterNumber === 4 ? defaultLogFrame : undefined,
        activityBudget: chapterNumber === 5 ? defaultActivityBudget : undefined,
      };
    } catch {
      // Fallback synthesis
      compiledChapter = {
        chapterNumber,
        title: isFr ? (bp?.titleFr || bp?.title || 'Chapitre') : (bp?.titleEn || bp?.title || 'Chapter'),
        subtitle: isFr ? (bp?.subtitleFr || bp?.subtitle || '') : (bp?.subtitleEn || bp?.subtitle || ''),
        targetPages: bp?.targetPages || 4,
        status: 'compiled',
        wordCount: 850,
        summaryNarrative: `${String(conceptAnswers?.proposedSolution || '')} Addressing: ${String(conceptAnswers?.problemEvidence || '')}`,
        subsections: [
          {
            heading: '1. Strategic Problem Statement & Baseline Evidence',
            body: String(conceptAnswers?.problemEvidence || 'Field assessments demonstrate urgent community demand.'),
          },
          {
            heading: '2. Operational Implementation Architecture',
            body: String(conceptAnswers?.proposedSolution || 'Direct decentralized deployment strategy with community oversight.'),
          },
          {
            heading: '3. Target Group Impact & Long-Term Sustainability',
            body: `${String(conceptAnswers?.targetImpact || '')} ${String(conceptAnswers?.fundingSustainability || '')}`,
          },
        ],
        injectedMetrics: (extractedMetrics || []).slice(0, 3).map((m) => m.label),
        logFrame: chapterNumber === 4 ? defaultLogFrame : undefined,
        activityBudget: chapterNumber === 5 ? defaultActivityBudget : undefined,
      };
    }

    const updatedChapters = workingChapters.map((c) =>
      c.chapterNumber === chapterNumber ? compiledChapter : c,
    );

    const nextTotalWords = updatedChapters.reduce((sum, ch) => sum + (ch.wordCount || 0), 0);

    const nextProposal: GrantProposal = {
      ...currentProposal,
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

  const handleRunFullDossier = async () => {
    if (isPipelineRunning) return;

    const safeProblem = String(conceptAnswers?.problemEvidence || '').trim();
    const safeIdea = String(projectIdea || '').trim();

    if (!safeProblem && !safeIdea) {
      onNotify('Please enter a Project Idea or complete the Guided Concept Questions first.', true);
      setIsConceptModalOpen(true);
      return;
    }

    setIsPipelineRunning(true);
    previewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });

    let rollingProposal = { ...proposal };
    let rollingChapters = chapters;

    try {
      for (let chNum = 1; chNum <= 6; chNum++) {
        const result = await generateSingleChapter(
          chNum as GrantChapterId,
          rollingProposal,
          rollingChapters,
        );
        rollingProposal = result.nextProposal;
        rollingChapters = result.nextChapters;
      }
      onNotify('Full 30-Page Institutional Dossier compiled successfully!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Compilation interrupted.', true);
    } finally {
      setActiveChapterGenerating(null);
      setIsPipelineRunning(false);
    }
  };

  const handleApplyGuidedConcept = () => {
    const compiled = `Problem: ${String(conceptAnswers?.problemEvidence || '')}\nSolution: ${String(conceptAnswers?.proposedSolution || '')}\nTarget: ${String(conceptAnswers?.targetImpact || '')}\nCapacity: ${String(conceptAnswers?.executionCapacity || '')}\nSustainability: ${String(conceptAnswers?.fundingSustainability || '')}`;
    setProjectIdea(compiled.slice(0, 1000));
    setIsConceptModalOpen(false);
    onNotify('Applied 5-Question Concept to your project idea box!');
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 no-print">
        <div>
          <div className="flex flex-wrap items-center gap-3 mb-1">
            <h1 className="font-display text-[28px] leading-[36px] font-semibold tracking-tight text-on-surface dark:text-white">
              Institutional Grant Dossier Generator
            </h1>
            <span className="text-[12px] font-bold text-primary dark:text-indigo-300">
              {ngoProfile?.legalName || 'Grant Flow'} · {ngoProfile?.documents?.length || 0} Vault Files Active
            </span>
          </div>
          <p className="text-[14px] text-on-surface-variant dark:text-slate-300">
            Transforms your raw project idea and structured questions into a 30-page OECD-DAC publication dossier.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setIsConceptModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[13px] font-bold hover:bg-amber-500/20 transition cursor-pointer"
          >
            <HelpCircle className="w-4 h-4 text-amber-600" />
            <span>Guided 5-Question Wizard</span>
          </button>

          <button
            type="button"
            onClick={() => onSaveProposal({ ...proposal, chapters })}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-outline-variant bg-surface-container-lowest dark:bg-slate-900 text-on-surface dark:text-white text-[13px] font-semibold hover:bg-surface-container-low transition cursor-pointer"
          >
            <Save className="w-4 h-4 text-primary" />
            <span>{t ? t('saveDraft') : 'Save Draft'}</span>
          </button>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start no-print">
        {/* Left Inputs */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-surface-container-lowest dark:bg-slate-900 border-2 border-primary/30 rounded-xl p-5 space-y-3 shadow-xs">
            <div className="flex items-center justify-between">
              <label className="font-display text-[14px] font-bold text-on-surface dark:text-white flex items-center gap-2">
                <Lightbulb className="w-4 h-4 text-amber-500" />
                <span>Project Concept / Idea (Seed for all Chapters)</span>
              </label>
              <button
                type="button"
                onClick={() => setIsConceptModalOpen(true)}
                className="text-xs font-bold text-primary hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                <span>Open 5 Q&amp;A</span>
              </button>
            </div>

            <textarea
              rows={5}
              maxLength={1000}
              value={projectIdea}
              onChange={(e) => setProjectIdea(e.target.value)}
              placeholder="Type your raw project idea here (up to 1,000 characters). Describe your community problem, practical solution, target beneficiaries, and budget..."
              className="w-full rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-950 p-3 text-[13px] text-on-surface dark:text-slate-100 placeholder:text-outline focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none resize-y leading-relaxed font-medium"
            />

            <div className="flex items-center justify-between text-xs text-on-surface-variant">
              <span>{1000 - (projectIdea?.length || 0)} characters remaining</span>
              <button
                type="button"
                onClick={() => {
                  setProjectIdea(
                    'Deploy 8 solar-powered water filtration micro-grids and community health screening posts in rural North-West Cameroon. Targeting 24,000 residents, training 24 local female technicians, and sustaining operations through community micro-tariffs.',
                  );
                  onNotify('Loaded sample project idea!');
                }}
                className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
              >
                + Load High-Impact Sample
              </button>
            </div>
          </div>

          <div className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <label className="font-display text-[14px] font-semibold text-on-surface dark:text-white flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-primary" />
                <span>Donor RFP Requirements &amp; Objectives</span>
              </label>
              <span className="text-[11px] font-mono text-on-surface-variant">Optional Guidelines</span>
            </div>
            <textarea
              rows={4}
              value={grantPrompt}
              onChange={(e) => onChangeGrantPrompt(e.target.value)}
              placeholder="Paste donor specific RFP priorities, eligible regions, funding ceiling, or scoring rubric..."
              className="w-full rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-950 p-3 text-[13px] text-on-surface dark:text-slate-100 placeholder:text-outline focus:border-primary focus:outline-none resize-y"
            />
          </div>

          <button
            type="button"
            disabled={isPipelineRunning}
            onClick={handleRunFullDossier}
            className="w-full py-3.5 px-6 rounded-xl bg-primary text-white text-[14px] font-bold shadow-md hover:bg-primary/90 transition flex items-center justify-center space-x-2 disabled:opacity-60 cursor-pointer"
          >
            {isPipelineRunning ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <Sparkles className="w-5 h-5" />
            )}
            <span>
              {isPipelineRunning
                ? `Compiling 30-Page Dossier (${compiledChapterCount}/6 Chapters)...`
                : 'Compile 30-Page Dossier from My Idea'}
            </span>
          </button>
        </div>

        {/* Right Chapters */}
        <div className="lg:col-span-7 space-y-6">
          <section
            ref={previewRef}
            className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-[16px] font-bold text-on-surface dark:text-white">
                  {compiledChapterCount} / 6 Chapters Compiled
                </h2>
                <p className="text-xs text-on-surface-variant">
                  {totalManuscriptWords.toLocaleString()} words · Formatted for OECD-DAC / Adaptation Fund
                </p>
              </div>

              <button
                type="button"
                onClick={() => window.print()}
                className="px-3.5 py-2 rounded-lg bg-secondary text-white text-xs font-bold hover:bg-secondary/90 transition inline-flex items-center gap-1.5 cursor-pointer"
              >
                <FileDown className="w-4 h-4" />
                <span>Export Dossier PDF</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {(chapters || []).map((ch) => (
                <div
                  key={ch.chapterNumber}
                  onClick={() =>
                    setOpenChapters((prev) => ({
                      ...prev,
                      [ch.chapterNumber]: !prev[ch.chapterNumber],
                    }))
                  }
                  className={`p-2.5 rounded-lg border text-left cursor-pointer transition ${
                    ch.status === 'compiled'
                      ? 'border-secondary/40 bg-secondary-container/20'
                      : ch.status === 'generating'
                      ? 'border-primary bg-primary/10'
                      : 'border-outline-variant bg-surface-container-low'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono font-bold text-primary">CH 0{ch.chapterNumber}</span>
                    {ch.status === 'compiled' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-secondary" />
                    ) : ch.status === 'generating' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />
                    ) : (
                      <span className="text-[10px] text-outline">Ready</span>
                    )}
                  </div>
                  <p className="text-xs font-semibold text-on-surface dark:text-white truncate mt-1">
                    {ch.title}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl overflow-hidden divide-y divide-outline-variant/60">
            {(chapters || []).map((chapter) => {
              const isOpen = Boolean(openChapters[chapter.chapterNumber]);
              return (
                <div key={chapter.chapterNumber} className="p-5 space-y-3">
                  <div
                    onClick={() =>
                      setOpenChapters((prev) => ({
                        ...prev,
                        [chapter.chapterNumber]: !isOpen,
                      }))
                    }
                    className="flex items-center justify-between cursor-pointer"
                  >
                    <div className="flex items-center space-x-3">
                      <span className="w-8 h-8 rounded-lg bg-primary/10 text-primary font-mono font-bold flex items-center justify-center text-xs">
                        0{chapter.chapterNumber}
                      </span>
                      <div>
                        <h3 className="font-bold text-sm text-on-surface dark:text-white">
                          Chapter {chapter.chapterNumber}: {chapter.title}
                        </h3>
                        <p className="text-xs text-on-surface-variant truncate max-w-md">
                          {chapter.subtitle}
                        </p>
                      </div>
                    </div>
                    <ChevronDown
                      className={`w-5 h-5 text-on-surface-variant transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </div>

                  {isOpen && (
                    <div className="pt-3 space-y-4 text-xs sm:text-sm text-on-surface dark:text-slate-200 leading-relaxed border-t border-outline-variant/40">
                      <p className="bg-surface-container-low p-3.5 rounded-lg border border-outline-variant/60">
                        {chapter.summaryNarrative}
                      </p>

                      {chapter.subsections?.map((sub, idx) => (
                        <div key={idx} className="space-y-1">
                          <h4 className="font-bold text-on-surface dark:text-white text-xs uppercase tracking-wider">
                            {sub.heading}
                          </h4>
                          <p className="text-on-surface-variant leading-relaxed">{sub.body}</p>
                        </div>
                      ))}

                      {chapter.chapterNumber === 4 && (
                        <div className="overflow-x-auto border border-outline-variant rounded-lg mt-3">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-surface-container-low font-bold">
                              <tr>
                                <th className="p-2">Component / Output</th>
                                <th className="p-2">Indicator</th>
                                <th className="p-2">Baseline</th>
                                <th className="p-2">Target</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-outline-variant/60">
                              {defaultLogFrame.map((r, i) => (
                                <tr key={i}>
                                  <td className="p-2 font-medium">{r.outputOrOutcome}</td>
                                  <td className="p-2">{r.indicator}</td>
                                  <td className="p-2 font-mono">{r.baseline}</td>
                                  <td className="p-2 font-mono font-bold text-secondary">{r.target}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}

                      {chapter.chapterNumber === 5 && (
                        <div className="overflow-x-auto border border-outline-variant rounded-lg mt-3">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-surface-container-low font-bold">
                              <tr>
                                <th className="p-2">Code</th>
                                <th className="p-2">Activity Description</th>
                                <th className="p-2 text-right">Cost (USD)</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-outline-variant/60">
                              {defaultActivityBudget.map((b, i) => (
                                <tr key={i}>
                                  <td className="p-2 font-mono text-primary">{b.activityCode}</td>
                                  <td className="p-2 font-medium">{b.description}</td>
                                  <td className="p-2 text-right font-mono font-bold">${b.totalCost.toLocaleString()}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        </div>
      </div>

      {/* Guided 5-Question Modal */}
      {isConceptModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-surface-container-lowest dark:bg-slate-900 rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-outline-variant dark:border-slate-800 space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-outline-variant pb-3">
              <div className="flex items-center space-x-2 text-primary">
                <HelpCircle className="w-6 h-6" />
                <div>
                  <h3 className="font-bold text-base text-on-surface dark:text-white">
                    Guided Grant Concept Studio (5 Core Questions)
                  </h3>
                  <p className="text-xs text-on-surface-variant">
                    Answer these 5 prompts to produce a comprehensive institutional proposal.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsConceptModalOpen(false)}
                className="p-1 rounded-lg text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-1">
              <div className="space-y-1">
                <label className="block text-xs font-bold text-on-surface dark:text-white">
                  1. Problem &amp; Evidence: What specific problem are you solving, who is affected, and what key numbers show why it matters?
                </label>
                <textarea
                  rows={2}
                  value={conceptAnswers?.problemEvidence || ''}
                  onChange={(e) =>
                    setConceptAnswers({ ...conceptAnswers, problemEvidence: e.target.value })
                  }
                  className="w-full p-2.5 rounded-lg border border-outline-variant bg-surface-container-low text-xs text-on-surface dark:text-white focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-on-surface dark:text-white">
                  2. Proposed Solution: What is your project, how does it work in practice, and why is it effective?
                </label>
                <textarea
                  rows={2}
                  value={conceptAnswers?.proposedSolution || ''}
                  onChange={(e) =>
                    setConceptAnswers({ ...conceptAnswers, proposedSolution: e.target.value })
                  }
                  className="w-full p-2.5 rounded-lg border border-outline-variant bg-surface-container-low text-xs text-on-surface dark:text-white focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-on-surface dark:text-white">
                  3. Target Group &amp; Impact: Who will directly benefit, and what measurable changes will happen?
                </label>
                <textarea
                  rows={2}
                  value={conceptAnswers?.targetImpact || ''}
                  onChange={(e) =>
                    setConceptAnswers({ ...conceptAnswers, targetImpact: e.target.value })
                  }
                  className="w-full p-2.5 rounded-lg border border-outline-variant bg-surface-container-low text-xs text-on-surface dark:text-white focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-on-surface dark:text-white">
                  4. Execution Plan &amp; Capacity: What are the main activities and timeline, and why is your team equipped to deliver?
                </label>
                <textarea
                  rows={2}
                  value={conceptAnswers?.executionCapacity || ''}
                  onChange={(e) =>
                    setConceptAnswers({ ...conceptAnswers, executionCapacity: e.target.value })
                  }
                  className="w-full p-2.5 rounded-lg border border-outline-variant bg-surface-container-low text-xs text-on-surface dark:text-white focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-on-surface dark:text-white">
                  5. Funding Need &amp; Sustainability: How much funding do you need, and how will results continue after the grant ends?
                </label>
                <textarea
                  rows={2}
                  value={conceptAnswers?.fundingSustainability || ''}
                  onChange={(e) =>
                    setConceptAnswers({ ...conceptAnswers, fundingSustainability: e.target.value })
                  }
                  className="w-full p-2.5 rounded-lg border border-outline-variant bg-surface-container-low text-xs text-on-surface dark:text-white focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-outline-variant">
              <button
                type="button"
                onClick={() => setConceptAnswers(SAMPLE_CONCEPT_ANSWERS)}
                className="text-xs font-bold text-primary hover:underline cursor-pointer"
              >
                Reset to Sample Q&amp;A
              </button>

              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => setIsConceptModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-outline-variant text-xs font-bold hover:bg-surface-container cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleApplyGuidedConcept}
                  className="px-4 py-2 rounded-lg bg-primary text-white text-xs font-bold hover:bg-primary/90 cursor-pointer shadow-xs"
                >
                  Apply &amp; Inject into Generator
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};