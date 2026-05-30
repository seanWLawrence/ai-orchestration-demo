"use client";

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { InterviewMode } from '../lib/interview-types';
import { AudioRecorder } from './audio-recorder';
import { CurrentQuestionCard } from './current-question-card';
import type { StoredInterviewAudio } from '../lib/audio-storage';

type LiveInterviewShellProps = {
  sessionId: string;
  mode: InterviewMode;
  jobDescriptionUrl?: string;
  steeringInstructions?: string;
};

type InterviewQuestion = {
  id: string;
  questionText: string;
  questionType: 'opening' | 'core' | 'follow_up' | 'wrap_up';
  confidence: number;
  rationale?: string;
  targetSignals: string[];
};

function buildQuestionSet(mode: InterviewMode, steeringInstructions?: string): InterviewQuestion[] {
  const focus =
    mode === 'system-design'
      ? 'system boundaries, tradeoffs, and failure modes'
      : mode === 'behavioral'
        ? 'delivery, ownership, and conflict'
        : mode === 'project-deep-dive'
          ? 'implementation details, constraints, and decisions'
          : 'implementation details, debugging, and tradeoffs';

  const steeringNote = steeringInstructions?.trim()
    ? ` Keep the answer aligned with: ${steeringInstructions.trim()}`
    : '';

  return [
    {
      id: 'q-1',
      questionType: 'opening',
      confidence: 0.93,
      questionText: `Walk me through the most technical thing you have shipped recently. Focus on ${focus}.${steeringNote}`,
      rationale: 'Technical first. Keep it concrete.',
      targetSignals: ['scope', 'clarity', 'ownership'],
    },
    {
      id: 'q-2',
      questionType: 'core',
      confidence: 0.9,
      questionText:
        'Pick one hard decision from that work. Why did you make it, what did you reject, and what broke along the way?',
      rationale: 'Forces tradeoffs and specifics.',
      targetSignals: ['tradeoffs', 'execution', 'debugging'],
    },
    {
      id: 'q-3',
      questionType: 'wrap_up',
      confidence: 0.8,
      questionText:
        'If this role pushed your current system to 10x traffic, what fails first and what would you change?',
      rationale: 'Blunt wrap-up question.',
      targetSignals: ['scaling', 'prioritization', 'system thinking'],
    },
  ];
}

const shellStyle = {
  minHeight: '100vh',
  padding: '2rem',
  display: 'grid',
  placeItems: 'center',
} as const;

const cardStyle = {
  width: 'min(1120px, 100%)',
  display: 'grid',
  gap: '1rem',
} as const;

const panelStyle = {
  border: '1px solid rgba(255,255,255,0.10)',
  borderRadius: 22,
  background: 'rgba(15,23,42,0.88)',
  boxShadow: '0 18px 50px rgba(0,0,0,0.28)',
} as const;

const statusMessages = {
  idle: 'Ready.',
  recording: 'Recording.',
  saving: 'Saving recording.',
  saved: 'Recording saved.',
  transcribing: 'Transcription in progress.',
  loadingNext: 'Next question loading.',
  error: 'Recording failed.',
} as const;

type StatusKey = keyof typeof statusMessages;

