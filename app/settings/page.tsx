'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { BYOK_KEY, PROVIDERS, loadByok, type Provider } from '@/lib/byok';

export default function SettingsPage() {
  const [provider, setProvider] = useState<Provider>('anthropic');
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState(PROVIDERS[0].models[0]);
  const [status, setStatus] = useState('');

  useEffect(() => {
    const saved = loadByok();
    if (saved && saved.provider !== 'mock') {
      setProvider(saved.provider);
      setApiKey(saved.apiKey);
      setModel(saved.model);
    }
  }, []);

  const p = PROVIDERS.find((x) => x.id === provider)!;

  return (
    <Card className="mx-auto max-w-lg">
      <CardHeader><CardTitle>Bring your own key</CardTitle></CardHeader>
      <CardContent className="space-y-4 text-sm">
        <p className="text-slate-600">
          Your key stays in this browser&apos;s localStorage and calls go straight from your browser to the provider — never through this
          demo&apos;s server. Without a key the agent still classifies, books and answers from seed data, and wording goes through the
          author&apos;s shared key, which is slow (it queues).
        </p>
        <label className="block">
          <span className="mb-1 block font-medium">Provider</span>
          <select
            aria-label="Provider"
            value={p.label}
            onChange={(e) => {
              const next = PROVIDERS.find((x) => x.label === e.target.value)!;
              setProvider(next.id);
              setModel(next.models[0]);
            }}
            className="w-full rounded-md border border-slate-300 px-3 py-2"
          >
            {PROVIDERS.map((x) => <option key={x.id} value={x.label}>{x.label}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block font-medium">{p.label} API key</span>
          <input
            type="password"
            aria-label={`${p.label} API key`}
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            autoComplete="off"
            className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono"
          />
        </label>
        <label className="block">
          <span className="mb-1 block font-medium">Model</span>
          <select aria-label="Model" value={model} onChange={(e) => setModel(e.target.value)} className="w-full rounded-md border border-slate-300 px-3 py-2">
            {p.models.map((m, i) => <option key={m} value={m}>{m}{i === 0 ? ' (default)' : ''}</option>)}
          </select>
        </label>
        <div className="flex gap-2">
          <Button
            onClick={() => {
              if (!apiKey.trim()) return setStatus('Paste a key first.');
              localStorage.setItem(BYOK_KEY, JSON.stringify({ provider, apiKey: apiKey.trim(), model }));
              setStatus(`Saved — the agent now uses your ${p.label} key (${model}).`);
            }}
          >Save</Button>
          <Button
            variant="outline"
            onClick={() => { localStorage.removeItem(BYOK_KEY); setApiKey(''); setStatus('Cleared — back to the shared fallback.'); }}
          >Clear</Button>
        </div>
        {status && <p className="text-slate-600" role="status">{status}</p>}
      </CardContent>
    </Card>
  );
}
