import React, { useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Copy,
  ExternalLink,
  FileText,
  Globe,
  X,
} from 'lucide-react';
import type { AutoFillSession, GrantProposal, NgoProfile, PortalField } from '../types';

interface PreFillModalProps {
  isOpen: boolean;
  onClose: () => void;
  session: AutoFillSession;
  proposal: GrantProposal;
  ngoProfile: NgoProfile;
  onOpenFullAutoFill: () => void;
  onConfirmLaunch: (confirmationCode: string) => void;
  onNotify: (message: string, isError?: boolean) => void;
}

export const PreFillModal: React.FC<PreFillModalProps> = ({
  isOpen,
  onClose,
  session,
  proposal,
  ngoProfile,
  onOpenFullAutoFill,
  onConfirmLaunch,
  onNotify,
}) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [launchedCode, setLaunchedCode] = useState<string | null>(null);

  if (!isOpen) return null;

  const trimmedSummary = proposal.executiveSummary
    .split(/\s+/)
    .slice(0, 195)
    .join(' ');
  const summaryWords = trimmedSummary.trim().split(/\s+/).filter(Boolean).length;

  const budgetSummary = proposal.budget
    .map((b) => `${b.category}: $${(Number(b.amount) || 0).toLocaleString()}`)
    .join(' | ');

  const structuredPayload: {
    id: string;
    label: string;
    source: string;
    value: string;
  }[] =
    session.fields.length > 0
      ? (session.fields || []).map((f: PortalField) => ({
          id: f.id,
          label: f.label,
          source: f.source,
          value:
            f.id === 'projectTitle'
              ? proposal.title.slice(0, 100)
              : f.id === 'requestedAmount'
                ? proposal.requestedAmount
                : f.id === 'executiveSummary'
                  ? trimmedSummary
                  : f.value,
        }))
      : [
          {
            id: 'legalName',
            label: 'Organization Legal Name',
            source: 'Knowledge Vault · Profile',
            value: ngoProfile.legalName,
          },
          {
            id: 'einStatus',
            label: 'EIN / Tax-Exempt Status',
            source: '501c3_Determination.pdf',
            value: `${ngoProfile.ein} · ${ngoProfile.taxStatus}`,
          },
          {
            id: 'ueiNumber',
            label: 'SAM.gov UEI Number',
            source: 'SAM.gov Registration',
            value: ngoProfile.ueiNumber,
          },
          {
            id: 'projectTitle',
            label: 'Project Title',
            source: 'AI Proposal Draft',
            value: proposal.title.slice(0, 100),
          },
          {
            id: 'requestedAmount',
            label: 'Requested Funding Amount',
            source: 'AI Budget Table',
            value: proposal.requestedAmount,
          },
          {
            id: 'budgetBreakdown',
            label: 'Budget Breakdown',
            source: 'AI Budget Table',
            value: budgetSummary,
          },
          {
            id: 'executiveSummary',
            label: `Executive Summary (${summaryWords}/200 words)`,
            source: 'AI Adapted · Word Limit Met',
            value: trimmedSummary,
          },
        ];

  const handleCopy = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(id);
      window.setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      onNotify('Copy unavailable in this browser context.', true);
    }
  };

  const handleLaunch = () => {
    const code = `GF-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
    setLaunchedCode(code);
    onConfirmLaunch(code);
    onNotify(`Payload injected into ${session.portalName} (Ref ${code}).`);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="prefill-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-on-surface/50 backdrop-blur-[2px] no-print"
    >
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-700 rounded-xl shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 py-4 bg-surface-container-low dark:bg-slate-800/80 border-b border-outline-variant dark:border-slate-700 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-primary-container text-on-primary flex items-center justify-center shrink-0">
              <ClipboardCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="prefill-modal-title"
                className="font-display text-[17px] font-semibold text-on-surface dark:text-white truncate"
              >
                Pre-Fill Target Portal — Officer Review Sheet
              </h2>
              <p className="text-[12px] text-on-surface-variant dark:text-slate-300 truncate font-mono">
                {session.formUrl}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            className="p-1.5 rounded-lg text-on-surface-variant hover:bg-surface-container dark:hover:bg-slate-700 hover:text-on-surface dark:hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Structured Payload */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {launchedCode && (
            <div className="rounded-xl border border-secondary/40 bg-secondary-container/40 dark:bg-emerald-950/70 p-4 flex items-center gap-3">
              <CheckCircle2 className="w-5 h-5 text-secondary dark:text-emerald-400 shrink-0" />
              <div>
                <p className="text-[14px] font-semibold text-on-secondary-fixed dark:text-emerald-100">
                  Structured Data Injected into {session.portalName}
                </p>
                <p className="text-[12px] font-mono text-on-secondary-fixed-variant dark:text-emerald-300 tabular-nums">
                  Confirmation Reference: {launchedCode}
                </p>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-on-surface-variant dark:text-slate-300">
            <span>
              Reviewing{' '}
              <strong className="text-on-surface dark:text-white">
                {structuredPayload.length} mapped fields
              </strong>{' '}
              ready for external portal injection
            </span>
            <span className="font-mono text-[12px] text-secondary dark:text-emerald-400 font-semibold tabular-nums">
              {summaryWords}/200 words compliance met
            </span>
          </div>

          <div className="divide-y divide-outline-variant/70 dark:divide-slate-800 border border-outline-variant dark:border-slate-700 rounded-xl overflow-hidden">
            {(structuredPayload || []).map((item) => (
              <div
                key={item.id}
                className="p-4 bg-surface-container-lowest dark:bg-slate-900 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
              >
                <div className="sm:w-52 shrink-0">
                  <p className="text-[13px] font-semibold text-on-surface dark:text-white">
                    {item.label}
                  </p>
                  <p className="text-[11px] text-on-surface-variant dark:text-slate-400">
                    {item.source}
                  </p>
                </div>
                <div className="flex-1 text-[13px] text-on-surface dark:text-slate-200 leading-relaxed break-words">
                  {item.value}
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(item.id, item.value)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-outline-variant dark:border-slate-700 text-[11px] font-medium text-on-surface-variant dark:text-slate-300 hover:text-on-surface dark:hover:text-white shrink-0 self-start"
                >
                  <Copy className="w-3 h-3" />
                  <span>{copiedKey === item.id ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            ))}
          </div>

          {/* Knowledge Vault Attachments Summary */}
          <div className="p-4 rounded-xl bg-surface-container-low/60 dark:bg-slate-800/50 border border-outline-variant dark:border-slate-700 space-y-2">
            <p className="text-[13px] font-semibold text-on-surface dark:text-white">
              Bundled Knowledge Vault Attachments ({session.attachments.length})
            </p>
            <div className="flex flex-wrap gap-2">
              {(session.attachments || []).map((fileName) => (
                <span
                  key={fileName}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-700 text-[12px] text-on-surface dark:text-slate-200"
                >
                  <FileText className="w-3.5 h-3.5 text-primary dark:text-indigo-300" />
                  <span>{fileName}</span>
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 bg-surface-container-low dark:bg-slate-800/80 border-t border-outline-variant dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenFullAutoFill();
            }}
            className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-primary dark:text-indigo-300 hover:underline"
          >
            <Globe className="w-4 h-4" />
            <span>Open Full Form Editor</span>
          </button>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-outline-variant dark:border-slate-600 text-[13px] font-medium text-on-surface dark:text-white hover:bg-surface-container dark:hover:bg-slate-700"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleLaunch}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-primary-container text-on-primary text-[13px] font-semibold hover:bg-primary shadow-sm transition-colors"
            >
              <ExternalLink className="w-4 h-4" />
              <span>Inject &amp; Launch Portal</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
