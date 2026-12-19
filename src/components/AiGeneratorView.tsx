// src/components/AiGeneratorView.tsx
import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Bot,
  Building2,
  Check,
  Copy,
  FileDown,
  Key,
  Lightbulb,
  Loader2,
  Plus,
  Search,
  Send,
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

export interface FormQuestionField {
  id: string;
  label: string;
  rawTitle: string;
  wordLimit?: number;
  charLimit?: number;
  required?: boolean;
  suggestedAnswer: string;
}

function calculateWords(text: string): number {
  if (!text) return 0;
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function calculateChars(text: string): number {
  if (!text) return 0;
  return text.length;
}

function cleanFormUrl(raw: string): string {
  if (!raw) return '';
  let str = String(raw).trim();
  const lastHttps = str.lastIndexOf('https://');
  if (lastHttps > 0) str = str.substring(lastHttps).trim();
  const lastHttp = str.lastIndexOf('http://');
  if (lastHttp > 0) str = str.substring(lastHttp).trim();

  if (str.includes('docs.google.com/forms')) {
    str = str.replace(/\/(formResponse|edit|prefill|viewform)(\?.*)?$/i, '/viewform');
    if (!str.endsWith('/viewform')) str = str.replace(/\/?$/, '/viewform');
  }
  return str;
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

  // API Key State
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

  // Form URL
  const [formUrl, setFormUrl] = useState<string>(() => {
    try {
      return localStorage.getItem('draft_form_scrape_url_agent') || '';
    } catch {
      return '';
    }
  });

  // Project Idea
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

  // Questions List
  const [questions, setQuestions] = useState<FormQuestionField[]>(() => {
    try {
      const saved = localStorage.getItem('draft_scraped_fields_agent');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return [
      {
        id: 'q_1',
        label: '1. What is your full name? *',
        rawTitle: 'What is your full name?',
        required: true,
        suggestedAnswer: '',
      },
      {
        id: 'q_2',
        label: '2. What is your email address? *',
        rawTitle: 'What is your email address?',
        required: true,
        suggestedAnswer: '',
      },
      {
        id: 'q_3',
        label: '3. Legal Registered Name of Organization / NGO *',
        rawTitle: 'Organization Name',
        required: true,
        suggestedAnswer: '',
      },
      {
        id: 'q_4',
        label: '4. Executive Summary of Proposed Project (Max 300 words) *',
        rawTitle: 'Executive Summary',
        required: true,
        wordLimit: 300,
        suggestedAnswer: '',
      },
      {
        id: 'q_5',
        label: '5. Specific Aims & Target Beneficiary Numbers *',
        rawTitle: 'Specific Aims',
        required: true,
        suggestedAnswer: '',
      },
      {
        id: 'q_6',
        label: '6. Total Requested Funding Amount (USD) & Budget Breakdown *',
        rawTitle: 'Budget Breakdown',
        required: true,
        suggestedAnswer: '',
      },
    ];
  });

  // UI state
  const [isScraping, setIsScraping] = useState(false);
  const [isFilling, setIsFilling] = useState(false);
  const [fillingStatus, setFillingStatus] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // In-Field Copilot
  const [activeCopilotId, setActiveCopilotId] = useState<string | null>(null);
  const [copilotInput, setCopilotInput] = useState<{ [id: string]: string }>({});
  const [isCopilotBusy, setIsCopilotBusy] = useState(false);

  // Persistence
  useEffect(() => {
    try {
      localStorage.setItem('draft_form_scrape_url_agent', formUrl);
      localStorage.setItem('draft_project_idea_agent', projectIdea);
      localStorage.setItem('draft_scraped_fields_agent', JSON.stringify(questions));
    } catch {}
  }, [formUrl, projectIdea, questions]);

  // Resilient Gemini Caller
  const callGemini = async (prompt: string, maxTokens = 1200): Promise<string> => {
    const finalKey = (apiKey.trim() || (import.meta as any).env?.VITE_GEMINI_API_KEY || '').replace(/[,; ]+$/, '');
    if (!finalKey) {
      setShowKeyModal(true);
      throw new Error('Please set your Gemini API key in the top bar.');
    }

    const models = ['gemini-1.5-flash', 'gemini-1.5-flash-latest', 'gemini-1.5-pro'];
    for (const model of models) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(finalKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: { temperature: 0.3, maxOutputTokens: maxTokens },
            }),
          }
        );

        if (res.status === 429 || res.status === 503) {
          await new Promise((r) => setTimeout(r, 1200));
          continue;
        }

        if (!res.ok) continue;

        const data = await res.json();
        const candidate = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (candidate) return candidate.trim();
      } catch {}
    }
    throw new Error('Gemini could not respond. Please verify your API key or connection.');
  };

  // Scrape Form URL (Google Forms & Web Forms)
  const handleScrapeForm = async () => {
    const clean = cleanFormUrl(formUrl);
    if (!clean.startsWith('http')) {
      onNotify('Please paste a valid form link.', true);
      return;
    }

    setFormUrl(clean);
    setIsScraping(true);
    onNotify('Extracting all form questions...');

    let html = '';
    const proxies = [
      `https://api.allorigins.win/get?url=${encodeURIComponent(clean)}`,
      `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(clean)}`,
    ];

    for (const p of proxies) {
      try {
        const res = await fetch(p, { signal: AbortSignal.timeout(8000) });
        if (res.ok) {
          const text = await res.text();
          if (text.includes('contents')) {
            const parsed = JSON.parse(text);
            html = parsed.contents || '';
          } else {
            html = text;
          }
          if (html.length > 300) break;
        }
      } catch {}
    }

    const extracted: FormQuestionField[] = [];
    const seen = new Set<string>();

    if (html) {
      // 1. Google Forms native JS buffer
      const startMarker = 'FB_PUBLIC_LOAD_DATA_';
      const startIdx = html.indexOf(startMarker);
      if (startIdx !== -1) {
        const eqIdx = html.indexOf('=', startIdx);
        if (eqIdx !== -1) {
          try {
            let chunk = html.slice(eqIdx + 1).trim();
            const endScript = chunk.indexOf(';</script>');
            if (endScript !== -1) chunk = chunk.slice(0, endScript).trim();
            else {
              const sc = chunk.indexOf('</script>');
              if (sc !== -1) {
                chunk = chunk.slice(0, sc).trim();
                if (chunk.endsWith(';')) chunk = chunk.slice(0, -1).trim();
              }
            }

            const parsed = JSON.parse(chunk);
            const items = parsed?.[1]?.[1] || [];

            items.forEach((item: any, idx: number) => {
              const title = item?.[1];
              if (!title || typeof title !== 'string' || item?.[3] === 8) return;

              const cleanTitle = title.replace(/\s+/g, ' ').trim();
              const key = cleanTitle.toLowerCase();
              if (seen.has(key)) return;
              seen.add(key);

              const limits = extractDonorLimits(cleanTitle);
              extracted.push({
                id: `q_${Date.now()}_${idx}`,
                label: `${extracted.length + 1}. ${cleanTitle}`,
                rawTitle: cleanTitle,
                wordLimit: limits.wordLimit,
                charLimit: limits.charLimit,
                required: Boolean(item?.[4]?.[0]?.[2] === 1),
                suggestedAnswer: '',
              });
            });
          } catch (e) {
            console.warn('Google Form buffer parse error:', e);
          }
        }
      }

      // 2. Generic HTML headings/labels
      if (extracted.length === 0) {
        try {
          const parser = new DOMParser();
          const doc = parser.parseFromString(html, 'text/html');
          const elements = doc.querySelectorAll('.M7eMe, div[role="heading"], label, legend');

          elements.forEach((el, idx) => {
            const text = el.textContent?.trim() || '';
            if (text.length > 3 && text.length < 220) {
              const cleanTitle = text.replace(/\s+/g, ' ').trim();
              const key = cleanTitle.toLowerCase();
              if (!seen.has(key) && !key.includes('terms') && !key.includes('privacy') && !key.includes('switch account')) {
                seen.add(key);
                const limits = extractDonorLimits(cleanTitle);
                extracted.push({
                  id: `dom_${Date.now()}_${idx}`,
                  label: `${extracted.length + 1}. ${cleanTitle}`,
                  rawTitle: cleanTitle,
                  wordLimit: limits.wordLimit,
                  charLimit: limits.charLimit,
                  required: text.includes('*'),
                  suggestedAnswer: '',
                });
              }
            }
          });
        } catch {}
      }
    }

    setIsScraping(false);

    if (extracted.length > 0) {
      setQuestions(extracted);
      onNotify(`Loaded all ${extracted.length} questions from the form!`);
    } else {
      onNotify('Could not auto-scrape this link. You can add questions manually below.', true);
    }
  };

  // Auto-Fill All Form Questions
  const handleAutoFillAll = async () => {
    if (!projectIdea.trim()) {
      onNotify('Please write your Core Project Concept first.', true);
      return;
    }
    if (questions.length === 0) {
      onNotify('No questions to fill.', true);
      return;
    }

    setIsFilling(true);
    const updated = [...questions];

    for (let i = 0; i < updated.length; i++) {
      const q = updated[i];
      setFillingStatus(`Answering question ${i + 1} of ${updated.length}...`);

      const labelLower = q.label.toLowerCase();

      // Quick matches for standard info
      if (labelLower.includes('full name') || labelLower.includes('applicant name')) {
        updated[i] = { ...q, suggestedAnswer: 'Dr. Julius Afoni' };
        setQuestions([...updated]);
        continue;
      }
      if (labelLower.includes('email')) {
        updated[i] = { ...q, suggestedAnswer: 'programmes@acohof.org' };
        setQuestions([...updated]);
        continue;
      }
      if (labelLower.includes('organization') || labelLower.includes('ngo')) {
        updated[i] = { ...q, suggestedAnswer: realOrgName };
        setQuestions([...updated]);
        continue;
      }

      let constraint = '';
      if (q.wordLimit) constraint = `Maximum ${q.wordLimit} words. Keep it strictly under ${q.wordLimit} words.`;
      if (q.charLimit) constraint = `Maximum ${q.charLimit} characters.`;

      const prompt = `You are a Grant Writer filling an official grant application form for:
ORGANIZATION: ${realOrgName}

PROJECT CORE SCOPE & PROPOSAL:
${projectIdea}

FORM QUESTION:
"${q.label}"
${constraint ? `RULES: ${constraint}` : ''}

DIRECTIVE:
Provide ONLY the final, direct answer to paste into the form field. No greetings, filler, or intro text.`;

      try {
        const ans = await callGemini(prompt, 800);
        updated[i] = { ...q, suggestedAnswer: ans };
        setQuestions([...updated]);
        await new Promise((r) => setTimeout(r, 300));
      } catch (e) {
        console.warn(`Failed on question ${i}:`, e);
      }
    }

    incrementAiUsage();
    setIsFilling(false);
    setFillingStatus('');
    onNotify('Auto-filled all questions!');
  };

  // In-Field Copilot
  const handleCopilotSend = async (id: string) => {
    const instruction = (copilotInput[id] || '').trim();
    const q = questions.find((item) => item.id === id);
    if (!instruction || !q) return;

    setIsCopilotBusy(true);

    const prompt = `You are a Grant Writing Assistant modifying a specific form answer.

QUESTION: "${q.label}"
CURRENT ANSWER: "${q.suggestedAnswer}"
PROJECT SCOPE: "${projectIdea}"
USER REFINEMENT INSTRUCTION: "${instruction}"
${q.wordLimit ? `Limit: Max ${q.wordLimit} words.` : ''}

Output ONLY the revised answer text.`;

    try {
      const revised = await callGemini(prompt, 800);
      setQuestions((prev) =>
        prev.map((item) => (item.id === id ? { ...item, suggestedAnswer: revised } : item))
      );
      setCopilotInput((prev) => ({ ...prev, [id]: '' }));
      setActiveCopilotId(null);
      incrementAiUsage();
      onNotify('Updated answer!');
    } catch (e: any) {
      onNotify(e.message || 'Copilot failed.', true);
    } finally {
      setIsCopilotBusy(false);
    }
  };

  const handleCopy = (id: string, text: string) => {
    if (!text.trim()) {
      onNotify('This field is empty.', true);
      return;
    }
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
    onNotify('Copied to clipboard!');
  };

  // Export to Word
  const handleExportWord = () => {
    let rowsHtml = '';
    questions.forEach((q) => {
      rowsHtml += `
        <div style="margin-bottom: 18pt;">
          <p style="font-family: 'Cambria', serif; font-size: 12pt; font-weight: bold; color: #0f2942; margin-bottom: 4pt;">
            ${q.label}
          </p>
          <div style="background-color: #f8fafc; border-left: 3pt solid #0f2942; padding: 8pt 12pt;">
            <p style="font-family: 'Cambria', serif; font-size: 11pt; line-height: 150%; color: #0f172a; margin: 0;">
              ${(q.suggestedAnswer || '[Empty]').replace(/\n/g, '<br/>')}
            </p>
          </div>
          <p style="font-size: 8.5pt; color: #64748b; margin-top: 3pt;">
            ${calculateWords(q.suggestedAnswer)} words · ${calculateChars(q.suggestedAnswer)} chars
          </p>
        </div>
      `;
    });

    const doc = `
      <html>
      <head><meta charset='utf-8'><title>Grant Form Responses</title></head>
      <body style="font-family: 'Cambria', Georgia, serif; padding: 24pt;">
        <h1 style="color: #0f2942;">${realOrgName}</h1>
        <h2 style="color: #475569; font-size: 14pt;">Grant Application Form Responses</h2>
        <hr style="border: 1pt solid #cbd5e1; margin-bottom: 18pt;" />
        ${rowsHtml}
      </body>
      </html>
    `;

    const blob = new Blob(['\ufeff', doc], { type: 'application/msword' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Grant_Form_Answers_${realOrgName.replace(/[^a-zA-Z0-9]/g, '_')}.doc`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify('Exported Word document!');
  };

  return (
    <div className="max-w-[1500px] mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-outline-variant/60 pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold text-on-surface dark:text-white">
            Grant Form Agent
          </h1>
          <p className="text-xs sm:text-sm text-on-surface-variant">
            Paste any grant form link (Google Form, portal, etc.), load all questions, and auto-fill responses.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowKeyModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-surface-container-low border border-outline-variant text-xs font-bold text-on-surface hover:bg-surface-container cursor-pointer"
          >
            <Key className="w-3.5 h-3.5 text-amber-500" />
            <span>{apiKey ? 'API Key Saved' : 'Set Gemini Key'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportWord}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer shadow-xs"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>Export to Word</span>
          </button>
        </div>
      </div>

      {/* API Key Modal */}
      {showKeyModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface-container-lowest dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-outline-variant space-y-4">
            <div className="flex items-center justify-between border-b border-outline-variant pb-3">
              <h3 className="font-bold text-sm text-on-surface dark:text-white">Gemini API Key</h3>
              <button type="button" onClick={() => setShowKeyModal(false)}>
                <X className="w-4 h-4 text-on-surface-variant" />
              </button>
            </div>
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

      {/* 1. Core Project Concept */}
      <div className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant/70 rounded-2xl p-5 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Lightbulb className="w-4 h-4 text-amber-500" />
            <h3 className="text-xs font-bold text-on-surface dark:text-white">
              1. Core Project Scope &amp; Target Beneficiaries
            </h3>
          </div>
          <span className="text-[11px] font-mono text-primary font-bold">
            {calculateWords(projectIdea)} words
          </span>
        </div>
        <textarea
          rows={3}
          value={projectIdea}
          onChange={(e) => setProjectIdea(e.target.value)}
          placeholder="Describe your initiative: activities, target beneficiaries, location, requested budget..."
          className="w-full rounded-xl border border-outline-variant dark:border-slate-700 bg-surface-container-low dark:bg-slate-950 p-3 text-xs text-on-surface dark:text-slate-100 font-medium focus:border-primary focus:outline-none leading-relaxed"
        />
      </div>

      {/* 2. Form URL & Questions */}
      <div className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant/70 rounded-2xl p-5 shadow-xs space-y-4">
        {/* Form Link Input */}
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={formUrl}
            onChange={(e) => setFormUrl(e.target.value)}
            placeholder="Paste application form link (Google Form, etc.)..."
            className="flex-1 px-3.5 py-2.5 rounded-xl border border-outline-variant dark:border-slate-700 bg-surface-container-low dark:bg-slate-950 text-xs text-on-surface dark:text-white font-mono focus:border-primary focus:outline-none"
          />
          <button
            type="button"
            disabled={isScraping || !formUrl.trim()}
            onClick={handleScrapeForm}
            className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {isScraping ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
            <span>{isScraping ? 'Reading Form...' : 'Scrape Form Questions'}</span>
          </button>
        </div>

        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-outline-variant/50">
          <div className="flex items-center space-x-2">
            <span className="text-xs font-bold text-on-surface dark:text-white">
              Questions to Answer ({questions.length})
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const newQ: FormQuestionField = {
                  id: `custom_${Date.now()}`,
                  label: `${questions.length + 1}. Custom Question`,
                  rawTitle: 'Custom Question',
                  suggestedAnswer: '',
                };
                setQuestions([...questions, newQ]);
              }}
              className="px-3 py-1.5 rounded-lg border border-outline-variant text-xs font-bold text-on-surface hover:bg-surface-container flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>Add Question</span>
            </button>

            <button
              type="button"
              disabled={isFilling || questions.length === 0}
              onClick={handleAutoFillAll}
              className="px-4 py-1.5 rounded-lg bg-primary hover:bg-primary/90 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-xs"
            >
              {isFilling ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>{fillingStatus || 'Filling Answers...'}</span>
                </>
              ) : (
                <>
                  <Wand2 className="w-3.5 h-3.5 text-amber-300" />
                  <span>Auto-Fill All Questions</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Questions List */}
        <div className="space-y-4 pt-1">
          {questions.map((q, idx) => {
            const words = calculateWords(q.suggestedAnswer);
            const chars = calculateChars(q.suggestedAnswer);
            const isCopilotOpen = activeCopilotId === q.id;

            return (
              <div
                key={q.id}
                className="p-4 rounded-xl border border-outline-variant/70 bg-surface-container-low dark:bg-slate-950 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-outline-variant/40 pb-2">
                  <div className="flex items-center space-x-2">
                    <span className="w-5 h-5 rounded-md bg-surface-container text-on-surface font-mono text-[11px] font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <h4 className="font-bold text-xs sm:text-sm text-on-surface dark:text-white">
                      {q.label}
                    </h4>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded ${
                        q.wordLimit && words > q.wordLimit
                          ? 'bg-red-500/20 text-red-600'
                          : 'bg-surface-container text-on-surface-variant'
                      }`}
                    >
                      {words} {q.wordLimit ? `/ ${q.wordLimit}` : ''} words
                    </span>

                    <button
                      type="button"
                      onClick={() => setActiveCopilotId(isCopilotOpen ? null : q.id)}
                      className="text-xs px-2.5 py-1 rounded-lg border border-outline-variant bg-surface-container-lowest text-indigo-600 font-bold hover:bg-surface-container flex items-center gap-1 cursor-pointer"
                    >
                      <Bot className="w-3 h-3" />
                      <span>Copilot</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCopy(q.id, q.suggestedAnswer)}
                      className="text-xs px-2.5 py-1 rounded-lg border border-outline-variant bg-surface-container-lowest text-primary font-bold hover:bg-surface-container flex items-center gap-1 cursor-pointer"
                    >
                      {copiedId === q.id ? (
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
                      onClick={() => setQuestions(questions.filter((item) => item.id !== q.id))}
                      className="p-1 text-on-surface-variant hover:text-red-500 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <textarea
                  rows={q.label.length < 40 && !q.wordLimit ? 2 : 4}
                  value={q.suggestedAnswer}
                  onChange={(e) => {
                    const val = e.target.value;
                    setQuestions((prev) =>
                      prev.map((item) => (item.id === q.id ? { ...item, suggestedAnswer: val } : item))
                    );
                  }}
                  placeholder="Answer will appear here..."
                  className="w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest dark:bg-slate-900 p-3 text-xs text-on-surface dark:text-slate-100 font-medium focus:border-primary focus:outline-none leading-relaxed"
                />

                {/* Copilot Drawer */}
                {isCopilotOpen && (
                  <div className="bg-indigo-50 dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 rounded-xl p-3 flex gap-2">
                    <input
                      type="text"
                      value={copilotInput[q.id] || ''}
                      onChange={(e) =>
                        setCopilotInput((prev) => ({ ...prev, [q.id]: e.target.value }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleCopilotSend(q.id);
                      }}
                      placeholder="e.g. 'Make it 50 words', 'Emphasize female leadership'..."
                      className="flex-1 px-3 py-1.5 rounded-lg border border-outline-variant bg-surface-container-lowest text-xs text-on-surface dark:text-white focus:outline-none focus:border-indigo-600"
                    />
                    <button
                      type="button"
                      disabled={isCopilotBusy || !(copilotInput[q.id] || '').trim()}
                      onClick={() => handleCopilotSend(q.id)}
                      className="px-3.5 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      {isCopilotBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
                      <span>Update</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};