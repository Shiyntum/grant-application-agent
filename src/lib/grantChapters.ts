import type {
  GrantChapter,
  GrantChapterId,
  LanguageCode,
  NgoProfile,
} from '../types';

export interface ChapterBlueprint {
  chapterNumber: GrantChapterId;
  titleEn: string;
  titleFr: string;
  subtitleEn: string;
  subtitleFr: string;
  targetPages: number;
  focusEn: string;
  focusFr: string;
}

export const GRANT_CHAPTER_BLUEPRINTS: ChapterBlueprint[] = [
  {
    chapterNumber: 1,
    titleEn: 'Executive Summary & Organizational Background',
    titleFr: 'Résumé exécutif & présentation de l’organisation',
    subtitleEn: 'Vision, track record, governance & institutional readiness',
    subtitleFr: 'Vision, bilan terrain, gouvernance et capacité institutionnelle',
    targetPages: 4,
    focusEn:
      'Compelling opening narrative, request amount & period, legal/tax credentials, audited leadership & field history from Knowledge Vault.',
    focusFr:
      'Ouverture narrative incarnée, montant demandé, statut juridique, gouvernance et historique vérifié issu du coffre documentaire.',
  },
  {
    chapterNumber: 2,
    titleEn: 'Problem Statement & Needs Assessment',
    titleFr: 'Problématique & évaluation des besoins',
    subtitleEn: 'Baseline gaps, community evidence & urgency of intervention',
    subtitleFr: 'Écarts de base, réalités terrain et urgence de l’intervention',
    targetPages: 5,
    focusEn:
      'Root causes, geographic/demographic vulnerabilities, field assessment data, and why existing infrastructure falls short.',
    focusFr:
      'Causes structurelles, vulnérabilités territoriales, données de terrain et insuffisances des dispositifs actuels.',
  },
  {
    chapterNumber: 3,
    titleEn: 'Project Methodology & Implementation Plan',
    titleFr: 'Méthodologie du projet & plan de mise en œuvre',
    subtitleEn: 'Phased workplan, technical architecture & local ownership',
    subtitleFr: 'Calendrier par phases, architecture technique et appropriation locale',
    targetPages: 6,
    focusEn:
      'Detailed Phase 1–3 operational execution, staffing plan, risk mitigation matrix, community governance boards, and training design.',
    focusFr:
      'Exécution opérationnelle phases 1–3, équipe projet, gestion des risques, comités locaux et ingénierie de formation.',
  },
  {
    chapterNumber: 4,
    titleEn: 'Impact Metrics, Logic Framework & Statistics Integration',
    titleFr: 'Indicateurs d’impact, cadre logique & statistiques intégrées',
    subtitleEn: 'Inputs, outputs, outcomes & verified quantitative baselines',
    subtitleFr: 'Intrants, extrants, résultats et données chiffrées vérifiées',
    targetPages: 5,
    focusEn:
      'Theory of Change, full Logical Framework (Inputs -> Activities -> Outputs -> Outcomes -> Impact), and statistical benchmarks cited directly from Knowledge Vault.',
    focusFr:
      'Théorie du changement, cadre logique complet et intégration rigoureuse des indicateurs statistiques du coffre documentaire.',
  },
  {
    chapterNumber: 5,
    titleEn: 'Detailed Budget Breakdown & Financial Sustainability',
    titleFr: 'Budget détaillé & viabilité financière',
    subtitleEn: 'Line-item narrative, cost-efficiency & post-grant continuity',
    subtitleFr: 'Justification budgétaire, efficience des coûts et pérennité',
    targetPages: 5,
    focusEn:
      'Comprehensive line-item justification matching totalBudget, unit-cost benchmarks, program-to-overhead efficiency ratio, and post-grant local revenue/reserve sustainability.',
    focusFr:
      'Justification ligne par ligne alignée sur totalBudget, coûts unitaires, ratio programme/frais généraux et mécanismes de pérennisation.',
  },
  {
    chapterNumber: 6,
    titleEn: 'Evaluation, Monitoring & Appendices',
    titleFr: 'Suivi-évaluation, gouvernance & annexes',
    subtitleEn: 'M&E cadence, audit compliance & supporting documentation',
    subtitleFr: 'Dispositif de suivi-évaluation, conformité et pièces annexes',
    targetPages: 5,
    focusEn:
      'Quarterly M&E telemetry cadence, independent audit protocol, ethics & safeguarding commitments, and indexed Knowledge Vault appendices.',
    focusFr:
      'Cadence trimestrielle de suivi-évaluation, protocole d’audit indépendant, sauvegarde et liste des annexes du coffre documentaire.',
  },
];

