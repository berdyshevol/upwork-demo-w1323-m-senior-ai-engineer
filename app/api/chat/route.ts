import { NextResponse } from 'next/server';
import { getTenant } from '@/lib/tenants';
import { readState, writeState } from '@/lib/store';
import { answerSupport, bookAppointment, classifyIntent, otherReply, rescheduleAppointment } from '@/lib/agent';
import type { ChatResponse, Citation, ToolResult } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  let body: { tenantId?: string; message?: string } = {};
  try { body = await req.json(); } catch { /* empty body */ }
  const message = String(body.message ?? '').slice(0, 500).trim();
  const tenant = getTenant(body.tenantId);
  let state = await readState();
  const intent = message ? classifyIntent(message) : 'other';

  let text = '';
  let tool: ToolResult | undefined;
  let citation: Citation | undefined;
  let facts: string[] = [];

  if (intent === 'booking') {
    const ref = `BK-${state.nextRef}`;
    const { result, booking } = bookAppointment(tenant, message, state.bookings, ref);
    tool = result;
    if (booking) {
      state = { bookings: [...state.bookings, booking], nextRef: state.nextRef + 1 };
      await writeState(state);
      text = `You're booked: ${result.lines[0]}. It's saved under My bookings.`;
    } else {
      text = result.lines.join(' ');
    }
    facts = [`Tool book_appointment returned ${result.ok ? 'CONFIRMED' : 'REFUSED'}: ${result.lines.join(' ')}`];
  } else if (intent === 'reschedule') {
    const { result, updated } = rescheduleAppointment(tenant, message, state.bookings);
    tool = result;
    if (updated) {
      state = { ...state, bookings: state.bookings.map((b) => (b.id === updated.id ? updated : b)) };
      await writeState(state);
      text = `Done — ${result.lines[0]}.`;
    } else {
      text = result.lines.join(' ');
    }
    facts = [`Tool reschedule_appointment returned ${result.ok ? 'DONE' : 'REFUSED'}: ${result.lines.join(' ')}`];
  } else if (intent === 'support-question') {
    const ans = answerSupport(tenant, message);
    text = ans.text;
    citation = ans.citation;
    facts = ans.facts;
  } else {
    text = otherReply(tenant);
    facts = [`Services: ${tenant.services.map((s) => `${s.name} $${s.price}`).join(', ')}.`];
  }

  const system = `${tenant.systemPrompt} Rules: answer only from FACTS; keep every name, price, day, time and reference exactly as given; if FACTS say something is unknown or refused, say so plainly; max 3 sentences; no markdown.`;
  const prompt = `Visitor: ${message}\nIntent: ${intent}\nFACTS:\n${facts.map((f) => `- ${f}`).join('\n')}\nDraft reply: ${text}\nWrite the final reply to the visitor.`;

  const res: ChatResponse = {
    intent, tenantId: tenant.id, tenantName: tenant.name, text, tool, citation,
    llm: { system, prompt }, bookings: state.bookings,
  };
  return NextResponse.json(res);
}
