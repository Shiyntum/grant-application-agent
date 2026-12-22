// src/components/AiGeneratorView2.tsx
import React, { useMemo, useState, useEffect } from 'react';
import {
  BookOpen,
  Bot,
  Check,
  Compass,
  Copy,
  FileDown,
  FileText,
  Key,
  Lightbulb,
  Loader2,
  Save,
  Send,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import { useTenant } from '../context/TenantContext';
import type { NgoProfile } from '../types';

interface AiGeneratorView2Props {
  ngoProfile?: NgoProfile;
  orgProfileText?: string;
  onNotify?: (message: string, isError?: boolean) => void;
}

interface ChapterSpec {
  id: string;
  number: number;
  title: string;
  subtitle: string;
  targetWordCount: number;
  estPages: string;
  rubricFocus: string;
  content: string;
  wordCount: number;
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

// Cleans raw markdown artifacts (#, ##, ***, ---, **)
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

// Convert clean text with tables to professional Microsoft Word HTML
function formatTextToWordHtml(text: string): string {
  if (!text) return '';

  const lines = text.split('\n');
  let html = '';
  let inTable = false;
  let tableHeaderParsed = false;

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i].trim();

    // Skip empty separator lines
    if (rawLine === '---' || rawLine === '***' || rawLine === '___') {
      continue;
    }

    // Table Row Detection
    if (rawLine.startsWith('|') && rawLine.endsWith('|')) {
      if (rawLine.match(/^\|(\s*[-:]+\s*\|)+$/)) {
        tableHeaderParsed = true;
        continue;
      }

      const cells = rawLine
        .split('|')
        .slice(1, -1)
        .map((c) => c.trim().replace(/\*\*/g, ''));

      if (!inTable) {
        inTable = true;
        tableHeaderParsed = false;
        html += '<table width="100%" cellpadding="6" cellspacing="0" style="width:100%; border-collapse:collapse; margin:10pt 0 14pt 0;">';
      }

      if (!tableHeaderParsed) {
        html += '<tr style="background-color:#0f2942;">';
        cells.forEach((cell) => {
          html += `<th style="border:1pt solid #cbd5e1; font-family:\'Cambria\',serif; font-size:10pt; font-weight:bold; padding:6pt 8pt; text-align:left; color:#ffffff;">${cell}</th>`;
        });
        html += '</tr>';
      } else {
        html += '<tr style="background-color:#ffffff;">';
        cells.forEach((cell) => {
          html += `<td style="border:1pt solid #cbd5e1; font-family:\'Cambria\',serif; font-size:10pt; padding:6pt 8pt; text-align:left; vertical-align:top; color:#0f172a;">${cell}</td>`;
        });
        html += '</tr>';
      }
    } else {
      if (inTable) {
        html += '</table>';
        inTable = false;
        tableHeaderParsed = false;
      }

      // Check for clean Section Numbered Headers (e.g., "1.1 Institutional Mandate" or "SECTION 1:")
      const isHeader =
        /^(\d+\.\d+|\b[A-Z\s]{4,}\b|\d+\.\s+[A-Z])/.test(rawLine) &&
        rawLine.length < 90 &&
        !rawLine.endsWith('.');

      if (isHeader) {
        html += `<h2 style="font-family:\'Cambria\',serif; font-size:13pt; font-weight:bold; color:#0f2942; margin-top:14pt; margin-bottom:4pt; border-bottom:1pt solid #cbd5e1; padding-bottom:2pt; text-align:left !important;">${rawLine}</h2>`;
      } else if (rawLine.startsWith('• ') || rawLine.startsWith('- ')) {
        const bulletText = rawLine.replace(/^[•\-]\s*/, '');
        html += `<p style="margin:2pt 0 2pt 18pt; font-family:\'Cambria\',serif; font-size:11pt; line-height:150%; color:#0f172a; text-align:left !important;">• ${bulletText}</p>`;
      } else if (rawLine.length > 0) {
        html += `<p style="margin:0 0 6pt 0; font-family:\'Cambria\',serif; font-size:11pt; line-height:150%; color:#0f172a; text-align:left !important;">${rawLine}</p>`;
      }
    }
  }

  if (inTable) {
    html += '</table>';
  }

  return html;
}

