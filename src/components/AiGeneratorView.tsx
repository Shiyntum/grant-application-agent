// src/components/AiGeneratorView.tsx
import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Bot,
  Building2,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  FileCheck,
  FileDown,
  Info,
  Key,
  Layers,
  Lightbulb,
  Loader2,
  Lock,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { useTenant } from '../context/TenantContext';
import {
  FieldInputType,
  ReviewStatus,
  StepPageSchema,
  SubmissionAuditRecord,
  SubmissionFormField,
  WizardSubmissionSession,
} from '../types/agentSubmission';
import { callResilientGemini } from '../lib/geminiAgentEngine';
import type { GrantProposal, NgoProfile, WorkspaceSettings } from '../types';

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

const CURRENT_SCHEMA_VERSION = 2;

function calculateWords(text: string): number {
  if (!text) return 0;
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function calculateChars(text: string): number {
  if (!text) return 0;
  return text.length;
}

function sanitizeUrl(raw: string): string {
  if (!raw) return '';
  const str = String(raw).trim();
  const lastHttps = str.lastIndexOf('https://');
  if (lastHttps > 0) return str.substring(lastHttps).trim();
  const lastHttp = str.lastIndexOf('http://');
  if (lastHttp > 0) return str.substring(lastHttp).trim();
  return str.trim();
}

function getInitialMultiStepSchema(orgName: string): StepPageSchema[] {
  return [
    {
      stepId: 'step_1_admin',
      stepNumber: 1,
      title: 'Organization & Institutional Eligibility',
      description: 'Core institutional registry and Authorized Organizational Representative (AOR) data.',
      fingerprint: 'fp_step_1_init',
      isCompleted: false,
      isValidated: false,
      fields: [
        {
          id: 'org_legal_name',
          name: 'organizationLegalName',
          label: 'Legal Registered Entity Name',
          type: 'text',
          category: 'administrative',
          rules: { required: true, maxChars: 200 },
          suggestedAnswer: orgName,
          confidenceScore: 1.0,
          vaultProvenanceKey: 'Institutional Constitution & Registration',
          reviewStatus: 'auto_populated',
          needsHumanReview: false,
          lastModified: new Date().toISOString(),
        },
        {
          id: 'org_tax_id',
          name: 'taxIdOrEin',
          label: 'Official Registration / Non-Profit Tax Identification Number',
          type: 'text',
          category: 'administrative',
          rules: { required: true, maxChars: 100 },
          suggestedAnswer: 'REG-NO: NW/028/E.29/1111/VOL.8/APP/2010',
          confidenceScore: 0.98,
          vaultProvenanceKey: 'Governance Registry',
          reviewStatus: 'auto_populated',
          needsHumanReview: false,
          lastModified: new Date().toISOString(),
        },
        {
          id: 'lead_contact_aor',
          name: 'leadContactAor',
          label: 'Lead Principal Investigator / Authorized Representative Name & Title',
          type: 'text',
          category: 'administrative',
          rules: { required: true, maxChars: 150 },
          suggestedAnswer: 'Dr. Julius Afoni, Executive Director & Project Lead',
          confidenceScore: 0.95,
          vaultProvenanceKey: 'Personnel Manifest',
          reviewStatus: 'auto_populated',
          needsHumanReview: false,
          lastModified: new Date().toISOString(),
        },
      ],
    },
    {
      stepId: 'step_2_technical',
      stepNumber: 2,
      title: 'Technical Narrative & Methodology',
      description: 'Project abstract, quantifiable objectives, and direct community interventions.',
      fingerprint: 'fp_step_2_init',
      isCompleted: false,
      isValidated: false,
      fields: [
        {
          id: 'narrative_title',
          name: 'projectTitle',
          label: 'Descriptive Title of Proposed Initiative',
          type: 'text',
          category: 'technical_narrative',
          rules: { required: true, maxWords: 30 },
          suggestedAnswer: '',
          confidenceScore: 0.85,
          reviewStatus: 'pending',
          needsHumanReview: false,
          lastModified: new Date().toISOString(),
        },
        {
          id: 'narrative_executive_summary',
          name: 'executiveSummary',
          label: 'Executive Summary & Statement of Problem (Max 500 words)',
          type: 'textarea',
          category: 'technical_narrative',
          rules: { required: true, maxWords: 500 },
          suggestedAnswer: '',
          confidenceScore: 0.85,
          reviewStatus: 'pending',
          needsHumanReview: true,
          lastModified: new Date().toISOString(),
        },
        {
          id: 'narrative_aims',
          name: 'specificAims',
          label: 'Specific Aims, Hypotheses & Target Beneficiary Metrics',
          type: 'textarea',
          category: 'technical_narrative',
          rules: { required: true, maxWords: 600 },
          suggestedAnswer: '',
          confidenceScore: 0.82,
          reviewStatus: 'pending',
          needsHumanReview: true,
          lastModified: new Date().toISOString(),
        },
      ],
    },
    {
      stepId: 'step_3_financial',
      stepNumber: 3,
      title: 'Financial Budget & Compliance',
      description: 'Cost justifications, itemized budget line items, and risk mitigation safeguards.',
      fingerprint: 'fp_step_3_init',
      isCompleted: false,
      isValidated: false,
      fields: [
        {
          id: 'financial_total_request',
          name: 'totalBudgetRequest',
          label: 'Total Funding Amount Requested (USD)',
          type: 'number',
          category: 'financial',
          rules: { required: true },
          suggestedAnswer: '75000',
          confidenceScore: 0.9,
          vaultProvenanceKey: 'Historical Project Ledgers',
          reviewStatus: 'auto_populated',
          needsHumanReview: false,
          lastModified: new Date().toISOString(),
        },
        {
          id: 'financial_narrative_justification',
          name: 'budgetNarrative',
          label: 'Itemized Allocation Justification & Indirect Cost Ratio (Max 400 words)',
          type: 'textarea',
          category: 'financial',
          rules: { required: true, maxWords: 400 },
          suggestedAnswer: '',
          confidenceScore: 0.8,
          reviewStatus: 'pending',
          needsHumanReview: true,
          lastModified: new Date().toISOString(),
        },
      ],
    },
  ];
}

export const AiGeneratorView: React.FC<AiGeneratorViewProps> = ({
  ngoProfile = { legalName: 'Afoni Children of Hope Foundation (ACOHOF)', documents: [] } as any,
  orgProfileText = '',
  onNotify = () => {},
}) => {
  const { incrementAiUsage } = useTenant();
  const realOrgName = ngoProfile?.legalName || 'Afoni Children of Hope Foundation (ACOHOF)';

  // Gemini API Key Management
  const [apiKey, setApiKey] = useState<string>(() => {
    try {
      return (
        localStorage.getItem('gemini_api_key_custom') ||
        (import.meta as any).env?.VITE_GEMINI_API_KEY ||
        (import.meta as any).env?.GEMINI_API_KEY ||
        ''
      );
    } catch {
      return '';
    }
  });

  const [showKeyModal, setShowKeyModal] = useState(false);
  const [rateLimitBanner, setRateLimitBanner] = useState<string | null>(null);

  // Backward Compatible Storage Migration to Step-Based Session
  const [wizardSession, setWizardSession] = useState<WizardSubmissionSession>(() => {
    try {
      const v2Data = localStorage.getItem('draft_wizard_session_v2');
      if (v2Data) {
        const parsed: WizardSubmissionSession = JSON.parse(v2Data);
        if (parsed.schemaVersion === CURRENT_SCHEMA_VERSION && Array.isArray(parsed.steps)) {
          return parsed;
        }
      }

      // Lossless backward-compatible migration from legacy v1 flat questions
      const legacyRaw = localStorage.getItem('draft_scraped_fields_agent');
      if (legacyRaw) {
        const legacyFields = JSON.parse(legacyRaw);
        if (Array.isArray(legacyFields) && legacyFields.length > 0) {
          const migratedFields: SubmissionFormField[] = legacyFields.map((f: any) => ({
            id: f.id || `field_${Math.random()}`,
            name: f.rawTitle || 'Field',
            label: f.label || 'Question',
            type: f.charLimit && f.charLimit < 120 ? 'text' : 'textarea',
            category: 'technical_narrative',
            rules: {
              required: Boolean(f.required),
              maxChars: f.charLimit,
              maxWords: f.wordLimit,
            },
            suggestedAnswer: f.suggestedAnswer || '',
            confidenceScore: 0.85,
            reviewStatus: f.isFilled ? 'auto_populated' : 'pending',
            needsHumanReview: Boolean(f.isFilled),
            lastModified: new Date().toISOString(),
          }));

          const initialSteps = getInitialMultiStepSchema(realOrgName);
          initialSteps[1].fields = migratedFields;

          return {
            schemaVersion: CURRENT_SCHEMA_VERSION,
            sessionId: `sess_${Date.now()}`,
            funderName: 'General Funder Agency',
            portalUrl: localStorage.getItem('draft_form_scrape_url_agent') || '',
            currentStepIndex: 1,
            isPausedForAuth: false,
            steps: initialSteps,
            auditLog: [],
            updatedAt: new Date().toISOString(),
          };
        }
      }
    } catch (err) {
      console.warn('Session migration warning:', err);
    }

    return {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      sessionId: `sess_${Date.now()}`,
      funderName: 'Global Health & Community Resilience Emergency Fund',
      portalUrl: '',
      currentStepIndex: 0,
      isPausedForAuth: false,
      steps: getInitialMultiStepSchema(realOrgName),
      auditLog: [],
      updatedAt: new Date().toISOString(),
    };
  });

  // Project Idea Narrative
  const [projectIdea, setProjectIdea] = useState<string>(() => {
    try {
      return (
        localStorage.getItem('draft_project_idea_agent') ||
        'Provision of mobile diagnostic testing, essential medicines, maternal health support, and clean water distribution for 1,200 vulnerable families and malnourished children in rural agrarian communities. Total requested budget: $75,000 USD over 12 months.'
      );
    } catch {
      return '';
    }
  });

  // Funder Guidelines
  const [donorGuidelines, setDonorGuidelines] = useState<string>(() => {
    try {
      return (
        localStorage.getItem('draft_donor_guidelines_agent') ||
        'FUNDER CRITERIA:\n1. Adhere strictly to word limits.\n2. Plain English, zero academic jargon.\n3. Ground all outcomes in verifiable local baseline data.'
      );
    } catch {
      return '';
    }
  });

  // Active step & UI flags
  const activeStep = wizardSession.steps[wizardSession.currentStepIndex] || wizardSession.steps[0];
  const [isProcessingStep, setIsProcessingStep] = useState(false);
  const [agentStepStatus, setAgentStepStatus] = useState<string>('');
  const [activeCopilotFieldId, setActiveCopilotFieldId] = useState<string | null>(null);
  const [copilotInstruction, setCopilotInstruction] = useState<{ [id: string]: string }>({});
  const [isCopilotThinking, setIsCopilotThinking] = useState(false);
  const [showPreSubmitModal, setShowPreSubmitModal] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Persistence Hook
  useEffect(() => {
    try {
      localStorage.setItem('draft_wizard_session_v2', JSON.stringify(wizardSession));
      localStorage.setItem('draft_project_idea_agent', projectIdea);
      localStorage.setItem('draft_donor_guidelines_agent', donorGuidelines);
      if (wizardSession.portalUrl) {
        localStorage.setItem('draft_form_scrape_url_agent', wizardSession.portalUrl);
      }
    } catch {}
  }, [wizardSession, projectIdea, donorGuidelines]);

  // Provenance Knowledge String
  const vaultSummary = useMemo(() => {
    const docs = ngoProfile?.documents || [];
    if (docs.length === 0) return 'Institutional Constitution, Financial Audits, 5-Year Impact Survey';
    return docs.map((d) => `${d.name} (${d.category || 'Institutional'})`).join(', ');
  }, [ngoProfile]);

  // Record Audit Trail Action
  const recordAudit = (
    stepNumber: number,
    fieldId: string,
    action: SubmissionAuditRecord['action'],
    previousValue: string,
    newValue: string,
    source: SubmissionAuditRecord['source']
  ) => {
    const record: SubmissionAuditRecord = {
      id: `audit_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      timestamp: new Date().toISOString(),
      stepNumber,
      fieldId,
      action,
      previousValue,
      newValue,
      source,
    };
    setWizardSession((prev) => ({
      ...prev,
      auditLog: [record, ...prev.auditLog.slice(0, 99)],
      updatedAt: new Date().toISOString(),
    }));
  };

  // Run Deterministic Agent Fill for the CURRENT Active Step
  const handleSynthesizeStepAnswers = async () => {
    if (!projectIdea.trim()) {
      onNotify('Please provide your Core Project Concept first.', true);
      return;
    }

    setIsProcessingStep(true);
    setRateLimitBanner(null);

    const stepFields = [...activeStep.fields];

    for (let i = 0; i < stepFields.length; i++) {
      const field = stepFields[i];

      // Skip already approved fields unless explicitly empty
      if (field.reviewStatus === 'approved' && field.suggestedAnswer.trim()) {
        continue;
      }

      setAgentStepStatus(`Formulating Step ${activeStep.stepNumber} [${i + 1}/${stepFields.length}]: "${field.label.slice(0, 28)}..."`);

      let ruleConstraint = '';
      if (field.rules.maxWords) {
        ruleConstraint += `MUST BE AT OR UNDER ${field.rules.maxWords} words. Aim for ${Math.round(field.rules.maxWords * 0.85)} words.`;
      }
      if (field.rules.maxChars) {
        ruleConstraint += ` MUST STRICTLY NOT EXCEED ${field.rules.maxChars} characters.`;
      }

      const prompt = `You are a Principal Grant Application Agent operating in an enterprise portal wizard.
ORGANIZATION APPLICANT: ${realOrgName}
EVIDENCE VAULT DOCUMENTS: ${vaultSummary}
ORGANIZATIONAL PROFILE: ${orgProfileText.slice(0, 500)}

CORE PROJECT PROPOSAL:
${projectIdea}

DONOR CRITERIA & RULES:
${donorGuidelines}

CURRENT STEP: Step ${activeStep.stepNumber}: ${activeStep.title}
QUESTION / FIELD SPECIFICATION:
"${field.label}"
FIELD CATEGORY: ${field.category}
VALIDATION CONSTRAINT: ${ruleConstraint || 'Direct, professional, precise.'}

DIRECTIVE:
1. Provide a substantiated response directly fulfilling the question and constraints.
2. Ground technical claims in the applicant's verified operational baseline.
3. OUTPUT ONLY the final, submission-ready answer text with no surrounding conversational framing.`;

      try {
        const result = await callResilientGemini(
          {
            apiKey,
            prompt,
            temperature: 0.25,
            maxTokens: 1024,
          },
          (warn) => setRateLimitBanner(warn)
        );

        const prevVal = field.suggestedAnswer;
        stepFields[i] = {
          ...field,
          suggestedAnswer: result,
          confidenceScore: 0.92,
          reviewStatus: 'auto_populated',
          needsHumanReview: true,
          lastModified: new Date().toISOString(),
        };

        recordAudit(activeStep.stepNumber, field.id, 'auto_fill', prevVal, result, 'gemini_agent');

        // Update step in-place
        setWizardSession((prev) => {
          const updatedSteps = [...prev.steps];
          updatedSteps[prev.currentStepIndex] = {
            ...updatedSteps[prev.currentStepIndex],
            fields: [...stepFields],
          };
          return { ...prev, steps: updatedSteps };
        });

        await new Promise((r) => setTimeout(r, 450)); // Controlled delay to preserve 15 RPM
      } catch (err: any) {
        console.error(`Field generation error on ${field.id}:`, err);
        setRateLimitBanner(err.message || 'Generation failed on this field.');
      }
    }

    incrementAiUsage();
    setIsProcessingStep(false);
    setAgentStepStatus('');
    onNotify(`Step ${activeStep.stepNumber} fields synthesized. Please review and verify.`);
  };

  // Field In-line Copilot Chat
  const handleExecuteFieldCopilot = async (field: SubmissionFormField) => {
    const instruction = copilotInstruction[field.id]?.trim();
    if (!instruction) return;

    setIsCopilotThinking(true);
    setRateLimitBanner(null);

    const prompt = `You are an interactive Grant Writing Copilot editing a specific form field answer.

FIELD LABEL: "${field.label}"
CURRENT VALUE: "${field.suggestedAnswer}"
ORGANIZATION CONTEXT: "${realOrgName}"
PROJECT CORE INTENT: "${projectIdea}"
USER REFINEMENT INSTRUCTION: "${instruction}"
RULES: ${field.rules.maxWords ? `Max ${field.rules.maxWords} words.` : ''} ${field.rules.maxChars ? `Max ${field.rules.maxChars} chars.` : ''}

Output ONLY the revised answer text.`;

    try {
      const revised = await callResilientGemini(
        {
          apiKey,
          prompt,
          temperature: 0.3,
          maxTokens: 1024,
        },
        (warn) => setRateLimitBanner(warn)
      );

      const prev = field.suggestedAnswer;
      recordAudit(activeStep.stepNumber, field.id, 'copilot_refine', prev, revised, 'gemini_agent');

      setWizardSession((prevSession) => {
        const steps = [...prevSession.steps];
        const currentStep = { ...steps[prevSession.currentStepIndex] };
        currentStep.fields = currentStep.fields.map((f) =>
          f.id === field.id
            ? {
                ...f,
                suggestedAnswer: revised,
                reviewStatus: 'auto_populated',
                needsHumanReview: true,
                lastModified: new Date().toISOString(),
              }
            : f
        );
        steps[prevSession.currentStepIndex] = currentStep;
        return { ...prevSession, steps };
      });

      setCopilotInstruction((prev) => ({ ...prev, [field.id]: '' }));
      setActiveCopilotFieldId(null);
      incrementAiUsage();
      onNotify(`Updated "${field.label.slice(0, 24)}..." via Copilot!`);
    } catch (err: any) {
      setRateLimitBanner(err.message || 'Copilot revision failed.');
    } finally {
      setIsCopilotThinking(false);
    }
  };

  // Toggle Human Approval on Field
  const handleToggleFieldApproval = (fieldId: string) => {
    setWizardSession((prev) => {
      const steps = [...prev.steps];
      const step = { ...steps[prev.currentStepIndex] };
      step.fields = step.fields.map((f) => {
        if (f.id === fieldId) {
          const nextStatus: ReviewStatus = f.reviewStatus === 'approved' ? 'auto_populated' : 'approved';
          return {
            ...f,
            reviewStatus: nextStatus,
            needsHumanReview: nextStatus !== 'approved',
          };
        }
        return f;
      });
      steps[prev.currentStepIndex] = step;
      return { ...prev, steps };
    });
  };

  // Direct text edit by user
  const handleDirectFieldChange = (fieldId: string, val: string) => {
    setWizardSession((prev) => {
      const steps = [...prev.steps];
      const step = { ...steps[prev.currentStepIndex] };
      step.fields = step.fields.map((f) => {
        if (f.id === fieldId) {
          return {
            ...f,
            suggestedAnswer: val,
            reviewStatus: 'auto_populated',
            needsHumanReview: false,
            lastModified: new Date().toISOString(),
          };
        }
        return f;
      });
      steps[prev.currentStepIndex] = step;
      return { ...prev, steps };
    });
  };

  // Step Validation & Forward Navigation
  const handleValidateAndProceed = () => {
    const unapprovedCount = activeStep.fields.filter(
      (f) => f.rules.required && (!f.suggestedAnswer.trim() || f.reviewStatus !== 'approved')
    ).length;

    if (unapprovedCount > 0) {
      const confirmSkip = window.confirm(
        `There are ${unapprovedCount} field(s) on this step requiring approval or content. Proceed anyway?`
      );
      if (!confirmSkip) return;
    }

    setWizardSession((prev) => {
      const steps = [...prev.steps];
      steps[prev.currentStepIndex] = {
        ...steps[prev.currentStepIndex],
        isCompleted: true,
        isValidated: true,
      };
      const nextIndex = Math.min(prev.currentStepIndex + 1, steps.length - 1);
      return {
        ...prev,
        currentStepIndex: nextIndex,
        steps,
      };
    });

    onNotify(`Step ${activeStep.stepNumber} verified. Moving to Step ${activeStep.stepNumber + 1}.`);
  };

  // Export Full Submission Dossier (Word format)
  const handleExportWordDoc = () => {
    let stepsHtml = '';

    wizardSession.steps.forEach((step) => {
      stepsHtml += `
        <div style="margin-top: 24pt; border-bottom: 2pt solid #0f2942; padding-bottom: 6pt;">
          <h2 style="font-family: 'Cambria', serif; font-size: 14pt; color: #0f2942; margin: 0;">
            Step ${step.stepNumber}: ${step.title}
          </h2>
          <p style="font-size: 10pt; color: #475569; margin: 2pt 0 0 0;">${step.description || ''}</p>
        </div>
      `;

      step.fields.forEach((f) => {
        const words = calculateWords(f.suggestedAnswer);
        const chars = calculateChars(f.suggestedAnswer);
        stepsHtml += `
          <div style="margin-top: 14pt; page-break-inside: avoid;">
            <p style="font-family: 'Cambria', serif; font-size: 11.5pt; font-weight: bold; color: #0f2942; margin-bottom: 4pt;">
              ${f.label} ${f.rules.required ? '<span style="color: #dc2626;">*</span>' : ''}
            </p>
            <div style="background-color: #f8fafc; border-left: 3pt solid #0f2942; padding: 8pt 12pt; margin-top: 3pt;">
              <p style="font-family: 'Cambria', serif; font-size: 11pt; line-height: 150%; color: #0f172a; margin: 0;">
                ${(f.suggestedAnswer || '[No submission response entered]').replace(/\n/g, '<br/>')}
              </p>
            </div>
            <p style="font-size: 8.5pt; color: #64748b; margin-top: 3pt; font-style: italic;">
              Metrics: ${words} words · ${chars} chars | Review: ${f.reviewStatus.toUpperCase()} ${
          f.vaultProvenanceKey ? `| Source: ${f.vaultProvenanceKey}` : ''
        }
            </p>
          </div>
        `;
      });
    });

    const docContent = `
      <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
      <head>
        <meta charset='utf-8'>
        <title>Grant Application Dossier</title>
        <style>
          @page { size: 8.5in 11in; margin: 1in; }
          body { font-family: 'Cambria', Georgia, serif; font-size: 11pt; line-height: 150%; color: #0f172a; }
          h1 { font-family: 'Cambria', serif; font-size: 18pt; font-weight: bold; color: #0f2942; margin-bottom: 4pt; }
        </style>
      </head>
      <body>
        <div style="border-bottom: 2.5pt solid #0f2942; padding-bottom: 8pt; margin-bottom: 14pt;">
          <h1>${realOrgName}</h1>
          <p style="font-size: 11pt; color: #334155; margin: 0;"><strong>OFFICIAL GRANT APPLICATION SUBMISSION DOSSIER</strong></p>
          <p style="font-size: 9.5pt; color: #64748b; margin: 2pt 0 0 0;">Funder Target: ${
            wizardSession.funderName
          } | Generated: ${new Date().toLocaleDateString()}</p>
        </div>

        <div style="background-color: #f1f5f9; padding: 10pt; margin-bottom: 16pt;">
          <p style="font-size: 10pt; font-weight: bold; margin: 0 0 4pt 0;">Core Project Specification:</p>
          <p style="font-size: 9.5pt; margin: 0;">${projectIdea.replace(/\n/g, '<br/>')}</p>
        </div>

        ${stepsHtml}
      </body>
      </html>
    `;

    const blob = new Blob(['\ufeff', docContent], { type: 'application/msword' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Submission_Dossier_${realOrgName.replace(/[^a-zA-Z0-9]/g, '_')}.doc`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify('Generated Word Submission Dossier with full audit trail metadata!');
  };

  return (
    <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
      {/* Rate-Limit / Degraded-State Banner */}
      {rateLimitBanner && (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3.5 flex items-center justify-between text-amber-700 dark:text-amber-400 text-xs animate-in fade-in duration-200">
          <div className="flex items-center space-x-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span className="font-medium">{rateLimitBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setRateLimitBanner(null)}
            className="text-amber-700 dark:text-amber-400 hover:opacity-75"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* PAUSE / MFA WAF CHECKPOINT BANNER */}
      {wizardSession.isPausedForAuth && (
        <div className="bg-red-500/10 border-2 border-red-500/40 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 rounded-xl bg-red-500/20 text-red-600 dark:text-red-400">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-bold text-sm text-on-surface dark:text-white">
                Human-in-the-Loop Checkpoint: Portal Auth / MFA Challenge Active
              </h4>
              <p className="text-xs text-on-surface-variant">
                The agent paused automated steps. Log in or pass MFA in your browser tab, then resume below.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setWizardSession((prev) => ({ ...prev, isPausedForAuth: false }));
              onNotify('Resumed agent wizard flow.');
            }}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
          >
            <Play className="w-3.5 h-3.5" />
            <span>MFA Complete: Resume Wizard</span>
          </button>
        </div>
      )}

      {/* TOP HEADER & ACTION TOOLBAR */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-outline-variant/60 pb-5">
        <div>
          <div className="flex flex-wrap items-center gap-3 mb-1.5">
            <h1 className="font-display text-2xl font-bold tracking-tight text-on-surface dark:text-white">
              Grant Application Submission Agent
            </h1>
            <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-xs font-bold bg-primary/10 text-primary border border-primary/20">
              <ShieldCheck className="w-3.5 h-3.5 text-primary" />
              Multi-Step Wizard Engine
            </span>
          </div>
          <p className="text-xs sm:text-sm text-on-surface-variant dark:text-slate-300">
            Automates stepped forms with provenance verification, human sign-off, and co-pilot fallback.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() =>
              setWizardSession((prev) => ({
                ...prev,
                isPausedForAuth: !prev.isPausedForAuth,
              }))
            }
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-bold transition cursor-pointer ${
              wizardSession.isPausedForAuth
                ? 'bg-amber-500/20 text-amber-700 border-amber-500/40'
                : 'bg-surface-container-low border-outline-variant text-on-surface dark:text-white hover:bg-surface-container'
            }`}
          >
            {wizardSession.isPausedForAuth ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            <span>{wizardSession.isPausedForAuth ? 'Resume Agent' : 'Pause for Auth/MFA'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowKeyModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-surface-container-low border border-outline-variant text-on-surface dark:text-white text-xs font-bold hover:bg-surface-container transition cursor-pointer"
          >
            <Key className="w-3.5 h-3.5 text-amber-500" />
            <span>{apiKey ? 'Gemini Key Configured' : 'Set Gemini Key'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportWordDoc}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-xs cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>Export Submission (.doc)</span>
          </button>
        </div>
      </div>

      {/* GEMINI KEY MODAL */}
      {showKeyModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface-container-lowest dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-outline-variant space-y-4">
            <div className="flex items-center justify-between border-b border-outline-variant pb-3">
              <div className="flex items-center space-x-2 text-primary">
                <Key className="w-5 h-5 text-amber-500" />
                <h3 className="font-bold text-base text-on-surface dark:text-white">Gemini Production Key</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowKeyModal(false)}
                className="text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-on-surface-variant leading-relaxed">
              Your API key will be saved safely into local browser storage:
            </p>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="AIzaSy..."
              className="w-full p-3 rounded-xl border border-outline-variant bg-surface-container-low text-xs font-mono text-on-surface dark:text-white focus:outline-none focus:border-primary"
            />
            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  const clean = apiKey.trim().replace(/[,; ]+$/, '');
                  setApiKey(clean);
                  localStorage.setItem('gemini_api_key_custom', clean);
                  setShowKeyModal(false);
                  onNotify('Gemini API Key saved.');
                }}
                className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold cursor-pointer"
              >
                Save Key
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STEP PROGRESSION BAR */}
      <div className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant/70 rounded-2xl p-4 shadow-xs">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center space-x-2">
            <Layers className="w-4 h-4 text-primary" />
            <span className="text-xs font-bold text-on-surface dark:text-white">Submission Wizard Flow</span>
          </div>
          <span className="text-[11px] font-mono text-on-surface-variant">
            Step {wizardSession.currentStepIndex + 1} of {wizardSession.steps.length}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {wizardSession.steps.map((st, idx) => {
            const isActive = idx === wizardSession.currentStepIndex;
            const isDone = st.isCompleted;

            return (
              <button
                key={st.stepId}
                type="button"
                onClick={() => setWizardSession((prev) => ({ ...prev, currentStepIndex: idx }))}
                className={`p-3 rounded-xl border text-left transition flex items-start gap-3 cursor-pointer ${
                  isActive
                    ? 'border-primary bg-primary/5 dark:bg-primary/10'
                    : isDone
                    ? 'border-emerald-500/40 bg-emerald-500/5'
                    : 'border-outline-variant/60 bg-surface-container-low dark:bg-slate-950 opacity-75'
                }`}
              >
                <div
                  className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-xs font-bold font-mono mt-0.5 ${
                    isDone
                      ? 'bg-emerald-600 text-white'
                      : isActive
                      ? 'bg-primary text-white'
                      : 'bg-surface-container text-on-surface-variant'
                  }`}
                >
                  {isDone ? <Check className="w-3.5 h-3.5" /> : idx + 1}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-on-surface dark:text-white truncate">
                      Step {st.stepNumber}: {st.title}
                    </p>
                  </div>
                  <p className="text-[10px] text-on-surface-variant line-clamp-1 mt-0.5">
                    {st.fields.length} Fields · {st.fields.filter((f) => f.reviewStatus === 'approved').length} Approved
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* SEED CONTEXT DRAWER */}
      <div className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant/70 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-outline-variant/50 pb-3">
          <div className="flex items-center space-x-2">
            <Lightbulb className="w-4 h-4 text-amber-500" />
            <h3 className="text-xs font-bold text-on-surface dark:text-white">Core Project Concept &amp; Rules</h3>
          </div>
          <span className="text-[11px] font-mono text-primary font-bold">
            {calculateWords(projectIdea)} words · Context Loaded
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8">
            <textarea
              rows={3}
              value={projectIdea}
              onChange={(e) => setProjectIdea(e.target.value)}
              placeholder="Describe your core initiative: specific targets, beneficiaries, activities, and budget..."
              className="w-full rounded-xl border border-outline-variant dark:border-slate-700 bg-surface-container-low dark:bg-slate-950 p-2.5 text-xs text-on-surface dark:text-slate-100 font-medium focus:border-primary focus:outline-none leading-relaxed"
            />
          </div>
          <div className="lg:col-span-4">
            <textarea
              rows={3}
              value={donorGuidelines}
              onChange={(e) => setDonorGuidelines(e.target.value)}
              placeholder="Funder ceiling rules, required phrasing, or priorities..."
              className="w-full rounded-xl border border-outline-variant dark:border-slate-700 bg-surface-container-low dark:bg-slate-950 p-2.5 text-xs text-on-surface dark:text-slate-100 font-mono focus:border-primary focus:outline-none leading-relaxed"
            />
          </div>
        </div>
      </div>

      {/* ACTIVE STEP WORKSPACE */}
      <div className="bg-surface-container-lowest dark:bg-slate-900 border-2 border-primary/30 rounded-2xl p-6 shadow-md space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-outline-variant/60 pb-4">
          <div>
            <div className="flex items-center space-x-2">
              <span className="px-2 py-0.5 rounded-md bg-primary text-white font-mono text-xs font-bold">
                Step {activeStep.stepNumber}
              </span>
              <h2 className="font-bold text-base text-on-surface dark:text-white">{activeStep.title}</h2>
            </div>
            <p className="text-xs text-on-surface-variant mt-1">{activeStep.description}</p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isProcessingStep}
              onClick={handleSynthesizeStepAnswers}
              className="px-4 py-2 rounded-xl bg-primary hover:bg-primary/90 text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-xs"
            >
              {isProcessingStep ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>{agentStepStatus || 'Synthesizing Step...'}</span>
                </>
              ) : (
                <>
                  <Wand2 className="w-3.5 h-3.5 text-amber-300" />
                  <span>Auto-Fill Step Answers</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* FIELDS LIST FOR ACTIVE STEP */}
        <div className="space-y-4">
          {activeStep.fields.map((field, fIdx) => {
            const isApproved = field.reviewStatus === 'approved';
            const wordCount = calculateWords(field.suggestedAnswer);
            const charCount = calculateChars(field.suggestedAnswer);
            const isCopilotOpen = activeCopilotFieldId === field.id;

            return (
              <div
                key={field.id}
                className={`p-4 rounded-xl border transition space-y-3 ${
                  isApproved
                    ? 'bg-emerald-500/5 border-emerald-500/40'
                    : 'bg-surface-container-low dark:bg-slate-950 border-outline-variant/70'
                }`}
              >
                {/* Field Top Meta Bar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-outline-variant/40 pb-2">
                  <div className="flex items-center space-x-2">
                    <span className="w-5 h-5 rounded-md bg-surface-container text-on-surface font-mono text-[11px] font-bold flex items-center justify-center shrink-0">
                      {fIdx + 1}
                    </span>
                    <h4 className="font-bold text-xs sm:text-sm text-on-surface dark:text-white">
                      {field.label} {field.rules.required && <span className="text-red-500">*</span>}
                    </h4>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {/* Provenance Badge */}
                    {field.vaultProvenanceKey && (
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-secondary/10 text-secondary border border-secondary/20">
                        Provenance: {field.vaultProvenanceKey}
                      </span>
                    )}

                    {/* Word Counter */}
                    <span
                      className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded ${
                        field.rules.maxWords && wordCount > field.rules.maxWords
                          ? 'bg-red-500/20 text-red-600'
                          : 'bg-surface-container text-on-surface-variant'
                      }`}
                    >
                      {wordCount} {field.rules.maxWords ? `/ ${field.rules.maxWords}` : ''} words
                    </span>

                    {/* Copilot Toggle */}
                    <button
                      type="button"
                      onClick={() => setActiveCopilotFieldId(isCopilotOpen ? null : field.id)}
                      className={`text-xs px-2.5 py-1 rounded-lg font-bold border transition flex items-center gap-1 cursor-pointer ${
                        isCopilotOpen
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-surface-container-lowest border-outline-variant text-indigo-600 hover:bg-surface-container'
                      }`}
                    >
                      <Bot className="w-3 h-3" />
                      <span>Copilot</span>
                    </button>

                    {/* Copy Button */}
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(field.suggestedAnswer);
                        setCopiedId(field.id);
                        setTimeout(() => setCopiedId(null), 1800);
                        onNotify('Copied to clipboard');
                      }}
                      className="text-xs px-2.5 py-1 rounded-lg font-bold border border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container transition flex items-center gap-1 cursor-pointer"
                    >
                      {copiedId === field.id ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-600" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>

                    {/* Approval Action */}
                    <button
                      type="button"
                      onClick={() => handleToggleFieldApproval(field.id)}
                      className={`text-xs px-3 py-1 rounded-lg font-bold border transition flex items-center gap-1 cursor-pointer ${
                        isApproved
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-surface-container-lowest border-outline-variant text-on-surface hover:bg-surface-container'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{isApproved ? 'Approved' : 'Sign Off'}</span>
                    </button>
                  </div>
                </div>

                {/* Field Input Box */}
                {field.type === 'textarea' ? (
                  <textarea
                    rows={4}
                    value={field.suggestedAnswer}
                    onChange={(e) => handleDirectFieldChange(field.id, e.target.value)}
                    placeholder="Response will be synthesized here..."
                    className="w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest dark:bg-slate-900 p-3 text-xs text-on-surface dark:text-slate-100 font-medium focus:border-primary focus:outline-none leading-relaxed"
                  />
                ) : (
                  <input
                    type="text"
                    value={field.suggestedAnswer}
                    onChange={(e) => handleDirectFieldChange(field.id, e.target.value)}
                    placeholder="Enter answer..."
                    className="w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest dark:bg-slate-900 px-3 py-2 text-xs text-on-surface dark:text-slate-100 font-medium focus:border-primary focus:outline-none"
                  />
                )}

                {/* INLINE COPILOT DRAWER */}
                {isCopilotOpen && (
                  <div className="bg-indigo-50/80 dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 rounded-xl p-3 space-y-2 mt-2">
                    <div className="flex items-center justify-between text-indigo-900 dark:text-indigo-200 text-xs font-bold">
                      <div className="flex items-center space-x-1.5">
                        <Bot className="w-3.5 h-3.5" />
                        <span>Field Copilot: Instruct modifications for this specific answer</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveCopilotFieldId(null)}
                        className="text-on-surface-variant hover:text-on-surface"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={copilotInstruction[field.id] || ''}
                        onChange={(e) =>
                          setCopilotInstruction((prev) => ({ ...prev, [field.id]: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleExecuteFieldCopilot(field);
                        }}
                        placeholder="e.g. 'Shorten to 150 words', 'Emphasize local community health workers'..."
                        className="flex-1 px-3 py-1.5 rounded-lg border border-outline-variant bg-surface-container-lowest text-xs text-on-surface dark:text-white focus:outline-none focus:border-indigo-600"
                      />
                      <button
                        type="button"
                        disabled={isCopilotThinking || !(copilotInstruction[field.id] || '').trim()}
                        onClick={() => handleExecuteFieldCopilot(field)}
                        className="px-3.5 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 transition flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        {isCopilotThinking ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Send className="w-3 h-3" />
                        )}
                        <span>Update</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* STEP BOTTOM CONTROLS & NAVIGATION */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-outline-variant/60">
          <button
            type="button"
            disabled={wizardSession.currentStepIndex === 0}
            onClick={() =>
              setWizardSession((prev) => ({
                ...prev,
                currentStepIndex: Math.max(0, prev.currentStepIndex - 1),
              }))
            }
            className="px-4 py-2 rounded-xl border border-outline-variant bg-surface-container-low text-xs font-bold text-on-surface hover:bg-surface-container transition flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Previous Step</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPreSubmitModal(true)}
              className="px-4 py-2 rounded-xl border border-primary/30 bg-primary/10 text-primary text-xs font-bold hover:bg-primary/20 transition flex items-center gap-1.5 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Full Audit Diff &amp; Pre-Submit</span>
            </button>

            {wizardSession.currentStepIndex < wizardSession.steps.length - 1 ? (
              <button
                type="button"
                onClick={handleValidateAndProceed}
                className="px-5 py-2 rounded-xl bg-primary hover:bg-primary/90 text-white text-xs font-bold transition flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <span>Save &amp; Continue to Next Step</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowPreSubmitModal(true)}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <FileCheck className="w-4 h-4" />
                <span>Review &amp; Finalize Dossier</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* PRE-SUBMIT DIFF & AUDIT MODAL */}
      {showPreSubmitModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface-container-lowest dark:bg-slate-900 rounded-2xl max-w-4xl w-full max-h-[88vh] flex flex-col shadow-2xl border border-outline-variant">
            {/* Modal Header */}
            <div className="p-5 border-b border-outline-variant flex items-center justify-between">
              <div>
                <h3 className="font-bold text-base text-on-surface dark:text-white flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-emerald-600" />
                  <span>Pre-Submission Human Sign-Off &amp; Audit Trail</span>
                </h3>
                <p className="text-xs text-on-surface-variant">
                  Verify approved fields, provenance tags, and audit diff records before export or submission.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPreSubmitModal(false)}
                className="p-1 rounded-lg text-on-surface-variant hover:text-on-surface"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-6">
              {wizardSession.steps.map((st) => (
                <div key={st.stepId} className="border border-outline-variant/60 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between border-b border-outline-variant/40 pb-2">
                    <h4 className="font-bold text-sm text-on-surface dark:text-white">
                      Step {st.stepNumber}: {st.title}
                    </h4>
                    <span className="text-[11px] font-mono text-primary font-bold">
                      {st.fields.filter((f) => f.reviewStatus === 'approved').length} / {st.fields.length} Approved
                    </span>
                  </div>

                  <div className="space-y-3">
                    {st.fields.map((f) => (
                      <div key={f.id} className="text-xs bg-surface-container-low dark:bg-slate-950 p-3 rounded-lg">
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-bold text-on-surface dark:text-white">{f.label}</span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              f.reviewStatus === 'approved'
                                ? 'bg-emerald-500/20 text-emerald-700'
                                : 'bg-amber-500/20 text-amber-700'
                            }`}
                          >
                            {f.reviewStatus.toUpperCase()}
                          </span>
                        </div>
                        <p className="text-on-surface-variant line-clamp-2 italic">
                          "{f.suggestedAnswer || '[Empty answer]'}"
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ))}

              {/* Recent Audit Log */}
              {wizardSession.auditLog.length > 0 && (
                <div className="border border-outline-variant/60 rounded-xl p-4 space-y-2">
                  <h4 className="font-bold text-xs text-on-surface dark:text-white flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-secondary" />
                    <span>Agent Operations Audit Log (Last 10 Actions)</span>
                  </h4>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto text-[11px] font-mono">
                    {wizardSession.auditLog.slice(0, 10).map((a) => (
                      <div
                        key={a.id}
                        className="p-1.5 rounded bg-surface-container-low dark:bg-slate-950 flex items-center justify-between text-on-surface-variant"
                      >
                        <span>
                          [{a.source.toUpperCase()}] {a.action} on Step {a.stepNumber}
                        </span>
                        <span className="text-[10px]">{new Date(a.timestamp).toLocaleTimeString()}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-outline-variant flex items-center justify-between">
              <button
                type="button"
                onClick={() => setShowPreSubmitModal(false)}
                className="px-4 py-2 rounded-xl border border-outline-variant text-xs font-bold text-on-surface cursor-pointer"
              >
                Back to Editing
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowPreSubmitModal(false);
                  handleExportWordDoc();
                }}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <FileDown className="w-4 h-4" />
                <span>Export Official Word Submission</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};