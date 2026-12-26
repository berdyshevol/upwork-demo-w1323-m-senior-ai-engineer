// Read-only seed data. Visitor-written state never lives here (see .claude/adr/0001).

export interface Service { name: string; price: number; durationMin: number; aliases: string[] }
export interface Staff { name: string; title: string; aliases: string[]; services: string[] }
export interface Slot { staff: string; day: string; time: string }
export interface FaqEntry { q: string; a: string }
export interface Tenant {
  id: string;
  name: string;
  kind: string;
  systemPrompt: string;
  services: Service[];
  staff: Staff[];
  availableSlots: Slot[];
  faq: FaqEntry[];
}

export const TENANTS: Tenant[] = [
  {
    id: 'salon',
    name: 'Luma Hair Studio',
    kind: 'Hair salon',
    systemPrompt:
      'You are the front-desk assistant for Luma Hair Studio, a hair salon. Be warm and concise. Only use the salon facts provided; never invent services, stylists, prices or openings.',
    services: [
      { name: 'Haircut & style', price: 65, durationMin: 45, aliases: ['haircut', 'hair cut', 'cut'] },
      { name: 'Balayage', price: 180, durationMin: 150, aliases: ['balayage', 'highlights', 'colour', 'color'] },
      { name: 'Blow-dry', price: 45, durationMin: 30, aliases: ['blow-dry', 'blow dry', 'blowdry', 'blowout'] },
      { name: 'Beard trim', price: 30, durationMin: 20, aliases: ['beard'] },
    ],
    staff: [
      { name: 'Maya Chen', title: 'Senior stylist', aliases: ['maya chen', 'maya', 'chen'], services: ['Haircut & style', 'Balayage', 'Blow-dry'] },
      { name: 'Jordan Reyes', title: 'Stylist & barber', aliases: ['jordan reyes', 'jordan', 'reyes'], services: ['Haircut & style', 'Beard trim', 'Blow-dry'] },
    ],
    availableSlots: [
      { staff: 'Maya Chen', day: 'Thursday', time: '10:00' },
      { staff: 'Maya Chen', day: 'Friday', time: '16:00' },
      { staff: 'Maya Chen', day: 'Saturday', time: '11:00' },
      { staff: 'Jordan Reyes', day: 'Wednesday', time: '12:00' },
      { staff: 'Jordan Reyes', day: 'Saturday', time: '09:30' },
      { staff: 'Jordan Reyes', day: 'Saturday', time: '14:00' },
    ],
    faq: [
      { q: 'What are your opening hours?', a: 'We are open Wednesday to Saturday, 9:00–18:00. We are closed Sunday through Tuesday.' },
      { q: 'What is your cancellation policy?', a: 'Please cancel or reschedule at least 24 hours ahead. Late cancellations are charged 50% of the service price.' },
      { q: 'How much does balayage cost?', a: 'Balayage is $180 and takes about 2.5 hours, including toner and a blow-dry finish.' },
      { q: 'Is there parking nearby?', a: 'Yes — free 2-hour street parking on Alder Street, and a paid garage half a block away.' },
      { q: 'Which hair products do you use?', a: 'We use sulfate-free Davines and Olaplex bond-repair products on every colour service.' },
    ],
  },
  {
    id: 'dental',
    name: 'Brightside Dental',
    kind: 'Dental clinic',
    systemPrompt:
      'You are the patient assistant for Brightside Dental, a family dental clinic. Be calm and precise. Only use the clinic facts provided; never give medical diagnoses and never invent treatments, dentists, prices or openings.',
    services: [
      { name: 'Cleaning', price: 120, durationMin: 60, aliases: ['cleaning', 'clean', 'hygiene'] },
      { name: 'Teeth whitening', price: 350, durationMin: 90, aliases: ['teeth whitening', 'whitening'] },
      { name: 'Checkup & X-ray', price: 95, durationMin: 30, aliases: ['checkup', 'check-up', 'check up', 'exam', 'x-ray', 'xray'] },
      { name: 'Filling', price: 180, durationMin: 45, aliases: ['filling', 'cavity'] },
    ],
    staff: [
      { name: 'Dr. Lee', title: 'General dentist', aliases: ['dr. lee', 'dr lee', 'lee'], services: ['Cleaning', 'Checkup & X-ray'] },
      { name: 'Dr. Patel', title: 'Cosmetic & restorative dentist', aliases: ['dr. patel', 'dr patel', 'patel'], services: ['Teeth whitening', 'Filling', 'Checkup & X-ray'] },
    ],
    availableSlots: [
      { staff: 'Dr. Lee', day: 'Monday', time: '09:00' },
      { staff: 'Dr. Lee', day: 'Wednesday', time: '11:00' },
      { staff: 'Dr. Lee', day: 'Friday', time: '14:00' },
      { staff: 'Dr. Lee', day: 'Friday', time: '15:30' },
      { staff: 'Dr. Patel', day: 'Tuesday', time: '10:00' },
      { staff: 'Dr. Patel', day: 'Thursday', time: '13:00' },
      { staff: 'Dr. Patel', day: 'Friday', time: '10:00' },
    ],
    faq: [
      { q: 'What are your opening hours?', a: 'Monday to Friday 8:00–17:00, and the first Saturday of each month 9:00–13:00.' },
      { q: 'Do you offer teeth whitening?', a: 'Yes. In-office teeth whitening with Dr. Patel costs $350 and takes about 90 minutes.' },
      { q: 'Do you accept insurance?', a: 'We bill Delta Dental, Cigna and MetLife directly. For other plans we give you an itemised receipt to claim yourself.' },
      { q: 'How much is a cleaning?', a: 'A standard cleaning is $120 (60 minutes). Most insurance plans cover two cleanings a year.' },
      { q: 'What should I do in a dental emergency?', a: 'Call the clinic line right away; we keep same-day emergency slots. After hours, go to the nearest emergency room.' },
    ],
  },
];

export const DEFAULT_TENANT = 'salon';

export function getTenant(id: string | undefined | null): Tenant {
  return TENANTS.find((t) => t.id === id) ?? TENANTS.find((t) => t.id === DEFAULT_TENANT)!;
}

/** What the client needs to render the knowledge panel (no aliases). */
export function publicTenant(t: Tenant) {
  return {
    id: t.id,
    name: t.name,
    kind: t.kind,
    services: t.services.map(({ name, price, durationMin }) => ({ name, price, durationMin })),
    staff: t.staff.map(({ name, title, services }) => ({ name, title, services })),
    faq: t.faq,
  };
}
export type PublicTenant = ReturnType<typeof publicTenant>;
