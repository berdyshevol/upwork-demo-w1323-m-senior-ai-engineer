import type { Tenant, Service, Staff } from './tenants';
import type { Booking, Citation, Intent, ToolResult } from './types';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const norm = (s: string) => s.toLowerCase().replace(/[’']/g, "'");
const hasWord = (text: string, phrase: string) =>
  new RegExp(`(^|[^a-z])${phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z])`).test(text);

// ---------- Intent classifier (deterministic, server-side) ----------
export function classifyIntent(message: string): Intent {
  const m = norm(message);
  if (/\b(reschedul\w*|postpone|move my|change my (booking|appointment|slot)|push my)\b/.test(m)) return 'reschedule';
  if (/\b(book|booking|reserve|make an? (appointment|appt)|schedule (a|an|me)|get me in|sign me up)\b/.test(m)
    && !/^(how|what|can you tell)\b.*\b(book|booking) (work|policy)/.test(m)) return 'booking';
  if (/\?|\b(how much|price|prices|cost|costs|do you|offer|open|hours|insurance|parking|policy|cancel|which|what|when|where|accept|emergency|products?)\b/.test(m)) return 'support-question';
  return 'other';
}

// ---------- Entity extraction ----------
export function findService(t: Tenant, message: string): Service | undefined {
  const m = norm(message);
  return t.services.find((s) => [s.name.toLowerCase(), ...s.aliases].some((a) => hasWord(m, a)));
}
export function findStaff(t: Tenant, message: string): Staff | undefined {
  const m = norm(message);
  return t.staff.find((s) => s.aliases.some((a) => hasWord(m, a)));
}
export function findDay(message: string): string | undefined {
  const m = norm(message);
  return DAYS.find((d) => hasWord(m, d.toLowerCase()) || hasWord(m, d.slice(0, 3).toLowerCase()));
}
export function findTime(message: string): string | undefined {
  const m = norm(message);
  const re = /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?(?![\d%$])/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(m))) {
    const [, hStr, minStr, ap] = match;
    let h = Number(hStr);
    const min = minStr ? Number(minStr) : 0;
    if (!ap && !minStr && !/\bat\s*$/.test(m.slice(0, match.index))) continue; // bare number, not a time
    if (h > 23 || min > 59) continue;
    if (ap?.startsWith('p') && h < 12) h += 12;
    if (ap?.startsWith('a') && h === 12) h = 0;
    if (!ap && h >= 1 && h <= 7) h += 12; // "at 3" means 15:00 in business hours
    return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
  }
  return undefined;
}

const fmtSlot = (s: { day: string; time: string }) => `${s.day} ${s.time}`;

function openings(t: Tenant, bookings: Booking[], staffNames: string[]) {
  return t.availableSlots
    .filter((s) => staffNames.includes(s.staff))
    .filter((s) => !bookings.some((b) => b.tenantId === t.id && b.staff === s.staff && b.slot === fmtSlot(s)));
}

// ---------- Tool: book_appointment ----------
export function bookAppointment(
  t: Tenant, message: string, bookings: Booking[], ref: string,
): { result: ToolResult; booking?: Booking } {
  const refuse = (...lines: string[]): { result: ToolResult } => ({
    result: { tool: 'book_appointment', ok: false, title: 'Booking refused', lines },
  });
  const service = findService(t, message);
  const staffAsked = findStaff(t, message);
  const day = findDay(message);
  const time = findTime(message);

  if (!service) {
    return refuse(
      `I couldn't match a service at ${t.name}.`,
      `Services offered: ${t.services.map((s) => s.name).join(', ')}.`,
    );
  }
  if (staffAsked && !staffAsked.services.includes(service.name)) {
    const who = t.staff.filter((s) => s.services.includes(service.name)).map((s) => s.name);
    return refuse(`${staffAsked.name} doesn't perform ${service.name}.`, `${service.name} is done by ${who.join(' or ')}.`);
  }
  const eligible = staffAsked ? [staffAsked.name] : t.staff.filter((s) => s.services.includes(service.name)).map((s) => s.name);
  const open = openings(t, bookings, eligible);
  const openText = open.length
    ? `Openings for ${service.name}: ${open.map((s) => `${fmtSlot(s)} (${s.staff})`).join(', ')}.`
    : `No openings left for ${service.name} this week.`;

  if (!day || !time) {
    const missing = [!day && 'a day', !time && 'a time'].filter(Boolean).join(' and ');
    return refuse(`Please give ${missing} for your ${service.name}.`, openText);
  }
  const slot = `${day} ${time}`;
  const seedHit = t.availableSlots.find((s) => eligible.includes(s.staff) && s.day === day && s.time === time);
  if (!seedHit) {
    const who = staffAsked ? staffAsked.name : `No one at ${t.name}`;
    return refuse(`${who} has no opening on ${slot}.`, openText);
  }
  if (bookings.some((b) => b.tenantId === t.id && b.staff === seedHit.staff && b.slot === slot)) {
    return refuse(`You have already booked ${seedHit.staff} on ${slot}.`, openText);
  }
  const booking: Booking = {
    id: ref, tenantId: t.id, service: service.name, staff: seedHit.staff, slot, confirmedAt: new Date().toISOString(),
  };
  return {
    booking,
    result: {
      tool: 'book_appointment', ok: true, title: 'Booking confirmed',
      lines: [`${service.name} with ${seedHit.staff} on ${slot}`, `$${service.price} · ${service.durationMin} min · ref ${ref}`],
    },
  };
}

