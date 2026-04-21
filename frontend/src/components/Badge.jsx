import React from 'react';

const VARIANTS = {
  running:   'bg-blue-500/10 text-blue-400 border-blue-500/20',
  completed: 'bg-green-500/10 text-green-400 border-green-500/20',
  failed:    'bg-red-500/10 text-red-400 border-red-500/20',
  stopped:   'bg-gray-500/10 text-gray-400 border-gray-500/20',
  pending:   'bg-amber-500/10 text-amber-400 border-amber-500/20',
};

const DOTS = {
  running:   'bg-blue-400 animate-pulse',
  completed: 'bg-green-400',
  failed:    'bg-red-400',
  stopped:   'bg-gray-500',
  pending:   'bg-amber-400 animate-pulse',
};

export default function Badge({ status }) {
  const s = (status || 'pending').toLowerCase();
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${VARIANTS[s] || VARIANTS.pending}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${DOTS[s] || DOTS.pending}`} />
      {s.charAt(0).toUpperCase() + s.slice(1)}
    </span>
  );
}
