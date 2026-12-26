import type { Metadata } from 'next';
import Link from 'next/link';
import './globals.css';

export const metadata: Metadata = {
  title: 'Multi-tenant AI booking & support agent — demo',
  description: 'One agent, two businesses: intent routing, booking tools with slot validation, and FAQ-grounded answers with citations.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
            <Link href="/" className="font-semibold">Tenant Agent <span className="text-slate-400">· booking &amp; support</span></Link>
            <nav className="flex gap-4 text-sm">
              <Link href="/" className="text-slate-600 hover:text-slate-900">Agent</Link>
              <Link href="/settings" className="text-slate-600 hover:text-slate-900">Settings (BYOK)</Link>
            </nav>
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
      </body>
    </html>
  );
}
