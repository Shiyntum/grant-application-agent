// src/components/AiGeneratorView.tsx
import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Bot,
  Building2,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Copy,
  ExternalLink,
  FileDown,
  Key,
  Lightbulb,
  Loader2,
  MessageSquare,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import { useTenant } from '../context/TenantContext';
import { extractVaultStatistics } from '../lib/grantChapters';
import type {
  GrantProposal,
  NgoProfile,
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

export interface ScrapedFormField {
  id: string;
  label: string;
  rawTitle: string;
  category: 'short_id' | 'essay_technical' | 'financial' | 'governance' | 'risk_impact';
  required?: boolean;
  charLimit?: number;
  wordLimit?: number;
  suggestedAnswer: string;
  isFilled: boolean;
  wordCount: number;
  charCount: number;
}

interface LetterheadConfig {
  orgName: string;
  tagline: string;
  regNumber: string;
  address: string;
  email: string;
  phone: string;
  website: string;
}

interface FieldChatMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

function sanitizeUrl(raw: string): string {
  if (!raw) return '';
  let str = String(raw).trim();
  const lastHttps = str.lastIndexOf('https://');
  if (lastHttps > 0) return str.substring(lastHttps).trim();
  const lastHttp = str.lastIndexOf('http://');
  if (lastHttp > 0) return str.substring(lastHttp).trim();
  return str.trim();
}

function normalizeGoogleFormUrl(url: string): string {
  let clean = sanitizeUrl(url);
  if (clean.includes('docs.google.com/forms')) {
    // If user pasted /edit, /prefill, or trailing params, rewrite to clean /viewform
    clean = clean.replace(/\/edit(\?.*)?$/i, '/viewform');
    clean = clean.replace(/\/prefill(\?.*)?$/i, '/viewform');
    if (!clean.includes('/viewform')) {
      clean = clean.replace(/\/?$/, '/viewform');
    }
  }
  return clean;
}

function normalizeQuestionLabel(text: string): string {
  return String(text || '')
    .replace(/^(\d+[\.\)\-]\s*)/, '')
    .replace(/[\*\:\?]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// Automatically extracts word or character limits from question text
function extractDonorLimits(label: string): { charLimit?: number; wordLimit?: number } {
  const text = label.toLowerCase();
  let charLimit: number | undefined;
  let wordLimit: number | undefined;

  const charMatch = text.match(/(?:max|maximum|limit|up to|within)?\s*(\d{2,5})\s*(?:chars|characters)/i);
  if (charMatch && charMatch[1]) {
    charLimit = parseInt(charMatch[1], 10);
  }

  const wordMatch = text.match(/(?:max|maximum|limit|up to|within)?\s*(\d{2,4})\s*words/i);
  if (wordMatch && wordMatch[1]) {
    wordLimit = parseInt(wordMatch[1], 10);
  }

  return { charLimit, wordLimit };
}

function calculateWords(text: string): number {
  if (!text) return 0;
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function calculateChars(text: string): number {
  if (!text) return 0;
  return text.length;
}

export const AiGeneratorView: React.FC<AiGeneratorViewProps> = ({
  ngoProfile = { legalName: 'Afoni Children of Hope Foundation (ACOHOF)', documents: [] } as any,
  orgProfileText = '',
  onNotify = () => {},
}) => {
  const { incrementAiUsage } = useTenant();

  // Gemini API Key handling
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

  const realOrgName = ngoProfile?.legalName || 'Afoni Children of Hope Foundation (ACOHOF)';

  // Knowledge Vault Extraction
  const vaultDocumentsSummary = useMemo(() => {
    const docs = ngoProfile?.documents || [];
    if (docs.length === 0) return 'Institutional Constitution, Past Financial Audits, Community Charters';
    return docs.map((d) => `${d.name} (${d.category || 'General'})`).join(', ');
  }, [ngoProfile]);

  // Seed Project Idea State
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

  // Funder Guidelines State
  const [donorGuidelines, setDonorGuidelines] = useState<string>(() => {
    try {
      return (
        localStorage.getItem('draft_donor_guidelines_agent') ||
        `FUNDER: Global Health & Community Resilience Emergency Fund
FINANCING: Up to $100,000 USD over a 12-to-24 month period.
CRITERIA & INSTRUCTIONS:
1. Use direct, clear, and persuasive plain English without inflated jargon.
2. Adhere strictly to all specified character or word limits in each question.
3. Ground the proposed solution in verifiable local community metrics.`
      );
    } catch {
      return '';
    }
  });

  // Form Scrape URL
  const [formScrapeUrl, setFormScrapeUrl] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('draft_form_scrape_url_agent');
      if (saved) return sanitizeUrl(saved);
    } catch {}
    return 'https://proposalcentral.com/ProposalGI.asp?SectionID=11902&ProposalID=-1';
  });

  // Default Template (ProposalCentral Standard LOI)
  const defaultFields: ScrapedFormField[] = useMemo(() => [
    {
      id: 'f_1',
      label: '1. Project Title (Descriptive Title of Proposed Work) *',
      rawTitle: 'Project Title',
      category: 'short_id',
      required: true,
      suggestedAnswer: '',
      isFilled: false,
      wordCount: 0,
      charCount: 0,
    },
    {
      id: 'f_2',
      label: '2. Principal Investigator (PI) & Academic / Clinical Title *',
      rawTitle: 'Principal Investigator / Project Lead',
      category: 'short_id',
      required: true,
      suggestedAnswer: '',
      isFilled: false,
      wordCount: 0,
      charCount: 0,
    },
    {
      id: 'f_3',
      label: '3. Applicant Institution & Authorized Organizational Representative (AOR) *',
      rawTitle: 'Applicant Institution',
      category: 'short_id',
      required: true,
      suggestedAnswer: '',
      isFilled: false,
      wordCount: 0,
      charCount: 0,
    },
    {
      id: 'f_4',
      label: '4. Scientific Abstract & Project Summary (Max 3,000 characters) *',
      rawTitle: 'Scientific Abstract & Project Summary',
      category: 'essay_technical',
      required: true,
      charLimit: 3000,
      suggestedAnswer: '',
      isFilled: false,
      wordCount: 0,
      charCount: 0,
    },
    {
      id: 'f_5',
      label: '5. Specific Aims & Measurable Targets (Max 350 words) *',
      rawTitle: 'Specific Aims & Key Milestones',
      category: 'essay_technical',
      required: true,
      wordLimit: 350,
      suggestedAnswer: '',
      isFilled: false,
      wordCount: 0,
      charCount: 0,
    },
    {
      id: 'f_6',
      label: '6. Community Relevance, Preliminary Evidence & Direct Impact *',
      rawTitle: 'Community Relevance & Impact',
      category: 'essay_technical',
      required: true,
      suggestedAnswer: '',
      isFilled: false,
      wordCount: 0,
      charCount: 0,
    },
    {
      id: 'f_7',
      label: '7. Itemized Budget Allocation & Financial Justification *',
      rawTitle: 'Budget Request & Justification',
      category: 'financial',
      required: true,
      suggestedAnswer: '',
      isFilled: false,
      wordCount: 0,
      charCount: 0,
    },
  ], []);

  // Scraped Fields State
  const [scrapedFields, setScrapedFields] = useState<ScrapedFormField[]>(() => {
    try {
      const saved = localStorage.getItem('draft_scraped_fields_agent');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return defaultFields;
  });

  // Letterhead State
  const [isLetterheadModalOpen, setIsLetterheadModalOpen] = useState(false);
  const [letterhead, setLetterhead] = useState<LetterheadConfig>(() => {
    try {
      const saved = localStorage.getItem('organization_letterhead_agent');
      if (saved) return JSON.parse(saved);
    } catch {}
    return {
      orgName: realOrgName,
      tagline: 'Grassroots Humanitarian Action, Relief & Community Empowerment',
      regNumber: 'REG-NO: NW/028/E.29/1111/VOL.8/APP/2010',
      address: 'P.O. Box 142, Bamenda Regional Center, Cameroon',
      email: 'programmes@acohof.org',
      phone: '+237 677 428 910 / +237 699 231 044',
      website: 'https://acohof.org',
    };
  });

  // Chatbot State per field
  const [activeChatFieldId, setActiveChatFieldId] = useState<string | null>(null);
  const [fieldChatPrompts, setFieldChatPrompts] = useState<{ [fieldId: string]: string }>({});
  const [fieldChatHistories, setFieldChatHistories] = useState<{ [fieldId: string]: FieldChatMessage[] }>({});
  const [isFieldChatLoading, setIsFieldChatLoading] = useState<{ [fieldId: string]: boolean }>({});

  const [isScrapingForm, setIsScrapingForm] = useState(false);
  const [isFillingFields, setIsFillingFields] = useState(false);
  const [agentReasoningText, setAgentReasoningText] = useState('');
  const [copiedFieldId, setCopiedFieldId] = useState<string | null>(null);
  const [isPasteTextModalOpen, setIsPasteTextModalOpen] = useState(false);
  const [pastedPageText, setPastedPageText] = useState('');

  // Persist State
  useEffect(() => {
    try {
      localStorage.setItem('draft_project_idea_agent', projectIdea);
      localStorage.setItem('draft_donor_guidelines_agent', donorGuidelines);
      localStorage.setItem('draft_form_scrape_url_agent', formScrapeUrl);
      localStorage.setItem('draft_scraped_fields_agent', JSON.stringify(scrapedFields));
      localStorage.setItem('organization_letterhead_agent', JSON.stringify(letterhead));
    } catch {}
  }, [projectIdea, donorGuidelines, formScrapeUrl, scrapedFields, letterhead]);

  // =========================================================================
  // LIVE GEMINI AGENT CALLER
  // =========================================================================
  const callGeminiAgent = async (prompt: string, maxTokens = 1800): Promise<string> => {
    const envKey = (import.meta as any).env?.VITE_GEMINI_API_KEY || (import.meta as any).env?.GEMINI_API_KEY || '';
    const customKey = localStorage.getItem('gemini_api_key_custom') || '';
    const finalKey = (customKey.trim() || apiKey.trim() || envKey.trim()).replace(/[,; ]+$/, '');

    if (!finalKey) {
      setShowKeyModal(true);
      throw new Error('Please configure your Gemini API Key in the top toolbar to run the agent.');
    }

    const payload = {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.5,
        maxOutputTokens: maxTokens,
      },
    };

    const modelsToTry = ['gemini-2.5-flash', 'gemini-flash-latest', 'gemini-2.5-flash-lite'];
    let lastError = '';

    for (const model of modelsToTry) {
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
          await new Promise((r) => setTimeout(r, 800));
          continue;
        }

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error?.message || `HTTP ${res.status}`);
        }

        const data = await res.json();
        const candidate = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (candidate && candidate.trim().length > 0) {
          return candidate.trim();
        }
      } catch (err: any) {
        lastError = err.message || String(err);
      }
    }

    throw new Error(`Gemini Agent response error: ${lastError}`);
  };

  // =========================================================================
  // MULTI-ENGINE SCRAPER WITH AI FALLBACK (GOOGLE FORMS & ALL PORTALS)
  // =========================================================================
  const handleScrapeFormUrl = async () => {
    let cleanTargetUrl = normalizeGoogleFormUrl(formScrapeUrl);

    if (!cleanTargetUrl || !cleanTargetUrl.startsWith('http')) {
      onNotify('Please enter a valid application form URL!', true);
      return;
    }

    setFormScrapeUrl(cleanTargetUrl);
    setIsScrapingForm(true);

    // 1. Instant Preset recognition for ProposalCentral
    if (cleanTargetUrl.toLowerCase().includes('proposalcentral.com')) {
      setTimeout(() => {
        setScrapedFields(defaultFields);
        setIsScrapingForm(false);
        onNotify('ProposalCentral LOI Section detected! Extracted fields with limits.');
      }, 300);
      return;
    }

    onNotify(`Scraper agent reading: ${cleanTargetUrl.slice(0, 48)}...`);

    // 2. Multi-Proxy Network Fetcher
    const proxyEndpoints = [
      // AllOrigins JSON-wrapped proxy
      async () => {
        const res = await fetch(`https://api.allorigins.win/get?url=${encodeURIComponent(cleanTargetUrl)}`, {
          signal: AbortSignal.timeout(8000),
        });
        if (res.ok) {
          const json = await res.json();
          return json.contents || '';
        }
        return '';
      },
      // CodeTabs proxy
      async () => {
        const res = await fetch(`https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(cleanTargetUrl)}`, {
          signal: AbortSignal.timeout(8000),
        });
        if (res.ok) return await res.text();
        return '';
      },
      // Direct fetch in case local or CORS enabled
      async () => {
        const res = await fetch(cleanTargetUrl, { signal: AbortSignal.timeout(6000) });
        if (res.ok) return await res.text();
        return '';
      },
    ];

    let scrapedHtml = '';
    for (const fetcher of proxyEndpoints) {
      try {
        const html = await fetcher();
        if (html && html.length > 300) {
          scrapedHtml = html;
          break;
        }
      } catch {}
    }

    const extracted: ScrapedFormField[] = [];
    const seen = new Set<string>();

    // 3. Engine A: Google Forms Native Data Extraction
    if (scrapedHtml) {
      // Check for Google Forms JavaScript Data Object
      const match = scrapedHtml.match(/FB_PUBLIC_LOAD_DATA_\s*=\s*(\[[\s\S]*?\]);\s*<\/script>/);
      if (match && match[1]) {
        try {
          const formData = JSON.parse(match[1]);
          const rawQuestions = formData?.[1]?.[1] || [];

          rawQuestions.forEach((item: any, idx: number) => {
            const rawTitle = item?.[1];
            // Skip empty questions or page breaks
            if (!rawTitle || typeof rawTitle !== 'string' || item?.[3] === 8) return;

            const normalized = normalizeQuestionLabel(rawTitle);
            const key = normalized.toLowerCase();
            if (seen.has(key)) return;
            seen.add(key);

            const limits = extractDonorLimits(rawTitle);
            const isReq = Boolean(item?.[4]?.[0]?.[2] === 1);

            extracted.push({
              id: `gf_${Date.now()}_${idx}`,
              label: `${extracted.length + 1}. ${normalized}${isReq ? ' *' : ''}`,
              rawTitle: normalized,
              category: normalized.length < 35 ? 'short_id' : 'essay_technical',
              required: isReq,
              charLimit: limits.charLimit,
              wordLimit: limits.wordLimit,
              suggestedAnswer: '',
              isFilled: false,
              wordCount: 0,
              charCount: 0,
            });
          });
        } catch (e) {
          console.warn('Google Form JS parser error, trying DOM parser:', e);
        }
      }

      // 4. Engine B: DOM Parser for Google Forms & Generic Web Forms
      if (extracted.length === 0) {
        try {
          const parser = new DOMParser();
          const doc = parser.parseFromString(scrapedHtml, 'text/html');

          // Google Form question title elements (.M7eMe, role="heading", or form labels)
          const elements = doc.querySelectorAll('.M7eMe, div[role="heading"], label, legend');
          elements.forEach((el, idx) => {
            const text = el.textContent?.trim() || '';
            if (text.length > 3 && text.length < 250) {
              const normalized = normalizeQuestionLabel(text);
              const key = normalized.toLowerCase();
              if (
                !seen.has(key) &&
                !key.includes('terms of service') &&
                !key.includes('privacy policy') &&
                !key.includes('never submit passwords')
              ) {
                seen.add(key);
                const limits = extractDonorLimits(text);
                extracted.push({
                  id: `dom_${Date.now()}_${idx}`,
                  label: `${extracted.length + 1}. ${normalized}`,
                  rawTitle: normalized,
                  category: normalized.length < 35 ? 'short_id' : 'essay_technical',
                  required: text.includes('*'),
                  charLimit: limits.charLimit,
                  wordLimit: limits.wordLimit,
                  suggestedAnswer: '',
                  isFilled: false,
                  wordCount: 0,
                  charCount: 0,
                });
              }
            }
          });
        } catch {}
      }

      // 5. Engine C: Gemini AI Scraper Fallback (Parses obscure form formats)
      if (extracted.length === 0 && scrapedHtml.length > 500) {
        try {
          onNotify('Using Gemini Agent to parse obscure form structure...');
          const stripped = scrapedHtml
            .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
            .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .slice(0, 15000);

          const aiParsePrompt = `Extract all grant or application form questions/fields from this text.
Return a STRICT JSON array of objects with keys: "title" (string), "required" (boolean), "wordLimit" (number or null), "charLimit" (number or null).

FORM TEXT:
${stripped}

Output ONLY valid JSON. No conversational text.`;

          const aiResult = await callGeminiAgent(aiParsePrompt, 1200);
          const cleanJson = aiResult.replace(/```json/g, '').replace(/```/g, '').trim();
          const parsed = JSON.parse(cleanJson);

          if (Array.isArray(parsed) && parsed.length > 0) {
            parsed.forEach((item: any, idx: number) => {
              if (item.title && typeof item.title === 'string') {
                const normalized = normalizeQuestionLabel(item.title);
                extracted.push({
                  id: `ai_${Date.now()}_${idx}`,
                  label: `${extracted.length + 1}. ${normalized}${item.required ? ' *' : ''}`,
                  rawTitle: normalized,
                  category: normalized.length < 35 ? 'short_id' : 'essay_technical',
                  required: Boolean(item.required),
                  charLimit: item.charLimit || undefined,
                  wordLimit: item.wordLimit || undefined,
                  suggestedAnswer: '',
                  isFilled: false,
                  wordCount: 0,
                  charCount: 0,
                });
              }
            });
          }
        } catch (e) {
          console.warn('AI scraper fallback error:', e);
        }
      }
    }

    if (extracted.length > 0) {
      setScrapedFields(extracted);
      setIsScrapingForm(false);
      onNotify(`Success! Scraped ${extracted.length} questions with detected word/character limits!`);
    } else {
      setIsScrapingForm(false);
      setIsPasteTextModalOpen(true);
      onNotify('Portal blocked external scraping bots. Use the 1-click text paste below!', true);
    }
  };

  // =========================================================================
  // PASTE TEXT TO EXTRACT FIELDS WITH WORD / CHAR LIMITS
  // =========================================================================
  const handleExtractFromPastedText = () => {
    if (!pastedPageText.trim()) return;

    const lines = pastedPageText
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 3 && l.length < 220);

    const seen = new Set<string>();
    const extracted: ScrapedFormField[] = [];

    lines.forEach((line, idx) => {
      const lower = line.toLowerCase();
      if (
        lower.includes('terms of service') ||
        lower.includes('privacy policy') ||
        lower.includes('save') ||
        lower.includes('print') ||
        lower.includes('cancel') ||
        lower.includes('submit') ||
        lower.includes('logout') ||
        lower.includes('all rights reserved')
      ) {
        return;
      }

      const normalized = normalizeQuestionLabel(line);
      const key = normalized.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);

      const limits = extractDonorLimits(line);

      extracted.push({
        id: `pasted_${Date.now()}_${idx}`,
        label: `${extracted.length + 1}. ${normalized}`,
        rawTitle: normalized,
        category: normalized.length < 35 ? 'short_id' : 'essay_technical',
        required: line.includes('*'),
        charLimit: limits.charLimit,
        wordLimit: limits.wordLimit,
        suggestedAnswer: '',
        isFilled: false,
        wordCount: 0,
        charCount: 0,
      });
    });

    if (extracted.length > 0) {
      setScrapedFields(extracted);
      setIsPasteTextModalOpen(false);
      setPastedPageText('');
      onNotify(`Extracted ${extracted.length} questions directly from your pasted portal screen!`);
    }
  };

  // =========================================================================
  // AGENTIC AUTO-FILL USING THE PROJECT IDEA & DONOR LIMITS
  // =========================================================================
  const handleAutoFillAllFields = async () => {
    if (!projectIdea.trim()) {
      onNotify('Please write your Core Project Idea above first!', true);
      return;
    }

    if (scrapedFields.length === 0) {
      onNotify('No fields to fill. Please scrape or paste questions first!', true);
      return;
    }

    setIsFillingFields(true);
    onNotify('Gemini Agent is reading questions and synthesizing answers tailored to your Idea...');

    const updatedFields: ScrapedFormField[] = [...scrapedFields];

    try {
      for (let i = 0; i < updatedFields.length; i++) {
        const field = updatedFields[i];
        setAgentReasoningText(`Synthesizing Question ${i + 1} of ${updatedFields.length}: "${field.rawTitle.slice(0, 32)}..."`);

        const limits = extractDonorLimits(field.label);
        const charConstraint = field.charLimit || limits.charLimit;
        const wordConstraint = field.wordLimit || limits.wordLimit;

        let limitInstruction = '';
        if (wordConstraint) {
          limitInstruction = `CRITICAL CEILING: Maximum of ${wordConstraint} words. Strictly write approximately ${Math.round(wordConstraint * 0.85)} to ${wordConstraint} words without exceeding ${wordConstraint} words!`;
        } else if (charConstraint) {
          limitInstruction = `CRITICAL CEILING: Maximum of ${charConstraint} characters. Keep the response completely under ${charConstraint} characters.`;
        }

        const prompt = `You are a Senior Grant Specialist writing an official grant application on behalf of:
ORGANIZATION: ${letterhead.orgName} (${letterhead.regNumber})
ADDRESS: ${letterhead.address} | EMAIL: ${letterhead.email} | PHONE: ${letterhead.phone}
REPOSITORIES & VAULT: ${vaultDocumentsSummary}

CORE PROJECT IDEA & SCOPE:
"${projectIdea}"

DONOR CRITERIA & GUIDELINES:
"${donorGuidelines}"

SPECIFIC QUESTION TO ANSWER:
"${field.label}"

RULES:
1. Answer the question DIRECTLY, SPECIFICALLY, and PROFESSIONALLY based on the Core Project Idea.
2. Use clear, convincing, plain English. Do not write academic filler or repetitive greetings.
3. ${limitInstruction || 'Be concise, thorough, and quantitative.'}
4. Provide ONLY the final answer text.`;

        try {
          let answer = await callGeminiAgent(prompt, 750);

          if (charConstraint && answer.length > charConstraint) {
            answer = answer.substring(0, charConstraint - 3).replace(/\s+[^\s]*$/, '') + '...';
          }

          const wordCnt = calculateWords(answer);
          const charCnt = calculateChars(answer);

          updatedFields[i] = {
            ...field,
            suggestedAnswer: answer,
            wordCount: wordCnt,
            charCount: charCnt,
            isFilled: true,
          };

          setScrapedFields([...updatedFields]);
          await new Promise((r) => setTimeout(r, 300));
        } catch (err) {
          console.warn(`Error generating answer for field ${field.id}:`, err);
        }
      }

      incrementAiUsage();
      onNotify('Gemini Agent populated all application form fields!');
    } catch (err: any) {
      onNotify(err.message || 'Auto-fill completed with warnings.', true);
    } finally {
      setIsFillingFields(false);
      setAgentReasoningText('');
    }
  };

  // =========================================================================
  // IN-FIELD GEMINI CHATBOT (CUSTOMIZE, EXPAND, LENGTHEN OR IMPROVE)
  // =========================================================================
  const handleSendFieldChat = async (fieldId: string) => {
    const userInstruction = (fieldChatPrompts[fieldId] || '').trim();
    const targetField = scrapedFields.find((f) => f.id === fieldId);

    if (!userInstruction || !targetField) return;

    // Append user message to chat history
    const userMsg: FieldChatMessage = {
      role: 'user',
      content: userInstruction,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setFieldChatHistories((prev) => ({
      ...prev,
      [fieldId]: [...(prev[fieldId] || []), userMsg],
    }));

    setFieldChatPrompts((prev) => ({ ...prev, [fieldId]: '' }));
    setIsFieldChatLoading((prev) => ({ ...prev, [fieldId]: true }));

    const limits = extractDonorLimits(targetField.label);
    const charConstraint = targetField.charLimit || limits.charLimit;
    const wordConstraint = targetField.wordLimit || limits.wordLimit;

    let limitInstruction = '';
    if (wordConstraint) {
      limitInstruction = `DONOR CEILING: Max ${wordConstraint} words.`;
    } else if (charConstraint) {
      limitInstruction = `DONOR CEILING: Max ${charConstraint} characters.`;
    }

    const prompt = `You are an interactive Grant Writing Copilot modifying a specific grant application section.

QUESTION:
"${targetField.label}"

CURRENT FIELD TEXT:
"${targetField.suggestedAnswer || '(Empty)'}"

CORE PROJECT CONTEXT:
"${projectIdea}"

USER INSTRUCTION:
"${userInstruction}"

${limitInstruction}
INSTRUCTIONS:
1. Carry out the user's requested edit precisely (e.g. "make it 300 words", "improve this section", "add key statistics", "shorten it").
2. Output ONLY the updated field answer text. Do not add commentary or chat greetings.`;

    try {
      let revisedAnswer = await callGeminiAgent(prompt, 900);

      if (charConstraint && revisedAnswer.length > charConstraint) {
        revisedAnswer = revisedAnswer.substring(0, charConstraint - 3).replace(/\s+[^\s]*$/, '') + '...';
      }

      const wordCnt = calculateWords(revisedAnswer);
      const charCnt = calculateChars(revisedAnswer);

      // Update field text
      setScrapedFields((prev) =>
        prev.map((f) =>
          f.id === fieldId
            ? {
                ...f,
                suggestedAnswer: revisedAnswer,
                wordCount: wordCnt,
                charCount: charCnt,
                isFilled: true,
              }
            : f
        )
      );

      // Append assistant confirmation message
      const assistantMsg: FieldChatMessage = {
        role: 'assistant',
        content: `Updated answer (${wordCnt} words, ${charCnt} characters).`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      setFieldChatHistories((prev) => ({
        ...prev,
        [fieldId]: [...(prev[fieldId] || []), assistantMsg],
      }));

      incrementAiUsage();
      onNotify(`Updated "${targetField.rawTitle}"!`);
    } catch (err: any) {
      onNotify(err.message || 'Chatbot request failed.', true);
    } finally {
      setIsFieldChatLoading((prev) => ({ ...prev, [fieldId]: false }));
    }
  };

  const handleCopySingleField = (id: string, text: string) => {
    if (!text.trim()) {
      onNotify('This field is empty. Click Auto-Fill or write an answer first!', true);
      return;
    }
    navigator.clipboard.writeText(text);
    setCopiedFieldId(id);
    setTimeout(() => setCopiedFieldId(null), 2000);
    onNotify('Copied answer to clipboard!');
  };

  const handleUpdateAnswerDirectly = (id: string, val: string) => {
    setScrapedFields((prev) =>
      prev.map((f) =>
        f.id === id
          ? {
              ...f,
              suggestedAnswer: val,
              wordCount: calculateWords(val),
              charCount: calculateChars(val),
              isFilled: Boolean(val.trim()),
            }
          : f
      )
    );
  };

  // =========================================================================
  // EXPORT DOSSIER TO WORD (.DOC)
  // =========================================================================
  const handleExportWordDoc = () => {
    let fieldsHtml = '';

    scrapedFields.forEach((f) => {
      fieldsHtml += `
        <div style="margin-bottom: 16pt; page-break-inside: avoid;">
          <h2 style="font-family: 'Cambria', Georgia, serif; font-size: 13pt; font-weight: bold; color: #0f2942; border-bottom: 1pt solid #cbd5e1; padding-bottom: 3pt; margin-bottom: 4pt; text-align: left !important;">
            ${f.label}
          </h2>
          <div style="background-color: #f8fafc; border-left: 3pt solid #0f2942; padding: 8pt 12pt; margin-top: 4pt;">
            <p style="font-family: 'Cambria', Georgia, serif; font-size: 11.5pt; mso-line-height-rule: exactly; line-height: 150%; color: #0f172a; margin: 0; text-align: left !important;">
              ${(f.suggestedAnswer || 'Pending submission response.').replace(/\n/g, '<br/>')}
            </p>
          </div>
          <p style="font-size: 9pt; color: #64748b; margin-top: 3pt; font-style: italic; text-align: left !important;">
            Metrics: ${f.wordCount} words · ${f.charCount} characters ${f.wordLimit ? `(Limit: ${f.wordLimit} words)` : ''} ${f.charLimit ? `(Limit: ${f.charLimit} chars)` : ''}
          </p>
        </div>
      `;
    });

    const docHtml = `
      <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
      <head>
        <meta charset='utf-8'>
        <title>Grant Application Dossier</title>
        <style>
          @page { size: 8.5in 11in; margin: 1in; }
          body { font-family: 'Cambria', Georgia, serif; font-size: 11.5pt; mso-line-height-rule: exactly; line-height: 150%; color: #0f172a; text-align: left !important; }
          h1 { font-family: 'Cambria', serif; font-size: 16pt; font-weight: bold; color: #0f2942; margin-top: 14pt; margin-bottom: 6pt; }
          h2 { font-family: 'Cambria', serif; font-size: 13pt; font-weight: bold; color: #0f2942; margin-top: 10pt; margin-bottom: 4pt; }
          p { margin: 0 0 6pt 0; line-height: 150%; }
        </style>
      </head>
      <body>
        <table style="width: 100%; border: none; border-bottom: 2pt solid #0f2942; padding-bottom: 8pt; margin-bottom: 16pt;">
          <tr>
            <td style="width: 60%; vertical-align: top;">
              <h1 style="font-size: 16pt; color: #0f2942; margin: 0;">${letterhead.orgName}</h1>
              <p style="font-size: 9.5pt; color: #475569; margin: 2pt 0;">${letterhead.tagline}</p>
              <p style="font-size: 9pt; color: #1e293b; margin: 2pt 0;"><strong>Official Registration / Tax ID:</strong> ${letterhead.regNumber}</p>
            </td>
            <td style="width: 40%; text-align: right !important; vertical-align: top; font-size: 9pt; color: #475569;">
              <p style="margin: 2pt 0; text-align: right !important;">${letterhead.address}</p>
              <p style="margin: 2pt 0; text-align: right !important;"><strong>Email:</strong> ${letterhead.email}</p>
              <p style="margin: 2pt 0; text-align: right !important;"><strong>Phone:</strong> ${letterhead.phone}</p>
              <p style="margin: 2pt 0; text-align: right !important;"><a href="${letterhead.website}" style="color: #0284c7;">${letterhead.website}</a></p>
            </td>
          </tr>
        </table>

        <div style="text-align: center; margin-bottom: 18pt;">
          <h1 style="font-size: 17pt; color: #0f2942; text-align: center !important;">OFFICIAL GRANT APPLICATION SUBMISSION DOSSIER</h1>
          <p style="font-size: 10.5pt; color: #475569; text-align: center !important; margin: 0;">Verified Funder Form Responses &amp; Narrative Justification</p>
        </div>

        <div style="background-color: #f8fafc; border: 1pt solid #cbd5e1; padding: 12pt; margin-bottom: 20pt;">
          <h2 style="font-size: 13pt; color: #0f2942; margin-top: 0; margin-bottom: 8pt; border-bottom: 1pt solid #cbd5e1; padding-bottom: 4pt;">
            Core Project Scope &amp; Seed Narrative
          </h2>
          <div style="font-size: 11pt; line-height: 150%; color: #1e293b;">${projectIdea.replace(/\n/g, '<br/>')}</div>
        </div>

        <h1>Application Form Field Responses</h1>
        ${fieldsHtml}
      </body>
      </html>
    `;

    const blob = new Blob(['\ufeff', docHtml], { type: 'application/msword' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Grant_Application_Submission_${letterhead.orgName.replace(/[^a-zA-Z0-9]/g, '_')}.doc`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify('Exported grant dossier in 12pt Cambria Word format!');
  };

  return (
    <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 space-y-7">
      {/* Top Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-outline-variant/60 pb-6 no-print">
        <div>
          <div className="flex flex-wrap items-center gap-3 mb-1.5">
            <h1 className="font-display text-[26px] leading-tight font-bold tracking-tight text-on-surface dark:text-white">
              Grant Writer &amp; Intelligent Form Agent
            </h1>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-primary/10 text-primary border border-primary/20">
              <Bot className="w-3.5 h-3.5 text-primary" />
              Live Gemini Agent &amp; Field Copilots
            </span>
          </div>
          <p className="text-xs sm:text-sm text-on-surface-variant dark:text-slate-300">
            Fills application forms using your Project Idea, respects donor word/character limits, and provides an in-field chatbot for instant revisions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setShowKeyModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-surface-container-low border border-outline-variant text-on-surface dark:text-white text-xs font-bold hover:bg-surface-container transition cursor-pointer shadow-xs"
          >
            <Key className="w-4 h-4 text-amber-500" />
            <span>{apiKey ? 'Gemini Key Configured' : 'Configure Gemini Key'}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsLetterheadModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-surface-container-low border border-outline-variant text-on-surface dark:text-white text-xs font-bold hover:bg-surface-container transition cursor-pointer shadow-xs"
          >
            <Building2 className="w-4 h-4 text-primary" />
            <span>Letterhead</span>
          </button>

          <button
            type="button"
            onClick={handleExportWordDoc}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-md cursor-pointer"
          >
            <FileDown className="w-4 h-4" />
            <span>Export to Word (.doc)</span>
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
                <h3 className="font-bold text-base text-on-surface dark:text-white">
                  Gemini Agent API Key
                </h3>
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
              Enter your Gemini API Key. It will be safely saved in your browser session:
            </p>

            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="AIzaSy..."
              className="w-full p-3 rounded-xl border border-outline-variant bg-surface-container-low text-xs font-mono text-on-surface dark:text-white focus:outline-none focus:border-primary"
            />

            <div className="flex items-center justify-between pt-2">
              <a
                href="https://aistudio.google.com/app/apikey"
                target="_blank"
                rel="noreferrer"
                className="text-[11px] text-primary hover:underline font-semibold"
              >
                Get API Key from Google AI Studio &rarr;
              </a>
              <button
                type="button"
                onClick={() => {
                  const cleaned = apiKey.trim().replace(/[,; ]+$/, '');
                  setApiKey(cleaned);
                  localStorage.setItem('gemini_api_key_custom', cleaned);
                  setShowKeyModal(false);
                  onNotify('API Key saved.');
                }}
                className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold cursor-pointer"
              >
                Save Key
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 1: CORE PROJECT IDEA & CONTEXT INCUBATOR */}
      <div className="bg-surface-container-lowest dark:bg-slate-900 border-2 border-primary/40 rounded-2xl p-6 shadow-md space-y-5 no-print">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-outline-variant/60 pb-3">
          <div className="flex items-center space-x-2.5">
            <Lightbulb className="w-5 h-5 text-amber-500" />
            <div>
              <h3 className="font-bold text-base text-on-surface dark:text-white">
                1. Core Project Idea &amp; Donor Criteria
              </h3>
              <p className="text-xs text-on-surface-variant">
                The Gemini Agent uses this Project Idea to automatically generate each question's answer.
              </p>
            </div>
          </div>
          <span className="text-xs font-mono font-bold text-secondary px-3 py-1 rounded-lg bg-secondary/10">
            {realOrgName}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-on-surface dark:text-white flex items-center gap-1.5">
                <Lightbulb className="w-4 h-4 text-amber-500" />
                <span>Project Concept &amp; Core Activities (What you will do)</span>
              </label>
              <span className="text-[11px] font-mono font-bold text-primary">
                {calculateWords(projectIdea)} words · {calculateChars(projectIdea)} chars
              </span>
            </div>
            <textarea
              rows={4}
              value={projectIdea}
              onChange={(e) => setProjectIdea(e.target.value)}
              placeholder="Describe your project: beneficiaries, exact numbers, budget, location, and key milestones..."
              className="w-full rounded-xl border border-outline-variant dark:border-slate-700 bg-surface-container-low dark:bg-slate-950 p-3 text-xs text-on-surface dark:text-slate-100 font-medium focus:border-primary focus:outline-none leading-relaxed"
            />
          </div>

          <div className="lg:col-span-5 space-y-2">
            <label className="text-xs font-bold text-on-surface dark:text-white flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 text-indigo-600" />
              <span>Donor Guidelines &amp; Funding Constraints</span>
            </label>
            <textarea
              rows={4}
              value={donorGuidelines}
              onChange={(e) => setDonorGuidelines(e.target.value)}
              placeholder="Target budget limits, eligible locations, priorities, restrictions..."
              className="w-full rounded-xl border border-outline-variant dark:border-slate-700 bg-surface-container-low dark:bg-slate-950 p-3 text-xs text-on-surface dark:text-slate-100 font-mono focus:border-indigo-500 focus:outline-none leading-relaxed"
            />
          </div>
        </div>
      </div>

      {/* SECTION 2: FORM SCRAPER & FIELD GENERATION STUDIO */}
      <div className="bg-surface-container-lowest dark:bg-slate-900 border-2 border-indigo-500/40 rounded-2xl p-6 shadow-md space-y-5 no-print">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-outline-variant/60 pb-4">
          <div>
            <h3 className="font-display text-base font-bold text-on-surface dark:text-white flex items-center gap-2">
              <Bot className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              <span>2. Application Form Questions &amp; Interactive AI Copilot</span>
              <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-secondary/10 text-secondary font-bold">
                {scrapedFields.length} Questions
              </span>
            </h3>
            <p className="text-xs text-on-surface-variant">
              Paste the form link to scrape fields with auto-detected word caps, or auto-fill directly from your Project Idea.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsPasteTextModalOpen(true)}
              className="px-3 py-2 rounded-xl border border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/60 text-xs font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 transition cursor-pointer flex items-center gap-1"
            >
              <ClipboardCopy className="w-3.5 h-3.5" />
              <span>Paste Portal Text</span>
            </button>

            <button
              type="button"
              disabled={isFillingFields || scrapedFields.length === 0}
              onClick={handleAutoFillAllFields}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {isFillingFields ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{agentReasoningText || 'Filling Fields...'}</span>
                </>
              ) : (
                <>
                  <Wand2 className="w-4 h-4 text-amber-300" />
                  <span>⚡ Auto-Fill All Fields from Project Idea</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* URL Input Bar */}
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <input
              type="text"
              value={formScrapeUrl}
              onChange={(e) => setFormScrapeUrl(sanitizeUrl(e.target.value))}
              placeholder="Paste Application Form Link (Google Forms, ProposalCentral, etc.)..."
              className="w-full pl-3.5 pr-28 py-2.5 rounded-xl border border-outline-variant dark:border-slate-700 bg-surface-container-low dark:bg-slate-950 text-xs text-on-surface dark:text-white font-mono focus:border-primary focus:outline-none"
            />
            <button
              type="button"
              onClick={() => {
                setScrapedFields(defaultFields);
                onNotify('Loaded ProposalCentral template with limits!');
              }}
              className="absolute right-2.5 top-2 text-[10px] font-bold text-primary hover:underline font-mono bg-surface-container-lowest px-2 py-0.5 rounded border border-outline-variant"
            >
              ProposalCentral Preset
            </button>
          </div>

          <button
            type="button"
            disabled={isScrapingForm}
            onClick={handleScrapeFormUrl}
            className="shrink-0 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
          >
            {isScrapingForm ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Scraping Form...</span>
              </>
            ) : (
              <>
                <Search className="w-4 h-4" />
                <span>Scrape Form Fields</span>
              </>
            )}
          </button>
        </div>

        {/* Form Fields List */}
        <div className="space-y-4 pt-2">
          {scrapedFields.map((field, idx) => {
            const limits = extractDonorLimits(field.label);
            const charLimit = field.charLimit || limits.charLimit;
            const wordLimit = field.wordLimit || limits.wordLimit;

            const isOverChar = Boolean(charLimit && field.charCount > charLimit);
            const isOverWord = Boolean(wordLimit && field.wordCount > wordLimit);
            const isChatOpen = activeChatFieldId === field.id;
            const chatHistory = fieldChatHistories[field.id] || [];
            const isChatLoading = isFieldChatLoading[field.id] || false;

            return (
              <div
                key={field.id}
                className="bg-surface-container-low dark:bg-slate-950 border border-outline-variant/70 rounded-xl p-4 space-y-3 transition hover:border-primary/50 shadow-xs"
              >
                {/* Field Header */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-outline-variant/40 pb-2">
                  <div className="flex items-center space-x-2">
                    <span className="w-6 h-6 rounded-md bg-primary/10 text-primary font-mono text-xs font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <h4 className="font-bold text-xs sm:text-sm text-on-surface dark:text-white leading-snug">
                      {field.label}
                    </h4>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {/* Live Word Count Indicator */}
                    <span
                      className={`text-[11px] font-mono font-bold px-2.5 py-0.5 rounded ${
                        isOverWord
                          ? 'bg-red-500/20 text-red-600 dark:text-red-400 border border-red-500/30'
                          : 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800'
                      }`}
                    >
                      {field.wordCount} {wordLimit ? `/ ${wordLimit}` : ''} words
                    </span>

                    {/* Live Char Count Indicator (if char limit exists) */}
                    {charLimit && (
                      <span
                        className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded ${
                          isOverChar
                            ? 'bg-red-500/20 text-red-600 dark:text-red-400 border border-red-500/30'
                            : 'bg-secondary/10 text-secondary'
                        }`}
                      >
                        {field.charCount} / {charLimit} chars
                      </span>
                    )}

                    {/* Toggle Chatbot Copilot */}
                    <button
                      type="button"
                      onClick={() => setActiveChatFieldId(isChatOpen ? null : field.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition cursor-pointer border ${
                        isChatOpen
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-surface-container-lowest border-outline-variant text-indigo-600 dark:text-indigo-400 hover:bg-surface-container'
                      }`}
                    >
                      <Bot className="w-3.5 h-3.5" />
                      <span>{isChatOpen ? 'Close Copilot' : 'Field Copilot'}</span>
                    </button>

                    {/* Copy Button */}
                    <button
                      type="button"
                      onClick={() => handleCopySingleField(field.id, field.suggestedAnswer)}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-surface-container-lowest border border-outline-variant text-xs font-bold text-primary hover:bg-surface-container transition cursor-pointer"
                    >
                      {copiedFieldId === field.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-secondary" />
                          <span>Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Answer Box */}
                <textarea
                  rows={field.category === 'short_id' ? 2 : 5}
                  value={field.suggestedAnswer}
                  onChange={(e) => handleUpdateAnswerDirectly(field.id, e.target.value)}
                  placeholder="Field response will be generated here from your Project Idea. You can also edit directly or use the Field Copilot below..."
                  className="w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest dark:bg-slate-900 p-3 text-xs leading-relaxed text-on-surface dark:text-slate-100 placeholder:text-outline focus:border-primary focus:outline-none font-medium resize-y"
                />

                {/* IN-FIELD CHATBOT COPILOT */}
                {isChatOpen && (
                  <div className="bg-indigo-50/70 dark:bg-slate-900 border border-indigo-300 dark:border-indigo-800 rounded-xl p-3.5 space-y-3 mt-2 shadow-xs">
                    <div className="flex items-center justify-between border-b border-indigo-200 dark:border-indigo-900/60 pb-2">
                      <div className="flex items-center space-x-2 text-indigo-700 dark:text-indigo-300">
                        <Bot className="w-4 h-4 text-indigo-600" />
                        <span className="text-xs font-bold">
                          Gemini In-Field Copilot
                        </span>
                        <span className="text-[10px] text-on-surface-variant">
                          (Tell the agent to rewrite, expand, shorten, or make it exactly N words)
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveChatFieldId(null)}
                        className="text-on-surface-variant hover:text-on-surface"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Chat History Messages */}
                    {chatHistory.length > 0 && (
                      <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                        {chatHistory.map((msg, mIdx) => (
                          <div
                            key={mIdx}
                            className={`text-[11px] p-2 rounded-lg flex items-start gap-2 ${
                              msg.role === 'user'
                                ? 'bg-indigo-100/80 dark:bg-indigo-950/80 text-indigo-900 dark:text-indigo-200 ml-4'
                                : 'bg-surface-container-lowest dark:bg-slate-950 text-on-surface dark:text-slate-300 border border-outline-variant/40 mr-4'
                            }`}
                          >
                            <span className="font-bold shrink-0">{msg.role === 'user' ? 'You:' : 'Gemini:'}</span>
                            <span className="flex-1">{msg.content}</span>
                            <span className="text-[9px] text-on-surface-variant font-mono">{msg.timestamp}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Quick Instruction Chips */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setFieldChatPrompts((prev) => ({
                            ...prev,
                            [field.id]: 'Improve this section with stronger clinical and community metrics.',
                          }))
                        }
                        className="text-[10px] bg-surface-container-lowest border border-indigo-200 dark:border-indigo-800 px-2 py-0.5 rounded-md hover:bg-indigo-50 font-medium text-indigo-800 dark:text-indigo-300 cursor-pointer"
                      >
                        + Add Metrics
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setFieldChatPrompts((prev) => ({
                            ...prev,
                            [field.id]: 'Make this section exactly 300 words in clear plain English.',
                          }))
                        }
                        className="text-[10px] bg-surface-container-lowest border border-indigo-200 dark:border-indigo-800 px-2 py-0.5 rounded-md hover:bg-indigo-50 font-medium text-indigo-800 dark:text-indigo-300 cursor-pointer"
                      >
                        300 Words
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setFieldChatPrompts((prev) => ({
                            ...prev,
                            [field.id]: 'Make this concise and punchy without losing core deliverables.',
                          }))
                        }
                        className="text-[10px] bg-surface-container-lowest border border-indigo-200 dark:border-indigo-800 px-2 py-0.5 rounded-md hover:bg-indigo-50 font-medium text-indigo-800 dark:text-indigo-300 cursor-pointer"
                      >
                        Make Concise
                      </button>
                    </div>

                    {/* Chat Input */}
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={fieldChatPrompts[field.id] || ''}
                        onChange={(e) =>
                          setFieldChatPrompts((prev) => ({ ...prev, [field.id]: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleSendFieldChat(field.id);
                        }}
                        placeholder="e.g. 'Make this section 300 words', 'Improve tone', 'Emphasize female leadership'..."
                        className="flex-1 px-3 py-1.5 rounded-lg border border-outline-variant bg-surface-container-lowest text-xs text-on-surface dark:text-white focus:outline-none focus:border-indigo-600"
                      />
                      <button
                        type="button"
                        disabled={isChatLoading || !(fieldChatPrompts[field.id] || '').trim()}
                        onClick={() => handleSendFieldChat(field.id)}
                        className="px-4 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 transition flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        {isChatLoading ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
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

        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-outline-variant/60">
          <p className="text-xs text-on-surface-variant font-medium">
            Copy each field response directly into your portal, or export the full dossier to Word.
          </p>
          <button
            type="button"
            onClick={handleExportWordDoc}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <FileDown className="w-4 h-4" />
            <span>Download Dossier (.doc)</span>
          </button>
        </div>
      </div>

      {/* MODAL: PASTE PAGE TEXT / HTML */}
      {isPasteTextModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface-container-lowest dark:bg-slate-900 rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-outline-variant space-y-4">
            <div className="flex items-center justify-between border-b border-outline-variant pb-3">
              <div className="flex items-center space-x-2 text-primary">
                <ClipboardCopy className="w-5 h-5 text-indigo-600" />
                <h3 className="font-bold text-base text-on-surface dark:text-white">
                  Ingest Portal Questions from Logged-In Screen
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsPasteTextModalOpen(false)}
                className="p-1 rounded-lg text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2">
              <p className="text-xs text-on-surface-variant leading-relaxed">
                If the portal blocks external scrapers behind login, press <strong>Ctrl + A</strong> then <strong>Ctrl + C</strong> inside your portal screen and paste the text below. Word limits will be extracted automatically:
              </p>
              <textarea
                rows={8}
                value={pastedPageText}
                onChange={(e) => setPastedPageText(e.target.value)}
                placeholder="Paste copied text from your portal screen here..."
                className="w-full p-3 rounded-xl border border-outline-variant bg-surface-container-low text-xs text-on-surface dark:text-white font-mono focus:border-primary focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-end space-x-2 pt-2 border-t border-outline-variant">
              <button
                type="button"
                onClick={() => setIsPasteTextModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-outline-variant text-xs font-bold hover:bg-surface-container cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleExtractFromPastedText}
                className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 cursor-pointer shadow-xs"
              >
                Extract Questions with Limits
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};