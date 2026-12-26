'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { BYOK_HINT, loadByok, providerLabel, type Byok } from '@/lib/byok';
import type { PublicTenant } from '@/lib/tenants';
import type { Booking, ChatResponse, Citation, Intent, ToolResult } from '@/lib/types';
import { cn } from '@/lib/cn';

interface UserMsg { id: number; role: 'user'; text: string; tenantName: string }
interface AgentMsg {
  id: number; role: 'agent'; text: string; intent: Intent; tenantName: string;
  tool?: ToolResult; citation?: Citation;
  source: string; pending?: boolean; startedAt?: number; hint?: boolean; note?: string;
}
type Msg = UserMsg | AgentMsg;

const SUGGESTIONS: Record<string, string[]> = {
  salon: ['How much does balayage cost?', 'Book a haircut with Maya on Thursday at 10am', 'Can I reschedule my haircut to Saturday 11am?', "What's your cancellation policy?"],
  dental: ['do you offer teeth whitening and how much?', 'book a cleaning with Dr. Lee Friday 2pm', 'Do you accept insurance?', 'book a cleaning with Dr. Lee Sunday 9am'],
};

const POLL_MS = 2000;
const GIVE_UP_MS = 3 * 60 * 1000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function AgentDemo({ tenants, initialBookings }: { tenants: PublicTenant[]; initialBookings: Booking[] }) {
  const [tenantId, setTenantId] = useState(tenants[0].id);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [bookings, setBookings] = useState<Booking[]>(initialBookings);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [byok, setByok] = useState<Byok | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const nextId = useRef(1);
  const endRef = useRef<HTMLDivElement>(null);

  const tenant = tenants.find((t) => t.id === tenantId)!;
  const mine = bookings.filter((b) => b.tenantId === tenantId);
  const anyPending = messages.some((m) => m.role === 'agent' && m.pending);

  useEffect(() => { setByok(loadByok()); }, []);
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); }, [messages.length]);
  useEffect(() => {
    if (!anyPending) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [anyPending]);

  const patch = (id: number, p: Partial<AgentMsg>) =>
    setMessages((ms) => ms.map((m) => (m.id === id && m.role === 'agent' ? { ...m, ...p } : m)));

  async function polish(id: number, res: ChatResponse) {
    const cfg = loadByok();
    if (cfg) {
      try {
        const { generateReply } = await import('@/lib/llm');
        const text = await generateReply(cfg, res.llm.system, res.llm.prompt, res.text);
        patch(id, { text, source: `your ${providerLabel(cfg.provider)} key · ${cfg.model}` });
      } catch {
        patch(id, { note: `Your ${providerLabel(cfg.provider)} key did not answer, so this is the seeded reply. Check the key in Settings.` });
      }
      return;
    }
    // No key: try the author's shared (slow, queued) endpoint via our server route.
    try {
      const created = await fetch('/api/llm', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ prompt: `${res.llm.system}\n\n${res.llm.prompt}` }),
      }).then((r) => r.json() as Promise<{ status: string; id?: string }>);
      if (created.status === 'off') return patch(id, { hint: true });
      if (created.status === 'rate_limited') {
        return patch(id, { note: 'The shared key is busy right now — showing the seeded reply. Retry in a minute, or add your own key in Settings.' });
      }
      if (created.status !== 'queued' || !created.id) {
        return patch(id, { hint: true, note: 'The shared key is unavailable — showing the seeded reply.' });
      }
      const started = Date.now();
      patch(id, { pending: true, startedAt: started });
      while (Date.now() - started < GIVE_UP_MS) {
        await sleep(POLL_MS);
        type Job = { status: string; response?: string };
        const job: Job = await fetch(`/api/llm?id=${encodeURIComponent(created.id)}`).then(
          (r) => r.json() as Promise<Job>,
          (): Job => ({ status: 'running' }),
        );
        if (job.status === 'running') continue;
        if (job.status === 'done' && job.response) {
          return patch(id, { pending: false, text: job.response.trim(), source: "author's shared key" });
        }
        return patch(id, { pending: false, note: 'The shared key could not answer — showing the seeded reply.' });
      }
      patch(id, { pending: false, note: 'The shared key took over 3 minutes, so I stopped waiting — showing the seeded reply. Add your own key in Settings for instant replies.' });
    } catch {
      patch(id, { pending: false, hint: true });
    }
  }

  async function send(text: string) {
    const message = text.trim();
    if (!message || busy) return;
    setInput('');
    setBusy(true);
    const userId = nextId.current++;
    setMessages((ms) => [...ms, { id: userId, role: 'user', text: message, tenantName: tenant.name }]);
    try {
      const res = (await fetch('/api/chat', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ tenantId, message }),
      }).then((r) => r.json())) as ChatResponse;
      setBookings(res.bookings);
      const id = nextId.current++;
      setMessages((ms) => [...ms, {
        id, role: 'agent', text: res.text, intent: res.intent, tenantName: res.tenantName,
        tool: res.tool, citation: res.citation, source: 'seeded template',
      }]);
      void polish(id, res);
    } catch {
      const id = nextId.current++;
      setMessages((ms) => [...ms, {
        id, role: 'agent', intent: 'other', tenantName: tenant.name, source: 'offline',
        text: 'I could not reach the agent just now — please send that again.',
      }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wide text-slate-500">Active tenant</p>
            <h1 className="text-xl font-semibold" data-testid="active-tenant">{tenant.name}</h1>
          </div>
          <div className="flex gap-2" role="group" aria-label="Choose tenant">
            {tenants.map((t) => (
              <button
                key={t.id}
                onClick={() => setTenantId(t.id)}
                aria-pressed={t.id === tenantId}
                className={cn('rounded-lg border px-3 py-2 text-left text-sm transition',
                  t.id === tenantId ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-white hover:bg-slate-50')}
              >
                <span className="block font-medium">{t.name}</span>
                <span className={cn('block text-xs', t.id === tenantId ? 'text-slate-300' : 'text-slate-500')}>{t.kind}</span>
              </button>
            ))}
          </div>
        </div>

        <p className="rounded-md bg-white px-3 py-2 text-xs text-slate-600 ring-1 ring-slate-200" data-testid="llm-mode">
          {byok
            ? <>Live AI: <b>your {providerLabel(byok.provider)} key</b> · {byok.model} (browser → provider, never via this server)</>
            : <>No key set — replies are worded by the author&apos;s shared key when available (slow, queued), otherwise by seeded templates. <Link className="underline" href="/settings">Add your own key</Link> for instant replies.</>}
        </p>

        <Card className="flex h-[560px] flex-col">
          <CardHeader className="flex items-center justify-between">
            <CardTitle>Chat with the {tenant.name} agent</CardTitle>
          </CardHeader>
          <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4" aria-live="polite">
            {messages.length === 0 && (
              <p className="text-sm text-slate-500">
                Ask a question, book or reschedule. Each message is classified server-side (booking / reschedule / support-question / other),
                routed to a tool or to {tenant.name}&apos;s knowledge base, and answered only from that tenant&apos;s seed data.
              </p>
            )}
            {messages.map((m) => m.role === 'user' ? (
              <div key={m.id} className="flex justify-end">
                <div className="max-w-[80%] rounded-2xl rounded-br-sm bg-slate-900 px-3 py-2 text-sm text-white" data-testid="user-message">{m.text}</div>
              </div>
            ) : (
              <div key={m.id} className="max-w-[85%] space-y-2 rounded-2xl rounded-bl-sm bg-slate-100 px-3 py-2 text-sm" data-testid="agent-reply">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={m.intent} data-testid="intent-badge">{m.intent}</Badge>
                  <span className="text-xs text-slate-500" data-testid="reply-tenant">{m.tenantName}</span>
                </div>
                {m.tool && (
                  <div data-testid="tool-result" className={cn('rounded-lg border px-3 py-2',
                    m.tool.ok ? 'border-emerald-200 bg-emerald-50' : 'border-rose-200 bg-rose-50')}>
                    <p className="font-semibold">{m.tool.ok ? '✓' : '✕'} {m.tool.title}</p>
                    {m.tool.lines.map((l) => <p key={l} className="text-slate-700">{l}</p>)}
                    <p className="mt-1 font-mono text-[11px] text-slate-500">tool: {m.tool.tool}</p>
                  </div>
                )}
                <p data-testid="reply-text" className="whitespace-pre-wrap">{m.text}</p>
                {m.citation && (
                  <p data-testid="citation" className="rounded border-l-2 border-sky-400 bg-white px-2 py-1 text-xs text-slate-600">
                    Source: {m.citation.tenantName} FAQ #{m.citation.index} — “{m.citation.q}”
                  </p>
                )}
                {m.pending && (
                  <p className="text-xs text-amber-700" data-testid="shared-progress">
                    <span className="mr-1 inline-block h-2 w-2 animate-pulse rounded-full bg-amber-500" />
                    Answering on the author&apos;s shared key, this takes a while ({Math.round((now - (m.startedAt ?? now)) / 1000)}s). Add your own key in Settings for instant replies.
                  </p>
                )}
                {m.note && <p className="text-xs text-slate-500">{m.note}</p>}
                {m.hint && <p className="text-xs text-slate-500" data-testid="byok-hint">{BYOK_HINT}</p>}
                <p className="text-[11px] text-slate-400" data-testid="reply-source">worded by: {m.source}</p>
              </div>
            ))}
            <div ref={endRef} />
          </div>
          <div className="border-t border-slate-100 px-4 py-3">
            <div className="mb-2 flex flex-wrap gap-2">
              {(SUGGESTIONS[tenantId] ?? []).map((s) => (
                <button key={s} type="button" onClick={() => setInput(s)} className="rounded-full border border-slate-200 px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-50">
                  {s}
                </button>
              ))}
            </div>
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void send(input); }}>
              <input
                aria-label="Message the agent"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={`Message ${tenant.name}…`}
                className="flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-500"
              />
              <Button type="submit" disabled={busy || !input.trim()}>Send</Button>
            </form>
          </div>
        </Card>
      </section>

      <aside className="space-y-4">
        <Card data-testid="my-bookings">
          <CardHeader><CardTitle>My bookings · {tenant.name}</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            {mine.length === 0 ? (
              <p className="text-slate-500">No bookings yet for {tenant.name}.</p>
            ) : (
              <ul className="space-y-2">
                {mine.map((b) => (
                  <li key={b.id} className="rounded-md border border-slate-200 px-3 py-2">
                    <p className="font-medium">{b.service} · {b.staff} · {b.slot}</p>
                    <p className="text-xs text-slate-500">ref {b.id}</p>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-[11px] text-slate-400">Saved in a cookie in this browser for 7 days — only you see these.</p>
          </CardContent>
        </Card>

        <Card data-testid="tenant-knowledge">
          <CardHeader><CardTitle>What the agent knows · {tenant.name}</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div>
              <p className="text-xs font-semibold uppercase text-slate-500">Services</p>
              <ul>{tenant.services.map((s) => <li key={s.name}>{s.name} — ${s.price} · {s.durationMin} min</li>)}</ul>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase text-slate-500">Staff</p>
              <ul>{tenant.staff.map((s) => <li key={s.name}><b>{s.name}</b> <span className="text-slate-500">({s.services.join(', ')})</span></li>)}</ul>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase text-slate-500">FAQ</p>
              <ol className="list-decimal pl-5 text-slate-700">{tenant.faq.map((f) => <li key={f.q}>{f.q}</li>)}</ol>
            </div>
          </CardContent>
        </Card>
      </aside>
    </div>
  );
}
