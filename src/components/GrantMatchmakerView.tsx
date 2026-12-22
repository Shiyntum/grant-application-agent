// src/components/GrantMatchmakerView.tsx
import React, { useMemo, useState, useEffect, useCallback } from 'react';
import {
  ArrowRight,
  Banknote,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Globe,
  Loader2,
  MapPin,
  Pencil,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wand2,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useTenant } from '../context/TenantContext';
import {
  apifyService,
  cleanGrantTitle,
  isDirectoryHubUrl,
  isHomepageOrAggregatorUrl,
  normalizeUrlForDedupe,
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
const CACHE_SCHEMA_VERSION = 'v4_deduped_current';

type AmountRangeKey = 'all' | 'under100k' | 'under250k' | 'under500k' | 'over500k';

const AMOUNT_RANGE_CONFIG: Record<
  AmountRangeKey,
  { label: string; minAmount: number; maxAmount?: number }
> = {
  all: { label: 'All Grant Amounts', minAmount: 0 },
  under100k: { label: '$5K – $100K (Grassroots)', minAmount: 5000, maxAmount: 100000 },
  under250k: { label: '$10K – $250K (Growth NGO)', minAmount: 10000, maxAmount: 250000 },
  under500k: { label: '$25K – $500K (Mid-Size)', minAmount: 25000, maxAmount: 500000 },
  over500k: { label: '$500K+ (Institutional)', minAmount: 500000 },
};

type CountryEligibilityStatus =
  | 'direct_match'
  | 'pan_african_global'
  | 'verify_regional'
  | 'ineligible';

interface CountryScreeningResult {
  status: CountryEligibilityStatus;
  label: string;
  reason: string;
  detectedCountries: string[];
}

interface CountryConfig {
  code: string;
  label: string;
  aliases: string[];
  homeSubRegions: string[];
  neighborSubRegions: string[];
}

const COUNTRY_OPTIONS: CountryConfig[] = [
  {
    code: 'Cameroon',
    label: '🇨🇲 Cameroon (Primary)',
    aliases: ['cameroon', 'cameroun', 'yaounde', 'yaoundé', 'douala'],
    homeSubRegions: ['central africa', 'cemac', 'west and central africa', 'west & central africa'],
    neighborSubRegions: ['west africa'],
  },
  {
    code: 'Nigeria',
    label: '🇳🇬 Nigeria',
    aliases: ['nigeria', 'abuja', 'lagos'],
    homeSubRegions: ['west africa', 'ecowas', 'west and central africa'],
    neighborSubRegions: ['central africa'],
  },
  {
    code: 'Ghana',
    label: '🇬🇭 Ghana',
    aliases: ['ghana', 'accra'],
    homeSubRegions: ['west africa', 'ecowas', 'west and central africa'],
    neighborSubRegions: [],
  },
  {
    code: 'Kenya',
    label: '🇰🇪 Kenya',
    aliases: ['kenya', 'nairobi'],
    homeSubRegions: ['east africa', 'eastern africa', 'eac'],
    neighborSubRegions: ['horn of africa'],
  },
  {
    code: 'Uganda',
    label: '🇺🇬 Uganda',
    aliases: ['uganda', 'kampala'],
    homeSubRegions: ['east africa', 'eastern africa', 'eac'],
    neighborSubRegions: ['central africa'],
  },
  {
    code: 'Tanzania',
    label: '🇹🇿 Tanzania',
    aliases: ['tanzania', 'dar es salaam'],
    homeSubRegions: ['east africa', 'eastern africa', 'eac', 'southern africa'],
    neighborSubRegions: [],
  },
  {
    code: 'Rwanda',
    label: '🇷🇼 Rwanda',
    aliases: ['rwanda', 'kigali'],
    homeSubRegions: ['east africa', 'eastern africa', 'eac', 'central africa'],
    neighborSubRegions: [],
  },
  {
    code: 'Ethiopia',
    label: '🇪🇹 Ethiopia',
    aliases: ['ethiopia', 'addis ababa'],
    homeSubRegions: ['east africa', 'eastern africa', 'horn of africa'],
    neighborSubRegions: [],
  },
  {
    code: 'Senegal',
    label: '🇸🇳 Senegal',
    aliases: ['senegal', 'sénégal', 'dakar'],
    homeSubRegions: ['west africa', 'ecowas', 'francophone africa', 'sahel'],
    neighborSubRegions: [],
  },
  {
    code: 'South Africa',
    label: '🇿🇦 South Africa',
    aliases: ['south africa', 'johannesburg', 'cape town', 'pretoria'],
    homeSubRegions: ['southern africa', 'sadc'],
    neighborSubRegions: [],
  },
  {
    code: 'DR Congo',
    label: '🇨🇩 DR Congo',
    aliases: ['dr congo', 'democratic republic of the congo', 'drc', 'kinshasa'],
    homeSubRegions: ['central africa', 'eac', 'sadc', 'francophone africa'],
    neighborSubRegions: [],
  },
  {
    code: "Côte d'Ivoire",
    label: "🇨🇮 Côte d'Ivoire",
    aliases: ["cote d'ivoire", "côte d'ivoire", 'ivory coast', 'abidjan'],
    homeSubRegions: ['west africa', 'ecowas', 'francophone africa'],
    neighborSubRegions: [],
  },
  {
    code: 'Morocco',
    label: '🇲🇦 Morocco',
    aliases: ['morocco', 'maroc', 'casablanca', 'rabat'],
    homeSubRegions: ['north africa', 'mena', 'swana', 'francophone africa'],
    neighborSubRegions: [],
  },
  {
    code: 'Tunisia',
    label: '🇹🇳 Tunisia',
    aliases: ['tunisia', 'tunisie', 'tunis'],
    homeSubRegions: ['north africa', 'mena', 'swana', 'francophone africa'],
    neighborSubRegions: [],
  },
];

const KNOWN_COUNTRY_PATTERNS: { name: string; regex: RegExp }[] = [
  { name: 'United States', regex: /\b(u\.s\.\s*institutions|u\.s\.\s*federal|united states|u\.s\.\s*based|domestic u\.s\.|american institutions|grants\.gov)\b/i },
  { name: 'Cameroon', regex: /\b(cameroon|cameroun)\b/i },
  { name: 'Nigeria', regex: /\bnigeria\b/i },
  { name: 'Ghana', regex: /\bghana\b/i },
  { name: 'Kenya', regex: /\bkenya\b/i },
  { name: 'Uganda', regex: /\buganda\b/i },
  { name: 'Tanzania', regex: /\btanzania\b/i },
  { name: 'Rwanda', regex: /\brwanda\b/i },
  { name: 'Ethiopia', regex: /\bethiopia\b/i },
  { name: 'Senegal', regex: /\b(senegal|sénégal)\b/i },
  { name: 'South Africa', regex: /\bsouth africa\b/i },
  { name: 'DR Congo', regex: /\b(dr congo|democratic republic of the congo)\b/i },
  { name: "Côte d'Ivoire", regex: /\b(cote d'ivoire|côte d'ivoire|ivory coast)\b/i },
  { name: 'Morocco', regex: /\b(morocco|maroc|casablanca|mission to morocco)\b/i },
  { name: 'Tunisia', regex: /\b(tunisia|tunisie|tunis|mission to tunisia)\b/i },
  { name: 'Zambia', regex: /\bzambia\b/i },
  { name: 'Zimbabwe', regex: /\bzimbabwe\b/i },
  { name: 'Malawi', regex: /\bmalawi\b/i },
  { name: 'Botswana', regex: /\bbotswana\b/i },
  { name: 'Namibia', regex: /\bnamibia\b/i },
  { name: 'Mozambique', regex: /\bmozambique\b/i },
  { name: 'Mali', regex: /\bmali\b/i },
  { name: 'Burkina Faso', regex: /\bburkina faso\b/i },
  { name: 'Niger', regex: /\bniger\b/i },
  { name: 'Moldova', regex: /\bmoldova\b/i },
  { name: 'Sweden', regex: /\bsweden\b/i },
  { name: 'Thailand', regex: /\bthailand\b/i },
  { name: 'Ukraine', regex: /\bukraine\b/i },
  { name: 'India', regex: /\bindia\b/i },
  { name: 'Bangladesh', regex: /\bbangladesh\b/i },
  { name: 'United Kingdom', regex: /\b(united kingdom|uk-registered)\b/i },
];

function screenGrantCountryEligibility(
  grant: GrantOpportunity,
  targetCountry: string
): CountryScreeningResult {
  if (!targetCountry || targetCountry === 'All') {
    return {
      status: 'pan_african_global',
      label: 'All Scopes',
      reason: 'Country screening set to All Scopes',
      detectedCountries: [],
    };
  }

  const config =
    COUNTRY_OPTIONS.find((c) => c.code === targetCountry) || {
      code: targetCountry,
      label: targetCountry,
      aliases: [targetCountry.toLowerCase()],
      homeSubRegions: [],
      neighborSubRegions: [],
    };

  const criteriaText = (grant.eligibilityCriteria || [])
    .map((c) => `${c.criterion} ${c.evidence}`)
    .join(' ');
  const fullText = `${grant.title} ${grant.funder} ${grant.summary} ${grant.rfpPrompt || ''} ${criteriaText}`;
  const lower = fullText.toLowerCase();

  const detectedCountries = KNOWN_COUNTRY_PATTERNS.filter((p) =>
    p.regex.test(fullText)
  ).map((p) => p.name);

  if (config.aliases.some((alias) => lower.includes(alias))) {
    return {
      status: 'direct_match',
      label: `Eligible: ${config.code}`,
      reason: `Explicitly lists ${config.code}`,
      detectedCountries,
    };
  }

  const hasOtherCountries = detectedCountries.some((c) => c !== config.code);
  const allowsOtherAfricanCountries =
    /\b(other african countries|across africa|all african|pan-african|sub-saharan africa|global|worldwide|developing countries|underserved regions)\b/i.test(
      fullText
    );
  const hasExclusiveRestrictionCue =
    /\b(only|listed countries|based in the|open only to|open in|u\.s\. mission to|u\.s\. institutions|u\.s\. federal|network of u\.s\.|not answered)\b/i.test(
      fullText
    );

  if (hasOtherCountries && (hasExclusiveRestrictionCue || !allowsOtherAfricanCountries)) {
    const listed = detectedCountries.filter((c) => c !== config.code).slice(0, 4).join(', ');
    return {
      status: 'ineligible',
      label: `Restricted: ${listed}`,
      reason: `Targeted to ${listed} (excludes ${config.code})`,
      detectedCountries,
    };
  }

  if (config.homeSubRegions.some((r) => lower.includes(r))) {
    return {
      status: 'direct_match',
      label: `Eligible: ${config.code} (Regional)`,
      reason: `Covers ${config.code}'s sub-region`,
      detectedCountries,
    };
  }

  const allOtherSubRegions = [
    'east africa',
    'eastern africa',
    'west africa',
    'southern africa',
    'north africa',
    'swana',
    'mena',
  ].filter((r) => !config.homeSubRegions.includes(r));

  const matchedOtherSubRegion = allOtherSubRegions.find((r) => lower.includes(r));
  if (matchedOtherSubRegion) {
    if (
      config.neighborSubRegions.includes(matchedOtherSubRegion) ||
      allowsOtherAfricanCountries
    ) {
      return {
        status: 'verify_regional',
        label: `Verify Regional Fit`,
        reason: `Focuses on ${matchedOtherSubRegion}; check if ${config.code} qualifies`,
        detectedCountries,
      };
    }
    return {
      status: 'ineligible',
      label: `Region: ${matchedOtherSubRegion}`,
      reason: `Restricted to ${matchedOtherSubRegion} (outside ${config.code})`,
      detectedCountries,
    };
  }

  if (
    allowsOtherAfricanCountries ||
    /\b(african|africa|international|developing regions|global)\b/i.test(fullText)
  ) {
    return {
      status: 'pan_african_global',
      label: 'Eligible: Africa / Global',
      reason: `Pan-African / Global call open to ${config.code}`,
      detectedCountries,
    };
  }

  return {
    status: 'verify_regional',
    label: 'Verify Country Scope',
    reason: `No explicit country restriction found; verify ${config.code} eligibility on link`,
    detectedCountries,
  };
}

function getGrantCategoryLabel(grant: GrantOpportunity): string {
  return (grant as any).category || grant.categories?.[0] || 'Foundation';
}

function getGrantDedupeKeys(grant: GrantOpportunity): string[] {
  const keys: string[] = [];
  const normUrl = normalizeUrlForDedupe(grant.portalUrl);
  if (normUrl) keys.push(`url::${normUrl}`);
  keys.push(
    `tf::${cleanGrantTitle(grant.title).toLowerCase()}::${String(grant.funder || '').trim().toLowerCase()}`
  );
  return keys;
}

function buildUnquotedApplySearchUrl(grant: GrantOpportunity): string {
  const titleClean = cleanGrantTitle(grant.title);
  const funderClean = String(grant.funder || '').replace(/International Donor Agency/i, '').trim();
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
  const seenKeys = new Set<string>();

  for (const item of grantsList) {
    const g = { ...item };

    g.portalUrl = sanitizeGrantUrl(g.portalUrl);

    if (isDirectoryHubUrl(g.portalUrl)) {
      purgedCount++;
      continue;
    }

    g.title = cleanGrantTitle(g.title);

    if (
      !g.funder ||
      g.funder.startsWith("'s") ||
      /\b(own country|before you apply)\b/i.test(g.funder)
    ) {
      g.funder = 'International Donor Agency';
    }

    const keys = getGrantDedupeKeys(g);
    if (keys.some((k) => seenKeys.has(k))) {
      purgedCount++;
      continue;
    }
    keys.forEach((k) => seenKeys.add(k));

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
  const [selectedCountry, setSelectedCountry] = useState<string>('Cameroon');
  const [amountRange, setAmountRange] = useState<AmountRangeKey>('under250k');
  const [showIneligibleCountries, setShowIneligibleCountries] = useState<boolean>(false);
  const [deadlineFilter] = useState<'all' | 'active' | 'urgent30' | 'quarter90'>('active');
  const [sortBy, setSortBy] = useState<'score' | 'deadline' | 'amount'>('score');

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
  const [isStartingCrawl, setIsStartingCrawl] = useState(false);
  const [resolvingUrlGrantId, setResolvingUrlGrantId] = useState<string | null>(null);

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

  const runApifyGrantsSync = useCallback(
    async (isBackground: boolean = false) => {
      setIsSyncingApify(true);
      const geminiKey = getGeminiKey();
      const rangeCfg = AMOUNT_RANGE_CONFIG[amountRange];

      try {
        if (!isBackground) {
          onNotify(
            `📡 Syncing current grants (${rangeCfg.label}) & removing duplicates/expired calls...`
          );
        }

        const rawItems = await apifyService.fetchLatestScrapedGrants(30);
        const discoveredGrants: GrantOpportunity[] = [];

        for (let i = 0; i < rawItems.length; i++) {
          try {
            const grant = await apifyService.synthesizeGrant(
              rawItems[i],
              geminiKey,
              ngoProfile?.legalName || 'Afoni Children of Hope Foundation',
              {
                minAmount: rangeCfg.minAmount,
                maxAmount: rangeCfg.maxAmount,
                currentOnly: true,
              }
            );
            if (grant) {
              discoveredGrants.push(grant);
            }
          } catch (e) {
            console.warn('Skipping unparseable item:', e);
          }
        }

        if (discoveredGrants.length > 0) {
          const { activeGrants } = cleanAndFilterExpiredGrants(discoveredGrants);

          setLocalCustomGrants((prev) => {
            const combined = [...activeGrants, ...prev];
            const { activeGrants: finalCleaned } = cleanAndFilterExpiredGrants(combined);
            localStorage.setItem('scraped_custom_grants', JSON.stringify(finalCleaned));
            return finalCleaned;
          });

          onAddDiscoveredGrants(activeGrants);
          incrementAiUsage();

          const now = Date.now();
          setLastSyncTime(now);
          localStorage.setItem('last_apify_sync_timestamp', String(now));

          onNotify(
            `✓ Synced ${activeGrants.length} current, deduplicated grants within ${rangeCfg.label}.`
          );
        } else if (!isBackground) {
          onNotify(
            `No new grants matched ${rangeCfg.label} in the latest Apify run. Try switching Grant Amount Range or triggering a new crawl.`
          );
        }
      } catch (err: any) {
        if (!isBackground) {
          onNotify(`Sync notice: ${err.message}`, true);
        }
      } finally {
        setIsSyncingApify(false);
      }
    },
    [ngoProfile, onAddDiscoveredGrants, onNotify, incrementAiUsage, amountRange]
  );

  const handleProgrammedCrawl = async () => {
    setIsStartingCrawl(true);
    try {
      const rangeCfg = AMOUNT_RANGE_CONFIG[amountRange];
      const { runId } = await apifyService.triggerProgrammedCrawl({
        maxAmount: rangeCfg.maxAmount,
        country: selectedCountry,
      });
      onNotify(
        `🚀 Started targeted Apify crawl (Run ${runId}) excluding /help/ & hubs. Click Force Sync in ~1 minute to pull fresh calls.`
      );
    } catch (err: any) {
      onNotify(`Could not trigger Apify run: ${err.message}`, true);
    } finally {
      setIsStartingCrawl(false);
    }
  };

  useEffect(() => {
    const now = Date.now();
    const timeSinceLastSync = now - lastSyncTime;
    if (timeSinceLastSync > SYNC_INTERVAL_MS) {
      runApifyGrantsSync(true);
    }
  }, [lastSyncTime, runApifyGrantsSync]);

  const allAvailableGrants = useMemo(() => {
    const combined = [...localCustomGrants, ...grants];
    const { activeGrants } = cleanAndFilterExpiredGrants(combined);
    return activeGrants;
  }, [localCustomGrants, grants]);

  const { screenedGrants, eligibleCount, screenedOutCount } = useMemo(() => {
    const q = String(searchQuery || '').trim().toLowerCase();
    const rangeCfg = AMOUNT_RANGE_CONFIG[amountRange];
    let eligible = 0;
    let screenedOut = 0;

    const baseMatched = allAvailableGrants.filter((grant) => {
      if (!grant) return false;
      if (deletedIds.includes(grant.id)) return false;

      const amt = Number(grant.amount) || 0;
      if (amt < rangeCfg.minAmount) return false;
      if (rangeCfg.maxAmount && amt > rangeCfg.maxAmount) return false;

      const daysLeft = grant.daysLeft ?? 45;
      if (daysLeft < 0) return false;

      const text = `${grant.title} ${grant.funder} ${grant.summary} ${getGrantCategoryLabel(grant)} ${grant.categories?.join(' ') || ''}`.toLowerCase();

      if (activePillar !== 'All') {
        const pillarWords = activePillar.toLowerCase().split(/[\s&/(),]+/);
        const matchesPillar = pillarWords.some((w) => w.length > 2 && text.includes(w));
        if (!matchesPillar) return false;
      }

      if (deadlineFilter === 'urgent30' && daysLeft > 30) return false;
      if (deadlineFilter === 'quarter90' && daysLeft > 90) return false;

      if (q) {
        const matches =
          grant.title.toLowerCase().includes(q) ||
          grant.funder.toLowerCase().includes(q) ||
          grant.summary.toLowerCase().includes(q);
        if (!matches) return false;
      }

      return true;
    });

    const withScreening = baseMatched
      .map((grant) => ({
        grant,
        screening: screenGrantCountryEligibility(grant, selectedCountry),
      }))
      .filter(({ screening }) => {
        if (screening.status === 'ineligible') {
          screenedOut++;
          return showIneligibleCountries;
        }
        eligible++;
        return true;
      });

    const statusPriority: Record<CountryEligibilityStatus, number> = {
      direct_match: 3,
      pan_african_global: 2,
      verify_regional: 1,
      ineligible: 0,
    };

    withScreening.sort((a, b) => {
      if (sortBy === 'deadline') {
        return (a.grant.daysLeft ?? 999) - (b.grant.daysLeft ?? 999);
      }
      if (sortBy === 'amount') {
        return (Number(b.grant.amount) || 0) - (Number(a.grant.amount) || 0);
      }
      if (selectedCountry !== 'All') {
        const diff = statusPriority[b.screening.status] - statusPriority[a.screening.status];
        if (diff !== 0) return diff;
      }
      return (b.grant.matchScore ?? 0) - (a.grant.matchScore ?? 0);
    });

    return {
      screenedGrants: withScreening,
      eligibleCount: eligible,
      screenedOutCount: screenedOut,
    };
  }, [
    allAvailableGrants,
    deletedIds,
    searchQuery,
    activePillar,
    selectedCountry,
    amountRange,
    showIneligibleCountries,
    deadlineFilter,
    sortBy,
  ]);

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
  const modalCountryScreening = dossierDecisionGrant
    ? screenGrantCountryEligibility(dossierDecisionGrant, selectedCountry)
    : null;

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header & Auto-Sync Status Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-outline-variant/60 pb-4">
        <div>
          <h1 className="font-display text-[26px] sm:text-[28px] leading-[34px] font-semibold tracking-tight text-on-surface dark:text-white">
            {t('navMatchmaker')}
          </h1>
          <p className="text-[13px] text-on-surface-variant dark:text-slate-300 mt-0.5">
            Current active grants only &bull; Filtered by amount ceiling, country eligibility &amp; deduplicated.
          </p>
        </div>

        {/* Apify Sync & Programmed Crawl Controls */}
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto bg-surface-container-low dark:bg-slate-900 border border-outline-variant/80 rounded-xl px-3 py-1.5 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            <span className="text-on-surface-variant font-medium">
              Sync: <strong className="text-on-surface dark:text-white">{syncTimeDisplay}</strong>
            </span>
          </div>
          <span className="text-outline-variant">|</span>
          <button
            type="button"
            disabled={isSyncingApify}
            onClick={() => runApifyGrantsSync(false)}
            title="Pull & filter latest dataset with your active Amount & Current filters"
            className="p-1 rounded text-primary hover:bg-surface-container transition cursor-pointer disabled:opacity-40 flex items-center gap-1 font-bold text-[11px]"
          >
            {isSyncingApify ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            <span>{isSyncingApify ? 'Syncing...' : 'Force Sync'}</span>
          </button>
          <span className="text-outline-variant">|</span>
          <button
            type="button"
            disabled={isStartingCrawl}
            onClick={handleProgrammedCrawl}
            title="Launch a new targeted Apify crawl excluding /help/, /funders/ & expired listings"
            className="p-1 rounded text-emerald-600 dark:text-emerald-400 hover:bg-surface-container transition cursor-pointer disabled:opacity-40 flex items-center gap-1 font-bold text-[11px]"
          >
            {isStartingCrawl ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Zap className="w-3.5 h-3.5" />
            )}
            <span>{isStartingCrawl ? 'Starting...' : 'Run Targeted Crawl'}</span>
          </button>
        </div>
      </div>

      {/* FILTER, SEARCH, AMOUNT RANGE & COUNTRY SCREENING STRIP */}
      <section className="bg-surface-container-lowest dark:bg-slate-900 border border-outline-variant rounded-xl p-4 space-y-3 shadow-xs">
        <div className="relative">
          <Search className="w-4 h-4 text-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search current grants by funder, sector, or keywords..."
            className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-outline-variant bg-surface-container-lowest dark:bg-slate-950 text-on-surface dark:text-white text-xs placeholder:text-on-surface-variant focus:outline-none focus:ring-1 focus:ring-primary font-body"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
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
            <label className="block text-[10px] font-bold uppercase text-on-surface-variant mb-1 flex items-center gap-1">
              <MapPin className="w-3 h-3 text-primary" />
              <span>Screen Eligibility by Country</span>
            </label>
            <select
              value={selectedCountry}
              onChange={(e) => setSelectedCountry(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-outline-variant bg-surface-container-low text-xs font-semibold cursor-pointer text-primary"
            >
              <option value="All">All Countries (No Country Screening)</option>
              {COUNTRY_OPTIONS.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-on-surface-variant mb-1 flex items-center gap-1">
              <Banknote className="w-3 h-3 text-emerald-600" />
              <span>Grant Amount Range</span>
            </label>
            <select
              value={amountRange}
              onChange={(e) => setAmountRange(e.target.value as AmountRangeKey)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-outline-variant bg-surface-container-low text-xs font-semibold cursor-pointer text-emerald-700 dark:text-emerald-300"
            >
              {(Object.keys(AMOUNT_RANGE_CONFIG) as AmountRangeKey[]).map((key) => (
                <option key={key} value={key}>
                  {AMOUNT_RANGE_CONFIG[key].label}
                </option>
              ))}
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

        {/* Country Eligibility Screening Status Strip */}
        {selectedCountry !== 'All' && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-outline-variant/60 text-xs">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-semibold border border-emerald-500/20">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>
                  Screened for <strong>{selectedCountry}</strong>: {eligibleCount} Current Eligible
                </span>
              </span>
              {screenedOutCount > 0 && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-500/10 text-rose-700 dark:text-rose-300 font-medium border border-rose-500/20">
                  <XCircle className="w-3.5 h-3.5" />
                  <span>{screenedOutCount} Screened Out (Other countries)</span>
                </span>
              )}
            </div>

            {screenedOutCount > 0 && (
              <button
                type="button"
                onClick={() => setShowIneligibleCountries((v) => !v)}
                className="text-[11px] font-bold text-primary hover:underline cursor-pointer"
              >
                {showIneligibleCountries
                  ? 'Hide Screened Out Grants'
                  : `Show ${screenedOutCount} Screened Out`}
              </button>
            )}
          </div>
        )}
      </section>

      {/* ACTIVE GRANTS GRID */}
      {screenedGrants.length > 0 ? (
        <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 items-start">
          {screenedGrants.map(({ grant, screening }) => {
            const isUrgent = (grant.daysLeft ?? 999) <= 30;
            const cleanUrl = sanitizeGrantUrl(grant.portalUrl);
            const isAggregatorLink = isHomepageOrAggregatorUrl(cleanUrl);

            return (
              <article
                key={grant.id}
                className={`bg-surface-container-lowest dark:bg-slate-900 border rounded-xl p-5 flex flex-col justify-between gap-4 shadow-xs transition-all relative group cursor-pointer ${
                  screening.status === 'ineligible'
                    ? 'border-rose-500/40 opacity-80 hover:border-rose-500'
                    : 'border-outline-variant dark:border-slate-800 hover:border-primary/50'
                }`}
                onClick={() => setDossierDecisionGrant(grant)}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-surface-container-low text-primary">
                        {getGrantCategoryLabel(grant)}
                      </span>

                      {selectedCountry !== 'All' ? (
                        <span
                          title={screening.reason}
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded border inline-flex items-center gap-1 ${
                            screening.status === 'direct_match'
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                              : screening.status === 'pan_african_global'
                              ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/25'
                              : screening.status === 'verify_regional'
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/25'
                              : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/25'
                          }`}
                        >
                          {screening.status === 'ineligible' ? (
                            <XCircle className="w-2.5 h-2.5 shrink-0" />
                          ) : screening.status === 'verify_regional' ? (
                            <ShieldAlert className="w-2.5 h-2.5 shrink-0" />
                          ) : (
                            <ShieldCheck className="w-2.5 h-2.5 shrink-0" />
                          )}
                          <span>{screening.label}</span>
                        </span>
                      ) : isAggregatorLink ? (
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

                  <div>
                    <h2 className="font-display text-[15px] leading-snug font-bold text-on-surface dark:text-white group-hover:text-primary transition-colors">
                      {grant.title}
                    </h2>
                    <p className="text-xs font-semibold text-primary mt-0.5">{grant.funder}</p>
                  </div>

                  <p className="text-xs text-on-surface-variant line-clamp-3 leading-relaxed">
                    {grant.summary}
                  </p>

                  {selectedCountry !== 'All' && (
                    <p className="text-[11px] text-on-surface-variant/90 flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-primary shrink-0" />
                      <span className="truncate">{screening.reason}</span>
                    </p>
                  )}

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
        <div className="p-12 text-center text-on-surface-variant text-sm bg-surface-container-lowest dark:bg-slate-900 rounded-xl border border-outline-variant space-y-3">
          <p>
            No current grants matched <strong>{AMOUNT_RANGE_CONFIG[amountRange].label}</strong> for{' '}
            <strong>{selectedCountry}</strong>.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            {amountRange !== 'all' && (
              <button
                type="button"
                onClick={() => setAmountRange('all')}
                className="px-4 py-1.5 rounded-lg border border-outline-variant text-xs font-bold text-primary hover:bg-surface-container cursor-pointer"
              >
                Show All Grant Amounts
              </button>
            )}
            {selectedCountry !== 'All' && (
              <button
                type="button"
                onClick={() => setSelectedCountry('All')}
                className="px-4 py-1.5 rounded-lg border border-outline-variant text-xs font-bold text-primary hover:bg-surface-container cursor-pointer"
              >
                Show All Countries
              </button>
            )}
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL 1: EXECUTIVE OPPORTUNITY BRIEF & 4-PATHWAY DECISION HUB
         ========================================================================= */}
      {dossierDecisionGrant && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface-container-lowest dark:bg-slate-900 rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl border border-outline-variant space-y-5">
            <div className="flex items-start justify-between border-b border-outline-variant pb-4">
              <div className="space-y-1 max-w-2xl">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-primary/10 text-primary uppercase">
                    {getGrantCategoryLabel(dossierDecisionGrant)}
                  </span>
                  {modalCountryScreening && (
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                        modalCountryScreening.status === 'ineligible'
                          ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                          : modalCountryScreening.status === 'verify_regional'
                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      }`}
                    >
                      {modalCountryScreening.label}
                    </span>
                  )}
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
                <span className="text-[10px] uppercase font-bold text-on-surface-variant block">
                  {selectedCountry === 'All' ? 'Eligibility' : `${selectedCountry} Eligibility`}
                </span>
                {modalCountryScreening?.status === 'ineligible' ? (
                  <span className="font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1">
                    <XCircle className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{modalCountryScreening.label}</span>
                  </span>
                ) : modalCountryScreening?.status === 'verify_regional' ? (
                  <span className="font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1">
                    <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                    <span>Verify Region</span>
                  </span>
                ) : (
                  <span className="font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Verified Eligible</span>
                  </span>
                )}
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-on-surface-variant block">Link Status</span>
                <span className={`font-bold ${modalIsAggregator ? 'text-blue-600 dark:text-blue-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                  {modalIsAggregator ? 'Summary / Aggregator' : 'Direct Donor Portal'}
                </span>
              </div>
            </div>

            {modalCountryScreening && selectedCountry !== 'All' && (
              <div
                className={`px-3.5 py-2.5 rounded-xl border text-xs flex items-center gap-2 ${
                  modalCountryScreening.status === 'ineligible'
                    ? 'bg-rose-500/10 border-rose-500/25 text-rose-700 dark:text-rose-300'
                    : modalCountryScreening.status === 'verify_regional'
                    ? 'bg-amber-500/10 border-amber-500/25 text-amber-700 dark:text-amber-300'
                    : 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
                }`}
              >
                <MapPin className="w-4 h-4 shrink-0" />
                <span>
                  <strong>Country Screening ({selectedCountry}):</strong> {modalCountryScreening.reason}
                </span>
              </div>
            )}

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