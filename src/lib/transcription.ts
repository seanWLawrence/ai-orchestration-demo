import { createHash } from 'node:crypto';

export type InterviewTranscriptionInput = {
  audioId: string;
  sessionId: string;
  questionId?: string;
  mimeType: string;
  originalFileName: string;
  durationMs?: number;
  audioBuffer: Buffer;
};

export type InterviewTranscriptionResult = {
  transcript: string;
  provider: string;
  confidence: number;
  usedFallback: boolean;
};

const DEMO_SENTENCES = [
  'I focused on the tradeoffs and tried to keep the answer practical.',
  'The main thing I would emphasize is ownership, communication, and follow-through.',
  'I would approach the problem by clarifying the goal, then narrowing the scope, then validating the result.',
  'There were a few constraints, so I balanced speed, maintainability, and risk.',
  'If I had more time, I would add measurement, testing, and a clearer rollout plan.',
  'The outcome was acceptable, but I would tighten the structure and make the rationale more specific.',
  'I worked through the problem step by step and tried to avoid hand-waving.',
  'I would probably call out the biggest assumption explicitly before going deeper.',
];

function getConfiguredProvider(): string | null {
  const endpoint = process.env.TRANSCRIPTION_ENDPOINT?.trim();
  if (endpoint) {
    return endpoint;
  }

  return null;
}

function createDemoTranscript(input: InterviewTranscriptionInput): InterviewTranscriptionResult {
  const checksum = createHash('sha256').update(input.audioBuffer).digest('hex');
  const durationMs = input.durationMs ?? Math.max(1000, Math.round(input.audioBuffer.length / 14));
  const sentenceCount = Math.max(2, Math.min(4, Math.ceil(durationMs / 7000)));
  const sentences: string[] = [];

  for (let index = 0; index < sentenceCount; index += 1) {
    const cursor = index * 6;
    const chunk = checksum.slice(cursor, cursor + 6) || checksum.slice(0, 6);
    const sentenceIndex = Number.parseInt(chunk.slice(0, 2), 16) % DEMO_SENTENCES.length;
    const prefix = index === 0
      ? `Demo transcript for ${input.originalFileName || input.audioId}.`
      : '';
    const sessionBit = index === 0
      ? ` Session ${input.sessionId}${input.questionId ? `, question ${input.questionId}` : ''}.`
      : '';
    sentences.push(`${prefix}${sessionBit} ${DEMO_SENTENCES[sentenceIndex]}`.trim());
  }

  return {
    transcript: sentences.join(' '),
    provider: 'demo-fallback',
    confidence: 0.42,
    usedFallback: true,
  };
}

async function transcribeWithConfiguredProvider(
  input: InterviewTranscriptionInput,
  endpoint: string,
): Promise<InterviewTranscriptionResult> {
  const apiKey = process.env.TRANSCRIPTION_API_KEY?.trim();
  const payload = {
    audioId: input.audioId,
    sessionId: input.sessionId,
    questionId: input.questionId,
    mimeType: input.mimeType,
    originalFileName: input.originalFileName,
    durationMs: input.durationMs,
    audioBase64: input.audioBuffer.toString('base64'),
  };

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(`Transcription provider responded with ${response.status}.`);
  }

  const data = (await response.json()) as Partial<InterviewTranscriptionResult> & {
    transcript?: string;
    confidence?: number;
    provider?: string;
    usedFallback?: boolean;
  };

  const transcript = String(data.transcript ?? '').trim();
  if (!transcript) {
    throw new Error('Transcription provider returned an empty transcript.');
  }

  return {
    transcript,
    provider: data.provider?.trim() || 'configured-provider',
    confidence: typeof data.confidence === 'number' ? data.confidence : 0.8,
    usedFallback: Boolean(data.usedFallback ?? false),
  };
}

export async function transcribeInterviewAudio(
  input: InterviewTranscriptionInput,
): Promise<InterviewTranscriptionResult> {
  const endpoint = getConfiguredProvider();
  if (!endpoint) {
    return createDemoTranscript(input);
  }

  try {
    return await transcribeWithConfiguredProvider(input, endpoint);
  } catch {
    return createDemoTranscript(input);
  }
}
