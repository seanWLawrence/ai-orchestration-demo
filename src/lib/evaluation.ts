import type { AnswerEvaluationOutput, FillerWordCounts, ScoreBreakdown } from './validation';

export type InterviewEvaluationContext = {
  transcript: string;
  sessionId: string;
  questionId?: string;
  questionText?: string;
  mode?: 'behavioral' | 'technical' | 'system-design' | 'project-deep-dive' | 'mixed';
  transcriptionConfidence?: number;
};

const FILLER_PATTERNS: Array<[keyof FillerWordCounts, RegExp]> = [
  ['um', /\bum\b/gi],
  ['uh', /\buh\b/gi],
  ['like', /\blike\b/gi],
  ['youKnow', /\byou know\b/gi],
  ['basically', /\bbasically\b/gi],
];

const WEAK_SPOT_LIBRARY: Record<string, { label: string; severity: 'low' | 'medium' | 'high' }> = {
  specificity: { label: 'Needs more concrete specifics', severity: 'medium' },
  structure: { label: 'Could be more structured', severity: 'medium' },
  depth: { label: 'Needs more depth', severity: 'high' },
  relevance: { label: 'Drifts away from the question', severity: 'medium' },
  accuracy: { label: 'May be technically loose', severity: 'high' },
  ownership: { label: 'Could show stronger ownership', severity: 'medium' },
  tradeoffs: { label: 'Does not surface tradeoffs clearly', severity: 'medium' },
  conciseness: { label: 'Runs a bit long', severity: 'low' },
  filler_words: { label: 'Uses filler words too often', severity: 'low' },
};

function roundScore(value: number): number {
  return Math.max(0, Math.min(10, Math.round(value * 10) / 10));
}

function countMatches(text: string, pattern: RegExp): number {
  const matches = text.match(pattern);
  return matches?.length ?? 0;
}

function countFillerWords(transcript: string): FillerWordCounts {
  return {
    um: countMatches(transcript, FILLER_PATTERNS[0][1]),
    uh: countMatches(transcript, FILLER_PATTERNS[1][1]),
    like: countMatches(transcript, FILLER_PATTERNS[2][1]),
    youKnow: countMatches(transcript, FILLER_PATTERNS[3][1]),
    basically: countMatches(transcript, FILLER_PATTERNS[4][1]),
  };
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/g)
    .map((segment) => segment.trim())
    .filter(Boolean);
}

function sentenceCount(text: string): number {
  const count = text.split(/[.!?]+/g).map((part) => part.trim()).filter(Boolean).length;
  return Math.max(1, count);
}

function buildWeakSpotTags(args: {
  transcript: string;
  score: ScoreBreakdown;
  fillerWordCounts: FillerWordCounts;
  questionText?: string;
  mode?: InterviewEvaluationContext['mode'];
}): string[] {
  const tags = new Set<string>();
  const totalFiller = Object.values(args.fillerWordCounts).reduce((sum, count) => sum + count, 0);
  const tokenCount = tokenize(args.transcript).length;
  const uniqueness = new Set(tokenize(args.transcript)).size / Math.max(1, tokenCount);
  const questionTokens = new Set(tokenize(args.questionText ?? ''));
  const transcriptTokens = tokenize(args.transcript);
  const overlap = questionTokens.size > 0
    ? transcriptTokens.filter((token) => questionTokens.has(token)).length / questionTokens.size
    : 0;

  if (args.score.structure < 6) tags.add('structure');
  if (args.score.depth < 6) tags.add('depth');
  if (args.score.relevance < 6 || overlap < 0.1) tags.add('relevance');
  if (args.score.technicalAccuracy < 6 && args.mode !== 'behavioral') tags.add('accuracy');
  if (args.score.communication < 6) tags.add('specificity');
  if (totalFiller >= 3) tags.add('filler_words');
  if (uniqueness < 0.55) tags.add('conciseness');
  if (/i (did|built|led|owned|handled|decided)/i.test(args.transcript) === false) {
    tags.add('ownership');
  }
  if (
    (args.mode === 'technical' || args.mode === 'system-design' || /project|design|architecture|build/i.test(args.questionText ?? '')) &&
    tokenCount >= 20 &&
    /tradeoff|trade-offs?|alternative|alternatives|instead|choose|selected|decision|constraint|compromise|compare/i.test(args.transcript) === false
  ) {
    tags.add('tradeoffs');
  }

  return [...tags].slice(0, 5);
}

