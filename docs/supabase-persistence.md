# Supabase persistence layer

This repository now includes a Supabase-backed persistence scaffold for the interview app.

## What it stores

- interview sessions
- generated questions
- uploaded audio metadata + storage path
- answer transcripts
- answer evaluations
- weak spot rollups used by the adaptation logic

## Files

- `supabase/migrations/0001_interview_persistence.sql`
- `src/lib/supabase/interview-persistence.ts`
- `.env.example`

## Environment variables

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- optional browser-side vars for future client work:
  - `NEXT_PUBLIC_SUPABASE_URL`
  - `NEXT_PUBLIC_SUPABASE_ANON_KEY`

## Notes

- The service role key should only be used on the server.
- Audio uploads are designed around the `assets` bucket.
- The current app can keep using the local filesystem store for now; this layer is ready to wire in next.
