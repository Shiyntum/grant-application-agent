const fs = require('fs');

let code = fs.readFileSync('api/index.ts', 'utf8');

// Institutional Role Directives based on Chapter Number
const rolePromptSnippet = `
function getSpecialistRoleInstruction(chapterNumber: number): string {
  switch(chapterNumber) {
    case 1:
      return "ROLE: CHIEF PROPOSAL STRATEGIST. Draft an authoritative, high-level Executive Summary & Organizational Readiness statement. Emphasize operational track record, institutional governance, and alignment with funder priorities.";
    case 2:
      return "ROLE: FIELD NEEDS ANALYST. Draft a rigorous Problem Statement & Needs Assessment. Ground the narrative in baseline field evidence, acute community vulnerabilities, and the operational urgency of intervention.";
    case 3:
      return "ROLE: TECHNICAL PROGRAM ARCHITECT. Draft a detailed Project Methodology & Implementation Plan. Detail phases, technical engineering specs, local technician training, community governance, and supply chain staging.";
    case 4:
      return "ROLE: SENIOR M&E SPECIALIST. Build an authentic OECD-DAC / Adaptation Fund Results Framework (LogFrame). Return a logFrame array with at least 4 structured rows covering components, outcomes, concrete indicators, baselines, targets, means of verification, and assumptions.";
    case 5:
      return "ROLE: CHIEF FINANCIAL OFFICER. Build a comprehensive Activity-Based Budget schedule and Tranche Disbursement schedule. Return an activityBudget array (at least 6 detailed line items with unitType, unitQuantity, unitCost, and totalCost) and a disbursementSchedule array (3-4 tranches totaling 100%).";
    case 6:
      return "ROLE: ESG & COMPLIANCE OFFICER. Build an Environmental & Social Safeguards Risk Assessment matrix and M&E oversight plan. Return a safeguardsMatrix array with at least 4 assessment rows covering Law Compliance, Access & Equity, Marginalized Groups, and Gender Equality.";
    default:
      return "ROLE: SENIOR GRANT WRITER.";
  }
}
`;

if (!code.includes('getSpecialistRoleInstruction')) {
  code = code.replace('function getWritingConstitution', rolePromptSnippet + '\nfunction getWritingConstitution');
}

// Inject role instruction into the prompt
code = code.replace(
  'systemInstruction: `You are drafting Chapter',
  'systemInstruction: `${getSpecialistRoleInstruction(chapterNumber)}\\n\\nYou are drafting Chapter'
);

fs.writeFileSync('api/index.ts', code);
fs.writeFileSync('server.ts', code);
console.log('Successfully updated AI backend with 5 specialist writing roles!');