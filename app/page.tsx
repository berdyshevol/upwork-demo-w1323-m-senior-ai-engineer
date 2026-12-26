import { readState } from '@/lib/store';
import { TENANTS, publicTenant } from '@/lib/tenants';
import AgentDemo from '@/components/AgentDemo';

// Reads the visitor's booking cookie on every request (.claude/adr/0001).
export const dynamic = 'force-dynamic';

export default async function Home() {
  const { bookings } = await readState();
  return <AgentDemo tenants={TENANTS.map(publicTenant)} initialBookings={bookings} />;
}
