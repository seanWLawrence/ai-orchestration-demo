import { listPersistedInterviewSessions, type PersistedSessionArchiveEntry } from './interview-answer-store';
import type { InterviewMode, InterviewRoleSummary } from './interview-types';

export type InterviewAdaptiveWeakSpot = {
  tag: string;
  label: string;
  count: number;
  sessionCount: number;
  severity: 'low' | 'medium' | 'high';
};

export type InterviewAdaptiveFocus = {
  key:
    | 'tight_delivery'
    | 'project_depth'
    | 'tradeoffs_depth'
    | 'stay_on_prompt';
  label: string;
  tags: string[];
  strength: number;
  promptHint: string;
};

export type InterviewAdaptationProfile = {
  generatedAt: string;
  sessionCount: number;
  answerCount: number;
  weakSpots: InterviewAdaptiveWeakSpot[];
  focusAreas: InterviewAdaptiveFocus[];
  primaryFocusKey: InterviewAdaptiveFocus['key'] | null;
};

export type InterviewAdaptiveQuestionOverlay = {
  prependText?: string;
  appendText?: string;
  targetSignals: string[];
  rationaleSuffix: string;
};

const FOCUS_LIBRARY: Record<
  InterviewAdaptiveFocus['key'],
  { label: string; tags: string[]; promptHint: string }
> = {
  tight_delivery: {
    label: 'Tighter, more structured answers',
    tags: ['filler_words', 'structure', 'conciseness'],
    promptHint: 'Ask for a concise, well-structured answer with no filler.',
  },
  project_depth: {
    label: 'Deeper project answers with concrete ownership',
    tags: ['specificity', 'depth', 'ownership'],
    promptHint: 'Ask for one concrete example with clear role, decisions, and result.',
  },
  tradeoffs_depth: {
    label: 'More tradeoff-aware technical depth',
    tags: ['tradeoffs', 'accuracy', 'relevance'],
    promptHint: 'Ask for alternatives, tradeoffs, and why the chosen path won.',
  },
  stay_on_prompt: {
    label: 'Staying anchored to the prompt',
    tags: ['relevance'],
    promptHint: 'Ask for a direct answer that stays tightly on the question.',
  },
};

const SEVERITY_ORDER: Record<InterviewAdaptiveWeakSpot['severity'], number> = {
  high: 3,
  medium: 2,
  low: 1,
};

function formatLabel(tag: string): string {
  return tag
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (character) => character.toUpperCase())
    .trim();
}

function severityForTag(tag: string, count: number): InterviewAdaptiveWeakSpot['severity'] {
  if (tag === 'depth' || tag === 'accuracy') {
    return count >= 3 ? 'high' : 'medium';
  }

  if (tag === 'filler_words' || tag === 'structure' || tag === 'specificity') {
    return count >= 4 ? 'high' : 'medium';
  }

  return count >= 3 ? 'medium' : 'low';
}

function summarizeWeakSpots(sessions: PersistedSessionArchiveEntry[]): InterviewAdaptiveWeakSpot[] {
  const weakSpotMap = new Map<
    string,
    { label: string; count: number; sessionIds: Set<string> }
  >();

  for (const session of sessions) {
    for (const answer of session.answers) {
      for (const tag of answer.weakSpotTags) {
        const existing = weakSpotMap.get(tag);
        if (existing) {
          existing.count += 1;
          existing.sessionIds.add(session.sessionId);
          continue;
        }

        weakSpotMap.set(tag, {
          label: formatLabel(tag),
          count: 1,
          sessionIds: new Set([session.sessionId]),
        });
      }
    }
  }

  return [...weakSpotMap.entries()]
    .map(([tag, value]) => ({
      tag,
      label: value.label,
      count: value.count,
      sessionCount: value.sessionIds.size,
      severity: severityForTag(tag, value.count),
    }))
    .sort(
      (left, right) =>
        right.count - left.count ||
        right.sessionCount - left.sessionCount ||
        SEVERITY_ORDER[right.severity] - SEVERITY_ORDER[left.severity] ||
        left.tag.localeCompare(right.tag),
    )
    .slice(0, 8);
}

function buildFocusAreas(weakSpots: InterviewAdaptiveWeakSpot[]): InterviewAdaptiveFocus[] {
  const buckets = new Map<InterviewAdaptiveFocus['key'], InterviewAdaptiveFocus>();

  for (const weakSpot of weakSpots) {
    for (const [key, config] of Object.entries(FOCUS_LIBRARY) as Array<
      [InterviewAdaptiveFocus['key'], (typeof FOCUS_LIBRARY)[InterviewAdaptiveFocus['key']]]
    >) {
      if (!config.tags.includes(weakSpot.tag)) {
        continue;
      }

      const existing = buckets.get(key);
      if (existing) {
        existing.strength += weakSpot.count;
        continue;
      }

      buckets.set(key, {
        key,
        label: config.label,
        tags: [...config.tags],
        strength: weakSpot.count,
        promptHint: config.promptHint,
      });
    }
  }

  return [...buckets.values()].sort(
    (left, right) =>
      right.strength - left.strength || left.label.localeCompare(right.label),
  );
}