export interface ExtractedVaultMetric {
  label: string;
  source: string;
}

export function extractVaultStatistics(
  ngoProfile: NgoProfile,
  orgProfileText: string,
): ExtractedVaultMetric[] {
  const metrics: ExtractedVaultMetric[] = [];
  const seen = new Set<string>();

  const pushMetric = (label: string, source: string) => {
    const clean = label.trim();
    if (!clean || seen.has(clean.toLowerCase())) return;
    seen.add(clean.toLowerCase());
    metrics.push({ label: clean, source });
  };

  if (ngoProfile.operatingBudget) {
    pushMetric(
      `Audited Budget: ${ngoProfile.operatingBudget}`,
      'Organization Record',
    );
  }
  if (ngoProfile.overheadRatio) {
    pushMetric(
      `Efficiency Ratio: ${ngoProfile.overheadRatio}`,
      'Organization Record',
    );
  }
  if (ngoProfile.foundedYear) {
    const years = Math.max(1, 2026 - ngoProfile.foundedYear);
    pushMetric(
      `Founded ${ngoProfile.foundedYear} (${years}+ yrs field history)`,
      'Organization Record',
    );
  }

  const statRegex =
    /(?:\$?\d[\d,.]*\s*(?:M|K|million|milliards?|%|residents|élèves|students|stations|villages|écoles|schools|operators|technicians|enseignants|teachers|clinics|years?|ans|months?|mois)\b|\b\d{1,3}(?:,\d{3})+\+?\b|\b\d+(?:\.\d+)?%\b|\$\d[\d,.]*[MK]?\b)/gi;

  const extractFromText = (text: string, sourceName: string) => {
    const matches = text.match(statRegex) || [];
    for (const m of matches) {
      pushMetric(m, sourceName);
    }
  };

  extractFromText(orgProfileText, 'Organization Profile');
  for (const doc of ngoProfile.documents) {
    if (doc.summary) {
      extractFromText(doc.summary, doc.name);
    }
  }

  return metrics.slice(0, 14);
}

