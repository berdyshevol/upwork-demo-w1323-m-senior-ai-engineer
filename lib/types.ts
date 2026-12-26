export type Intent = 'booking' | 'reschedule' | 'support-question' | 'other';

export interface Booking {
  id: string;
  tenantId: string;
  service: string;
  staff: string;
  slot: string; // "Friday 14:00"
  confirmedAt: string;
}

export interface ToolResult {
  tool: 'book_appointment' | 'reschedule_appointment';
  ok: boolean;
  title: string;
  lines: string[];
}

export interface Citation { index: number; q: string; tenantName: string }

export interface ChatResponse {
  intent: Intent;
  tenantId: string;
  tenantName: string;
  text: string;          // deterministic, seed-grounded reply
  tool?: ToolResult;
  citation?: Citation;
  llm: { system: string; prompt: string };
  bookings: Booking[];
}
