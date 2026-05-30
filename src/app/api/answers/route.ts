import { NextResponse } from 'next/server';
import { z } from 'zod';
import { loadStoredInterviewAudio } from '../../../lib/audio-storage';
import { evaluateInterviewAnswer } from '../../../lib/evaluation';
import { persistInterviewAnswerRecord } from '../../../lib/interview-answer-store';
import { transcribeInterviewAudio } from '../../../lib/transcription';

export const runtime = 'nodejs';

const answerSubmissionSchema = z.object({
  audioId: z.string().trim().min(1),
  sessionId: z.string().trim().min(1).optional(),
  questionId: z.string().trim().min(1).optional(),
  questionText: z.string().trim().min(1).optional(),
  mode: z.enum([
    'behavioral',
    'technical',
    'system-design',
    'project-deep-dive',
    'mixed',
  ]).optional(),
});

async function parseSubmission(request: Request): Promise<unknown> {
  const contentType = request.headers.get('content-type') ?? '';
  if (contentType.includes('multipart/form-data')) {
    const formData = await request.formData();
    return {
      audioId: String(formData.get('audioId') ?? formData.get('audio') ?? '').trim(),
      sessionId: String(formData.get('sessionId') ?? '').trim() || undefined,
      questionId: String(formData.get('questionId') ?? '').trim() || undefined,
      questionText: String(formData.get('questionText') ?? '').trim() || undefined,
      mode: String(formData.get('mode') ?? '').trim() || undefined,
    };
  }

  return request.json().catch(() => null);
}

export async function POST(request: Request) {
  try {
    const body = await parseSubmission(request);
    const parsed = answerSubmissionSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: 'Invalid answer submission.',
          issues: parsed.error.issues,
        },
        { status: 400 },
      );
    }

    const storedAudio = await loadStoredInterviewAudio(parsed.data.audioId);
    if (parsed.data.sessionId && parsed.data.sessionId !== storedAudio.metadata.sessionId) {
      return NextResponse.json(
        {
          ok: false,
          error: 'The provided session id does not match the uploaded audio.',
        },
        { status: 409 },
      );
    }

    if (parsed.data.questionId && storedAudio.metadata.questionId && parsed.data.questionId !== storedAudio.metadata.questionId) {
      return NextResponse.json(
        {
          ok: false,
          error: 'The provided question id does not match the uploaded audio.',
        },
        { status: 409 },
      );
    }

    const transcription = await transcribeInterviewAudio({
      audioId: storedAudio.id,
      sessionId: storedAudio.metadata.sessionId,
      questionId: parsed.data.questionId ?? storedAudio.metadata.questionId,
      mimeType: storedAudio.metadata.mimeType,
      originalFileName: storedAudio.metadata.originalFileName,
      durationMs: storedAudio.metadata.durationMs,
      audioBuffer: storedAudio.audioBuffer,
    });

    const evaluation = evaluateInterviewAnswer({
      transcript: transcription.transcript,
      sessionId: storedAudio.metadata.sessionId,
      questionId: parsed.data.questionId ?? storedAudio.metadata.questionId,
      questionText: parsed.data.questionText,
      mode: parsed.data.mode,
      transcriptionConfidence: transcription.confidence,
    });

    const persisted = await persistInterviewAnswerRecord({
      sessionId: storedAudio.metadata.sessionId,
      questionId: parsed.data.questionId ?? storedAudio.metadata.questionId,
      questionText: parsed.data.questionText,
      audio: {
        id: storedAudio.id,
        mimeType: storedAudio.metadata.mimeType,
        storageKey: storedAudio.metadata.storageKey,
        durationMs: storedAudio.metadata.durationMs,
        sessionId: storedAudio.metadata.sessionId,
        questionId: parsed.data.questionId ?? storedAudio.metadata.questionId,
        uploadedAt: storedAudio.metadata.uploadedAt,
        originalFileName: storedAudio.metadata.originalFileName,
        url: `/api/audio/${storedAudio.id}`,
      },
      transcript: transcription.transcript,
      evaluation,
      transcription,
    });

    return NextResponse.json({
      ok: true,
      data: {
        answerId: persisted.id,
        sessionId: persisted.sessionId,
        questionId: persisted.questionId,
        audio: persisted.audio,
        transcript: persisted.transcript,
        evaluation: persisted.evaluation,
        transcription: persisted.transcription,
        createdAt: persisted.createdAt,
      },
    });
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error: 'Unable to analyze this answer right now.',
      },
      { status: 500 },
    );
  }
}
