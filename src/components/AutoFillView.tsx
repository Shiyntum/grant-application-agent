import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Database,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Link2,
  Loader2,
  MessageSquarePlus,
  Presentation,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useTenant } from '../context/TenantContext';
import { aiService } from '../services/aiService';
import type { AutoFillSession, GrantProposal, NgoProfile, PortalField } from '../types';

interface AutoFillViewProps {
  session: AutoFillSession;
  ngoProfile: NgoProfile;
  activeProposal: GrantProposal;
  onUpdateSession: (session: AutoFillSession) => void;
  onSubmitApplication: (session: AutoFillSession) => void;
  onNotify: (message: string, isError?: boolean) => void;
}

export const AutoFillView: React.FC<AutoFillViewProps> = ({
  session,
  ngoProfile,
  activeProposal,
  onUpdateSession,
  onSubmitApplication,
  onNotify,
}) => {
  const { t } = useLanguage();
  const { activeTenant, permissions, incrementAiUsage } = useTenant();
  const [urlInput, setUrlInput] = useState(session.formUrl);
  const [isScanning, setIsScanning] = useState(false);
  const [scrapeStage, setScrapeStage] = useState<string | null>(null);
  const [chatDrawerOpen, setChatDrawerOpen] = useState(false);
  const [officerReviewOpen, setOfficerReviewOpen] = useState(
    Boolean(session.officerPreFillReady),
  );
  const [aiInstruction, setAiInstruction] = useState('');
  const [isAdjusting, setIsAdjusting] = useState(false);
  const [aiReply, setAiReply] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [submittedConfirmation, setSubmittedConfirmation] = useState<string | null>(
    session.confirmationCode ?? null,
  );

  useEffect(() => {
    setUrlInput(session.formUrl);
    setSubmittedConfirmation(session.confirmationCode ?? null);
  }, [session.formUrl, session.confirmationCode]);

  const execField = session.fields.find((f) => f.id === 'executiveSummary');
  const execWordCount = useMemo(
    () => (execField?.value ?? '').trim().split(/\s+/).filter(Boolean).length,
    [execField?.value],
  );

  const mappedSummaryText = useMemo(() => {
    const filled = session.fields.filter((f) => f.value.trim().length > 0).length;
    const total = session.fields.length;
    return `${filled}/${total} Scraped Fields Mapped`;
  }, [session.fields]);

  const handleFieldChange = (id: string, value: string) => {
    const updatedFields = (session.fields || []).map((f) =>
      f.id === id ? { ...f, value } : f,
    );
    onUpdateSession({ ...session, fields: updatedFields });
  };

  const handleToggleAttachment = (fileName: string) => {
    const exists = session.attachments.includes(fileName);
    const nextAttachments = exists
      ? session.attachments.filter((a) => a !== fileName)
      : [...session.attachments, fileName];
    onUpdateSession({ ...session, attachments: nextAttachments });
  };

  const handleScrapePortal = async () => {
    if (!urlInput.trim()) {
      onNotify('Please paste an external Grant Portal URL to scrape.', true);
      return;
    }
    setIsScanning(true);
    setSubmittedConfirmation(null);
    setScrapeStage('Connecting to target grant portal...');

    try {
      const stageTimer = window.setTimeout(() => {
        setScrapeStage('Scraping form schema & mapping Knowledge Vault records...');
      }, 650);

      const data = await aiService.scanPortalUrl({
        tenantId: activeTenant.id,
        formUrl: urlInput,
        ngoProfile,
        activeProposal,
      });
      window.clearTimeout(stageTimer);

      const scrapedFields: PortalField[] = (data.scrapedFields || []).map(
        (f: PortalField) => ({
          ...f,
          sourceKind: ['database', 'document', 'sam', 'ai', 'budget'].includes(f.sourceKind)
            ? f.sourceKind
            : 'ai',
          type: f.type === 'textarea' ? 'textarea' : 'text',
        }),
      );

      onUpdateSession({
        ...session,
        formUrl: urlInput,
        portalName: data.portalName || session.portalName,
        connected: true,
        mappedCount: scrapedFields.length,
        totalFields: scrapedFields.length,
        lastScanned: 'Just now',
        fields: scrapedFields.length > 0 ? scrapedFields : session.fields,
      });
      onNotify(
        `Scraped ${scrapedFields.length} required fields from ${data.portalName || urlInput}.`,
      );
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Unable to scrape grant portal URL.',
        true,
      );
    } finally {
      setIsScanning(false);
      setScrapeStage(null);
    }
  };

  const handleAiAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiInstruction.trim() || isAdjusting) return;

    setIsAdjusting(true);
    try {
      const data = await aiService.adjustPortalFields({
        tenantId: activeTenant.id,
        fields: session.fields,
        instruction: aiInstruction,
        ngoProfile,
      });

      const updatesMap = new Map<string, string>(
        (data.updates || []).map((u: { id: string; value: string }) => [u.id, u.value]),
      );
      const updatedFields = (session.fields || []).map((f) =>
        updatesMap.has(f.id) ? { ...f, value: updatesMap.get(f.id) ?? f.value } : f,
      );

      onUpdateSession({ ...session, fields: updatedFields });
      setAiReply(data.assistantReply);
      setAiInstruction('');
      incrementAiUsage();
      onNotify('Portal fields adjusted by AI.');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to adjust fields.',
        true,
      );
    } finally {
      setIsAdjusting(false);
    }
  };

  const handlePreFillOfficerReview = () => {
    const missingRequired = session.fields.filter(
      (f) => f.required && !f.value.trim(),
    );
    if (missingRequired.length > 0) {
      onNotify(
        `Please complete required field: ${missingRequired[0].label}.`,
        true,
      );
      return;
    }
    onUpdateSession({ ...session, officerPreFillReady: true });
    setOfficerReviewOpen(true);
    onNotify('Formatted all portal fields for human officer pre-submission review.');
  };

  const handleCopyField = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1500);
    } catch {
      onNotify('Copy unavailable in this browser context.', true);
    }
  };

  const handleSubmitPortal = () => {
    if (!permissions.canSubmitPortals) {
      onNotify(t('readOnlyReviewerNotice'), true);
      return;
    }
    const confirmationCode = `GF-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
    const completedSession: AutoFillSession = {
      ...session,
      formUrl: urlInput,
      officerPreFillReady: false,
      submittedAt: new Date().toISOString(),
      confirmationCode,
    };
    setSubmittedConfirmation(confirmationCode);
    setOfficerReviewOpen(false);
    onSubmitApplication(completedSession);
    onNotify(`Application launched to ${session.portalName} (Ref ${confirmationCode}).`);
  };

  const renderSourceIcon = (kind: PortalField['sourceKind']) => {
    switch (kind) {
      case 'database':
        return <Database className="w-3.5 h-3.5" />;
      case 'document':
        return <FileText className="w-3.5 h-3.5" />;
      case 'sam':
        return <ShieldCheck className="w-3.5 h-3.5" />;
      case 'budget':
        return <FileSpreadsheet className="w-3.5 h-3.5" />;
      case 'ai':
      default:
        return <Sparkles className="w-3.5 h-3.5" />;
    }
  };

  const renderDocIcon = (type: string) => {
    if (type === 'xlsx') return <FileSpreadsheet className="w-4 h-4 text-secondary" />;
    if (type === 'slides') return <Presentation className="w-4 h-4 text-primary" />;
    return <FileText className="w-4 h-4 text-primary" />;
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Page Header + Primary Actions */}
      <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-[28px] leading-[36px] font-semibold tracking-tight text-on-surface dark:text-white text-balance">
              {t('navAutoFill')}
            </h1>
            <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-secondary dark:text-emerald-400 tabular-nums">
              <CheckCircle2 className="w-4 h-4" />
              <span>{mappedSummaryText}</span>
            </span>
          </div>
          <p className="text-[14px] text-on-surface-variant dark:text-slate-300">
            Scrape external grant portal fields, map Knowledge Vault records, and prepare final
            officer review.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setChatDrawerOpen((prev) => !prev)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-900 text-on-surface dark:text-white text-[14px] font-medium hover:bg-surface-container-low dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <MessageSquarePlus className="w-[18px] h-[18px] text-primary dark:text-indigo-300" />
            <span>Adjust with AI Chat</span>
          </button>
          <button
            type="button"
            onClick={handlePreFillOfficerReview}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-primary-container text-on-primary text-[14px] font-semibold hover:bg-primary transition-colors shadow-sm whitespace-nowrap"
          >
            <ClipboardCheck className="w-[18px] h-[18px]" />
            <span>Pre-Fill Target Portal</span>
          </button>
        </div>
      </section>

      {/* Submission Confirmation Banner */}
      {submittedConfirmation && (
        <div className="rounded-xl border border-secondary/40 bg-secondary-container/40 dark:bg-emerald-950/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-5 h-5 text-secondary dark:text-emerald-400 shrink-0" />
            <div>
              <p className="text-[14px] font-semibold text-on-secondary-fixed dark:text-emerald-100">
                Application Transmitted to {session.portalName}
              </p>
              <p className="text-[13px] text-on-secondary-fixed-variant dark:text-emerald-300 font-mono tabular-nums">
                Confirmation Reference: {submittedConfirmation}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSubmittedConfirmation(null)}
            className="text-[12px] font-semibold text-on-secondary-fixed dark:text-emerald-200 hover:underline self-start sm:self-center"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Human Officer Pre-Fill & Launch Review Sheet */}
      {officerReviewOpen && (
        <section className="bg-surface-container-lowest dark:bg-slate-900 border-2 border-primary-container rounded-xl overflow-hidden shadow-md">
          <div className="px-6 py-4 bg-primary-fixed/40 dark:bg-indigo-950/60 border-b border-outline-variant dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <ClipboardCheck className="w-5 h-5 text-primary dark:text-indigo-300 shrink-0" />
              <div>
                <h2 className="font-display text-[16px] font-semibold text-on-surface dark:text-white">
                  Human Officer Review — Ready to Pre-Fill {session.portalName}
                </h2>
                <p className="text-[12px] text-on-surface-variant dark:text-slate-300">
                  Verify formatted field values and Knowledge Vault attachments before launching
                  final submission.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOfficerReviewOpen(false)}
              className="text-[12px] font-medium text-on-surface-variant hover:text-on-surface dark:text-slate-300 self-start sm:self-center"
            >
              Close Preview
            </button>
          </div>

          <div className="p-6 space-y-4">
            <div className="divide-y divide-outline-variant/70 dark:divide-slate-800 border border-outline-variant dark:border-slate-700 rounded-lg overflow-hidden">
              {(session.fields || []).map((field) => (
                <div
                  key={field.id}
                  className="p-3.5 bg-surface-container-lowest dark:bg-slate-900 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                >
                  <div className="sm:w-56 shrink-0">
                    <p className="text-[13px] font-semibold text-on-surface dark:text-white">
                      {field.label}
                    </p>
                    <p className="text-[11px] text-on-surface-variant dark:text-slate-400">
                      Source: {field.source}
                    </p>
                  </div>
                  <div className="flex-1 text-[13px] text-on-surface dark:text-slate-200 leading-relaxed">
                    {field.value}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyField(field.id, field.value)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-outline-variant dark:border-slate-700 text-[11px] font-medium text-on-surface-variant dark:text-slate-300 hover:text-on-surface dark:hover:text-white shrink-0 self-start"
                  >
                    <Copy className="w-3 h-3" />
                    <span>{copiedId === field.id ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              ))}
              <div className="p-3.5 bg-surface-container-low/50 dark:bg-slate-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="text-[13px] font-semibold text-on-surface dark:text-white">
                  Attached Knowledge Vault Files ({session.attachments.length})
                </span>
                <span className="text-[12px] font-mono text-on-surface-variant dark:text-slate-300">
                  {session.attachments.join(' · ') || 'None selected'}
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
              <div className="text-[12px] text-on-surface-variant dark:text-slate-400 tabular-nums">
                Officer Sign-off: {ngoProfile.programDirector} · Executive Summary {execWordCount}/
                {execField?.maxWords ?? 200} words
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setOfficerReviewOpen(false)}
                  className="px-4 py-2 rounded-lg border border-outline-variant dark:border-slate-700 text-[13px] font-medium text-on-surface dark:text-white hover:bg-surface-container-low dark:hover:bg-slate-800"
                >
                  Edit Fields
                </button>
                <button
                  type="button"
                  onClick={handleSubmitPortal}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-primary-container text-on-primary text-[13px] font-semibold hover:bg-primary shadow-sm"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>Launch &amp; Submit to Portal</span>
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Inline AI Adjustment Panel */}
      {chatDrawerOpen && (
        <section className="bg-surface-container-lowest dark:bg-slate-900 border border-primary/40 dark:border-indigo-500/40 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-primary dark:text-indigo-300" />
              <h2 className="font-display text-[14px] font-semibold text-on-surface dark:text-white">
                Adjust Portal Fields with AI
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setChatDrawerOpen(false)}
              className="p-1 rounded-lg text-on-surface-variant hover:bg-surface-container-low dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {aiReply && (
            <p className="text-[13px] text-on-surface dark:text-slate-200 bg-surface-container-low dark:bg-slate-800 px-3.5 py-2.5 rounded-lg">
              {aiReply}
            </p>
          )}
          <form onSubmit={handleAiAdjust} className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={aiInstruction}
              onChange={(e) => setAiInstruction(e.target.value)}
              placeholder="e.g. Trim Executive Summary to 160 words and emphasize solar uptime..."
              className="flex-1 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-low/40 dark:bg-slate-950 px-3.5 py-2 text-[13px] text-on-surface dark:text-white placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary-container"
            />
            <button
              type="submit"
              disabled={isAdjusting || !aiInstruction.trim()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-primary-container text-on-primary text-[13px] font-semibold hover:bg-primary disabled:opacity-60 whitespace-nowrap"
            >
              {isAdjusting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>{isAdjusting ? 'Applying...' : 'Apply Changes'}</span>
            </button>
          </form>
        </section>
      )}

      {/* URL Form Scraper Card */}
      <section className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="grant-url"
            className="text-[14px] font-semibold text-on-surface dark:text-white"
          >
            URL Form Scraper · External Grant Portal URL
          </label>
          <div className="flex items-center gap-3 text-[12px] tabular-nums">
            <span className="font-semibold text-on-surface-variant dark:text-slate-300">
              {session.portalName}
            </span>
            <span aria-hidden="true" className="text-outline">
              ·
            </span>
            <span className="inline-flex items-center gap-1 text-secondary dark:text-emerald-400 font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{session.connected ? 'Schema Scraped' : 'Ready'}</span>
            </span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <input
              id="grant-url"
              type="url"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="Paste external grant portal URL (e.g. https://grants.gov/apply/...)"
              className="w-full rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-low dark:bg-slate-950 px-3.5 py-2.5 pr-10 text-[13px] font-mono text-on-surface dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-container"
            />
            <Link2 className="w-4 h-4 text-on-surface-variant dark:text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          </div>
          <button
            type="button"
            disabled={isScanning}
            onClick={handleScrapePortal}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-800 text-on-surface dark:text-white text-[14px] font-medium hover:bg-surface-container-low dark:hover:bg-slate-700 transition-colors shrink-0 disabled:opacity-60 whitespace-nowrap"
          >
            <RefreshCw className={`w-4 h-4 ${isScanning ? 'animate-spin' : ''}`} />
            <span>{isScanning ? 'Scraping Portal...' : 'Scrape Form URL'}</span>
          </button>
        </div>

        {scrapeStage && (
          <div className="flex items-center gap-2 text-[12px] text-primary dark:text-indigo-300 pt-1">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>{scrapeStage}</span>
          </div>
        )}
      </section>

      {/* Auto-Filled Form Fields Section */}
      <section className="space-y-4">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="font-display text-[15px] font-semibold text-on-surface dark:text-white">
            Scraped Portal Fields
          </h2>
          <span className="text-[12px] font-medium text-on-surface-variant dark:text-slate-400">
            Auto-Populated from Knowledge Vault · Last scan {session.lastScanned}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {session.fields
            .filter((f) => !f.fullWidth && f.type !== 'textarea')
            .map((field) => (
              <div
                key={field.id}
                className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <label
                      htmlFor={`field-${field.id}`}
                      className="text-[14px] font-medium text-on-surface dark:text-white block"
                    >
                      {field.label}{' '}
                      {field.required && <span className="text-error">*</span>}
                    </label>
                    {field.helperText && (
                      <span className="text-[12px] text-on-surface-variant dark:text-slate-400 tabular-nums">
                        {field.helperText} ({field.value.length}/100)
                      </span>
                    )}
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-on-surface-variant dark:text-slate-400 shrink-0">
                    {renderSourceIcon(field.sourceKind)}
                    <span>{field.source}</span>
                  </span>
                </div>

                <input
                  id={`field-${field.id}`}
                  type="text"
                  value={field.value}
                  onChange={(e) => handleFieldChange(field.id, e.target.value)}
                  className={`w-full rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-950 px-3 py-2 text-[14px] text-on-surface dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-container ${
                    field.id === 'ueiNumber' || field.id === 'requestedAmount'
                      ? 'font-mono font-medium tabular-nums'
                      : ''
                  }`}
                />
              </div>
            ))}

          {/* Required Attachments Card */}
          <div className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl p-4 space-y-3 md:col-span-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[14px] font-medium text-on-surface dark:text-white">
                Knowledge Vault Attachments
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-on-surface-variant dark:text-slate-400 shrink-0">
                <FolderOpen className="w-3.5 h-3.5" />
                <span>Knowledge Vault</span>
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {(ngoProfile.documents || []).map((doc) => {
                const selected = session.attachments.includes(doc.name);
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => handleToggleAttachment(doc.name)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[12px] font-medium transition-colors ${
                      selected
                        ? 'border-primary/50 bg-primary-fixed/60 dark:bg-indigo-950 text-on-surface dark:text-indigo-100'
                        : 'border-outline-variant dark:border-slate-700 bg-surface-container-low/50 dark:bg-slate-800 text-on-surface-variant dark:text-slate-400 opacity-70 hover:opacity-100'
                    }`}
                  >
                    {renderDocIcon(doc.type)}
                    <span>{doc.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Textarea Fields (Executive Summary / Portal Narratives) */}
          {session.fields
            .filter((f) => f.fullWidth || f.type === 'textarea')
            .map((field) => {
              const wordCount = field.value.trim().split(/\s+/).filter(Boolean).length;
              const maxWords = field.maxWords ?? 200;
              return (
                <div
                  key={field.id}
                  className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl p-4 space-y-2.5 md:col-span-2"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <label
                        htmlFor={`field-${field.id}`}
                        className="text-[14px] font-medium text-on-surface dark:text-white block"
                      >
                        {field.label}
                      </label>
                      <span
                        className={`text-[12px] tabular-nums ${
                          wordCount > maxWords
                            ? 'text-error font-semibold'
                            : 'text-on-surface-variant dark:text-slate-400'
                        }`}
                      >
                        Max {maxWords} words · {wordCount}/{maxWords}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[12px] font-medium text-primary dark:text-indigo-300 shrink-0">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>
                        {wordCount <= maxWords
                          ? 'AI Adapted · Word Limit Met'
                          : 'Exceeds Word Limit'}
                      </span>
                    </span>
                  </div>
                  <textarea
                    id={`field-${field.id}`}
                    rows={4}
                    value={field.value}
                    onChange={(e) => handleFieldChange(field.id, e.target.value)}
                    className="w-full rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-950 px-3 py-2 text-[14px] leading-relaxed text-on-surface dark:text-white focus:outline-none focus:ring-2 focus:ring-primary-container resize-y"
                  />
                </div>
              );
            })}
        </div>

        {/* Bottom Pre-Fill & Launch Action Strip */}
        <div className="bg-surface-container-low dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="text-[13px] text-on-surface-variant dark:text-slate-300">
            Ready for final inspection? Format every mapped field and attachment for officer
            review before submission.
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handlePreFillOfficerReview}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-primary-container text-on-primary text-[14px] font-semibold hover:bg-primary transition-colors shadow-sm whitespace-nowrap"
            >
              <Send className="w-4 h-4" />
              <span>Pre-Fill Target Portal</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
