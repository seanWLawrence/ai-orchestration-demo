"use client";

import type { PersistedInterviewAnswerRecord } from '../lib/interview-answer-store';

export type AnswerReviewCardProps = {
  answer: PersistedInterviewAnswerRecord;
  index: number;
  expanded: boolean;
  onToggle: () => void;
};

const cardStyle = {
  border: '1px solid rgba(148,163,184,0.18)',
  borderRadius: 20,
  background: 'rgba(15,23,42,0.84)',
  boxShadow: '0 16px 44px rgba(0,0,0,0.24)',
} as const;

const mutedText = '#94a3b8';
const bodyText = '#e2e8f0';
const accent = '#7dd3fc';
const border = 'rgba(148,163,184,0.18)';

function formatScore(value: number): string {
  return `${Math.round(value * 10) / 10}/10`;
}

function countFillerWords(counts: PersistedInterviewAnswerRecord['evaluation']['fillerWordCounts']): number {
  return Object.values(counts).reduce((sum, count) => sum + count, 0);
}

function formatTimestamp(value: string): string {
  try {
    return new Date(value).toLocaleString([], {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return value;
  }
}

export function AnswerReviewCard({ answer, index, expanded, onToggle }: AnswerReviewCardProps) {
  const { score, fillerWordCounts, conciseFeedback, followUpRecommended, confidence } = answer.evaluation;
  const totalFillerWords = countFillerWords(fillerWordCounts);
  const questionLabel = answer.questionText?.trim() || `Question ${index + 1}`;
  const transcript = answer.transcript.trim() || 'No transcript was captured for this answer.';
  const transcriptPreview = transcript.length > 220 ? `${transcript.slice(0, 217).trimEnd()}...` : transcript;

  return (
    <article style={cardStyle}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        style={{
          width: '100%',
          cursor: 'pointer',
          textAlign: 'left',
          border: 'none',
          background: 'transparent',
          color: 'inherit',
          padding: '1.15rem 1.15rem 0.95rem',
          display: 'grid',
          gap: '0.75rem',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'flex-start', justifyContent: 'space-between' }}>
          <div style={{ display: 'grid', gap: 6, minWidth: 0 }}>
            <p style={{ margin: 0, color: accent, fontSize: 12, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
              Answer {index + 1}
            </p>
            <h3 style={{ margin: 0, fontSize: '1.1rem', lineHeight: 1.4 }}>
              {questionLabel}
            </h3>
            <p style={{ margin: 0, color: mutedText, fontSize: 13 }}>
              Recorded {formatTimestamp(answer.createdAt)}
            </p>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'flex-end' }}>
            <span style={{ padding: '0.35rem 0.65rem', borderRadius: 999, background: 'rgba(255,255,255,0.06)', color: bodyText, fontSize: 13 }}>
              {formatScore(score.overallScore)}
            </span>
            <span style={{ padding: '0.35rem 0.65rem', borderRadius: 999, background: 'rgba(255,255,255,0.06)', color: bodyText, fontSize: 13 }}>
              {followUpRecommended ? 'follow-up flagged' : 'no follow-up'}
            </span>
          </div>
        </div>

        <p style={{ margin: 0, color: mutedText, fontSize: 14, lineHeight: 1.6 }}>
          {expanded ? 'Collapse details' : transcriptPreview}
        </p>
      </button>

      {expanded ? (
        <div style={{ borderTop: `1px solid ${border}`, padding: '0 1.15rem 1.15rem', display: 'grid', gap: '1rem' }}>
          <section style={{ display: 'grid', gap: 8 }}>
            <p style={{ margin: 0, color: mutedText, fontSize: 12, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
              Question
            </p>
            <p style={{ margin: 0, color: bodyText, lineHeight: 1.7 }}>
              {answer.questionText?.trim() || 'Question text was not persisted for this record.'}
            </p>
          </section>

          <section style={{ display: 'grid', gap: 8 }}>
            <p style={{ margin: 0, color: mutedText, fontSize: 12, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
              Transcript
            </p>
            <p style={{ margin: 0, color: bodyText, lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>
              {transcript}
            </p>
          </section>

          <section style={{ display: 'grid', gap: 10 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
              <p style={{ margin: 0, color: mutedText, fontSize: 12, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                Score breakdown
              </p>
              <span style={{ padding: '0.3rem 0.6rem', borderRadius: 999, background: 'rgba(96,165,250,0.16)', color: '#bfdbfe', fontSize: 12 }}>
                Evaluation confidence {Math.round(confidence * 100)}%
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10 }}>
              {[
                ['Overall', score.overallScore],
                ['Communication', score.communication],
                ['Depth', score.depth],
                ['Structure', score.structure],
                ['Technical accuracy', score.technicalAccuracy],
                ['Relevance', score.relevance],
              ].map(([label, value]) => (
                <div key={label as string} style={{ padding: '0.85rem', borderRadius: 16, background: 'rgba(255,255,255,0.04)', border: `1px solid ${border}` }}>
                  <p style={{ margin: 0, color: mutedText, fontSize: 12 }}>{label as string}</p>
                  <p style={{ margin: '0.4rem 0 0', fontSize: 24, fontWeight: 700 }}>
                    {formatScore(Number(value))}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <section style={{ display: 'grid', gap: 10 }}>
            <p style={{ margin: 0, color: mutedText, fontSize: 12, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
              Feedback
            </p>
            <p style={{ margin: 0, color: bodyText, lineHeight: 1.7 }}>
              {conciseFeedback}
            </p>
          </section>

          <section style={{ display: 'grid', gap: 10 }}>
            <p style={{ margin: 0, color: mutedText, fontSize: 12, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
              Filler-word analysis
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <span style={{ padding: '0.4rem 0.65rem', borderRadius: 999, background: 'rgba(255,255,255,0.05)', color: bodyText, fontSize: 13 }}>
                total: {totalFillerWords}
              </span>
              <span style={{ padding: '0.4rem 0.65rem', borderRadius: 999, background: 'rgba(255,255,255,0.05)', color: bodyText, fontSize: 13 }}>
                um: {fillerWordCounts.um}
              </span>
              <span style={{ padding: '0.4rem 0.65rem', borderRadius: 999, background: 'rgba(255,255,255,0.05)', color: bodyText, fontSize: 13 }}>
                uh: {fillerWordCounts.uh}
              </span>
              <span style={{ padding: '0.4rem 0.65rem', borderRadius: 999, background: 'rgba(255,255,255,0.05)', color: bodyText, fontSize: 13 }}>
                like: {fillerWordCounts.like}
              </span>
              <span style={{ padding: '0.4rem 0.65rem', borderRadius: 999, background: 'rgba(255,255,255,0.05)', color: bodyText, fontSize: 13 }}>
                you know: {fillerWordCounts.youKnow}
              </span>
              <span style={{ padding: '0.4rem 0.65rem', borderRadius: 999, background: 'rgba(255,255,255,0.05)', color: bodyText, fontSize: 13 }}>
                basically: {fillerWordCounts.basically}
              </span>
            </div>
          </section>
        </div>
      ) : null}
    </article>
  );
}
