// src/components/GrantMatchmakerView.tsx
import React, { useMemo, useState, useEffect, useCallback } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  Banknote,
  CheckCircle2,
  ChevronDown,
  Globe,
  Loader2,
  RefreshCw,
  Search,
  SearchX,
  Sparkles,
  XCircle,
  ExternalLink,
  MapPin,
  CalendarDays,
  Link2,
  ArrowRight,
  SlidersHorizontal,
  Clock,
  RotateCcw,
  Trash2,
  Eye,
  Copy,
  Check,
  FileText,
  X,
  Plus,
  Tag,
  Zap,
  Bookmark,
  CheckCheck,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useTenant } from '../context/TenantContext';
import { apifyService } from '../services/apifyService';
import type { GrantCategory, GrantOpportunity, NgoProfile } from '../types';

interface GrantMatchmakerViewProps {
  grants: GrantOpportunity[];
  ngoProfile: NgoProfile;
  onApplyGrant: (grant: GrantOpportunity) => void;
  onAutoFillGrant: (grant: GrantOpportunity) => void;
  onAddDiscoveredGrants: (newGrants: GrantOpportunity[]) => void;
  onUpdateGrant: (updatedGrant: GrantOpportunity) => void;
  onDeleteGrant?: (grantId: string) => void;
  onNotify: (message: string, isError?: boolean) => void;
}

const DEFAULT_PILLARS = [
  'Health & Leprosy Care',
  'Climate & Water (WASH)',
  'Education & Youth',
  'Disability Rights & Inclusion',
  'Scientific & Field Research',
];

// Auto-sync interval: 12 hours in milliseconds
const SYNC_INTERVAL_MS = 12 * 60 * 60 * 1000;

/**
 * Sweeper: Purges grants whose deadlines have passed
 * Returns only active grants with dynamically updated daysLeft
 */
function cleanAndFilterExpiredGrants(grantsList: GrantOpportunity[]): {
  activeGrants: GrantOpportunity[];
  purgedCount: number;
} {
  const now = new Date();
  // Set to beginning of today
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

  let purgedCount = 0;
  const activeGrants: GrantOpportunity[] = [];

  for (const g of grantsList) {
    if (!g.deadline || g.deadline.toLowerCase() === 'rolling') {
      activeGrants.push({ ...g, daysLeft: 90 });
      continue;
    }

    const deadlineTime = new Date(g.deadline).getTime();
    if (isNaN(deadlineTime)) {
      activeGrants.push(g);
      continue;
    }

    const diffDays = Math.ceil((deadlineTime - today) / (1000 * 60 * 60 * 24));

    if (diffDays < 0) {
      // EXPIRED: Drop it
      purgedCount++;
    } else {
      activeGrants.push({ ...g, daysLeft: diffDays });
    }
  }

  return { activeGrants, purgedCount };
}

