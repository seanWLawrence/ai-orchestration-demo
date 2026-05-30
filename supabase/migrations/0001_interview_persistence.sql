-- Supabase schema for the interview coach persistence layer.
--
-- This migration is designed for the MVP data model:
-- - interview_sessions: one row per interview session
-- - interview_questions: one row per asked/generated question
-- - interview_audio_assets: uploaded audio metadata + storage pointer
-- - interview_answers: transcript, evaluation, and answer metadata
-- - interview_weak_spots: per-session weak spot rollups used for adaptation

create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

create table if not exists public.interview_sessions (
  id text primary key,
  mode text not null check (mode in ('behavioral', 'technical', 'system-design', 'project-deep-dive', 'mixed')),
  status text not null check (status in ('draft', 'blueprinting', 'in_progress', 'awaiting_answer', 'completed', 'aborted')),
  job_description_url text not null,
  steering_instructions text not null default '',
  started_at timestamptz not null default timezone('utc', now()),
  completed_at timestamptz null,
  current_question_index integer not null default 0,
  role_summary jsonb null,
  adaptive_session_plan jsonb null,
  session_summary jsonb null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger interview_sessions_set_updated_at
before update on public.interview_sessions
for each row execute function public.set_updated_at();

create table if not exists public.interview_questions (
  id text primary key,
  session_id text not null references public.interview_sessions(id) on delete cascade,
  question_index integer not null,
  question_text text not null,
  question_type text not null check (question_type in ('opening', 'core', 'follow_up', 'wrap_up')),
  confidence numeric(4,3) not null default 0.5,
  asked_at timestamptz null,
  follow_up_to_question_id text null,
  target_signals jsonb not null default '[]'::jsonb,
  rationale text null,
  blueprint jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists interview_questions_session_id_question_index_idx
  on public.interview_questions (session_id, question_index);

create trigger interview_questions_set_updated_at
before update on public.interview_questions
for each row execute function public.set_updated_at();

create table if not exists public.interview_audio_assets (
  id text primary key,
  session_id text not null references public.interview_sessions(id) on delete cascade,
  question_id text null references public.interview_questions(id) on delete set null,
  storage_bucket text not null default 'assets',
  storage_path text not null,
  mime_type text not null,
  original_file_name text not null,
  duration_ms integer null,
  byte_size integer null,
  uploaded_at timestamptz not null default timezone('utc', now()),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists interview_audio_assets_session_id_uploaded_at_idx
  on public.interview_audio_assets (session_id, uploaded_at);

create trigger interview_audio_assets_set_updated_at
before update on public.interview_audio_assets
for each row execute function public.set_updated_at();

create table if not exists public.interview_answers (
  id text primary key,
  session_id text not null references public.interview_sessions(id) on delete cascade,
  question_id text null references public.interview_questions(id) on delete set null,
  question_text text null,
  audio_asset_id text null references public.interview_audio_assets(id) on delete set null,
  transcript text not null,
  transcript_search_text text not null,
  transcription jsonb not null default '{}'::jsonb,
  evaluation jsonb not null default '{}'::jsonb,
  ended_by_user boolean not null default false,
  answered_at timestamptz not null default timezone('utc', now()),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists interview_answers_session_id_answered_at_idx
  on public.interview_answers (session_id, answered_at);

create index if not exists interview_answers_transcript_search_text_idx
  on public.interview_answers using gin (to_tsvector('english', transcript_search_text));

create trigger interview_answers_set_updated_at
before update on public.interview_answers
for each row execute function public.set_updated_at();

create table if not exists public.interview_weak_spots (
  session_id text not null references public.interview_sessions(id) on delete cascade,
  tag text not null,
  label text not null,
  count integer not null default 0,
  session_count integer not null default 0,
  severity text not null check (severity in ('low', 'medium', 'high')),
  last_observed_at timestamptz null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  primary key (session_id, tag)
);

create index if not exists interview_weak_spots_session_id_count_idx
  on public.interview_weak_spots (session_id, count desc);

create trigger interview_weak_spots_set_updated_at
before update on public.interview_weak_spots
for each row execute function public.set_updated_at();

-- Storage bucket for uploaded audio. Service-role uploads can target this bucket directly.
insert into storage.buckets (id, name, public)
values ('assets', 'assets', false)
on conflict (id) do nothing;
