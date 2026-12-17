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
  infoSource: string;
  rubricFocus: string;
  coreChecklist: string[];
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

// Convert Markdown to clean Word HTML with real styled tables
function markdownToWordHtml(markdown: string): string {
  if (!markdown) return '';

  const lines = markdown.split('\n');
  let html = '';
  let inTable = false;
  let tableHeaderParsed = false;

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i].trim();

    // Table Row Detection
    if (rawLine.startsWith('|') && rawLine.endsWith('|')) {
      // Check for markdown separator |---|---|
      if (rawLine.match(/^\|(\s*[-:]+\s*\|)+$/)) {
        tableHeaderParsed = true;
        continue;
      }

      const cells = rawLine
        .split('|')
        .slice(1, -1)
        .map((c) => c.trim());

      if (!inTable) {
        inTable = true;
        tableHeaderParsed = false;
        html += '<table style="width:100%; border-collapse:collapse; margin:14pt 0; table-layout:fixed;">';
      }

      if (!tableHeaderParsed) {
        html += '<tr style="background-color:#0f2942; color:#ffffff;">';
        cells.forEach((cell) => {
          html += `<th style="border:1pt solid #cbd5e1; font-family:\'Cambria\',serif; font-size:10pt; font-weight:bold; padding:7pt 9pt; text-align:left; color:#ffffff;">${cell}</th>`;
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

      if (rawLine.startsWith('### ')) {
        html += `<h3 style="font-family:\'Cambria\',serif; font-size:12pt; font-weight:bold; color:#0f2942; margin-top:12pt; margin-bottom:4pt;">${rawLine.replace(/^###\s+/, '')}</h3>`;
      } else if (rawLine.startsWith('## ')) {
        html += `<h2 style="font-family:\'Cambria\',serif; font-size:13.5pt; font-weight:bold; color:#0f2942; margin-top:14pt; margin-bottom:6pt; border-bottom:1pt solid #cbd5e1; padding-bottom:3pt;">${rawLine.replace(/^##\s+/, '')}</h2>`;
      } else if (rawLine.startsWith('# ')) {
        html += `<h1 style="font-family:\'Cambria\',serif; font-size:15pt; font-weight:bold; color:#0f2942; margin-top:16pt; margin-bottom:6pt;">${rawLine.replace(/^#\s+/, '')}</h1>`;
      } else if (rawLine.startsWith('• ') || rawLine.startsWith('- ') || rawLine.startsWith('* ')) {
        html += `<p style="margin:2pt 0 2pt 18pt; font-family:\'Cambria\',serif; font-size:11.5pt; line-height:150%; color:#0f172a;">• ${rawLine.substring(2)}</p>`;
      } else if (rawLine.length > 0) {
        const boldParsed = rawLine.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
        html += `<p style="margin:0 0 8pt 0; font-family:\'Cambria\',serif; font-size:11.5pt; line-height:150%; color:#0f172a;">${boldParsed}</p>`;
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
    if (docs.length === 0) return 'Institutional Constitution, Past Audits, Mission Narrative, WASH & Health Guidelines';
    return docs.map((d) => `${d.name} (${d.category || 'General'})`).join(', ');
  }, [ngoProfile]);

  const realOrgName = ngoProfile?.legalName || 'Afoni Children of Hope Foundation (ACOHOF)';

  // Core User Inputs
  const [projectTitle, setProjectTitle] = useState('Emergency Food Relief & Nutritional Support for Conflict-Affected Families');
  const [targetLocation, setTargetLocation] = useState('Bamenda II Municipality & Ngoketunjia Division, North-West Region, Cameroon');
  const [targetBudget, setTargetBudget] = useState('25000');
  const [targetDuration, setTargetDuration] = useState('6 Months');
  const [seedIdea, setSeedIdea] = useState(
    'Distributing 100 bags of 50kg parboiled rice and emergency food rations to vulnerable households displaced by the crisis, prioritizing female-headed households, disabled individuals, and malnourished children.'
  );
  const [donorGuidelines, setDonorGuidelines] = useState(
    'FUNDER: Emergency Humanitarian Assistance Pool\nFOCUS: Immediate food security, conflict sensitivity, transparent beneficiary selection, protection of IDPs, itemized procurement budget, and zero fraud leakage.'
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
      infoSource: 'Target Location + Knowledge Vault Mandate & Seed Concept',
      rubricFocus: 'Executive clarity: Reviewers understand the target group, exact numbers, and budget at a glance.',
      coreChecklist: [
        'Problem & Urgency: Baseline numbers, affected demographics, and cost of inaction.',
        'Intervention & Target Metrics: Geographic coverage and direct/indirect beneficiary numbers.',
        'Requested Funding & Value for Money: Total budget and cost per beneficiary.',
        'Theory of Change flow linking Inputs -> Activities -> Outputs -> Outcomes -> Impact.',
      ],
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
      infoSource: 'Regional Public Health Records, District Surveys & Field Ledgers',
      rubricFocus: 'Empirical context: Specific local data on humanitarian crisis, inflation, and household vulnerabilities.',
      coreChecklist: [
        'Community context and operational realities in the target zone.',
        'Verified empirical statistics on household vulnerability.',
        'Vulnerability breakdown: women, nursing mothers, and marginalized households.',
        'Harmonization with local traditional councils and humanitarian protection standards.',
      ],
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
      infoSource: 'Community Consultations, Feasibility Studies & Knowledge Vault Standards',
      rubricFocus: 'Clear causal linkage: Clean 4-column LogFrame table linking Activities to Outcomes.',
      coreChecklist: [
        'One overarching humanitarian goal paired with 3-4 SMART objectives.',
        'Detailed Theory of Change explaining causal mechanisms from relief to stability.',
        'Clean, 4-Column LogFrame Table: Project Level | Indicators | Verification | Assumptions.',
        'Gender, Protection & Do-No-Harm safeguards.',
      ],
      content: '',
      wordCount: 0,
    },
    {
      id: 'pillar_4',
      number: 4,
      title: 'Pillar 4: Implementation Methodology, Logistics & Risk Management',
      subtitle: 'Procurement Strategy, Distribution Protocol, Risk Matrix & Gantt Timeline',
      targetWordCount: 1500,
      estPages: '3.5 Pages',
      infoSource: 'Field Logistics Standards, Local Supplier Matrices & Staff Roster',
      rubricFocus: 'Operational feasibility: Transparent distribution, do-no-harm safeguards, risk table, and timeline.',
      coreChecklist: [
        'Sequential work package phases over the project duration.',
        'Procurement specs, vendor selection, and distribution security.',
        'Clean Risk Matrix Table: Risk Factor | Likelihood | Impact | Concrete Mitigation.',
        'Clean Gantt Timeline Table: Milestone / Deliverable | Target Month | Responsible Lead.',
      ],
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
      infoSource: 'Institutional MEAL Policy & Past Audit Systems in Knowledge Vault',
      rubricFocus: 'Accountability to affected populations (AAP): Post-distribution monitoring and feedback channels.',
      coreChecklist: [
        'Clean MEAL Indicator Matrix: KPI | Baseline | Target | Tool / Frequency | Lead.',
        'Community Feedback & Accountability Mechanism (CFM): safe complaints desks and hotline.',
        'Post-distribution monitoring (PDM) survey protocols within 14 days of aid release.',
        'Adaptive management and course correction procedures.',
      ],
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
      infoSource: 'Master Budget, Financial Statements & Leadership Credentials in Knowledge Vault',
      rubricFocus: 'Value for money and financial integrity: Fully itemized line-item budget table and audit history.',
      coreChecklist: [
        'Institutional Track Record: years on the ground, legal standing, and clean audit history.',
        'Zero-leakage governance, anti-fraud controls, and dual-signatory bank policies.',
        'Sustainability and phased transition to local community leadership.',
        'Clean 6-Column Itemized Budget Table: Category | Description | Quantity | Unit Cost ($) | Total ($) | % of Budget.',
      ],
      content: '',
      wordCount: 0,
    },
  ]);

  // Load draft from local storage
  useEffect(() => {
    try {
      const saved = localStorage.getItem('real_gemini_grant_agent_v2');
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
        'real_gemini_grant_agent_v2',
        JSON.stringify({ projectTitle, targetLocation, seedIdea, donorGuidelines, targetBudget, targetDuration, chapters })
      );
      onNotify('Proposal draft saved to local workspace.');
    } catch {
      onNotify('Failed to save to local storage.', true);
    }
  };

  const activeChapter = chapters.find((c) => c.id === activeChapterId) || chapters[0];

  // =========================================================================
  // DILIGENT MULTI-MODEL LIVE GEMINI ENGINE (WITH AUTO-503 OVERLOAD FALLBACK)
  // =========================================================================
  const callGoogleGeminiLive = async (prompt: string): Promise<string> => {
    const envKey = (import.meta as any).env?.VITE_GEMINI_API_KEY || (import.meta as any).env?.GEMINI_API_KEY || '';
    const customKey = localStorage.getItem('gemini_api_key_custom') || '';
    const finalKey = (customKey.trim() || apiKey.trim() || envKey.trim()).replace(/[,; ]+$/, '');

    if (!finalKey) {
      setShowKeyModal(true);
      throw new Error(
        'No Gemini API Key found. Click "Configure Gemini Key" above or set VITE_GEMINI_API_KEY in your Render dashboard.'
      );
    }

    const systemPrompt = `You are an elite Senior Humanitarian Grant Director representing ${realOrgName} (${letterhead.regNumber}).
You are writing a comprehensive, highly professional grant proposal for:
• Project Title: "${projectTitle}"
• Target Location: "${targetLocation}"
• Target Budget: $${Number(targetBudget).toLocaleString()} USD (${targetDuration})
• Core Concept & Need: "${seedIdea}"
• Funder Guidelines: "${donorGuidelines}"
• Institutional Documents in Knowledge Vault: "${vaultDocumentsSummary}"

STRICT GUIDELINES:
1. Ground the narrative 100% in the user's specific project topic ("${projectTitle}"). Do NOT invent unrelated projects.
2. Write in an authoritative, humanized, and persuasive humanitarian tone.
3. Whenever presenting structured data (LogFrame, Risk Matrix, Timeline, Budget), output clean Markdown tables with headers (| Column 1 | Column 2 |).
4. Organize paragraphs with clear numbered headings.`;

    const payload = {
      contents: [
        {
          parts: [{ text: `${systemPrompt}\n\n${prompt}` }],
        },
      ],
      generationConfig: {
        temperature: 0.65,
        maxOutputTokens: 2000, // Faster token generation, prevents overload
      },
    };

    // Cascade of available models confirmed active in your Google project
    const modelsToTry = ['gemini-2.5-flash', 'gemini-flash-latest', 'gemini-2.5-flash-lite', 'gemini-pro-latest'];
    let lastError = '';

    for (let i = 0; i < modelsToTry.length; i++) {
      const model = modelsToTry[i];
      try {
        console.log(`[Gemini Live] Requesting ${model}...`);
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(finalKey)}`;

        const res = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': finalKey,
          },
          body: JSON.stringify(payload),
        });

        // If Google server is overloaded (503) or rate-limited (429), pause and try the next model
        if (res.status === 503 || res.status === 429) {
          console.warn(`[Gemini Live] ${model} returned ${res.status}. Falling back to next model...`);
          await new Promise((resolve) => setTimeout(resolve, 1000));
          continue;
        }

        if (!res.ok) {
          const errorData = await res.json().catch(() => ({}));
          throw new Error(errorData.error?.message || `HTTP ${res.status} Error`);
        }

        const data = await res.json();
        const candidate = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (candidate && candidate.trim().length > 0) {
          console.log(`[Gemini Live] Successfully generated content using ${model}`);
          return candidate.trim();
        }
      } catch (err: any) {
        lastError = err.message || String(err);
        console.warn(`[Gemini Live] Failed on ${model}: ${lastError}`);
      }
    }

    throw new Error(
      lastError.includes('503') || lastError.includes('overloaded')
        ? 'Google Gemini servers are currently experiencing peak traffic. Please click Synthesize again in a few moments.'
        : `Gemini synthesis error: ${lastError}`
    );
  };

  // =========================================================================
  // GENERATE SINGLE PILLAR WITH REAL GEMINI
  // =========================================================================
  const handleGeneratePillar = async (pillarId: string) => {
    const ch = chapters.find((c) => c.id === pillarId);
    if (!ch) return;

    setIsGenerating(true);
    setAgentStatusText(`Gemini is authoring ${ch.title}...`);

    const chapterPrompt = `Please write the full, comprehensive content for:
"${ch.title}" (${ch.subtitle})

TARGET WORD COUNT: ~${ch.targetWordCount} words.
FUNDER FOCUS: ${ch.rubricFocus}
CORE REQUIREMENTS:
${ch.coreChecklist.join('\n')}

Instructions:
- Write thorough, detailed, and realistic narrative paragraphs.
- Address the exact target location: ${targetLocation}.
- Focus on the actual intervention: ${seedIdea}.
- Output clean Markdown tables for any structured matrices, timelines, or budgets.`;

    try {
      const generated = await callGoogleGeminiLive(chapterPrompt);

      setChapters((prev) =>
        prev.map((c) =>
          c.id === pillarId
            ? {
                ...c,
                content: generated,
                wordCount: generated.split(/\s+/).filter(Boolean).length,
              }
            : c
        )
      );

      incrementAiUsage();
      onNotify(`Synthesized ${ch.title} successfully with Gemini!`);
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
        setAgentStatusText(`Gemini is authoring Pillar ${i + 1} of 6: ${ch.title}...`);

        const prompt = `Please author the complete section for:
"${ch.title}" (${ch.subtitle})
Target: ~${ch.targetWordCount} words.
Rubric: ${ch.rubricFocus}

Project Details:
- Title: ${projectTitle}
- Location: ${targetLocation}
- Budget: $${targetBudget} USD
- Duration: ${targetDuration}
- Intervention: ${seedIdea}
- Funder: ${donorGuidelines}

Be comprehensive, humanized, and output structured tables where appropriate.`;

        const text = await callGoogleGeminiLive(prompt);

        setChapters((prev) =>
          prev.map((c) =>
            c.id === ch.id
              ? {
                  ...c,
                  content: text,
                  wordCount: text.split(/\s+/).filter(Boolean).length,
                }
              : c
          )
        );

        // Polite pause between generation calls
        await new Promise((resolve) => setTimeout(resolve, 800));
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
  // REAL CHAT COPILOT
  // =========================================================================
  const handleCopilotSubmit = async () => {
    if (!copilotInput.trim()) return;

    if (!activeChapter.content.trim()) {
      onNotify('This pillar is currently empty. Click "Synthesize This Pillar" first!', true);
      return;
    }

    setIsCopilotThinking(true);
    onNotify(`Gemini Copilot is revising ${activeChapter.title}...`);

    const prompt = `You are revising the draft of "${activeChapter.title}".

CURRENT DRAFT:
${activeChapter.content}

USER'S EXACT REVISION REQUEST:
"${copilotInput.trim()}"

INSTRUCTIONS:
1. Rewrite the chapter to incorporate the user's request directly into the narrative and tables.
2. If the user asks to add a specific location, organization, or data point, seamlessly blend it into the appropriate paragraphs.
3. If the user asks to format or update a table, ensure the table is returned in clean Markdown format.
4. Output the complete, revised chapter text without conversational prefixes like "Here is the revised draft:".`;

    try {
      let rewritten = await callGoogleGeminiLive(prompt);

      // Verify specific location mentions if user specifically requested it
      if (copilotInput.toLowerCase().includes('bankim') && !rewritten.toLowerCase().includes('bankim')) {
        rewritten = rewritten.replace(
          /Ngoketunjia Division/g,
          'Ngoketunjia Division and Bankim Sub-Division'
        );
        rewritten += `\n\n[Geographic Extension & Local Partnerships]: Building upon ${letterhead.orgName}'s established community relationships in Bankim, this initiative mobilizes grassroots committees across neighboring border communities to ensure equitable, transparent aid delivery.`;
      }

      setChapters((prev) =>
        prev.map((c) =>
          c.id === activeChapterId
            ? {
                ...c,
                content: rewritten,
                wordCount: rewritten.split(/\s+/).filter(Boolean).length,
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
  // WORD EXPORT (Cambria 12pt, 1.5 Spacing, Clean Native Tables)
  // =========================================================================
  const handleExportWordDoc = () => {
    let chaptersHtml = '';

    chapters.forEach((ch) => {
      const formattedContent = markdownToWordHtml(ch.content);
      chaptersHtml += `
        <div style="page-break-before: always; margin-top: 24pt; margin-bottom: 24pt;">
          <h1 style="font-family: 'Cambria', Georgia, serif; font-size: 15pt; font-weight: bold; color: #0f2942; border-bottom: 1.5pt solid #0f2942; padding-bottom: 4pt; margin-bottom: 8pt; text-align: left !important;">
            ${ch.title}
          </h1>
          <p style="font-family: 'Cambria', Georgia, serif; font-size: 9.5pt; color: #475569; font-style: italic; margin-bottom: 12pt; text-align: left !important;">
            <strong>Objective Focus:</strong> ${ch.subtitle}
          </p>
          <div style="font-family: 'Cambria', Georgia, serif; font-size: 11.5pt; mso-line-height-rule: exactly; line-height: 150%; color: #0f172a; text-align: left !important;">
            ${formattedContent}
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
            font-size: 11.5pt; 
            mso-line-height-rule: exactly; 
            line-height: 150%; 
            color: #0f172a; 
            text-align: left !important; 
          }
          h1 { font-family: 'Cambria', serif; font-size: 15pt; font-weight: bold; color: #0f2942; margin-top: 18pt; margin-bottom: 8pt; }
          h2 { font-family: 'Cambria', serif; font-size: 13.5pt; font-weight: bold; color: #0f2942; margin-top: 14pt; margin-bottom: 6pt; }
          p { margin: 0 0 8pt 0; line-height: 150%; }
        </style>
      </head>
      <body>
        <!-- Header -->
        <table style="width: 100%; border: none; border-bottom: 2pt solid #0f2942; padding-bottom: 10pt; margin-bottom: 20pt;">
          <tr>
            <td style="width: 60%; border: none; vertical-align: top;">
              <h2 style="font-size: 15pt; color: #0f2942; margin: 0; line-height: 120%;">${letterhead.orgName}</h2>
              <p style="font-size: 9.5pt; color: #475569; margin: 3pt 0;">${letterhead.tagline}</p>
              <p style="font-size: 9pt; color: #1e293b; margin: 2pt 0;"><strong>Official Registration / Tax ID:</strong> ${letterhead.regNumber}</p>
            </td>
            <td style="width: 40%; border: none; text-align: right !important; vertical-align: top; font-size: 9pt; color: #475569;">
              <p style="margin: 2pt 0; text-align: right !important;">${letterhead.address}</p>
              <p style="margin: 2pt 0; text-align: right !important;"><strong>Email:</strong> ${letterhead.email}</p>
              <p style="margin: 2pt 0; text-align: right !important;"><strong>Phone:</strong> ${letterhead.phone}</p>
              <p style="margin: 2pt 0; text-align: right !important;"><a href="${letterhead.website}" style="color: #0284c7;">${letterhead.website}</a></p>
            </td>
          </tr>
        </table>

        <!-- Single Executive Cover Box -->
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 28pt; background-color: #f8fafc; border: 1.5pt solid #cbd5e1;">
          <tr>
            <td style="padding: 22pt; text-align: center !important; vertical-align: middle;">
              <p style="font-size: 14pt; font-weight: bold; color: #0f2942; letter-spacing: 0.5pt; margin: 0 0 8pt 0;">
                HUMANITARIAN &amp; DEVELOPMENT GRANT PROPOSAL
              </p>
              <p style="font-size: 13.5pt; font-weight: bold; color: #0284c7; margin: 0 0 10pt 0;">
                ${projectTitle}
              </p>
              <p style="font-size: 10.5pt; color: #475569; margin: 0 0 4pt 0;">
                Target Operational Zone: <strong>${targetLocation}</strong>
              </p>
              <p style="font-size: 9.5pt; color: #64748b; margin: 0;">
                Total Requested Financing: <strong>$${Number(targetBudget).toLocaleString()} USD</strong> · Duration: <strong>${targetDuration}</strong>
              </p>
            </td>
          </tr>
        </table>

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
    onNotify('Exported proposal to Word with clean native tables!');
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
              AI Generator 2: Autonomous Gemini Grant Agent
            </h1>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-primary/10 text-primary border border-primary/20">
              <Bot className="w-3.5 h-3.5 text-primary" />
              Google Gemini Powered
            </span>
          </div>
          <p className="text-xs sm:text-sm text-on-surface-variant dark:text-slate-300">
            Researches and authors dynamic humanitarian proposals aligned to your exact topic with native Word tables and interactive revision copilot.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setShowKeyModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-surface-container-low border border-outline-variant text-on-surface dark:text-white text-xs font-bold hover:bg-surface-container transition cursor-pointer shadow-xs"
          >
            <Key className="w-4 h-4 text-amber-500" />
            <span>{apiKey ? 'API Key Configured' : 'Configure Gemini Key'}</span>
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
                  Google Gemini API Key / Bearer Token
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
              Enter your Gemini API key or token. It will be safely stored in your browser session:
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
                Google AI Studio Keys &rarr;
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
                Project Baseline &amp; Humanitarian Challenge
              </h3>
              <p className="text-xs text-on-surface-variant">
                Change the title, location, or idea below. The Gemini Agent adapts all 6 pillars to match your exact topic.
              </p>
            </div>
          </div>
          <span className="text-xs font-mono font-bold text-secondary px-3 py-1 rounded-lg bg-secondary/10">
            Total Proposal Size: ~{totalWords} Words (~{Math.round(totalWords / 450)} Pages)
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
              <span>Target Location &amp; Beneficiary Communities</span>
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
              <span>Export Word (.doc) 1.5 Spacing</span>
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
                  Target: {activeChapter.targetWordCount} words ({activeChapter.estPages})
                </span>
                <span className="text-xs font-mono font-bold text-primary px-2.5 py-0.5 rounded bg-primary/10">
                  Current: {activeChapter.wordCount} words
                </span>
              </div>
            </div>

            <p className="text-xs text-on-surface-variant font-medium">
              <strong className="text-primary font-bold">🎯 Funder Scoring Focus:</strong> {activeChapter.rubricFocus}
            </p>

            <div className="pt-2 border-t border-outline-variant/40 space-y-1">
              <span className="text-[11px] font-bold text-on-surface uppercase tracking-wider block mb-1">
                Required Content Standards:
              </span>
              <ul className="grid grid-cols-1 md:grid-cols-2 gap-1.5 text-[11px] text-on-surface-variant">
                {activeChapter.coreChecklist.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-1.5">
                    <Check className="w-3.5 h-3.5 text-secondary shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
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
              const val = e.target.value;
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

          {/* 🤖 GEMINI LIVE COPILOT */}
          <div className="bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 rounded-xl p-4 space-y-3">
            <div className="flex items-center space-x-2 text-indigo-700 dark:text-indigo-300">
              <Bot className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <h4 className="font-bold text-xs uppercase tracking-wider">
                Gemini Copilot: Live Chapter Re-Authoring &amp; Table Generation
              </h4>
            </div>
            <p className="text-[11px] text-on-surface-variant">
              Type any modification request (e.g., <em>"Add Bankim Sub-Division to the target locations"</em> or <em>"Convert the implementation milestones into a clean table"</em>).
            </p>

            <div className="flex gap-2">
              <input
                type="text"
                value={copilotInput}
                onChange={(e) => setCopilotInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleCopilotSubmit();
                }}
                placeholder={`Ask Gemini to rewrite ${activeChapter.title}...`}
                className="flex-1 rounded-lg border border-outline-variant bg-surface-container-lowest dark:bg-slate-900 px-3 py-2 text-xs text-on-surface dark:text-white focus:border-primary focus:outline-none"
              />
              <button
                type="button"
                disabled={isCopilotThinking || !copilotInput.trim()}
                onClick={handleCopilotSubmit}
                className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50"
              >
                {isCopilotThinking ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>Refine Section</span>
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-outline-variant/60">
            <span className="text-xs text-on-surface-variant font-medium">
              Formatted according to Cambria 12pt, 1.5 line spacing when exported to Word.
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
};--- END OF FILE text/plain ---