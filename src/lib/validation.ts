import { z } from 'zod';

export const interviewModes = [
  'behavioral',
  'technical',
  'system-design',
  'project-deep-dive',
  'mixed',
] as const;

export const interviewModeSchema = z.enum(interviewModes);

export const sessionStatusSchema = z.enum([
  'draft',
  'blueprinting',
  'in_progress',
  'awaiting_answer',
  'completed',
  'aborted',
]);

export const questionTypeSchema = z.enum([
  'opening',
  'core',
  'follow_up',
  'wrap_up',
]);

export const sessionSetupInputSchema = z.object({
  jobDescriptionUrl: z.string().url('Please enter a valid job description URL.'),
  mode: interviewModeSchema,
  steeringInstructions: z
    .string()
    .trim()
    .max(2000, 'Keep steering instructions under 2000 characters.')
    .optional()
    .default(''),
});

export const jobDescriptionInputSchema = z.object({
  url: z.string().url(),
  rawText: z.string().trim().min(1).optional(),
});

export const roleSummarySchema = z.object({
  roleTitle: z.string().trim().min(1),
  seniority: z.string().trim().min(1),
  companyName: z.string().trim().optional(),
  requiredSkills: z.array(z.string().trim().min(1)).default([]),
  likelyInterviewThemes: z.array(z.string().trim().min(1)).default([]),
  companyEthosSignals: z.array(z.string().trim().min(1)).default([]),
  sourceUrl: z.string().url(),
});

export const questionGenerationOutputSchema = z.object({
  questionText: z.string().trim().min(1),
  questionType: questionTypeSchema,
  confidence: z.number().min(0).max(1),
  followUpCandidate: z.boolean().default(false),
  targetSignals: z.array(z.string().trim().min(1)).default([]),
  rationale: z.string().trim().optional(),
});

export const scoreBreakdownSchema = z.object({
  overallScore: z.number().min(0).max(10),
  communication: z.number().min(0).max(10),
  depth: z.number().min(0).max(10),
  structure: z.number().min(0).max(10),
  technicalAccuracy: z.number().min(0).max(10),
  relevance: z.number().min(0).max(10),
});

export const fillerWordCountsSchema = z.object({
  um: z.number().int().nonnegative().default(0),
  uh: z.number().int().nonnegative().default(0),
  like: z.number().int().nonnegative().default(0),
  youKnow: z.number().int().nonnegative().default(0),
  basically: z.number().int().nonnegative().default(0),
});

export const answerEvaluationOutputSchema = z.object({
  score: scoreBreakdownSchema,
  fillerWordCounts: fillerWordCountsSchema,
  weakSpotTags: z.array(z.string().trim().min(1)).default([]),
  conciseFeedback: z.string().trim().min(1),
  followUpRecommended: z.boolean(),
  confidence: z.number().min(0).max(1),
});

export const weakSpotSchema = z.object({
  tag: z.string().trim().min(1),
  label: z.string().trim().min(1),
  severity: z.enum(['low', 'medium', 'high']),
  evidenceCount: z.number().int().nonnegative(),
  lastObservedAt: z.string().datetime().optional(),
});

export const audioAssetSchema = z.object({
  id: z.string().min(1),
  mimeType: z.string().min(1),
  storageKey: z.string().min(1),
  durationMs: z.number().int().nonnegative().optional(),
});

export const interviewAnswerSchema = z.object({
  transcript: z.string().trim().min(1),
  audio: audioAssetSchema.optional(),
  evaluation: answerEvaluationOutputSchema.optional(),
});

export const interviewQuestionRecordSchema = z.object({
  id: z.string().min(1),
  sessionId: z.string().min(1),
  text: z.string().trim().min(1),
  questionType: questionTypeSchema,
  confidence: z.number().min(0).max(1).default(0.5),
  askedAt: z.string().datetime().optional(),
});

export const interviewSessionRecordSchema = z.object({
  id: z.string().min(1),
  mode: interviewModeSchema,
  status: sessionStatusSchema,
  jobDescriptionUrl: z.string().url(),
  roleSummary: roleSummarySchema.optional(),
  steeringInstructions: z.string().trim().default(''),
  currentQuestionIndex: z.number().int().nonnegative().default(0),
  completedAt: z.string().datetime().optional(),
});

export type SessionSetupInput = z.infer<typeof sessionSetupInputSchema>;
export type JobDescriptionInput = z.infer<typeof jobDescriptionInputSchema>;
export type RoleSummary = z.infer<typeof roleSummarySchema>;
export type QuestionGenerationOutput = z.infer<typeof questionGenerationOutputSchema>;
export type ScoreBreakdown = z.infer<typeof scoreBreakdownSchema>;
export type FillerWordCounts = z.infer<typeof fillerWordCountsSchema>;
export type AnswerEvaluationOutput = z.infer<typeof answerEvaluationOutputSchema>;
export type WeakSpot = z.infer<typeof weakSpotSchema>;
export type AudioAsset = z.infer<typeof audioAssetSchema>;
export type InterviewAnswer = z.infer<typeof interviewAnswerSchema>;
export type InterviewQuestionRecord = z.infer<typeof interviewQuestionRecordSchema>;
export type InterviewSessionRecord = z.infer<typeof interviewSessionRecordSchema>;
