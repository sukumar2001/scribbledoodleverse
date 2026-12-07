import React from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { Button } from './Button';

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-12 text-slate-300">
      <Loader2 className="w-8 h-8 animate-spin text-cyan-400" />
      {label && <p className="text-sm font-medium">{label}</p>}
    </div>
  );
}

export function Badge({
  children,
  tone = 'purple',
}: {
  children: React.ReactNode;
  tone?: 'purple' | 'cyan' | 'emerald' | 'amber' | 'rose' | 'slate';
}) {
  const tones = {
    purple: 'bg-violet-500/20 text-violet-200 border-violet-400/30',
    cyan: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/30',
    emerald: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/30',
    amber: 'bg-amber-500/20 text-amber-200 border-amber-400/30',
    rose: 'bg-rose-500/20 text-rose-200 border-rose-400/30',
    slate: 'bg-white/10 text-slate-200 border-white/15',
  };

  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${tones[tone]}`}>
      {children}
    </span>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-6 rounded-2xl border border-dashed border-white/15 bg-surface-950/40">
      <div className="w-12 h-12 rounded-2xl bg-violet-500/15 text-violet-300 flex items-center justify-center mb-4">
        {icon}
      </div>
      <h3 className="font-display text-lg font-bold text-white">{title}</h3>
      <p className="text-sm text-slate-400 mt-1 max-w-md">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-10 px-6 rounded-2xl border border-rose-500/30 bg-rose-950/20">
      <AlertTriangle className="w-10 h-10 text-rose-400 mb-3" />
      <h3 className="font-display text-lg font-bold text-white">Something went wrong</h3>
      <p className="text-sm text-rose-200/80 mt-1 max-w-md">{message}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" className="mt-4" onClick={onRetry}>
          Try Again
        </Button>
      )}
    </div>
  );
}
