import crypto from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  AnswerEvaluationOutput,
  FillerWordCounts,
  InterviewQuestionRecord,
} from '../validation';
import type {
  InterviewRoleSummary,
  InterviewSessionMetadata,
  InterviewSessionSummary,
} from '../interview-types';

export type JsonValue = string | number | boolean | null | JsonObject | JsonValue[];
export type JsonObject = { [key: string]: JsonValue };

export type SupabaseInterviewSessionRow = {
  id: string;
  mode: string;
  status: string;
  job_description_url: string;
  steering_instructions: string;
  started_at: string;
  completed_at: string | null;
  current_question_index: number;
  role_summary: JsonValue | null;
  adaptive_session_plan: JsonValue | null;
  session_summary: JsonValue | null;
  created_at: string;
  updated_at: string;
};

export type SupabaseInterviewQuestionRow = {
  id: string;
  session_id: string;
  question_index: number;
  question_text: string;
  question_type: string;
  confidence: number;
  asked_at: string | null;
  follow_up_to_question_id: string | null;
  target_signals: JsonValue;
  rationale: string | null;
  blueprint: JsonValue;
  created_at: string;
  updated_at: string;
};

export type SupabaseInterviewAudioAssetRow = {
  id: string;
  session_id: string;
  question_id: string | null;
  storage_bucket: string;
  storage_path: string;
  mime_type: string;
  original_file_name: string;
  duration_ms: number | null;
  byte_size: number | null;
  uploaded_at: string;
  created_at: string;
  updated_at: string;
};

export type SupabaseInterviewAnswerRow = {
  id: string;
  session_id: string;
  question_id: string | null;
  question_text: string | null;
  audio_asset_id: string | null;
  transcript: string;
  transcript_search_text: string;
  transcription: JsonValue;
  evaluation: JsonValue;
  ended_by_user: boolean;
  answered_at: string;
  created_at: string;
  updated_at: string;
};

export type SupabaseInterviewWeakSpotRow = {
  session_id: string;
  tag: string;
  label: string;
  count: number;
  session_count: number;
  severity: 'low' | 'medium' | 'high';
  last_observed_at: string | null;
  created_at: string;
  updated_at: string;
};

export type InterviewSessionArchive = {
  session: SupabaseInterviewSessionRow;
  questions: SupabaseInterviewQuestionRow[];
  answers: SupabaseInterviewAnswerRow[];
  audioAssets: SupabaseInterviewAudioAssetRow[];
  weakSpots: SupabaseInterviewWeakSpotRow[];
};

export type CreateSupabaseInterviewPersistenceInput = {
  supabaseUrl?: string;
  serviceRoleKey?: string;
  bucketName?: string;
};

export type SaveInterviewSessionInput = {
  sessionMetadata: InterviewSessionMetadata;
  currentQuestionIndex?: number;
  roleSummary?: InterviewRoleSummary | null;
  adaptiveSessionPlan?: JsonValue | null;
  sessionSummary?: InterviewSessionSummary | null;
};

export type SaveInterviewQuestionInput = InterviewQuestionRecord & {
  questionIndex: number;
  followUpToQuestionId?: string;
  targetSignals?: string[];
  rationale?: string;
  blueprint?: JsonValue;
};

export type SaveInterviewAudioAssetInput = {
  file?: File;
  sessionId: string;
  questionId?: string;
  originalFileName: string;
  mimeType: string;
  durationMs?: number;
  byteSize?: number;
  storagePath?: string;
  storageBucket?: string;
};

export type SaveInterviewAnswerInput = {
  id?: string;
  sessionId: string;
  questionId?: string;
  questionText?: string;
  audioAssetId?: string | null;
  transcript: string;
  transcription: JsonValue;
  evaluation: AnswerEvaluationOutput;
  answeredAt?: string;
  endedByUser?: boolean;
};

export type SaveInterviewWeakSpotsInput = {
  sessionId: string;
  weakSpots: Array<{
    tag: string;
    label: string;
    count: number;
    sessionCount: number;
    severity: 'low' | 'medium' | 'high';
    lastObservedAt?: string | null;
  }>;
};

