# Inngest workflow design for the interview coach demo

This repo uses Inngest as the durable background executor for the interview app so the browser-facing request stays short and the long work happens off the critical path.

## Why this shape works

- Vercel requests stay short.
- Each long task is broken into bounded steps.
- Retries are isolated to the step that failed.
- The UI never needs to wait on a single long-running HTTP request.
- The flow stays compatible with the app’s realism goal: no coaching during the interview, feedback only at the end.

## Core event flow

1. `interview/session.created`
   - persist the draft session
   - normalize the selected mode
   - store the job description URL and steering text

2. `interview/session.blueprint-requested`
   - fetch or parse the job description
   - build a role summary
   - create the initial question plan

3. `interview/answer.uploaded`
   - save the audio blob and metadata
   - mark the session as waiting for transcription

4. `interview/answer.transcribed`
   - convert audio to transcript
   - attach transcript to the answer record

5. `interview/answer.evaluated`
   - score silently
   - compute filler words and weak spots
   - decide whether a follow-up is warranted

6. `interview/session.completed`
   - write the summary
   - make the post-interview review available in the UI

## Step boundaries

Keep each step small and deterministic:

- **Session setup**: validate and persist the draft
- **Blueprinting**: create role summary and question plan
- **Question dispatch**: emit one question only
- **Audio upload**: store the user’s recording
- **Transcription**: transcribe a single answer
- **Silent evaluation**: score that single answer
- **Routing**: decide follow-up vs advance vs end
- **Summary**: assemble the final review

## Practical limits

From Inngest’s usage-limits docs:

- step timeout: provider-dependent, with **2 hours max** supported by Inngest
- sleep: up to **1 year**, but free plan sleep is limited to **7 days**
- step return payload: **4 MB**
- function run state: **32 MB**
- steps per function: **1000**
- free event payload size: **256 KB** by default

## Suggested interview execution budget

For this app, a single session usually lands around:

- **2 executions** for setup + blueprinting
- **3 executions per question** for upload, transcription, and evaluation/routing
- **1 execution** for final summary

That means a typical 3-question interview is roughly **11 executions** before follow-ups.
Even if you add follow-ups, the monthly count stays far below the 50k free tier for the expected usage range.

## Important implementation rule

Do not put the entire interview inside one long step.
Instead:

- use short, retryable steps
- write durable state between steps
- keep the UI polling or subscribing to session state
- expose only final feedback after completion

## Ready-to-provision checklist

You are ready to set up the external services once you want the project to move from planning into integration.

Provision these in this order:

1. **Supabase**
   - create a project
   - create an audio bucket named `assets` (or confirm the storage strategy)
   - capture `SUPABASE_URL`
   - capture `SUPABASE_ANON_KEY`
   - capture `SUPABASE_SERVICE_ROLE_KEY` for server-side writes

2. **Inngest**
   - create the app/project
   - capture the signing key / event key
   - confirm the local dev workflow for event replay and function sync

3. **OpenAI or another model provider**
   - create an API key
   - decide which model handles transcription, scoring, and summary generation

4. **Vercel**
   - create the deployment project
   - add environment variables for Supabase, Inngest, and the model provider

5. **Optional later**
   - analytics / observability
   - email / auth
   - domain / custom branding

## Next code step

When wiring the real backend, add:

- an Inngest client
- event handlers for the six events above
- a database adapter for sessions / answers / summaries
- a route or server action that emits `interview/session.created`
