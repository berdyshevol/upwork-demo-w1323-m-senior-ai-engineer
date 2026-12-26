import { cn } from '@/lib/cn';
import type { ButtonHTMLAttributes } from 'react';

const variants = {
  default: 'bg-slate-900 text-white hover:bg-slate-700',
  outline: 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50',
  ghost: 'text-slate-700 hover:bg-slate-100',
} as const;

export function Button({ variant = 'default', className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof variants }) {
  return (
    <button
      className={cn('inline-flex items-center justify-center rounded-md px-4 py-2 text-sm font-medium transition disabled:opacity-50', variants[variant], className)}
      {...p}
    />
  );
}
