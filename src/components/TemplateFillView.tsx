// src/components/TemplateFillView.tsx
import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Bot,
  Calculator,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileDown,
  FileSpreadsheet,
  FileText,
  HelpCircle,
  Key,
  Layers,
  Lightbulb,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  Table as TableIcon,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { useTenant } from '../context/TenantContext';
import type { NgoProfile } from '../types';

interface TemplateFillViewProps {
  ngoProfile?: NgoProfile;
  orgProfileText?: string;
  onNotify?: (message: string, isError?: boolean) => void;
}

interface TableRowData {
  [key: string]: string | number;
}

interface ParsedTemplateSheet {
  sheetName: string;
  headers: string[];
  rows: TableRowData[];
}

interface GrantSourceSession {
  id: string;
  title: string;
  donorName: string;
  budgetTarget: string;
  summary: string;
  qaAnswers: string;
}

// Zero-dependency native CSV parser with quoted string handling
function parseCSV(text: string): { headers: string[]; rows: TableRowData[] } {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) return { headers: [], rows: [] };

  const parseRow = (line: string): string[] => {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (c === '"') {
        inQuotes = !inQuotes;
      } else if (c === ',' && !inQuotes) {
        result.push(current.trim());
        current = '';
      } else {
        current += c;
      }
    }
    result.push(current.trim());
    return result;
  };

  const headers = parseRow(lines[0]);
  const rows: TableRowData[] = [];

  for (let i = 1; i < lines.length; i++) {
    const values = parseRow(lines[i]);
    if (values.some((v) => v.length > 0)) {
      const rowObj: TableRowData = {};
      headers.forEach((h, hIdx) => {
        rowObj[h || `Col_${hIdx + 1}`] = values[hIdx] !== undefined ? values[hIdx] : '';
      });
      rows.push(rowObj);
    }
  }

  return { headers, rows };
}

