import { LiveInterviewShell } from '../../../src/components/live-interview-shell';
import { interviewModeSchema } from '../../../src/lib/validation';

function firstString(value: string | string[] | undefined): string {
  if (Array.isArray(value)) {
    return value[0] ?? '';
  }

  return value ?? '';
}

export default function InterviewSessionPage({
  params,
  searchParams,
}: {
  params: { sessionId: string };
  searchParams: { mode?: string | string[]; url?: string | string[]; steering?: string | string[] };
}) {
  const sessionId = params.sessionId;
  const parsedMode = interviewModeSchema.safeParse(firstString(searchParams.mode));
  const mode = parsedMode.success ? parsedMode.data : 'technical';

  return (
    <LiveInterviewShell
      sessionId={sessionId}
      mode={mode}
      jobDescriptionUrl={firstString(searchParams.url)}
      steeringInstructions={firstString(searchParams.steering)}
    />
  );
}