export function buildInitialChaptersForProposal(params: {
  title: string;
  funderName: string;
  requestedAmount: string;
  duration: string;
  executiveSummary: string;
  projectPlan: { phaseLabel: string; title: string; summary: string }[];
  budget: { category: string; description: string; amount: number }[];
  ngoProfile: NgoProfile;
  language?: LanguageCode | 'bilingual';
}): GrantChapter[] {
  const isFr = params.language === 'fr';
  const metrics = extractVaultStatistics(
    params.ngoProfile,
    params.ngoProfile.missionNarrative,
  )
    .slice(0, 4)
    .map((m) => `${m.label} (${m.source})`);

  const docNames = params.ngoProfile.documents
    .map((d) => d.name)
    .slice(0, 4)
    .join(', ');

  return (GRANT_CHAPTER_BLUEPRINTS || []).map((bp) => {
    let summaryNarrative = '';
    let subsections: { heading: string; body: string }[] = [];

    if (bp.chapterNumber === 1) {
      summaryNarrative = params.executiveSummary;
      subsections = [
        {
          heading: isFr
            ? '1.1 Synthèse de la demande & alignement stratégique'
            : '1.1 Funding Request & Strategic Alignment',
          body: isFr
            ? `${params.ngoProfile.legalName} sollicite ${params.requestedAmount} sur ${params.duration} auprès de ${params.funderName} pour déployer « ${params.title} ».`
            : `${params.ngoProfile.legalName} requests ${params.requestedAmount} over ${params.duration} from ${params.funderName} to execute "${params.title}".`,
        },
        {
          heading: isFr
            ? '1.2 Capacité institutionnelle & gouvernance'
            : '1.2 Organizational Background & Governance',
          body: params.ngoProfile.missionNarrative,
        },
      ];
    } else if (bp.chapterNumber === 2) {
      summaryNarrative = isFr
        ? `Les districts cibles font face à des déficits documentés d'accès durable aux services essentiels, aggravés par la variabilité climatique et le manque de maintenance locale.`
        : `Partner communities face persistent infrastructure reliability gaps driven by climate shocks, seasonal scarcity, and limited local maintenance capital.`;
      subsections = [
        {
          heading: isFr ? '2.1 Diagnostic de terrain' : '2.1 Baseline Field Evidence',
          body: isFr
            ? `Nos relevés terrain (${params.ngoProfile.headquartersLocation}) confirment l'urgence d'une approche décentralisée portée par les comités locaux.`
            : `Field assessments across ${params.ngoProfile.headquartersLocation} show that hardware-only interventions fail without salaried local technicians and transparent governance.`,
        },
        {
          heading: isFr ? '2.2 Populations prioritaires' : '2.2 Target Beneficiaries & Equity',
          body: isFr
            ? `Priorité donnée aux ménages ruraux, aux écoles publiques et aux centres de santé communautaires.`
            : `Program selection prioritizes underserved rural households, public schools, and community clinics.`,
        },
      ];
    } else if (bp.chapterNumber === 3) {
      summaryNarrative = isFr
        ? `La mise en œuvre s'articule en trois phases séquencées sur ${params.duration}, associant ingénierie de terrain et transfert de compétences.`
        : `Delivery unfolds across three sequenced operational phases over ${params.duration}, pairing field engineering with accredited local stewardship.`;
      subsections = (params.projectPlan || []).map((p, idx) => ({
        heading: `3.${idx + 1} ${p.phaseLabel} — ${p.title}`,
        body: p.summary,
      }));
    } else if (bp.chapterNumber === 4) {
      summaryNarrative = isFr
        ? `Le cadre logique relie chaque dollar investi à des indicateurs vérifiables issus du coffre documentaire (${docNames || 'archives ONG'}).`
        : `Our Logic Framework links direct inputs to verified outcome targets anchored in historical Knowledge Vault benchmarks (${docNames || 'Organization Records'}).`;
      subsections = [
        {
          heading: isFr
            ? '4.1 Cadre logique (Intrants → Extrants → Impact)'
            : '4.1 Theory of Change & Logic Matrix',
          body: isFr
            ? `Intrants : ${params.requestedAmount} et équipe technique dédiée · Extrants : infrastructures opérationnelles et opérateurs certifiés · Impact : amélioration durable des indicateurs de santé et de résilience.`
            : `Inputs: ${params.requestedAmount} + field engineering team · Outputs: commissioned installations & certified local technicians · Outcomes: measurable operational uptime & community health gains.`,
        },
        {
          heading: isFr
            ? '4.2 Statistiques historiques intégrées'
            : '4.2 Verified Knowledge Vault Benchmarks',
          body: metrics.join(' · ') || params.ngoProfile.operatingBudget,
        },
      ];
    } else if (bp.chapterNumber === 5) {
      summaryNarrative = isFr
        ? `Budget consolidé de ${params.requestedAmount} respectant le ratio d'efficience vérifié (${params.ngoProfile.overheadRatio}).`
        : `Consolidated ${params.requestedAmount} budget aligned with audited organizational efficiency (${params.ngoProfile.overheadRatio}) and long-term local reserve planning.`;
      subsections = (params.budget || []).map((b, idx) => ({
        heading: `5.${idx + 1} ${b.category} ($${(Number(b.amount) || 0).toLocaleString()})`,
        body: b.description,
      }));
    } else {
      summaryNarrative = isFr
        ? `Dispositif trimestriel de suivi-évaluation, audits financiers indépendants et pièces justificatives indexées.`
        : `Quarterly M&E cadence, independent GAAP audit oversight, safeguarding protocols, and verified Knowledge Vault appendices.`;
      subsections = [
        {
          heading: isFr
            ? '6.1 Plan de suivi-évaluation & audits'
            : '6.1 Monitoring Cadence & Independent Audit',
          body: isFr
            ? `Rapports trimestriels d'activité, suivi télémétrique continu et audit financier annuel transmis au bailleur.`
            : `Quarterly narrative and telemetry reporting paired with annual independent financial audit verification.`,
        },
        {
          heading: isFr
            ? '6.2 Annexes du coffre documentaire'
            : '6.2 Indexed Knowledge Vault Appendices',
          body: docNames || 'Tax Determination Letter, Audited Financials, Master Budget',
        },
      ];
    }

    const fullChapterText = [
      summaryNarrative,
      ...(subsections || []).map((s) => `${s.heading} ${s.body}`),
    ].join(' ');

    return {
      chapterNumber: bp.chapterNumber,
      title: isFr ? bp.titleFr : bp.titleEn,
      subtitle: isFr ? bp.subtitleFr : bp.subtitleEn,
      targetPages: bp.targetPages,
      status: 'compiled',
      wordCount: fullChapterText.trim().split(/\s+/).filter(Boolean).length,
      summaryNarrative,
      subsections,
      injectedMetrics: metrics,
      generatedAt: new Date().toISOString(),
    };
  });
}
