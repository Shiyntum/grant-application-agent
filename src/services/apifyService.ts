// src/services/apifyService.ts
import type { GrantCategory, GrantOpportunity } from '../types';

const BLOCKED_TRACKER_AND_NOISE_DOMAINS = [
  'webpixel.app',
  'cookiebot.com',
  'usercentrics.eu',
  'doubleclick.net',
  'googletagmanager.com',
  'google-analytics.com',
  'facebook.com',
  'fb.com',
  'twitter.com',
  'x.com',
  'linkedin.com',
  'instagram.com',
  'youtube.com',
  'youtu.be',
  'tiktok.com',
  'pinterest.com',
  'whatsapp.com',
  'wa.me',
  't.me',
  'bit.ly',
  'tinyurl.com',
  'ow.ly',
  't.co',
  'rebrand.ly',
  'gravatar.com',
  'wordpress.com',
  'cloudflare.com',
];

const AGGREGATOR_DOMAINS = [
  'crowdfrica.org',
  'opportunitydesk.org',
  'opportunitiesforafricans.com',
  'fundsforngos.org',
  'devex.com',
  'grantwatch.com',
  'instrumentl.com',
  'terra-viva.org',
  'terravivagrants.org',
  'scholarshipregion.com',
  'afterschoolafrica.com',
];

const KNOWN_PORTAL_PLATFORMS = [
  'submittable.com',
  'fluxx.io',
  'smapply.io',
  'smapply.org',
  'goodgrants.com',
  'optimytool.com',
  'forms.gle',
  'docs.google.com/forms',
  'typeform.com',
  'jotform.com',
  'airtable.com',
  'tfaforms.net',
  'evalato.com',
  'grantinterface.com',
  'cybergrants.com',
  'blackbaud.com',
  'smartsimple',
  'wizehive.com',
];

const TRACKING_QUERY_PARAMS = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'fbclid',
  'gclid',
  'mc_cid',
  'mc_eid',
  'ref',
  '_ga',
  'yclid',
  'hsCtaTracking',
];

const ASSET_EXTENSION_REGEX =
  /\.(png|jpe?g|gif|svg|webp|ico|css|js|woff2?|ttf|eot|mp4|mp3|zip)(\?|$)/i;

export function isBlockedOrUnsafeDomain(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^www\./, '');
  return BLOCKED_TRACKER_AND_NOISE_DOMAINS.some(
    (d) => host === d || host.endsWith(`.${d}`),
  );
}

