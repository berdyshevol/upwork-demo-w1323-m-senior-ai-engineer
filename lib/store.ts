import { cookies } from 'next/headers';
import type { Booking } from './types';

// Visitor bookings live in a cookie, never in server memory (.claude/adr/0001).
const COOKIE = 'agent-demo-bookings';
const MAX_BOOKINGS = 12; // keeps the cookie well under 4 KB

export interface DemoState { bookings: Booking[]; nextRef: number }
const FIRST_REF = 4021;
// A fresh object every call: never hand out a shared module-level value that a route could mutate.
const empty = (): DemoState => ({ bookings: [], nextRef: FIRST_REF });

export async function readState(): Promise<DemoState> {
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return empty();
  try {
    const parsed = JSON.parse(decodeURIComponent(raw)) as Partial<DemoState>;
    return {
      bookings: Array.isArray(parsed.bookings) ? parsed.bookings : [],
      nextRef: typeof parsed.nextRef === 'number' ? parsed.nextRef : FIRST_REF,
    };
  } catch {
    return empty();
  }
}

/** Only from a route handler or server action. */
export async function writeState(next: DemoState): Promise<void> {
  const trimmed = { ...next, bookings: next.bookings.slice(-MAX_BOOKINGS) };
  (await cookies()).set(COOKIE, encodeURIComponent(JSON.stringify(trimmed)), {
    path: '/', httpOnly: true, sameSite: 'lax', maxAge: 60 * 60 * 24 * 7,
  });
}
