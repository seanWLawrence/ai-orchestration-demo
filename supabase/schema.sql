-- Supabase schema for the interview orchestration demo.
-- Run this in the Supabase SQL editor after creating the project.
--
-- Notes:
-- - The app uses the service role key on the server.
-- - The audio bucket can stay private because the app serves recordings via /api/audio/:id.
-- - If you want browser-side direct uploads later, switch to signed URLs or a public bucket.

create extension if not exists "pgcrypto";

create table if not exists public.interview_sessions (
  id uuid primary key,
  mode text not null,
  status text not null,
  job_description_url text not null,
  steering_instructions text not null,
  started_at timestamptz not null,
  completed_at timestamptz,
  current_question_index integer not null default 0,
  role_summary jsonb,
  adaptive_session_plan jsonb,
  session_summary jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.interview_questions (
  id uuid primary key,
  session_id uuid not null references public.interview_sessions(id) on delete cascade,
  question_index integer not null,
  question_text text not null,
  question_type text not null,
  confidence numeric not null,
  asked_at timestamptz,
  follow_up_to_question_id uuid,
  target_signals jsonb not null default '[]'::jsonb,
  rationale text,
  blueprint jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.interview_audio_assets (
  id uuid primary key,
  session_id uuid not null references public.interview_sessions(id) on delete cascade,
  question_id uuid references public.interview_questions(id) on delete set null,
  storage_bucket text not null,
  storage_path text not null,
  mime_type text not null,
  original_file_name text not null,
  duration_ms integer,
  byte_size integer,
  uploaded_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.interview_answers (
  id uuid primary key,
  session_id uuid not null references public.interview_sessions(id) on delete cascade,
  question_id uuid references public.interview_questions(id) on delete set null,
  question_text text,
  audio_asset_id uuid references public.interview_audio_assets(id) on delete set null,
  transcript text not null,
  transcript_search_text text not null,
  transcription jsonb not null,
  evaluation jsonb not null,
  ended_by_user boolean not null default false,
  answered_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.interview_weak_spots (
  session_id uuid not null references public.interview_sessions(id) on delete cascade,
  tag text not null,
  label text not null,
  count integer not null,
  session_count integer not null,
  severity text not null check (severity in ('low', 'medium', 'high')),
  last_observed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (session_id, tag)
);

create index if not exists interview_sessions_updated_at_idx on public.interview_sessions (updated_at desc);
create index if not exists interview_questions_session_id_idx on public.interview_questions (session_id, question_index asc);
create index if not exists interview_audio_assets_session_id_idx on public.interview_audio_assets (session_id, uploaded_at asc);
create index if not exists interview_answers_session_id_idx on public.interview_answers (session_id, answered_at asc);
create index if not exists interview_answers_search_text_idx on public.interview_answers using gin (to_tsvector('english', transcript_search_text));
create index if not exists interview_weak_spots_session_id_idx on public.interview_weak_spots (session_id, count desc);

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists touch_interview_sessions_updated_at on public.interview_sessions;
create trigger touch_interview_sessions_updated_at
before update on public.interview_sessions
for each row execute function public.touch_updated_at();

drop trigger if exists touch_interview_questions_updated_at on public.interview_questions;
create trigger touch_interview_questions_updated_at
before update on public.interview_questions
for each row execute function public.touch_updated_at();

drop trigger if exists touch_interview_audio_assets_updated_at on public.interview_audio_assets;
create trigger touch_interview_audio_assets_updated_at
before update on public.interview_audio_assets
for each row execute function public.touch_updated_at();

drop trigger if exists touch_interview_answers_updated_at on public.interview_answers;
create trigger touch_interview_answers_updated_at
before update on public.interview_answers
for each row execute function public.touch_updated_at();

drop trigger if exists touch_interview_weak_spots_updated_at on public.interview_weak_spots;
create trigger touch_interview_weak_spots_updated_at
before update on public.interview_weak_spots
for each row execute function public.touch_updated_at();

-- Create a private bucket named `assets` in the Storage UI.