function limitSignals(signals: string[]): string[] {
  return [...new Set(signals.map((signal) => signal.trim()).filter(Boolean))].slice(0, 5);
}

function pickFocusForSlot(
  focusAreas: InterviewAdaptiveFocus[],
  slot: 'opening' | 'core' | 'wrap_up',
): InterviewAdaptiveFocus | null {
  if (focusAreas.length === 0) {
    return null;
  }

  if (slot === 'opening') {
    return focusAreas[0];
  }

  if (slot === 'core') {
    return focusAreas[1] ?? focusAreas[0];
  }

  return focusAreas.at(-1) ?? focusAreas[0];
}

function buildModeNoun(mode: InterviewMode): string {
  if (mode === 'system-design') {
    return 'system design';
  }

  if (mode === 'project-deep-dive') {
    return 'project';
  }

  return mode;
}

function buildQuestionFrame(args: {
  summary: InterviewRoleSummary;
  mode: InterviewMode;
  slot: 'opening' | 'core' | 'wrap_up';
  focus: InterviewAdaptiveFocus | null;
}): InterviewAdaptiveQuestionOverlay {
  const role = args.summary.roleTitle;
  const company = args.summary.companyName ? ` at ${args.summary.companyName}` : '';
  const subject = buildModeNoun(args.mode);
  const focusLabel = args.focus?.label;
  const targetSignals = args.focus ? [...args.focus.tags] : [];

  switch (args.slot) {
    case 'opening':
      return {
        prependText: args.focus
          ? `${args.focus.promptHint} Prioritize ${focusLabel?.toLowerCase()}.`
          : undefined,
        appendText: `Keep it relevant to the ${subject} interview for ${role}${company}.`,
        targetSignals: limitSignals([...targetSignals, 'clarity', 'relevance', 'motivation']),
        rationaleSuffix: focusLabel
          ? `This opening intentionally targets a recurring weakness: ${focusLabel}.`
          : 'This opening establishes a baseline for relevance and communication.',
      };
    case 'core':
      return {
        prependText: args.focus
          ? `${args.focus.promptHint} Push on ${focusLabel?.toLowerCase()} and give concrete details.`
          : undefined,
        appendText:
          args.focus?.key === 'tradeoffs_depth'
            ? 'Name the alternatives and the tradeoffs you accepted.'
            : 'Use a concrete example and walk through the hard parts.',
        targetSignals: limitSignals([...targetSignals, 'depth', 'execution', 'tradeoffs']),
        rationaleSuffix: focusLabel
          ? `The core question reinforces the recurring weakness: ${focusLabel}.`
          : 'The core question tests concrete example quality and depth.',
      };
    case 'wrap_up':
      return {
        prependText: args.focus
          ? `Before you finish, call out one remaining weakness around ${focusLabel?.toLowerCase()}.`
          : undefined,
        appendText: 'Be honest, concise, and specific.',
        targetSignals: limitSignals([...targetSignals, 'self-awareness', 'reflection', 'candor']),
        rationaleSuffix: focusLabel
          ? `The wrap-up closes the loop on the recurring weakness: ${focusLabel}.`
          : 'The wrap-up checks self-awareness and reflection.',
      };
  }
}

export async function loadInterviewAdaptationProfile(): Promise<InterviewAdaptationProfile | null> {
  const sessions = await listPersistedInterviewSessions();
  const weakSpots = summarizeWeakSpots(sessions);

  if (weakSpots.length === 0) {
    return null;
  }

  const focusAreas = buildFocusAreas(weakSpots).slice(0, 3);
  const answerCount = sessions.reduce((sum, session) => sum + session.answerCount, 0);

  return {
    generatedAt: new Date().toISOString(),
    sessionCount: sessions.length,
    answerCount,
    weakSpots,
    focusAreas,
    primaryFocusKey: focusAreas[0]?.key ?? null,
  };
}

export function buildAdaptiveQuestionOverlay(args: {
  profile: InterviewAdaptationProfile | null;
  summary: InterviewRoleSummary;
  mode: InterviewMode;
  slot: 'opening' | 'core' | 'wrap_up';
}): InterviewAdaptiveQuestionOverlay | null {
  if (!args.profile || args.profile.focusAreas.length === 0) {
    return null;
  }

  const focus = pickFocusForSlot(args.profile.focusAreas, args.slot);
  return buildQuestionFrame({
    summary: args.summary,
    mode: args.mode,
    slot: args.slot,
    focus,
  });
}
