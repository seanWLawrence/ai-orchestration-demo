import { NextResponse } from 'next/server';
import { storeInterviewAudio } from '../../../src/lib/audio-storage';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const audioValue = formData.get('audio');
    const file = audioValue instanceof File ? audioValue : null;

    if (!file) {
      return NextResponse.json(
        { ok: false, error: 'Missing audio file.' },
        { status: 400 },
      );
    }

    const sessionId = String(formData.get('sessionId') ?? '').trim();
    if (!sessionId) {
      return NextResponse.json(
        { ok: false, error: 'Missing session id.' },
        { status: 400 },
      );
    }

    const questionId = String(formData.get('questionId') ?? '').trim() || undefined;
    const durationRaw = String(formData.get('durationMs') ?? '').trim();
    const durationMs = durationRaw ? Number(durationRaw) : undefined;

    const stored = await storeInterviewAudio({
      file,
      sessionId,
      questionId,
      durationMs: Number.isFinite(durationMs) ? durationMs : undefined,
    });

    return NextResponse.json({
      ok: true,
      data: stored,
    });
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error: 'Unable to store the audio recording right now.',
      },
      { status: 500 },
    );
  }
}
