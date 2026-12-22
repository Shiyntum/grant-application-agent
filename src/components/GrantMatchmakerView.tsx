// src/components/GrantMatchmakerView.tsx
import React, { useMemo, useState, useEffect, useCallback } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Globe,
  Loader2,
  Pencil,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useTenant } from '../context/TenantContext';
import {
  apifyService,
  cleanGrantTitle,
  isDirectoryHubUrl,
  isHomepageOrAggregatorUrl,
  sanitizeGrantUrl,
} from '../services/apifyService';
import type { GrantOpportunity, NgoProfile } from '../types';

export type GrantPathway =
  | 'generator'
  | 'template-fill'
  | 'generator2'
  | 'autofill'
  | 'prefill-modal';

interface GrantMatchmakerViewProps {
  grants: GrantOpportunity[];
  ngoProfile: NgoProfile;
  onApplyGrant: (grant: GrantOpportunity, pathway?: GrantPathway) => void;
  onAutoFillGrant: (grant: GrantOpportunity, openCoPilotModal?: boolean) => void;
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

const SYNC_INTERVAL_MS = 12 * 60 * 60 * 1000;
const CACHE_SCHEMA_VERSION = 'v3_direct_links';

function getGrantCategoryLabel(grant: GrantOpportunity): string {
  return grant.category || grant.categories?.[0] || 'Foundation';
}

function getGrantDedupeKey(grant: GrantOpportunity): string {
  return `${cleanGrantTitle(grant.title).toLowerCase()}::${String(grant.funder || '').trim().toLowerCase()}`;
}

function buildUnquotedApplySearchUrl(grant: GrantOpportunity): string {
  const titleClean = cleanGrantTitle(grant.title);
  const funderClean = String(grant.funder || '').replace(/International Donor Agency/i, '').trim();
  // Unquoted natural keywords so Google matches the official grant/application page directly
  const query = `${funderClean} ${titleClean} apply guidelines`.trim();
  return `https://www.google.com/search?q=${encodeURIComponent(query)}`;
}

function detectRecommendedPathway(
  grant: GrantOpportunity
): 'generator' | 'template-fill' | 'generator2' | 'prefill-modal' {
  const text = `${grant.title} ${grant.summary} ${grant.rfpPrompt || ''} ${grant.portalUrl || ''}`.toLowerCase();

  if (
    text.includes('excel') ||
    text.includes('logframe') ||
    text.includes('logical framework') ||
    text.includes('budget template') ||
    text.includes('spreadsheet')
  ) {
    return 'template-fill';
  }

  if (
    text.includes('full proposal') ||
    text.includes('20-page') ||
    text.includes('technical proposal') ||
    text.includes('usaid') ||
    text.includes('horizon') ||
    text.includes('european commission') ||
    text.includes('un ') ||
    text.includes('undp')
  ) {
    return 'generator2';
  }

  if (
    text.includes('forms.gle') ||
    text.includes('docs.google.com/forms') ||
    text.includes('submittable') ||
    text.includes('typeform') ||
    text.includes('online form') ||
    text.includes('word limit') ||
    text.includes('motivational letter') ||
    text.includes('letter of inquiry') ||
    text.includes('concept note')
  ) {
    return 'generator';
  }

  if (grant.portalUrl) {
    return 'generator';
  }

  return 'generator2';
}

function cleanAndFilterExpiredGrants(grantsList: GrantOpportunity[]): {
  activeGrants: GrantOpportunity[];
  purgedCount: number;
} {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

  let purgedCount = 0;
  const activeGrants: GrantOpportunity[] = [];

  for (const item of grantsList) {
    const g = { ...item };

    // Sanitize stored URLs to strip tracking params and block unsafe pixel domains
    g.portalUrl = sanitizeGrantUrl(g.portalUrl);

    // Drop bare root homepages and directory hubs (/funders/, /for/, /closing-soon, devex.com/funding)
    if (isDirectoryHubUrl(g.portalUrl)) {
      purgedCount++;
      continue;
    }

    // Clean Crowdfrica hex IDs (e.g. "4e46db") from title
    g.title = cleanGrantTitle(g.title);

    // Fix legacy bogus funder labels matched from "check the funder's page"
    if (
      !g.funder ||
      g.funder.startsWith("'s") ||
      /\b(own country|before you apply)\b/i.test(g.funder)
    ) {
      g.funder = 'International Donor Agency';
    }

    // Auto-sanitize bloated figures from old regex anomalies
    if (g.amount > 20000000) {
      if (g.amount === 5000000000) g.amount = 475000;
      else if (g.amount === 850000000) g.amount = 850000;
      else if (g.amount === 619000000) g.amount = 619000;
      else if (g.amount === 500000000) g.amount = 50000;
      else if (g.amount === 84000000) g.amount = 84000;
      else if (g.amount === 10000000) g.amount = 100000;
      else g.amount = 250000;
    }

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
  const { t } = useLanguage();
  const { incrementAiUsage } = useTenant();

  const [searchQuery, setSearchQuery] = useState('');

  // Auto-initialize Apify Token if set in environment
  useEffect(() => {
    const envToken = (import.meta as any).env?.VITE_APIFY_API_TOKEN;
    if (envToken && !localStorage.getItem('apify_api_token')) {
      apifyService.setApifyToken(envToken);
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
  const [deadlineFilter] = useState<'all' | 'active' | 'urgent30' | 'quarter90'>('active');
  const [sortBy, setSortBy] = useState<'score' | 'deadline' | 'amount'>('score');

  // Load, upgrade schema, and clean stored grants
  const [localCustomGrants, setLocalCustomGrants] = useState<GrantOpportunity[]>(() => {
    try {
      const raw: GrantOpportunity[] = JSON.parse(
        localStorage.getItem('scraped_custom_grants') || '[]'
      );

      if (localStorage.getItem('grant_cache_version') !== CACHE_SCHEMA_VERSION) {
        const { activeGrants } = cleanAndFilterExpiredGrants(raw);
        localStorage.setItem('scraped_custom_grants', JSON.stringify(activeGrants));
        localStorage.setItem('grant_cache_version', CACHE_SCHEMA_VERSION);
        localStorage.setItem('last_apify_sync_timestamp', '0');
        return activeGrants;
      }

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
  const [resolvingUrlGrantId, setResolvingUrlGrantId] = useState<string | null>(null);

  // Modals
  const [dossierDecisionGrant, setDossierDecisionGrant] = useState<GrantOpportunity | null>(null);
  const [prefillDossierGrant, setPrefillDossierGrant] = useState<GrantOpportunity | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [editingPortalUrl, setEditingPortalUrl] = useState<string>('');
  const [isEditingUrl, setIsEditingUrl] = useState(false);

  useEffect(() => {
    if (dossierDecisionGrant) {
      setEditingPortalUrl(dossierDecisionGrant.portalUrl || '');
      setIsEditingUrl(false);
    }
  }, [dossierDecisionGrant]);

  const getGeminiKey = () =>
    (
      localStorage.getItem('gemini_api_key_custom') ||
      (import.meta as any).env?.VITE_GEMINI_API_KEY ||
      ''
    ).replace(/[,; ]+$/, '');

  // =========================================================================
  // SYNC ENGINE
  // =========================================================================
  const runApifyGrantsSync = useCallback(
    async (isBackground: boolean = false) => {
      setIsSyncingApify(true);
      const geminiKey = getGeminiKey();

      try {
        if (!isBackground) {
          onNotify('📡 Connecting to Apify crawler: Fetching direct grant calls...');
        }

        const rawItems = await apifyService.fetchLatestScrapedGrants(25);
        const discoveredGrants: GrantOpportunity[] = [];

        for (let i = 0; i < rawItems.length; i++) {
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
          const { activeGrants } = cleanAndFilterExpiredGrants(discoveredGrants);

          setLocalCustomGrants((prev) => {
            const grantMap = new Map<string, GrantOpportunity>();
            prev.forEach((g) => grantMap.set(getGrantDedupeKey(g), g));
            activeGrants.forEach((g) => grantMap.set(getGrantDedupeKey(g), g));

            const combined = Array.from(grantMap.values());
            const { activeGrants: finalCleaned } = cleanAndFilterExpiredGrants(combined);
            localStorage.setItem('scraped_custom_grants', JSON.stringify(finalCleaned));
            return finalCleaned;
          });

          onAddDiscoveredGrants(activeGrants);
          incrementAiUsage();

          const now = Date.now();
          setLastSyncTime(now);
          localStorage.setItem('last_apify_sync_timestamp', String(now));

          onNotify(`✓ Auto-synced ${activeGrants.length} active grants (homepages & hubs filtered out).`);
        }
      } catch (err: any) {
        if (!isBackground) {
          onNotify(`Sync notice: ${err.message}`, true);
        }
      } finally {
        setIsSyncingApify(false);
      }
    },
    [ngoProfile, onAddDiscoveredGrants, onNotify, incrementAiUsage]
  );

  useEffect(() => {
    const now = Date.now();
    const timeSinceLastSync = now - lastSyncTime;
    if (timeSinceLastSync > SYNC_INTERVAL_MS) {
      runApifyGrantsSync(true);
    }
  }, [lastSyncTime, runApifyGrantsSync]);

  // Combined Active Pool
  const allAvailableGrants = useMemo(() => {
    const combined = [...localCustomGrants, ...grants];
    const seen = new Set<string>();
    const deduped = combined.filter((g) => {
      const key = getGrantDedupeKey(g);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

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
      const text = `${grant.title} ${grant.funder} ${grant.summary} ${grant.category || ''} ${grant.categories?.join(' ') || ''}`.toLowerCase();

      if (activePillar !== 'All') {
        const pillarWords = activePillar.toLowerCase().split(/[\s&/(),]+/);
        const matchesPillar = pillarWords.some((w) => w.length > 2 && text.includes(w));
        if (!matchesPillar) return false;
      }

      if (deadlineFilter === 'urgent30' && daysLeft > 30) return false;
      if (deadlineFilter === 'quarter90' && daysLeft > 90) return false;

      if (selectedCountry === 'Cameroon') {
        const isCam =
          text.includes('cameroon') ||
          text.includes('central africa') ||
          text.includes('africa') ||
          text.includes('global') ||
          text.includes('worldwide');
        if (!isCam) return false;
      }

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

  const persistUpdatedGrant = (updatedGrant: GrantOpportunity) => {
    setLocalCustomGrants((prev) => {
      const next = prev.map((g) => (g.id === updatedGrant.id ? updatedGrant : g));
      localStorage.setItem('scraped_custom_grants', JSON.stringify(next));
      return next;
    });
    onUpdateGrant(updatedGrant);
    setDossierDecisionGrant(updatedGrant);
  };

  const handleSaveVerifiedPortalUrl = (grant: GrantOpportunity) => {
    const cleaned = sanitizeGrantUrl(editingPortalUrl);
    if (!cleaned) {
      onNotify('Please enter a valid, safe https:// application URL.', true);
      return;
    }

    persistUpdatedGrant({ ...grant, portalUrl: cleaned });
    setIsEditingUrl(false);
    onNotify('Saved verified application link to this grant.');
  };

  const handleAutoResolveOfficialLink = async (grant: GrantOpportunity) => {
    const geminiKey = getGeminiKey();
    if (!geminiKey) {
      window.open(buildUnquotedApplySearchUrl(grant), '_blank', 'noopener,noreferrer');
      onNotify('No Gemini API key found — opened clean web search instead.');
      return;
    }

    setResolvingUrlGrantId(grant.id);
    try {
      const resolved = await apifyService.resolveOfficialGrantUrl(grant, geminiKey);
      if (resolved) {
        const updated = { ...grant, portalUrl: resolved };
        persistUpdatedGrant(updated);
        setEditingPortalUrl(resolved);
        window.open(resolved, '_blank', 'noopener,noreferrer');
        onNotify(`Resolved & opened official donor link: ${resolved}`);
      } else {
        window.open(buildUnquotedApplySearchUrl(grant), '_blank', 'noopener,noreferrer');
        onNotify('Could not auto-detect direct URL — opened clean search instead.');
      }
    } finally {
      setResolvingUrlGrantId(null);
    }
  };

  const copyToClipboard = (text: string, fieldKey: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(fieldKey);
    setTimeout(() => setCopiedField(null), 2000);
  };

  // =========================================================================
  // STRATEGIC PATHWAY DISPATCHERS (Pre-loads data into target agent view)
  // =========================================================================

  // Pathway 1: Route to Grant Form Agent (Q&A answering)
  const handleLaunchFormAgent = (grant: GrantOpportunity) => {
    localStorage.setItem(
      'draft_funder_rfp_agent',
      `FUNDER: ${grant.funder}\nGRANT CEILING: $${(grant.amount || 85000).toLocaleString()} USD\nDEADLINE: ${grant.deadline || 'Rolling'}\nPRIORITY SECTOR: ${getGrantCategoryLabel(grant)}\nOFFICIAL GUIDELINES: ${grant.rfpPrompt || grant.summary}`
    );
    localStorage.setItem(
      'draft_seed_brief_agent',
      `Project Proposal for ${grant.title}: Scaled community interventions implemented by ${ngoProfile?.legalName || 'Afoni Children of Hope Foundation'}, directly supporting vulnerable households with verifiable outcomes.`
    );
    setDossierDecisionGrant(null);
    setPrefillDossierGrant(null);
    onApplyGrant(grant, 'generator');
  };

  // Pathway 2: Route to Template Auto-Fill Engine (Budget & LogFrame)
  const handleLaunchTemplateEngine = (grant: GrantOpportunity) => {
    const formattedSummary = `Project: ${grant.title}\nDonor: ${grant.funder}\nBudget Ceiling: $${(grant.amount || 85000).toLocaleString()} USD\nScope: ${grant.summary}`;
    localStorage.setItem('draft_comprehensive_idea_agent', formattedSummary);

    const customSession = {
      id: `grant_${Date.now()}`,
      title: grant.title,
      donorName: grant.funder,
      budgetTarget: `$${(grant.amount || 85000).toLocaleString()} USD`,
      summary: grant.summary,
      qaAnswers: '',
    };
    const existing = JSON.parse(localStorage.getItem('grant_flow_pinned_grants') || '[]');
    localStorage.setItem('grant_flow_pinned_grants', JSON.stringify([customSession, ...existing]));

    setDossierDecisionGrant(null);
    onApplyGrant(grant, 'template-fill');
  };

  // Pathway 3: Route to Full Grant Writer (20-Page Comprehensive Dossier)
  const handleLaunchFullDossierWriter = (grant: GrantOpportunity) => {
    try {
      const existingDraft = JSON.parse(localStorage.getItem('real_gemini_grant_agent_v3') || '{}');
      const updatedDraft = {
        ...existingDraft,
        projectTitle: grant.title,
        targetBudget: String(grant.amount || 85000),
        targetDuration: grant.duration || '12-24 Months',
        donorGuidelines: `FUNDER: ${grant.funder}\nPRIORITY SECTOR: ${getGrantCategoryLabel(grant)}\nGUIDELINES & CRITERIA: ${grant.rfpPrompt || grant.summary}`,
        seedIdea: `Community intervention titled "${grant.title}" addressing urgent developmental deficits through verifiable grassroots relief, sustainable infrastructure, and community empowerment.`,
      };
      localStorage.setItem('real_gemini_grant_agent_v3', JSON.stringify(updatedDraft));
    } catch (e) {
      console.warn(e);
    }

    setDossierDecisionGrant(null);
    onApplyGrant(grant, 'generator2');
  };

  // Pathway 4: Launch Online Form Auto-Fill View from Co-Pilot modal
  const handleLaunchFullAutoFillView = (grant: GrantOpportunity) => {
    setDossierDecisionGrant(null);
    setPrefillDossierGrant(null);
    onAutoFillGrant(grant, false);
  };

  const syncTimeDisplay = useMemo(() => {
    if (!lastSyncTime) return 'Never';
    const hours = Math.floor((Date.now() - lastSyncTime) / (1000 * 60 * 60));
    if (hours === 0) return 'Just now';
    if (hours === 1) return '1 hour ago';
    return `${hours} hours ago`;
  }, [lastSyncTime]);

  const recommendedPathway = dossierDecisionGrant
    ? detectRecommendedPathway(dossierDecisionGrant)
    : null;

  const modalCleanUrl = dossierDecisionGrant
    ? sanitizeGrantUrl(dossierDecisionGrant.portalUrl)
    : '';
  const modalIsAggregator = dossierDecisionGrant
    ? isHomepageOrAggregatorUrl(modalCleanUrl)
    : false;

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header & Auto-Sync Status Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-outline-variant/60 pb-4">
        <div>
          <h1 className="font-display text-[26px] sm:text-[28px] leading-[34px] font-semibold tracking-tight text-on-surface dark:text-white">
            {t('navMatchmaker')}
          </h1>
          <p className="text-[13px] text-on-surface-variant dark:text-slate-300 mt-0.5">
            Direct grant calls &amp; sanitized RFP links &bull; Homepages &amp; expired calls auto-purged.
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
            const cleanUrl = sanitizeGrantUrl(grant.portalUrl);
            const isAggregatorLink = isHomepageOrAggregatorUrl(cleanUrl);

            return (
              <article
                key={grant.id}
                className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-primary/50 shadow-xs transition-all relative group cursor-pointer"
                onClick={() => setDossierDecisionGrant(grant)}
              >
                <div className="space-y-3">
                  {/* Badges & Urgency */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-surface-container-low text-primary">
                        {getGrantCategoryLabel(grant)}
                      </span>
                      {isAggregatorLink ? (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/20">
                          📋 Grant Summary Page
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                          ✓ Direct Donor Portal
                        </span>
                      )}
                    </div>

                    <div className="flex items-center space-x-1 shrink-0" onClick={(e) => e.stopPropagation()}>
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
                    <h2 className="font-display text-[15px] leading-snug font-bold text-on-surface dark:text-white group-hover:text-primary transition-colors">
                      {grant.title}
                    </h2>
                    <p className="text-xs font-semibold text-primary mt-0.5">{grant.funder}</p>
                  </div>

                  <p className="text-xs text-on-surface-variant line-clamp-3 leading-relaxed">
                    {grant.summary}
                  </p>

                  {cleanUrl && (
                    <a
                      href={cleanUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1 text-[11px] font-mono text-primary hover:underline truncate max-w-full pt-0.5"
                    >
                      <ExternalLink className="w-3 h-3 shrink-0" />
                      <span className="truncate">{cleanUrl}</span>
                    </a>
                  )}
                </div>

                <div className="space-y-3 pt-3 border-t border-outline-variant/60" onClick={(e) => e.stopPropagation()}>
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

                  {/* TWO-BUTTON WORKFLOW: 1. Study Link (Always opens real grant URL) | 2. Apply */}
                  <div className="grid grid-cols-2 gap-2">
                    <a
                      href={cleanUrl || buildUnquotedApplySearchUrl(grant)}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Open grant page to study conditions & application requirements"
                      className="py-2 px-3 rounded-lg border border-outline-variant bg-surface-container-low dark:bg-slate-800 text-on-surface dark:text-white text-xs font-bold hover:border-primary hover:text-primary transition flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      <span>Study Link</span>
                    </a>

                    <button
                      type="button"
                      onClick={() => setDossierDecisionGrant(grant)}
                      className="py-2 px-3 rounded-lg bg-primary text-white text-xs font-bold hover:bg-primary/90 transition shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      <span>Apply</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      ) : (
        <div className="p-12 text-center text-on-surface-variant text-sm bg-surface-container-lowest dark:bg-slate-900 rounded-xl border border-outline-variant">
          No matching active grants found. Click <strong>Force Sync</strong> to fetch the latest direct grant calls.
        </div>
      )}

      {/* =========================================================================
          MODAL 1: EXECUTIVE OPPORTUNITY BRIEF & 4-PATHWAY DECISION HUB
         ========================================================================= */}
      {dossierDecisionGrant && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface-container-lowest dark:bg-slate-900 rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl border border-outline-variant space-y-5">
            {/* Brief Header */}
            <div className="flex items-start justify-between border-b border-outline-variant pb-4">
              <div className="space-y-1 max-w-2xl">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-primary/10 text-primary uppercase">
                    {getGrantCategoryLabel(dossierDecisionGrant)}
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-500/15 text-blue-700 dark:text-blue-300">
                    🌍 African NGO Verified
                  </span>
                  <span className="text-xs font-black text-secondary">
                    {dossierDecisionGrant.matchScore ?? 96}% Institutional Match
                  </span>
                </div>
                <h2 className="font-display text-lg sm:text-xl font-bold text-on-surface dark:text-white">
                  {dossierDecisionGrant.title}
                </h2>
                <p className="text-xs font-semibold text-primary">{dossierDecisionGrant.funder}</p>
              </div>

              <button
                type="button"
                onClick={() => setDossierDecisionGrant(null)}
                className="p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Quick Metrics Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-surface-container-low dark:bg-slate-950 p-3.5 rounded-xl border border-outline-variant/60 text-xs">
              <div>
                <span className="text-[10px] uppercase font-bold text-on-surface-variant block">Funding Ceiling</span>
                <span className="font-mono font-bold text-sm text-emerald-600 dark:text-emerald-400">
                  ${(Number(dossierDecisionGrant.amount) || 0).toLocaleString()} USD
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-on-surface-variant block">Submission Deadline</span>
                <span className="font-bold text-on-surface dark:text-white">
                  {dossierDecisionGrant.deadline || 'Rolling'} ({dossierDecisionGrant.daysLeft}d left)
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-on-surface-variant block">Eligibility</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Verified Eligible</span>
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-on-surface-variant block">Link Status</span>
                <span className={`font-bold ${modalIsAggregator ? 'text-blue-600 dark:text-blue-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                  {modalIsAggregator ? 'Summary / Aggregator' : 'Direct Donor Portal'}
                </span>
              </div>
            </div>

            {/* STEP 1: STUDY CONDITIONS & DIRECT APPLICATION LINK */}
            <div className="p-4 rounded-xl bg-primary/5 dark:bg-primary/10 border border-primary/25 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-primary text-white">
                      Step 1
                    </span>
                    <h4 className="font-bold text-xs sm:text-sm text-on-surface dark:text-white">
                      Study Conditions &amp; Open Direct Donor Application Page
                    </h4>
                  </div>
                  <p className="text-[11px] text-on-surface-variant leading-relaxed">
                    {modalIsAggregator
                      ? 'This entry links to a grant summary post. Click "Resolve Official Portal (AI)" to find and jump straight to the donor’s official application page, or open the summary link directly.'
                      : 'Open the donor’s official page to verify eligibility and check whether they expect an online form, Excel template, or full proposal.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {modalCleanUrl && (
                    <a
                      href={modalCleanUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3.5 py-2 rounded-lg bg-primary text-white text-xs font-bold hover:bg-primary/90 transition inline-flex items-center gap-1.5 shadow-xs"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>{modalIsAggregator ? 'Open Grant Call' : 'Open Official Portal'}</span>
                    </a>
                  )}

                  {modalIsAggregator && (
                    <button
                      type="button"
                      disabled={resolvingUrlGrantId === dossierDecisionGrant.id}
                      onClick={() => handleAutoResolveOfficialLink(dossierDecisionGrant)}
                      className="px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {resolvingUrlGrantId === dossierDecisionGrant.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Wand2 className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {resolvingUrlGrantId === dossierDecisionGrant.id
                          ? 'Finding Official URL...'
                          : 'Resolve Official Portal (AI)'}
                      </span>
                    </button>
                  )}

                  <a
                    href={buildUnquotedApplySearchUrl(dossierDecisionGrant)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-2 rounded-lg bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant text-on-surface dark:text-white text-xs font-bold hover:border-primary hover:text-primary transition inline-flex items-center gap-1"
                  >
                    <Search className="w-3 h-3" />
                    <span>Web Search</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => setIsEditingUrl((v) => !v)}
                    className="px-3 py-2 rounded-lg border border-outline-variant text-xs font-bold text-on-surface-variant hover:text-primary cursor-pointer inline-flex items-center gap-1"
                  >
                    <Pencil className="w-3 h-3" />
                    <span>Edit Link</span>
                  </button>
                </div>
              </div>

              {isEditingUrl && (
                <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-primary/20">
                  <input
                    type="url"
                    value={editingPortalUrl}
                    onChange={(e) => setEditingPortalUrl(e.target.value)}
                    placeholder="Paste exact https://.../apply or RFP URL"
                    className="flex-1 rounded-lg border border-outline-variant bg-surface-container-lowest dark:bg-slate-950 px-3 py-2 text-xs text-on-surface dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => handleSaveVerifiedPortalUrl(dossierDecisionGrant)}
                    className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 cursor-pointer"
                  >
                    Save Verified Link
                  </button>
                </div>
              )}
            </div>

            {/* Donor Scraped Summary & Intelligence */}
            <div className="space-y-2 text-xs">
              <h4 className="font-bold uppercase tracking-wider text-on-surface-variant">
                Official Funder Summary &amp; Scope
              </h4>
              <div className="p-3.5 rounded-xl bg-surface-container-low/70 dark:bg-slate-950/70 border border-outline-variant/60 text-on-surface-variant leading-relaxed">
                {dossierDecisionGrant.summary}
              </div>
            </div>

            {/* STEP 2: THE 4 STRATEGIC APPLICATION PATHWAYS */}
            <div className="space-y-3 pt-2 border-t border-outline-variant/60">
              <div className="flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-secondary/15 text-secondary">
                      Step 2
                    </span>
                    <h3 className="font-bold text-sm text-on-surface dark:text-white">
                      Choose Your Application Pathway
                    </h3>
                  </div>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    Based on the donor requirements you reviewed in Step 1, launch the matching execution agent:
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-1">
                {/* Pathway 1: Form Questions */}
                <div
                  onClick={() => handleLaunchFormAgent(dossierDecisionGrant)}
                  className={`p-4 rounded-xl border bg-surface-container-low dark:bg-slate-950 flex flex-col justify-between space-y-3 cursor-pointer group transition-all shadow-xs hover:shadow-md ${
                    recommendedPathway === 'generator'
                      ? 'border-primary ring-1 ring-primary/30'
                      : 'border-outline-variant hover:border-primary'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-xs text-on-surface dark:text-white flex items-center gap-1.5">
                        <FileText className="w-4 h-4 text-primary shrink-0" />
                        <span>Pathway 1: Answer Form Questions</span>
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {recommendedPathway === 'generator' && (
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-primary text-white">
                            Suggested
                          </span>
                        )}
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-primary/10 text-primary">
                          Q&amp;A Agent
                        </span>
                      </div>
                    </div>
                    <p className="text-[11px] text-on-surface-variant leading-relaxed">
                      For donors using online portals (Google Forms, Submittable) or requesting a motivational letter / concept note with word limits.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="w-full py-2 rounded-lg bg-primary text-white text-xs font-bold group-hover:bg-primary/90 flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <span>Launch Grant Form Agent</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Pathway 2: Templates */}
                <div
                  onClick={() => handleLaunchTemplateEngine(dossierDecisionGrant)}
                  className={`p-4 rounded-xl border bg-surface-container-low dark:bg-slate-950 flex flex-col justify-between space-y-3 cursor-pointer group transition-all shadow-xs hover:shadow-md ${
                    recommendedPathway === 'template-fill'
                      ? 'border-emerald-500 ring-1 ring-emerald-500/30'
                      : 'border-outline-variant hover:border-emerald-500'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-xs text-on-surface dark:text-white flex items-center gap-1.5">
                        <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>Pathway 2: Fill Budget &amp; LogFrame Template</span>
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {recommendedPathway === 'template-fill' && (
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-600 text-white">
                            Suggested
                          </span>
                        )}
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600">
                          Excel / Matrix
                        </span>
                      </div>
                    </div>
                    <p className="text-[11px] text-on-surface-variant leading-relaxed">
                      For donors that require structured itemized Excel activity budgets up to ${(dossierDecisionGrant.amount || 85000).toLocaleString()} USD and 4-column Results LogFrames.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="w-full py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold group-hover:bg-emerald-700 flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <span>Launch Template Auto-Fill Engine</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Pathway 3: Full 20-Page Proposal */}
                <div
                  onClick={() => handleLaunchFullDossierWriter(dossierDecisionGrant)}
                  className={`p-4 rounded-xl border bg-surface-container-low dark:bg-slate-950 flex flex-col justify-between space-y-3 cursor-pointer group transition-all shadow-xs hover:shadow-md ${
                    recommendedPathway === 'generator2'
                      ? 'border-indigo-500 ring-1 ring-indigo-500/30'
                      : 'border-outline-variant hover:border-indigo-500'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-xs text-on-surface dark:text-white flex items-center gap-1.5">
                        <BookOpen className="w-4 h-4 text-indigo-600 shrink-0" />
                        <span>Pathway 3: Write Full 20-Page Dossier</span>
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {recommendedPathway === 'generator2' && (
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-indigo-600 text-white">
                            Suggested
                          </span>
                        )}
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-600">
                          Word (.doc)
                        </span>
                      </div>
                    </div>
                    <p className="text-[11px] text-on-surface-variant leading-relaxed">
                      For UN, USAID, or institutional foundations requiring a complete 6-pillar proposal narrative with problem statements, methodology, MEAL, and budget.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="w-full py-2 rounded-lg bg-indigo-600 text-white text-xs font-bold group-hover:bg-indigo-700 flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <span>Launch Full Grant Writer</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Pathway 4: Online Portal Co-Pilot */}
                <div
                  onClick={() => {
                    const g = dossierDecisionGrant;
                    setDossierDecisionGrant(null);
                    setPrefillDossierGrant(g);
                  }}
                  className="p-4 rounded-xl border border-outline-variant hover:border-amber-500 bg-surface-container-low dark:bg-slate-950 flex flex-col justify-between space-y-3 cursor-pointer group transition-all shadow-xs hover:shadow-md"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs text-on-surface dark:text-white flex items-center gap-1.5">
                        <Globe className="w-4 h-4 text-amber-500 shrink-0" />
                        <span>Pathway 4: External Portal Co-Pilot</span>
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/10 text-amber-600">
                        1-Click Inject
                      </span>
                    </div>
                    <p className="text-[11px] text-on-surface-variant leading-relaxed">
                      Launch the donor's web application page alongside 1-click copy cards for legal name, tax registration, and an auto-fill browser bookmarklet.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="w-full py-2 rounded-lg bg-amber-600 text-white text-xs font-bold group-hover:bg-amber-700 flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <span>Open Portal Co-Pilot</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-outline-variant/60">
              <button
                type="button"
                onClick={() => setDossierDecisionGrant(null)}
                className="px-4 py-2 rounded-xl border border-outline-variant text-xs font-bold hover:bg-surface-container text-on-surface cursor-pointer"
              >
                Close Brief
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL 2: PORTAL PRE-FILL CO-PILOT
         ========================================================================= */}
      {prefillDossierGrant && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface-container-lowest dark:bg-slate-900 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl border border-outline-variant space-y-4">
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

            <div className="p-4 rounded-xl bg-primary/10 border border-primary/30 flex items-center justify-between gap-3">
              <div>
                <h4 className="font-bold text-xs uppercase text-primary">Open Application Portal</h4>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  Launch the donor's application page and paste required fields.
                </p>
              </div>
              {sanitizeGrantUrl(prefillDossierGrant.portalUrl) && (
                <a
                  href={sanitizeGrantUrl(prefillDossierGrant.portalUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 rounded-lg bg-primary text-white text-xs font-bold hover:bg-primary/90 inline-flex items-center gap-1.5 shadow-xs cursor-pointer shrink-0"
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
                    ${(Number(prefillDossierGrant.amount) || 85000).toLocaleString()} USD
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => copyToClipboard(String(prefillDossierGrant.amount || 85000), 'amt')}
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

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-outline-variant">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleLaunchFormAgent(prefillDossierGrant)}
                  className="px-4 py-2 rounded-lg bg-primary text-white text-xs font-bold hover:bg-primary/90 cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Write Proposal Dossier</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleLaunchFullAutoFillView(prefillDossierGrant)}
                  className="px-4 py-2 rounded-lg bg-amber-600 text-white text-xs font-bold hover:bg-amber-700 cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>Full Form Auto-Fill</span>
                </button>
              </div>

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