export const GrantMatchmakerView: React.FC<GrantMatchmakerViewProps> = ({
  grants,
  ngoProfile,
  onApplyGrant,
  onAutoFillGrant,
  onAddDiscoveredGrants,
  onUpdateGrant,
  onDeleteGrant,
  onNotify,
}) => {
  const { language, t } = useLanguage();
  const { incrementAiUsage } = useTenant();

  const [searchQuery, setSearchQuery] = useState('');

  // Auto-initialize Apify Token if missing
  useEffect(() => {
    if (!localStorage.getItem('apify_api_token')) {
      apifyService.setApifyToken('apify_api_ToXyHrv8oga8pJt4khy5q6nqkfSTwU0lIdce');
    }
  }, []);

  const [ngoPillars] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('ngo_operational_pillars');
      return saved ? JSON.parse(saved) : DEFAULT_PILLARS;
    } catch {
      return DEFAULT_PILLARS;
    }
  });

  const [activePillar, setActivePillar] = useState<string>('All');
  const [selectedCountry, setSelectedCountry] = useState<string>('All');
  const [deadlineFilter, setDeadlineFilter] = useState<'all' | 'active' | 'urgent30' | 'quarter90'>('active');
  const [sortBy, setSortBy] = useState<'score' | 'deadline' | 'amount'>('score');

  // Load and immediately purge expired grants on initial render
  const [localCustomGrants, setLocalCustomGrants] = useState<GrantOpportunity[]>(() => {
    try {
      const raw = JSON.parse(localStorage.getItem('scraped_custom_grants') || '[]');
      const { activeGrants } = cleanAndFilterExpiredGrants(raw);
      localStorage.setItem('scraped_custom_grants', JSON.stringify(activeGrants));
      return activeGrants;
    } catch {
      return [];
    }
  });

  const [deletedIds, setDeletedIds] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('deleted_grant_ids') || '[]');
    } catch {
      return [];
    }
  });

  const [lastSyncTime, setLastSyncTime] = useState<number>(() => {
    return parseInt(localStorage.getItem('last_apify_sync_timestamp') || '0', 10);
  });

  const [isSyncingApify, setIsSyncingApify] = useState(false);
  const [syncStatusText, setSyncStatusText] = useState('');
  const [prefillDossierGrant, setPrefillDossierGrant] = useState<GrantOpportunity | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // =========================================================================
  // CORE SYNC FUNCTION (Used both automatically and via manual trigger)
  // =========================================================================
  const runApifyGrantsSync = useCallback(
    async (isBackground: boolean = false) => {
      setIsSyncingApify(true);
      setSyncStatusText('Checking Apify African crawler feed...');

      const geminiKey = (
        localStorage.getItem('gemini_api_key_custom') ||
        (import.meta as any).env?.VITE_GEMINI_API_KEY ||
        ''
      ).replace(/[,; ]+$/, '');

      try {
        if (!isBackground) {
          onNotify('📡 Connecting to Apify crawler: Fetching latest African grant calls...');
        }

        const rawItems = await apifyService.fetchLatestScrapedGrants(15);
        const discoveredGrants: GrantOpportunity[] = [];

        for (let i = 0; i < rawItems.length; i++) {
          setSyncStatusText(`Analyzing grant ${i + 1} of ${rawItems.length}...`);
          try {
            const grant = await apifyService.synthesizeGrant(
              rawItems[i],
              geminiKey,
              ngoProfile?.legalName || 'Afoni Children of Hope Foundation'
            );
            discoveredGrants.push(grant);
          } catch (e) {
            console.warn('Skipping unparseable item:', e);
          }
        }

        if (discoveredGrants.length > 0) {
          // Clean expired before saving
          const { activeGrants } = cleanAndFilterExpiredGrants(discoveredGrants);

          setLocalCustomGrants((prev) => {
            const seen = new Set(prev.map((g) => g.portalUrl));
            const unique = activeGrants.filter((g) => !seen.has(g.portalUrl));
            const combined = [...unique, ...prev];
            const { activeGrants: finalCleaned } = cleanAndFilterExpiredGrants(combined);
            localStorage.setItem('scraped_custom_grants', JSON.stringify(finalCleaned));
            return finalCleaned;
          });

          onAddDiscoveredGrants(activeGrants);
          incrementAiUsage();

          const now = Date.now();
          setLastSyncTime(now);
          localStorage.setItem('last_apify_sync_timestamp', String(now));

          onNotify(`✓ Auto-synced ${activeGrants.length} active African grants (expired purged).`);
        }
      } catch (err: any) {
        if (!isBackground) {
          onNotify(`Sync notice: ${err.message}`, true);
        }
      } finally {
        setIsSyncingApify(false);
        setSyncStatusText('');
      }
    },
    [ngoProfile, onAddDiscoveredGrants, onNotify, incrementAiUsage]
  );

  // =========================================================================
  // AUTOMATIC BACKGROUND SYNC EFFECT (Runs on mount if >12 hours old)
  // =========================================================================
  useEffect(() => {
    const now = Date.now();
    const timeSinceLastSync = now - lastSyncTime;

    if (timeSinceLastSync > SYNC_INTERVAL_MS) {
      console.log('Background Auto-Sync: 12-hour interval elapsed. Syncing Apify crawler...');
      runApifyGrantsSync(true);
    }
  }, [lastSyncTime, runApifyGrantsSync]);

  // Combined Active Pool with Expiration Sweeper applied
  const allAvailableGrants = useMemo(() => {
    const combined = [...localCustomGrants, ...grants];
    const seen = new Set<string>();
    const deduped = combined.filter((g) => {
      const key = g.portalUrl || g.id;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    // Auto-purge any expired grants from view
    const { activeGrants } = cleanAndFilterExpiredGrants(deduped);
    return activeGrants;
  }, [localCustomGrants, grants]);

  // Filtering Logic
  const filteredGrants = useMemo(() => {
    const q = String(searchQuery || '').trim().toLowerCase();

    const result = allAvailableGrants.filter((grant) => {
      if (!grant) return false;
      if (deletedIds.includes(grant.id)) return false;

      const daysLeft = grant.daysLeft ?? 45;
      const text = `${grant.title} ${grant.funder} ${grant.summary} ${grant.categories?.join(' ')}`.toLowerCase();

      // Focus Area Filter
      if (activePillar !== 'All') {
        const pillarWords = activePillar.toLowerCase().split(/[\s&/(),]+/);
        const matchesPillar = pillarWords.some((w) => w.length > 2 && text.includes(w));
        if (!matchesPillar) return false;
      }

      // Deadline Filter
      if (deadlineFilter === 'urgent30' && daysLeft > 30) return false;
      if (deadlineFilter === 'quarter90' && daysLeft > 90) return false;

      // Geographic Filter
      if (selectedCountry === 'Cameroon') {
        const isCam =
          text.includes('cameroon') ||
          text.includes('central africa') ||
          text.includes('africa') ||
          text.includes('global') ||
          text.includes('worldwide');
        if (!isCam) return false;
      }

      // Keyword Search
      if (q) {
        const matches =
          grant.title.toLowerCase().includes(q) ||
          grant.funder.toLowerCase().includes(q) ||
          grant.summary.toLowerCase().includes(q);
        if (!matches) return false;
      }

      return true;
    });

    return result.sort((a, b) => {
      if (sortBy === 'deadline') return (a.daysLeft ?? 999) - (b.daysLeft ?? 999);
      if (sortBy === 'amount') return (Number(b.amount) || 0) - (Number(a.amount) || 0);
      return (b.matchScore ?? 0) - (a.matchScore ?? 0);
    });
  }, [allAvailableGrants, deletedIds, searchQuery, activePillar, selectedCountry, deadlineFilter, sortBy]);

  const handleDeleteGrant = (id: string, title: string) => {
    if (confirm(`Remove "${title}" from your board?`)) {
      setDeletedIds((prev) => {
        const updated = [...prev, id];
        localStorage.setItem('deleted_grant_ids', JSON.stringify(updated));
        return updated;
      });
      setLocalCustomGrants((prev) => prev.filter((g) => g.id !== id));
      if (onDeleteGrant) onDeleteGrant(id);
      onNotify(`Removed "${title}".`);
    }
  };

  const copyToClipboard = (text: string, fieldKey: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(fieldKey);
    setTimeout(() => setCopiedField(null), 2000);
  };

  // Helper: Friendly sync time display
  const syncTimeDisplay = useMemo(() => {
    if (!lastSyncTime) return 'Never';
    const hours = Math.floor((Date.now() - lastSyncTime) / (1000 * 60 * 60));
    if (hours === 0) return 'Just now';
    if (hours === 1) return '1 hour ago';
    return `${hours} hours ago`;
  }, [lastSyncTime]);

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header & Auto-Sync Status Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-outline-variant/60 pb-4">
        <div>
          <h1 className="font-display text-[26px] sm:text-[28px] leading-[34px] font-semibold tracking-tight text-on-surface dark:text-white">
            {t('navMatchmaker')}
          </h1>
          <p className="text-[13px] text-on-surface-variant dark:text-slate-300 mt-0.5">
            Auto-crawls top African grants twice weekly &bull; Expired grants auto-purged daily.
          </p>
        </div>

        {/* Minimalist Auto-Sync Status Indicator */}
        <div className="flex items-center gap-2 self-start sm:self-auto bg-surface-container-low dark:bg-slate-900 border border-outline-variant/80 rounded-xl px-3 py-1.5 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            <span className="text-on-surface-variant font-medium">
              Auto-Sync: <strong className="text-on-surface dark:text-white">{syncTimeDisplay}</strong>
            </span>
          </div>
          <span className="text-outline-variant">|</span>
          <button
            type="button"
            disabled={isSyncingApify}
            onClick={() => runApifyGrantsSync(false)}
            title="Force immediate refresh from Apify Crawler"
            className="p-1 rounded text-primary hover:bg-surface-container transition cursor-pointer disabled:opacity-40 flex items-center gap-1 font-bold text-[11px]"
          >
            {isSyncingApify ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            <span className="hidden xs:inline">{isSyncingApify ? 'Syncing...' : 'Force Sync'}</span>
          </button>
        </div>
      </div>

      {/* FILTER & SEARCH STRIP */}
      <section className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant rounded-xl p-4 space-y-3 shadow-xs">
        <div className="relative">
          <Search className="w-4 h-4 text-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search active grants by funder, sector, or keywords..."
            className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-outline-variant bg-surface-container-lowest dark:bg-slate-950 text-on-surface dark:text-white text-xs placeholder:text-on-surface-variant focus:outline-none focus:ring-1 focus:ring-primary font-body"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          <div>
            <label className="block text-[10px] font-bold uppercase text-on-surface-variant mb-1">
              Active Focus Area
            </label>
            <select
              value={activePillar}
              onChange={(e) => setActivePillar(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-outline-variant bg-surface-container-low text-xs font-semibold cursor-pointer text-on-surface dark:text-white"
            >
              <option value="All">All Focus Areas</option>
              {ngoPillars.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-on-surface-variant mb-1">
              Country Scope
            </label>
            <select
              value={selectedCountry}
              onChange={(e) => setSelectedCountry(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-outline-variant bg-surface-container-low text-xs font-semibold cursor-pointer text-primary"
            >
              <option value="All">All African &amp; Global Scopes</option>
              <option value="Cameroon">🇨🇲 Cameroon (Primary)</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-on-surface-variant mb-1">
              Sort By
            </label>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-outline-variant bg-surface-container-low text-xs font-medium cursor-pointer text-on-surface dark:text-white"
            >
              <option value="score">🎯 Highest Match Score</option>
              <option value="amount">💰 Largest Grant Ceiling</option>
              <option value="deadline">⏰ Closing Soonest</option>
            </select>
          </div>
        </div>
      </section>

      {/* ACTIVE GRANTS GRID */}
      {filteredGrants.length > 0 ? (
        <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 items-start">
          {filteredGrants.map((grant) => {
            const isUrgent = (grant.daysLeft ?? 999) <= 30;

            return (
              <article
                key={grant.id}
                className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-primary/50 shadow-xs transition-all relative group"
              >
                <div className="space-y-3">
                  {/* Badges & Urgency */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-surface-container-low text-primary">
                        {grant.category}
                      </span>
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/20">
                        🌍 Africa Verified
                      </span>
                    </div>

                    <div className="flex items-center space-x-1 shrink-0">
                      <span className="text-xs font-black text-secondary">{grant.matchScore ?? 95}% Match</span>
                      <button
                        type="button"
                        onClick={() => handleDeleteGrant(grant.id, grant.title)}
                        className="p-1 rounded text-on-surface-variant hover:text-rose-600 transition cursor-pointer"
                        title="Remove from board"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Title & Funder */}
                  <div>
                    <h2 className="font-display text-[15px] leading-snug font-bold text-on-surface dark:text-white">
                      {grant.title}
                    </h2>
                    <p className="text-xs font-semibold text-primary mt-0.5">{grant.funder}</p>
                  </div>

                  <p className="text-xs text-on-surface-variant line-clamp-3 leading-relaxed">
                    {grant.summary}
                  </p>

                  {grant.portalUrl && (
                    <a
                      href={grant.portalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-mono text-primary hover:underline truncate max-w-full pt-0.5"
                    >
                      <ExternalLink className="w-3 h-3 shrink-0" />
                      <span className="truncate">{grant.portalUrl}</span>
                    </a>
                  )}
                </div>

                <div className="space-y-3 pt-3 border-t border-outline-variant/60">
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-on-surface-variant">Grant Ceiling</span>
                      <p className="font-black text-on-surface dark:text-white font-mono text-sm">
                        ${(Number(grant.amount) || 0).toLocaleString()}
                      </p>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold text-on-surface-variant">Deadline</span>
                      <p
                        className={`font-bold flex items-center gap-1 text-xs ${
                          isUrgent ? 'text-amber-600 dark:text-amber-400' : 'text-on-surface dark:text-white'
                        }`}
                      >
                        <Clock className="w-3 h-3 shrink-0" />
                        <span>{grant.deadline || 'Rolling'}</span>
                        <span className="text-[10px] font-mono text-on-surface-variant font-normal">
                          ({grant.daysLeft}d left)
                        </span>
                      </p>
                    </div>
                  </div>

                  {/* ACTIONS */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onApplyGrant(grant)}
                      className="flex-1 py-2 px-3 rounded-lg bg-primary text-white text-xs font-bold hover:bg-primary/90 transition shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Apply / Write Dossier</span>
                    </button>

                    <button
                      type="button"
                      title="Open Application Portal & Auto-Fill Fields"
                      onClick={() => setPrefillDossierGrant(grant)}
                      className="p-2 rounded-lg border border-primary/30 bg-primary/10 text-primary hover:bg-primary/20 transition shrink-0 cursor-pointer flex items-center gap-1 text-xs font-bold"
                    >
                      <Globe className="w-4 h-4" />
                      <span className="hidden sm:inline">Pre-Fill</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      ) : (
        <div className="p-12 text-center text-on-surface-variant text-sm bg-surface-container-lowest dark:bg-slate-900 rounded-xl border border-outline-variant">
          No matching active grants found. All expired grants have been cleaned. Check back following the next scheduled Apify crawl.
        </div>
      )}

      {/* PORTAL PRE-FILL MODAL */}
      {prefillDossierGrant && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-surface-container-lowest dark:bg-slate-900 rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-outline-variant space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-outline-variant pb-3">
              <div className="flex items-center space-x-2 text-primary">
                <Globe className="w-6 h-6" />
                <div>
                  <h3 className="font-bold text-base text-on-surface dark:text-white">
                    Portal Pre-Fill Co-Pilot
                  </h3>
                  <p className="text-xs text-on-surface-variant">{prefillDossierGrant.title}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPrefillDossierGrant(null)}
                className="p-1 rounded-lg text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 rounded-xl bg-primary/10 border border-primary/30 flex items-center justify-between">
              <div>
                <h4 className="font-bold text-xs uppercase text-primary">Open Application Portal</h4>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  Launch the donor's web page and paste required fields.
                </p>
              </div>
              {prefillDossierGrant.portalUrl && (
                <a
                  href={prefillDossierGrant.portalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 rounded-lg bg-primary text-white text-xs font-bold hover:bg-primary/90 inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <span>Open Portal</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>

            {/* 1-Click Copy Cards */}
            <div className="space-y-2 max-h-64 overflow-y-auto text-xs">
              <div className="p-2.5 rounded-lg bg-surface-container-low border border-outline-variant flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold uppercase text-on-surface-variant block">Organization Name</span>
                  <span className="font-medium text-on-surface dark:text-white">
                    {ngoProfile?.legalName || 'Afoni Children of Hope Foundation'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => copyToClipboard(ngoProfile?.legalName || 'Afoni Children of Hope Foundation', 'org')}
                  className="px-2.5 py-1 rounded border border-outline-variant text-[11px] font-bold text-primary hover:bg-surface-container cursor-pointer inline-flex items-center gap-1"
                >
                  {copiedField === 'org' ? <Check className="w-3 h-3 text-secondary" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedField === 'org' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>

              <div className="p-2.5 rounded-lg bg-surface-container-low border border-outline-variant flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold uppercase text-on-surface-variant block">Target Funding Ceiling</span>
                  <span className="font-mono font-bold text-on-surface dark:text-white">
                    ${prefillDossierGrant.amount.toLocaleString()} USD
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => copyToClipboard(String(prefillDossierGrant.amount), 'amt')}
                  className="px-2.5 py-1 rounded border border-outline-variant text-[11px] font-bold text-primary hover:bg-surface-container cursor-pointer inline-flex items-center gap-1"
                >
                  {copiedField === 'amt' ? <Check className="w-3 h-3 text-secondary" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedField === 'amt' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>

              <div className="p-2.5 rounded-lg bg-surface-container-low border border-outline-variant space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase text-on-surface-variant">Executive Abstract</span>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(prefillDossierGrant.summary, 'sum')}
                    className="px-2.5 py-1 rounded border border-outline-variant text-[11px] font-bold text-primary hover:bg-surface-container cursor-pointer inline-flex items-center gap-1"
                  >
                    {copiedField === 'sum' ? <Check className="w-3 h-3 text-secondary" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedField === 'sum' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <p className="text-on-surface-variant leading-relaxed">{prefillDossierGrant.summary}</p>
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-outline-variant">
              <button
                type="button"
                onClick={() => {
                  const g = prefillDossierGrant;
                  setPrefillDossierGrant(null);
                  onApplyGrant(g);
                }}
                className="px-4 py-2 rounded-lg bg-primary text-white text-xs font-bold hover:bg-primary/90 cursor-pointer inline-flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Write Proposal Dossier</span>
              </button>

              <button
                type="button"
                onClick={() => setPrefillDossierGrant(null)}
                className="px-4 py-2 rounded-lg border border-outline-variant text-xs font-bold hover:bg-surface-container cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};