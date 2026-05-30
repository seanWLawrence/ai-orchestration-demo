import { promises as fs } from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { createSupabaseInterviewPersistence, type SupabaseInterviewAnswerRow, type SupabaseInterviewAudioAssetRow, type SupabaseInterviewSessionRow, type SupabaseInterviewWeakSpotRow } from './supabase';
import { hasSupabaseServerConfig } from './supabase/runtime';
import type { AnswerEvaluationOutput } from './validation';
import type { InterviewTranscriptionResult } from './transcription';

const ANSWERS_ROOT = path.join(process.cwd(), '.demo-data', 'interview-answers');
const SESSIONS_ROOT = path.join(process.cwd(), '.demo-data', 'interview-sessions');

export type PersistedInterviewAnswerAudio = {
  id: string;
  mimeType: string;
  storageKey: string;
  durationMs?: number;
  sessionId: string;
  questionId?: string;
  uploadedAt: string;
  originalFileName: string;
  url: string;
};

export type PersistedInterviewAnswerRecord = {
  id: string;
  sessionId: string;
  questionId?: string;
  questionText?: string;
  audio: PersistedInterviewAnswerAudio;
  transcript: string;
  evaluation: AnswerEvaluationOutput;
  transcription: InterviewTranscriptionResult;
  createdAt: string;
  updatedAt: string;
};

export type PersistedSessionAnswerSummary = {
  id: string;
  questionId?: string;
  questionText?: string;
  transcriptPreview: string;
  overallScore: number;
  followUpRecommended: boolean;
  recordedAt: string;
  audioId: string;
};

export type PersistedSessionAnswerIndex = {
  sessionId: string;
  updatedAt: string;
  answerCount: number;
  answerIds: string[];
  answers: PersistedSessionAnswerSummary[];
};

export type PersistedSessionArchiveWeakSpot = {
  tag: string;
  label: string;
  count: number;
  answerIndices: number[];
};

export type PersistedSessionArchiveAnswer = {
  id: string;
  questionLabel: string;
  questionText?: string;
  transcriptPreview: string;
  transcriptSearchText: string;
  overallScore: number;
  followUpRecommended: boolean;
  recordedAt: string;
  weakSpotTags: string[];
  conciseFeedback: string;
  fillerWordTotal: number;
};

export type PersistedSessionArchiveEntry = {
  sessionId: string;
  updatedAt: string;
  answerCount: number;
  firstRecordedAt: string | null;
  lastRecordedAt: string | null;
  averageScore: number;
  followUpCount: number;
  totalFillerWords: number;
  weakSpots: PersistedSessionArchiveWeakSpot[];
  answers: PersistedSessionArchiveAnswer[];
  searchText: string;
};

function safeSegment(value: string): string {
  return value.replace(/[^a-zA-Z0-9._-]/g, '-');
}

async function ensureRoots(): Promise<void> {
  await Promise.all([
    fs.mkdir(ANSWERS_ROOT, { recursive: true }),
    fs.mkdir(SESSIONS_ROOT, { recursive: true }),
  ]);
}

function answerPath(answerId: string): string {
  return path.join(ANSWERS_ROOT, `${safeSegment(answerId)}.json`);
}

function sessionPath(sessionId: string): string {
  return path.join(SESSIONS_ROOT, `${safeSegment(sessionId)}.json`);
}

function previewTranscript(transcript: string): string {
  const normalized = transcript.replace(/\s+/g, ' ').trim();
  if (normalized.length <= 140) {
    return normalized;
  }

  return `${normalized.slice(0, 137).trimEnd()}...`;
}

function countFillerWords(counts: PersistedInterviewAnswerRecord['evaluation']['fillerWordCounts']): number {
  return Object.values(counts).reduce((sum, count) => sum + count, 0);
}

function formatWeakSpotLabel(tag: string): string {
  return tag
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (character) => character.toUpperCase())
    .trim();
}

function buildTranscriptSearchText(transcript: string): string {
  return transcript.replace(/\s+/g, ' ').trim().toLowerCase();
}

function createSearchText(...segments: Array<string | undefined>): string {
  return segments.filter(Boolean).join(' ').toLowerCase();
}

