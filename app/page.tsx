import Link from 'next/link';
import { SessionSetupForm } from '../src/components/session-setup-form';

export default function HomePage() {
  return (
    <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: '2rem' }}>
      <section style={{ width: 'min(960px, 100%)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 24, background: 'rgba(15,23,42,0.9)', padding: '2rem', boxShadow: '0 20px 60px rgba(0,0,0,0.35)' }}>
        <p style={{ margin: 0, color: '#93c5fd', fontSize: 14, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
          AI Interview Orchestration Demo
        </p>
        <h1 style={{ marginTop: '0.5rem', marginBottom: '0.75rem', fontSize: 'clamp(2rem, 5vw, 3.75rem)', lineHeight: 1.05 }}>
          Brutally honest mock interviews, tailored to a job description.
        </h1>
        <p style={{ marginTop: 0, marginBottom: '2rem', maxWidth: 720, color: '#cbd5e1', fontSize: 18, lineHeight: 1.6 }}>
          Start with a job posting URL, choose a mode, and launch a session draft. The full interview flow will come online in the next step.
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginBottom: '1.5rem' }}>
          <Link
            href="/history"
            style={{
              borderRadius: 999,
              border: '1px solid rgba(255,255,255,0.12)',
              background: 'rgba(255,255,255,0.04)',
              color: '#e2e8f0',
              padding: '0.75rem 1rem',
              textDecoration: 'none',
              fontWeight: 700,
            }}
          >
            Browse interview history
          </Link>
        </div>
        <SessionSetupForm />
      </section>
    </main>
  );
}
