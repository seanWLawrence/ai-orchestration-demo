"use client";

import Link from 'next/link';
import { useMemo, useState } from 'react';
import type { PersistedSessionArchiveEntry } from '../lib/interview-answer-store';

type SessionHistoryListProps = {
  sessions: PersistedSessionArchiveEntry[];
};

const shellStyle = {
  minHeight: '100vh',
  padding: '2rem',
  display: 'grid',
  placeItems: 'start center',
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

function collectTopWeakSpots(sessions: PersistedSessionArchiveEntry[]): Array<{ tag: string; label: string; count: number }> {
  const counts = new Map<string, { tag: string; label: string; count: number }>();

  sessions.forEach((session) => {
    session.weakSpots.forEach((weakSpot) => {
      const existing = counts.get(weakSpot.tag);
      if (existing) {
        existing.count += weakSpot.count;
        return;
      }

      counts.set(weakSpot.tag, {
        tag: weakSpot.tag,
        label: weakSpot.label,
        count: weakSpot.count,
      });
    });
  });

  return [...counts.values()].sort((left, right) => right.count - left.count || left.label.localeCompare(right.label)).slice(0, 6);
}

function matchesQuery(session: PersistedSessionArchiveEntry, query: string): boolean {
  if (!query) {
    return true;
  }

  return session.searchText.includes(query);
}

export function SessionHistoryList({ sessions }: SessionHistoryListProps) {
  const [query, setQuery] = useState('');
  const normalizedQuery = query.trim().toLowerCase();

  const filteredSessions = useMemo(
    () => sessions.filter((session) => matchesQuery(session, normalizedQuery)),
    [normalizedQuery, sessions],
  );

  const topWeakSpots = useMemo(() => collectTopWeakSpots(filteredSessions.length > 0 ? filteredSessions : sessions), [filteredSessions, sessions]);

  const metrics = useMemo(() => {
    const averageScore =
      filteredSessions.length > 0
        ? Number((filteredSessions.reduce((sum, session) => sum + session.averageScore, 0) / filteredSessions.length).toFixed(1))
        : 0;
    const totalAnswers = filteredSessions.reduce((sum, session) => sum + session.answerCount, 0);
    const totalFollowUps = filteredSessions.reduce((sum, session) => sum + session.followUpCount, 0);

    return {
      averageScore,
      totalAnswers,
      totalFollowUps,
    };
  }, [filteredSessions]);

  return (
    <main style={shellStyle}>
      <section style={containerStyle}>
        <header style={{ ...panelStyle, padding: '1.5rem' }}>
          <p style={{ margin: 0, color: '#93c5fd', fontSize: 13, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
            Interview archive
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'flex-end', justifyContent: 'space-between' }}>
            <div>
              <h1 style={{ marginTop: '0.5rem', marginBottom: '0.35rem', fontSize: 'clamp(2rem, 5vw, 3.4rem)', lineHeight: 1.05 }}>
                Browse prior interviews
              </h1>
              <p style={{ margin: 0, color: '#cbd5e1', maxWidth: 860, lineHeight: 1.7 }}>
                Search past sessions by session id, question wording, answer text, or weak-spot tags. Open a session to inspect the full answer timeline and review recurring issues.
              </p>
            </div>

            <div style={{ display: 'grid', gap: 8, minWidth: 220 }}>
              <span style={{ padding: '0.45rem 0.75rem', borderRadius: 999, background: 'rgba(255,255,255,0.06)', color: '#e2e8f0', fontSize: 13 }}>
                sessions: {sessions.length}
              </span>
              <span style={{ padding: '0.45rem 0.75rem', borderRadius: 999, background: 'rgba(255,255,255,0.06)', color: '#e2e8f0', fontSize: 13 }}>
                visible: {filteredSessions.length}
              </span>
              <span style={{ padding: '0.45rem 0.75rem', borderRadius: 999, background: 'rgba(255,255,255,0.06)', color: '#e2e8f0', fontSize: 13 }}>
                avg score: {filteredSessions.length > 0 ? formatScore(metrics.averageScore) : '—'}
              </span>
            </div>
          </div>

          <div style={{ display: 'grid', gap: 10, marginTop: '1rem' }}>
            <label style={{ display: 'grid', gap: 8 }}>
              <span style={{ color: '#cbd5e1', fontSize: 14 }}>Search archive</span>
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Try: session id, filler_words, ownership, 'system design', or any answer text"
                style={{
                  borderRadius: 14,
                  border: '1px solid rgba(255,255,255,0.12)',
                  background: 'rgba(15,23,42,0.85)',
                  color: '#e5e7eb',
                  padding: '0.95rem 1rem',
                  fontSize: 16,
                }}
              />
            </label>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              {topWeakSpots.map((weakSpot) => (
                <span
                  key={weakSpot.tag}
                  style={{
                    padding: '0.35rem 0.65rem',
                    borderRadius: 999,
                    background: 'rgba(125,211,252,0.12)',
                    color: '#dbeafe',
                    fontSize: 12,
                    border: '1px solid rgba(125,211,252,0.18)',
                  }}
                >
                  {weakSpot.label}: {weakSpot.count}
                </span>
              ))}
              <button
                type="button"
                onClick={() => setQuery('')}
                style={{
                  border: '1px solid rgba(255,255,255,0.12)',
                  borderRadius: 999,
                  background: 'rgba(255,255,255,0.04)',
                  color: '#e2e8f0',
                  padding: '0.35rem 0.75rem',
                  cursor: 'pointer',
                }}
              >
                Clear search
              </button>
            </div>
          </div>
        </header>

        {sessions.length === 0 ? (
          <section style={{ ...panelStyle, padding: '1.5rem' }}>
            <h2 style={{ marginTop: 0, marginBottom: '0.5rem', fontSize: '1.3rem' }}>No archived sessions yet</h2>
            <p style={{ margin: 0, color: '#cbd5e1', lineHeight: 1.7 }}>
              Once interviews are completed and answers are persisted, they will appear here with search and review tools.
            </p>
          </section>
        ) : filteredSessions.length === 0 ? (
          <section style={{ ...panelStyle, padding: '1.5rem' }}>
            <h2 style={{ marginTop: 0, marginBottom: '0.5rem', fontSize: '1.3rem' }}>No sessions matched your search</h2>
            <p style={{ margin: 0, color: '#cbd5e1', lineHeight: 1.7 }}>
              Try a session id, a weak-spot tag, or a phrase from a recorded answer.
            </p>
          </section>
        ) : (
          <div style={{ display: 'grid', gap: '1rem' }}>
            {filteredSessions.map((session) => {
              const recentAnswers = [...session.answers].slice(-2).reverse();

              return (
                <article key={session.sessionId} style={{ ...panelStyle, padding: '1.25rem', display: 'grid', gap: '1rem' }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '1rem', alignItems: 'flex-start' }}>
                    <div style={{ display: 'grid', gap: 6, minWidth: 0 }}>
                      <p style={{ margin: 0, color: '#7dd3fc', fontSize: 12, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                        Session {session.sessionId}
                      </p>
                      <h2 style={{ margin: 0, fontSize: '1.3rem', lineHeight: 1.4 }}>
                        {session.answerCount} answers · {formatTimestamp(session.lastRecordedAt)}
                      </h2>
                      <p style={{ margin: 0, color: '#cbd5e1', lineHeight: 1.7 }}>
                        First answer: {formatTimestamp(session.firstRecordedAt)} · Last update: {formatTimestamp(session.updatedAt)}
                      </p>
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'flex-end' }}>
                      <span style={{ padding: '0.35rem 0.65rem', borderRadius: 999, background: 'rgba(255,255,255,0.06)', color: '#e2e8f0', fontSize: 13 }}>
                        avg {formatScore(session.averageScore)}
                      </span>
                      <span style={{ padding: '0.35rem 0.65rem', borderRadius: 999, background: 'rgba(255,255,255,0.06)', color: '#e2e8f0', fontSize: 13 }}>
                        follow-ups {session.followUpCount}
                      </span>
                      <span style={{ padding: '0.35rem 0.65rem', borderRadius: 999, background: 'rgba(255,255,255,0.06)', color: '#e2e8f0', fontSize: 13 }}>
                        filler words {session.totalFillerWords}
                      </span>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gap: 10 }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      {session.weakSpots.length > 0 ? (
                        session.weakSpots.slice(0, 6).map((weakSpot) => (
                          <span
                            key={weakSpot.tag}
                            style={{
                              padding: '0.35rem 0.65rem',
                              borderRadius: 999,
                              background: 'rgba(255,255,255,0.05)',
                              color: '#e2e8f0',
                              fontSize: 13,
                              border: '1px solid rgba(148,163,184,0.16)',
                            }}
                          >
                            {weakSpot.label} × {weakSpot.count}
                          </span>
                        ))
                      ) : (
                        <span style={{ color: '#94a3b8', fontSize: 13 }}>No weak spots recorded for this session.</span>
                      )}
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '0.85rem' }}>
                      {recentAnswers.map((answer, index) => (
                        <div
                          key={answer.id}
                          style={{
                            padding: '0.9rem',
                            borderRadius: 18,
                            background: 'rgba(255,255,255,0.04)',
                            border: '1px solid rgba(255,255,255,0.08)',
                            display: 'grid',
                            gap: 8,
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                            <strong style={{ color: '#f8fafc' }}>{answer.questionLabel}</strong>
                            <span style={{ color: '#cbd5e1', fontSize: 13 }}>{formatScore(answer.overallScore)}</span>
                          </div>
                          <p style={{ margin: 0, color: '#94a3b8', fontSize: 13 }}>
                            Answer {session.answers.length - index} · {formatTimestamp(answer.recordedAt)}
                          </p>
                          <p style={{ margin: 0, color: '#cbd5e1', lineHeight: 1.6 }}>
                            {answer.transcriptPreview}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'space-between', alignItems: 'center' }}>
                    <p style={{ margin: 0, color: '#94a3b8', fontSize: 13 }}>
                      Search match: {session.searchText.includes(normalizedQuery) ? 'direct' : 'related archive content'}
                    </p>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      <Link
                        href={`/session/${session.sessionId}`}
                        style={{
                          borderRadius: 999,
                          background: 'linear-gradient(135deg, #2563eb, #7c3aed)',
                          color: 'white',
                          padding: '0.65rem 0.95rem',
                          textDecoration: 'none',
                          fontWeight: 700,
                        }}
                      >
                        Open session
                      </Link>
                      <Link
                        href={`/session/${session.sessionId}/summary`}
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
                        Final review
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
