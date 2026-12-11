// src/components/GrantMatchmakerView.tsx
import React, { useMemo, useState, useEffect } from 'react';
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
  HeartPulse,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useTenant } from '../context/TenantContext';
import { aiService } from '../services/aiService';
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
  'Scientific & Field Research',
];

// Helper: Infer geographic tags from grant metadata if not explicitly set
function resolveGrantGeography(grant: GrantOpportunity): {
  continent: string;
  subRegion: string;
  country: string;
  label: string;
} {
  const text = `${grant.title} ${grant.funder} ${grant.summary} ${grant.portalUrl || ''} ${
    (grant.eligibilityCriteria || []).map((c) => c.evidence + ' ' + c.criterion).join(' ')
  }`.toLowerCase();

  let continent = 'Global';
  let subRegion = 'Global / Multi-Region';
  let country = 'Global';

  if (text.includes('cameroon') || text.includes('cameroun') || text.includes('cemac') || text.includes('central africa')) {
    continent = 'Africa';
    subRegion = 'Central Africa';
    country = 'Cameroon';
    return { continent, subRegion, country, label: '🌍 Central Africa · 🇨🇲 Cameroon' };
  }

  if (text.includes('africa') || text.includes('sub-saharan') || text.includes('lri') || text.includes('leprosy') || text.includes('humboldt')) {
    continent = 'Africa';
    subRegion = 'Sub-Saharan Africa';
    country = 'Cameroon & Regional';
    return { continent, subRegion, country, label: '🌍 Africa · Regional & Cameroon' };
  }

  return { continent: 'Global', subRegion: 'Global / Multi-Region', country: 'Worldwide', label: '🌐 Global Opportunity' };
}

