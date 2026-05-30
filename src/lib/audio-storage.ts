import crypto from 'node:crypto';
import path from 'node:path';
import { promises as fs } from 'node:fs';
import { createSupabaseInterviewPersistence } from './supabase';
import { hasSupabaseServerConfig, getSupabaseAudioBucketName } from './supabase/runtime';
import type { SupabaseInterviewAudioAssetRow } from './supabase';
import type { AudioAsset } from './validation';

const STORAGE_ROOT = path.join(process.cwd(), '.demo-data', 'assets');

export type StoredInterviewAudio = AudioAsset & {
  sessionId: string;
  questionId?: string;
  uploadedAt: string;
  originalFileName: string;
  url: string;
};

type StoreInterviewAudioInput = {
  file: File;
  sessionId: string;
  questionId?: string;
  durationMs?: number;
};

function extensionForMimeType(mimeType: string): string {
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

export function buildStoredInterviewAudioPaths(id: string, mimeType: string) {
  const ext = extensionForMimeType(mimeType);
  const fileName = `${id}.${ext}`;
  return {
    fileName,
    audioPath: path.join(STORAGE_ROOT, fileName),
    metadataPath: path.join(STORAGE_ROOT, `${id}.json`),
    storageKey: path.posix.join('assets', fileName),
    url: `/api/audio/${id}`,
  };
}

function toStoredInterviewAudio(row: SupabaseInterviewAudioAssetRow): StoredInterviewAudio {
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

async function storeInterviewAudioLocally(input: StoreInterviewAudioInput): Promise<StoredInterviewAudio> {
  await fs.mkdir(STORAGE_ROOT, { recursive: true });

  const id = crypto.randomUUID();
  const mimeType = input.file.type || 'audio/webm';
  const { audioPath, metadataPath, fileName, storageKey, url } = buildStoredInterviewAudioPaths(id, mimeType);
  const buffer = Buffer.from(await input.file.arrayBuffer());
  await fs.writeFile(audioPath, buffer);

  const uploadedAt = new Date().toISOString();
  const metadata = {
    id,
    sessionId: safeSegment(input.sessionId),
    questionId: input.questionId ?? '',
    uploadedAt,
    mimeType,
    fileName,
    originalFileName: input.file.name || fileName,
    storageKey,
    durationMs: input.durationMs,
  };

  await fs.writeFile(metadataPath, JSON.stringify(metadata, null, 2), 'utf8');

  return {
    id,
    mimeType,
    storageKey,
    durationMs: input.durationMs,
    sessionId: input.sessionId,
    questionId: input.questionId,
    uploadedAt,
    originalFileName: metadata.originalFileName,
    url,
  };
}

async function storeInterviewAudioInSupabase(input: StoreInterviewAudioInput): Promise<StoredInterviewAudio> {
  const persistence = createSupabaseInterviewPersistence({ bucketName: getSupabaseAudioBucketName() });
  const row = await persistence.saveAudioAsset({
    file: input.file,
    sessionId: input.sessionId,
    questionId: input.questionId,
    originalFileName: input.file.name || `${input.sessionId}.webm`,
    mimeType: input.file.type || 'audio/webm',
    durationMs: input.durationMs,
    byteSize: input.file.size,
  });

  return toStoredInterviewAudio(row);
}

export async function storeInterviewAudio(input: StoreInterviewAudioInput): Promise<StoredInterviewAudio> {
  if (hasSupabaseServerConfig()) {
    return storeInterviewAudioInSupabase(input);
  }

  return storeInterviewAudioLocally(input);
}

async function loadStoredInterviewAudioLocally(id: string) {
  await fs.mkdir(STORAGE_ROOT, { recursive: true });

  const metadataPath = path.join(STORAGE_ROOT, `${id}.json`);
  const metadataRaw = await fs.readFile(metadataPath, 'utf8');
  const metadata = JSON.parse(metadataRaw) as {
    mimeType: string;
    fileName: string;
    originalFileName: string;
    uploadedAt: string;
    sessionId: string;
    questionId?: string;
    storageKey: string;
    durationMs?: number;
  };

  const audioPath = path.join(STORAGE_ROOT, metadata.fileName);
  const audioBuffer = await fs.readFile(audioPath);

  return {
    id,
    metadata,
    audioBuffer,
  };
}

async function loadStoredInterviewAudioFromSupabase(id: string) {
  const persistence = createSupabaseInterviewPersistence({ bucketName: getSupabaseAudioBucketName() });
  const { data, error } = await persistence.client
    .from('interview_audio_assets')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (error) {
    throw error;
  }

  if (!data) {
    throw new Error(`Audio asset ${id} not found.`);
  }

  const row = data as SupabaseInterviewAudioAssetRow;
  const downloadResult = await persistence.client.storage.from(row.storage_bucket).download(row.storage_path);

  if (downloadResult.error) {
    throw downloadResult.error;
  }

  if (!downloadResult.data) {
    throw new Error(`Unable to download audio asset ${id}.`);
  }

  const audioBuffer = Buffer.from(await downloadResult.data.arrayBuffer());

  return {
    id,
    metadata: {
      mimeType: row.mime_type,
      fileName: path.posix.basename(row.storage_path),
      originalFileName: row.original_file_name,
      uploadedAt: row.uploaded_at,
      sessionId: row.session_id,
      questionId: row.question_id ?? undefined,
      storageKey: row.storage_path,
      durationMs: row.duration_ms ?? undefined,
    },
    audioBuffer,
  };
}

export async function loadStoredInterviewAudio(id: string) {
  if (hasSupabaseServerConfig()) {
    return loadStoredInterviewAudioFromSupabase(id);
  }

  return loadStoredInterviewAudioLocally(id);
}
