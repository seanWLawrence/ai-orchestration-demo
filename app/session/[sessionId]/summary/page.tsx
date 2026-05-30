import { SessionSummary } from '../../../../src/components/session-summary';
import { loadSessionAnswers } from '../../../../src/lib/interview-answer-store';

export const dynamic = 'force-dynamic';

export default async function SessionSummaryPage({
  params,
}: {
  params: { sessionId: string };
}) {
  const answers = await loadSessionAnswers(params.sessionId);

  return <SessionSummary sessionId={params.sessionId} answers={answers} />;
}
