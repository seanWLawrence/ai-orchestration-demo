# Interview Coach Web App Implementation Plan

> **For Hermes:** Use subagent-driven-development skill to implement this plan task-by-task.

**Goal:** Build a web app that runs realistic mock software engineering interviews from a job description, records audio answers, transcribes and scores them silently during the interview, and shows a detailed review only at the end.

**Architecture:** Next.js app with a browser-based recorder, a small Node/TypeScript backend, LangGraph for interview orchestration, and persistent storage for sessions, audio, transcripts, scores, and feedback. The interview flow is intentionally stateful: setup -> blueprint -> question loop -> silent evaluation -> end-of-session summary -> history browsing. The system should feel like a blunt human interviewer during the session and a coaching tool only after the interview ends.

**Tech Stack:** TypeScript, Next.js, React, LangGraph, LangChain, PostgreSQL, object storage for audio, speech-to-text API, zod, Tailwind CSS, Prisma or Drizzle.

---

## Design decisions already agreed

- One interview mode per session.
- Supported modes: behavioral, technical, system design / architecture, project deep dive, mixed.
- User provides a job description URL before starting.
- The app asks one question at a time.
- The user records audio answers in the web app.
- The app stores the raw audio.
- The app transcribes each answer.
- The app scores silently during the interview.
- No feedback or score is shown until the interview ends.
- Follow-ups are only asked when confidence is high that one is warranted.
- The interview tone should be realistic and brutally honest.
- The app stores everything for later recall and browsing.
- Future sessions adapt based on weak spots from prior sessions.

---

## Task 1: Define the product schema and core entities

**Objective:** Create the persistent data model for interview sessions, questions, answers, scores, feedback, and weak-spot tracking.

**Files:**
- Create: `prisma/schema.prisma` or `db/schema.ts`
- Create: `src/lib/types.ts`
- Create: `src/lib/validation.ts`

**Step 1: Write the schema**

Define entities for:
- user
- interview session
- interview question
- answer
- audio asset
- score breakdown
- filler word counts
- session insights / weak spots

**Step 2: Add validation types**

Use `zod` schemas for:
- session setup input
- job description input
- question generation output
- answer evaluation output

**Step 3: Verify schema shape**

Run the project typecheck or schema generation command once it exists.

**Expected:** The project can represent a full interview history and answer-level analytics without reshaping later.

---

## Task 2: Add the session setup UI

**Objective:** Build the starting screen for job description URL, mode selection, and optional steering text.

**Files:**
- Create: `src/app/page.tsx`
- Create: `src/components/session-setup-form.tsx`
- Create: `src/components/mode-selector.tsx`

**Step 1: Build the form**

Include:
- job description URL input
- interview mode selector
- optional steering instructions textarea
- start interview button

**Step 2: Validate input client-side**

Reject empty URLs and invalid modes.

**Step 3: Verify navigation into the interview flow**

The start action should create a session draft and route to the interview screen.

**Expected:** A user can begin a new interview session from the browser.

---

## Task 3: Implement job description ingestion

**Objective:** Fetch the job description URL and extract the information needed to tailor the interview.

**Files:**
- Create: `src/lib/job-description.ts`
- Create: `src/app/api/job-description/route.ts`
- Create: `src/lib/role-extraction.ts`

**Step 1: Fetch the URL**

Retrieve the page content safely and handle failures gracefully.

**Step 2: Extract role context**

Produce a structured summary including:
- role title
- seniority level
- required skills
- likely interview themes
- company ethos signals if present

**Step 3: Verify output shape**

Return normalized JSON that can feed the orchestration layer.

**Expected:** The app can transform a job description URL into interview context.

---

## Task 4: Build the interview orchestration graph

**Objective:** Create the LangGraph flow that runs the interview from setup through final summary.

**Files:**
- Create: `src/lib/interview-graph.ts`
- Create: `src/lib/interview-state.ts`
- Modify: `src/index.ts` or remove once the app entrypoint exists

**Step 1: Define graph state**

Include state for:
- session metadata
- mode
- job description summary
- current question index
- question list
- answers
- silent scores
- interview completion flag

**Step 2: Add nodes**

At minimum:
- blueprint session
- generate next question
- evaluate answer silently
- decide follow-up vs advance vs end
- finalize session summary

**Step 3: Add transitions**

Ensure the graph supports:
- one question at a time
- conditional follow-ups
- immediate end when the user clicks the End Interview button
- final summary generation

