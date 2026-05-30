import { NextResponse } from 'next/server';
import { loadStoredInterviewAudio } from '../../../../src/lib/audio-storage';

export const runtime = 'nodejs';

export async function GET(
  _request: Request,
  { params }: { params: { audioId: string } },
) {
  try {
    const stored = await loadStoredInterviewAudio(params.audioId);

    return new NextResponse(stored.audioBuffer, {
      headers: {
        'Content-Type': stored.metadata.mimeType,
        'Content-Disposition': `inline; filename="${stored.metadata.originalFileName || `${stored.id}.webm`}"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Recording not found.' },
      { status: 404 },
    );
  }
}