function requireEnvValue(name: 'SUPABASE_URL' | 'SUPABASE_SERVICE_ROLE_KEY', explicit?: string): string {
  const value = explicit ?? process.env[name];
  if (!value) {
    throw new Error(`Missing ${name}. Add it to your environment before using the Supabase persistence layer.`);
  }

  return value;
}

function normalizeSearchText(text: string): string {
  return text.replace(/\s+/g, ' ').trim().toLowerCase();
}

function audioExtensionForMimeType(mimeType: string): string {
  switch (mimeType) {
    case 'audio/ogg':
    case 'audio/ogg;codecs=opus':
      return 'ogg';
    case 'audio/mp4':
    case 'audio/m4a':
      return 'm4a';
    case 'audio/wav':
      return 'wav';
    case 'audio/webm':
    case 'audio/webm;codecs=opus':
    default:
      return 'webm';
  }
}

function safeSegment(value: string): string {
  return value.replace(/[^a-zA-Z0-9._-]/g, '-');
}

function toJsonValue(value: unknown): JsonValue {
  if (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  ) {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((entry) => toJsonValue(entry));
  }

  if (typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, entry]) => [key, toJsonValue(entry)]),
    );
  }

  return null;
}

function toJsonObject(value: unknown): JsonValue {
  return toJsonValue(value);
}

function buildDefaultStoragePath(input: {
  sessionId: string;
  questionId?: string;
  mimeType: string;
  assetId: string;
}) {
  const extension = audioExtensionForMimeType(input.mimeType);
  const questionSegment = input.questionId ? `question-${safeSegment(input.questionId)}` : 'question-unknown';
  return pathJoinSegments([
    'sessions',
    safeSegment(input.sessionId),
    questionSegment,
    `${safeSegment(input.assetId)}.${extension}`,
  ]);
}

function pathJoinSegments(segments: string[]): string {
  return segments.filter(Boolean).join('/');
}

