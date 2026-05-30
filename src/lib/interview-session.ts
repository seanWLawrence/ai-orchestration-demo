import { interviewGraph } from './interview-graph';
import { getRecommendedExecutionBudget } from './inngest-workflow';
import {
  createInterviewSessionMetadata,
  type InterviewGraphStateValue,
} from './interview-state';
import type { RoleSummary, SessionSetupInput } from './validation';

export type CreateInterviewGraphSeedInput = {
  sessionId: string;
  setup: SessionSetupInput;
  roleSummary?: RoleSummary | null;
  startedAt?: string;
};

export function createInterviewGraphSeed(input: CreateInterviewGraphSeedInput): InterviewGraphStateValue {
  const metadata = createInterviewSessionMetadata({
    sessionId: input.sessionId,
    mode: input.setup.mode,
    jobDescriptionUrl: input.setup.jobDescriptionUrl,
    status: 'draft',
    steeringInstructions: input.setup.steeringInstructions ?? '',
    startedAt: input.startedAt,
  });

  return {
    sessionMetadata: metadata,
    mode: input.setup.mode,
    jobDescriptionSummary: input.roleSummary ?? null,
    adaptiveSessionPlan: null,
    currentQuestionIndex: 0,
    questionPlan: [],
    currentQuestion: null,
    questions: [],
    answers: [],
    silentScores: [],
    awaitingAnswer: false,
    latestAnswerText: '',
    latestEvaluation: null,
    latestDecision: null,
    interviewCompleted: false,
    sessionSummary: null,
  };
}

export async function startInterviewSession(input: CreateInterviewGraphSeedInput) {
  return interviewGraph.invoke(createInterviewGraphSeed(input));
}

export async function submitInterviewAnswer(
  state: InterviewGraphStateValue,
  answerText: string,
) {
  return interviewGraph.invoke({
    ...state,
    latestAnswerText: answerText,
    awaitingAnswer: true,
  });
}

export async function runInterviewTurn(
  state: InterviewGraphStateValue,
  answerText?: string,
) {
  return answerText === undefined
    ? interviewGraph.invoke(state)
    : submitInterviewAnswer(state, answerText);
}

export function estimateInterviewExecutionBudget(options: {
  mode: SessionSetupInput['mode'];
  questionCount: number;
  followUpCount?: number;
}) {
  return getRecommendedExecutionBudget(options);
}
