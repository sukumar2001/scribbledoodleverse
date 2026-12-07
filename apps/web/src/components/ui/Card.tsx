import React from 'react';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'glass' | 'solid' | 'highlight';
}

export function Card({ variant = 'glass', className = '', children, ...rest }: CardProps) {
  const base =
    variant === 'solid'
      ? 'bg-surface-900 border border-white/10'
      : variant === 'highlight'
        ? 'glass-panel border-violet-500/40 shadow-glow'
        : 'glass-panel';

  return (
    <div className={`rounded-2xl shadow-xl ${base} ${className}`} {...rest}>
      {children}
    </div>
  );
}
