import React from 'react';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Database,
  FileText,
  Globe,
  Search,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import type {
  AppRoute,
  AutoFillSession,
  GrantOpportunity,
  GrantProposal,
  NgoProfile,
} from '../types';

interface DashboardViewProps {
  ngoProfile: NgoProfile;
  grants: GrantOpportunity[];
  activeProposal: GrantProposal;
  savedProposals: GrantProposal[];
  submissions: AutoFillSession[];
  onNavigate: (route: AppRoute) => void;
  onSelectGrantForGenerator: (grant: GrantOpportunity) => void;
  onLoadProposal: (proposal: GrantProposal) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  ngoProfile,
  grants,
  activeProposal,
  savedProposals,
  submissions,
  onNavigate,
  onSelectGrantForGenerator,
  onLoadProposal,
}) => {
  const { t } = useLanguage();
  const totalPipelineAmount = grants.reduce((sum, g) => sum + g.amount, 0);
  const avgMatch = Math.round(
    grants.reduce((sum, g) => sum + g.matchScore, 0) / Math.max(grants.length, 1),
  );

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-[28px] leading-[36px] font-semibold tracking-tight text-on-surface dark:text-white text-balance">
            {ngoProfile.legalName} {t('workspaceSuffix')}
          </h1>
          <p className="text-[14px] text-on-surface-variant dark:text-slate-300 mt-1">
            {ngoProfile.taxStatus} · {ngoProfile.ein} · {ngoProfile.ueiNumber}
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('matchmaker')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-900 text-on-surface dark:text-white text-[14px] font-medium hover:bg-surface-container-low dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Search className="w-4 h-4" />
            <span>{t('browseGrants')}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('generator')}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-primary-container text-on-primary text-[14px] font-semibold hover:bg-primary transition-colors shadow-sm whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-4 h-4" />
            <span>{t('openAiGenerator')}</span>
          </button>
        </div>
      </div>

      {/* 4-Column KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl p-5 flex items-center gap-4">
          <div className="w-11 h-11 rounded-xl bg-primary-fixed dark:bg-indigo-950 flex items-center justify-center shrink-0">
            <TrendingUp className="w-5 h-5 text-primary dark:text-indigo-300" />
          </div>
          <div>
            <p className="text-[12px] font-medium text-on-surface-variant dark:text-slate-400">
              {t('matchedPipeline')}
            </p>
            <p className="font-display text-[22px] font-semibold text-on-surface dark:text-white tabular-nums mt-0.5">
              ${(Number(totalPipelineAmount) || 0).toLocaleString()}
            </p>
          </div>
        </div>

        <div className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl p-5 flex items-center gap-4">
          <div className="w-11 h-11 rounded-xl bg-secondary-container/50 dark:bg-emerald-950 flex items-center justify-center shrink-0">
            <Search className="w-5 h-5 text-secondary dark:text-emerald-400" />
          </div>
          <div>
            <p className="text-[12px] font-medium text-on-surface-variant dark:text-slate-400">
              {t('averageFitScore')}
            </p>
            <p className="font-display text-[22px] font-semibold text-on-surface dark:text-white tabular-nums mt-0.5">
              {avgMatch}% ({grants.length})
            </p>
          </div>
        </div>

        <div className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl p-5 flex items-center gap-4">
          <div className="w-11 h-11 rounded-xl bg-primary-fixed dark:bg-indigo-950 flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5 text-primary dark:text-indigo-300" />
          </div>
          <div>
            <p className="text-[12px] font-medium text-on-surface-variant dark:text-slate-400">
              {t('savedDrafts')}
            </p>
            <p className="font-display text-[22px] font-semibold text-on-surface dark:text-white tabular-nums mt-0.5">
              {savedProposals.length} {t('proposalsCountLabel')}
            </p>
          </div>
        </div>

        <div className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl p-5 flex items-center gap-4">
          <div className="w-11 h-11 rounded-xl bg-secondary-container/50 dark:bg-emerald-950 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5 text-secondary dark:text-emerald-400" />
          </div>
          <div>
            <p className="text-[12px] font-medium text-on-surface-variant dark:text-slate-400">
              {t('portalSubmissions')}
            </p>
            <p className="font-display text-[22px] font-semibold text-on-surface dark:text-white tabular-nums mt-0.5">
              {submissions.length} {t('submittedCountLabel')}
            </p>
          </div>
        </div>
      </section>

      {/* Main 2-Column Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Priority Grant Deadlines Table */}
        <section className="lg:col-span-7 bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-outline-variant dark:border-slate-800 flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-[16px] font-semibold text-on-surface dark:text-white">
                {t('priorityGrantDeadlines')}
              </h2>
              <p className="text-[13px] text-on-surface-variant dark:text-slate-400">
                {t('topAiMatched')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('matchmaker')}
              className="text-[13px] font-semibold text-primary dark:text-indigo-300 hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <span>{t('viewAll')}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-container-low/70 dark:bg-slate-800/60 border-b border-outline-variant dark:border-slate-800 text-[12px] font-semibold text-on-surface-variant dark:text-slate-400">
                  <th className="py-2.5 px-6">{t('opportunity')}</th>
                  <th className="py-2.5 px-4">{t('deadline')}</th>
                  <th className="py-2.5 px-4 text-right">{t('amount')}</th>
                  <th className="py-2.5 px-4 text-right">{t('match')}</th>
                  <th className="py-2.5 px-6 text-right">{t('action')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/70 dark:divide-slate-800 text-[13px]">
                {grants.slice(0, 5).map((grant) => (
                  <tr
                    key={grant.id}
                    className="hover:bg-surface-container-low/40 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3.5 px-6">
                      <p className="font-medium text-on-surface dark:text-white">{grant.title}</p>
                      <p className="text-[12px] text-on-surface-variant dark:text-slate-400">
                        {grant.funder}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-on-surface-variant dark:text-slate-300 tabular-nums">
                      <div>{grant.deadline}</div>
                      <div className="text-[12px] text-outline dark:text-slate-400">
                        {grant.daysLeft}d
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-medium text-on-surface dark:text-white tabular-nums whitespace-nowrap">
                      ${(Number(grant.amount) || 0).toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-semibold text-secondary dark:text-emerald-400 tabular-nums whitespace-nowrap">
                      {grant.matchScore}%
                    </td>
                    <td className="py-3.5 px-6 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onSelectGrantForGenerator(grant)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary-fixed dark:bg-indigo-950 text-on-primary-fixed-variant dark:text-indigo-200 text-[12px] font-semibold hover:bg-primary-container hover:text-on-primary transition-colors"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{t('draftBtn')}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Right: Active Draft + Quick Tools */}
        <div className="lg:col-span-5 space-y-6">
          <section className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[12px] font-medium text-secondary dark:text-emerald-400">
                  {t('activeDraft')} · {activeProposal.confidenceScore}% {t('alignment')}
                </p>
                <h2 className="font-display text-[17px] font-semibold text-on-surface dark:text-white mt-1">
                  {activeProposal.title}
                </h2>
              </div>
              <span className="font-mono text-[14px] font-semibold text-primary dark:text-indigo-300 tabular-nums shrink-0">
                {activeProposal.requestedAmount}
              </span>
            </div>
            <p className="text-[13px] text-on-surface-variant dark:text-slate-300 line-clamp-3 leading-relaxed">
              {activeProposal.executiveSummary}
            </p>
            <div className="pt-2 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('generator')}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-primary-container text-on-primary text-[13px] font-semibold hover:bg-primary transition-colors whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4" />
                <span>{t('refineDraft')}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('autofill')}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-800 text-on-surface dark:text-white text-[13px] font-semibold hover:bg-surface-container-low dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
              >
                <Globe className="w-4 h-4 text-primary dark:text-indigo-300" />
                <span>{t('autoFillPortal')}</span>
              </button>
            </div>
          </section>

          <section className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-[16px] font-semibold text-on-surface dark:text-white">
                {t('savedProposalsAndSubmissions')}
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('database')}
                className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-primary dark:text-indigo-300 hover:underline"
              >
                <Database className="w-3.5 h-3.5" />
                <span>
                  {t('navDatabase')} ({ngoProfile.documents.length})
                </span>
              </button>
            </div>

            <div className="divide-y divide-outline-variant/60 dark:divide-slate-800">
              {savedProposals.slice(0, 3).map((prop) => (
                <div
                  key={prop.id}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium text-on-surface dark:text-white truncate">
                      {prop.title}
                    </p>
                    <p className="text-[12px] text-on-surface-variant dark:text-slate-400 tabular-nums">
                      {prop.requestedAmount} · {prop.wordCount} words · {prop.status}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onLoadProposal(prop)}
                    className="px-3 py-1.5 rounded-lg border border-outline-variant dark:border-slate-700 text-[12px] font-medium text-on-surface dark:text-white hover:bg-surface-container-low dark:hover:bg-slate-800 shrink-0"
                  >
                    {t('openBtn')}
                  </button>
                </div>
              ))}

              {(submissions || []).map((sub, idx) => (
                <div
                  key={`${sub.confirmationCode ?? idx}`}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium text-on-surface dark:text-white truncate">
                      {sub.portalName}
                    </p>
                    <p className="text-[12px] text-secondary dark:text-emerald-400 flex items-center gap-1.5 tabular-nums">
                      <CalendarClock className="w-3.5 h-3.5" />
                      <span>Ref {sub.confirmationCode}</span>
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
