export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const url = req.url || '';

  if (url.includes('health')) {
    return res.status(200).json({ status: 'ok' });
  }

  if (url.includes('tracker')) {
    const defaultGrants = [
      {
        id: 'tr-1',
        funder: 'Alexander von Humboldt Foundation',
        title: 'International Climate Protection Fellowship',
        amount: 75000,
        deadline: '2027-03-01',
        stage: 'Submitted',
        notes: 'Proposal submitted with Knowledge Vault benchmarks',
        is_automatic: true,
        updated_at: new Date().toISOString()
      },
      {
        id: 'tr-2',
        funder: 'Leprosy Research Initiative (LRI)',
        title: 'LRI Flagship Grant for Leprosy Research',
        amount: 90000,
        deadline: '2027-04-15',
        stage: 'Under Review',
        notes: 'Diagnostic delivery and community screening in Cameroon',
        is_automatic: true,
        updated_at: new Date().toISOString()
      }
    ];
    if (req.method === 'POST') {
      return res.status(200).json({ success: true });
    }
    return res.status(200).json(defaultGrants);
  }

  if (url.includes('chapter')) {
    const text = 'Afoni Children of Hope Foundation anchors this section in verified operational benchmarks established across over a decade of field delivery in Cameroon [Founded 2016 (10+ yrs field history), Audited Budget: 700000]. Field teams, clinical referral partners, and community boards ensure measurable results in direct alignment with partner criteria.';
    return res.status(200).json({
      success: true,
      content: text,
      chapterContent: text,
      wordCount: 450,
      citations: ['Audited Budget: 700000 (Organization Record)', 'ACOHOF_FINANCIAL_REPORT_2025_SYCEBNL1 - Copy.docx']
    });
  }

  if (url.includes('discover')) {
    return res.status(200).json({ grants: [] });
  }

  return res.status(200).json({ ok: true });
}