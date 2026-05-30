# AI Orchestration Demo

A small TypeScript starter repo for experimenting with AI orchestration patterns using **LangChain** and **LangGraph**.

## Yes — TypeScript works

Both libraries have TypeScript support and are a good fit for this kind of demo.

## Included

- TypeScript project setup
- LangChain + LangGraph dependencies
- A simple LangGraph pipeline with 3 stages:
  - research
  - plan
  - execute

## Quick start

```bash
npm install
npm run dev
```

Pass a custom prompt:

```bash
npm run dev -- "Coordinate 3 specialist agents for a product launch"
```

## Build

```bash
npm run build
npm start
```

## Supabase wiring

The app now uses Supabase automatically whenever these server env vars are present:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`

That wiring covers:

- interview session archives
- questions
- answers + transcripts + ratings
- audio upload/download via Supabase Storage
- weak spot rollups

Useful files:

- `supabase/schema.sql`
- `src/lib/supabase/interview-persistence.ts`
- `src/lib/supabase/runtime.ts`
- `.env.example`

## Next step ideas

- swap the mock nodes for LLM-backed nodes
- add tool calling
- add branching / routing
- add memory or checkpointing
- connect to OpenAI, Anthropic, or another model provider
- wire in the Inngest workflow described in `docs/inngest-workflow.md`
