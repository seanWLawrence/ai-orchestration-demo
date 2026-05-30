"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { InterviewMode } from '../lib/interview-types';
import type { StoredInterviewAudio } from '../lib/audio-storage';

type AudioRecorderProps = {
  sessionId: string;
  questionId: string;
  mode: InterviewMode;
  onUploaded?: (asset: StoredInterviewAudio) => void;
  onStatusChange?: (status: RecorderStatus) => void;
};

type RecorderState = 'idle' | 'recording' | 'uploading' | 'error';
type RecorderStatus = 'idle' | 'recording' | 'saving' | 'saved' | 'error';

function pickSupportedMimeType(): string | undefined {
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/ogg',
    'audio/mp4',
  ];

  if (typeof MediaRecorder === 'undefined') {
    return undefined;
  }

  return candidates.find((candidate) => MediaRecorder.isTypeSupported(candidate));
}

function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.round(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60)
    .toString()
    .padStart(2, '0');
  const seconds = (totalSeconds % 60).toString().padStart(2, '0');
  return `${minutes}:${seconds}`;
}

export function AudioRecorder({ sessionId, questionId, mode, onUploaded, onStatusChange }: AudioRecorderProps) {
  const [state, setState] = useState<RecorderState>('idle');
  const [message, setMessage] = useState('No recording yet.');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const startedAtRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);

  const canRecord = useMemo(() => state !== 'uploading', [state]);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const stopTracks = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }, []);

  const endSession = useCallback(() => {
    clearTimer();
    stopTracks();
    mediaRecorderRef.current = null;
    startedAtRef.current = null;
  }, [clearTimer, stopTracks]);

  useEffect(() => {
    return () => {
      clearTimer();
      stopTracks();
    };
  }, [clearTimer, stopTracks]);

  const uploadRecording = useCallback(
    async (blob: Blob, durationMs: number) => {
      const formData = new FormData();
      const fileExtension = blob.type.includes('ogg') ? 'ogg' : blob.type.includes('mp4') ? 'm4a' : 'webm';
      const fileName = `interview-${sessionId}-${Date.now()}.${fileExtension}`;
      formData.append('audio', new File([blob], fileName, { type: blob.type || 'audio/webm' }));
      formData.append('sessionId', sessionId);
      formData.append('questionId', questionId);
      formData.append('mode', mode);
      formData.append('durationMs', String(durationMs));

      const response = await fetch('/api/audio', {
        method: 'POST',
        body: formData,
      });

      const payload = (await response.json().catch(() => null)) as
        | { ok: true; data: StoredInterviewAudio }
        | { ok: false; error?: string }
        | null;

      if (!response.ok || !payload || !('ok' in payload) || !payload.ok) {
        throw new Error(payload && 'error' in payload && payload.error ? payload.error : 'Upload failed.');
      }

      return payload.data;
    },
    [mode, questionId, sessionId],
  );

  const handleStartRecording = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      const nextMessage = 'Microphone access is not available in this browser.';
      setError(nextMessage);
      setMessage(nextMessage);
      setState('error');
      onStatusChange?.('error');
      return;
    }

    try {
      setError(null);
      setMessage('Requesting microphone access.');
      onStatusChange?.('recording');

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = pickSupportedMimeType();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);

      chunksRef.current = [];
      streamRef.current = stream;
      mediaRecorderRef.current = recorder;
      startedAtRef.current = Date.now();
      setElapsedMs(0);
      setState('recording');
      setMessage('Recording. Stop when finished.');

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onerror = () => {
        setError('Recording error.');
        setState('error');
        setMessage('Recording failed.');
        onStatusChange?.('error');
        endSession();
      };

      recorder.onstop = async () => {
        const startedAt = startedAtRef.current ?? Date.now();
        const durationMs = Date.now() - startedAt;
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        chunksRef.current = [];
        endSession();

        if (blob.size === 0) {
          const nextMessage = 'Recording was empty.';
          setError(nextMessage);
          setMessage(nextMessage);
          setState('error');
          onStatusChange?.('error');
          return;
        }

        try {
          setState('uploading');
          setMessage('Saving recording.');
          onStatusChange?.('saving');
          const uploaded = await uploadRecording(blob, durationMs);
          setMessage('Recording saved.');
          setState('idle');
          setElapsedMs(durationMs);
          onStatusChange?.('saved');
          onUploaded?.(uploaded);
        } catch (uploadError) {
          const nextMessage = uploadError instanceof Error ? uploadError.message : 'Upload failed.';
          setError(nextMessage);
          setMessage(nextMessage);
          setState('error');
          onStatusChange?.('error');
        }
      };

      timerRef.current = window.setInterval(() => {
        if (startedAtRef.current !== null) {
          setElapsedMs(Date.now() - startedAtRef.current);
        }
      }, 250);

      recorder.start();
    } catch (startError) {
      const nextMessage = startError instanceof Error ? startError.message : 'Unable to access microphone.';
      setError(nextMessage);
      setMessage(nextMessage);
      setState('error');
      onStatusChange?.('error');
      endSession();
    }
  }, [endSession, onStatusChange, onUploaded, uploadRecording]);

  const handleStopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      setMessage('Stopping recording.');
      onStatusChange?.('saving');
      mediaRecorderRef.current.stop();
    }
  }, [onStatusChange]);

  const buttonLabel = state === 'recording' ? 'Stop and save' : state === 'uploading' ? 'Saving…' : 'Start recording';

  return (
    <div style={{ display: 'grid', gap: '1rem' }}>
      <div style={{ display: 'grid', gap: 8 }}>
        <p style={{ margin: 0, color: '#93c5fd', fontSize: 13, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
          Audio capture
        </p>
        <p style={{ margin: 0, color: '#cbd5e1', lineHeight: 1.6 }}>
          Use the microphone. Stop to save the answer.
        </p>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
        {state === 'recording' ? (
          <button
            type="button"
            onClick={handleStopRecording}
            style={{
              border: 'none',
              borderRadius: 14,
              background: '#ef4444',
              color: 'white',
              fontSize: 16,
              fontWeight: 700,
              padding: '0.95rem 1.3rem',
              cursor: 'pointer',
            }}
          >
            {buttonLabel}
          </button>
        ) : (
          <button
            type="button"
            disabled={!canRecord}
            onClick={handleStartRecording}
            style={{
              border: 'none',
              borderRadius: 14,
              background: canRecord ? 'linear-gradient(135deg, #2563eb, #7c3aed)' : 'rgba(255,255,255,0.12)',
              color: 'white',
              fontSize: 16,
              fontWeight: 700,
              padding: '0.95rem 1.3rem',
              cursor: canRecord ? 'pointer' : 'not-allowed',
            }}
          >
            {buttonLabel}
          </button>
        )}

        <div style={{ display: 'grid', gap: 4, color: '#cbd5e1' }}>
          <span style={{ fontSize: 13, color: '#94a3b8' }}>Timer</span>
          <span style={{ fontSize: 16, fontVariantNumeric: 'tabular-nums' }}>{formatDuration(elapsedMs)}</span>
        </div>
      </div>

      <div style={{ display: 'grid', gap: 6, padding: '0.85rem 1rem', borderRadius: 16, background: 'rgba(255,255,255,0.04)', color: '#cbd5e1' }}>
        <span style={{ fontSize: 13, color: '#94a3b8' }}>Status</span>
        <span style={{ fontSize: 15 }}>{message}</span>
      </div>

      {error ? <p style={{ margin: 0, color: '#fca5a5', fontSize: 14 }}>{error}</p> : null}
    </div>
  );
}