export function LiveInterviewShell({
  sessionId,
  mode,
  jobDescriptionUrl,
  steeringInstructions,
}: LiveInterviewShellProps) {
  const questions = useMemo(() => buildQuestionSet(mode, steeringInstructions), [mode, steeringInstructions]);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [status, setStatus] = useState<StatusKey>('idle');
  const [latestUpload, setLatestUpload] = useState<StoredInterviewAudio | null>(null);
  const timersRef = useRef<number[]>([]);

  const currentQuestion = questions[questionIndex] ?? questions[questions.length - 1];

  const clearTimers = useCallback(() => {
    for (const timer of timersRef.current) {
      window.clearTimeout(timer);
    }
    timersRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      clearTimers();
    };
  }, [clearTimers]);

  const sequenceRecordingState = useCallback(
    (asset: StoredInterviewAudio) => {
      setLatestUpload(asset);
      setStatus('saved');

      clearTimers();

      timersRef.current.push(
        window.setTimeout(() => {
          setStatus('transcribing');
        }, 450),
      );

      timersRef.current.push(
        window.setTimeout(() => {
          setStatus('loadingNext');
          setQuestionIndex((current) => Math.min(current + 1, questions.length - 1));
        }, 1300),
      );

      timersRef.current.push(
        window.setTimeout(() => {
          setStatus('idle');
        }, 2100),
      );
    },
    [clearTimers, questions.length],
  );

  return (
    <main style={shellStyle}>
      <section style={cardStyle}>
        <header style={{ ...panelStyle, padding: '1.5rem' }}>
          <p style={{ margin: 0, color: '#93c5fd', fontSize: 13, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
            Live interview
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'baseline', justifyContent: 'space-between' }}>
            <div>
              <h1 style={{ marginTop: '0.5rem', marginBottom: '0.35rem', fontSize: 'clamp(2rem, 5vw, 3.4rem)', lineHeight: 1.05 }}>
                Technical interview flow
              </h1>
              <p style={{ margin: 0, color: '#cbd5e1', maxWidth: 760, lineHeight: 1.6 }}>
                One question at a time. Record audio, save it, and move on.
              </p>
            </div>

            <div style={{ display: 'grid', gap: 6, minWidth: 180, color: '#cbd5e1', fontSize: 13 }}>
              <span style={{ padding: '0.4rem 0.7rem', borderRadius: 999, background: 'rgba(255,255,255,0.06)', width: 'fit-content' }}>
                mode: {mode}
              </span>
              <span style={{ padding: '0.4rem 0.7rem', borderRadius: 999, background: 'rgba(255,255,255,0.06)', width: 'fit-content' }}>
                session: {sessionId}
              </span>
              <Link
                href="/"
                style={{
                  color: '#93c5fd',
                  fontWeight: 700,
                  textDecoration: 'none',
                  width: 'fit-content',
                }}
              >
                Change mode / start over
              </Link>
            </div>
          </div>
          {jobDescriptionUrl ? (
            <p style={{ marginBottom: 0, color: '#94a3b8', fontSize: 14 }}>
              source: {jobDescriptionUrl}
            </p>
          ) : null}
        </header>

        <CurrentQuestionCard
          sessionId={sessionId}
          mode={mode}
          questionNumber={questionIndex + 1}
          questionCount={questions.length}
          questionText={currentQuestion.questionText}
          questionType={currentQuestion.questionType}
          rationale={currentQuestion.rationale}
          confidence={currentQuestion.confidence}
        />

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem' }}>
          <section style={{ ...panelStyle, padding: '1.25rem' }}>
            <AudioRecorder
              sessionId={sessionId}
              questionId={currentQuestion.id}
              mode={mode}
              onStatusChange={setStatus}
              onUploaded={sequenceRecordingState}
            />
          </section>

          <aside style={{ ...panelStyle, padding: '1.25rem', display: 'grid', gap: '1rem', alignContent: 'start' }}>
            <div>
              <p style={{ margin: 0, color: '#93c5fd', fontSize: 13, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                Status
              </p>
              <p style={{ marginTop: '0.5rem', marginBottom: 0, fontSize: 18, fontWeight: 600 }}>
                {statusMessages[status]}
              </p>
            </div>

            <div style={{ display: 'grid', gap: 8, color: '#cbd5e1', fontSize: 14 }}>
              <div style={{ display: 'grid', gap: 2 }}>
                <span style={{ color: '#94a3b8' }}>Current step</span>
                <span>{questionIndex + 1} / {questions.length}</span>
              </div>
              <div style={{ display: 'grid', gap: 2 }}>
                <span style={{ color: '#94a3b8' }}>Answer target</span>
                <span>{currentQuestion.targetSignals.join(', ')}</span>
              </div>
              <div style={{ display: 'grid', gap: 2 }}>
                <span style={{ color: '#94a3b8' }}>Last upload</span>
                <span>{latestUpload ? latestUpload.id : 'none'}</span>
              </div>
              <div style={{ display: 'grid', gap: 2 }}>
                <span style={{ color: '#94a3b8' }}>Upload URL</span>
                <span style={{ wordBreak: 'break-all' }}>{latestUpload ? latestUpload.url : '/api/audio/:id'}</span>
              </div>
            </div>
          </aside>
        </div>
      </section>
    </main>
  );
}
