import { Annotation } from '@langchain/langgraph';
import type {
  InterviewAnswerTurn,
  InterviewDecision,
  InterviewMode,
  InterviewQuestionBlueprint,
  InterviewRoleSummary,
  InterviewSessionMetadata,
  InterviewSessionStatus,
  InterviewSessionSummary,
  InterviewSilentScore,
} from './interview-types';
import type { InterviewAdaptationProfile } from './adaptation';

const replaceValue = <T>(_: T, next: T): T => next;

const appendArray = <T>(left: T[], right: T[] | T | undefined): T[] => {
  if (right === undefined) {
    return left;
  }

  if (Array.isArray(right)) {
    return [...left, ...right];
  }

  return [...left, right];
};

export const createInterviewSessionMetadata = (
  input: Pick<
    InterviewSessionMetadata,
    'sessionId' | 'mode' | 'jobDescriptionUrl'
  > &
    Partial<
      Pick<
        InterviewSessionMetadata,
        'status' | 'steeringInstructions' | 'startedAt' | 'completedAt'
      >
    >,
): InterviewSessionMetadata => ({
  sessionId: input.sessionId,
  mode: input.mode,
  status: input.status ?? 'draft',
  jobDescriptionUrl: input.jobDescriptionUrl,
  steeringInstructions: input.steeringInstructions ?? '',
  startedAt: input.startedAt ?? new Date().toISOString(),
  completedAt: input.completedAt,
});

export const createEmptyInterviewSessionMetadata = (): InterviewSessionMetadata =>
  createInterviewSessionMetadata({
    sessionId: '',
    mode: 'mixed',
    jobDescriptionUrl: '',
    status: 'draft',
    steeringInstructions: '',
  });

export const createInterviewSummary = (
  input: Pick<InterviewSessionSummary, 'sessionId' | 'completedAt'> &
    Partial<Omit<InterviewSessionSummary, 'sessionId' | 'completedAt'>>,
): InterviewSessionSummary => ({
  sessionId: input.sessionId,
  completedAt: input.completedAt,
  overallScore: input.overallScore ?? 0,
  averageSubScore: input.averageSubScore ?? 0,
  questionCount: input.questionCount ?? 0,
  answerCount: input.answerCount ?? 0,
  strengths: input.strengths ?? [],
  weakSpots: input.weakSpots ?? [],
  conciseSummary: input.conciseSummary ?? '',
});

export type InterviewGraphState = {
  sessionMetadata: InterviewSessionMetadata;
  mode: InterviewMode;
  jobDescriptionSummary: InterviewRoleSummary | null;
  adaptiveSessionPlan: InterviewAdaptationProfile | null;
  currentQuestionIndex: number;
  questionPlan: InterviewQuestionBlueprint[];
  currentQuestion: InterviewQuestionBlueprint | null;
  questions: InterviewQuestionBlueprint[];
  answers: InterviewAnswerTurn[];
  silentScores: InterviewSilentScore[];
  awaitingAnswer: boolean;
  latestAnswerText: string;
  latestEvaluation: InterviewSilentScore | null;
  latestDecision: InterviewDecision | null;
  interviewCompleted: boolean;
  sessionSummary: InterviewSessionSummary | null;
};

export const interviewStateAnnotation = Annotation.Root({
  sessionMetadata: Annotation<InterviewSessionMetadata>({
    value: replaceValue,
    default: createEmptyInterviewSessionMetadata,
  }),
  mode: Annotation<InterviewMode>({ value: replaceValue, default: () => 'mixed' }),
  jobDescriptionSummary: Annotation<InterviewRoleSummary | null>({
    value: replaceValue,
    default: () => null,
  }),
  adaptiveSessionPlan: Annotation<InterviewAdaptationProfile | null>({
    value: replaceValue,
    default: () => null,
  }),
  currentQuestionIndex: Annotation<number>({ value: replaceValue, default: () => 0 }),
  questionPlan: Annotation<InterviewQuestionBlueprint[]>({
    value: replaceValue,
    default: () => [],
  }),
  currentQuestion: Annotation<InterviewQuestionBlueprint | null>({
    value: replaceValue,
    default: () => null,
  }),
  questions: Annotation<InterviewQuestionBlueprint[]>({
    reducer: appendArray,
    default: () => [],
  }),
  answers: Annotation<InterviewAnswerTurn[]>({
    reducer: appendArray,
    default: () => [],
  }),
  silentScores: Annotation<InterviewSilentScore[]>({
    reducer: appendArray,
    default: () => [],
  }),
  awaitingAnswer: Annotation<boolean>({ value: replaceValue, default: () => false }),
  latestAnswerText: Annotation<string>({ value: replaceValue, default: () => '' }),
  latestEvaluation: Annotation<InterviewSilentScore | null>({
    value: replaceValue,
    default: () => null,
  }),
  latestDecision: Annotation<InterviewDecision | null>({
    value: replaceValue,
    default: () => null,
  }),
  interviewCompleted: Annotation<boolean>({ value: replaceValue, default: () => false }),
  sessionSummary: Annotation<InterviewSessionSummary | null>({
    value: replaceValue,
    default: () => null,
  }),
});

export type InterviewGraphStateAnnotation = typeof interviewStateAnnotation;
export type InterviewGraphStateValue = typeof interviewStateAnnotation.State;
export type InterviewGraphStateUpdate = typeof interviewStateAnnotation.Update;