function buildScoreBreakdown(args: {
  transcript: string;
  fillerWordCounts: FillerWordCounts;
  questionText?: string;
  mode?: InterviewEvaluationContext['mode'];
}): ScoreBreakdown {
  const tokens = tokenize(args.transcript);
  const tokenCount = tokens.length;
  const uniqueCount = new Set(tokens).size;
  const fillerCount = Object.values(args.fillerWordCounts).reduce((sum, count) => sum + count, 0);
  const sentenceTotal = sentenceCount(args.transcript);
  const questionTokens = new Set(tokenize(args.questionText ?? ''));
  const overlap = questionTokens.size > 0
    ? tokens.filter((token) => questionTokens.has(token)).length / questionTokens.size
    : 0;

  const communication = roundScore(
    7.2 - fillerCount * 0.8 + Math.min(1.5, sentenceTotal * 0.4) + Math.min(1.0, tokenCount / 40),
  );

  const depth = roundScore(
    5.8 + Math.min(2.2, tokenCount / 24) + Math.min(1.3, uniqueCount / 28) - (tokenCount < 12 ? 1.5 : 0),
  );

  const structure = roundScore(
    5.8 + (/(first|then|next|finally|overall|because|for example|specifically)/i.test(args.transcript) ? 1.4 : 0)
      + Math.min(1.2, sentenceTotal * 0.45)
      - Math.max(0, fillerCount - 1) * 0.35,
  );

  const technicalAccuracy = roundScore(
    (args.mode === 'technical' || args.mode === 'system-design'
      ? 6.4
      : 5.8)
      + (/(api|cache|database|schema|latency|scale|queue|failure|testing|tradeoff|observability)/i.test(args.transcript) ? 1.4 : 0)
      - (args.mode === 'technical' && tokenCount < 15 ? 0.9 : 0),
  );

  const relevance = roundScore(
    5.6 + Math.min(2.2, overlap * 6) + (args.questionText ? 0.5 : 0) - (tokenCount < 10 ? 1.0 : 0),
  );

  const overallScore = roundScore(
    (communication * 0.22)
      + (depth * 0.22)
      + (structure * 0.18)
      + (technicalAccuracy * 0.18)
      + (relevance * 0.2),
  );

  return {
    overallScore,
    communication,
    depth,
    structure,
    technicalAccuracy,
    relevance,
  };
}

function buildFeedback(args: {
  score: ScoreBreakdown;
  weakSpotTags: string[];
  transcriptionConfidence?: number;
}): string {
  const leadingTag = args.weakSpotTags[0];
  const leadingLabel = leadingTag ? WEAK_SPOT_LIBRARY[leadingTag]?.label : undefined;
  const scoreBand = args.score.overallScore >= 8
    ? 'strong'
    : args.score.overallScore >= 6
      ? 'solid'
      : args.score.overallScore >= 4
        ? 'mixed'
        : 'weak';

  const confidenceBit = typeof args.transcriptionConfidence === 'number'
    ? ` The transcription confidence is ${Math.round(args.transcriptionConfidence * 100)}%.`
    : '';

  if (leadingLabel) {
    return `${scoreBand === 'strong' ? 'Strong answer.' : scoreBand === 'solid' ? 'Good answer.' : 'Needs work.'} ${leadingLabel}.${confidenceBit}`.trim();
  }

  return `${scoreBand === 'strong' ? 'Strong answer.' : scoreBand === 'solid' ? 'Good answer.' : 'Needs work.'} The response is reasonably balanced.${confidenceBit}`.trim();
}

export function evaluateInterviewAnswer(context: InterviewEvaluationContext): AnswerEvaluationOutput {
  const transcript = context.transcript.trim();
  const fillerWordCounts = countFillerWords(transcript);
  const score = buildScoreBreakdown({
    transcript,
    fillerWordCounts,
    questionText: context.questionText,
    mode: context.mode,
  });
  const weakSpotTags = buildWeakSpotTags({
    transcript,
    score,
    fillerWordCounts,
    questionText: context.questionText,
    mode: context.mode,
  });
  const totalFiller = Object.values(fillerWordCounts).reduce((sum, count) => sum + count, 0);
  const conciseFeedback = buildFeedback({
    score,
    weakSpotTags,
    transcriptionConfidence: context.transcriptionConfidence,
  });

  const followUpRecommended = score.overallScore < 6.8 || weakSpotTags.length > 0 || totalFiller >= 3;
  const confidence = roundScore(
    Math.max(0.42, Math.min(0.96, (context.transcriptionConfidence ?? 0.68) * 0.85 + (score.overallScore / 10) * 0.15)),
  );

  return {
    score,
    fillerWordCounts,
    weakSpotTags,
    conciseFeedback,
    followUpRecommended,
    confidence,
  };
}
