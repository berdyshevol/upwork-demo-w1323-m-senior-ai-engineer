# Multi-Tenant AI Booking & Support Agent — Demo

## Live demo

https://upwork-demo-w1323-m-senior-ai-engin.vercel.app


A single-page Next.js (App Router) prototype of a multi-tenant AI front-desk agent. One agent serves two seeded
businesses, **Luma Hair Studio** (salon) and **Brightside Dental** (clinic). For each message it:

1. **Classifies intent server-side** (`booking` / `reschedule` / `support-question` / `other`) and shows it as a badge on the reply.
2. **Routes to a tool**: `book_appointment` / `reschedule_appointment` check the requested service, staff and slot against
   the active tenant's seed data. They either confirm or refuse with a reason and list real openings.
3. **Answers support questions only from the tenant's knowledge base** (services, prices, FAQ) and cites the FAQ entry it used.
   If a question isn't in that tenant's KB, the agent says so and doesn't guess.
4. **Persists confirmed bookings in an httpOnly cookie**, never in server memory, so they survive a refresh on serverless.
   The "My bookings" panel shows only the current tenant's bookings.

### LLM wording, with a deterministic core

The classification, tool calls and retrieval are deterministic, so the demo never breaks. An LLM only rewrites the grounded
draft reply:

- **Bring your own key** (`/settings`): Anthropic, OpenAI or Google through the Vercel AI SDK. The key stays in
  `localStorage.byok`, and calls go from the browser straight to the provider.
- **No key**: the server route `/api/llm` forwards the prompt to the author's shared, queued endpoint (`DEMO_LLM_URL`,
  set at deploy time, no token). It is slow, and the UI shows progress while it works. If that endpoint isn't configured,
  replies use seeded templates and a hint to add a key.

## Run locally

```bash
pnpm install
pnpm dev            # http://localhost:3000
pnpm build
```

## Tests

Playwright acceptance tests, one per PRD acceptance criterion, plus edge cases and the BYOK flow. They use a deterministic
`mock` provider and never call the shared endpoint.

```bash
pnpm exec playwright install --with-deps chromium
pnpm test           # set DEMO_TEST_PORT to use a port other than 3000
```