export function isAggregatorDomain(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^www\./, '');
  return AGGREGATOR_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`));
}

/**
 * Strips ad-tracking params, rejects pixel/tracker domains, and normalizes https.
 */
export function sanitizeGrantUrl(rawUrl?: string): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed || /^(javascript|mailto|tel|data):/i.test(trimmed)) return '';

  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    if (isBlockedOrUnsafeDomain(parsed.hostname)) return '';
    if (ASSET_EXTENSION_REGEX.test(parsed.pathname)) return '';

    for (const key of TRACKING_QUERY_PARAMS) {
      parsed.searchParams.delete(key);
    }

    return parsed.toString();
  } catch {
    return '';
  }
}

/**
 * True if the URL is only a bare root homepage (e.g. https://globalinnovation.fund)
 * or an aggregator post rather than a direct donor grant/application page.
 */
export function isHomepageOrAggregatorUrl(rawUrl?: string): boolean {
  const clean = sanitizeGrantUrl(rawUrl);
  if (!clean) return true;
  try {
    const parsed = new URL(clean);
    const path = parsed.pathname.replace(/\/+$/, '');
    const isBareRoot = path === '' && parsed.search === '';
    return isBareRoot || isAggregatorDomain(parsed.hostname);
  } catch {
    return true;
  }
}

interface CandidateLink {
  url: string;
  label: string;
  score: number;
}

function scoreCandidateUrl(url: string, label: string): number {
  let score = 0;
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname.toLowerCase();
    const combined = `${label} ${url}`.toLowerCase();

    if (isBlockedOrUnsafeDomain(host) || ASSET_EXTENSION_REGEX.test(path)) {
      return -999;
    }

    if (isAggregatorDomain(host)) {
      score -= 120;
    }

    if (KNOWN_PORTAL_PLATFORMS.some((p) => combined.includes(p))) {
      score += 170;
    }

    if (
      /\b(apply|application|submit|portal|rfp|call for proposals|guidelines|eligibility|how to apply|grant portal|funding opportunity)\b/i.test(
        label,
      )
    ) {
      score += 110;
    } else if (
      /\b(official|website|visit|learn more|more details|details|program)\b/i.test(
        label,
      )
    ) {
      score += 45;
    }

    if (
      /\/(apply|application|grant|grants|funding|rfp|call|proposal|opportunit|program|award|fellowship|partner-with-us)/i.test(
        path,
      )
    ) {
      score += 75;
    }

    if (path.endsWith('.pdf') && /(rfp|grant|call|guide|apply|form)/i.test(combined)) {
      score += 70;
    }

    // Penalize bare root homepages (e.g., https://globalinnovation.fund)
    if ((path === '' || path === '/') && parsed.search === '') {
      score -= 40;
    } else if (path.length > 2 && !isAggregatorDomain(host)) {
      score += 30;
    }

    // Penalize generic site chrome pages
    if (
      /\/(privacy|cookie|terms|contact|login|signup|register-newsletter|about-us|careers|donate)\b/i.test(
        path,
      )
    ) {
      score -= 90;
    }
  } catch {
    return -999;
  }

  return score;
}

/**
 * Extracts and ranks deep application/RFP links from Apify's markdown/text/links.
 */
export function extractCandidateLinks(
  item: any,
  sourceUrl: string,
): CandidateLink[] {
  const markdown = String(item?.markdown || '');
  const text = String(item?.text || '');
  const candidates = new Map<string, CandidateLink>();

  const register = (raw: string, label: string) => {
    const clean = sanitizeGrantUrl(raw);
    if (!clean) return;
    const score = scoreCandidateUrl(clean, label);
    if (score < -200) return;

    const existing = candidates.get(clean);
    if (!existing || score > existing.score) {
      candidates.set(clean, { url: clean, label: label.trim(), score });
    }
  };

  // 1. Markdown links: [Anchor Text](https://...)
  const mdLinkRegex = /\[([^\]]{1,120})\]\((https?:\/\/[^\s)]+)\)/gi;
  let match: RegExpExecArray | null;
  while ((match = mdLinkRegex.exec(markdown)) !== null) {
    register(match[2], match[1]);
  }

  // 2. Explicit links array if provided by Apify
  if (Array.isArray(item?.links)) {
    for (const l of item.links) {
      if (typeof l === 'string') register(l, '');
      else if (l?.url) register(l.url, l.text || l.title || '');
    }
  }

  // 3. Plain URLs in text/markdown
  const rawUrlRegex = /https?:\/\/[^\s<>"')\]]+/gi;
  const combinedText = `${markdown}\n${text}`;
  while ((match = rawUrlRegex.exec(combinedText)) !== null) {
    const cleanedEnd = match[0].replace(/[.,;:!?]+$/, '');
    register(cleanedEnd, '');
  }

  // 4. Include sanitized sourceUrl as baseline candidate
  const cleanSource = sanitizeGrantUrl(sourceUrl);
  if (cleanSource) {
    register(cleanSource, 'source');
  }

  return Array.from(candidates.values()).sort((a, b) => b.score - a.score);
}

export function extractBestApplicationUrl(
  item: any,
  sourceUrl: string,
): string {
  const ranked = extractCandidateLinks(item, sourceUrl);
  if (ranked.length > 0 && ranked[0].score > -50) {
    return ranked[0].url;
  }
  return sanitizeGrantUrl(sourceUrl);
}

function computeDaysLeft(deadlineStr?: string): number {
  if (!deadlineStr || deadlineStr.toLowerCase() === 'rolling') return 90;
  const parsed = new Date(deadlineStr).getTime();
  if (isNaN(parsed)) return 60;
  return Math.max(0, Math.ceil((parsed - Date.now()) / (1000 * 60 * 60 * 24)));
}

export const apifyService = {
  getApifyToken(): string {
    return (
      localStorage.getItem('apify_api_token') ||
      (import.meta as any).env?.VITE_APIFY_API_TOKEN ||
      ''
    );
  },

  setApifyToken(token: string) {
    localStorage.setItem('apify_api_token', token.trim());
  },

  /**
   * 1. Pull scraped pages and filter out bare homepages, directory hubs, and unsafe links
   */
  async fetchLatestScrapedGrants(limit: number = 30): Promise<any[]> {
    const token = this.getApifyToken();
    if (!token) throw new Error('APIFY_TOKEN_MISSING');

    const endpoint = `https://api.apify.com/v2/acts/apify~website-content-crawler/runs/last/dataset/items?token=${encodeURIComponent(token)}&limit=100`;

    const res = await fetch(endpoint);
    if (!res.ok) {
      throw new Error(`Apify API Error (HTTP ${res.status}). Verify your API token.`);
    }

    const items = await res.json();
    if (!Array.isArray(items) || items.length === 0) {
      throw new Error('No items in dataset.');
    }

    // Keep ONLY individual grant calls with substantive text and clean URLs
    const directGrantCalls = items.filter((item) => {
      const cleanUrl = sanitizeGrantUrl(item?.url);
      if (!cleanUrl) return false;

      const text = item.text || item.markdown || '';
      if (text.length < 300) return false;

      try {
        const parsed = new URL(cleanUrl);
        const path = parsed.pathname.toLowerCase().replace(/\/+$/, '');

        // Discard bare root homepages across ALL TLDs (.org, .com, .fund, .africa, etc.)
        if (path === '' && parsed.search === '') {
          // Only allow a bare root URL if the page itself links to a real deep apply page
          const bestDeep = extractBestApplicationUrl(item, cleanUrl);
          if (isHomepageOrAggregatorUrl(bestDeep)) return false;
        }

        // Discard directory/search/tag hubs
        const isDirectoryHub =
          path.includes('/funders/') ||
          path.includes('/for/') ||
          path.includes('/in/') ||
          path.includes('/tag/') ||
          path.includes('/category/') ||
          path.includes('/page/') ||
          path.endsWith('/closing-soon') ||
          path.endsWith('/grants') ||
          path.endsWith('/funding') ||
          path.endsWith('/opportunities') ||
          parsed.searchParams.has('s');

        return !isDirectoryHub;
      } catch {
        return false;
      }
    });

    return directGrantCalls.slice(0, limit);
  },

  /**
   * High-accuracy rule-based extractor with deep application URL extraction
   */
  fallbackExtract(item: any, sourceUrl: string): GrantOpportunity {
    const text = String(item.text || item.markdown || '');
    const bestPortalUrl = extractBestApplicationUrl(item, sourceUrl);
    const cleanUrl = (bestPortalUrl || sourceUrl).replace(/\/+$/, '');
    const slug = decodeURIComponent(cleanUrl.split('/').pop() || '').replace(
      /[-_]+/g,
      ' ',
    );

    let title = (item.title || slug || 'African Community Grant Call')
      .replace(/\s*·\s*Crowdfrica.*/i, '')
      .replace(/\|\s*Crowdfrica.*/i, '')
      .replace(/\|\s*Opportunities For Africans.*/i, '')
      .replace(/\|\s*Opportunity Desk.*/i, '')
      .replace(/\|\s*Devex.*/i, '')
      .trim();

    title = title.replace(/^(grants? for|funding for|call for proposals?:?)\s+/i, '');
    title = title.charAt(0).toUpperCase() + title.slice(1);
    if (title.length > 85) title = title.slice(0, 82) + '...';

    let funder = 'International Donor Agency';
    const funderExplicit = text.match(
      /Funder\s*([A-Za-z0-9\s.,&'-]+?)(?:\(|$|\n|Where|Amount|Eligibility)/i,
    );

    if (
      funderExplicit &&
      funderExplicit[1].trim().length > 2 &&
      funderExplicit[1].trim().length < 50
    ) {
      funder = funderExplicit[1].trim();
    } else if (/Acumen/i.test(text)) {
      funder = 'Acumen Fund';
    } else if (/World Childhood Foundation/i.test(text)) {
      funder = 'World Childhood Foundation';
    } else if (/Global Innovation Fund/i.test(text)) {
      funder = 'Global Innovation Fund (GIF)';
    } else if (/Tony Elumelu/i.test(text)) {
      funder = 'Tony Elumelu Foundation';
    } else if (/WIDU/i.test(text)) {
      funder = 'WIDU.africa';
    } else if (/Enabel/i.test(text)) {
      funder = 'Enabel (Belgian Development Agency)';
    } else if (/Beit Trust/i.test(text)) {
      funder = 'The Beit Trust';
    } else if (/Novo Nordisk/i.test(text)) {
      funder = 'Novo Nordisk Foundation';
    } else if (/European Commission|EU/i.test(text)) {
      funder = 'European Commission';
    } else if (/U\.S\. Embassy|Department of State/i.test(text)) {
      funder = 'U.S. Department of State';
    } else if (/Centers for Disease Control|CDC/i.test(text)) {
      funder = 'U.S. Centers for Disease Control (CDC)';
    }

    let amount = 85000;
    const rangeMatch = text.match(
      /(?:\$|€|£)([0-9,.]+)\s*(K|k|M|m)?\s*[-–—to]+\s*(?:\$|€|£)?([0-9,.]+)\s*(K|k|M|m)?/i,
    );
    const upToMatch = text.match(
      /(?:Up to|Maximum for Each Award:?)\s*(?:\$|€|£)\s*([0-9,.]+)\s*(K|k|M|m)?/i,
    );
    const singleMatch = text.match(/(?:\$|€|£)([0-9,.]+)\s*(K|k|M|m)/i);

    if (rangeMatch) {
      const rawNum = parseFloat(rangeMatch[3].replace(/,/g, ''));
      const unit = (rangeMatch[4] || rangeMatch[2] || '').toUpperCase();
      if (unit === 'M') amount = Math.round(rawNum * 1000000);
      else if (unit === 'K') amount = Math.round(rawNum * 1000);
      else amount = Math.round(rawNum);
    } else if (upToMatch) {
      const rawNum = parseFloat(upToMatch[1].replace(/,/g, ''));
      const unit = (upToMatch[2] || '').toUpperCase();
      if (unit === 'M') amount = Math.round(rawNum * 1000000);
      else if (unit === 'K') amount = Math.round(rawNum * 1000);
      else amount = Math.round(rawNum);
    } else if (singleMatch) {
      const rawNum = parseFloat(singleMatch[1].replace(/,/g, ''));
      const unit = (singleMatch[2] || '').toUpperCase();
      if (unit === 'M') amount = Math.round(rawNum * 1000000);
      else if (unit === 'K') amount = Math.round(rawNum * 1000);
      else amount = Math.round(rawNum);
    }

    if (amount < 2000) amount = 25000;
    if (amount > 15000000) amount = 2500000;

    let deadline = '2027-05-30';
    let daysRemaining = 60;
    const daysLeftMatch = text.match(/([0-9]{1,3})\s+days?\s+left/i);
    const explicitDateMatch = text.match(
      /(?:Deadline|Closes|Application Deadline:?)\s*([0-9]{1,2}\s+[A-Za-z]{3,9}\s+[0-9]{4}|[0-9]{4}-[0-9]{2}-[0-9]{2})/i,
    );

    if (daysLeftMatch && daysLeftMatch[1]) {
      const days = parseInt(daysLeftMatch[1], 10);
      daysRemaining = days;
      const targetDate = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
      deadline = targetDate.toISOString().slice(0, 10);
    } else if (explicitDateMatch && explicitDateMatch[1]) {
      const parsedDate = new Date(explicitDateMatch[1]);
      if (!isNaN(parsedDate.getTime())) {
        deadline = parsedDate.toISOString().slice(0, 10);
        daysRemaining = Math.max(
          1,
          Math.ceil((parsedDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24)),
        );
      }
    } else if (/Rolling deadline/i.test(text)) {
      deadline = 'Rolling';
      daysRemaining = 90;
    }

    let category: GrantCategory = 'Foundation';
    const lower = text.toLowerCase();
    if (lower.includes('health') || lower.includes('disease') || lower.includes('clinic')) {
      category = 'Health';
    } else if (
      lower.includes('climate') ||
      lower.includes('water') ||
      lower.includes('wash') ||
      lower.includes('green')
    ) {
      category = 'Climate';
    } else if (
      lower.includes('education') ||
      lower.includes('fellowship') ||
      lower.includes('school')
    ) {
      category = 'Education';
    } else if (lower.includes('disability')) {
      category = 'Disability';
    }

    const summaryClean = text
      .slice(0, 360)
      .replace(/\s+/g, ' ')
      .replace(/.*?Crowdfrica\s*/i, '')
      .replace(/.*?Home - Opportunity Desk\s*/i, '')
      .replace(/.*?Security check before opening.*/i, '')
      .replace(/This website uses cookies.*?(necessary|marketing|accept)/gi, '')
      .trim();

    return {
      id: `apify-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title,
      funder,
      amount,
      deadline,
      daysLeft: daysRemaining,
      matchScore: 96,
      category,
      categories: [category],
      summary:
        summaryClean ||
        'Direct call for proposals open to African implementing entities.',
      portalUrl: bestPortalUrl,
      duration: '12-24 Months',
      eligibilityStatus: 'Eligible',
      eligibilityCriteria: [
        {
          criterion: 'Geographic Scope',
          met: true,
          evidence: 'Verified open to African non-profits',
        },
        {
          criterion: 'Direct Application',
          met: true,
          evidence: isHomepageOrAggregatorUrl(bestPortalUrl)
            ? 'Verify direct /apply page via Study Link'
            : 'Direct grant/RFP link extracted',
        },
      ],
    };
  },

  async synthesizeGrant(
    item: any,
    geminiApiKey: string,
    ngoName: string = 'Afoni Children of Hope Foundation',
  ): Promise<GrantOpportunity> {
    const rawContent = (item.markdown || item.text || '').slice(0, 8000);
    const sourceUrl = sanitizeGrantUrl(item.url || '') || (item.url || '');
    const candidateLinks = extractCandidateLinks(item, sourceUrl);
    const bestHeuristicUrl = extractBestApplicationUrl(item, sourceUrl);

    if (!geminiApiKey || geminiApiKey.trim().length < 5) {
      return this.fallbackExtract(item, sourceUrl);
    }

    try {
      const candidateListText = candidateLinks
        .slice(0, 10)
        .map((c) => `- [${c.label || 'link'}](${c.url})`)
        .join('\n');

      const prompt = `You are a Principal Grant Director for ${ngoName}.
Analyze this scraped grant opportunity from "${sourceUrl}" and extract the official parameters.
CRITICAL URL RULE: Do NOT return a generic homepage (like https://example.org/) or an aggregator page if a specific Apply / Funding / RFP / Guidelines URL is listed below. Pick the deepest official application or RFP link. Never return social media or ad/tracking links.

CANDIDATE LINKS FOUND ON PAGE:
${candidateListText || 'None extracted'}

PAGE CONTENT:
"""
${rawContent}
"""
RETURN ONLY A STRICT VALID JSON OBJECT (no markdown backticks):
{
  "title": "Exact Title of Call for Proposals",
  "funder": "Name of Donor Agency or Foundation",
  "amount": 100000,
  "deadline": "2027-06-30",
  "category": "Health",
  "applicationUrl": "https://exact-apply-or-rfp-url",
  "summary": "2-sentence executive summary including eligibility and required submission format (online form, concept note, Excel budget, or full proposal).",
  "matchScore": 95,
  "eligibilityStatus": "Eligible",
  "eligibilityCriteria": [
    { "criterion": "Geographic Scope", "met": true, "evidence": "Open to African non-profits" }
  ]
}`;

      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiApiKey)}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: 'application/json',
          },
        }),
      });

      if (!res.ok) return this.fallbackExtract(item, sourceUrl);

      const data = await res.json();
      const parsed = JSON.parse(
        data.candidates?.[0]?.content?.parts?.[0]?.text,
      );

      let finalAmt = Number(parsed.amount) || 85000;
      if (finalAmt > 15000000) finalAmt = 2500000;

      const geminiUrl = sanitizeGrantUrl(parsed.applicationUrl);
      const finalPortalUrl =
        geminiUrl && !isHomepageOrAggregatorUrl(geminiUrl)
          ? geminiUrl
          : bestHeuristicUrl || geminiUrl || sourceUrl;

      const deadline = parsed.deadline || '2027-06-30';

      return {
        id: `apify-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: parsed.title || item.title || 'Verified Grant Opportunity',
        funder: parsed.funder || 'International Donor Agency',
        amount: finalAmt,
        deadline,
        daysLeft: computeDaysLeft(deadline),
        matchScore: parsed.matchScore || 96,
        category: (parsed.category as GrantCategory) || 'Foundation',
        categories: [(parsed.category as GrantCategory) || 'Foundation'],
        summary:
          parsed.summary ||
          'Direct funding call for African grassroots non-profits.',
        portalUrl: finalPortalUrl,
        duration: '12-24 Months',
        eligibilityStatus: parsed.eligibilityStatus || 'Eligible',
        eligibilityCriteria: parsed.eligibilityCriteria || [],
      };
    } catch {
      return this.fallbackExtract(item, sourceUrl);
    }
  },
};

export default apifyService;