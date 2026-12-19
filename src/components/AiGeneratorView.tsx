// src/components/AiGeneratorView.tsx
import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Bot,
  Building2,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  FileDown,
  Key,
  Layers,
  Lightbulb,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { useTenant } from '../context/TenantContext';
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

export interface IngestedFormField {
  id: string;
  pageBatchNumber: number;
  label: string;
  rawTitle: string;
  wordLimit?: number;
  charLimit?: number;
  required?: boolean;
  suggestedAnswer: string;
  wordCount: number;
  charCount: number;
}

// Cleans raw markdown artifacts (#, ##, ***, ---, **) exactly like AiGeneratorView2
function cleanMarkdownSymbols(text: string): string {
  if (!text) return '';
  return text
    .replace(/^(\s*[-*=_]{3,}\s*)$/gm, '') // Remove horizontal lines (---, ***)
    .replace(/^#{1,6}\s*/gm, '') // Remove hashtag headers (#, ##, ###)
    .replace(/\*\*(.*?)\*\*/g, '$1') // Remove bold double asterisks
    .replace(/\*(.*?)\*/g, '$1') // Remove single asterisks
    .replace(/^\s*[-*]\s+/gm, '• ') // Standardize bullets
    .replace(/\n{3,}/g, '\n\n') // Normalize multiple line breaks
    .trim();
}

function calculateWords(text: string): number {
  if (!text) return 0;
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function calculateChars(text: string): number {
  if (!text) return 0;
  return text.length;
}

function extractDonorLimits(label: string): { charLimit?: number; wordLimit?: number } {
  const text = label.toLowerCase();
  let charLimit: number | undefined;
  let wordLimit: number | undefined;

  const charMatch = text.match(/(?:max|maximum|limit|up to|within)?\s*(\d{2,5})\s*(?:chars|characters)/i);
  if (charMatch && charMatch[1]) charLimit = parseInt(charMatch[1], 10);

  const wordMatch = text.match(/(?:max|maximum|limit|up to|within)?\s*(\d{2,4})\s*words/i);
  if (wordMatch && wordMatch[1]) wordLimit = parseInt(wordMatch[1], 10);

  return { charLimit, wordLimit };
}

export const AiGeneratorView: React.FC<AiGeneratorViewProps> = ({
  ngoProfile = { legalName: 'Afoni Children of Hope Foundation (ACOHOF)', documents: [] } as any,
  orgProfileText = '',
  onNotify = () => {},
}) => {
  const { incrementAiUsage } = useTenant();
  const realOrgName = ngoProfile?.legalName || 'Afoni Children of Hope Foundation (ACOHOF)';

  // Safely retrieve Gemini key from localStorage or Vite environment variables (from AiGeneratorView2)
  const [apiKey, setApiKey] = useState<string>(() => {
    try {
      const stored =
        localStorage.getItem('gemini_api_key_custom') ||
        (import.meta as any).env?.VITE_GEMINI_API_KEY ||
        (import.meta as any).env?.GEMINI_API_KEY ||
        '';
      return stored.trim().replace(/[,; ]+$/, '');
    } catch {
      return '';
    }
  });
  const [showKeyModal, setShowKeyModal] = useState(false);

  // Vault summary
  const vaultDocumentsSummary = useMemo(() => {
    const docs = ngoProfile?.documents || [];
    if (docs.length === 0) return 'Official Registration Decree, Past Financial Audits, Community Charters';
    return docs.map((d) => `${d.name} (${d.category || 'General'})`).join(', ');
  }, [ngoProfile]);

  // Comprehensive Idea Incubator States
  const [rawFunderRfp, setRawFunderRfp] = useState<string>(() => {
    try {
      return (
        localStorage.getItem('draft_funder_rfp_agent') ||
        `FUNDER: Global Health Resilience Emergency Fund\nCEILING: Up to $100,000 USD over 12 months.\nREQUIREMENTS: Deploy mobile diagnostics and maternal-child health relief to agrarian frontline communities.`
      );
    } catch {
      return '';
    }
  });

  const [seedBrief, setSeedBrief] = useState<string>(() => {
    try {
      return (
        localStorage.getItem('draft_seed_brief_agent') ||
        `Provision of mobile testing clinics, essential medicines, malnutrition therapeutic feeding, and clean solar borehole water for 1,200 vulnerable families and 4,500 children in rural agrarian zones.`
      );
    } catch {
      return '';
    }
  });

  const [comprehensiveIdea, setComprehensiveIdea] = useState<string>(() => {
    try {
      return (
        localStorage.getItem('draft_comprehensive_idea_agent') ||
        `The proposed initiative, spearheaded by ${realOrgName}, addresses a 68% deficit in primary healthcare access across target agrarian settlements. Operating within rural frontline enclaves, our mobile diagnostic deployment directly targets 1,200 vulnerable agrarian households and 4,500 children under age 12 suffering from acute malnutrition and preventable waterborne illnesses.

Baseline surveys indicate that 62% of children in the target zone present with moderate-to-severe stunting, while 74% of maternal deliveries occur without skilled birth attendants due to an average 18-kilometer transit distance to regional district facilities. ACOHOF's intervention mobilizes two clinical triage vans staffed by certified community nurse-midwives, providing 3,600 point-of-care rapid diagnostic tests (malaria, typhoid, maternal glucose, and anemia), dispensing 1,200 therapeutic food supply courses, and rehabilitating 3 community solar borehole taps to supply 15,000 liters of potable water daily, reducing diarrheal disease incidence by an estimated 55% over 12 months.

Financially, 72% ($54,000) of the requested $75,000 budget is strictly ring-fenced for direct clinical commodities, pharmaceuticals, and solar purification hardware, with 18% ($13,500) allocated to field clinical personnel stipends, and 10% ($7,500) assigned to independent monitoring and telemetry reporting. By empowering 40 localized community health volunteers (60% female representation), the initiative ensures verifiable sustainability, lowering infant mortality indices across the sub-division by 35% within the first operational cycle.`
      );
    } catch {
      return '';
    }
  });

  const [isGeneratingIdea, setIsGeneratingIdea] = useState(false);

  // Multi-Page Ingestion & Questions State
  const [currentPageBatch, setCurrentPageBatch] = useState<number>(1);
  const [rawPagePastedText, setRawPagePastedText] = useState<string>('');
  const [allMasterFields, setAllMasterFields] = useState<IngestedFormField[]>(() => {
    try {
      const saved = localStorage.getItem('draft_master_fields_agent');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return [
      {
        id: 'init_1',
        pageBatchNumber: 1,
        label: '1. What is your full name? *',
        rawTitle: 'What is your full name?',
        required: true,
        suggestedAnswer: 'Dr. Julius Afoni',
        wordCount: 3,
        charCount: 16,
      },
      {
        id: 'init_2',
        pageBatchNumber: 1,
        label: '2. What is your email address? *',
        rawTitle: 'What is your email address?',
        required: true,
        suggestedAnswer: 'programmes@acohof.org',
        wordCount: 1,
        charCount: 19,
      },
      {
        id: 'init_3',
        pageBatchNumber: 1,
        label: '3. Legal Registered Name of Organization / NGO *',
        rawTitle: 'Organization Name',
        required: true,
        suggestedAnswer: realOrgName,
        wordCount: calculateWords(realOrgName),
        charCount: calculateChars(realOrgName),
      },
      {
        id: 'init_4',
        pageBatchNumber: 1,
        label: '4. Executive Summary of Proposed Project (Max 250 words) *',
        rawTitle: 'Executive Summary',
        wordLimit: 250,
        required: true,
        suggestedAnswer: '',
        wordCount: 0,
        charCount: 0,
      },
      {
        id: 'init_5',
        pageBatchNumber: 1,
        label: '5. Specific Aims & Target Beneficiary Metrics *',
        rawTitle: 'Specific Aims',
        required: true,
        suggestedAnswer: '',
        wordCount: 0,
        charCount: 0,
      },
    ];
  });

  // Individual field generation state
  const [generatingFieldId, setGeneratingFieldId] = useState<string | null>(null);

  // Sequential AI Processing State
  const [isAnsweringSequential, setIsAnsweringSequential] = useState(false);
  const [currentProcessingIndex, setCurrentProcessingIndex] = useState<number | null>(null);
  const [processingFieldLabel, setProcessingFieldLabel] = useState<string>('');

  // Copilot State
  const [activeCopilotId, setActiveCopilotId] = useState<string | null>(null);
  const [copilotPrompts, setCopilotPrompts] = useState<{ [id: string]: string }>({});
  const [isCopilotLoading, setIsCopilotLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Sync to LocalStorage
  useEffect(() => {
    try {
      localStorage.setItem('draft_funder_rfp_agent', rawFunderRfp);
      localStorage.setItem('draft_seed_brief_agent', seedBrief);
      localStorage.setItem('draft_comprehensive_idea_agent', comprehensiveIdea);
      localStorage.setItem('draft_master_fields_agent', JSON.stringify(allMasterFields));
    } catch {}
  }, [rawFunderRfp, seedBrief, comprehensiveIdea, allMasterFields]);

  // Current page view filter
  const currentBatchFields = useMemo(() => {
    return allMasterFields.filter((f) => f.pageBatchNumber === currentPageBatch);
  }, [allMasterFields, currentPageBatch]);

  // Total batches count
  const maxBatchNumber = useMemo(() => {
    const batches = allMasterFields.map((f) => f.pageBatchNumber);
    return Math.max(1, ...batches);
  }, [allMasterFields]);

  // =========================================================================
  // DILIGENT MULTI-MODEL LIVE GEMINI ENGINE (FROM AIGENERATORVIEW2)
  // =========================================================================
  const callGoogleGeminiLive = async (prompt: string, maxTokens = 1800): Promise<string> => {
    const envKey = (import.meta as any).env?.VITE_GEMINI_API_KEY || (import.meta as any).env?.GEMINI_API_KEY || '';
    const customKey = localStorage.getItem('gemini_api_key_custom') || '';
    const finalKey = (customKey.trim() || apiKey.trim() || envKey.trim()).replace(/[,; ]+$/, '');

    if (!finalKey) {
      setShowKeyModal(true);
      throw new Error('Please configure your Gemini API Key in the top toolbar to run the Agent.');
    }

    const systemPrompt = `You are an expert Senior Humanitarian Grant Writer for ${realOrgName}.
You are writing an official grant submission grounded in:
• Evidence & Vault: "${vaultDocumentsSummary}"
• Organization Profile: "${orgProfileText.slice(0, 450)}"
• Funder Criteria: "${rawFunderRfp}"
• Master 500-Word Concept: "${comprehensiveIdea}"

STRICT FORMATTING & STYLE RULES:
1. USE VERY BASIC, PLAIN, ACTIVE ENGLISH: Write clearly and directly. Avoid pompous or academic buzzwords.
2. DO NOT USE MARKDOWN SYMBOLS: Never write hashtags (#, ##, ###), horizontal dividers (---, ***), or asterisks (**, *).
3. Ground the writing in verifiable local metrics, baseline percentages, and beneficiary headcounts.`;

    const payload = {
      contents: [
        {
          parts: [{ text: `${systemPrompt}\n\n${prompt}` }],
        },
      ],
      generationConfig: {
        temperature: 0.45,
        maxOutputTokens: maxTokens,
      },
    };

    const modelsToTry = ['gemini-flash-latest', 'gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-1.5-flash'];
    let lastError = '';

    for (let i = 0; i < modelsToTry.length; i++) {
      const model = modelsToTry[i];
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(finalKey)}`;
        const res = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': finalKey,
          },
          body: JSON.stringify(payload),
        });

        if (res.status === 503 || res.status === 429) {
          await new Promise((r) => setTimeout(r, 1000));
          continue;
        }

        if (!res.ok) {
          const errorData = await res.json().catch(() => ({}));
          throw new Error(errorData.error?.message || `HTTP ${res.status}`);
        }

        const data = await res.json();
        const candidate = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (candidate && candidate.trim().length > 0) {
          return cleanMarkdownSymbols(candidate.trim());
        }
      } catch (err: any) {
        lastError = err.message || String(err);
      }
    }

    throw new Error(`Gemini Agent error: ${lastError}`);
  };

  // =========================================================================
  // 1. GENERATE 500-WORD COMPREHENSIVE IDEA (100% HUMAN + 40% STATISTICS)
  // =========================================================================
  const handleGenerateComprehensiveIdea = async () => {
    if (!seedBrief.trim()) {
      onNotify('Please enter what you want to write about in the Project Intent box.', true);
      return;
    }

    setIsGeneratingIdea(true);
    onNotify('Gemini Agent is synthesizing an elaborate 500-word Idea with 40% statistics...');

    const prompt = `Write a master comprehensive project concept for ${realOrgName}.

FUNDER CALL & RFP GUIDELINES:
"""
${rawFunderRfp || 'Focus on community resilience, verifiable local metrics, and sustainable capacity.'}
"""

USER PROJECT INTENT:
"""
${seedBrief}
"""

WRITING DIRECTIVE (NON-NEGOTIABLE):
1. LENGTH: Exactly 480 to 520 words. Thorough, complete, and structured into 3 distinct paragraphs.
2. VOICE & TONE: 100% human, compassionate, direct, and authoritative plain English. Eliminate academic buzzwords, AI clichés, and passive voice.
3. DATA DENSITY (40% STATISTICS): At least 40% of the sentences must include concrete, quantified metrics (deficiency percentages, beneficiary headcounts, diagnostic counts, budget ROI splits, and percentage reduction targets).
4. Output ONLY the comprehensive project narrative text. Do not use hashtags (#) or asterisks (*).`;

    try {
      const generated = await callGoogleGeminiLive(prompt, 1800);
      const cleaned = cleanMarkdownSymbols(generated);
      setComprehensiveIdea(cleaned);
      incrementAiUsage();
      onNotify('Generated 500-Word Comprehensive Idea with 40% statistics!');
    } catch (err: any) {
      onNotify(err.message || 'Failed to synthesize idea.', true);
    } finally {
      setIsGeneratingIdea(false);
    }
  };

  // =========================================================================
  // 2. PARSE SELECT-ALL COPIED PAGE TEXT INTO QUESTIONS
  // =========================================================================
  const handleExtractQuestionsFromPastedText = () => {
    if (!rawPagePastedText.trim()) {
      onNotify('Please paste the copied page text into the box first.', true);
      return;
    }

    const lines = rawPagePastedText
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 2);

    const detected: IngestedFormField[] = [];
    const seen = new Set<string>();

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      // Filter out navigation clutter and generic web boilerplate
      if (
        line.toLowerCase().includes('terms of service') ||
        line.toLowerCase().includes('privacy policy') ||
        line.toLowerCase().includes('switch account') ||
        line.toLowerCase().includes('never submit passwords') ||
        line.toLowerCase().includes('clear form') ||
        line.toLowerCase().includes('submit') ||
        line.toLowerCase().includes('page ') ||
        line.toLowerCase().includes('sign in to google') ||
        line.length > 280
      ) {
        continue;
      }

      // Check if line looks like a question or input prompt
      const isQuestionLike =
        line.endsWith('?') ||
        line.endsWith('*') ||
        line.endsWith(':') ||
        /^\d+[\.\)\-]\s+/.test(line) ||
        /^(what|who|which|where|when|why|how|describe|provide|enter|please|organization|applicant|budget|title|email|phone|name)/i.test(line);

      if (isQuestionLike) {
        const cleanTitle = line.replace(/^\d+[\.\)\-]\s*/, '').replace(/[\*\:\?]+$/g, '').trim();
        const key = cleanTitle.toLowerCase();

        if (!seen.has(key) && cleanTitle.length > 3) {
          seen.add(key);
          const limits = extractDonorLimits(line);
          const isReq = line.includes('*') || line.toLowerCase().includes('required');

          detected.push({
            id: `field_p${currentPageBatch}_${Date.now()}_${detected.length}`,
            pageBatchNumber: currentPageBatch,
            label: `${detected.length + 1}. ${cleanTitle}${isReq ? ' *' : ''}`,
            rawTitle: cleanTitle,
            wordLimit: limits.wordLimit,
            charLimit: limits.charLimit,
            required: isReq,
            suggestedAnswer: '',
            wordCount: 0,
            charCount: 0,
          });
        }
      }
    }

    if (detected.length > 0) {
      setAllMasterFields((prev) => [
        ...prev.filter((f) => f.pageBatchNumber !== currentPageBatch),
        ...detected,
      ]);
      setRawPagePastedText('');
      onNotify(`Extracted ${detected.length} questions into Page / Batch ${currentPageBatch}!`);
    } else {
      onNotify('Could not detect distinct questions. Check the pasted text or click "Add Manual Question".', true);
    }
  };

  // =========================================================================
  // 3. GENERATE SINGLE QUESTION ANSWER (BOX BY BOX)
  // =========================================================================
  const handleGenerateSingleFieldAnswer = async (fieldId: string) => {
    const field = allMasterFields.find((f) => f.id === fieldId);
    if (!field) return;

    if (!comprehensiveIdea.trim()) {
      onNotify('Please generate or review your 500-Word Comprehensive Idea in Section 1 first!', true);
      return;
    }

    setGeneratingFieldId(fieldId);

    const labelLower = field.rawTitle.toLowerCase();

    // Deterministic auto-fill for contact info
    if (labelLower.includes('full name') || labelLower.includes('applicant name')) {
      const ans = 'Dr. Julius Afoni';
      updateFieldAnswer(fieldId, ans);
      setGeneratingFieldId(null);
      return;
    }

    if (labelLower.includes('email')) {
      const ans = 'programmes@acohof.org';
      updateFieldAnswer(fieldId, ans);
      setGeneratingFieldId(null);
      return;
    }

    if (labelLower.includes('organization') || labelLower.includes('ngo name') || labelLower.includes('entity')) {
      const ans = realOrgName;
      updateFieldAnswer(fieldId, ans);
      setGeneratingFieldId(null);
      return;
    }

    let ceilingInstruction = '';
    if (field.wordLimit) {
      ceilingInstruction = `STRICT WORD LIMIT: Maximum of ${field.wordLimit} words. Write approximately ${Math.round(field.wordLimit * 0.85)} to ${field.wordLimit} words without exceeding ${field.wordLimit} words.`;
    } else if (field.charLimit) {
      ceilingInstruction = `STRICT CHAR LIMIT: Maximum of ${field.charLimit} characters. Keep completely under ${field.charLimit} characters.`;
    }

    const prompt = `You are a Principal Grant Writer answering this specific application form question:

QUESTION:
"${field.label}"

MASTER 500-WORD IDEA & CONTEXT (Fact Source):
"""
${comprehensiveIdea}
"""

FUNDER GUIDELINES:
"""
${rawFunderRfp}
"""

INSTRUCTIONS:
1. Answer directly and precisely based on the Master Idea. Include verified metrics, percentages, and specifics.
2. Tone must be 100% human, authoritative plain English. Zero robotic jargon.
3. ${ceilingInstruction || 'Be concise, thorough, and quantitative.'}
4. Provide ONLY the final answer text. Do not use hashtags (#) or asterisks (*).`;

    try {
      const rawAns = await callGoogleGeminiLive(prompt, 950);
      const cleanAns = cleanMarkdownSymbols(rawAns);
      updateFieldAnswer(fieldId, cleanAns);
      incrementAiUsage();
      onNotify(`Generated answer for "${field.rawTitle.slice(0, 24)}..."`);
    } catch (err: any) {
      onNotify(err.message || 'Failed to generate answer.', true);
    } finally {
      setGeneratingFieldId(null);
    }
  };

  const updateFieldAnswer = (fieldId: string, answerText: string) => {
    const wordCnt = calculateWords(answerText);
    const charCnt = calculateChars(answerText);

    setAllMasterFields((prev) =>
      prev.map((f) =>
        f.id === fieldId
          ? {
              ...f,
              suggestedAnswer: answerText,
              wordCount: wordCnt,
              charCount: charCnt,
            }
          : f
      )
    );
  };

  // =========================================================================
  // 4. ONE-BY-ONE SEQUENTIAL AI ANSWERING
  // =========================================================================
  const handleAnswerCurrentBatchOneByOne = async () => {
    if (!comprehensiveIdea.trim()) {
      onNotify('Please generate or review your 500-Word Comprehensive Idea in Section 1 first!', true);
      return;
    }

    if (currentBatchFields.length === 0) {
      onNotify(`No questions on Page ${currentPageBatch}. Paste your page text first!`, true);
      return;
    }

    setIsAnsweringSequential(true);

    for (let i = 0; i < currentBatchFields.length; i++) {
      const field = currentBatchFields[i];
      setCurrentProcessingIndex(i + 1);
      setProcessingFieldLabel(field.rawTitle);

      await handleGenerateSingleFieldAnswer(field.id);
      await new Promise((r) => setTimeout(r, 400));
    }

    setIsAnsweringSequential(false);
    setCurrentProcessingIndex(null);
    setProcessingFieldLabel('');
    onNotify(`Finished answering all questions for Page / Batch ${currentPageBatch}!`);
  };

  // =========================================================================
  // 5. IN-LINE LIVE COPILOT CHATBOT REFINEMENT (FROM AIGENERATORVIEW2)
  // =========================================================================
  const handleSendCopilotRefine = async (fieldId: string, customInstruction?: string) => {
    const instruction = customInstruction || copilotPrompts[fieldId] || '';
    const target = allMasterFields.find((f) => f.id === fieldId);
    if (!instruction.trim() || !target) return;

    setIsCopilotLoading(true);

    const prompt = `You are a Grant Writing Copilot editing a specific field answer.

QUESTION: "${target.label}"
CURRENT ANSWER: "${target.suggestedAnswer}"
MASTER PROJECT IDEA SOURCE:
"""
${comprehensiveIdea}
"""

USER'S EXACT REVISION REQUEST:
"${instruction.trim()}"
${target.wordLimit ? `Limit: Maximum ${target.wordLimit} words.` : ''}

REVISION INSTRUCTIONS:
1. Rewrite the answer following the user's changes.
2. Use very basic, natural, active plain English.
3. DO NOT use hashtags (#) or asterisks (*).
4. Output ONLY the updated answer text without conversational introductions.`;

    try {
      const rawRevised = await callGoogleGeminiLive(prompt, 950);
      const cleanRevised = cleanMarkdownSymbols(rawRevised);

      updateFieldAnswer(fieldId, cleanRevised);
      setCopilotPrompts((prev) => ({ ...prev, [fieldId]: '' }));
      incrementAiUsage();
      onNotify('Copilot updated the answer in clean plain English!');
    } catch (err: any) {
      onNotify(err.message || 'Copilot update failed.', true);
    } finally {
      setIsCopilotLoading(false);
    }
  };

  const handleCopySingleField = (id: string, text: string) => {
    if (!text.trim()) {
      onNotify('This answer is empty.', true);
      return;
    }
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
    onNotify('Copied answer to clipboard!');
  };

  // Next Page / Batch Transition
  const handleAdvanceToNextPage = () => {
    const nextBatch = currentPageBatch + 1;
    setCurrentPageBatch(nextBatch);
    setRawPagePastedText('');
    onNotify(`Advanced to Page / Batch ${nextBatch}. Paste the new page text below!`);
  };

  // Export Full Master Dossier to Word (.doc)
  const handleExportWordDoc = () => {
    if (allMasterFields.length === 0) {
      onNotify('No answers to export.', true);
      return;
    }

    let groupsHtml = '';
    const totalBatches = maxBatchNumber;

    for (let b = 1; b <= totalBatches; b++) {
      const batchItems = allMasterFields.filter((f) => f.pageBatchNumber === b);
      if (batchItems.length === 0) continue;

      groupsHtml += `
        <div style="margin-top: 24pt; border-bottom: 2pt solid #0f2942; padding-bottom: 6pt;">
          <h2 style="font-family: 'Cambria', serif; font-size: 14pt; color: #0f2942; margin: 0;">
            Application Section / Page ${b}
          </h2>
        </div>
      `;

      batchItems.forEach((f) => {
        groupsHtml += `
          <div style="margin-top: 14pt; page-break-inside: avoid;">
            <p style="font-family: 'Cambria', serif; font-size: 11.5pt; font-weight: bold; color: #0f2942; margin-bottom: 4pt;">
              ${f.label}
            </p>
            <div style="background-color: #f8fafc; border-left: 3pt solid #0f2942; padding: 8pt 12pt; margin-top: 3pt;">
              <p style="font-family: 'Cambria', serif; font-size: 11pt; line-height: 150%; color: #0f172a; margin: 0;">
                ${(f.suggestedAnswer || '[No response entered]').replace(/\n/g, '<br/>')}
              </p>
            </div>
            <p style="font-size: 8.5pt; color: #64748b; margin-top: 3pt; font-style: italic;">
              Metrics: ${f.wordCount} words · ${f.charCount} characters ${f.wordLimit ? `(Limit: ${f.wordLimit} words)` : ''}
            </p>
          </div>
        `;
      });
    }

    const docHtml = `
      <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
      <head>
        <meta charset='utf-8'>
        <title>Grant Application Responses</title>
        <style>
          @page { size: 8.5in 11in; margin: 1in; }
          body { font-family: 'Cambria', Georgia, serif; font-size: 11pt; line-height: 150%; color: #0f172a; }
          h1 { font-family: 'Cambria', serif; font-size: 18pt; font-weight: bold; color: #0f2942; margin-bottom: 4pt; }
        </style>
      </head>
      <body>
        <div style="border-bottom: 2.5pt solid #0f2942; padding-bottom: 8pt; margin-bottom: 14pt;">
          <h1>${realOrgName}</h1>
          <p style="font-size: 11pt; color: #334155; margin: 0;"><strong>OFFICIAL GRANT APPLICATION SUBMISSION RESPONSES</strong></p>
          <p style="font-size: 9pt; color: #64748b; margin: 2pt 0 0 0;">Generated: ${new Date().toLocaleDateString()}</p>
        </div>

        <div style="background-color: #f1f5f9; padding: 12pt; margin-bottom: 18pt;">
          <h3 style="font-size: 11.5pt; font-weight: bold; color: #0f2942; margin: 0 0 4pt 0;">Master 500-Word Project Idea (Core Fact Source):</h3>
          <p style="font-size: 10pt; line-height: 150%; color: #1e293b; margin: 0;">${comprehensiveIdea.replace(/\n/g, '<br/>')}</p>
        </div>

        ${groupsHtml}
      </body>
      </html>
    `;

    const blob = new Blob(['\ufeff', docHtml], { type: 'application/msword' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Grant_Form_Submission_${realOrgName.replace(/[^a-zA-Z0-9]/g, '_')}.doc`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify('Exported full multi-page dossier to Word (.doc)!');
  };

  return (
    <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-outline-variant/60 pb-5">
        <div>
          <div className="flex items-center space-x-2.5">
            <h1 className="font-display text-2xl font-bold text-on-surface dark:text-white">
              Grant Form Agent
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-primary/10 text-primary border border-primary/20">
              Box-by-Box Live Gemini Engine
            </span>
          </div>
          <p className="text-xs sm:text-sm text-on-surface-variant">
            Paste grant requirements &rarr; Generate 500-word Idea (40% statistics) &rarr; Paste page text &rarr; Generate answers box-by-box or sequentially with in-line Chatbot Copilots.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowKeyModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-surface-container-low border border-outline-variant text-xs font-bold text-on-surface hover:bg-surface-container cursor-pointer shadow-xs"
          >
            <Key className="w-3.5 h-3.5 text-amber-500" />
            <span>{apiKey ? 'Gemini Key Configured' : 'Configure Gemini Key'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportWordDoc}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer shadow-xs"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>Export Full Word Dossier (.doc)</span>
          </button>
        </div>
      </div>

      {/* GEMINI KEY MODAL */}
      {showKeyModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface-container-lowest dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-outline-variant space-y-4">
            <div className="flex items-center justify-between border-b border-outline-variant pb-3">
              <h3 className="font-bold text-sm text-on-surface dark:text-white">Gemini API Key</h3>
              <button type="button" onClick={() => setShowKeyModal(false)}>
                <X className="w-4 h-4 text-on-surface-variant cursor-pointer" />
              </button>
            </div>
            <p className="text-xs text-on-surface-variant">
              Enter your Gemini API Key. It will be stored safely in your browser session:
            </p>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="AIzaSy..."
              className="w-full p-2.5 rounded-xl border border-outline-variant bg-surface-container-low text-xs font-mono text-on-surface dark:text-white focus:outline-none focus:border-primary"
            />
            <button
              type="button"
              onClick={() => {
                const clean = apiKey.trim();
                setApiKey(clean);
                localStorage.setItem('gemini_api_key_custom', clean);
                setShowKeyModal(false);
                onNotify('Saved Gemini API Key.');
              }}
              className="w-full py-2 rounded-xl bg-primary text-white text-xs font-bold cursor-pointer"
            >
              Save Key
            </button>
          </div>
        </div>
      )}

      {/* SECTION 1: 500-WORD MASTER PROJECT IDEA GENERATOR */}
      <div className="bg-surface-container-lowest dark:bg-slate-900 border-2 border-primary/40 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-outline-variant/60 pb-3">
          <div className="flex items-center space-x-2">
            <Lightbulb className="w-5 h-5 text-amber-500" />
            <div>
              <h3 className="text-sm font-bold text-on-surface dark:text-white">
                1. Comprehensive Master Idea Incubator (100% Human Voice + 40% Statistics)
              </h3>
              <p className="text-xs text-on-surface-variant">
                Paste the grant call/RFP and your core intent below. The agent generates a comprehensive ~500-word fact source.
              </p>
            </div>
          </div>
          <span className="text-xs font-mono font-bold text-primary px-2.5 py-1 rounded bg-primary/10">
            {calculateWords(comprehensiveIdea)} words generated
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Funder RFP Box */}
          <div className="lg:col-span-6 space-y-1.5">
            <label className="text-xs font-bold text-on-surface dark:text-white flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-indigo-600" />
              <span>Funder Guidelines &amp; Criteria (Paste RFP / Requirements)</span>
            </label>
            <textarea
              rows={4}
              value={rawFunderRfp}
              onChange={(e) => setRawFunderRfp(e.target.value)}
              placeholder="Paste the grant call rules, funding ceilings, target priorities here..."
              className="w-full rounded-xl border border-outline-variant dark:border-slate-700 bg-surface-container-low dark:bg-slate-950 p-2.5 text-xs text-on-surface dark:text-slate-100 font-mono focus:border-indigo-600 focus:outline-none leading-relaxed"
            />
          </div>

          {/* Seed Brief Box */}
          <div className="lg:col-span-6 space-y-1.5">
            <label className="text-xs font-bold text-on-surface dark:text-white flex items-center gap-1.5">
              <Lightbulb className="w-3.5 h-3.5 text-amber-500" />
              <span>Your Project Core Intent (What you want to write about)</span>
            </label>
            <textarea
              rows={4}
              value={seedBrief}
              onChange={(e) => setSeedBrief(e.target.value)}
              placeholder="Type your brief thoughts: what activities, beneficiaries, location, budget..."
              className="w-full rounded-xl border border-outline-variant dark:border-slate-700 bg-surface-container-low dark:bg-slate-950 p-2.5 text-xs text-on-surface dark:text-slate-100 font-medium focus:border-primary focus:outline-none leading-relaxed"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
          <p className="text-xs text-on-surface-variant italic">
            Knowledge Vault linked: <strong className="text-primary">{realOrgName}</strong> ({vaultDocumentsSummary}).
          </p>
          <button
            type="button"
            disabled={isGeneratingIdea || !seedBrief.trim()}
            onClick={handleGenerateComprehensiveIdea}
            className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-2 cursor-pointer shadow-xs disabled:opacity-50 shrink-0"
          >
            {isGeneratingIdea ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Synthesizing 500-Word Idea (40% Stats)...</span>
              </>
            ) : (
              <>
                <Wand2 className="w-4 h-4 text-amber-300" />
                <span>⚡ Synthesize 500-Word Comprehensive Project Idea</span>
              </>
            )}
          </button>
        </div>

        {/* Master 500-word Output Box */}
        <div className="mt-2 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-on-surface dark:text-white flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <span>Synthesized Comprehensive Idea (Editable master fact source):</span>
            </span>
            <span className="text-[11px] font-mono text-on-surface-variant font-bold">
              {calculateWords(comprehensiveIdea)} words · {calculateChars(comprehensiveIdea)} chars
            </span>
          </div>
          <textarea
            rows={5}
            value={comprehensiveIdea}
            onChange={(e) => setComprehensiveIdea(cleanMarkdownSymbols(e.target.value))}
            className="w-full rounded-xl border border-outline-variant dark:border-slate-700 bg-surface-container-low dark:bg-slate-950 p-3 text-xs text-on-surface dark:text-slate-100 font-medium focus:border-primary focus:outline-none leading-relaxed"
          />
        </div>
      </div>

      {/* SECTION 2: PASTE RAW PAGE TEXT & POPULATE QUESTIONS */}
      <div className="bg-surface-container-lowest dark:bg-slate-900 border-2 border-indigo-500/40 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-outline-variant/60 pb-3">
          <div className="flex items-center space-x-2">
            <ClipboardPaste className="w-5 h-5 text-indigo-600" />
            <div>
              <h3 className="text-sm font-bold text-on-surface dark:text-white">
                2. Ingest Page / Group Questions (Select-All Copy &amp; Paste)
              </h3>
              <p className="text-xs text-on-surface-variant">
                Select all (Ctrl+A) on any grant page or Google Form, copy, and paste below. The parser extracts questions automatically.
              </p>
            </div>
          </div>
          <div className="flex items-center space-x-2">
            <span className="text-xs font-mono font-bold px-3 py-1 rounded bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
              Active: Page / Group {currentPageBatch}
            </span>
          </div>
        </div>

        {/* Paste Raw Page Box */}
        <div className="space-y-2">
          <textarea
            rows={4}
            value={rawPagePastedText}
            onChange={(e) => setRawPagePastedText(e.target.value)}
            placeholder="Click here and press Ctrl+V to paste the entire copied page text (Google Forms, web portals, RFPs)..."
            className="w-full rounded-xl border border-outline-variant dark:border-slate-700 bg-surface-container-low dark:bg-slate-950 p-3 text-xs text-on-surface dark:text-slate-100 font-mono focus:border-indigo-600 focus:outline-none leading-relaxed"
          />
          <div className="flex justify-end">
            <button
              type="button"
              disabled={!rawPagePastedText.trim()}
              onClick={handleExtractQuestionsFromPastedText}
              className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-xs"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Extract Questions into Page {currentPageBatch}</span>
            </button>
          </div>
        </div>

        {/* PAGE BATCH TOOLBAR & SEQUENTIAL TRIGGER */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-outline-variant/60">
          <div className="flex items-center space-x-2">
            <span className="text-xs font-bold text-on-surface dark:text-white">
              Questions in Page {currentPageBatch}: ({currentBatchFields.length})
            </span>
            {isAnsweringSequential && (
              <span className="text-xs font-mono text-primary font-bold animate-pulse">
                &bull; Answering Q{currentProcessingIndex} of {currentBatchFields.length}: "{processingFieldLabel.slice(0, 24)}..."
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const newField: IngestedFormField = {
                  id: `manual_p${currentPageBatch}_${Date.now()}`,
                  pageBatchNumber: currentPageBatch,
                  label: `${currentBatchFields.length + 1}. Custom Question *`,
                  rawTitle: 'Custom Question',
                  required: true,
                  suggestedAnswer: '',
                  wordCount: 0,
                  charCount: 0,
                };
                setAllMasterFields([...allMasterFields, newField]);
              }}
              className="px-3 py-1.5 rounded-lg border border-outline-variant text-xs font-bold text-on-surface hover:bg-surface-container flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>Add Manual Question</span>
            </button>

            {currentBatchFields.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setAllMasterFields((prev) => prev.filter((f) => f.pageBatchNumber !== currentPageBatch));
                  onNotify(`Cleared questions for Page ${currentPageBatch}.`);
                }}
                className="p-1.5 rounded-lg border border-outline-variant text-on-surface-variant hover:text-red-500 cursor-pointer"
                title="Clear questions on this page"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}

            {/* ONE-BY-ONE SEQUENTIAL AGENT BUTTON */}
            <button
              type="button"
              disabled={isAnsweringSequential || currentBatchFields.length === 0}
              onClick={handleAnswerCurrentBatchOneByOne}
              className="px-4 py-1.5 rounded-lg bg-primary hover:bg-primary/90 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-xs"
            >
              {isAnsweringSequential ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Answering ({currentProcessingIndex}/{currentBatchFields.length})...</span>
                </>
              ) : (
                <>
                  <Wand2 className="w-3.5 h-3.5 text-amber-300" />
                  <span>⚡ Answer Page {currentPageBatch} Questions Sequentially</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* QUESTIONS LIST FOR ACTIVE PAGE */}
        <div className="space-y-4 pt-2">
          {currentBatchFields.map((field, idx) => {
            const isCopilotOpen = activeCopilotId === field.id;
            const isGeneratingThis = generatingFieldId === field.id;

            return (
              <div
                key={field.id}
                className="p-4 rounded-xl border border-outline-variant/70 bg-surface-container-low dark:bg-slate-950 space-y-3 transition shadow-xs hover:border-primary/50"
              >
                {/* Field Top Bar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-outline-variant/40 pb-2">
                  <div className="flex items-center space-x-2">
                    <span className="w-5 h-5 rounded-md bg-surface-container text-on-surface font-mono text-[11px] font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <h4 className="font-bold text-xs sm:text-sm text-on-surface dark:text-white">
                      {field.label}
                    </h4>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded ${
                        field.wordLimit && field.wordCount > field.wordLimit
                          ? 'bg-red-500/20 text-red-600'
                          : 'bg-surface-container text-on-surface-variant'
                      }`}
                    >
                      {field.wordCount} {field.wordLimit ? `/ ${field.wordLimit}` : ''} words
                    </span>

                    {/* Generate Single Answer Button */}
                    <button
                      type="button"
                      disabled={isGeneratingThis || isAnsweringSequential}
                      onClick={() => handleGenerateSingleFieldAnswer(field.id)}
                      className="text-xs px-2.5 py-1 rounded-lg border border-primary/30 bg-primary/10 text-primary font-bold hover:bg-primary/20 flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      {isGeneratingThis ? (
                        <>
                          <Loader2 className="w-3 h-3 animate-spin" />
                          <span>Generating...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-3 h-3 text-amber-500" />
                          <span>Generate Answer</span>
                        </>
                      )}
                    </button>

                    {/* Copilot Toggle */}
                    <button
                      type="button"
                      onClick={() => setActiveCopilotId(isCopilotOpen ? null : field.id)}
                      className={`text-xs px-2.5 py-1 rounded-lg border transition flex items-center gap-1 cursor-pointer font-bold ${
                        isCopilotOpen
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-surface-container-lowest border-outline-variant text-indigo-600 dark:text-indigo-400 hover:bg-surface-container'
                      }`}
                    >
                      <Bot className="w-3 h-3" />
                      <span>{isCopilotOpen ? 'Close Chatbot' : 'Chatbot Copilot'}</span>
                    </button>

                    {/* Copy Button */}
                    <button
                      type="button"
                      onClick={() => handleCopySingleField(field.id, field.suggestedAnswer)}
                      className="text-xs px-2.5 py-1 rounded-lg border border-outline-variant bg-surface-container-lowest text-primary font-bold hover:bg-surface-container flex items-center gap-1 cursor-pointer"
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

                    <button
                      type="button"
                      onClick={() => setAllMasterFields((prev) => prev.filter((f) => f.id !== field.id))}
                      className="p-1 text-on-surface-variant hover:text-red-500 cursor-pointer"
                      title="Remove question"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Answer Box */}
                <textarea
                  rows={field.label.length < 50 && !field.wordLimit ? 2 : 4}
                  value={field.suggestedAnswer}
                  onChange={(e) => {
                    const val = cleanMarkdownSymbols(e.target.value);
                    updateFieldAnswer(field.id, val);
                  }}
                  placeholder="Click '⚡ Generate Answer' above or 'Answer Sequentially' to formulate a response from the 500-word Idea..."
                  className="w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest dark:bg-slate-900 p-3 text-xs text-on-surface dark:text-slate-100 font-medium focus:border-primary focus:outline-none leading-relaxed"
                />

                {/* IN-LINE CHATBOT COPILOT DRAWER (WITH 1-CLICK CHIPS FROM AIGENERATORVIEW2) */}
                {isCopilotOpen && (
                  <div className="bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 rounded-xl p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between text-indigo-700 dark:text-indigo-300">
                      <div className="flex items-center space-x-1.5 font-bold text-xs">
                        <Bot className="w-4 h-4 text-indigo-600" />
                        <span>Gemini Field Copilot: Chat &amp; Refine This Specific Answer</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveCopilotId(null)}
                        className="text-on-surface-variant hover:text-on-surface"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* 1-Click Quick Instruction Chips */}
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          handleSendCopilotRefine(
                            field.id,
                            'Rewrite this answer in very basic, plain English. Shorten long sentences and remove all jargon.'
                          )
                        }
                        className="text-[10px] bg-surface-container-lowest border border-indigo-300 dark:border-indigo-700 px-2 py-0.5 rounded-md hover:bg-indigo-100 font-bold text-indigo-800 dark:text-indigo-300 cursor-pointer"
                      >
                        ✨ Make English Basic
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleSendCopilotRefine(
                            field.id,
                            'Enrich this response with 40% concrete statistics, quantifiable beneficiary numbers, and percentages from the master idea.'
                          )
                        }
                        className="text-[10px] bg-surface-container-lowest border border-indigo-300 dark:border-indigo-700 px-2 py-0.5 rounded-md hover:bg-indigo-100 font-bold text-indigo-800 dark:text-indigo-300 cursor-pointer"
                      >
                        📊 Add 40% Statistics
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleSendCopilotRefine(
                            field.id,
                            'Make this concise, punchy, and direct without losing core deliverables.'
                          )
                        }
                        className="text-[10px] bg-surface-container-lowest border border-indigo-300 dark:border-indigo-700 px-2 py-0.5 rounded-md hover:bg-indigo-100 font-bold text-indigo-800 dark:text-indigo-300 cursor-pointer"
                      >
                        ✂️ Make Concise
                      </button>
                    </div>

                    {/* Chat Input */}
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={copilotPrompts[field.id] || ''}
                        onChange={(e) =>
                          setCopilotPrompts((prev) => ({ ...prev, [field.id]: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleSendCopilotRefine(field.id);
                        }}
                        placeholder="Type instruction (e.g., 'Make it 50 words', 'Emphasize female leadership', 'Add budget breakdown')..."
                        className="flex-1 px-3 py-1.5 rounded-lg border border-outline-variant bg-surface-container-lowest text-xs text-on-surface dark:text-white focus:outline-none focus:border-indigo-600"
                      />
                      <button
                        type="button"
                        disabled={isCopilotLoading || !(copilotPrompts[field.id] || '').trim()}
                        onClick={() => handleSendCopilotRefine(field.id)}
                        className="px-3.5 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        {isCopilotLoading ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Send className="w-3 h-3" />
                        )}
                        <span>Ask Agent</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* BOTTOM PAGINATION CONTROLS */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-outline-variant/60">
          <div className="flex items-center space-x-2">
            <button
              type="button"
              disabled={currentPageBatch === 1}
              onClick={() => setCurrentPageBatch((prev) => Math.max(1, prev - 1))}
              className="px-3.5 py-2 rounded-xl border border-outline-variant bg-surface-container-low text-xs font-bold text-on-surface hover:bg-surface-container flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Previous Page / Group</span>
            </button>

            <span className="text-xs font-mono text-on-surface-variant font-bold px-2">
              Page {currentPageBatch} of {maxBatchNumber}
            </span>

            <button
              type="button"
              disabled={currentPageBatch === maxBatchNumber}
              onClick={() => setCurrentPageBatch((prev) => prev + 1)}
              className="px-3.5 py-2 rounded-xl border border-outline-variant bg-surface-container-low text-xs font-bold text-on-surface hover:bg-surface-container flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              <span>Next Page</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleAdvanceToNextPage}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <span>+ Create Next Page / Group {maxBatchNumber + 1}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={handleExportWordDoc}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Download Clean Word Dossier</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};