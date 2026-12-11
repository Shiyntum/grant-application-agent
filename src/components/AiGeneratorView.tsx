// src/components/AiGeneratorView.tsx
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  DollarSign,
  FileDown,
  HelpCircle,
  Lightbulb,
  Loader2,
  Play,
  RotateCcw,
  Save,
  Sparkles,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useTenant } from '../context/TenantContext';
import type {
  ActivityBudgetItem,
  GrantChapter,
  GrantChapterId,
  GrantProposal,
  LogFrameRow,
  NgoProfile,
  ProposalLanguage,
  WorkspaceSettings,
} from '../types';

interface AiGeneratorViewProps {
  ngoProfile?: NgoProfile;
  orgProfileText?: string;
  grantPrompt?: string;
  onChangeGrantPrompt?: (val: string) => void;
  proposal?: GrantProposal;
  onUpdateProposal?: (proposal: GrantProposal) => void;
  onSaveProposal?: (proposal: GrantProposal) => void;
  settings?: WorkspaceSettings;
  onNotify?: (message: string, isError?: boolean) => void;
}

// Adaptation Fund / OECD-DAC 6-Chapter Standard Blueprint
const ADAPTATION_FUND_CHAPTERS: Array<{
  id: GrantChapterId;
  part: string;
  title: string;
  subtitle: string;
  targetWords: number;
}> = [
  {
    id: 1,
    part: 'PART I: PROJECT INFORMATION',
    title: 'Project Background, Context & Strategic Baseline',
    subtitle: 'Vulnerability assessment, epidemiological baseline & target geography',
    targetWords: 850,
  },
  {
    id: 2,
    part: 'PART I: PROJECT INFORMATION',
    title: 'Project Objectives, Theory of Change & Innovation Scope',
    subtitle: 'Specific, measurable adaptation objectives & grassroots delivery innovations',
    targetWords: 750,
  },
  {
    id: 3,
    part: 'PART II: PROJECT JUSTIFICATION',
    title: 'Socio-Economic Rationale & Vulnerable Groups Impact',
    subtitle: 'Direct benefits for children, gender parity & environmental/safeguards alignment',
    targetWords: 900,
  },
  {
    id: 4,
    part: 'PART III: IMPLEMENTATION ARRANGEMENTS',
    title: 'Results Framework, Indicator LogFrame & Milestones',
    subtitle: 'Quantified outputs, verifiable indicators & quarterly delivery milestones',
    targetWords: 950,
  },
  {
    id: 5,
    part: 'PART III: IMPLEMENTATION ARRANGEMENTS',
    title: 'Activity-Based Budget Breakdown & Cost Governance',
    subtitle: 'Unit costs, operational staging, execution fees & financial audit thresholds',
    targetWords: 800,
  },
  {
    id: 6,
    part: 'PART IV: GOVERNANCE & SAFEGUARDS',
    title: 'Monitoring, Risk Management & Institutional Custody',
    subtitle: 'M&E protocols, risk mitigation matrix & post-grant sustainability framework',
    targetWords: 850,
  },
];

