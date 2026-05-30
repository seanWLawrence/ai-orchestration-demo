"use client";

import { useMemo, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { sessionSetupInputSchema, type SessionSetupInput } from '../lib/validation';
import { ModeSelector } from './mode-selector';

const defaultMode: SessionSetupInput['mode'] = 'mixed';

function normalizeJobDescriptionUrl(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) {
    return '';
  }

  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }

  return `https://${trimmed}`;
}

export function SessionSetupForm() {
  const router = useRouter();
  const [jobDescriptionUrl, setJobDescriptionUrl] = useState('');
  const [mode, setMode] = useState(defaultMode);
  const [steeringInstructions, setSteeringInstructions] = useState('');
  const [error, setError] = useState<string | null>(null);

  const canSubmit = useMemo(() => jobDescriptionUrl.trim().length > 0, [jobDescriptionUrl]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const payload = {
      jobDescriptionUrl: normalizeJobDescriptionUrl(jobDescriptionUrl),
      mode,
      steeringInstructions,
    } satisfies SessionSetupInput;

    const parsed = sessionSetupInputSchema.safeParse(payload);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Please check the form and try again.');
      return;
    }

    setError(null);
    setJobDescriptionUrl(parsed.data.jobDescriptionUrl);
    const sessionId = `draft-${crypto.randomUUID()}`;
    const params = new URLSearchParams({
      mode: parsed.data.mode,
      url: parsed.data.jobDescriptionUrl,
      steering: parsed.data.steeringInstructions ?? '',
    });

    router.push(`/interview/${sessionId}?${params.toString()}`);
  }

  return (
    <form onSubmit={onSubmit} style={{ display: 'grid', gap: '1.25rem' }}>
      <label style={{ display: 'grid', gap: 8 }}>
        <span style={{ fontSize: 14, color: '#cbd5e1' }}>Job description URL</span>
        <input
          value={jobDescriptionUrl}
          onChange={(event) => {
            setJobDescriptionUrl(event.target.value);
            if (error) {
              setError(null);
            }
          }}
          placeholder="https://company.com/careers/..."
          style={{
            borderRadius: 14,
            border: '1px solid rgba(255,255,255,0.12)',
            background: 'rgba(15,23,42,0.85)',
            color: '#e5e7eb',
            padding: '0.9rem 1rem',
            fontSize: 16,
          }}
        />
      </label>

      <ModeSelector value={mode} onChange={setMode} />

      <label style={{ display: 'grid', gap: 8 }}>
        <span style={{ fontSize: 14, color: '#cbd5e1' }}>Optional steering instructions</span>
        <textarea
          value={steeringInstructions}
          onChange={(event) => setSteeringInstructions(event.target.value)}
          placeholder="Focus harder on system design tradeoffs and ownership examples."
          rows={5}
          style={{
            borderRadius: 14,
            border: '1px solid rgba(255,255,255,0.12)',
            background: 'rgba(15,23,42,0.85)',
            color: '#e5e7eb',
            padding: '0.9rem 1rem',
            fontSize: 16,
            resize: 'vertical',
          }}
        />
      </label>

      {error ? <p style={{ margin: 0, color: '#fca5a5' }}>{error}</p> : null}

      <button
        type="submit"
        disabled={!canSubmit}
        style={{
          alignSelf: 'start',
          border: 'none',
          borderRadius: 14,
          background: canSubmit ? 'linear-gradient(135deg, #2563eb, #7c3aed)' : 'rgba(255,255,255,0.12)',
          color: 'white',
          fontSize: 16,
          fontWeight: 700,
          padding: '0.95rem 1.35rem',
          cursor: canSubmit ? 'pointer' : 'not-allowed',
        }}
      >
        Start interview
      </button>
    </form>
  );
}
