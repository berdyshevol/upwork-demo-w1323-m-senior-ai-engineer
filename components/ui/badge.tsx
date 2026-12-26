import { cn } from '@/lib/cn';
import type { HTMLAttributes } from 'react';

const variants = {
  default: 'bg-slate-900 text-white border-transparent',
  outline: 'border-slate-300 text-slate-700',
  booking: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  reschedule: 'bg-amber-100 text-amber-800 border-amber-200',
  'support-question': 'bg-sky-100 text-sky-800 border-sky-200',
  other: 'bg-slate-100 text-slate-700 border-slate-200',
} as const;

export function Badge({ variant = 'default', className, ...p }: HTMLAttributes<HTMLSpanElement> & { variant?: keyof typeof variants }) {
  return <span className={cn('inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold', variants[variant], className)} {...p} />;
}