export const TemplateFillView: React.FC<TemplateFillViewProps> = ({
  ngoProfile = { legalName: 'Afoni Children of Hope Foundation (ACOHOF)' } as any,
  onNotify = () => {},
}) => {
  const { incrementAiUsage } = useTenant();
  const realOrgName = ngoProfile?.legalName || 'Afoni Children of Hope Foundation (ACOHOF)';

  // API Key handling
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

  // 1. Gather all active / saved grant sessions from localStorage
  const [grantSessions, setGrantSessions] = useState<GrantSourceSession[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<string>('primary');

  useEffect(() => {
    const sessions: GrantSourceSession[] = [];

    // Check primary active application
    try {
      const activeIdea =
        localStorage.getItem('draft_comprehensive_idea_agent') ||
        localStorage.getItem('draft_project_idea_agent') ||
        '';

      const masterFieldsRaw = localStorage.getItem('draft_master_fields_agent');
      let answersFormatted = '';
      let detectedBudget = '$75,000 USD';
      let detectedTitle = 'Integrated Rural Community Health, Nutrition & Solar Potable Water Initiative';

      if (masterFieldsRaw) {
        const parsed = JSON.parse(masterFieldsRaw);
        if (Array.isArray(parsed)) {
          answersFormatted = parsed
            .filter((f: any) => Boolean(f.suggestedAnswer?.trim()))
            .map((f: any) => `[Question: ${f.label}]\nAnswer: ${f.suggestedAnswer}`)
            .join('\n\n');

          const budgetField = parsed.find(
            (f: any) =>
              f.label?.toLowerCase().includes('budget') ||
              f.label?.toLowerCase().includes('amount') ||
              f.label?.toLowerCase().includes('funding')
          );
          if (budgetField?.suggestedAnswer) {
            detectedBudget = budgetField.suggestedAnswer;
          }

          const titleField = parsed.find(
            (f: any) =>
              f.label?.toLowerCase().includes('title') ||
              f.label?.toLowerCase().includes('project name')
          );
          if (titleField?.suggestedAnswer) {
            detectedTitle = titleField.suggestedAnswer;
          }
        }
      }

      sessions.push({
        id: 'primary',
        title: detectedTitle,
        donorName: 'Active Form Application',
        budgetTarget: detectedBudget,
        summary:
          activeIdea ||
          'Decentralized clinical outreach, infant nutritional stabilization, and sustainable solar water infrastructure across agrarian villages.',
        qaAnswers: answersFormatted,
      });

      // Scan any additional pinned/saved grant items
      const savedTracker = localStorage.getItem('grant_flow_pinned_grants');
      if (savedTracker) {
        const parsedTracker = JSON.parse(savedTracker);
        if (Array.isArray(parsedTracker)) {
          parsedTracker.slice(0, 4).forEach((g: any, idx: number) => {
            sessions.push({
              id: `grant_${idx}`,
              title: g.title || g.opportunityTitle || `Donor Opportunity #${idx + 1}`,
              donorName: g.donor || g.agency || 'International Donor',
              budgetTarget: g.fundingAmount || g.budget || '$100,000 USD',
              summary: g.summary || g.description || 'Community humanitarian assistance.',
              qaAnswers: g.notes || '',
            });
          });
        }
      }
    } catch (e) {
      console.warn('Error reading saved grant applications:', e);
    }

    setGrantSessions(sessions);
  }, []);

  const activeGrantSource = useMemo(() => {
    return (
      grantSessions.find((s) => s.id === selectedSessionId) ||
      grantSessions[0] || {
        id: 'default',
        title: 'Integrated Child Survival & Rural Potable Water Initiative',
        donorName: 'Global Human Development Fund',
        budgetTarget: '$75,000 USD',
        summary: 'Primary healthcare outreach and potable water borehole rehabilitation.',
        qaAnswers: '',
      }
    );
  }, [grantSessions, selectedSessionId]);

  // Upload & Template State
  const [fileName, setFileName] = useState<string>('');
  const [templateType, setTemplateType] = useState<'budget' | 'logframe' | 'general'>('budget');
  const [parsedSheets, setParsedSheets] = useState<ParsedTemplateSheet[]>([]);
  const [activeSheetIdx, setActiveSheetIdx] = useState<number>(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isFilling, setIsFilling] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

  // Built-in Institutional Presets
  const loadPresetTemplate = (type: 'budget' | 'logframe') => {
    if (type === 'budget') {
      setTemplateType('budget');
      setFileName('Standard_Humanitarian_Itemized_Budget.csv');
      setParsedSheets([
        {
          sheetName: 'Itemized Activity Budget',
          headers: [
            'Line Item Category',
            'Description of Activity / Input',
            'Unit Type',
            'Quantity',
            'Unit Cost (USD)',
            'Total Cost (USD)',
            'Budget Justification & Donor Cost-Share',
          ],
          rows: [
            {
              'Line Item Category': '1.0 Direct Clinical & Nutrition Procurement',
              'Description of Activity / Input': 'Point-of-Care Rapid Diagnostic Test Kits (Malaria, Typhoid, Blood Glucose)',
              'Unit Type': 'Kit Box (100 tests)',
              'Quantity': 36,
              'Unit Cost (USD)': 250,
              'Total Cost (USD)': 9000,
              'Budget Justification & Donor Cost-Share': 'Direct screening supplies for 3,600 diagnostic encounters across 12 mobile clinic rotations.',
            },
            {
              'Line Item Category': '1.0 Direct Clinical & Nutrition Procurement',
              'Description of Activity / Input': 'Ready-to-Use Therapeutic Food (RUTF - Plumpy’Nut 92g sachets)',
              'Unit Type': 'Standard Carton',
              'Quantity': 120,
              'Unit Cost (USD)': 125,
              'Total Cost (USD)': 15000,
              'Budget Justification & Donor Cost-Share': 'Clinical outpatient stabilization protocol for 1,200 moderately and acutely malnourished infants.',
            },
            {
              'Line Item Category': '2.0 Infrastructure, WASH & Solar Equipment',
              'Description of Activity / Input': 'Solar-Powered Submersible Pump & Multi-Stage Filtration Rehabilitation',
              'Unit Type': 'Complete Unit',
              'Quantity': 3,
              'Unit Cost (USD)': 4500,
              'Total Cost (USD)': 13500,
              'Budget Justification & Donor Cost-Share': 'Direct procurement and civil rehabilitation restoring 15,000L/day of WHO-compliant drinking water.',
            },
            {
              'Line Item Category': '3.0 Project Field Personnel & Clinical Staff',
              'Description of Activity / Input': 'Field Nurse-Midwife & Community Medical Lead Monthly Honoraria',
              'Unit Type': 'Person-Month',
              'Quantity': 24,
              'Unit Cost (USD)': 450,
              'Total Cost (USD)': 10800,
              'Budget Justification & Donor Cost-Share': 'Two certified nurse-midwives deployed on mobile village clinic rotations across 12 project months.',
            },
            {
              'Line Item Category': '4.0 Operational Logistics, Vehicle & Transit',
              'Description of Activity / Input': 'Mobile Health Clinic Van Fuel, Scheduled Servicing & Rough-Terrain Tires',
              'Unit Type': 'Month of Service',
              'Quantity': 12,
              'Unit Cost (USD)': 650,
              'Total Cost (USD)': 7800,
              'Budget Justification & Donor Cost-Share': 'Covers estimated 24,000 km transit radius over unpaved feeder roads across 8 agrarian communities.',
            },
            {
              'Line Item Category': '5.0 Monitoring, Evaluation & Independent Audit',
              'Description of Activity / Input': 'Endline Impact Assessment, Third-Party Financial Audit & Community Scorecards',
              'Unit Type': 'Lump Sum Package',
              'Quantity': 1,
              'Unit Cost (USD)': 4200,
              'Total Cost (USD)': 4200,
              'Budget Justification & Donor Cost-Share': 'Certified independent expenditure audit and community-verified beneficiary feedback evaluation.',
            },
          ],
        },
      ]);
    } else {
      setTemplateType('logframe');
      setFileName('Official_Results_LogFrame_Matrix.csv');
      setParsedSheets([
        {
          sheetName: 'LogFrame Matrix',
          headers: [
            'Project Hierarchy Level',
            'Summary of Objectives & Activities',
            'Key Performance Indicators (KPIs)',
            'Baseline & Target (12-Mo)',
            'Means of Verification (Data Source)',
            'Critical Assumptions & Risks',
          ],
          rows: [
            {
              'Project Hierarchy Level': 'Impact / Overall Goal',
              'Summary of Objectives & Activities': 'Sustained reduction in preventable maternal, neonatal, and child mortality and waterborne disease incidence in target agrarian settlements.',
              'Key Performance Indicators (KPIs)': '% decrease in acute child stunting and waterborne diarrheal outbreaks verified by District Health Services.',
              'Baseline & Target (12-Mo)': 'Baseline: 54% stunting, 320 monthly diarrhea episodes; Target: 40% reduction in morbidity across 1,200 households.',
              'Means of Verification (Data Source)': 'District Ministry of Health epidemiological quarterly registers and hospital admission logs.',
              'Critical Assumptions & Risks': 'Civilian security and access corridors remain stable; climatic conditions permit road transit.',
            },
            {
              'Project Hierarchy Level': 'Outcome 1',
              'Summary of Objectives & Activities': 'Expanded uptake of point-of-care primary diagnostic services, maternal care, and rapid therapeutic nutritional treatment.',
              'Key Performance Indicators (KPIs)': 'Number of pregnant women attending ≥3 prenatal visits and children cured of moderate/severe malnutrition.',
              'Baseline & Target (12-Mo)': 'Baseline: 22% antenatal attendance; Target: 850 women completing full checkups, 1,200 children cured.',
              'Means of Verification (Data Source)': 'Mobile clinic consultation registries, patient discharge cards, and pharmacy dispensing tallies.',
              'Critical Assumptions & Risks': 'Village community leaders actively mobilize households during scheduled clinic days.',
            },
            {
              'Project Hierarchy Level': 'Output 1.1',
              'Summary of Objectives & Activities': 'Procurement, deployment, and operation of a fully equipped bi-weekly mobile healthcare clinic and medical diagnostic team.',
              'Key Performance Indicators (KPIs)': 'Cumulative number of mobile clinic field days conducted and remote communities visited.',
              'Baseline & Target (12-Mo)': 'Baseline: 0 mobile clinics; Target: 48 clinical field days servicing 8 remote agrarian villages.',
              'Means of Verification (Data Source)': 'Vehicle GPS telemetry logs, medical team sign-in manifests, and local village leader sign-offs.',
              'Critical Assumptions & Risks': 'Local pharmaceutical supply chains maintain availability of essential medicines.',
            },
            {
              'Project Hierarchy Level': 'Output 1.2',
              'Summary of Objectives & Activities': 'Solar rehabilitation of 3 dysfunctional village borehole pumps and establishment of community WASH stewardship committees.',
              'Key Performance Indicators (KPIs)': 'Liters of clean potable water dispensed daily per household and number of certified water points.',
              'Baseline & Target (12-Mo)': 'Baseline: 0 functioning solar boreholes (contaminated river usage); Target: 3 systems delivering 15,000L/day.',
              'Means of Verification (Data Source)': 'Independent microbiological water assay reports and community metering telemetry.',
              'Critical Assumptions & Risks': 'Community water management committees maintain security of solar panels and pumps.',
            },
          ],
        },
      ]);
    }
    setActiveSheetIdx(0);
    onNotify(`Loaded institutional ${type === 'budget' ? 'Budget' : 'LogFrame'} preset!`);
  };

  // Upload Handler (CSV / TSV / Excel text)
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    setIsProcessing(true);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const textContent = String(evt.target?.result || '');
        const { headers, rows } = parseCSV(textContent);

        if (headers.length > 0 && rows.length > 0) {
          // Detect template type from headers
          const headerStr = headers.join(' ').toLowerCase();
          const isBudget =
            headerStr.includes('cost') ||
            headerStr.includes('budget') ||
            headerStr.includes('price') ||
            headerStr.includes('unit') ||
            headerStr.includes('quantity');

          const isLogframe =
            headerStr.includes('indicator') ||
            headerStr.includes('objective') ||
            headerStr.includes('output') ||
            headerStr.includes('baseline') ||
            headerStr.includes('assumption');

          setTemplateType(isBudget ? 'budget' : isLogframe ? 'logframe' : 'general');
          setParsedSheets([
            {
              sheetName: file.name.replace(/\.[^/.]+$/, ''),
              headers,
              rows,
            },
          ]);
          setActiveSheetIdx(0);
          onNotify(
            `Parsed ${isBudget ? 'Budget' : isLogframe ? 'LogFrame' : 'Template'} with ${headers.length} columns and ${rows.length} rows!`
          );
        } else {
          loadPresetTemplate(file.name.toLowerCase().includes('log') ? 'logframe' : 'budget');
        }
      } catch (err: any) {
        loadPresetTemplate('budget');
      } finally {
        setIsProcessing(false);
      }
    };
    reader.readAsText(file);
  };

  // Mature AI Auto-Fill Engine
  const handleAiAutoFillTemplate = async () => {
    if (parsedSheets.length === 0) {
      onNotify('Please upload a template or select a preset first.', true);
      return;
    }

    const finalKey = (apiKey.trim() || (import.meta as any).env?.VITE_GEMINI_API_KEY || '').replace(/[,; ]+$/, '');
    if (!finalKey) {
      onNotify('Please configure your Gemini API Key in the top toolbar or settings.', true);
      return;
    }

    const currentSheet = parsedSheets[activeSheetIdx];
    setIsFilling(true);
    setStatusMessage(`Synthesizing institutional data aligned with "${activeGrantSource.title}"...`);

    const prompt = `You are a Principal Humanitarian Project Director & Chief Finance Officer for ${realOrgName}.
You are preparing an official donor submission. Your task is to populate a structured template sheet with rigorous, mature, and context-specific data derived from the grant application form answers.

ORGANIZATION: "${realOrgName}"
SELECTED GRANT PROJECT TITLE: "${activeGrantSource.title}"
TARGET DONOR / PROGRAM: "${activeGrantSource.donorName}"
REQUESTED BUDGET CEILING: "${activeGrantSource.budgetTarget}"

PROJECT MASTER CONCEPT & FACTS:
"""
${activeGrantSource.summary}
"""

DETAILED APPLICATION FORM RESPONSES:
"""
${activeGrantSource.qaAnswers || activeGrantSource.summary}
"""

DETECTED TEMPLATE SHEET: "${currentSheet.sheetName}"
COLUMNS DETECTED IN USER'S TEMPLATE:
${JSON.stringify(currentSheet.headers)}

SAMPLE EXISTING ROW STRUCTURE:
${JSON.stringify(currentSheet.rows.slice(0, 2))}

STRICT INSTRUCTIONS ACCORDING TO TEMPLATE TYPE:

1. IF THIS IS A BUDGET TEMPLATE:
   - Structure activities into professional categories: (1. Direct Clinical & Health Supplies, 2. WASH Infrastructure & Solar, 3. Personnel & Field Honoraria, 4. Travel & Logistics, 5. Monitoring, Evaluation & Audit).
   - The total across all items MUST reconcile approximately with the project's target budget ceiling (${activeGrantSource.budgetTarget}).
   - Provide realistic quantities and unit costs. Calculate mathematical totals accurately (Quantity * Unit Cost = Total Cost).
   - In "Justification" or "Description" columns, explicitly explain the operational necessity and beneficiary reach.

2. IF THIS IS A LOGFRAME / RESULTS MATRIX TEMPLATE:
   - Provide rigorous vertical hierarchy: (Goal/Impact -> Outcome 1 -> Output 1.1 -> Output 1.2 -> Key Activities).
   - Ensure every KPI includes a specific numerical baseline and 12-month verifiable target.
   - For "Means of Verification", specify formal evidentiary sources (e.g. District Ministry logs, laboratory water certificates, biometric register tallies, external audit sign-offs).
   - Formulate practical, context-appropriate risk assumptions (e.g. security corridors, community governance compliance).

3. GENERAL REQUIREMENTS:
   - Generate between 5 and 9 comprehensive rows.
   - RETURN ONLY A STRICT VALID JSON ARRAY of row objects.
   - Every object key MUST match the exact column names: ${JSON.stringify(currentSheet.headers)}.
   - Do NOT wrap in markdown explanation text. Return pure JSON array only.`;

    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${encodeURIComponent(finalKey)}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.15,
            maxOutputTokens: 3000,
            responseMimeType: 'application/json',
          },
        }),
      });

      if (!res.ok) {
        throw new Error(`Gemini API Error: HTTP ${res.status}`);
      }

      const data = await res.json();
      const rawJson = data.candidates?.[0]?.content?.parts?.[0]?.text;

      if (!rawJson) {
        throw new Error('Empty response returned from Gemini.');
      }

      const generatedRows = JSON.parse(rawJson);

      if (Array.isArray(generatedRows) && generatedRows.length > 0) {
        setParsedSheets((prev) =>
          prev.map((sheet, sIdx) =>
            sIdx === activeSheetIdx
              ? {
                  ...sheet,
                  rows: generatedRows,
                }
              : sheet
          )
        );
        incrementAiUsage();
        onNotify(
          `Successfully generated ${generatedRows.length} institutional items for "${currentSheet.sheetName}"!`
        );
      } else {
        throw new Error('AI output was not in expected array format.');
      }
    } catch (err: any) {
      onNotify(`Auto-fill error: ${err.message}`, true);
    } finally {
      setIsFilling(false);
      setStatusMessage('');
    }
  };

  // Direct cell editing with auto-recalculation for budget math
  const handleCellChange = (rowIndex: number, columnKey: string, value: string) => {
    setParsedSheets((prev) =>
      prev.map((sheet, sIdx) => {
        if (sIdx !== activeSheetIdx) return sheet;
        const newRows = [...sheet.rows];
        const updatedRow = { ...newRows[rowIndex], [columnKey]: value };

        // Auto math for quantity and unit cost if present
        const qtyKey = sheet.headers.find((h) => h.toLowerCase() === 'quantity' || h.toLowerCase() === 'qty');
        const costKey = sheet.headers.find(
          (h) => h.toLowerCase().includes('unit cost') || h.toLowerCase().includes('unit price')
        );
        const totalKey = sheet.headers.find(
          (h) => h.toLowerCase().includes('total cost') || h.toLowerCase().includes('total (usd)') || h.toLowerCase() === 'total'
        );

        if (qtyKey && costKey && totalKey && (columnKey === qtyKey || columnKey === costKey)) {
          const q = parseFloat(String(updatedRow[qtyKey])) || 0;
          const c = parseFloat(String(updatedRow[costKey]).replace(/[^0-9.-]+/g, '')) || 0;
          if (q && c) {
            updatedRow[totalKey] = Math.round(q * c * 100) / 100;
          }
        }

        newRows[rowIndex] = updatedRow;
        return { ...sheet, rows: newRows };
      })
    );
  };

  // Row Management
  const handleAddRow = () => {
    if (!activeSheet) return;
    const emptyRow: TableRowData = {};
    activeSheet.headers.forEach((h) => (emptyRow[h] = ''));
    setParsedSheets((prev) =>
      prev.map((s, idx) => (idx === activeSheetIdx ? { ...s, rows: [...s.rows, emptyRow] } : s))
    );
  };

  const handleDeleteRow = (rowIndex: number) => {
    if (!activeSheet) return;
    setParsedSheets((prev) =>
      prev.map((s, idx) =>
        idx === activeSheetIdx
          ? { ...s, rows: s.rows.filter((_, rIdx) => rIdx !== rowIndex) }
          : s
      )
    );
  };

  // Live Budget Sum Calculation
  const activeSheet = parsedSheets[activeSheetIdx] || parsedSheets[0];

  const calculatedTotal = useMemo(() => {
    if (!activeSheet) return 0;
    const totalKey = activeSheet.headers.find(
      (h) =>
        h.toLowerCase().includes('total cost') ||
        h.toLowerCase().includes('total (usd)') ||
        h.toLowerCase() === 'total'
    );
    if (!totalKey) return 0;

    return activeSheet.rows.reduce((sum, row) => {
      const val = parseFloat(String(row[totalKey] || 0).replace(/[^0-9.-]+/g, '')) || 0;
      return sum + val;
    }, 0);
  }, [activeSheet]);

  // Export to Excel-ready CSV
  const handleExportExcel = () => {
    if (!activeSheet) return;

    let csvContent = '\uFEFF'; // UTF-8 BOM
    csvContent += activeSheet.headers.map((h) => `"${h.replace(/"/g, '""')}"`).join(',') + '\r\n';

    activeSheet.rows.forEach((row) => {
      const line = activeSheet.headers
        .map((h) => {
          const val = row[h] !== undefined ? String(row[h]) : '';
          return `"${val.replace(/"/g, '""')}"`;
        })
        .join(',');
      csvContent += line + '\r\n';
    });

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${realOrgName.replace(/[^a-zA-Z0-9]/g, '_')}_${templateType.toUpperCase()}_Matrix.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify('Exported Excel-ready CSV spreadsheet!');
  };

  // Export to Microsoft Word (.doc) with institutional landscape layout
  const handleExportWord = () => {
    if (!activeSheet) return;

    let tablesHtml = '';
    parsedSheets.forEach((sheet) => {
      let headersHtml = '';
      sheet.headers.forEach((h) => {
        headersHtml += `<th style="background-color:#0f2942; color:#ffffff; border:1pt solid #cbd5e1; font-family:'Cambria',serif; font-size:9.5pt; font-weight:bold; padding:7pt 8pt; text-align:left;">${h}</th>`;
      });

      let rowsHtml = '';
      sheet.rows.forEach((row, rIdx) => {
        const bg = rIdx % 2 === 0 ? '#ffffff' : '#f8fafc';
        let cellsHtml = '';
        sheet.headers.forEach((h) => {
          const cellVal = row[h] !== undefined ? String(row[h]) : '';
          cellsHtml += `<td style="border:1pt solid #cbd5e1; font-family:'Cambria',serif; font-size:9pt; padding:6pt 8pt; vertical-align:top; color:#0f172a;">${cellVal}</td>`;
        });
        rowsHtml += `<tr style="background-color:${bg};">${cellsHtml}</tr>`;
      });

      tablesHtml += `
        <div style="margin-top:16pt; margin-bottom:24pt; page-break-inside:avoid;">
          <h2 style="font-family:'Cambria',serif; font-size:12pt; font-weight:bold; color:#0f2942; border-bottom:1.5pt solid #0f2942; padding-bottom:3pt; margin-bottom:6pt;">
            ${sheet.sheetName}
          </h2>
          <table width="100%" cellpadding="6" cellspacing="0" style="width:100%; border-collapse:collapse; margin-top:6pt;">
            <thead><tr>${headersHtml}</tr></thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
      `;
    });

    const docContent = `
      <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
      <head>
        <meta charset='utf-8'>
        <title>${templateType.toUpperCase()} Submission Matrix</title>
        <style>
          @page { size: 11in 8.5in; margin: 0.7in; mso-page-orientation: landscape; }
          body { font-family: 'Cambria', Georgia, serif; font-size: 10pt; line-height: 140%; color: #0f172a; }
          h1 { font-family: 'Cambria', serif; font-size: 15pt; font-weight: bold; color: #0f2942; margin-bottom: 2pt; }
        </style>
      </head>
      <body>
        <div style="border-bottom: 2pt solid #0f2942; padding-bottom: 6pt; margin-bottom: 12pt;">
          <h1>${realOrgName}</h1>
          <p style="font-size: 11pt; color: #334155; margin: 0; font-weight: bold;">
            OFFICIAL DONOR SUBMISSION: ${templateType.toUpperCase()} MATRIX
          </p>
          <p style="font-size: 9pt; color: #64748b; margin: 2pt 0 0 0;">
            Project: ${activeGrantSource.title} &nbsp;|&nbsp; Target Budget: ${activeGrantSource.budgetTarget} &nbsp;|&nbsp; Date: ${new Date().toLocaleDateString()}
          </p>
        </div>
        ${tablesHtml}
      </body>
      </html>
    `;

    const blob = new Blob(['\ufeff', docContent], { type: 'application/msword' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${realOrgName.replace(/[^a-zA-Z0-9]/g, '_')}_${templateType.toUpperCase()}_Matrix.doc`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify('Exported institutional table matrix to Word (.doc)!');
  };

  return (
    <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
      {/* Top Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-outline-variant/60 pb-5">
        <div>
          <div className="flex items-center space-x-2.5">
            <h1 className="font-display text-2xl font-bold text-on-surface dark:text-white">
              Institutional Template Auto-Fill Engine
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-primary/10 text-primary border border-primary/20 flex items-center gap-1">
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Budget &amp; LogFrame Matrix
            </span>
          </div>
          <p className="text-xs sm:text-sm text-on-surface-variant mt-1">
            Drop any donor template or select a standard preset &rarr; the AI populates it with mature mathematical allocations and verified M&amp;E indicators derived directly from your completed application form answers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={parsedSheets.length === 0}
            onClick={handleExportWord}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-surface-container-low border border-outline-variant text-on-surface dark:text-white text-xs font-bold hover:bg-surface-container cursor-pointer disabled:opacity-40 shadow-xs"
          >
            <FileText className="w-3.5 h-3.5 text-indigo-600" />
            <span>Export to Word (.doc)</span>
          </button>

          <button
            type="button"
            disabled={parsedSheets.length === 0}
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-40 shadow-xs"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Export to Excel (.csv)</span>
          </button>
        </div>
      </div>

      {/* GRANT FACT-SOURCE SELECTOR STRIP */}
      <div className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant/80 rounded-2xl p-4 sm:p-5 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-outline-variant/50 pb-2.5">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-primary" />
            <span className="text-xs font-bold text-on-surface dark:text-white uppercase tracking-wider">
              1. Choose Application Data Source
            </span>
          </div>
          <span className="text-[11px] text-on-surface-variant">
            Answers will be synthesized into the template's exact columns.
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {grantSessions.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSelectedSessionId(s.id)}
              className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                selectedSessionId === s.id
                  ? 'border-primary bg-primary/5 dark:bg-primary/10 shadow-xs ring-1 ring-primary'
                  : 'border-outline-variant hover:border-outline bg-surface-container-low/50 dark:bg-slate-950/50'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-primary">
                  {s.donorName}
                </span>
                <span className="text-[10px] font-mono font-bold text-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 rounded">
                  Target: {s.budgetTarget}
                </span>
              </div>
              <p className="text-xs font-bold text-on-surface dark:text-white mt-1 line-clamp-1">
                {s.title}
              </p>
              <p className="text-[11px] text-on-surface-variant line-clamp-2 mt-0.5">
                {s.summary}
              </p>
            </button>
          ))}
        </div>
      </div>

      {/* UPLOAD & PRESET SELECTION SECTION */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 bg-surface-container-lowest dark:bg-slate-900 border-2 border-dashed border-primary/40 rounded-2xl p-6 text-center space-y-3 relative hover:border-primary transition-colors">
          <input
            type="file"
            accept=".csv, .xlsx, .xls, .docx, .doc, .txt"
            onChange={handleFileUpload}
            className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
            id="templateFileInput"
          />
          <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary mx-auto flex items-center justify-center">
            {isProcessing ? <Loader2 className="w-6 h-6 animate-spin" /> : <Upload className="w-6 h-6" />}
          </div>
          <div>
            <h3 className="font-bold text-sm text-on-surface dark:text-white">
              {fileName ? `Active File: ${fileName}` : 'Drop your Donor Budget or LogFrame Template here'}
            </h3>
            <p className="text-xs text-on-surface-variant mt-0.5">
              Supports CSV, TSV, or spreadsheet headers. The AI automatically detects your column schema.
            </p>
          </div>
          <button
            type="button"
            className="px-4 py-1.5 rounded-xl bg-primary/10 text-primary text-xs font-bold border border-primary/20 pointer-events-none"
          >
            Browse Local File
          </button>
        </div>

        {/* 1-Click Fast Presets */}
        <div className="lg:col-span-4 bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant/70 rounded-2xl p-5 space-y-3 flex flex-col justify-between">
          <div>
            <span className="text-xs font-bold text-on-surface dark:text-white uppercase tracking-wider block mb-1">
              Standard Donor Presets
            </span>
            <p className="text-xs text-on-surface-variant">
              Don’t have a blank template? Start with standard UN / USAID / Global Fund matrices:
            </p>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={() => loadPresetTemplate('budget')}
              className="w-full p-2.5 rounded-xl border border-outline-variant hover:border-emerald-500 bg-surface-container-low dark:bg-slate-950 text-left flex items-center justify-between text-xs font-bold cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                <span>Standard Humanitarian Budget Matrix</span>
              </div>
              <ArrowRight className="w-3.5 h-3.5 text-on-surface-variant" />
            </button>

            <button
              type="button"
              onClick={() => loadPresetTemplate('logframe')}
              className="w-full p-2.5 rounded-xl border border-outline-variant hover:border-indigo-500 bg-surface-container-low dark:bg-slate-950 text-left flex items-center justify-between text-xs font-bold cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-2">
                <TableIcon className="w-4 h-4 text-indigo-600" />
                <span>Result LogFrame &amp; KPI Matrix</span>
              </div>
              <ArrowRight className="w-3.5 h-3.5 text-on-surface-variant" />
            </button>
          </div>
        </div>
      </div>

      {/* SYNTHESIS ACTION STRIP */}
      <div className="bg-surface-container-low dark:bg-slate-950 border border-outline-variant/70 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shadow-xs">
        <div className="flex items-center space-x-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="text-on-surface-variant">
            Targeting: <strong>{activeGrantSource.title}</strong> &middot;{' '}
            <span className="text-emerald-700 font-bold font-mono">
              Ceiling: {activeGrantSource.budgetTarget}
            </span>
          </span>
        </div>

        <button
          type="button"
          disabled={isFilling || parsedSheets.length === 0}
          onClick={handleAiAutoFillTemplate}
          className="px-5 py-2.5 rounded-xl bg-primary hover:bg-primary/90 text-white font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shrink-0 shadow-sm active:scale-95 transition-all"
        >
          {isFilling ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>{statusMessage || 'Synthesizing Institutional Template...'}</span>
            </>
          ) : (
            <>
              <Wand2 className="w-3.5 h-3.5 text-amber-300" />
              <span>⚡ Auto-Fill Template from Selected Grant Data</span>
            </>
          )}
        </button>
      </div>

      {/* TABLE WORKBENCH */}
      {parsedSheets.length > 0 && activeSheet && (
        <div className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant/80 rounded-2xl p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant/60 pb-3">
            <div className="flex items-center space-x-2 overflow-x-auto pb-1">
              {parsedSheets.map((st, idx) => (
                <button
                  key={st.sheetName}
                  type="button"
                  onClick={() => setActiveSheetIdx(idx)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer border ${
                    idx === activeSheetIdx
                      ? 'bg-primary text-white border-primary shadow-xs'
                      : 'bg-surface-container-low border-outline-variant text-on-surface hover:bg-surface-container'
                  }`}
                >
                  {st.sheetName} ({st.rows.length} Items)
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3">
              {calculatedTotal > 0 && (
                <span className="text-xs font-mono font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 px-3 py-1 rounded-lg border border-emerald-200 dark:border-emerald-800">
                  Total Budget: ${calculatedTotal.toLocaleString()} USD
                </span>
              )}
              <span className="text-[11px] font-mono text-on-surface-variant font-bold">
                {activeSheet.headers.length} Columns Active
              </span>
            </div>
          </div>

          {/* Interactive Live Spreadsheet Table */}
          <div className="overflow-x-auto border border-outline-variant/70 rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-surface-container-low dark:bg-slate-950 border-b border-outline-variant">
                  <th className="p-2.5 font-mono text-center w-10 text-on-surface-variant border-r border-outline-variant/40">
                    #
                  </th>
                  {activeSheet.headers.map((h) => (
                    <th
                      key={h}
                      className="p-2.5 font-bold text-on-surface dark:text-white border-r border-outline-variant/40 whitespace-nowrap"
                    >
                      {h}
                    </th>
                  ))}
                  <th className="p-2.5 text-center w-12 text-on-surface-variant">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/40">
                {activeSheet.rows.map((row, rIdx) => (
                  <tr
                    key={rIdx}
                    className="hover:bg-primary/5 dark:hover:bg-primary/10 transition-colors"
                  >
                    <td className="p-2.5 font-mono text-center text-on-surface-variant bg-surface-container-low/40 border-r border-outline-variant/40">
                      {rIdx + 1}
                    </td>
                    {activeSheet.headers.map((colKey) => (
                      <td
                        key={colKey}
                        className="p-1.5 border-r border-outline-variant/40 align-top min-w-[140px]"
                      >
                        <textarea
                          rows={String(row[colKey] || '').length > 50 ? 3 : 1}
                          value={row[colKey] !== undefined ? row[colKey] : ''}
                          onChange={(e) => handleCellChange(rIdx, colKey, e.target.value)}
                          className="w-full bg-transparent p-1.5 rounded text-xs text-on-surface dark:text-slate-100 font-medium focus:bg-surface-container-lowest focus:ring-1 focus:ring-primary outline-none resize-y"
                        />
                      </td>
                    ))}
                    <td className="p-1.5 text-center align-middle">
                      <button
                        type="button"
                        onClick={() => handleDeleteRow(rIdx)}
                        className="text-slate-400 hover:text-red-600 p-1 rounded transition-colors cursor-pointer"
                        title="Delete this row"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={handleAddRow}
              className="text-xs px-3.5 py-1.5 rounded-lg border border-outline-variant text-on-surface font-bold hover:bg-surface-container transition flex items-center gap-1.5 cursor-pointer shadow-2xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Line Item / Row</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportExcel}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs active:scale-95"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Formatted Excel (.csv)</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};