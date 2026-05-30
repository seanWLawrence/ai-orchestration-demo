import type { InterviewMode } from './interview-types';

export type InterviewWorkflowEventName =
  | 'interview/session.created'
  | 'interview/session.blueprint-requested'
  | 'interview/answer.uploaded'
  | 'interview/answer.transcribed'
  | 'interview/answer.evaluated'
  | 'interview/session.completed';

export type InterviewWorkflowStage =
  | 'session-setup'
  | 'blueprint'
  | 'question-dispatch'
  | 'answer-capture'
  | 'transcription'
  | 'silent-evaluation'
  | 'follow-up-routing'
  | 'final-summary';

export type InterviewWorkflowStepSpec = {
  stage: InterviewWorkflowStage;
  description: string;
  targetTimeoutMinutes: number;
  retryable: boolean;
};

export type InterviewWorkflowSpec = {
  mode: InterviewMode;
  eventNames: InterviewWorkflowEventName[];
  steps: InterviewWorkflowStepSpec[];
  estimatedExecutionsPerQuestion: number;
  estimatedBaseExecutions: number;
  notes: string[];
};

export const INTERVIEW_WORKFLOW_EVENT_NAMES: InterviewWorkflowEventName[] = [
  'interview/session.created',
  'interview/session.blueprint-requested',
  'interview/answer.uploaded',
  'interview/answer.transcribed',
  'interview/answer.evaluated',
  'interview/session.completed',
];

export const interviewWorkflowSpecByMode: Record<InterviewMode, InterviewWorkflowSpec> = {
  behavioral: {
    mode: 'behavioral',
    eventNames: INTERVIEW_WORKFLOW_EVENT_NAMES,
    estimatedBaseExecutions: 2,
    estimatedExecutionsPerQuestion: 3,
    steps: [
      {
        stage: 'session-setup',
        description: 'Validate the session payload and persist the draft interview session.',
        targetTimeoutMinutes: 1,
        retryable: true,
      },
      {
        stage: 'blueprint',
        description: 'Turn the job description into a role summary and question blueprint.',
        targetTimeoutMinutes: 2,
        retryable: true,
      },
      {
        stage: 'question-dispatch',
        description: 'Emit the next question and wait for the user response.',
        targetTimeoutMinutes: 1,
        retryable: false,
      },
      {
        stage: 'answer-capture',
        description: 'Save the audio upload and metadata.',
        targetTimeoutMinutes: 1,
        retryable: true,
      },
      {
        stage: 'transcription',
        description: 'Transcribe the answer and attach the transcript to the answer record.',
        targetTimeoutMinutes: 15,
        retryable: true,
      },
      {
        stage: 'silent-evaluation',
        description: 'Score the answer privately and persist the score breakdown.',
        targetTimeoutMinutes: 5,
        retryable: true,
      },
      {
        stage: 'follow-up-routing',
        description: 'Decide whether to ask a follow-up, advance, or end the session.',
        targetTimeoutMinutes: 1,
        retryable: true,
      },
      {
        stage: 'final-summary',
        description: 'Compile the end-of-session review and weak-spot summary.',
        targetTimeoutMinutes: 5,
        retryable: true,
      },
    ],
    notes: [
      'Keep long-running work out of the Vercel request path.',
      'Transcription and scoring are separate durable steps so retries stay isolated.',
      'No mid-interview feedback should be exposed to the user interface.',
      'Follow-ups are gated by score confidence and weak-spot signals.',
    ],
  },
  technical: {
    mode: 'technical',
    eventNames: INTERVIEW_WORKFLOW_EVENT_NAMES,
    estimatedBaseExecutions: 2,
    estimatedExecutionsPerQuestion: 3,
    steps: [],
    notes: [
      'Technical sessions should bias toward depth, tradeoffs, and debugging detail.',
    ],
  },
  'system-design': {
    mode: 'system-design',
    eventNames: INTERVIEW_WORKFLOW_EVENT_NAMES,
    estimatedBaseExecutions: 2,
    estimatedExecutionsPerQuestion: 3,
    steps: [],
    notes: [
      'System design sessions should bias toward architecture, scaling, and failure modes.',
    ],
  },
  'project-deep-dive': {
    mode: 'project-deep-dive',
    eventNames: INTERVIEW_WORKFLOW_EVENT_NAMES,
    estimatedBaseExecutions: 2,
    estimatedExecutionsPerQuestion: 3,
    steps: [],
    notes: [
      'Project deep dives should surface ownership, tradeoffs, and the hard parts of the project.',
    ],
  },
  mixed: {
    mode: 'mixed',
    eventNames: INTERVIEW_WORKFLOW_EVENT_NAMES,
    estimatedBaseExecutions: 2,
    estimatedExecutionsPerQuestion: 3,
    steps: [],
    notes: [
      'Mixed mode can combine behavioral, technical, and project prompts without changing the workflow shape.',
    ],
  },
};

export function estimateInterviewExecutions(options: {
  mode: InterviewMode;
  questionCount: number;
  followUpCount?: number;
}): number {
  const spec = interviewWorkflowSpecByMode[options.mode];
  const perQuestionExecutions = spec.estimatedExecutionsPerQuestion;
  const followUps = options.followUpCount ?? 0;
  return spec.estimatedBaseExecutions + (options.questionCount + followUps) * perQuestionExecutions;
}

export function getRecommendedExecutionBudget(options: {
  mode: InterviewMode;
  questionCount: number;
  followUpCount?: number;
}): {
  estimatedExecutions: number;
  suggestedBuffer: number;
  safeUpperBound: number;
} {
  const estimatedExecutions = estimateInterviewExecutions(options);
  const suggestedBuffer = Math.max(5, Math.ceil(estimatedExecutions * 0.35));
  return {
    estimatedExecutions,
    suggestedBuffer,
    safeUpperBound: estimatedExecutions + suggestedBuffer,
  };
}
