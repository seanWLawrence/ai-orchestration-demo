"use client";

import { useMemo, useState } from 'react';
import type { PersistedInterviewAnswerRecord } from '../lib/interview-answer-store';
import { AnswerReviewCard } from './answer-review-card';

type SessionSummaryProps = {
  sessionId: string;
  answers: PersistedInterviewAnswerRecord[];
};

const shellStyle = {
  minHeight: '100vh',
  padding: '2rem',
  display: 'grid',
  placeItems: 'center',
} as const;

const containerStyle = {
  width: 'min(1180px, 100%)',
  display: 'grid',
  gap: '1rem',
} as const;

const panelStyle = {
  border: '1px solid rgba(255,255,255,0.10)',
  borderRadius: 24,
  background: 'rgba(15,23,42,0.9)',
  boxShadow: '0 20px 60px rgba(0,0,0,0.34)',
} as const;

function roundScore(value: number): string {
  return `${Math.round(value * 10) / 10}/10`;
}

function average(numbers: number[]): number {
  if (numbers.length === 0) {
    return 0;
  }

  return Number((numbers.reduce((sum, value) => sum + value, 0) / numbers.length).toFixed(1));
}

function sumBy<T>(items: T[], getter: (item: T) => number): number {
  return items.reduce((sum, item) => sum + getter(item), 0);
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

export function SessionSummary({ sessionId, answers }: SessionSummaryProps) {
  const sortedAnswers = useMemo(
    () => [...answers].sort((left, right) => left.createdAt.localeCompare(right.createdAt)),
    [answers],
  );
  const [openAnswerId, setOpenAnswerId] = useState<string | null>(sortedAnswers[0]?.id ?? null);

  const metrics = useMemo(() => {
    const fillerTotals = sortedAnswers.map((answer) => Object.values(answer.evaluation.fillerWordCounts).reduce((sum, count) => sum + count, 0));
    const overallScores = sortedAnswers.map((answer) => answer.evaluation.score.overallScore);

    return {
      answerCount: sortedAnswers.length,
      averageOverallScore: average(overallScores),
      followUpFlagCount: sortedAnswers.filter((answer) => answer.evaluation.followUpRecommended).length,
      totalFillerWords: sumBy(fillerTotals, (value) => value),
      latestAnswerAt: sortedAnswers.at(-1)?.createdAt ?? null,
    };
  }, [sortedAnswers]);

  const strongestAnswer = useMemo(
    () =>
      [...sortedAnswers].sort((left, right) => right.evaluation.score.overallScore - left.evaluation.score.overallScore)[0] ?? null,
    [sortedAnswers],
  );

  const weakestAnswer = useMemo(
    () =>
      [...sortedAnswers].sort((left, right) => left.evaluation.score.overallScore - right.evaluation.score.overallScore)[0] ?? null,
    [sortedAnswers],
  );

  return (
    <main style={shellStyle}>
      <section style={containerStyle}>
        <header style={{ ...panelStyle, padding: '1.5rem' }}>
          <p style={{ margin: 0, color: '#93c5fd', fontSize: 13, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
            Session summary
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'baseline', justifyContent: 'space-between' }}>
            <div>
              <h1 style={{ marginTop: '0.5rem', marginBottom: '0.35rem', fontSize: 'clamp(2rem, 5vw, 3.4rem)', lineHeight: 1.05 }}>
                Final review
              </h1>
              <p style={{ margin: 0, color: '#cbd5e1', maxWidth: 800, lineHeight: 1.6 }}>
                The interview is over. This review is built from the persisted answer records for session <span style={{ color: '#fff' }}>{sessionId}</span>.
              </p>
            </div>

            <div style={{ display: 'grid', gap: 6, minWidth: 190, color: '#cbd5e1', fontSize: 13 }}>
              <span style={{ padding: '0.4rem 0.7rem', borderRadius: 999, background: 'rgba(255,255,255,0.06)', width: 'fit-content' }}>
                answers: {metrics.answerCount}
              </span>
              <span style={{ padding: '0.4rem 0.7rem', borderRadius: 999, background: 'rgba(255,255,255,0.06)', width: 'fit-content' }}>
                average score: {roundScore(metrics.averageOverallScore)}
              </span>
              <span style={{ padding: '0.4rem 0.7rem', borderRadius: 999, background: 'rgba(255,255,255,0.06)', width: 'fit-content' }}>
                follow-ups flagged: {metrics.followUpFlagCount}
              </span>
            </div>
          </div>

          {metrics.latestAnswerAt ? (
            <p style={{ marginTop: '1rem', marginBottom: 0, color: '#94a3b8', fontSize: 14 }}>
              Last recorded answer: {formatTimestamp(metrics.latestAnswerAt)}
            </p>
          ) : null}
        </header>

        {sortedAnswers.length === 0 ? (
          <section style={{ ...panelStyle, padding: '1.5rem' }}>
            <h2 style={{ marginTop: 0, marginBottom: '0.5rem', fontSize: '1.3rem' }}>No answer records yet</h2>
            <p style={{ margin: 0, color: '#cbd5e1', lineHeight: 1.7 }}>
              There is nothing to review for this session yet. Once the interview finishes and answers are persisted, the full review will appear here.
            </p>
          </section>
        ) : (
          <div style={{ display: 'grid', gap: '1rem' }}>
            <section style={{ ...panelStyle, padding: '1.25rem', display: 'grid', gap: '1rem' }}>
              <div style={{ display: 'grid', gap: 8 }}>
                <p style={{ margin: 0, color: '#93c5fd', fontSize: 13, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                  Straight read
                </p>
                <p style={{ margin: 0, color: '#e2e8f0', lineHeight: 1.7 }}>
                  {strongestAnswer
                    ? `Best answer: ${strongestAnswer.questionText?.trim() || 'question text unavailable'} (${roundScore(strongestAnswer.evaluation.score.overallScore)}).`
                    : 'No strong answer data was available.'}
                </p>
                <p style={{ margin: 0, color: '#cbd5e1', lineHeight: 1.7 }}>
                  {weakestAnswer
                    ? `Weakest answer: ${weakestAnswer.questionText?.trim() || 'question text unavailable'} (${roundScore(weakestAnswer.evaluation.score.overallScore)}).`
                    : 'No weak answer data was available.'}
                </p>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
                <div style={{ padding: '0.9rem', borderRadius: 18, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
                  <p style={{ margin: 0, color: '#94a3b8', fontSize: 12 }}>Average score</p>
                  <p style={{ margin: '0.35rem 0 0', fontSize: 24, fontWeight: 700 }}>{roundScore(metrics.averageOverallScore)}</p>
                </div>
                <div style={{ padding: '0.9rem', borderRadius: 18, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
                  <p style={{ margin: 0, color: '#94a3b8', fontSize: 12 }}>Total filler words</p>
                  <p style={{ margin: '0.35rem 0 0', fontSize: 24, fontWeight: 700 }}>{metrics.totalFillerWords}</p>
                </div>
                <div style={{ padding: '0.9rem', borderRadius: 18, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
                  <p style={{ margin: 0, color: '#94a3b8', fontSize: 12 }}>Follow-ups flagged</p>
                  <p style={{ margin: '0.35rem 0 0', fontSize: 24, fontWeight: 700 }}>{metrics.followUpFlagCount}</p>
                </div>
              </div>
            </section>

            <section style={{ display: 'grid', gap: '1rem' }}>
              {sortedAnswers.map((answer, index) => (
                <AnswerReviewCard
                  key={answer.id}
                  answer={answer}
                  index={index}
                  expanded={openAnswerId === answer.id}
                  onToggle={() => setOpenAnswerId((current) => (current === answer.id ? null : answer.id))}
                />
              ))}
            </section>
          </div>
        )}
      </section>
    </main>
  );
}
