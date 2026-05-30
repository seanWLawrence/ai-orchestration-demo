import { NextResponse } from 'next/server';
import { jobDescriptionInputSchema } from '../../../src/lib/validation';
import { fetchAndSummarizeJobDescriptionSafely } from '../../../src/lib/job-description';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = jobDescriptionInputSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: 'Invalid job description input.',
          issues: parsed.error.issues,
        },
        { status: 400 },
      );
    }

    const result = await fetchAndSummarizeJobDescriptionSafely(parsed.data);

    return NextResponse.json({
      ok: true,
      data: {
        sourceUrl: result.fetch.sourceUrl,
        title: result.fetch.title,
        characterCount: result.fetch.characterCount,
        truncated: result.fetch.truncated,
        summary: result.summary,
        warnings: result.warnings,
        source: result.fetch.source,
      },
    });
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error: 'Unable to ingest this job description right now.',
      },
      { status: 500 },
    );
  }
}
