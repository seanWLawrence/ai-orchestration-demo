"use client";

import type { InterviewMode } from '../lib/interview-types';

export type CurrentQuestionCardProps = {
  sessionId: string;
  mode: InterviewMode;
  questionNumber: number;
  questionCount: number;
  questionText: string;
  questionType: 'opening' | 'core' | 'follow_up' | 'wrap_up';
  rationale?: string;
  confidence: number;
};

const shellStyle = {
  border: '1px solid rgba(255,255,255,0.10)',
  borderRadius: 22,
  background: 'rgba(15,23,42,0.88)',
  boxShadow: '0 18px 50px rgba(0,0,0,0.28)',
} as const;

export function CurrentQuestionCard({
  sessionId,
  mode,
  questionNumber,
  questionCount,
  questionText,
  questionType,
  rationale,
  confidence,
}: CurrentQuestionCardProps) {
  return (
    <section style={{ ...shellStyle, padding: '1.5rem' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'grid', gap: 4 }}>
          <p style={{ margin: 0, color: '#93c5fd', fontSize: 13, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
            Current question
          </p>
          <p style={{ margin: 0, color: '#94a3b8', fontSize: 13 }}>
            Session {sessionId} · {mode} · {questionNumber}/{questionCount}
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center', color: '#cbd5e1', fontSize: 13 }}>
          <span style={{ padding: '0.3rem 0.6rem', borderRadius: 999, background: 'rgba(255,255,255,0.06)' }}>
            {questionType}
          </span>
          <span style={{ padding: '0.3rem 0.6rem', borderRadius: 999, background: 'rgba(255,255,255,0.06)' }}>
            confidence {Math.round(confidence * 100)}%
          </span>
        </div>
      </div>

      <h2 style={{ marginTop: '1rem', marginBottom: '0.75rem', fontSize: 'clamp(1.5rem, 3vw, 2.2rem)', lineHeight: 1.2 }}>
        {questionText}
      </h2>

      {rationale ? (
        <p style={{ margin: 0, color: '#94a3b8', fontSize: 14, lineHeight: 1.6 }}>
          {rationale}
        </p>
      ) : null}
    </section>
  );
}
