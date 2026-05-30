# Interview Coach Domain Model and State Machine

This document is the canonical reference for the current interview-coach demo.
It describes what is already working in the repo today and the state model we should preserve as the app grows from local demo storage into a real database-backed product.

## What is currently working

- **Next.js app shell** with a home page and interview page
- **Session setup form** that captures:
  - job description URL
  - interview mode
  - optional steering instructions
- **Live interview UI** that shows one question at a time
- **Browser audio recording** via `MediaRecorder`
- **Local file-backed storage** for uploaded audio and answer archives under `.demo-data/`
- **Question generation + routing** in a LangGraph pipeline
- **Silent answer scoring** with filler-word detection and weak-spot tagging
- **History and summary pages** for browsing previous sessions and responses
- **Inngest workflow spec** describing how the backend should be split into durable steps

## Primary domain entities

### Interview session

Represents one interview attempt from setup through final review.

Key fields:

- `sessionId`
- `mode`
- `status`
- `jobDescriptionUrl`
- `steeringInstructions`
- `startedAt`
- `completedAt?`
- `currentQuestionIndex`
- `sessionSummary?`

### Interview question

Represents one asked question or follow-up.

Key fields:

- `id`
- `sessionId`
- `index`
- `questionText`
- `questionType`
- `confidence`
- `targetSignals`
- `rationale?`
- `askedAt?`
- `followUpToQuestionId?`

### Interview answer

Represents one recorded answer turn.

Key fields:

- `id`
- `sessionId`
- `questionId`
- `answeredAt`
- `transcript`
- `audio`
- `evaluation`
- `endedByUser?`

### Audio asset

Represents the stored recording for an answer.

Key fields:

- `id`
- `mimeType`
- `storageKey`
- `durationMs?`
- `url`
- `uploadedAt`
- `originalFileName`

### Silent evaluation

Represents the private scoring generated after transcription.

Key fields:

- `answerId`
- `questionId`
- `evaluatedAt`
- `score`
- `fillerWordCounts`
- `weakSpotTags`
- `conciseFeedback`
- `followUpRecommended`
- `confidence`

### Session summary

Represents the end-of-interview review shown only after completion.

Key fields:

- `sessionId`
- `completedAt`
- `overallScore`
- `averageSubScore`
- `questionCount`
- `answerCount`
- `strengths[]`
- `weakSpots[]`
- `conciseSummary`

## Canonical state machine

The current graph and session metadata behave like this:

1. **`draft`**
   - session has been created but not yet blueprinted
2. **`blueprinting`**
   - job description and mode are being turned into a role summary and question plan
3. **`awaiting_answer`**
   - a question is on screen and the app is waiting for the user to answer
4. **`in_progress`**
   - an answer was recorded, transcribed, and scored; the session is continuing
5. **`completed`**
   - the final summary has been generated and the interview is over
6. **`aborted`**
   - reserved for cancelled / abandoned sessions

### Transition rules

- `draft` → `blueprinting`
  - after session setup is accepted
- `blueprinting` → `awaiting_answer`
  - after the first question is generated
- `awaiting_answer` → `in_progress`
  - after an answer is captured and evaluated
- `in_progress` → `awaiting_answer`
  - when the graph advances to the next question
- `in_progress` → `completed`
  - when the plan is finished or the user ends the interview with `Done` / `End`
- `awaiting_answer` → `completed`
  - if the current answer is an explicit end signal

## Event flow we want to keep

These are the durable workflow events already captured in `docs/inngest-workflow.md`:

- `interview/session.created`
- `interview/session.blueprint-requested`
- `interview/answer.uploaded`
- `interview/answer.transcribed`
- `interview/answer.evaluated`
- `interview/session.completed`

## Data storage shape in the current demo

The current repo uses local file-backed storage as the working prototype:

- audio blobs under `.demo-data/assets/`
- per-answer JSON records under `.demo-data/interview-answers/`
- per-session answer indexes under `.demo-data/interview-sessions/`

That gives us a good local demo now, while keeping the eventual Supabase schema straightforward:

- `interview_sessions`
- `interview_questions`
- `interview_answers`
- `interview_audio_assets`
- `interview_session_summaries`

## Source-of-truth files in the repo

- `src/lib/interview-types.ts`
- `src/lib/validation.ts`
- `src/lib/interview-state.ts`
- `src/lib/interview-graph.ts`
- `src/lib/interview-session.ts`
- `src/lib/interview-answer-store.ts`
- `src/lib/audio-storage.ts`
- `src/lib/inngest-workflow.ts`
- `src/components/session-setup-form.tsx`
- `src/components/live-interview-shell.tsx`
- `src/components/audio-recorder.tsx`

## Next implementation priority

The most valuable next step is to turn this model into a real persistence layer and state-backed session service:

1. define the Supabase tables from this model
2. replace the local JSON store with database writes
3. connect the UI to a session API instead of in-memory/demo-only state
4. wire answer capture + transcription + scoring into Inngest
5. keep end-of-session feedback only