function createSupabasePersistenceClient(input: CreateSupabaseInterviewPersistenceInput = {}) {
  const supabaseUrl = requireEnvValue('SUPABASE_URL', input.supabaseUrl);
  const serviceRoleKey = requireEnvValue('SUPABASE_SERVICE_ROLE_KEY', input.serviceRoleKey);

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

export class SupabaseInterviewPersistence {
  readonly client: SupabaseClient;
  readonly bucketName: string;

  constructor(input: CreateSupabaseInterviewPersistenceInput = {}) {
    this.client = createSupabasePersistenceClient(input);
    this.bucketName = input.bucketName ?? 'assets';
  }

  async saveSession(input: SaveInterviewSessionInput): Promise<SupabaseInterviewSessionRow> {
    const payload = {
      id: input.sessionMetadata.sessionId,
      mode: input.sessionMetadata.mode,
      status: input.sessionMetadata.status,
      job_description_url: input.sessionMetadata.jobDescriptionUrl,
      steering_instructions: input.sessionMetadata.steeringInstructions,
      started_at: input.sessionMetadata.startedAt,
      completed_at: input.sessionMetadata.completedAt ?? null,
      current_question_index: input.currentQuestionIndex ?? 0,
      role_summary: input.roleSummary ? toJsonObject(input.roleSummary) : null,
      adaptive_session_plan: input.adaptiveSessionPlan ?? null,
      session_summary: input.sessionSummary ? toJsonObject(input.sessionSummary) : null,
    };

    const { data, error } = await this.client
      .from('interview_sessions')
      .upsert(payload, { onConflict: 'id' })
      .select('*')
      .single();

    if (error) {
      throw error;
    }

    return data as SupabaseInterviewSessionRow;
  }

  async saveQuestion(input: SaveInterviewQuestionInput): Promise<SupabaseInterviewQuestionRow> {
    const payload = {
      id: input.id,
      session_id: input.sessionId,
      question_index: input.questionIndex,
      question_text: input.text,
      question_type: input.questionType,
      confidence: input.confidence,
      asked_at: input.askedAt ?? null,
      follow_up_to_question_id: input.followUpToQuestionId ?? null,
      target_signals: toJsonObject(input.targetSignals ?? []),
      rationale: input.followUpToQuestionId ? input.rationale ?? null : input.rationale ?? null,
      blueprint: toJsonObject({
        id: input.id,
        sessionId: input.sessionId,
        index: input.questionIndex,
        text: input.text,
        questionType: input.questionType,
        confidence: input.confidence,
        askedAt: input.askedAt ?? null,
        followUpToQuestionId: input.followUpToQuestionId ?? null,
        targetSignals: input.targetSignals ?? [],
        rationale: input.rationale ?? null,
      }),
    };

    const { data, error } = await this.client
      .from('interview_questions')
      .upsert(payload, { onConflict: 'id' })
      .select('*')
      .single();

    if (error) {
      throw error;
    }

    return data as SupabaseInterviewQuestionRow;
  }

  async saveAudioAsset(input: SaveInterviewAudioAssetInput): Promise<SupabaseInterviewAudioAssetRow> {
    const assetId = crypto.randomUUID();
    const storageBucket = input.storageBucket ?? this.bucketName;
    const storagePath = input.storagePath ?? buildDefaultStoragePath({
      sessionId: input.sessionId,
      questionId: input.questionId,
      mimeType: input.mimeType,
      assetId,
    });

    if (input.file) {
      const { error } = await this.client.storage.from(storageBucket).upload(storagePath, input.file, {
        contentType: input.mimeType,
        upsert: true,
      });

      if (error) {
        throw error;
      }
    }

    const uploadedAt = new Date().toISOString();
    const payload = {
      id: assetId,
      session_id: input.sessionId,
      question_id: input.questionId ?? null,
      storage_bucket: storageBucket,
      storage_path: storagePath,
      mime_type: input.mimeType,
      original_file_name: input.originalFileName,
      duration_ms: input.durationMs ?? null,
      byte_size: input.byteSize ?? null,
      uploaded_at: uploadedAt,
    };

    const { data, error } = await this.client
      .from('interview_audio_assets')
      .insert(payload)
      .select('*')
      .single();

    if (error) {
      throw error;
    }

    return data as SupabaseInterviewAudioAssetRow;
  }

  async saveAnswer(input: SaveInterviewAnswerInput): Promise<SupabaseInterviewAnswerRow> {
    const answerId = input.id ?? crypto.randomUUID();
    const payload = {
      id: answerId,
      session_id: input.sessionId,
      question_id: input.questionId ?? null,
      question_text: input.questionText ?? null,
      audio_asset_id: input.audioAssetId ?? null,
      transcript: input.transcript,
      transcript_search_text: normalizeSearchText(input.transcript),
      transcription: toJsonObject(input.transcription),
      evaluation: toJsonObject(input.evaluation),
      ended_by_user: input.endedByUser ?? false,
      answered_at: input.answeredAt ?? new Date().toISOString(),
    };

    const { data, error } = await this.client
      .from('interview_answers')
      .upsert(payload, { onConflict: 'id' })
      .select('*')
      .single();

    if (error) {
      throw error;
    }

    return data as SupabaseInterviewAnswerRow;
  }

  async saveWeakSpots(input: SaveInterviewWeakSpotsInput): Promise<SupabaseInterviewWeakSpotRow[]> {
    if (input.weakSpots.length === 0) {
      return [];
    }

    const payload = input.weakSpots.map((weakSpot) => ({
      session_id: input.sessionId,
      tag: weakSpot.tag,
      label: weakSpot.label,
      count: weakSpot.count,
      session_count: weakSpot.sessionCount,
      severity: weakSpot.severity,
      last_observed_at: weakSpot.lastObservedAt ?? null,
    }));

    const { data, error } = await this.client
      .from('interview_weak_spots')
      .upsert(payload, { onConflict: 'session_id,tag' })
      .select('*');

    if (error) {
      throw error;
    }

    return (data ?? []) as SupabaseInterviewWeakSpotRow[];
  }

  async saveSessionSnapshot(input: {
    session: SaveInterviewSessionInput;
    questions?: SaveInterviewQuestionInput[];
    answers?: SaveInterviewAnswerInput[];
    weakSpots?: SaveInterviewWeakSpotsInput['weakSpots'];
    audioAssets?: SaveInterviewAudioAssetInput[];
  }): Promise<InterviewSessionArchive> {
    const session = await this.saveSession(input.session);

    const questions = input.questions ?? [];
    const answers = input.answers ?? [];
    const audioAssets = input.audioAssets ?? [];
    const weakSpots = input.weakSpots ?? [];

    const savedQuestions = await Promise.all(questions.map((question) => this.saveQuestion(question)));
    const savedAudioAssets = await Promise.all(audioAssets.map((asset) => this.saveAudioAsset(asset)));

    const answerPayloads = answers.map((answer, index) => {
      const linkedAudioId =
        answer.audioAssetId ??
        savedAudioAssets[index]?.id ??
        null;

      return this.saveAnswer({
        ...answer,
        audioAssetId: linkedAudioId,
      });
    });

    const savedAnswers = await Promise.all(answerPayloads);
    const savedWeakSpots = await this.saveWeakSpots({ sessionId: session.id, weakSpots });

    return {
      session,
      questions: savedQuestions,
      answers: savedAnswers,
      audioAssets: savedAudioAssets,
      weakSpots: savedWeakSpots,
    };
  }

  async loadSessionArchive(sessionId: string): Promise<InterviewSessionArchive | null> {
    const [sessionResult, questionsResult, answersResult, audioResult, weakSpotsResult] = await Promise.all([
      this.client.from('interview_sessions').select('*').eq('id', sessionId).maybeSingle(),
      this.client.from('interview_questions').select('*').eq('session_id', sessionId).order('question_index', { ascending: true }),
      this.client.from('interview_answers').select('*').eq('session_id', sessionId).order('answered_at', { ascending: true }),
      this.client.from('interview_audio_assets').select('*').eq('session_id', sessionId).order('uploaded_at', { ascending: true }),
      this.client.from('interview_weak_spots').select('*').eq('session_id', sessionId).order('count', { ascending: false }),
    ]);

    if (sessionResult.error) {
      throw sessionResult.error;
    }

    if (!sessionResult.data) {
      return null;
    }

    if (questionsResult.error) throw questionsResult.error;
    if (answersResult.error) throw answersResult.error;
    if (audioResult.error) throw audioResult.error;
    if (weakSpotsResult.error) throw weakSpotsResult.error;

    return {
      session: sessionResult.data as SupabaseInterviewSessionRow,
      questions: (questionsResult.data ?? []) as SupabaseInterviewQuestionRow[],
      answers: (answersResult.data ?? []) as SupabaseInterviewAnswerRow[],
      audioAssets: (audioResult.data ?? []) as SupabaseInterviewAudioAssetRow[],
      weakSpots: (weakSpotsResult.data ?? []) as SupabaseInterviewWeakSpotRow[],
    };
  }

  async listSessionArchives(limit = 50): Promise<InterviewSessionArchive[]> {
    const { data, error } = await this.client
      .from('interview_sessions')
      .select('*')
      .order('updated_at', { ascending: false })
      .limit(limit);

    if (error) {
      throw error;
    }

    const archives = await Promise.all(
      (data ?? []).map(async (row) => {
        const archive = await this.loadSessionArchive(row.id);
        return archive;
      }),
    );

    return archives.filter((entry): entry is InterviewSessionArchive => entry !== null);
  }

  audioPublicPath(storagePath: string): string {
    return this.client.storage.from(this.bucketName).getPublicUrl(storagePath).data.publicUrl;
  }
}

export function createSupabaseInterviewPersistence(input: CreateSupabaseInterviewPersistenceInput = {}) {
  return new SupabaseInterviewPersistence(input);
}

export function summarizeFillerWordCounts(counts: FillerWordCounts): number {
  return Object.values(counts).reduce((sum, count) => sum + count, 0);
}

export type { SupabaseClient };