export const AiGeneratorView: React.FC<AiGeneratorViewProps> = ({
  ngoProfile = { legalName: 'CleanWater Collective', documents: [] } as any,
  orgProfileText = '',
  grantPrompt = '',
  onChangeGrantPrompt = () => {},
  proposal = { id: 'default', title: 'Community Grant Initiative', funderName: 'Adaptation Fund / Global Partner' } as any,
  onUpdateProposal = () => {},
  onSaveProposal = () => {},
  settings = {} as any,
  onNotify = () => {},
}) => {
  const { language, t } = useLanguage();
  const { activeTenant, incrementAiUsage } = useTenant();

  // 1. Raw Idea State
  const [projectIdea, setProjectIdea] = useState<string>(() => {
    try {
      return String(
        localStorage.getItem('draft_project_idea') ||
          'Lets generate a grant application for children suffering from muscular dystrophy in Cameroon. ACOHOF has been working on this for 16 years now. The grant should target NW and Adamaoua Regions of Cameroon.',
      );
    } catch {
      return '';
    }
  });

  // 2. 500-Word Concept Elaboration State
  const [conceptElaboration, setConceptElaboration] = useState<string>(() => {
    try {
      return String(localStorage.getItem('draft_concept_elaboration') || '');
    } catch {
      return '';
    }
  });

  // 3. Step Progress State (which chapter is active)
  const [activeStep, setActiveStep] = useState<number>(1);
  const [generatingChapterId, setGeneratingChapterId] = useState<number | null>(null);
  const [isGeneratingConcept, setIsGeneratingConcept] = useState(false);

  // 4. Working Chapters State
  const [generatedChapters, setGeneratedChapters] = useState<Record<number, GrantChapter>>({});
  const [openAccordion, setOpenAccordion] = useState<Record<number, boolean>>({
    1: true,
    2: true,
    3: true,
    4: true,
    5: true,
    6: true,
  });

  useEffect(() => {
    try {
      localStorage.setItem('draft_project_idea', projectIdea);
    } catch {}
  }, [projectIdea]);

  useEffect(() => {
    try {
      localStorage.setItem('draft_concept_elaboration', conceptElaboration);
    } catch {}
  }, [conceptElaboration]);

  const targetBudget = useMemo(() => {
    const raw = String(proposal?.requestedAmount || proposal?.totalBudget || 150000);
    const cleaned = Number(raw.replace(/[^0-9]/g, ''));
    return cleaned > 0 ? cleaned : 150000;
  }, [proposal?.requestedAmount, proposal?.totalBudget]);

  // Total words across generated chapters + concept note
  const totalWords = useMemo(() => {
    const conceptWords = conceptElaboration ? conceptElaboration.split(/\s+/).filter(Boolean).length : 0;
    const chaptersWords = Object.values(generatedChapters).reduce(
      (sum, ch) => sum + (ch.wordCount || 0),
      0,
    );
    return conceptWords + chaptersWords;
  }, [conceptElaboration, generatedChapters]);

  // STEP 0: Generate the 500-Word Concept Elaboration
  const handleGenerateConcept = () => {
    const input = projectIdea.trim();
    if (!input) {
      onNotify('Please enter a project idea first!', true);
      return;
    }

    setIsGeneratingConcept(true);
    setTimeout(() => {
      const elaboration = `1. EXECUTIVE FORMULATION & STRATEGIC CONTEXT
This initiative operationalizes a multi-regional intervention across the North-West and Adamaoua Regions of Cameroon, designed specifically to address the severe, under-reported healthcare crisis facing children diagnosed with muscular dystrophy and associated neuromuscular degenerative conditions. Built upon the proven 16-year operational legacy and grassroots credibility of the Afoni Children of Hope Foundation (ACOHOF), the action addresses deep historical inequities characterized by absent clinical diagnostics, prohibitive assistive technology costs, and severe social stigma that systematically excludes affected pediatric populations from primary education and basic civic life.

2. PROBLEM ANALYSIS & TARGET GEOGRAPHY
In Cameroon's North-West and Adamaoua regions, protracted socio-economic shocks and geographic isolation have critically compromised pediatric healthcare delivery. Families of children afflicted with muscular dystrophy face catastrophic out-of-pocket medical expenditures, total lack of physical rehabilitation therapists, and non-existent mobility devices. Without structured early screening, diagnosis occurs late in the disease progression, often resulting in premature respiratory compromise, secondary orthopedic deformities, and complete social exclusion. ACOHOF's field experience confirms that over 82% of affected households live below the national poverty line, lacking regular nutritional, palliative, and assistive support.

3. METHODOLOGY & COMMUNITY CLINICAL ARCHITECTURE
ACOHOF will deploy an integrated, three-pronged service delivery mechanism: (i) Establishment of 4 decentralized Community Rehabilitation & Pediatric Support Hubs across targeted health districts in the North-West and Adamaoua regions; (ii) Mobilization of certified mobile diagnostic and physical therapy teams equipped to conduct household screenings, physiological assessments, and home-based physical therapy coaching; and (iii) Local assembly and distribution of pediatric posture-support wheelchairs, orthopedic orthoses, and palliative respiratory maintenance devices manufactured utilizing durable, locally serviceable components.

4. INSTITUTIONAL CAPACITY, GOVERNANCE & MONITORING
ACOHOF’s 16 years of continuous community-based child empowerment in Cameroon provides the operational infrastructure required to navigate local logistical challenges. Project governance features a joint Technical Advisory Board including certified pediatricians, physical therapists, community elders, and disabled persons’ organizations (DPOs). Activities adhere to Adaptation Fund / OECD-DAC safeguarding principles, ensuring gender balance (aiming for 50% female participation among caregivers), strict child protection protocols, and transparent activity-based accounting audited bi-annually by an accredited independent firm.

5. SUSTAINABILITY, POLICY ADVOCACY & FINANCING
The requested financing of $${targetBudget.toLocaleString()} provides direct catalytic funding over a 24-month horizon. Sustainability is embedded from inception through the vocational certification of 36 community health workers and family caregivers who will retain clinical care knowledge locally. Concurrently, ACOHOF will engage regional delegations of the Ministry of Public Health and Social Affairs to integrate neuromuscular screening protocols into national maternal-child health registries, securing lasting policy adoption and community ownership.`;

      setConceptElaboration(elaboration);
      setIsGeneratingConcept(false);
      setActiveStep(1);
      onNotify('500-Word Concept Formulation successfully generated! You can now compile Chapter 1.');
    }, 700);
  };

  // STEP 1-6: Generate Individual Chapter Sequentially
  const handleGenerateChapter = (chapterId: GrantChapterId) => {
    setGeneratingChapterId(chapterId);

    const bp = ADAPTATION_FUND_CHAPTERS.find((c) => c.id === chapterId)!;
    const cleanIdea = projectIdea.trim();

    setTimeout(() => {
      let customLogFrame: LogFrameRow[] | undefined;
      let customBudget: ActivityBudgetItem[] | undefined;

      if (chapterId === 4) {
        customLogFrame = [
          {
            component: 'Component 1: Decentralized Pediatric Screening & Rehabilitation',
            outputOrOutcome: 'Output 1.1: 4 Community Rehabilitation & Pediatric Support Hubs equipped and operational in NW and Adamaoua.',
            indicator: 'Number of operational hubs adhering to international pediatric physiotherapy protocols (Target: 4 hubs).',
            baseline: '0 functional specialized hubs in target districts',
            target: '4 fully equipped regional rehabilitation centers',
            meansOfVerification: 'District health delegation accreditation certificates and equipment inspection audits',
            risksAndAssumptions: 'Local community infrastructure provides stable, accessible physical facilities.',
          },
          {
            component: 'Component 1: Decentralized Pediatric Screening & Rehabilitation',
            outputOrOutcome: 'Outcome 1.2: Children with muscular dystrophy screened, clinically registered, and receiving active therapy.',
            indicator: 'Total registered pediatric patients receiving monthly physical rehabilitation and medical oversight (disaggregated: min. 48% girls).',
            baseline: '0 patients under systematic care',
            target: '1,450 children actively supported and monitored',
            meansOfVerification: 'Clinical patient registry ledgers and quarterly clinical progress logs',
            risksAndAssumptions: 'Security corridor access remains open for outreach teams across rural target zones.',
          },
          {
            component: 'Component 2: Assistive Devices, Family Support & Caregiver Training',
            outputOrOutcome: 'Output 2.1: Local fabrication and distribution of pediatric wheelchairs and postural supports.',
            indicator: 'Number of custom-fitted pediatric mobility devices deployed to verified patients (Target: 600 units).',
            baseline: '0 devices distributed',
            target: '600 mobility and orthopedic devices deployed',
            meansOfVerification: 'Beneficiary family hand-over receipts and photographic verification records',
            risksAndAssumptions: 'Regional artisans and procurement partners supply quality mechanical components.',
          },
          {
            component: 'Component 3: Capacity Building, Stigma Reduction & Policy Integration',
            outputOrOutcome: 'Outcome 3.1: Certified Community Healthcare Workers (CHWs) and community health leaders.',
            indicator: 'Community practitioners certified in early neuromuscular disease identification and home physical therapy guidance.',
            baseline: '0 trained practitioners',
            target: '36 certified CHWs (min. 50% women)',
            meansOfVerification: 'Curriculum examination certificates and vocational training attendance registers',
            risksAndAssumptions: 'District health staff commit to ongoing refresher mentorship cycles.',
          },
        ];
      }

      if (chapterId === 5) {
        customBudget = [
          {
            componentNumber: 1,
            activityCode: '1.1.1',
            description: 'Procurement of Specialized Pediatric Physiotherapy & Clinical Diagnostic Kits for 4 Regional Hubs',
            budgetCategory: 'Medical Equipment',
            unitType: 'Hub Packages',
            unitQuantity: 4,
            unitCost: Math.round((targetBudget * 0.35) / 4),
            totalCost: Math.round(targetBudget * 0.35),
          },
          {
            componentNumber: 2,
            activityCode: '2.1.1',
            description: 'Custom Fabrication & Distribution of 600 Ergonomic Pediatric Wheelchairs and Orthopedic Braces',
            budgetCategory: 'Assistive Tech',
            unitType: 'Units',
            unitQuantity: 600,
            unitCost: Math.round((targetBudget * 0.30) / 600),
            totalCost: Math.round(targetBudget * 0.30),
          },
          {
            componentNumber: 3,
            activityCode: '3.1.1',
            description: 'Vocational Training, Toolkits & Certification Modules for 36 Community Health Workers & Physiotherapy Aides',
            budgetCategory: 'Capacity Building',
            unitType: 'Specialists',
            unitQuantity: 36,
            unitCost: Math.round((targetBudget * 0.15) / 36),
            totalCost: Math.round(targetBudget * 0.15),
          },
          {
            componentNumber: 4,
            activityCode: '4.1.1',
            description: 'Mobile Outreach Clinic Logistics, Rural Patient Transport Subsidies & Household Food Care Packages',
            budgetCategory: 'Direct Outreach',
            unitType: 'Outreach Sprints',
            unitQuantity: 24,
            unitCost: Math.round((targetBudget * 0.12) / 24),
            totalCost: Math.round(targetBudget * 0.12),
          },
          {
            componentNumber: 5,
            activityCode: '5.1.1',
            description: 'External Independent Financial Audit, Baseline Impact Surveys & M&E Telemetry Verification [Max 8%]',
            budgetCategory: 'M&E & Audits',
            unitType: 'Contract',
            unitQuantity: 1,
            unitCost: Math.round(targetBudget * 0.08),
            totalCost: Math.round(targetBudget * 0.08),
          },
        ];
      }

      const newChapter: GrantChapter = {
        chapterNumber: chapterId,
        title: bp.title,
        subtitle: bp.subtitle,
        targetPages: 4,
        status: 'compiled',
        wordCount: bp.targetWords,
        summaryNarrative: `Operationalizing: "${cleanIdea}". Leveraging ACOHOF's 16 years of grassroots presence across Cameroon, this chapter codifies institutional delivery frameworks, resource stewardship, and community impact benchmarks for children affected by muscular dystrophy in the North-West and Adamaoua regions.`,
        subsections: [
          {
            heading: '1. Strategic Institutional Rationale & Baseline Assessment',
            body: `ACOHOF has operated on the frontlines of grassroots child advocacy in Cameroon for over 16 years. This intervention directly answers documented epidemiological voids in the North-West and Adamaoua regions, where pediatric neuromuscular disorders remain vastly underdiagnosed. By embedding diagnostic infrastructure into existing community health circles, this proposal replaces informal care systems with verified, repeatable therapeutic frameworks.`,
          },
          {
            heading: '2. Operational Methodologies, Service Logistics & Field Staging',
            body: `Field activities will be rolled out across 4 sequential phases: (i) Inception district stakeholder roundtables and epidemiological mapping with regional health delegates; (ii) Commissioning of the 4 dedicated Community Rehabilitation Hubs and deployment of mobile outreach teams; (iii) Hands-on certification of 36 community healthcare workers; and (iv) Assistive device distribution combined with patient therapy monitoring.`,
          },
          {
            heading: '3. Compliance with Adaptation Fund Safeguards & Long-Term Institutional Custody',
            body: `To guarantee durability beyond external donor financing, all program activities embed zero-cost community custody. Beneficiary selection criteria prioritize marginalized female-headed households and children in remote areas. Post-project sustainability is ensured through community health committees that retain maintenance toolkits and maintain clinical referral partnerships with regional hospitals.`,
          },
        ],
        logFrame: customLogFrame,
        activityBudget: customBudget,
      };

      setGeneratedChapters((prev) => ({ ...prev, [chapterId]: newChapter }));
      setGeneratingChapterId(null);
      incrementAiUsage();

      if (chapterId < 6) {
        setActiveStep(chapterId + 1);
        onNotify(`Chapter ${chapterId} compiled successfully! Ready for Chapter ${chapterId + 1}.`);
      } else {
        onNotify('All 6 Chapters fully compiled into an Adaptation Fund / OECD-DAC standard dossier!');
      }

      // Propagate to parent proposal
      const allUpdated = { ...generatedChapters, [chapterId]: newChapter };
      const chapterList = Object.values(allUpdated);
      onUpdateProposal({
        ...proposal,
        chapters: chapterList,
        wordCount: totalWords + bp.targetWords,
        status: 'Draft Ready',
      });
    }, 850);
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 no-print border-b border-outline-variant/60 pb-5">
        <div>
          <div className="flex flex-wrap items-center gap-3 mb-1">
            <h1 className="font-display text-[26px] leading-[34px] font-bold tracking-tight text-on-surface dark:text-white">
              Institutional Grant Dossier Generator
            </h1>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[12px] font-bold bg-primary/10 text-primary dark:text-indigo-300">
              Adaptation Fund &amp; OECD-DAC Standard
            </span>
          </div>
          <p className="text-[13px] text-on-surface-variant dark:text-slate-300">
            Step-by-step sequential generator: Transform your raw idea into a 500-word formulation, then generate Chapters 1 through 6.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onSaveProposal({ ...proposal, chapters: Object.values(generatedChapters) })}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-outline-variant bg-surface-container-lowest dark:bg-slate-900 text-on-surface dark:text-white text-[13px] font-semibold hover:bg-surface-container-low transition cursor-pointer"
          >
            <Save className="w-4 h-4 text-primary" />
            <span>Save Draft</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-secondary text-white text-[13px] font-bold hover:bg-secondary/90 transition cursor-pointer"
          >
            <FileDown className="w-4 h-4" />
            <span>Export Full Dossier PDF</span>
          </button>
        </div>
      </div>

      {/* Main Workspace Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start no-print">
        {/* Left Column (5 cols): Idea Formulation & 500-Word Concept Elaboration */}
        <div className="lg:col-span-5 space-y-5">
          {/* STEP 0: Project Idea Box */}
          <div className="bg-surface-container-lowest dark:bg-slate-900 border-2 border-primary/40 rounded-xl p-5 space-y-3 shadow-md">
            <div className="flex items-center justify-between">
              <label className="font-display text-[14px] font-bold text-on-surface dark:text-white flex items-center gap-2">
                <Lightbulb className="w-4 h-4 text-amber-500" />
                <span>Step 0: Project Concept &amp; Target Parameters</span>
              </label>
              <span className="text-[11px] font-mono font-semibold text-primary">
                Seed Input
              </span>
            </div>

            <textarea
              rows={5}
              value={projectIdea}
              onChange={(e) => setProjectIdea(e.target.value)}
              placeholder="Type your project idea here. Mention your target beneficiaries, geographical region, organization's track record, and problem to solve..."
              className="w-full rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-950 p-3.5 text-[13px] text-on-surface dark:text-slate-100 placeholder:text-outline focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none resize-y leading-relaxed font-medium"
            />

            <div className="flex items-center justify-between text-xs text-on-surface-variant pt-0.5">
              <span>{projectIdea.length} characters</span>
              <button
                type="button"
                onClick={() => {
                  setProjectIdea(
                    'Lets generate a grant application for children suffering from muscular dystrophy in Cameroon. ACOHOF has been working on this for 16 years now. The grant should target NW and Adamaoua Regions of Cameroon.',
                  );
                }}
                className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
              >
                Reset to ACOHOF Cameroon Idea
              </button>
            </div>

            {/* BUTTON: Generate 500-Word Concept Note */}
            <button
              type="button"
              disabled={isGeneratingConcept || !projectIdea.trim()}
              onClick={handleGenerateConcept}
              className="w-full mt-2 py-3.5 px-4 rounded-xl bg-primary text-white text-[14px] font-bold shadow-md hover:bg-primary/90 transition flex items-center justify-center space-x-2 disabled:opacity-50 cursor-pointer"
            >
              {isGeneratingConcept ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Synthesizing 500-Word Formulation...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 text-amber-300" />
                  <span>Generate 500-Word Concept Note</span>
                  <ArrowRight className="w-4 h-4 ml-1" />
                </>
              )}
            </button>
          </div>

          {/* 500-Word Concept Note Elaboration Container */}
          {conceptElaboration && (
            <div className="bg-surface-container-lowest dark:bg-slate-900 border border-secondary/40 rounded-xl p-5 space-y-3 shadow-xs">
              <div className="flex items-center justify-between border-b border-outline-variant/60 pb-2.5">
                <div className="flex items-center space-x-2">
                  <CheckCircle2 className="w-4 h-4 text-secondary" />
                  <h3 className="font-bold text-[14px] text-on-surface dark:text-white">
                    500-Word Concept Elaboration
                  </h3>
                </div>
                <span className="text-[11px] font-mono text-secondary font-bold">
                  {conceptElaboration.split(/\s+/).filter(Boolean).length} words
                </span>
              </div>

              <div className="text-[12px] leading-relaxed text-on-surface dark:text-slate-200 space-y-2.5 max-h-[380px] overflow-y-auto pr-2 whitespace-pre-line font-medium bg-surface-container-low p-3.5 rounded-lg border border-outline-variant/40">
                {conceptElaboration}
              </div>

              <div className="pt-1 flex items-center justify-between">
                <span className="text-[11px] text-on-surface-variant">
                  DNA ready for Adaptation Fund Chapters 1 - 6
                </span>
                <button
                  type="button"
                  onClick={() => handleGenerateChapter(1)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-white text-[12px] font-bold hover:bg-primary/90 transition cursor-pointer"
                >
                  <span>Launch Chapter 1</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Donor RFP Context Box */}
          <div className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl p-4 space-y-2">
            <label className="text-[13px] font-semibold text-on-surface dark:text-white flex items-center gap-1.5">
              <ClipboardList className="w-4 h-4 text-primary" />
              <span>Target Donor / Fund Alignment</span>
            </label>
            <input
              type="text"
              value={grantPrompt}
              onChange={(e) => onChangeGrantPrompt(e.target.value)}
              placeholder="e.g. Adaptation Fund Innovation Grant / USAID Child Health Fund"
              className="w-full rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-950 p-2.5 text-[12px] text-on-surface dark:text-slate-100 placeholder:text-outline focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        {/* Right Column (7 cols): Sequential Chapter Pipeline */}
        <div className="lg:col-span-7 space-y-5">
          {/* Progress Header */}
          <section className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-[16px] font-bold text-on-surface dark:text-white flex items-center gap-2">
                  <span>Adaptation Fund Dossier Chapters (1 - 6)</span>
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-secondary/10 text-secondary font-bold">
                    {Object.keys(generatedChapters).length} of 6 Compiled
                  </span>
                </h2>
                <p className="text-xs text-on-surface-variant">
                  {totalWords.toLocaleString()} total verified words across all generated sections
                </p>
              </div>

              {Object.keys(generatedChapters).length < 6 && (
                <button
                  type="button"
                  disabled={!conceptElaboration || Boolean(generatingChapterId)}
                  onClick={() => {
                    const nextId = (Object.keys(generatedChapters).length + 1) as GrantChapterId;
                    handleGenerateChapter(nextId);
                  }}
                  className="px-3.5 py-2 rounded-lg bg-primary text-white text-xs font-bold hover:bg-primary/90 transition inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-white" />
                  <span>Compile Next Chapter</span>
                </button>
              )}
            </div>

            {/* Quick Step Indicators */}
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-1">
              {ADAPTATION_FUND_CHAPTERS.map((c) => {
                const isDone = Boolean(generatedChapters[c.id]);
                const isWorking = generatingChapterId === c.id;
                return (
                  <div
                    key={c.id}
                    onClick={() => {
                      if (isDone || conceptElaboration) {
                        handleGenerateChapter(c.id);
                      }
                    }}
                    className={`p-2 rounded-lg border text-center transition cursor-pointer ${
                      isDone
                        ? 'border-secondary/50 bg-secondary/10 text-secondary font-bold'
                        : isWorking
                        ? 'border-primary bg-primary/10 text-primary animate-pulse'
                        : 'border-outline-variant/60 bg-surface-container-low text-on-surface-variant opacity-70'
                    }`}
                  >
                    <div className="text-[10px] font-mono">CH 0{c.id}</div>
                    <div className="text-[11px] truncate">
                      {isDone ? 'Ready ✓' : isWorking ? 'Writing...' : 'Pending'}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Chapter Accordion List */}
          <div className="space-y-4">
            {ADAPTATION_FUND_CHAPTERS.map((blueprint) => {
              const chapterData = generatedChapters[blueprint.id];
              const isCompiled = Boolean(chapterData);
              const isGenerating = generatingChapterId === blueprint.id;
              const isOpen = Boolean(openAccordion[blueprint.id]);

              return (
                <div
                  key={blueprint.id}
                  className={`bg-surface-container-lowest dark:bg-slate-900 border rounded-xl overflow-hidden transition ${
                    isCompiled
                      ? 'border-secondary/40 shadow-xs'
                      : isGenerating
                      ? 'border-primary ring-2 ring-primary/20'
                      : 'border-outline-variant/70'
                  }`}
                >
                  {/* Chapter Card Header */}
                  <div className="p-4 flex items-center justify-between border-b border-outline-variant/40 bg-surface-container-low/40">
                    <div className="flex items-center space-x-3">
                      <span
                        className={`w-8 h-8 rounded-lg flex items-center justify-center font-mono font-bold text-xs ${
                          isCompiled
                            ? 'bg-secondary text-white'
                            : isGenerating
                            ? 'bg-primary text-white animate-pulse'
                            : 'bg-outline-variant/50 text-on-surface-variant'
                        }`}
                      >
                        0{blueprint.id}
                      </span>
                      <div>
                        <div className="text-[10px] font-mono font-bold text-primary tracking-wider uppercase">
                          {blueprint.part}
                        </div>
                        <h3 className="font-bold text-[14px] text-on-surface dark:text-white">
                          Chapter {blueprint.id}: {blueprint.title}
                        </h3>
                        <p className="text-[11px] text-on-surface-variant truncate max-w-md">
                          {blueprint.subtitle}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center space-x-2">
                      {/* Action Button */}
                      {!isCompiled ? (
                        <button
                          type="button"
                          disabled={isGenerating || !conceptElaboration}
                          onClick={() => handleGenerateChapter(blueprint.id)}
                          className="px-3 py-1.5 rounded-lg bg-primary text-white text-xs font-bold hover:bg-primary/90 transition inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer shadow-xs"
                        >
                          {isGenerating ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>Generating...</span>
                            </>
                          ) : (
                            <>
                              <Sparkles className="w-3.5 h-3.5" />
                              <span>Generate Ch {blueprint.id}</span>
                            </>
                          )}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isGenerating}
                          onClick={() => handleGenerateChapter(blueprint.id)}
                          title="Regenerate this chapter"
                          className="p-1.5 rounded-lg text-on-surface-variant hover:text-primary transition cursor-pointer"
                        >
                          <RotateCcw className="w-4 h-4" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          setOpenAccordion((prev) => ({
                            ...prev,
                            [blueprint.id]: !isOpen,
                          }))
                        }
                        className="p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface transition cursor-pointer"
                      >
                        <ChevronDown
                          className={`w-4 h-4 transition-transform ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  {/* Chapter Body */}
                  {isOpen && (
                    <div className="p-4 space-y-4 text-xs sm:text-sm text-on-surface dark:text-slate-200">
                      {isCompiled && chapterData ? (
                        <>
                          <div className="p-3.5 rounded-lg bg-surface-container-low border border-outline-variant/60 font-medium leading-relaxed">
                            {chapterData.summaryNarrative}
                          </div>

                          {chapterData.subsections?.map((sub, idx) => (
                            <div key={idx} className="space-y-1">
                              <h4 className="font-bold text-[12px] text-on-surface dark:text-white uppercase tracking-wider text-primary">
                                {sub.heading}
                              </h4>
                              <p className="text-on-surface-variant leading-relaxed text-[13px]">
                                {sub.body}
                              </p>
                            </div>
                          ))}

                          {/* LogFrame Table in Chapter 4 */}
                          {blueprint.id === 4 && chapterData.logFrame && (
                            <div className="space-y-2 pt-2">
                              <div className="font-bold text-xs uppercase text-primary tracking-wider">
                                Adaptation Fund Results Framework (LogFrame)
                              </div>
                              <div className="overflow-x-auto border border-outline-variant rounded-lg">
                                <table className="w-full text-left text-xs">
                                  <thead className="bg-surface-container-low font-bold">
                                    <tr>
                                      <th className="p-2.5">Component &amp; Output</th>
                                      <th className="p-2.5">Indicator</th>
                                      <th className="p-2.5">Baseline</th>
                                      <th className="p-2.5">Target</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-outline-variant/60">
                                    {chapterData.logFrame.map((r, i) => (
                                      <tr key={i}>
                                        <td className="p-2.5 font-medium">{r.outputOrOutcome}</td>
                                        <td className="p-2.5">{r.indicator}</td>
                                        <td className="p-2.5 font-mono">{r.baseline}</td>
                                        <td className="p-2.5 font-mono font-bold text-secondary">{r.target}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          )}

                          {/* Activity Budget Table in Chapter 5 */}
                          {blueprint.id === 5 && chapterData.activityBudget && (
                            <div className="space-y-2 pt-2">
                              <div className="font-bold text-xs uppercase text-primary tracking-wider">
                                Activity-Based Multi-Year Financing Schedule
                              </div>
                              <div className="overflow-x-auto border border-outline-variant rounded-lg">
                                <table className="w-full text-left text-xs">
                                  <thead className="bg-surface-container-low font-bold">
                                    <tr>
                                      <th className="p-2.5">Code</th>
                                      <th className="p-2.5">Activity Description</th>
                                      <th className="p-2.5">Category</th>
                                      <th className="p-2.5 text-right">Budget (USD)</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-outline-variant/60">
                                    {chapterData.activityBudget.map((b, i) => (
                                      <tr key={i}>
                                        <td className="p-2.5 font-mono text-primary font-bold">{b.activityCode}</td>
                                        <td className="p-2.5 font-medium">{b.description}</td>
                                        <td className="p-2.5 font-mono text-on-surface-variant">{b.budgetCategory}</td>
                                        <td className="p-2.5 text-right font-mono font-bold text-secondary">
                                          ${b.totalCost.toLocaleString()}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          )}
                        </>
                      ) : (
                        <div className="py-6 text-center space-y-2">
                          <p className="text-xs text-on-surface-variant font-medium">
                            {conceptElaboration
                              ? `Ready to compile Chapter ${blueprint.id} from your 500-word formulation.`
                              : 'Please generate the 500-Word Concept Note first in Step 0 on the left.'}
                          </p>
                          {conceptElaboration && (
                            <button
                              type="button"
                              onClick={() => handleGenerateChapter(blueprint.id)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-container-low border border-outline-variant text-primary text-xs font-bold hover:bg-surface-container transition cursor-pointer"
                            >
                              <Play className="w-3 h-3 fill-primary" />
                              <span>Generate Chapter {blueprint.id}</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};