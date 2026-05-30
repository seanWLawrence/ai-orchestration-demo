import { roleSummarySchema, type RoleSummary } from './validation';

const SKILL_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\breact\b/i, label: 'React' },
  { pattern: /\bnext\.js\b|\bnextjs\b/i, label: 'Next.js' },
  { pattern: /\btypescript\b/i, label: 'TypeScript' },
  { pattern: /\bnode(?:\.js)?\b/i, label: 'Node.js' },
  { pattern: /\bpostgres(?:ql)?\b/i, label: 'PostgreSQL' },
  { pattern: /\bprisma\b/i, label: 'Prisma' },
  { pattern: /\bdrizzle\b/i, label: 'Drizzle' },
  { pattern: /\baws\b/i, label: 'AWS' },
  { pattern: /\bgcp\b/i, label: 'GCP' },
  { pattern: /\bterraform\b/i, label: 'Terraform' },
  { pattern: /\bkubernetes\b|\bk8s\b/i, label: 'Kubernetes' },
  { pattern: /\blanggraph\b/i, label: 'LangGraph' },
  { pattern: /\blangchain\b/i, label: 'LangChain' },
  { pattern: /\bai\b|\bllm\b|\bgenai\b|\bgenerative ai\b/i, label: 'AI/LLM systems' },
  { pattern: /\bapi\b/i, label: 'API design' },
  { pattern: /\bsystem design\b/i, label: 'System design' },
  { pattern: /\bdistributed systems?\b/i, label: 'Distributed systems' },
  { pattern: /\btesting\b|\bjest\b|\bvitest\b|\bcypress\b/i, label: 'Testing' },
  { pattern: /\bgraphql\b/i, label: 'GraphQL' },
  { pattern: /\brust\b/i, label: 'Rust' },
  { pattern: /\bpython\b/i, label: 'Python' },
];

const THEME_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /ownership|own the|end-to-end|end to end/i, label: 'ownership' },
  { pattern: /collaborat|partner with|cross-functional/i, label: 'cross-functional collaboration' },
  { pattern: /scale|scalability|high traffic|performance/i, label: 'scaling and performance' },
  { pattern: /reliability|resilience|failure mode|incident/i, label: 'reliability and failure handling' },
  { pattern: /trade[- ]?off|latency|throughput/i, label: 'tradeoffs' },
  { pattern: /debug|troubleshoot|root cause/i, label: 'debugging' },
  { pattern: /mento?r|lead|influence/i, label: 'leadership and mentorship' },
  { pattern: /customer|user impact|user-facing/i, label: 'user impact' },
  { pattern: /platform|infrastructure|infrastructure as code/i, label: 'platform thinking' },
  { pattern: /ai|llm|agent|orchestration/i, label: 'AI orchestration' },
];

const ETHOS_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /mission[- ]driven/i, label: 'mission-driven' },
  { pattern: /fast[- ]paced/i, label: 'fast-paced' },
  { pattern: /high[- ]ownership|ownership mindset/i, label: 'high ownership' },
  { pattern: /customer[- ]obsessed|customer first/i, label: 'customer-focused' },
  { pattern: /inclusive|diverse|equity/i, label: 'inclusive culture' },
  { pattern: /data[- ]driven/i, label: 'data-driven' },
  { pattern: /craft|quality|excellence/i, label: 'craft and quality' },
];

const SENIORITY_HINTS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\bintern\b/i, label: 'intern' },
  { pattern: /\bjunior\b|\bentry[- ]level\b|\bnew grad\b/i, label: 'junior' },
  { pattern: /\bmid[- ]level\b|\bsoftware engineer ii\b/i, label: 'mid-level' },
  { pattern: /\bsenior\b/i, label: 'senior' },
  { pattern: /\bstaff\b/i, label: 'staff' },
  { pattern: /\bprincipal\b/i, label: 'principal' },
  { pattern: /\blead\b/i, label: 'lead' },
  { pattern: /\bmanager\b/i, label: 'manager' },
];

function normalizeLine(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function normalizeTextForAnalysis(value: string): string {
  return value
    .replace(/\r/g, '')
    .split('\n')
    .map((line) => normalizeLine(line))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function uniqueLabels(labels: string[]): string[] {
  return [...new Set(labels)].filter(Boolean);
}

function stripCommonDecorations(text: string): string {
  return text
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\([^)]{0,120}\)/g, ' ')
    .replace(/\bapply now\b/gi, ' ')
    .replace(/\bjob description\b/gi, ' ')
    .replace(/\bfull[- ]time\b/gi, ' ');
}

function detectTitleFromText(text: string): string | null {
  const lines = text
    .split(/\n+/)
    .map((line) => normalizeLine(line))
    .filter(Boolean);

  const likelyTitle = lines.find((line) => {
    const wordCount = line.split(/\s+/).length;
    return wordCount >= 2 && wordCount <= 12 && /engineer|developer|architect|manager|scientist|designer|analyst|lead|director|product|platform|ml|machine learning|ai/i.test(line);
  });

  return likelyTitle ?? null;
}

function detectTitleFromUrl(sourceUrl: string): string | null {
  try {
    const parsed = new URL(sourceUrl);
    const slug = parsed.pathname.split('/').filter(Boolean).at(-1);
    if (!slug) return null;
    const candidate = slug
      .replace(/[-_]+/g, ' ')
      .replace(/\b\w/g, (match) => match.toUpperCase())
      .trim();
    return candidate.length > 2 ? candidate : null;
  } catch {
    return null;
  }
}

function detectSeniority(text: string): string {
  for (const hint of SENIORITY_HINTS) {
    if (hint.pattern.test(text)) {
      return hint.label;
    }
  }

  return 'unspecified';
}

function collectLabels(text: string, patterns: Array<{ pattern: RegExp; label: string }>): string[] {
  return uniqueLabels(patterns.filter(({ pattern }) => pattern.test(text)).map(({ label }) => label));
}

function collectSkills(text: string): string[] {
  return collectLabels(text, SKILL_PATTERNS);
}

function collectThemes(text: string): string[] {
  return collectLabels(text, THEME_PATTERNS);
}

function collectEthosSignals(text: string): string[] {
  return collectLabels(text, ETHOS_PATTERNS);
}

export function summarizeRoleFromJobDescription(input: {
  sourceUrl: string;
  rawText: string;
}): RoleSummary {
  const normalized = normalizeTextForAnalysis(input.rawText);
  const cleaned = stripCommonDecorations(normalized);
  const roleTitle = detectTitleFromText(cleaned) ?? detectTitleFromUrl(input.sourceUrl) ?? 'Software Engineer';
  const seniority = detectSeniority(cleaned);

  return roleSummarySchema.parse({
    roleTitle,
    seniority,
    companyName: undefined,
    requiredSkills: collectSkills(cleaned),
    likelyInterviewThemes: collectThemes(cleaned),
    companyEthosSignals: collectEthosSignals(cleaned),
    sourceUrl: input.sourceUrl,
  });
}

export function createRoleSummaryFallback(sourceUrl: string): RoleSummary {
  return roleSummarySchema.parse({
    roleTitle: 'Software Engineer',
    seniority: 'unspecified',
    companyName: undefined,
    requiredSkills: [],
    likelyInterviewThemes: [],
    companyEthosSignals: [],
    sourceUrl,
  });
}

export function getRoleSummarySignalLabels(summary: RoleSummary): string[] {
  return uniqueLabels([
    ...summary.requiredSkills,
    ...summary.likelyInterviewThemes,
    ...summary.companyEthosSignals,
  ]);
}
