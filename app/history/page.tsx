import { SessionHistoryList } from '../../src/components/session-history-list';
import { listPersistedInterviewSessions } from '../../src/lib/interview-answer-store';

export const dynamic = 'force-dynamic';

export default async function HistoryPage() {
  const sessions = await listPersistedInterviewSessions();

  return <SessionHistoryList sessions={sessions} />;
}
