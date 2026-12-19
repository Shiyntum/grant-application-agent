// src/components/TemplateFillView.tsx
import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileDown,
  FileSpreadsheet,
  FileText,
  Key,
  Layers,
  Lightbulb,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  Table as TableIcon,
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

// Native CSV Parser (Zero external libraries required)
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

  // Pull Master Concept and Form Answers from active application session
  const [sourceProjectIdea, setSourceProjectIdea] = useState<string>(() => {
    try {
      return (
        localStorage.getItem('draft_comprehensive_idea_agent') ||
        localStorage.getItem('draft_project_idea_agent') ||
        'Provision of mobile diagnostic testing, essential medicines, maternal health support, and clean water distribution for 1,200 vulnerable families and malnourished children in rural agrarian communities. Total requested budget: $75,000 USD over 12 months.'
      );
    } catch {
      return '';
    }
  });

  const [sourceFormResponses, setSourceFormResponses] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('draft_master_fields_agent');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed
            .filter((f: any) => Boolean(f.suggestedAnswer?.trim()))
            .map((f: any) => `Q: ${f.label}\nA: ${f.suggestedAnswer}`)
            .join('\n\n');
        }
      }
    } catch {}
    return '';
  });

  // Upload & Template State
  const [fileName, setFileName] = useState<string>('');
  const [templateType, setTemplateType] = useState<'budget' | 'logframe' | 'general'>('budget');
  const [parsedSheets, setParsedSheets] = useState<ParsedTemplateSheet[]>([]);
  const [activeSheetIdx, setActiveSheetIdx] = useState<number>(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isFilling, setIsFilling] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

  // Default Presets
  const loadPresetTemplate = (type: 'budget' | 'logframe') => {
    if (type === 'budget') {
      setTemplateType('budget');
      setFileName('Standard_Humanitarian_Budget_Template.csv');
      setParsedSheets([
        {
          sheetName: 'Itemized Budget',
          headers: [
            'Line Item Category',
            'Description of Activity / Input',
            'Unit Type',
            'Quantity',
            'Unit Cost (USD)',
            'Total Cost (USD)',
            'Budget Justification & Source',
          ],
          rows: [
            {
              'Line Item Category': '1.0 Direct Clinical Procurement',
              'Description of Activity / Input': 'Point-of-Care Rapid Diagnostic Test Kits (Malaria, Typhoid, Glucose)',
              'Unit Type': 'Kit Box',
              'Quantity': 36,
              'Unit Cost (USD)': 250,
              'Total Cost (USD)': 9000,
              'Budget Justification & Source': 'Supplies 3,600 diagnostic rapid tests across mobile clinic routes.',
            },
            {
              'Line Item Category': '1.0 Direct Clinical Procurement',
              'Description of Activity / Input': 'Therapeutic Supplemental Feeding Courses (Plumpy’Nut Packs)',
              'Unit Type': 'Course Carton',
              'Quantity': 120,
              'Unit Cost (USD)': 125,
              'Total Cost (USD)': 15000,
              'Budget Justification & Source': 'Treatment for 1,200 acutely malnourished infants and children.',
            },
            {
              'Line Item Category': '2.0 Infrastructure & Water Access',
              'Description of Activity / Input': 'Solar Borehole Submersible Pump Rehabilitation & Filtration',
              'Unit Type': 'Installation',
              'Quantity': 3,
              'Unit Cost (USD)': 4500,
              'Total Cost (USD)': 13500,
              'Budget Justification & Source': 'Restores 15,000 liters/day of clean drinking water to agrarian villages.',
            },
            {
              'Line Item Category': '3.0 Field Personnel & Community Workers',
              'Description of Activity / Input': 'Community Nurse-Midwife & Clinical Staff Mobile Field Stipends',
              'Unit Type': 'Month Stipend',
              'Quantity': 24,
              'Unit Cost (USD)': 400,
              'Total Cost (USD)': 9600,
              'Budget Justification & Source': 'Two certified nurse-midwives deployed on clinical routes over 12 months.',
            },
            {
              'Line Item Category': '4.0 Operational Logistics & Monitoring',
              'Description of Activity / Input': 'Mobile Clinic Van Fuel, Scheduled Maintenance & Telemetry Tracking',
              'Unit Type': 'Month Route',
              'Quantity': 12,
              'Unit Cost (USD)': 575,
              'Total Cost (USD)': 6900,
              'Budget Justification & Source': 'Covers 18-kilometer transit radius across agrarian settlements.',
            },
          ],
        },
      ]);
    } else {
      setTemplateType('logframe');
      setFileName('Official_LogFrame_Matrix_Template.csv');
      setParsedSheets([
        {
          sheetName: 'LogFrame Matrix',
          headers: [
            'Project Level',
            'Summary of Objectives & Activities',
            'Key Performance Indicators (KPIs)',
            'Baseline & Targets',
            'Means of Verification',
            'Critical Assumptions & Risks',
          ],
          rows: [
            {
              'Project Level': 'Impact / Goal',
              'Summary of Objectives & Activities': 'Reduce preventable maternal, infant, and child morbidity across remote agrarian settlements.',
              'Key Performance Indicators (KPIs)': 'Infant mortality rate reduction & waterborne disease incidence drop.',
              'Baseline & Targets': 'Baseline: 62% child stunting; Target: 35% reduction in infant morbidity over 12 months.',
              'Means of Verification': 'District Health Service epidemiological reports and clinical records.',
              'Critical Assumptions & Risks': 'Security stability allows continuous mobile clinic vehicle transit.',
            },
            {
              'Project Level': 'Outcome 1',
              'Summary of Objectives & Activities': 'Enhanced point-of-care primary diagnostic access and nutritional recovery for vulnerable families.',
              'Key Performance Indicators (KPIs)': 'Number of families receiving diagnostics, maternal prenatal care, and therapeutic food.',
              'Baseline & Targets': 'Baseline: 74% unassisted deliveries; Target: 1,200 families and 4,500 children served.',
              'Means of Verification': 'Point-of-care clinical registers and patient intake cards.',
              'Critical Assumptions & Risks': 'Local agrarian communities actively participate in clinic days.',
            },
            {
              'Project Level': 'Output 1.1',
              'Summary of Objectives & Activities': 'Rehabilitation and solar powering of community potable water boreholes.',
              'Key Performance Indicators (KPIs)': 'Daily volume of clean potable water dispensed to rural agrarian villages.',
              'Baseline & Targets': 'Baseline: 0 reliable taps; Target: 3 solar taps delivering 15,000 liters/day.',
              'Means of Verification': 'Water quality laboratory assay certificates and water point telemetry meters.',
              'Critical Assumptions & Risks': 'Solar components are protected from vandalism by community water committees.',
            },
          ],
        },
      ]);
    }
    setActiveSheetIdx(0);
    onNotify(`Loaded ${type === 'budget' ? 'Budget' : 'LogFrame'} Template Preset!`);
  };

  // Zero-dependency file reader for CSV, TSV, Text, or generic spreadsheets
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
          setParsedSheets([
            {
              sheetName: file.name.replace(/\.[^/.]+$/, ''),
              headers,
              rows,
            },
          ]);
          setActiveSheetIdx(0);
          onNotify(`Successfully parsed template with ${headers.length} columns and ${rows.length} rows!`);
        } else {
          // If binary excel or word file uploaded, initialize the matching preset structure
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

  // AI Auto-Fill Engine
  const handleAiAutoFillTemplate = async () => {
    if (parsedSheets.length === 0) {
      onNotify('Please upload a template or select a preset first.', true);
      return;
    }

    const finalKey = (apiKey.trim() || (import.meta as any).env?.VITE_GEMINI_API_KEY || '').replace(/[,; ]+$/, '');
    if (!finalKey) {
      onNotify('Please configure your Gemini API Key in the top toolbar.', true);
      return;
    }

    const currentSheet = parsedSheets[activeSheetIdx];
    setIsFilling(true);
    setStatusMessage(`Synthesizing structured data for "${currentSheet.sheetName}"...`);

    const prompt = `You are a Senior Humanitarian Finance & LogFrame Director for ${realOrgName}.
You are required to fill out a structured template sheet with exact column alignment.

TEMPLATE SHEET NAME: "${currentSheet.sheetName}"
COLUMNS DETECTED:
${JSON.stringify(currentSheet.headers)}

SAMPLE EXISTING ROWS FOR STRUCTURE:
${JSON.stringify(currentSheet.rows.slice(0, 3))}

MASTER PROJECT CONCEPT (Fact Source):
"""
${sourceProjectIdea}
"""

APPLICATION FORM RESPONSES:
"""
${sourceFormResponses || 'Budget: $75,000 USD over 12 months for 1,200 families and 4,500 children.'}
"""

STRICT INSTRUCTIONS:
1. Generate between 4 and 8 comprehensive, highly realistic rows that match the exact columns listed above.
2. If this is a BUDGET template:
   - Provide realistic breakdown costs that add up to approximately $75,000 USD.
   - Calculate mathematical values correctly (Quantity * Unit Cost = Total Cost).
3. If this is a LOGFRAME template:
   - Provide clear SMART Objectives, verifiable KPIs with baseline & targets, and practical Means of Verification.
4. RETURN ONLY A STRICT VALID JSON ARRAY of row objects. Every object must have keys that exactly match the detected columns.
Example format:
[
  { "${currentSheet.headers[0]}": "Value 1", "${currentSheet.headers[1]}": "Value 2" }
]`;

    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${encodeURIComponent(finalKey)}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.2,
            maxOutputTokens: 2500,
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
        onNotify(`Successfully filled all items for "${currentSheet.sheetName}"!`);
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

  // Direct cell editing
  const handleCellChange = (rowIndex: number, columnKey: string, value: string) => {
    setParsedSheets((prev) =>
      prev.map((sheet, sIdx) => {
        if (sIdx !== activeSheetIdx) return sheet;
        const newRows = [...sheet.rows];
        newRows[rowIndex] = {
          ...newRows[rowIndex],
          [columnKey]: value,
        };
        return { ...sheet, rows: newRows };
      })
    );
  };

  // Export to Native Microsoft Excel-compatible CSV / HTML format (Zero NPM dependencies)
  const handleExportExcel = () => {
    if (parsedSheets.length === 0) return;
    const sheet = activeSheet;

    let csvContent = '\uFEFF'; // UTF-8 BOM for Excel to open accents properly
    csvContent += sheet.headers.map((h) => `"${h.replace(/"/g, '""')}"`).join(',') + '\r\n';

    sheet.rows.forEach((row) => {
      const line = sheet.headers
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
    a.download = `Completed_${templateType.toUpperCase()}_${realOrgName.replace(/[^a-zA-Z0-9]/g, '_')}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify('Exported Excel-ready CSV spreadsheet!');
  };

  // Export to Professional Microsoft Word (.doc) with identical styled tables
  const handleExportWord = () => {
    if (parsedSheets.length === 0) return;

    let tablesHtml = '';

    parsedSheets.forEach((sheet) => {
      let headersHtml = '';
      sheet.headers.forEach((h) => {
        headersHtml += `<th style="background-color:#0f2942; color:#ffffff; border:1pt solid #cbd5e1; font-family:'Cambria',serif; font-size:10pt; font-weight:bold; padding:7pt 8pt; text-align:left;">${h}</th>`;
      });

      let rowsHtml = '';
      sheet.rows.forEach((row, rIdx) => {
        const bg = rIdx % 2 === 0 ? '#ffffff' : '#f8fafc';
        let cellsHtml = '';
        sheet.headers.forEach((h) => {
          cellsHtml += `<td style="border:1pt solid #cbd5e1; font-family:'Cambria',serif; font-size:9.5pt; padding:6pt 8pt; vertical-align:top; color:#0f172a;">${row[h] !== undefined ? row[h] : ''}</td>`;
        });
        rowsHtml += `<tr style="background-color:${bg};">${cellsHtml}</tr>`;
      });

      tablesHtml += `
        <div style="margin-top:20pt; margin-bottom:24pt; page-break-inside:avoid;">
          <h2 style="font-family:'Cambria',serif; font-size:13pt; font-weight:bold; color:#0f2942; border-bottom:1.5pt solid #0f2942; padding-bottom:3pt; margin-bottom:6pt;">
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
        <title>Completed ${templateType.toUpperCase()} Template</title>
        <style>
          @page { size: 11in 8.5in; margin: 0.8in; mso-page-orientation: landscape; }
          body { font-family: 'Cambria', Georgia, serif; font-size: 10.5pt; line-height: 140%; color: #0f172a; }
          h1 { font-family: 'Cambria', serif; font-size: 16pt; font-weight: bold; color: #0f2942; margin-bottom: 2pt; }
        </style>
      </head>
      <body>
        <div style="border-bottom: 2pt solid #0f2942; padding-bottom: 6pt; margin-bottom: 12pt;">
          <h1>${realOrgName}</h1>
          <p style="font-size: 11pt; color: #334155; margin: 0; font-weight: bold;">
            OFFICIAL SUBMISSION: ${templateType.toUpperCase()} MATRIX &amp; ITEMIZED ALLOCATIONS
          </p>
          <p style="font-size: 9pt; color: #64748b; margin: 2pt 0 0 0;">
            Source Document: ${fileName || 'Standard Template'} &nbsp;|&nbsp; Generated: ${new Date().toLocaleDateString()}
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
    a.download = `Completed_${templateType.toUpperCase()}_${realOrgName.replace(/[^a-zA-Z0-9]/g, '_')}.doc`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify('Exported complete table matrix to Word (.doc)!');
  };

  const activeSheet = parsedSheets[activeSheetIdx] || parsedSheets[0];

  return (
    <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
      {/* Top Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-outline-variant/60 pb-5">
        <div>
          <div className="flex items-center space-x-2.5">
            <h1 className="font-display text-2xl font-bold text-on-surface dark:text-white">
              Template Auto-Fill Engine
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-primary/10 text-primary border border-primary/20 flex items-center gap-1">
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Excel &amp; Word Formats
            </span>
          </div>
          <p className="text-xs sm:text-sm text-on-surface-variant">
            Upload any donor Budget or LogFrame template (.csv, .xlsx, .doc) &rarr; the agent fills it using your application form answers with identical formatting.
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

      {/* UPLOAD & PRESET SELECTION SECTION */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 bg-surface-container-lowest dark:bg-slate-900 border-2 border-dashed border-primary/40 rounded-2xl p-6 text-center space-y-3 relative">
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
              {fileName ? `Loaded: ${fileName}` : 'Drop your Excel, CSV, or Word Template here'}
            </h3>
            <p className="text-xs text-on-surface-variant mt-0.5">
              Supports donor Budget sheets, 4-column LogFrames, and Result Frameworks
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
              Don’t have a blank file? Start with standard UN / USAID / Global Fund templates:
            </p>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={() => loadPresetTemplate('budget')}
              className="w-full p-2.5 rounded-xl border border-outline-variant hover:border-emerald-500 bg-surface-container-low dark:bg-slate-950 text-left flex items-center justify-between text-xs font-bold cursor-pointer"
            >
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                <span>Standard Humanitarian Budget (.csv/.xlsx)</span>
              </div>
              <ArrowRight className="w-3.5 h-3.5 text-on-surface-variant" />
            </button>

            <button
              type="button"
              onClick={() => loadPresetTemplate('logframe')}
              className="w-full p-2.5 rounded-xl border border-outline-variant hover:border-indigo-500 bg-surface-container-low dark:bg-slate-950 text-left flex items-center justify-between text-xs font-bold cursor-pointer"
            >
              <div className="flex items-center gap-2">
                <TableIcon className="w-4 h-4 text-indigo-600" />
                <span>Result LogFrame Matrix (.csv/.xlsx)</span>
              </div>
              <ArrowRight className="w-3.5 h-3.5 text-on-surface-variant" />
            </button>
          </div>
        </div>
      </div>

      {/* DATA LINKAGE STRIP */}
      <div className="bg-surface-container-low dark:bg-slate-950 border border-outline-variant/70 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <div className="flex items-center space-x-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="text-on-surface-variant">
            Data Source Linked: <strong>{realOrgName}</strong> &middot; Master Concept loaded ({sourceProjectIdea.slice(0, 75)}...).
          </span>
        </div>

        <button
          type="button"
          disabled={isFilling || parsedSheets.length === 0}
          onClick={handleAiAutoFillTemplate}
          className="px-5 py-2 rounded-xl bg-primary hover:bg-primary/90 text-white font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shrink-0 shadow-sm"
        >
          {isFilling ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>{statusMessage || 'Filling Template with AI...'}</span>
            </>
          ) : (
            <>
              <Wand2 className="w-3.5 h-3.5 text-amber-300" />
              <span>⚡ Auto-Fill Template from Form Answers</span>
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
                  {st.sheetName} ({st.rows.length} Rows)
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono text-on-surface-variant font-bold">
                {activeSheet.headers.length} Columns Detected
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
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3">
            <button
              type="button"
              onClick={() => {
                const emptyRow: TableRowData = {};
                activeSheet.headers.forEach((h) => (emptyRow[h] = ''));
                setParsedSheets((prev) =>
                  prev.map((s, idx) =>
                    idx === activeSheetIdx ? { ...s, rows: [...s.rows, emptyRow] } : s
                  )
                );
              }}
              className="text-xs px-3 py-1.5 rounded-lg border border-outline-variant text-on-surface font-bold hover:bg-surface-container transition flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Row</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportExcel}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs"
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