// ---------- Tool: reschedule_appointment ----------
export function rescheduleAppointment(
  t: Tenant, message: string, bookings: Booking[],
): { result: ToolResult; updated?: Booking } {
  const refuse = (...lines: string[]): { result: ToolResult } => ({
    result: { tool: 'reschedule_appointment', ok: false, title: 'Reschedule refused', lines },
  });
  const mine = bookings.filter((b) => b.tenantId === t.id);
  if (!mine.length) return refuse(`You have no booking at ${t.name} to reschedule.`, 'Book an appointment first, e.g. "book a ' + t.services[0].name.toLowerCase() + ' ' + fmtSlot(t.availableSlots[0]) + '".');
  const service = findService(t, message);
  const target = [...mine].reverse().find((b) => !service || b.service === service.name) ?? mine[mine.length - 1];
  const staffAsked = findStaff(t, message);
  const staffName = staffAsked?.name ?? target.staff;
  const staff = t.staff.find((s) => s.name === staffName)!;
  if (!staff.services.includes(target.service)) return refuse(`${staff.name} doesn't perform ${target.service}.`);
  const others = bookings.filter((b) => b.id !== target.id);
  const open = openings(t, others, [staff.name]).filter((s) => fmtSlot(s) !== target.slot);
  const openText = open.length ? `Openings with ${staff.name}: ${open.map(fmtSlot).join(', ')}.` : `${staff.name} has no other openings.`;
  const day = findDay(message);
  const time = findTime(message);
  if (!day || !time) return refuse(`Which day and time should I move your ${target.service} (${target.slot}) to?`, openText);
  const slot = `${day} ${time}`;
  if (!open.some((s) => fmtSlot(s) === slot)) return refuse(`${staff.name} has no opening on ${slot}.`, openText);
  const updated: Booking = { ...target, staff: staff.name, slot, confirmedAt: new Date().toISOString() };
  return {
    updated,
    result: {
      tool: 'reschedule_appointment', ok: true, title: 'Rescheduled',
      lines: [`${target.service} moved from ${target.slot} to ${slot} with ${staff.name}`, `ref ${target.id}`],
    },
  };
}

// ---------- Support RAG over the tenant's own knowledge base ----------
const STOP = new Set(('a an the and or of to in on at for with is are do does you your yours we our i me my it its this that ' +
  'what whats what\'s how much many can could would will be have has there any about tell please offer offered provide get ' +
  'which when where who why if any some') .split(/\s+/));
const tokens = (s: string) =>
  norm(s).replace(/[^a-z0-9$ -]/g, ' ').split(/[\s-]+/).filter((w) => w && !STOP.has(w)).map((w) => w.replace(/(ies)$/, 'y').replace(/s$/, '')).filter(Boolean);

export function retrieveFaq(t: Tenant, message: string): { index: number; score: number } | undefined {
  const q = new Set(tokens(message));
  let best: { index: number; score: number } | undefined;
  t.faq.forEach((f, index) => {
    const qTok = tokens(f.q);
    const aTok = new Set(tokens(f.a));
    let score = 0;
    for (const w of q) {
      if (qTok.includes(w)) score += 2;
      else if (aTok.has(w)) score += 1;
    }
    if (score > 0 && (!best || score > best.score)) best = { index, score };
  });
  return best;
}

export function answerSupport(t: Tenant, message: string): { text: string; citation?: Citation; facts: string[] } {
  const hit = retrieveFaq(t, message);
  const service = findService(t, message);
  if (!hit && !service) {
    return {
      text: `Sorry — that isn't in ${t.name}'s knowledge base, so I won't guess. I can help with: ${t.services.map((s) => s.name).join(', ')}, or questions like "${t.faq[0].q}"`,
      facts: [`No FAQ entry or service matches the question.`],
    };
  }
  const facts: string[] = [];
  const parts: string[] = [];
  let citation: Citation | undefined;
  if (hit) {
    const f = t.faq[hit.index];
    citation = { index: hit.index + 1, q: f.q, tenantName: t.name };
    parts.push(f.a);
    facts.push(`FAQ #${hit.index + 1} "${f.q}": ${f.a}`);
  }
  if (service && !(hit && t.faq[hit.index].a.includes(`$${service.price}`))) {
    parts.push(`${service.name} is $${service.price} (${service.durationMin} min).`);
    facts.push(`Service "${service.name}": $${service.price}, ${service.durationMin} min.`);
  }
  return { text: parts.join(' '), citation, facts };
}

export function otherReply(t: Tenant) {
  return `Hi! I'm the ${t.name} assistant. I can book or reschedule appointments (${t.services.map((s) => s.name).join(', ')}) and answer questions from our FAQ.`;
}
