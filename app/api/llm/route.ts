import { NextResponse } from 'next/server';

// Shared no-key fallback: proxies to the author's queued endpoint. The env var is read
// ONLY here, server-side. No token is sent — the gateway adds its own credential.
export const dynamic = 'force-dynamic';

const MAX_PROMPT = 3500;

export async function POST(req: Request) {
  const base = process.env.DEMO_LLM_URL;
  if (!base) return NextResponse.json({ status: 'off' });
  let prompt = '';
  try { prompt = String((await req.json()).prompt ?? ''); } catch { /* ignore */ }
  if (!prompt) return NextResponse.json({ status: 'error', error: 'Empty prompt' }, { status: 400 });
  try {
    const created = await fetch(base, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ prompt: prompt.slice(0, MAX_PROMPT), profile: 'simple' }),
      cache: 'no-store',
    });
    if (created.status === 429) return NextResponse.json({ status: 'rate_limited' });
    if (!created.ok) return NextResponse.json({ status: 'error', error: `Shared endpoint returned ${created.status}` });
    const { id } = (await created.json()) as { id?: string | number };
    if (id === undefined || id === null) return NextResponse.json({ status: 'error', error: 'No job id' });
    return NextResponse.json({ status: 'queued', id: String(id) });
  } catch {
    return NextResponse.json({ status: 'error', error: 'Shared endpoint unreachable' });
  }
}

export async function GET(req: Request) {
  const base = process.env.DEMO_LLM_URL;
  if (!base) return NextResponse.json({ status: 'off' });
  const id = new URL(req.url).searchParams.get('id') ?? '';
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) return NextResponse.json({ status: 'error', error: 'Bad job id' }, { status: 400 });
  try {
    const res = await fetch(`${base.replace(/\/$/, '')}/${id}`, { cache: 'no-store' });
    if (res.status === 429) return NextResponse.json({ status: 'running' });
    const job = (await res.json()) as { status?: string; response?: string; error?: string };
    if (job.status === 'running' || job.status === 'queued' || job.status === 'pending') return NextResponse.json({ status: 'running' });
    if (job.status === 'done') return NextResponse.json({ status: 'done', response: String(job.response ?? '') });
    return NextResponse.json({ status: 'error', error: job.error ?? `Job ${job.status ?? 'failed'}` });
  } catch {
    return NextResponse.json({ status: 'error', error: 'Shared endpoint unreachable' });
  }
}
