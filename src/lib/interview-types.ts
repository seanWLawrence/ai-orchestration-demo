import { z } from 'zod';
import {
  interviewModeSchema,
  interviewQuestionRecordSchema,
  interviewAnswerSchema,
  questionGenerationOutputSchema,
  answerEvaluationOutputSchema,
  roleSummarySchema,
  sessionStatusSchema,
} from './validation';

export type InterviewMode = z.infer<typeof interviewModeSchema>;
export type InterviewSessionStatus = z.infer<typeof sessionStatusSchema>;
export type InterviewQuestionGenerationOutput = z.infer<
  typeof questionGenerationOutputSchema
>;
export type InterviewRoleSummary = z.infer<typeof roleSummarySchema>;
export type InterviewAnswerRecord = z.infer<typeof interviewAnswerSchema>;
export type InterviewQuestionRecord = z.infer<typeof interviewQuestionRecordSchema>;
export type InterviewAnswerEvaluation = z.infer<typeof answerEvaluationOutputSchema>;

export type InterviewSessionMetadata = {
  sessionId: string;
  mode: InterviewMode;
  status: InterviewSessionStatus;
  jobDescriptionUrl: string;
  steeringInstructions: string;
  startedAt: string;
  completedAt?: string;
};

export type InterviewQuestionBlueprint = InterviewQuestionGenerationOutput & {
  id: string;
  index: number;
  askedAt?: string;
  followUpToQuestionId?: string;
};

export type InterviewAnswerTurn = InterviewAnswerRecord & {
  id: string;
  questionId: string;
  answeredAt: string;
  endedByUser?: boolean;
};

export type InterviewSilentScore = InterviewAnswerEvaluation & {
  answerId: string;
  questionId: string;
  evaluatedAt: string;
};

export type InterviewDecision = 'follow_up' | 'advance' | 'end';

export type InterviewSessionSummary = {
  sessionId: string;
  completedAt: string;
  overallScore: number;
  averageSubScore: number;
  questionCount: number;
  answerCount: number;
  strengths: string[];
  weakSpots: string[];
  conciseSummary: string;
};