export const AiGeneratorView2: React.FC<AiGeneratorView2Props> = ({
  ngoProfile = { legalName: 'Afoni Children of Hope Foundation (ACOHOF)', documents: [] } as any,
  orgProfileText = '',
  onNotify = () => {},
}) => {
  const { incrementAiUsage } = useTenant();

  // Safely retrieve Gemini key from localStorage or Vite environment variables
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

  // Vault documents string
  const vaultDocumentsSummary = useMemo(() => {
    const docs = ngoProfile?.documents || [];
    if (docs.length === 0) return 'Official Registration Decree, Past Financial Audits, Community Charters';
    return docs.map((d) => `${d.name} (${d.category || 'General'})`).join(', ');
  }, [ngoProfile]);

  const realOrgName = ngoProfile?.legalName || 'Afoni Children of Hope Foundation (ACOHOF)';

  // Core User Inputs
  const [projectTitle, setProjectTitle] = useState('Emergency Food Relief & Nutritional Support for Conflict-Affected Families');
  const [targetLocation, setTargetLocation] = useState('Bamenda II Municipality & Ngoketunjia Division, North-West Region, Cameroon');
  const [targetBudget, setTargetBudget] = useState('25000');
  const [targetDuration, setTargetDuration] = useState('6 Months');
  const [seedIdea, setSeedIdea] = useState(
    'Distributing 100 bags of 50kg parboiled rice and emergency food rations to 100 vulnerable families displaced by the crisis, prioritizing female-headed households, disabled individuals, and malnourished children.'
  );
  const [donorGuidelines, setDonorGuidelines] = useState(
    'FUNDER: Emergency Humanitarian Assistance Pool\nFOCUS: Immediate food security, transparent beneficiary selection, protection of IDPs, itemized procurement budget, and zero fraud leakage.'
  );

  // Letterhead config
  const [letterhead, setLetterhead] = useState<LetterheadConfig>(() => {
    try {
      const saved = localStorage.getItem('organization_letterhead_v2');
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

  // Copilot input
  const [copilotInput, setCopilotInput] = useState('');
  const [isCopilotThinking, setIsCopilotThinking] = useState(false);

  // 6 Pillars Architecture
  const [activeChapterId, setActiveChapterId] = useState<string>('pillar_1');
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatingAll, setGeneratingAll] = useState(false);
  const [agentStatusText, setAgentStatusText] = useState('');

  const [chapters, setChapters] = useState<ChapterSpec[]>([
    {
      id: 'pillar_1',
      number: 1,
      title: 'Pillar 1: Executive Summary & Project Overview',
      subtitle: 'Problem Snapshot, Core Intervention, Beneficiary Counts & Theory of Change',
      targetWordCount: 850,
      estPages: '2 Pages',
      rubricFocus: 'Executive clarity: Needs, exact numbers, and budget value at a glance in plain English.',
      content: '',
      wordCount: 0,
    },
    {
      id: 'pillar_2',
      number: 2,
      title: 'Pillar 2: Needs Assessment & Conflict Context',
      subtitle: 'Local Humanitarian Realities, IDP Vulnerabilities & Target Beneficiaries',
      targetWordCount: 1100,
      estPages: '2.5 Pages',
      rubricFocus: 'Ground reality: Clear facts on displaced families, food costs, and child malnutrition.',
      content: '',
      wordCount: 0,
    },
    {
      id: 'pillar_3',
      number: 3,
      title: 'Pillar 3: Project Design, SMART Objectives & LogFrame Matrix',
      subtitle: 'Goal, 3-4 SMART Objectives, 4-Column LogFrame Table & Protection Safeguards',
      targetWordCount: 1000,
      estPages: '2.5 Pages',
      rubricFocus: 'Causal linkage: Clean 4-column LogFrame table linking Activities to Outcomes.',
      content: '',
      wordCount: 0,
    },
    {
      id: 'pillar_4',
      number: 4,
      title: 'Pillar 4: Implementation Methodology, Logistics & Risk Management',
      subtitle: 'Procurement Strategy, Distribution Protocol, Risk Matrix & Gantt Timeline',
      targetWordCount: 1400,
      estPages: '3 Pages',
      rubricFocus: 'Operational feasibility: Transparent distribution, do-no-harm safeguards, risk table, and timeline.',
      content: '',
      wordCount: 0,
    },
    {
      id: 'pillar_5',
      number: 5,
      title: 'Pillar 5: MEAL Framework & Community Accountability',
      subtitle: 'Indicators Table, Verification Tools, Complaint Desks & Post-Distribution Monitoring',
      targetWordCount: 950,
      estPages: '2 Pages',
      rubricFocus: 'Accountability: Safe complaints hotline, feedback boxes, and post-distribution surveys.',
      content: '',
      wordCount: 0,
    },
    {
      id: 'pillar_6',
      number: 6,
      title: 'Pillar 6: Organizational Track Record & Itemized Budget',
      subtitle: 'Institutional Capacity, Zero-Leakage Governance & Clean 6-Column Budget Table',
      targetWordCount: 1200,
      estPages: '3 Pages',
      rubricFocus: 'Value for money: Clean 6-column line-item budget and proven audit history.',
      content: '',
      wordCount: 0,
    },
  ]);

  // Load draft from local storage
  useEffect(() => {
    try {
      const saved = localStorage.getItem('real_gemini_grant_agent_v3');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.chapters && parsed.chapters.length === 6) {
          setChapters(parsed.chapters);
          if (parsed.projectTitle) setProjectTitle(parsed.projectTitle);
          if (parsed.targetLocation) setTargetLocation(parsed.targetLocation);
          if (parsed.seedIdea) setSeedIdea(parsed.seedIdea);
          if (parsed.donorGuidelines) setDonorGuidelines(parsed.donorGuidelines);
          if (parsed.targetBudget) setTargetBudget(parsed.targetBudget);
          if (parsed.targetDuration) setTargetDuration(parsed.targetDuration);
        }
      }
    } catch {}
  }, []);

  const handleSaveDraft = () => {
    try {
      localStorage.setItem(
        'real_gemini_grant_agent_v3',
        JSON.stringify({ projectTitle, targetLocation, seedIdea, donorGuidelines, targetBudget, targetDuration, chapters })
      );
      onNotify('Proposal draft saved to local workspace.');
    } catch {
      onNotify('Failed to save to local storage.', true);
    }
  };

  const activeChapter = chapters.find((c) => c.id === activeChapterId) || chapters[0];

  // =========================================================================
  // DILIGENT MULTI-MODEL LIVE GEMINI ENGINE (PLAIN ENGLISH, NO SYMBOLS)
  // =========================================================================
  const callGoogleGeminiLive = async (prompt: string): Promise<string> => {
    const envKey = (import.meta as any).env?.VITE_GEMINI_API_KEY || (import.meta as any).env?.GEMINI_API_KEY || '';
    const customKey = localStorage.getItem('gemini_api_key_custom') || '';
    const finalKey = (customKey.trim() || apiKey.trim() || envKey.trim()).replace(/[,; ]+$/, '');

    if (!finalKey) {
      setShowKeyModal(true);
      throw new Error('Please configure your Gemini API Key in the top toolbar to run the Agent.');
    }

    const systemPrompt = `You are an expert Senior Humanitarian Grant Writer for ${realOrgName} (${letterhead.regNumber}).
You are writing an official grant proposal for:
• Project: "${projectTitle}"
• Location: "${targetLocation}"
• Budget: $${Number(targetBudget).toLocaleString()} USD (${targetDuration})
• Core Intervention: "${seedIdea}"
• Funder Guidelines: "${donorGuidelines}"
• Knowledge Vault Documents: "${vaultDocumentsSummary}"

STRICT FORMATTING & STYLE RULES:
1. USE VERY BASIC, PLAIN, ACTIVE ENGLISH: Write clearly and directly. Avoid pompous or academic buzzwords like "synergistic paradigm", "falsifiable hypothesis", or "multifaceted dynamics". Make it easy for any reviewer to read and understand.
2. DO NOT USE MARKDOWN SYMBOLS: Never write hashtags (#, ##, ###), horizontal dividers (---, ***), or asterisks (**, *).
3. NUMBER YOUR HEADINGS CLEANLY: Use plain numbered headings like "1.1 Community Background", "1.2 Project Objectives", "1.3 Expected Results".
4. STRUCTURED DATA: When providing budgets, risk matrix, or LogFrames, output clean Markdown tables with column headers (| Item | Cost |).`;

    const payload = {
      contents: [
        {
          parts: [{ text: `${systemPrompt}\n\n${prompt}` }],
        },
      ],
      generationConfig: {
        temperature: 0.6,
        maxOutputTokens: 2000,
      },
    };

    const modelsToTry = ['gemini-flash-latest', 'gemini-2.5-flash', 'gemini-2.5-flash-lite'];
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
  // GENERATE SINGLE PILLAR WITH REAL GEMINI
  // =========================================================================
  const handleGeneratePillar = async (pillarId: string) => {
    const ch = chapters.find((c) => c.id === pillarId);
    if (!ch) return;

    setIsGenerating(true);
    setAgentStatusText(`Gemini is authoring ${ch.title}...`);

    const chapterPrompt = `Please write the full narrative section for:
"${ch.title}" (${ch.subtitle})

TARGET LENGTH: ~${ch.targetWordCount} words.
FUNDER EMPHASIS: ${ch.rubricFocus}

INSTRUCTIONS:
- Ground the writing directly in ${targetLocation} and the core idea: "${seedIdea}".
- Write in simple, persuasive plain English without robotic phrases.
- Do not output the main pillar title at the very beginning (it is already in the document header). Start directly with the first numbered sub-section.
- Do not use hashtags (#), asterisks (*), or dashes (---) for formatting.
- If this section needs a budget, timeline, or LogFrame, format it cleanly as a standard table.`;

    try {
      const rawGenerated = await callGoogleGeminiLive(chapterPrompt);
      const cleanContent = cleanMarkdownSymbols(rawGenerated);

      setChapters((prev) =>
        prev.map((c) =>
          c.id === pillarId
            ? {
                ...c,
                content: cleanContent,
                wordCount: cleanContent.split(/\s+/).filter(Boolean).length,
              }
            : c
        )
      );

      incrementAiUsage();
      onNotify(`Synthesized ${ch.title} successfully in clean plain English!`);
    } catch (err: any) {
      onNotify(err.message || 'Failed to call Gemini API.', true);
    } finally {
      setIsGenerating(false);
      setAgentStatusText('');
    }
  };

  // =========================================================================
  // GENERATE ALL PILLARS SEQUENTIALLY WITH REAL GEMINI
  // =========================================================================
  const handleGenerateAllPillars = async () => {
    setGeneratingAll(true);

    try {
      for (let i = 0; i < chapters.length; i++) {
        const ch = chapters[i];
        setAgentStatusText(`Gemini authoring Pillar ${i + 1} of 6: ${ch.title}...`);

        const prompt = `Write the complete content for:
"${ch.title}" (${ch.subtitle})
Target: ~${ch.targetWordCount} words.
Funder Focus: ${ch.rubricFocus}

Project Details:
- Title: ${projectTitle}
- Location: ${targetLocation}
- Budget: $${targetBudget} USD
- Duration: ${targetDuration}
- Intervention: ${seedIdea}

Use simple, natural plain English. Do NOT use #, *, or ---. Start directly with sub-section 1.`;

        const rawText = await callGoogleGeminiLive(prompt);
        const cleanText = cleanMarkdownSymbols(rawText);

        setChapters((prev) =>
          prev.map((c) =>
            c.id === ch.id
              ? {
                  ...c,
                  content: cleanText,
                  wordCount: cleanText.split(/\s+/).filter(Boolean).length,
                }
              : c
          )
        );

        await new Promise((resolve) => setTimeout(resolve, 600));
      }

      incrementAiUsage();
      onNotify('Successfully generated all 6 Pillars with Google Gemini!');
    } catch (err: any) {
      onNotify(err.message || 'Generation halted.', true);
    } finally {
      setGeneratingAll(false);
      setAgentStatusText('');
    }
  };

  // =========================================================================
  // REAL CHAT COPILOT: DIRECTLY REWRITES THIS ACTIVE CHAPTER VIA API
  // =========================================================================
  const handleCopilotSubmit = async (customInstruction?: string) => {
    const instruction = customInstruction || copilotInput;
    if (!instruction.trim()) return;

    if (!activeChapter.content.trim()) {
      onNotify('This pillar is empty. Click "⚡ Synthesize This Pillar with Gemini" first!', true);
      return;
    }

    setIsCopilotThinking(true);
    onNotify(`Gemini Copilot is revising ${activeChapter.title}...`);

    const prompt = `You are a grant specialist editing and revising "${activeChapter.title}".

CURRENT DRAFT TO REVISE:
${activeChapter.content}

USER'S EXACT REVISION REQUEST:
"${instruction.trim()}"

REVISION INSTRUCTIONS:
1. Rewrite the entire chapter to weave the user's changes cleanly into the text and tables.
2. Use very basic, natural, active plain English.
3. DO NOT use hashtags (#), asterisks (*), or lines (---).
4. Output only the complete revised chapter text without conversational prefixes like "Here is the revised draft:".`;

    try {
      const rewritten = await callGoogleGeminiLive(prompt);
      const cleanRewritten = cleanMarkdownSymbols(rewritten);

      setChapters((prev) =>
        prev.map((c) =>
          c.id === activeChapterId
            ? {
                ...c,
                content: cleanRewritten,
                wordCount: cleanRewritten.split(/\s+/).filter(Boolean).length,
              }
            : c
        )
      );

      incrementAiUsage();
      setCopilotInput('');
      onNotify(`Gemini Copilot updated ${activeChapter.title}!`);
    } catch (err: any) {
      onNotify(err.message || 'Failed to refine with Gemini.', true);
    } finally {
      setIsCopilotThinking(false);
    }
  };

  // =========================================================================
  // WORD EXPORT: CLEAN, PROFESSIONAL LAYOUT WITH 0 AWKWARD GAPS
  // =========================================================================
  const handleExportWordDoc = () => {
    let chaptersHtml = '';

    chapters.forEach((ch, idx) => {
      const formattedContent = formatTextToWordHtml(ch.content);
      chaptersHtml += `
        <div style="page-break-before: ${idx === 0 ? 'auto' : 'always'}; margin-top: 18pt; margin-bottom: 24pt;">
          <h1 style="font-family: 'Cambria', Georgia, serif; font-size: 15pt; font-weight: bold; color: #0f2942; border-bottom: 1.5pt solid #0f2942; padding-bottom: 3pt; margin-bottom: 4pt; text-align: left !important;">
            ${ch.title}
          </h1>
          <p style="font-family: 'Cambria', Georgia, serif; font-size: 9.5pt; color: #475569; font-style: italic; margin-bottom: 12pt; text-align: left !important;">
            <strong>Funder Objective Focus:</strong> ${ch.subtitle}
          </p>
          <div style="font-family: 'Cambria', Georgia, serif; font-size: 11pt; line-height: 150%; color: #0f172a; text-align: left !important;">
            ${formattedContent || '<p>Content pending generation.</p>'}
          </div>
        </div>
      `;
    });

    const fullDoc = `
      <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
      <head>
        <meta charset='utf-8'>
        <title>${projectTitle}</title>
        <style>
          @page { size: 8.5in 11in; margin: 1in; }
          body { 
            font-family: 'Cambria', Georgia, serif; 
            font-size: 11pt; 
            line-height: 150%; 
            color: #0f172a; 
            text-align: left !important; 
          }
          h1 { font-family: 'Cambria', serif; font-size: 15pt; font-weight: bold; color: #0f2942; margin-top: 14pt; margin-bottom: 6pt; text-align: left !important; }
          h2 { font-family: 'Cambria', serif; font-size: 12.5pt; font-weight: bold; color: #0f2942; margin-top: 12pt; margin-bottom: 4pt; text-align: left !important; }
          p { margin: 0 0 6pt 0; line-height: 150%; text-align: left !important; }
        </style>
      </head>
      <body>
        <!-- Letterhead Header -->
        <table width="100%" cellpadding="0" cellspacing="0" style="width: 100%; border-bottom: 2pt solid #0f2942; padding-bottom: 8pt; margin-bottom: 16pt;">
          <tr>
            <td style="width: 60%; vertical-align: top; text-align: left !important;">
              <h1 style="font-size: 16pt; color: #0f2942; margin: 0; line-height: 120%;">${letterhead.orgName}</h1>
              <p style="font-size: 9.5pt; color: #475569; margin: 2pt 0;">${letterhead.tagline}</p>
              <p style="font-size: 9pt; color: #1e293b; margin: 2pt 0;"><strong>Official Registration:</strong> ${letterhead.regNumber}</p>
            </td>
            <td style="width: 40%; vertical-align: top; text-align: right !important; font-size: 9pt; color: #475569;">
              <p style="margin: 1pt 0; text-align: right !important;">${letterhead.address}</p>
              <p style="margin: 1pt 0; text-align: right !important;"><strong>Email:</strong> ${letterhead.email}</p>
              <p style="margin: 1pt 0; text-align: right !important;"><strong>Phone:</strong> ${letterhead.phone}</p>
              <p style="margin: 1pt 0; text-align: right !important;"><a href="${letterhead.website}" style="color: #0284c7;">${letterhead.website}</a></p>
            </td>
          </tr>
        </table>

        <!-- Single Clean Document Title Block (Zero Empty Boxes) -->
        <div style="background-color: #f8fafc; border: 1pt solid #cbd5e1; padding: 12pt 16pt; margin-bottom: 18pt; text-align: left !important;">
          <p style="font-size: 11pt; font-weight: bold; color: #0284c7; margin: 0 0 3pt 0; text-transform: uppercase; letter-spacing: 0.5pt;">
            HUMANITARIAN GRANT PROPOSAL
          </p>
          <h2 style="font-size: 14pt; font-weight: bold; color: #0f2942; margin: 0 0 6pt 0;">
            ${projectTitle}
          </h2>
          <p style="font-size: 9.5pt; color: #334155; margin: 0;">
            <strong>Target Location:</strong> ${targetLocation} &nbsp;·&nbsp; 
            <strong>Financing Requested:</strong> $${Number(targetBudget).toLocaleString()} USD &nbsp;·&nbsp; 
            <strong>Duration:</strong> ${targetDuration}
          </p>
        </div>

        ${chaptersHtml}
      </body>
      </html>
    `;

    const blob = new Blob(['\ufeff', fullDoc], { type: 'application/msword' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Grant_Proposal_${projectTitle.replace(/[^a-zA-Z0-9]/g, '_')}.doc`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify('Exported proposal to Word with clean formatting and no extra symbols!');
  };

  const totalWords = useMemo(() => {
    return chapters.reduce((sum, c) => sum + c.wordCount, 0);
  }, [chapters]);

  return (
    <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 space-y-7">
      {/* Top Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-outline-variant/60 pb-6 no-print">
        <div>
          <div className="flex flex-wrap items-center gap-3 mb-1.5">
            <h1 className="font-display text-[26px] leading-tight font-bold tracking-tight text-on-surface dark:text-white">
              Full Grant Writer (Autonomous 6-Pillar Agent)
            </h1>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-primary/10 text-primary border border-primary/20">
              <Bot className="w-3.5 h-3.5 text-primary" />
              Live Gemini Flash
            </span>
          </div>
          <p className="text-xs sm:text-sm text-on-surface-variant dark:text-slate-300">
            Synthesizes comprehensive proposals in simple plain English with clean Word tables and interactive chapter editing.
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
            onClick={handleSaveDraft}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-surface-container-low border border-outline-variant text-on-surface dark:text-white text-xs font-bold hover:bg-surface-container transition cursor-pointer shadow-xs"
          >
            <Save className="w-4 h-4 text-emerald-600" />
            <span>Save Draft</span>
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

      {/* MODAL: GEMINI API KEY */}
      {showKeyModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface-container-lowest dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-outline-variant space-y-4">
            <div className="flex items-center justify-between border-b border-outline-variant pb-3">
              <div className="flex items-center space-x-2 text-primary">
                <Key className="w-5 h-5 text-amber-500" />
                <h3 className="font-bold text-base text-on-surface dark:text-white">
                  Google Gemini Agent Key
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
              Enter your Google AI Studio key or token. It will be safely stored in your browser session:
            </p>

            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="AQ... or AIzaSy..."
              className="w-full p-3 rounded-xl border border-outline-variant bg-surface-container-low text-xs font-mono text-on-surface dark:text-white focus:outline-none focus:border-primary"
            />

            <div className="flex items-center justify-between pt-2">
              <a
                href="https://aistudio.google.com/app/apikey"
                target="_blank"
                rel="noreferrer"
                className="text-[11px] text-primary hover:underline font-semibold"
              >
                Get Free API Key here &rarr;
              </a>
              <button
                type="button"
                onClick={() => {
                  const cleaned = apiKey.trim().replace(/[,; ]+$/, '');
                  setApiKey(cleaned);
                  localStorage.setItem('gemini_api_key_custom', cleaned);
                  setShowKeyModal(false);
                  onNotify('API key saved.');
                }}
                className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold cursor-pointer"
              >
                Save Key
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STAGE 1: DYNAMIC PROJECT PARAMETERS */}
      <div className="bg-surface-container-lowest dark:bg-slate-900 border-2 border-primary/40 rounded-2xl p-6 shadow-md space-y-5 no-print">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-outline-variant/60 pb-3">
          <div className="flex items-center space-x-2.5">
            <Lightbulb className="w-5 h-5 text-amber-500" />
            <div>
              <h3 className="font-bold text-base text-on-surface dark:text-white">
                Project Baseline &amp; Community Challenge
              </h3>
              <p className="text-xs text-on-surface-variant">
                Gemini adapts all 6 pillars to your exact topic with clean plain English.
              </p>
            </div>
          </div>
          <span className="text-xs font-mono font-bold text-secondary px-3 py-1 rounded-lg bg-secondary/10">
            Total Proposal Size: ~{totalWords} Words
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
          <div className="md:col-span-6 space-y-2">
            <label className="text-xs font-bold text-on-surface dark:text-white flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-primary" />
              <span>Project Title</span>
            </label>
            <input
              type="text"
              value={projectTitle}
              onChange={(e) => setProjectTitle(e.target.value)}
              className="w-full rounded-xl border border-outline-variant dark:border-slate-700 bg-surface-container-low dark:bg-slate-950 p-3 text-xs text-on-surface dark:text-slate-100 font-bold focus:border-primary focus:outline-none"
            />
          </div>

          <div className="md:col-span-6 space-y-2">
            <label className="text-xs font-bold text-on-surface dark:text-white flex items-center gap-1.5">
              <Compass className="w-4 h-4 text-indigo-600" />
              <span>Target Location &amp; Beneficiaries</span>
            </label>
            <input
              type="text"
              value={targetLocation}
              onChange={(e) => setTargetLocation(e.target.value)}
              className="w-full rounded-xl border border-outline-variant dark:border-slate-700 bg-surface-container-low dark:bg-slate-950 p-3 text-xs text-on-surface dark:text-slate-100 font-bold focus:border-primary focus:outline-none"
            />
          </div>

          <div className="md:col-span-3 space-y-2">
            <label className="text-xs font-bold text-on-surface dark:text-white">
              <span>Target Budget ($ USD)</span>
            </label>
            <input
              type="text"
              value={targetBudget}
              onChange={(e) => setTargetBudget(e.target.value)}
              className="w-full rounded-xl border border-outline-variant dark:border-slate-700 bg-surface-container-low dark:bg-slate-950 p-3 text-xs text-on-surface dark:text-slate-100 font-mono font-bold focus:border-primary focus:outline-none"
            />
          </div>

          <div className="md:col-span-3 space-y-2">
            <label className="text-xs font-bold text-on-surface dark:text-white">
              <span>Project Duration</span>
            </label>
            <input
              type="text"
              value={targetDuration}
              onChange={(e) => setTargetDuration(e.target.value)}
              className="w-full rounded-xl border border-outline-variant dark:border-slate-700 bg-surface-container-low dark:bg-slate-950 p-3 text-xs text-on-surface dark:text-slate-100 font-mono font-bold focus:border-primary focus:outline-none"
            />
          </div>

          <div className="md:col-span-6 space-y-2">
            <label className="text-xs font-bold text-on-surface dark:text-white flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 text-indigo-600" />
              <span>Funder Guidelines &amp; Criteria</span>
            </label>
            <textarea
              rows={3}
              value={donorGuidelines}
              onChange={(e) => setDonorGuidelines(e.target.value)}
              className="w-full rounded-xl border border-outline-variant dark:border-slate-700 bg-surface-container-low dark:bg-slate-950 p-3 text-xs text-on-surface dark:text-slate-100 font-mono focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="md:col-span-12 space-y-2">
            <label className="text-xs font-bold text-on-surface dark:text-white flex items-center gap-1.5">
              <Lightbulb className="w-4 h-4 text-amber-500" />
              <span>Community Need &amp; Core Intervention Idea</span>
            </label>
            <textarea
              rows={3}
              value={seedIdea}
              onChange={(e) => setSeedIdea(e.target.value)}
              className="w-full rounded-xl border border-outline-variant dark:border-slate-700 bg-surface-container-low dark:bg-slate-950 p-3 text-xs text-on-surface dark:text-slate-100 font-medium focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
          <p className="text-xs text-on-surface-variant font-medium">
            Knowledge Vault linked: <strong className="text-primary">{realOrgName}</strong> ({vaultDocumentsSummary}).
          </p>
          <button
            type="button"
            disabled={generatingAll || isGenerating}
            onClick={handleGenerateAllPillars}
            className="w-full sm:w-auto px-6 py-3 rounded-xl bg-primary text-white text-xs font-bold shadow-md hover:bg-primary/90 transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {generatingAll ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{agentStatusText}</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4 text-amber-300" />
                <span>⚡ Synthesize All 6 Pillars with Gemini</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* STAGE 2: 6-PILLAR WORKBENCH + REAL CHAT COPILOT */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7">
        {/* Left: 6 Pillars Selection Sidebar */}
        <div className="lg:col-span-4 bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant rounded-2xl p-5 space-y-4 shadow-sm h-fit sticky top-6">
          <div className="flex items-center justify-between border-b border-outline-variant/60 pb-3">
            <h3 className="font-bold text-xs font-mono uppercase tracking-wider text-on-surface-variant">
              Proposal Pillars
            </h3>
            <span className="text-[11px] font-mono font-bold text-primary">6 Sections</span>
          </div>

          <div className="space-y-2">
            {chapters.map((ch) => {
              const isSelected = ch.id === activeChapterId;
              const hasText = Boolean(ch.content.trim());
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setActiveChapterId(ch.id)}
                  className={`w-full flex flex-col p-3.5 rounded-xl transition cursor-pointer text-left border ${
                    isSelected
                      ? 'bg-primary text-white border-primary shadow-sm'
                      : 'bg-surface-container-low dark:bg-slate-950 text-on-surface dark:text-slate-200 border-outline-variant hover:border-primary/50'
                  }`}
                >
                  <div className="flex items-center justify-between w-full mb-1">
                    <span className="font-bold text-xs truncate">{ch.title}</span>
                    <span
                      className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded shrink-0 ${
                        isSelected
                          ? 'bg-white/20 text-white'
                          : 'bg-surface-container text-on-surface-variant'
                      }`}
                    >
                      {ch.estPages}
                    </span>
                  </div>
                  <p className={`text-[11px] line-clamp-1 ${isSelected ? 'text-white/80' : 'text-on-surface-variant'}`}>
                    {ch.subtitle}
                  </p>
                  <div className="flex items-center justify-between mt-2 pt-2 border-t border-white/10 text-[10px] font-mono">
                    <span className="flex items-center gap-1">
                      <span className={`w-1.5 h-1.5 rounded-full ${hasText ? 'bg-emerald-400' : 'bg-slate-400'}`} />
                      {hasText ? `${ch.wordCount} words` : 'Pending Generation'}
                    </span>
                    <span>Target: ~{ch.targetWordCount}w</span>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="pt-2 border-t border-outline-variant/60">
            <button
              type="button"
              onClick={handleExportWordDoc}
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
            >
              <FileDown className="w-4 h-4" />
              <span>Export Word (.doc) Clean Tables</span>
            </button>
          </div>
        </div>

        {/* Right: Active Pillar Editorial Studio & Real Gemini Copilot */}
        <div className="lg:col-span-8 bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant rounded-2xl p-6 shadow-sm space-y-5">
          {/* Metadata Banner */}
          <div className="bg-surface-container-low dark:bg-slate-950 border border-primary/30 rounded-xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-outline-variant/40 pb-2">
              <h3 className="font-bold text-sm sm:text-base text-on-surface dark:text-white flex items-center gap-2">
                <span>{activeChapter.title}</span>
              </h3>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs font-mono font-bold text-secondary px-2.5 py-0.5 rounded bg-secondary/10">
                  Target: {activeChapter.targetWordCount} words
                </span>
                <span className="text-xs font-mono font-bold text-primary px-2.5 py-0.5 rounded bg-primary/10">
                  Current: {activeChapter.wordCount} words
                </span>
              </div>
            </div>

            <p className="text-xs text-on-surface-variant font-medium">
              <strong className="text-primary font-bold">🎯 Funder Focus:</strong> {activeChapter.rubricFocus}
            </p>
          </div>

          {/* Action Bar */}
          <div className="flex items-center justify-between">
            <button
              type="button"
              disabled={isGenerating || generatingAll}
              onClick={() => handleGeneratePillar(activeChapter.id)}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>{agentStatusText}</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  <span>⚡ Synthesize This Pillar with Gemini</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(activeChapter.content);
                onNotify('Copied section to clipboard!');
              }}
              className="px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-low text-xs font-bold hover:bg-surface-container transition cursor-pointer flex items-center gap-1 text-on-surface"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copy Text</span>
            </button>
          </div>

          {/* Editorial Area */}
          <textarea
            rows={18}
            value={activeChapter.content}
            onChange={(e) => {
              const val = cleanMarkdownSymbols(e.target.value);
              setChapters((prev) =>
                prev.map((c) =>
                  c.id === activeChapter.id
                    ? {
                        ...c,
                        content: val,
                        wordCount: val.split(/\s+/).filter(Boolean).length,
                      }
                    : c
                )
              );
            }}
            placeholder={`Click '⚡ Synthesize This Pillar with Gemini' above to author ${activeChapter.title}...`}
            className="w-full rounded-xl border border-outline-variant/70 bg-surface-container-low dark:bg-slate-950 p-4 text-xs sm:text-sm leading-relaxed text-on-surface dark:text-slate-100 font-serif focus:border-primary focus:outline-none"
            style={{ fontFamily: 'Cambria, Georgia, serif', lineHeight: '1.6' }}
          />

          {/* 🤖 GEMINI LIVE COPILOT: DIRECTLY REWRITES THIS CHAPTER */}
          <div className="bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 rounded-xl p-4 space-y-3">
            <div className="flex items-center space-x-2 text-indigo-700 dark:text-indigo-300">
              <Bot className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <h4 className="font-bold text-xs uppercase tracking-wider">
                Gemini Copilot: Live Chapter Re-Authoring &amp; Table Generation
              </h4>
            </div>
            <p className="text-[11px] text-on-surface-variant">
              Type any instruction below (e.g., <em>"Make the English simpler"</em>, <em>"Add 15 female-headed households"</em>, or <em>"Convert the budget to a 5-column table"</em>). Gemini will rewrite this chapter immediately.
            </p>

            {/* Quick 1-Click Refinement Buttons */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleCopilotSubmit('Rewrite this entire section using very simple, basic English. Shorten long sentences and remove all jargon.')}
                className="px-2.5 py-1 rounded-lg bg-surface-container-lowest border border-indigo-300 dark:border-indigo-700 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 transition cursor-pointer"
              >
                ✨ Make English Basic
              </button>
              <button
                type="button"
                onClick={() => handleCopilotSubmit('Convert all numbers and metrics in this section into a clean Markdown table with clear column headers.')}
                className="px-2.5 py-1 rounded-lg bg-surface-container-lowest border border-indigo-300 dark:border-indigo-700 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 transition cursor-pointer"
              >
                📊 Convert Data to Clean Table
              </button>
              <button
                type="button"
                onClick={() => handleCopilotSubmit('Emphasize female-headed households, pregnant women, and protection of IDP children.')}
                className="px-2.5 py-1 rounded-lg bg-surface-container-lowest border border-indigo-300 dark:border-indigo-700 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 transition cursor-pointer"
              >
                👩‍👧 Focus on Women &amp; Children
              </button>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={copilotInput}
                onChange={(e) => setCopilotInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleCopilotSubmit();
                }}
                placeholder={`Tell Gemini how to rewrite ${activeChapter.title}...`}
                className="flex-1 rounded-lg border border-outline-variant bg-surface-container-lowest dark:bg-slate-900 px-3 py-2 text-xs text-on-surface dark:text-white focus:border-primary focus:outline-none"
              />
              <button
                type="button"
                disabled={isCopilotThinking || !copilotInput.trim()}
                onClick={() => handleCopilotSubmit()}
                className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50"
              >
                {isCopilotThinking ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>Rewrite Section</span>
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-outline-variant/60">
            <span className="text-xs text-on-surface-variant font-medium">
              Exported document strictly adheres to 1.5 line spacing in 11pt Cambria.
            </span>
            <button
              type="button"
              onClick={handleSaveDraft}
              className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold hover:bg-primary/90 transition shadow-xs cursor-pointer flex items-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Changes</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};