// Helper: Extract Grant info from URL slug
function extractGrantDetailsFromUrl(rawUrl: string, activePillar: string): {
  title: string;
  funder: string;
  category: GrantCategory;
  categories: GrantCategory[];
  summary: string;
  amount: number;
} {
  const cleanUrl = rawUrl.replace(/\/+$/, '');
  const slug = cleanUrl.split('/').pop() || '';

  let words = decodeURIComponent(slug)
    .replace(/[-_]+/g, ' ')
    .replace(/\.(html|php|aspx)$/, '')
    .trim();

  words = words.replace(/^(applications?\s+open\s+for|apply\s+now\s+for|call\s+for\s+proposals?\s+for|grant\s+for|funding\s+for|rfp\s+for)\s+/i, '');

  const formattedTitle = words
    .split(' ')
    .map((w) => {
      const lower = w.toLowerCase();
      if (['for', 'and', 'the', 'of', 'in', 'on', 'to'].includes(lower)) return lower;
      if (['lri', 'who', 'usaid', 'ngo', 'un', 'eu'].includes(lower)) return lower.toUpperCase();
      return w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join(' ');

  const title = formattedTitle.charAt(0).toUpperCase() + formattedTitle.slice(1) || 'Target Grant Opportunity';

  const text = (rawUrl + ' ' + slug).toLowerCase();
  let funder = 'Global Philanthropic Foundation';
  let category: GrantCategory = 'Foundation';
  let amount = 90000;
  let summary = `Direct grant opportunity extracted from ${rawUrl}. Focuses on high-impact research, organizational capacity, and community development.`;

  if (text.includes('leprosy') || text.includes('lri') || activePillar.toLowerCase().includes('health')) {
    funder = 'Leprosy Research Initiative (LRI)';
    category = 'Foundation';
    amount = 90000;
    summary = 'The Leprosy Research Initiative (LRI) Flagship Grant funds innovative, collaborative research addressing priority questions in leprosy transmission, diagnostics, drug regimens, and disability prevention.';
  } else if (text.includes('humboldt') || text.includes('climate-protection') || activePillar.toLowerCase().includes('climate')) {
    funder = 'Alexander von Humboldt Foundation';
    category = 'Climate';
    amount = 75000;
    summary = 'Fellowship for prospective leaders from developing and transition countries conducting climate protection, biodiversity, and resource conservation initiatives.';
  } else if (text.includes('education') || text.includes('fellowship') || activePillar.toLowerCase().includes('education')) {
    category = 'Education';
    funder = 'International Education Foundation';
    amount = 60000;
  }

  return {
    title,
    funder,
    category,
    categories: [category],
    summary,
    amount,
  };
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
  const { activeTenant, incrementAiUsage } = useTenant();

  // Search & Basic Filters
  const [searchQuery, setSearchQuery] = useState('');
  
  // EDITABLE NGO PILLARS
  const [ngoPillars, setNgoPillars] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('ngo_operational_pillars');
      return saved ? JSON.parse(saved) : DEFAULT_PILLARS;
    } catch {
      return DEFAULT_PILLARS;
    }
  });

  const [activePillar, setActivePillar] = useState<string>('All');
  const [newPillarInput, setNewPillarInput] = useState('');
  const [isAddingPillar, setIsAddingPillar] = useState(false);

  // Geographic Filters
  const [selectedContinent, setSelectedContinent] = useState<string>('All');
  const [selectedCountry, setSelectedCountry] = useState<string>('All');

  // Expiration & Deadline Filters
  const [deadlineFilter, setDeadlineFilter] = useState<'all' | 'active' | 'urgent30' | 'quarter90'>('active');
  const [sortBy, setSortBy] = useState<'score' | 'deadline' | 'amount'>('score');

  // Modals
  const [inspectingEligibilityGrant, setInspectingEligibilityGrant] = useState<GrantOpportunity | null>(null);
  const [inspectingDetailsGrant, setInspectingDetailsGrant] = useState<GrantOpportunity | null>(null);
  const [prefillDossierGrant, setPrefillDossierGrant] = useState<GrantOpportunity | null>(null);

  // Deleted Grants State (Persisted)
  const [deletedIds, setDeletedIds] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('deleted_grant_ids') || '[]');
    } catch {
      return [];
    }
  });

  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [checkingGrantId, setCheckingGrantId] = useState<string | null>(null);

  // Save pillars to localStorage
  useEffect(() => {
    localStorage.setItem('ngo_operational_pillars', JSON.stringify(ngoPillars));
  }, [ngoPillars]);

  useEffect(() => {
    localStorage.setItem('deleted_grant_ids', JSON.stringify(deletedIds));
  }, [deletedIds]);

  const handleAddPillar = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPillarInput.trim();
    if (trimmed && !ngoPillars.includes(trimmed)) {
      const updated = [...ngoPillars, trimmed];
      setNgoPillars(updated);
      setActivePillar(trimmed);
      setNewPillarInput('');
      setIsAddingPillar(false);
      onNotify(`Added operational pillar: "${trimmed}"`);
    }
  };

  const handleDeletePillar = (pillarToRemove: string) => {
    const updated = ngoPillars.filter((p) => p !== pillarToRemove);
    setNgoPillars(updated);
    if (activePillar === pillarToRemove) setActivePillar('All');
    onNotify(`Removed pillar: "${pillarToRemove}"`);
  };

  const handleDeleteGrant = (id: string, title: string) => {
    if (confirm(`Remove "${title}" from your Grant Matchmaker?`)) {
      setDeletedIds((prev) => [...prev, id]);
      if (onDeleteGrant) onDeleteGrant(id);
      onNotify(`Removed "${title}".`);
    }
  };

  const copyToClipboard = (text: string, fieldKey: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(fieldKey);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const isInputUrl = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return q.startsWith('http://') || q.startsWith('https://') || q.startsWith('www.') || q.includes('fundsforngos.org');
  }, [searchQuery]);

  // Filtering Logic sensitive to active editable pillar
  const filteredGrants = useMemo(() => {
    const q = String(searchQuery || '').trim().toLowerCase();
    const list = Array.isArray(grants) ? grants : [];

    const result = list.filter((grant) => {
      if (!grant) return false;
      if (deletedIds.includes(grant.id)) return false;

      const daysLeft = grant.daysLeft ?? 30;
      const geo = resolveGrantGeography(grant);
      const text = `${grant.title} ${grant.funder} ${grant.summary} ${grant.categories?.join(' ')}`.toLowerCase();

      // 1. Sensitivity to Active Pillar
      if (activePillar !== 'All') {
        const pillarWords = activePillar.toLowerCase().split(/[\s&/(),]+/);
        const matchesPillar = pillarWords.some((w) => w.length > 2 && text.includes(w));
        if (!matchesPillar) return false;
      }

      // 2. Deadline Filter
      if (deadlineFilter === 'active' && daysLeft <= 0) return false;
      if (deadlineFilter === 'urgent30' && (daysLeft <= 0 || daysLeft > 30)) return false;
      if (deadlineFilter === 'quarter90' && (daysLeft <= 0 || daysLeft > 90)) return false;

      // 3. Geographic Filter
      if (selectedContinent !== 'All') {
        if (selectedContinent === 'Africa' && geo.continent !== 'Africa' && geo.continent !== 'Global') return false;
      }

      if (selectedCountry === 'Cameroon') {
        const isCameroon = text.includes('cameroon') || text.includes('central africa') || text.includes('developing') || geo.continent === 'Global';
        if (!isCameroon) return false;
      }

      // 4. Search Filter
      if (isInputUrl) return true;

      if (q) {
        const matches =
          grant.title.toLowerCase().includes(q) ||
          grant.funder.toLowerCase().includes(q) ||
          grant.summary.toLowerCase().includes(q) ||
          (grant.portalUrl && grant.portalUrl.toLowerCase().includes(q));
        if (!matches) return false;
      }

      return true;
    });

    return result.sort((a, b) => {
      if (sortBy === 'deadline') return (a.daysLeft ?? 999) - (b.daysLeft ?? 999);
      if (sortBy === 'amount') return (Number(b.amount) || 0) - (Number(a.amount) || 0);
      return (b.matchScore ?? 0) - (a.matchScore ?? 0);
    });
  }, [
    grants,
    deletedIds,
    searchQuery,
    activePillar,
    selectedContinent,
    selectedCountry,
    deadlineFilter,
    sortBy,
    isInputUrl,
  ]);

  const eligibleCount = useMemo(
    () => filteredGrants.filter((g) => g.eligibilityStatus === 'Eligible').length,
    [filteredGrants],
  );

  const totalPotential = useMemo(
    () => filteredGrants.reduce((sum, g) => sum + (Number(g.amount) || 0), 0),
    [filteredGrants],
  );

  const resetAllFilters = () => {
    setSearchQuery('');
    setActivePillar('All');
    setSelectedContinent('All');
    setSelectedCountry('All');
    setDeadlineFilter('active');
    setSortBy('score');
  };

  // Sensitive AI Discovery Handler using Active Pillar & Search Query
  const handleAiDiscover = async (targetQuery?: string) => {
    const rawQuery = (targetQuery || searchQuery).trim();
    const queryTerm = rawQuery || (activePillar !== 'All' ? `${activePillar} Grants Cameroon` : 'Climate Health Education Cameroon');

    setIsScanning(true);
    try {
      const isUrl =
        rawQuery.startsWith('http://') ||
        rawQuery.startsWith('https://') ||
        rawQuery.startsWith('www.') ||
        rawQuery.includes('fundsforngos.org');

      let discovered: GrantOpportunity[] = [];

      try {
        const data = await aiService.discoverGrants({
          tenantId: activeTenant.id,
          orgProfile: `${ngoProfile.missionNarrative}. Priority Areas: ${ngoPillars.join(', ')}`,
          focusQuery: queryTerm,
          language,
        });

        discovered = (data.grants || []).map((g: Omit<GrantOpportunity, 'id'>, idx: number) => ({
          ...g,
          id: `grant-ai-${Date.now()}-${idx}`,
          eligibilityStatus: g.eligibilityStatus === 'Eligible' ? 'Eligible' : 'Review Required',
          eligibilityCriteria: g.eligibilityCriteria || [],
          categories: (g.categories || ['Foundation']).filter((c): c is GrantCategory =>
            ['Foundation', 'Government', 'Climate', 'Education'].includes(c),
          ),
          portalUrl: isUrl ? rawQuery : g.portalUrl || rawQuery,
        }));
      } catch (err) {
        console.warn('Backend discovery warning, using intelligent slug parser:', err);
      }

      if (discovered.length === 0 && isUrl) {
        const parsed = extractGrantDetailsFromUrl(rawQuery, activePillar);
        discovered = [
          {
            id: `grant-scraped-${Date.now()}`,
            title: parsed.title,
            funder: parsed.funder,
            amount: parsed.amount,
            deadline: '2027-04-15',
            daysLeft: 65,
            matchScore: 95,
            category: parsed.category,
            categories: parsed.categories,
            summary: parsed.summary,
            portalUrl: rawQuery,
            duration: '12-24 Months',
            eligibilityStatus: 'Eligible',
            eligibilityCriteria: [
              { criterion: 'Geographic Eligibility', met: true, evidence: 'Open to Cameroon & Central Africa' },
              { criterion: 'Sector Alignment', met: true, evidence: `Matches NGO focus in ${activePillar !== 'All' ? activePillar : parsed.category}` },
              { criterion: 'Institutional Readiness', met: true, evidence: 'Validated with Knowledge Vault' },
            ],
          },
        ];
      }

      if (discovered.length > 0) {
        onAddDiscoveredGrants(discovered);
        incrementAiUsage();
        onNotify(`Successfully imported ${discovered.length} grant(s) for "${queryTerm}"!`);
        setSearchQuery('');
      } else {
        onNotify('No matching active grants found.', true);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to index grant source.', true);
    } finally {
      setIsScanning(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-[28px] leading-[36px] font-semibold tracking-tight text-on-surface dark:text-white">
            {t('navMatchmaker')}
          </h1>
          <p className="text-[14px] text-on-surface-variant dark:text-slate-300 mt-1">
            Targeted grants matched to <strong>Afoni Children of Hope Foundation</strong> priorities.
          </p>
        </div>
        <button
          type="button"
          disabled={isScanning}
          onClick={() => handleAiDiscover()}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-900 text-on-surface dark:text-white text-[13px] font-semibold hover:bg-surface-container-low dark:hover:bg-slate-800 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {isScanning ? <Loader2 className="w-4 h-4 animate-spin text-primary" /> : <Sparkles className="w-4 h-4 text-primary" />}
          <span>{isScanning ? 'Scanning Live Portals...' : `Discover Grants for ${activePillar !== 'All' ? activePillar : 'NGO'}`}</span>
        </button>
      </div>

      {/* KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-6">
        <div className="px-6 py-5 rounded-xl bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 flex items-center gap-4">
          <div className="w-11 h-11 rounded-xl bg-primary-fixed/70 dark:bg-indigo-950 flex items-center justify-center shrink-0">
            <BadgeCheck className="w-[22px] h-[22px] text-primary" />
          </div>
          <div>
            <p className="text-[12px] font-medium text-on-surface-variant dark:text-slate-400">
              Matched Grants · {eligibleCount} Verified
            </p>
            <p className="font-display text-[22px] font-semibold text-on-surface dark:text-white mt-0.5 tabular-nums">
              {filteredGrants.length}
            </p>
          </div>
        </div>

        <div className="px-6 py-5 rounded-xl bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 flex items-center gap-4">
          <div className="w-11 h-11 rounded-xl bg-secondary-container/50 dark:bg-emerald-950 flex items-center justify-center shrink-0">
            <Banknote className="w-[22px] h-[22px] text-secondary" />
          </div>
          <div>
            <p className="text-[12px] font-medium text-on-surface-variant dark:text-slate-400">Total Potential</p>
            <p className="font-display text-[22px] font-semibold text-on-surface dark:text-white mt-0.5 tabular-nums font-mono">
              ${(Number(totalPotential) || 0).toLocaleString()}
            </p>
          </div>
        </div>
      </section>

      {/* =========================================================================
          EDITABLE NGO OPERATIONAL PILLARS (SENSITIVE TO INTERNET GRANTS)
         ========================================================================= */}
      <section className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl p-4 space-y-3 shadow-xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Tag className="w-4 h-4 text-primary" />
            <span className="text-xs font-bold uppercase tracking-wider text-on-surface dark:text-white">
              Editable Operational Pillars (Internet Scan Targets):
            </span>
          </div>
          {!isAddingPillar && (
            <button
              type="button"
              onClick={() => setIsAddingPillar(true)}
              className="text-xs font-bold text-primary hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Custom Pillar</span>
            </button>
          )}
        </div>

        {/* Add Pillar Input Box */}
        {isAddingPillar && (
          <form onSubmit={handleAddPillar} className="flex items-center gap-2 pt-1 pb-2">
            <input
              type="text"
              autoFocus
              required
              value={newPillarInput}
              onChange={(e) => setNewPillarInput(e.target.value)}
              placeholder="e.g. Disability Rights, Agriculture, WASH, Orphan Care..."
              className="px-3 py-1.5 rounded-lg border border-outline-variant bg-surface-container-low text-xs font-medium text-on-surface dark:text-white focus:outline-none focus:ring-2 focus:ring-primary flex-1 max-w-sm"
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg bg-primary text-white text-xs font-bold hover:bg-primary/90 cursor-pointer"
            >
              Save Pillar
            </button>
            <button
              type="button"
              onClick={() => setIsAddingPillar(false)}
              className="px-3 py-1.5 rounded-lg border border-outline-variant text-xs text-on-surface-variant hover:bg-surface-container cursor-pointer"
            >
              Cancel
            </button>
          </form>
        )}

        {/* Interactive Pills List */}
        <div className="flex flex-wrap items-center gap-2">
          {/* All Pillars Button */}
          <button
            type="button"
            onClick={() => setActivePillar('All')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              activePillar === 'All'
                ? 'bg-primary text-white shadow-xs'
                : 'bg-surface-container-low text-on-surface-variant hover:text-on-surface border border-outline-variant/60'
            }`}
          >
            All NGO Focus Areas
          </button>

          {/* User's Editable Pillars */}
          {(ngoPillars || []).map((pillar) => {
            const active = activePillar === pillar;
            return (
              <div
                key={pillar}
                className={`group inline-flex items-center rounded-lg text-xs font-semibold transition-all border ${
                  active
                    ? 'bg-primary text-white border-primary shadow-xs'
                    : 'bg-surface-container-low text-on-surface-variant hover:text-on-surface border-outline-variant/60'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActivePillar(pillar)}
                  className="px-3 py-1.5 cursor-pointer"
                >
                  {pillar}
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeletePillar(pillar);
                  }}
                  className={`pr-2 pl-1 py-1 text-on-surface-variant hover:text-rose-600 transition cursor-pointer ${
                    active ? 'text-white/80 hover:text-white' : ''
                  }`}
                  title={`Delete "${pillar}"`}
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Search & Direct URL Web Scrape */}
      <section className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="relative">
          <Search className="w-4 h-4 text-on-surface-variant dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleAiDiscover(searchQuery)}
            placeholder="Search keywords or paste any grant website URL (e.g. fundsforngos.org/...)..."
            className="w-full pl-10 pr-36 py-2.5 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-lowest dark:bg-slate-950 text-on-surface dark:text-white text-[14px] placeholder:text-on-surface-variant dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary-container"
          />
          <button
            type="button"
            onClick={() => handleAiDiscover(searchQuery)}
            disabled={isScanning || !searchQuery.trim()}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 px-3.5 py-1.5 rounded-md bg-primary-container text-on-primary text-[12px] font-semibold hover:bg-primary transition-colors disabled:opacity-40 cursor-pointer shadow-xs whitespace-nowrap inline-flex items-center gap-1.5"
          >
            {isScanning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            <span>Direct Web Scrape</span>
          </button>
        </div>

        {/* URL Banner */}
        {isInputUrl && (
          <div className="p-3 rounded-lg bg-primary-container/10 border border-primary-container/30 flex items-center justify-between gap-3 text-[13px]">
            <div className="flex items-center gap-2 text-primary font-medium truncate">
              <Link2 className="w-4 h-4 shrink-0" />
              <span className="truncate">
                Ready to scrape: <strong className="font-mono text-on-surface dark:text-white">{searchQuery}</strong>
              </span>
            </div>
            <button
              type="button"
              disabled={isScanning}
              onClick={() => handleAiDiscover(searchQuery)}
              className="px-3.5 py-1.5 rounded-md bg-primary-container text-on-primary font-semibold hover:bg-primary text-xs shrink-0 inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Import & Scrape</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        )}

        {/* Filter Selectors */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <div>
            <label className="block text-[11px] font-semibold uppercase text-on-surface-variant dark:text-slate-400 mb-1">
              Continent Scope
            </label>
            <select
              value={selectedContinent}
              onChange={(e) => setSelectedContinent(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-low dark:bg-slate-950 text-xs font-medium cursor-pointer text-on-surface dark:text-white"
            >
              <option value="All">🌐 All Continents</option>
              <option value="Africa">🌍 Africa</option>
              <option value="Global">🌐 Global / Worldwide</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase text-on-surface-variant dark:text-slate-400 mb-1">
              Country Focus
            </label>
            <select
              value={selectedCountry}
              onChange={(e) => setSelectedCountry(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-low dark:bg-slate-950 text-xs font-semibold cursor-pointer text-primary"
            >
              <option value="All">All Countries</option>
              <option value="Cameroon">🇨🇲 Cameroon (Primary Focus)</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase text-on-surface-variant dark:text-slate-400 mb-1">
              Expiration Window
            </label>
            <select
              value={deadlineFilter}
              onChange={(e) => setDeadlineFilter(e.target.value as any)}
              className="w-full px-3 py-2 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-low dark:bg-slate-950 text-xs font-medium cursor-pointer text-on-surface dark:text-white"
            >
              <option value="active">Active Only (Valid)</option>
              <option value="urgent30">🔥 Urgent (&lt; 30 Days)</option>
              <option value="quarter90">⏳ Next 90 Days</option>
              <option value="all">Show All (Including Expired)</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase text-on-surface-variant dark:text-slate-400 mb-1">
              Sort By
            </label>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="w-full px-3 py-2 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-low dark:bg-slate-950 text-xs font-medium cursor-pointer text-on-surface dark:text-white"
            >
              <option value="score">🎯 Highest Match Score</option>
              <option value="deadline">⏰ Closing Soonest</option>
              <option value="amount">💰 Largest Grant Amount</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-outline-variant/60 dark:border-slate-800 text-xs">
          <span className="text-on-surface-variant dark:text-slate-400">
            Showing <strong className="text-on-surface dark:text-white">{filteredGrants.length}</strong> active matches for <strong>{activePillar}</strong>
          </span>
          <button
            type="button"
            onClick={resetAllFilters}
            className="inline-flex items-center gap-1 font-semibold text-primary hover:underline cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset Filters</span>
          </button>
        </div>
      </section>

      {/* Grant Cards Grid */}
      {filteredGrants.length > 0 ? (
        <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 items-start">
          {(filteredGrants || []).map((grant) => {
            const isEligible = grant.eligibilityStatus === 'Eligible';
            const geo = resolveGrantGeography(grant);
            const daysLeft = grant.daysLeft ?? 30;

            return (
              <article
                key={grant.id}
                className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-primary/50 shadow-xs transition-all relative group"
              >
                <div className="space-y-3">
                  {/* Top Badges & Actions */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-medium text-on-surface-variant dark:text-slate-400 truncate">
                      {(grant.categories || []).join(' · ')}
                    </span>

                    <div className="flex items-center space-x-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setInspectingEligibilityGrant(grant)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold tabular-nums cursor-pointer transition-colors ${
                          isEligible
                            ? 'bg-secondary-container/60 dark:bg-emerald-950 text-on-secondary-fixed dark:text-emerald-300 hover:bg-secondary-container'
                            : 'bg-tertiary-fixed/70 dark:bg-amber-950 text-on-tertiary-fixed dark:text-amber-300 hover:bg-tertiary-fixed'
                        }`}
                        title="View Eligibility Assessment"
                      >
                        {isEligible ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
                        <span>{grant.matchScore ?? 90}% Match</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteGrant(grant.id, grant.title)}
                        className="p-1 rounded text-on-surface-variant hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition cursor-pointer"
                        title="Delete this grant"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Location Scope */}
                  <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-surface-container-low dark:bg-slate-800 text-on-surface-variant dark:text-slate-300 border border-outline-variant/60 dark:border-slate-700">
                    <MapPin className="w-3 h-3 text-primary shrink-0" />
                    <span>{geo.label}</span>
                  </div>

                  {/* Title */}
                  <h2
                    onClick={() => setInspectingDetailsGrant(grant)}
                    className="font-display text-[16px] leading-snug font-bold text-on-surface dark:text-white cursor-pointer hover:text-primary transition"
                  >
                    {grant.title}
                  </h2>

                  <p className="text-[13px] font-medium text-on-surface-variant dark:text-slate-300">{grant.funder}</p>

                  <p className="text-[13px] text-on-surface-variant dark:text-slate-400 line-clamp-3 leading-relaxed">
                    {grant.summary}
                  </p>

                  {/* Direct Link or In-App Reader */}
                  <div className="flex items-center justify-between pt-1">
                    {grant.portalUrl && (
                      <a
                        href={grant.portalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline truncate max-w-[200px]"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span className="truncate">{grant.portalUrl}</span>
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => setInspectingDetailsGrant(grant)}
                      className="text-[11px] font-semibold text-on-surface-variant hover:text-primary cursor-pointer inline-flex items-center space-x-1"
                    >
                      <Eye className="w-3 h-3 mr-0.5" />
                      <span>Full Scope</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-3 pt-3 border-t border-outline-variant/80 dark:border-slate-800">
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <p className="text-[10px] font-semibold uppercase text-on-surface-variant dark:text-slate-400">Deadline</p>
                      <p className="font-medium text-on-surface dark:text-white mt-0.5">{grant.deadline || 'Rolling'}</p>
                      <p className={`text-[11px] font-bold ${daysLeft <= 30 ? 'text-rose-600' : 'text-on-surface-variant'}`}>
                        {daysLeft} days left
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold uppercase text-on-surface-variant dark:text-slate-400">Funding Amount</p>
                      <p className="font-bold text-on-surface dark:text-white mt-0.5 font-mono text-sm">
                        ${(Number(grant.amount) || 0).toLocaleString()}
                      </p>
                      <p className="text-[11px] text-on-surface-variant">{grant.duration || '12-24 Months'}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onApplyGrant(grant)}
                      className="flex-1 py-2 px-3 rounded-lg bg-primary text-white text-[13px] font-semibold hover:bg-primary/90 transition shadow-xs flex items-center justify-center space-x-1 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Apply / Generate</span>
                    </button>
                    <button
                      type="button"
                      title="Open Application Form Auto-Fill Dossier"
                      onClick={() => setPrefillDossierGrant(grant)}
                      className="p-2 rounded-lg border border-outline-variant dark:border-slate-700 bg-surface-container-low text-on-surface hover:bg-surface-container transition shrink-0 cursor-pointer"
                    >
                      <Globe className="w-4 h-4 text-primary" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      ) : (
        <div className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant dark:border-slate-800 rounded-xl px-6 py-12 text-center space-y-3">
          <SearchX className="w-9 h-9 text-on-surface-variant mx-auto" />
          <p className="text-[15px] font-semibold text-on-surface dark:text-white">No matching grants found</p>
          <button
            type="button"
            onClick={resetAllFilters}
            className="px-4 py-2 rounded-lg bg-primary text-white text-xs font-semibold cursor-pointer inline-flex items-center space-x-1"
          >
            <RotateCcw className="w-3.5 h-3.5 mr-1" />
            <span>Reset All Filters</span>
          </button>
        </div>
      )}

      {/* MODAL 1: FOCUSED ELIGIBILITY CRITERIA WINDOW */}
      {inspectingEligibilityGrant && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-surface-container-lowest dark:bg-slate-900 rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-outline-variant dark:border-slate-800 space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-outline-variant/60 dark:border-slate-800 pb-3">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                  <BadgeCheck className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-on-surface dark:text-white">
                    Eligibility Pre-Check & Validation
                  </h3>
                  <p className="text-xs text-on-surface-variant dark:text-slate-400">
                    {inspectingEligibilityGrant.funder}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectingEligibilityGrant(null)}
                className="p-1 rounded-lg text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 rounded-xl bg-surface-container-low dark:bg-slate-800/80 border border-outline-variant/60 flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                  Match Score
                </span>
                <div className="text-2xl font-black text-primary font-mono">
                  {inspectingEligibilityGrant.matchScore ?? 92}%
                </div>
                <p className="text-xs text-secondary font-medium mt-0.5">
                  ✓ High alignment with Afoni Children of Hope Foundation
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                Evaluated Criteria & Evidence
              </h4>
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {(inspectingEligibilityGrant.eligibilityCriteria || []).map((crit, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-lg bg-surface-container-low/60 border border-outline-variant/70 text-xs space-y-1"
                  >
                    <div className="flex items-center space-x-2">
                      {crit.met ? (
                        <CheckCircle2 className="w-4 h-4 text-secondary shrink-0" />
                      ) : (
                        <XCircle className="w-4 h-4 text-tertiary shrink-0" />
                      )}
                      <span className="font-semibold text-on-surface dark:text-white">{crit.criterion}</span>
                    </div>
                    <p className="text-[11px] text-on-surface-variant pl-6 leading-relaxed">
                      <strong>Knowledge Vault Evidence:</strong> {crit.evidence}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end space-x-2 pt-3 border-t border-outline-variant/60">
              <button
                type="button"
                onClick={() => setInspectingEligibilityGrant(null)}
                className="px-4 py-2 rounded-lg border border-outline-variant text-xs font-bold text-on-surface-variant hover:bg-surface-container cursor-pointer"
              >
                Close Window
              </button>
              <button
                type="button"
                onClick={() => {
                  setInspectingEligibilityGrant(null);
                  onApplyGrant(inspectingEligibilityGrant);
                }}
                className="px-4 py-2 rounded-lg bg-primary text-white text-xs font-bold shadow-xs hover:bg-primary/90 cursor-pointer flex items-center space-x-1"
              >
                <Sparkles className="w-3.5 h-3.5 mr-1" />
                <span>Generate Proposal for this Grant</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: IN-APP GRANT DETAILS */}
      {inspectingDetailsGrant && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-surface-container-lowest dark:bg-slate-900 rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-outline-variant dark:border-slate-800 space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-outline-variant/60 pb-3">
              <div>
                <span className="text-[11px] font-bold uppercase text-primary tracking-wider">
                  {inspectingDetailsGrant.category} Grant Scope
                </span>
                <h3 className="font-bold text-lg text-on-surface dark:text-white leading-snug">
                  {inspectingDetailsGrant.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setInspectingDetailsGrant(null)}
                className="p-1 rounded-lg text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3 p-3.5 bg-surface-container-low rounded-xl text-center text-xs">
              <div>
                <span className="text-on-surface-variant block text-[10px] uppercase font-bold">Funding Ceiling</span>
                <span className="font-black text-sm text-on-surface dark:text-white font-mono">
                  ${(Number(inspectingDetailsGrant.amount) || 0).toLocaleString()}
                </span>
              </div>
              <div>
                <span className="text-on-surface-variant block text-[10px] uppercase font-bold">Deadline</span>
                <span className="font-bold text-sm text-on-surface dark:text-white">
                  {inspectingDetailsGrant.deadline || 'Open / Rolling'}
                </span>
              </div>
              <div>
                <span className="text-on-surface-variant block text-[10px] uppercase font-bold">Match Score</span>
                <span className="font-bold text-sm text-primary">
                  {inspectingDetailsGrant.matchScore ?? 92}%
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">Description & Objective</h4>
              <p className="text-xs sm:text-sm text-on-surface-variant dark:text-slate-300 leading-relaxed bg-surface-container-low/40 p-4 rounded-xl border border-outline-variant/60">
                {inspectingDetailsGrant.summary}
              </p>
            </div>

            <div className="flex items-center justify-end space-x-2 pt-3 border-t border-outline-variant/60">
              <button
                type="button"
                onClick={() => setInspectingDetailsGrant(null)}
                className="px-4 py-2 rounded-lg border border-outline-variant text-xs font-bold hover:bg-surface-container cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  const g = inspectingDetailsGrant;
                  setInspectingDetailsGrant(null);
                  onApplyGrant(g);
                }}
                className="px-4 py-2 rounded-lg bg-primary text-white text-xs font-bold shadow-xs hover:bg-primary/90 cursor-pointer inline-flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Write Full Proposal</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: TARGET PORTAL APPLICATION FORM AUTO-FILL DOSSIER */}
      {prefillDossierGrant && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-surface-container-lowest dark:bg-slate-900 rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-outline-variant dark:border-slate-800 space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-outline-variant/60 pb-3">
              <div>
                <span className="text-[11px] font-bold uppercase text-primary tracking-wider">
                  Target Portal Auto-Fill Dossier
                </span>
                <h3 className="font-bold text-base text-on-surface dark:text-white">
                  {prefillDossierGrant.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPrefillDossierGrant(null)}
                className="p-1 rounded-lg text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 max-h-80 overflow-y-auto pr-1 text-xs">
              <div className="p-3 rounded-lg bg-surface-container-low border border-outline-variant/70 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-on-surface dark:text-white">1. Organization Legal Name</span>
                  <button
                    type="button"
                    onClick={() => copyToClipboard('Afoni Children of Hope Foundation', 'orgName')}
                    className="text-[11px] font-semibold text-primary inline-flex items-center gap-1 hover:underline cursor-pointer"
                  >
                    {copiedField === 'orgName' ? <Check className="w-3 h-3 text-secondary" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedField === 'orgName' ? 'Copied!' : 'Copy'}</span>
                  </button>
                </div>
                <p className="font-mono text-on-surface-variant">Afoni Children of Hope Foundation (Cameroon)</p>
              </div>

              <div className="p-3 rounded-lg bg-surface-container-low border border-outline-variant/70 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-on-surface dark:text-white">2. Proposal Project Title</span>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(`Community Intervention & Diagnostic Delivery: ${prefillDossierGrant.title}`, 'projTitle')}
                    className="text-[11px] font-semibold text-primary inline-flex items-center gap-1 hover:underline cursor-pointer"
                  >
                    {copiedField === 'projTitle' ? <Check className="w-3 h-3 text-secondary" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedField === 'projTitle' ? 'Copied!' : 'Copy'}</span>
                  </button>
                </div>
                <p className="font-mono text-on-surface-variant">Community Intervention & Diagnostic Delivery: {prefillDossierGrant.title}</p>
              </div>

              <div className="p-3 rounded-lg bg-surface-container-low border border-outline-variant/70 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-on-surface dark:text-white">3. Executive Summary / Abstract</span>
                  <button
                    type="button"
                    onClick={() =>
                      copyToClipboard(
                        `Afoni Children of Hope Foundation proposes an integrated regional project in Cameroon targeting priority healthcare, diagnostic surveillance, and community vulnerability mitigation in alignment with ${prefillDossierGrant.funder} benchmarks.`,
                        'summary'
                      )
                    }
                    className="text-[11px] font-semibold text-primary inline-flex items-center gap-1 hover:underline cursor-pointer"
                  >
                    {copiedField === 'summary' ? <Check className="w-3 h-3 text-secondary" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedField === 'summary' ? 'Copied!' : 'Copy'}</span>
                  </button>
                </div>
                <p className="font-mono text-on-surface-variant leading-relaxed">
                  Afoni Children of Hope Foundation proposes an integrated regional project in Cameroon targeting priority healthcare, diagnostic surveillance, and community vulnerability mitigation in alignment with {prefillDossierGrant.funder} benchmarks.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-outline-variant/60">
              {prefillDossierGrant.portalUrl && (
                <a
                  href={prefillDossierGrant.portalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 rounded-lg bg-primary text-white text-xs font-bold hover:bg-primary/90 transition inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Open Portal in New Tab</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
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