**Expected:** The orchestration can drive a full interview session end-to-end.

---

## Task 5: Implement the live interview screen and audio recording

**Objective:** Let the user answer each question with browser audio and submit it cleanly to the backend.

**Files:**
- Create: `src/app/interview/[sessionId]/page.tsx`
- Create: `src/components/audio-recorder.tsx`
- Create: `src/components/current-question-card.tsx`

**Step 1: Add browser recording**

Use the MediaRecorder API to capture audio.

**Step 2: Upload recorded audio**

Send the blob to the backend and store it.

**Step 3: Keep the UI neutral**

During the interview, show only status messages like:
- recording saved
- transcription in progress
- next question loading

**Expected:** The user can answer by voice through the web app.

---

## Task 6: Add transcription and silent evaluation

**Objective:** Transcribe each answer and score it without revealing feedback during the interview.

**Files:**
- Create: `src/lib/transcription.ts`
- Create: `src/lib/evaluation.ts`
- Create: `src/app/api/answers/route.ts`

**Step 1: Transcribe the audio**

Convert audio into text and store the transcript.

**Step 2: Score the response**

Generate:
- overall score
- sub-scores
- filler word counts
- concise feedback text
- weak-spot tags

**Step 3: Store silently**

Save the result without showing it to the user until the end.

**Expected:** Each answer is analyzed and persisted during the interview.

---

## Task 7: Build end-of-session summary view

**Objective:** Show the full review only after the user ends the interview.

**Files:**
- Create: `src/app/session/[sessionId]/summary/page.tsx`
- Create: `src/components/session-summary.tsx`
- Create: `src/components/answer-review-card.tsx`

**Step 1: Render the summary**

Show:
- each question
- transcript
- score
- sub-scores
- feedback
- filler word analysis

**Step 2: Add answer detail expansion**

Allow the user to dive into one answer at a time.

**Step 3: Keep it honest and concise**

The summary should feel direct, not overly chatty.

**Expected:** The user gets a full post-interview critique.

---

## Task 8: Build session history and recall browsing

**Objective:** Let the user review prior interviews, search them, and inspect past answers.

**Files:**
- Create: `src/app/history/page.tsx`
- Create: `src/app/session/[sessionId]/page.tsx`
- Create: `src/components/session-history-list.tsx`

**Step 1: List past sessions**

Show session metadata and high-level results.

**Step 2: Open a past session**

Let the user inspect the full question/answer history.

**Step 3: Support weak-spot review**

Surface recurring issues over time.

**Expected:** The app becomes a usable learning archive, not just a one-off mock interview.

---

## Task 9: Add adaptive session planning

**Objective:** Make future interviews adapt to the user’s recurring weaknesses and previous score patterns.

**Files:**
- Create: `src/lib/adaptation.ts`
- Modify: `src/lib/interview-graph.ts`

**Step 1: Analyze prior sessions**

Detect patterns like:
- filler word overuse
- weak structure
- shallow project answers
- missing tradeoffs
- weak system design depth

**Step 2: Feed weak spots into the blueprint**

Use prior results to influence future question selection and follow-up choice.

**Step 3: Verify it changes session behavior**

The next session should visibly target weak areas more often.

**Expected:** The app improves with use instead of repeating the same interview every time.

---

## Task 10: Polish the UX and guardrails

**Objective:** Make the app feel clean, fast, and interview-realistic.

**Files:**
- Modify: `src/app/**/*.tsx`
- Modify: `src/components/**/*.tsx`
- Modify: `src/styles/**/*.css` or Tailwind config

**Step 1: Remove mid-interview feedback**

Confirm the app never shows scoring before the session ends.

**Step 2: Handle the end-interview flow**

Add a clear End Interview button so the user can end the interview immediately and safely.

**Step 3: Add error states**

Handle transcription failures, upload failures, and job description fetch failures.

**Expected:** The app feels intentional and robust instead of prototype-ish.

---

## MVP definition

The MVP is complete when:
- the user can start a session with a job description URL
- choose a single interview mode
- answer one question at a time by recording audio
- have answers transcribed and scored silently
- end the interview with the End Interview button
- see a full summary afterward
- browse previous sessions later

---

## First build order recommendation

1. schema and validation
2. job description ingestion
3. orchestration graph
4. interview UI
5. audio upload and transcription
6. scoring and summary
7. history and recall
8. adaptive behavior
9. polish
