import Link from 'next/link';
import { loadSessionAnswers } from '../../../src/lib/interview-answer-store';

export const dynamic = 'force-dynamic';

function formatTimestamp(value: string | null): string {
  if (!value) {
    return '—';
  }

  try {
    return new Date(value).toLocaleString([], {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return value;
  }
}

function formatScore(value: number): string {
  return `${Math.round(value * 10) / 10}/10`;
}

function formatWeakSpot(tag: string): string {
  return tag
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (character) => character.toUpperCase())
    .trim();
}

function countFillerWords(counts: { um: number; uh: number; like: number; youKnow: number; basically: number }): number {
  return Object.values(counts).reduce((sum, count) => sum + count, 0);
}

function roundAverage(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }

  return Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(1));
}

export default async function SessionDetailPage({
  params,
}: {
  params: { sessionId: string };
}) {
  const answers = await loadSessionAnswers(params.sessionId);
  const sortedAnswers = [...answers].sort((left, right) => left.createdAt.localeCompare(right.createdAt));

  const scores = sortedAnswers.map((answer) => answer.evaluation.score.overallScore);
  const followUpCount = sortedAnswers.filter((answer) => answer.evaluation.followUpRecommended).length;
  const totalFillerWords = sortedAnswers.reduce((sum, answer) => sum + countFillerWords(answer.evaluation.fillerWordCounts), 0);
  const weakSpotMap = new Map<string, { tag: string; label: string; count: number; answerNumbers: number[] }>();

  sortedAnswers.forEach((answer, index) => {
    answer.evaluation.weakSpotTags.forEach((tag) => {
      const existing = weakSpotMap.get(tag);
      if (existing) {
        existing.count += 1;
        existing.answerNumbers.push(index + 1);
        return;
      }

      weakSpotMap.set(tag, {
        tag,
        label: formatWeakSpot(tag),
        count: 1,
        answerNumbers: [index + 1],
      });
    });
  });

  const recurringWeakSpots = [...weakSpotMap.values()].sort((left, right) => right.count - left.count || left.label.localeCompare(right.label));
  const firstRecordedAt = sortedAnswers[0]?.createdAt ?? null;
  const lastRecordedAt = sortedAnswers.at(-1)?.createdAt ?? null;
  const averageScore = roundAverage(scores);
  const strongestAnswer = [...sortedAnswers].sort((left, right) => right.evaluation.score.overallScore - left.evaluation.score.overallScore)[0] ?? null;
  const weakestAnswer = [...sortedAnswers].sort((left, right) => left.evaluation.score.overallScore - right.evaluation.score.overallScore)[0] ?? null;

  return (
    <main style={{ minHeight: '100vh', padding: '2rem', display: 'grid', placeItems: 'start center' }}>
      <section style={{ width: 'min(1180px, 100%)', display: 'grid', gap: '1rem' }}>
        <header style={{ border: '1px solid rgba(255,255,255,0.10)', borderRadius: 24, background: 'rgba(15,23,42,0.9)', boxShadow: '0 20px 60px rgba(0,0,0,0.34)', padding: '1.5rem' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: '1rem' }}>
            <div>
              <p style={{ margin: 0, color: '#93c5fd', fontSize: 13, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                Session detail
              </p>
              <h1 style={{ marginTop: '0.5rem', marginBottom: '0.35rem', fontSize: 'clamp(2rem, 5vw, 3.2rem)', lineHeight: 1.05 }}>
                Archive view for {params.sessionId}
              </h1>
              <p style={{ margin: 0, color: '#cbd5e1', maxWidth: 860, lineHeight: 1.7 }}>
                Read the entire answer timeline, inspect recurring weak spots, and jump back to the archived final review when you need the condensed evaluation.
              </p>
            </div>

            <div style={{ display: 'grid', gap: 8, minWidth: 220 }}>
              <span style={{ padding: '0.45rem 0.75rem', borderRadius: 999, background: 'rgba(255,255,255,0.06)', color: '#e2e8f0', fontSize: 13 }}>
                answers: {sortedAnswers.length}
              </span>
              <span style={{ padding: '0.45rem 0.75rem', borderRadius: 999, background: 'rgba(255,255,255,0.06)', color: '#e2e8f0', fontSize: 13 }}>
                avg score: {sortedAnswers.length > 0 ? formatScore(averageScore) : '—'}
              </span>
              <span style={{ padding: '0.45rem 0.75rem', borderRadius: 999, background: 'rgba(255,255,255,0.06)', color: '#e2e8f0', fontSize: 13 }}>
                follow-ups: {followUpCount}
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: '1rem' }}>
            <Link
              href="/history"
              style={{
                borderRadius: 999,
                border: '1px solid rgba(255,255,255,0.12)',
                background: 'rgba(255,255,255,0.04)',
                color: '#e2e8f0',
                padding: '0.65rem 0.95rem',
                textDecoration: 'none',
                fontWeight: 700,
              }}
            >
              Back to history
            </Link>
            <Link
              href={`/session/${params.sessionId}/summary`}
              style={{
                borderRadius: 999,
                background: 'linear-gradient(135deg, #2563eb, #7c3aed)',
                color: 'white',
                padding: '0.65rem 0.95rem',
                textDecoration: 'none',
                fontWeight: 700,
              }}
            >
              Open final review
            </Link>
          </div>
        </header>

        {sortedAnswers.length === 0 ? (
          <section style={{ border: '1px solid rgba(255,255,255,0.10)', borderRadius: 24, background: 'rgba(15,23,42,0.9)', boxShadow: '0 20px 60px rgba(0,0,0,0.34)', padding: '1.5rem' }}>
            <h2 style={{ marginTop: 0, marginBottom: '0.5rem', fontSize: '1.3rem' }}>No persisted answers found</h2>
            <p style={{ margin: 0, color: '#cbd5e1', lineHeight: 1.7 }}>
              This session does not have archived answers yet. Once answers are persisted, the full timeline will appear here.
            </p>
          </section>
        ) : (
          <div style={{ display: 'grid', gap: '1rem' }}>
            <section style={{ border: '1px solid rgba(255,255,255,0.10)', borderRadius: 24, background: 'rgba(15,23,42,0.9)', boxShadow: '0 20px 60px rgba(0,0,0,0.34)', padding: '1.25rem', display: 'grid', gap: '1rem' }}>
              <div style={{ display: 'grid', gap: 8 }}>
                <p style={{ margin: 0, color: '#93c5fd', fontSize: 13, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                  Session summary
                </p>
                <p style={{ margin: 0, color: '#e2e8f0', lineHeight: 1.7 }}>
                  Best answer: {strongestAnswer?.questionText?.trim() || strongestAnswer?.questionId || 'unavailable'}
                  {strongestAnswer ? ` (${formatScore(strongestAnswer.evaluation.score.overallScore)}).` : '.'}
                </p>
                <p style={{ margin: 0, color: '#cbd5e1', lineHeight: 1.7 }}>
                  Weakest answer: {weakestAnswer?.questionText?.trim() || weakestAnswer?.questionId || 'unavailable'}
                  {weakestAnswer ? ` (${formatScore(weakestAnswer.evaluation.score.overallScore)}).` : '.'}
                </p>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
                <div style={{ padding: '0.9rem', borderRadius: 18, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
                  <p style={{ margin: 0, color: '#94a3b8', fontSize: 12 }}>First answer</p>
                  <p style={{ margin: '0.35rem 0 0', color: '#e2e8f0' }}>{formatTimestamp(firstRecordedAt)}</p>
                </div>
                <div style={{ padding: '0.9rem', borderRadius: 18, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
                  <p style={{ margin: 0, color: '#94a3b8', fontSize: 12 }}>Last answer</p>
                  <p style={{ margin: '0.35rem 0 0', color: '#e2e8f0' }}>{formatTimestamp(lastRecordedAt)}</p>
                </div>
                <div style={{ padding: '0.9rem', borderRadius: 18, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
                  <p style={{ margin: 0, color: '#94a3b8', fontSize: 12 }}>Total filler words</p>
                  <p style={{ margin: '0.35rem 0 0', color: '#e2e8f0' }}>{totalFillerWords}</p>
                </div>
                <div style={{ padding: '0.9rem', borderRadius: 18, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
                  <p style={{ margin: 0, color: '#94a3b8', fontSize: 12 }}>Weak spot tags</p>
                  <p style={{ margin: '0.35rem 0 0', color: '#e2e8f0' }}>{recurringWeakSpots.length}</p>
                </div>
              </div>
            </section>

            <section style={{ border: '1px solid rgba(255,255,255,0.10)', borderRadius: 24, background: 'rgba(15,23,42,0.9)', boxShadow: '0 20px 60px rgba(0,0,0,0.34)', padding: '1.25rem', display: 'grid', gap: '1rem' }}>
              <div>
                <p style={{ margin: 0, color: '#93c5fd', fontSize: 13, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                  Recurring weak spots
                </p>
                <p style={{ margin: '0.45rem 0 0', color: '#cbd5e1', lineHeight: 1.7 }}>
                  These tags appeared multiple times across the session and are the clearest themes to revisit.
                </p>
              </div>

              {recurringWeakSpots.length === 0 ? (
                <p style={{ margin: 0, color: '#94a3b8' }}>No weak spots were recorded for this session.</p>
              ) : (
                <div style={{ display: 'grid', gap: 10 }}>
                  {recurringWeakSpots.map((weakSpot) => (
                    <div key={weakSpot.tag} style={{ padding: '0.9rem 1rem', borderRadius: 18, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between' }}>
                      <div style={{ display: 'grid', gap: 4 }}>
                        <strong style={{ color: '#f8fafc' }}>{weakSpot.label}</strong>
                        <span style={{ color: '#cbd5e1', fontSize: 13 }}>Answers {weakSpot.answerNumbers.join(', ')}</span>
                      </div>
                      <span style={{ padding: '0.35rem 0.65rem', borderRadius: 999, background: 'rgba(125,211,252,0.12)', color: '#dbeafe', fontSize: 12, border: '1px solid rgba(125,211,252,0.18)' }}>
                        seen {weakSpot.count} time{weakSpot.count === 1 ? '' : 's'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section style={{ display: 'grid', gap: '1rem' }}>
              <div>
                <p style={{ margin: 0, color: '#93c5fd', fontSize: 13, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                  Full answer timeline
                </p>
                <p style={{ margin: '0.45rem 0 0', color: '#cbd5e1', lineHeight: 1.7 }}>
                  Every recorded answer is shown in order, with the score breakdown, transcript, and feedback preserved in full.
                </p>
              </div>

              {sortedAnswers.map((answer, index) => {
                const totalAnswerFillerWords = countFillerWords(answer.evaluation.fillerWordCounts);
                const questionLabel = answer.questionText?.trim() || answer.questionId || `Question ${index + 1}`;

                return (
                  <article key={answer.id} style={{ border: '1px solid rgba(255,255,255,0.10)', borderRadius: 24, background: 'rgba(15,23,42,0.9)', boxShadow: '0 20px 60px rgba(0,0,0,0.34)', overflow: 'hidden' }}>
                    <div style={{ padding: '1.15rem 1.15rem 0.95rem', display: 'grid', gap: '0.75rem' }}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'flex-start', justifyContent: 'space-between' }}>
                        <div style={{ display: 'grid', gap: 6, minWidth: 0 }}>
                          <p style={{ margin: 0, color: '#7dd3fc', fontSize: 12, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                            Answer {index + 1}
                          </p>
                          <h2 style={{ margin: 0, fontSize: '1.15rem', lineHeight: 1.4 }}>{questionLabel}</h2>
                          <p style={{ margin: 0, color: '#94a3b8', fontSize: 13 }}>
                            Recorded {formatTimestamp(answer.createdAt)}
                          </p>
                        </div>

                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'flex-end' }}>
                          <span style={{ padding: '0.35rem 0.65rem', borderRadius: 999, background: 'rgba(255,255,255,0.06)', color: '#e2e8f0', fontSize: 13 }}>
                            {formatScore(answer.evaluation.score.overallScore)}
                          </span>
                          <span style={{ padding: '0.35rem 0.65rem', borderRadius: 999, background: 'rgba(255,255,255,0.06)', color: '#e2e8f0', fontSize: 13 }}>
                            {answer.evaluation.followUpRecommended ? 'follow-up flagged' : 'no follow-up'}
                          </span>
                          <span style={{ padding: '0.35rem 0.65rem', borderRadius: 999, background: 'rgba(255,255,255,0.06)', color: '#e2e8f0', fontSize: 13 }}>
                            filler words {totalAnswerFillerWords}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div style={{ borderTop: '1px solid rgba(148,163,184,0.18)', padding: '1rem 1.15rem 1.15rem', display: 'grid', gap: '1rem' }}>
                      <section style={{ display: 'grid', gap: 8 }}>
                        <p style={{ margin: 0, color: '#94a3b8', fontSize: 12, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                          Question
                        </p>
                        <p style={{ margin: 0, color: '#e2e8f0', lineHeight: 1.7 }}>
                          {answer.questionText?.trim() || 'Question text was not persisted for this record.'}
                        </p>
                      </section>

                      <section style={{ display: 'grid', gap: 8 }}>
                        <p style={{ margin: 0, color: '#94a3b8', fontSize: 12, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                          Transcript
                        </p>
                        <p style={{ margin: 0, color: '#e2e8f0', lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>
                          {answer.transcript.trim() || 'No transcript was captured for this answer.'}
                        </p>
                      </section>

                      <section style={{ display: 'grid', gap: 10 }}>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
                          <p style={{ margin: 0, color: '#94a3b8', fontSize: 12, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                            Score breakdown
                          </p>
                          <span style={{ padding: '0.3rem 0.6rem', borderRadius: 999, background: 'rgba(96,165,250,0.16)', color: '#bfdbfe', fontSize: 12 }}>
                            Evaluation confidence {Math.round(answer.evaluation.confidence * 100)}%
                          </span>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10 }}>
                          {[
                            ['Overall', answer.evaluation.score.overallScore],
                            ['Communication', answer.evaluation.score.communication],
                            ['Depth', answer.evaluation.score.depth],
                            ['Structure', answer.evaluation.score.structure],
                            ['Technical accuracy', answer.evaluation.score.technicalAccuracy],
                            ['Relevance', answer.evaluation.score.relevance],
                          ].map(([label, value]) => (
                            <div key={label as string} style={{ padding: '0.85rem', borderRadius: 16, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(148,163,184,0.18)' }}>
                              <p style={{ margin: 0, color: '#94a3b8', fontSize: 12 }}>{label as string}</p>
                              <p style={{ margin: '0.4rem 0 0', fontSize: 24, fontWeight: 700, color: '#f8fafc' }}>{formatScore(Number(value))}</p>
                            </div>
                          ))}
                        </div>
                      </section>

                      <section style={{ display: 'grid', gap: 10 }}>
                        <p style={{ margin: 0, color: '#94a3b8', fontSize: 12, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                          Feedback
                        </p>
                        <p style={{ margin: 0, color: '#e2e8f0', lineHeight: 1.7 }}>
                          {answer.evaluation.conciseFeedback}
                        </p>
                      </section>

                      <section style={{ display: 'grid', gap: 10 }}>
                        <p style={{ margin: 0, color: '#94a3b8', fontSize: 12, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                          Weak spots
                        </p>
                        {answer.evaluation.weakSpotTags.length > 0 ? (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                            {answer.evaluation.weakSpotTags.map((tag) => (
                              <span key={tag} style={{ padding: '0.4rem 0.65rem', borderRadius: 999, background: 'rgba(255,255,255,0.05)', color: '#e2e8f0', fontSize: 13, border: '1px solid rgba(148,163,184,0.18)' }}>
                                {formatWeakSpot(tag)}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <p style={{ margin: 0, color: '#94a3b8' }}>No weak spots were recorded for this answer.</p>
                        )}
                      </section>
                    </div>
                  </article>
                );
              })}
            </section>
          </div>
        )}
      </section>
    </main>
  );
}