function toSupabaseSessionRow(row: SupabaseInterviewSessionRow): PersistedSessionArchiveEntry['sessionId'] {
  return row.id;
}

function mapAudioRowToPersistedAudio(row: SupabaseInterviewAudioAssetRow): PersistedInterviewAnswerRecord['audio'] {
  return {
    id: row.id,
    mimeType: row.mime_type,
    storageKey: row.storage_path,
    durationMs: row.duration_ms ?? undefined,
    sessionId: row.session_id,
    questionId: row.question_id ?? undefined,
    uploadedAt: row.uploaded_at,
    originalFileName: row.original_file_name,
    url: `/api/audio/${row.id}`,
  };
}

function mapAnswerRowToPersistedRecord(
  row: SupabaseInterviewAnswerRow,
  audioRow: SupabaseInterviewAudioAssetRow | null,
): PersistedInterviewAnswerRecord {
  return {
    id: row.id,
    sessionId: row.session_id,
    questionId: row.question_id ?? undefined,
    questionText: row.question_text ?? undefined,
    audio: audioRow ? mapAudioRowToPersistedAudio(audioRow) : {
      id: row.audio_asset_id ?? row.id,
      mimeType: 'audio/webm',
      storageKey: row.audio_asset_id ?? row.id,
      sessionId: row.session_id,
      questionId: row.question_id ?? undefined,
      uploadedAt: row.answered_at,
      originalFileName: `${row.id}.webm`,
      url: `/api/audio/${row.audio_asset_id ?? row.id}`,
    },
    transcript: row.transcript,
    evaluation: row.evaluation as AnswerEvaluationOutput,
    transcription: row.transcription as InterviewTranscriptionResult,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapWeakSpotRowToArchiveWeakSpot(row: SupabaseInterviewWeakSpotRow): PersistedSessionArchiveWeakSpot {
  return {
    tag: row.tag,
    label: row.label,
    count: row.count,
    answerIndices: [],
  };
}

async function loadSupabaseAnswerRecord(answerId: string): Promise<PersistedInterviewAnswerRecord> {
  const persistence = createSupabaseInterviewPersistence();
  const { data: answerRow, error: answerError } = await persistence.client
    .from('interview_answers')
    .select('*')
    .eq('id', answerId)
    .maybeSingle();

  if (answerError) {
    throw answerError;
  }

  if (!answerRow) {
    throw new Error(`Answer ${answerId} not found.`);
  }

  let audioRow: SupabaseInterviewAudioAssetRow | null = null;
  if (answerRow.audio_asset_id) {
    const { data, error } = await persistence.client
      .from('interview_audio_assets')
      .select('*')
      .eq('id', answerRow.audio_asset_id)
      .maybeSingle();

    if (error) {
      throw error;
    }

    audioRow = data as SupabaseInterviewAudioAssetRow | null;
  }

  return mapAnswerRowToPersistedRecord(answerRow as SupabaseInterviewAnswerRow, audioRow);
}

async function loadSupabaseSessionAnswers(sessionId: string): Promise<PersistedInterviewAnswerRecord[]> {
  const persistence = createSupabaseInterviewPersistence();
  const [answersResult, audioResult] = await Promise.all([
    persistence.client.from('interview_answers').select('*').eq('session_id', sessionId).order('answered_at', { ascending: true }),
    persistence.client.from('interview_audio_assets').select('*').eq('session_id', sessionId),
  ]);

  if (answersResult.error) {
    throw answersResult.error;
  }

  if (audioResult.error) {
    throw audioResult.error;
  }

  const audioMap = new Map<string, SupabaseInterviewAudioAssetRow>();
  for (const audioRow of (audioResult.data ?? []) as SupabaseInterviewAudioAssetRow[]) {
    audioMap.set(audioRow.id, audioRow);
  }

  return (answersResult.data ?? []).map((answerRow) => {
    const typedRow = answerRow as SupabaseInterviewAnswerRow;
    const audioRow = typedRow.audio_asset_id ? audioMap.get(typedRow.audio_asset_id) ?? null : null;
    return mapAnswerRowToPersistedRecord(typedRow, audioRow);
  });
}

async function listSupabaseSessionArchives(): Promise<PersistedSessionArchiveEntry[]> {
  const persistence = createSupabaseInterviewPersistence();
  const archives = await persistence.listSessionArchives();

  return archives.map((archive) => {
    const sortedAnswers = [...archive.answers].sort((left, right) => left.answered_at.localeCompare(right.answered_at));
    const weakSpotMap = new Map<string, PersistedSessionArchiveWeakSpot>();

    const answers = sortedAnswers.map((answer, index) => {
      const audioAsset = archive.audioAssets.find((asset) => asset.id === answer.audio_asset_id) ?? null;
      const weakSpotTags = (answer.evaluation as AnswerEvaluationOutput).weakSpotTags ?? [];
      weakSpotTags.forEach((tag) => {
        const existing = weakSpotMap.get(tag);
        if (existing) {
          existing.count += 1;
          existing.answerIndices.push(index + 1);
          return;
        }

        weakSpotMap.set(tag, {
          tag,
          label: formatWeakSpotLabel(tag),
          count: 1,
          answerIndices: [index + 1],
        });
      });

      const transcript = answer.transcript;
      const transcriptSearchText = buildTranscriptSearchText(transcript);
      return {
        id: answer.id,
        questionLabel: answer.question_text?.trim() || answer.question_id || `Question ${index + 1}`,
        questionText: answer.question_text ?? undefined,
        transcriptPreview: previewTranscript(transcript),
        transcriptSearchText,
        overallScore: (answer.evaluation as AnswerEvaluationOutput).score.overallScore,
        followUpRecommended: (answer.evaluation as AnswerEvaluationOutput).followUpRecommended,
        recordedAt: answer.created_at,
        weakSpotTags,
        conciseFeedback: (answer.evaluation as AnswerEvaluationOutput).conciseFeedback,
        fillerWordTotal: countFillerWords((answer.evaluation as AnswerEvaluationOutput).fillerWordCounts),
      } satisfies PersistedSessionArchiveAnswer;
    });

    const firstRecordedAt: string | null = answers[0]?.recordedAt ?? null;
    const lastRecordedAt: string | null = answers.at(-1)?.recordedAt ?? null;
    const averageScore = answers.length
      ? Number((answers.reduce((sum, answer) => sum + answer.overallScore, 0) / answers.length).toFixed(1))
      : 0;
    const followUpCount = answers.filter((answer) => answer.followUpRecommended).length;
    const totalFillerWords = answers.reduce((sum, answer) => sum + answer.fillerWordTotal, 0);
    const weakSpots = [...weakSpotMap.values()].sort((left, right) => right.count - left.count || left.tag.localeCompare(right.tag));
    const searchText = createSearchText(
      archive.session.id,
      archive.session.id,
      answers.map((answer) => answer.questionLabel).join(' '),
      answers.map((answer) => answer.questionText ?? '').join(' '),
      answers.map((answer) => answer.transcriptSearchText).join(' '),
      answers.map((answer) => answer.conciseFeedback).join(' '),
      weakSpots.map((weakSpot) => `${weakSpot.tag} ${weakSpot.label}`).join(' '),
    );

    return {
      sessionId: toSupabaseSessionRow(archive.session),
      updatedAt: archive.session.updated_at,
      answerCount: answers.length,
      firstRecordedAt,
      lastRecordedAt,
      averageScore,
      followUpCount,
      totalFillerWords,
      weakSpots,
      answers,
      searchText,
    };
  });
}

export async function persistInterviewAnswerRecord(input: {
  sessionId: string;
  questionId?: string;
  questionText?: string;
  audio: PersistedInterviewAnswerAudio;
  transcript: string;
  evaluation: AnswerEvaluationOutput;
  transcription: InterviewTranscriptionResult;
}): Promise<PersistedInterviewAnswerRecord> {
  const now = new Date().toISOString();

  if (hasSupabaseServerConfig()) {
    const persistence = createSupabaseInterviewPersistence();
    const answerId = crypto.randomUUID();
    const saved = await persistence.saveAnswer({
      id: answerId,
      sessionId: input.sessionId,
      questionId: input.questionId,
      questionText: input.questionText,
      audioAssetId: input.audio.id,
      transcript: input.transcript,
      transcription: input.transcription,
      evaluation: input.evaluation,
      answeredAt: now,
      endedByUser: false,
    });

    return {
      id: saved.id,
      sessionId: saved.session_id,
      questionId: saved.question_id ?? undefined,
      questionText: saved.question_text ?? undefined,
      audio: input.audio,
      transcript: saved.transcript,
      evaluation: saved.evaluation as AnswerEvaluationOutput,
      transcription: saved.transcription as InterviewTranscriptionResult,
      createdAt: saved.created_at,
      updatedAt: saved.updated_at,
    };
  }

  await ensureRoots();

  const record: PersistedInterviewAnswerRecord = {
    id: crypto.randomUUID(),
    sessionId: input.sessionId,
    questionId: input.questionId,
    questionText: input.questionText,
    audio: input.audio,
    transcript: input.transcript,
    evaluation: input.evaluation,
    transcription: input.transcription,
    createdAt: now,
    updatedAt: now,
  };

  await fs.writeFile(answerPath(record.id), JSON.stringify(record, null, 2), 'utf8');
  await upsertSessionAnswerIndex(record);

  return record;
}

async function upsertSessionAnswerIndex(record: PersistedInterviewAnswerRecord): Promise<void> {
  const existing = await loadSessionAnswerIndex(record.sessionId).catch(() => null);
  const answerSummary: PersistedSessionAnswerSummary = {
    id: record.id,
    questionId: record.questionId,
    questionText: record.questionText,
    transcriptPreview: previewTranscript(record.transcript),
    overallScore: record.evaluation.score.overallScore,
    followUpRecommended: record.evaluation.followUpRecommended,
    recordedAt: record.createdAt,
    audioId: record.audio.id,
  };

  const nextAnswers = existing
    ? [
        ...existing.answers.filter((entry) => entry.id !== record.id),
        answerSummary,
      ]
    : [answerSummary];

  const nextIndex: PersistedSessionAnswerIndex = {
    sessionId: record.sessionId,
    updatedAt: record.updatedAt,
    answerCount: nextAnswers.length,
    answerIds: nextAnswers.map((entry) => entry.id),
    answers: nextAnswers,
  };

  await fs.writeFile(sessionPath(record.sessionId), JSON.stringify(nextIndex, null, 2), 'utf8');
}

export async function loadPersistedInterviewAnswer(answerId: string): Promise<PersistedInterviewAnswerRecord> {
  if (hasSupabaseServerConfig()) {
    return loadSupabaseAnswerRecord(answerId);
  }

  await ensureRoots();
  const raw = await fs.readFile(answerPath(answerId), 'utf8');
  return JSON.parse(raw) as PersistedInterviewAnswerRecord;
}

export async function loadSessionAnswerIndex(sessionId: string): Promise<PersistedSessionAnswerIndex> {
  if (hasSupabaseServerConfig()) {
    const answers = await loadSupabaseSessionAnswers(sessionId);
    return {
      sessionId,
      updatedAt: answers.at(-1)?.updatedAt ?? new Date(0).toISOString(),
      answerCount: answers.length,
      answerIds: answers.map((answer) => answer.id),
      answers: answers.map((answer) => ({
        id: answer.id,
        questionId: answer.questionId,
        questionText: answer.questionText,
        transcriptPreview: previewTranscript(answer.transcript),
        overallScore: answer.evaluation.score.overallScore,
        followUpRecommended: answer.evaluation.followUpRecommended,
        recordedAt: answer.createdAt,
        audioId: answer.audio.id,
      })),
    };
  }

  await ensureRoots();
  const raw = await fs.readFile(sessionPath(sessionId), 'utf8');
  return JSON.parse(raw) as PersistedSessionAnswerIndex;
}

export async function loadSessionAnswers(sessionId: string): Promise<PersistedInterviewAnswerRecord[]> {
  if (hasSupabaseServerConfig()) {
    return loadSupabaseSessionAnswers(sessionId);
  }

  try {
    const index = await loadSessionAnswerIndex(sessionId);
    const records = await Promise.all(
      index.answers.map(async (summary) => {
        try {
          return await loadPersistedInterviewAnswer(summary.id);
        } catch {
          return null;
        }
      }),
    );

    return records.filter((record): record is PersistedInterviewAnswerRecord => record !== null);
  } catch {
    return [];
  }
}

export async function listPersistedInterviewSessions(): Promise<PersistedSessionArchiveEntry[]> {
  if (hasSupabaseServerConfig()) {
    return listSupabaseSessionArchives();
  }

  await ensureRoots();

  const files = await fs.readdir(SESSIONS_ROOT, { withFileTypes: true });
  const sessionIds = files
    .filter((entry) => entry.isFile() && entry.name.endsWith('.json'))
    .map((entry) => entry.name.replace(/\.json$/, ''));

  const sessions: Array<PersistedSessionArchiveEntry | null> = await Promise.all(
    sessionIds.map(async (sessionId) => {
      try {
        const index = await loadSessionAnswerIndex(sessionId);
        const answers = await loadSessionAnswers(sessionId);
        const orderedAnswers = [...answers].sort((left, right) => left.createdAt.localeCompare(right.createdAt));
        const weakSpotMap = new Map<string, PersistedSessionArchiveWeakSpot>();

        const archiveAnswers: PersistedSessionArchiveAnswer[] = orderedAnswers.map((answer, answerIndex) => {
          const fillerWordTotal = countFillerWords(answer.evaluation.fillerWordCounts);
          const transcriptSearchText = buildTranscriptSearchText(answer.transcript);
          const questionLabel = answer.questionText?.trim() || answer.questionId || `Question ${answerIndex + 1}`;

          answer.evaluation.weakSpotTags.forEach((tag) => {
            const existing = weakSpotMap.get(tag);
            if (existing) {
              existing.count += 1;
              existing.answerIndices.push(answerIndex + 1);
              return;
            }

            weakSpotMap.set(tag, {
              tag,
              label: formatWeakSpotLabel(tag),
              count: 1,
              answerIndices: [answerIndex + 1],
            });
          });

          return {
            id: answer.id,
            questionLabel,
            questionText: answer.questionText,
            transcriptPreview: previewTranscript(answer.transcript),
            transcriptSearchText,
            overallScore: answer.evaluation.score.overallScore,
            followUpRecommended: answer.evaluation.followUpRecommended,
            recordedAt: answer.createdAt,
            weakSpotTags: answer.evaluation.weakSpotTags,
            conciseFeedback: answer.evaluation.conciseFeedback,
            fillerWordTotal,
          };
        });

        const firstRecordedAt: string | null = archiveAnswers[0]?.recordedAt ?? null;
        const lastRecordedAt: string | null = archiveAnswers.at(-1)?.recordedAt ?? null;
        const averageScore = archiveAnswers.length
          ? Number((archiveAnswers.reduce((sum, answer) => sum + answer.overallScore, 0) / archiveAnswers.length).toFixed(1))
          : 0;
        const followUpCount = archiveAnswers.filter((answer) => answer.followUpRecommended).length;
        const totalFillerWords = archiveAnswers.reduce((sum, answer) => sum + answer.fillerWordTotal, 0);
        const weakSpots = [...weakSpotMap.values()].sort((left, right) => right.count - left.count || left.tag.localeCompare(right.tag));
        const searchText = createSearchText(
          sessionId,
          index.sessionId,
          archiveAnswers.map((answer) => answer.questionLabel).join(' '),
          archiveAnswers.map((answer) => answer.questionText ?? '').join(' '),
          archiveAnswers.map((answer) => answer.transcriptSearchText).join(' '),
          archiveAnswers.map((answer) => answer.conciseFeedback).join(' '),
          weakSpots.map((weakSpot) => `${weakSpot.tag} ${weakSpot.label}`).join(' '),
        );

        const archiveEntry: PersistedSessionArchiveEntry = {
          sessionId,
          updatedAt: index.updatedAt,
          answerCount: archiveAnswers.length,
          firstRecordedAt,
          lastRecordedAt,
          averageScore,
          followUpCount,
          totalFillerWords,
          weakSpots,
          answers: archiveAnswers,
          searchText,
        };

        return archiveEntry;
      } catch {
        return null;
      }
    }),
  );

  return (sessions.filter((entry) => entry !== null) as PersistedSessionArchiveEntry[]).sort((left, right) =>
    right.updatedAt.localeCompare(left.updatedAt),
  );
}
