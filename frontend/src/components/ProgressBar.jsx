import React from 'react';

export default function ProgressBar({ value = 0, max = 100, color = 'blue', showLabel = true }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;

  const bg = {
    blue:  'bg-blue-500',
    green: 'bg-green-500',
    red:   'bg-red-500',
  }[color] || 'bg-blue-500';

  return (
    <div className="w-full">
      {showLabel && (
        <div className="flex justify-between text-xs text-gray-500 mb-1.5">
          <span>{value} / {max}</span>
          <span className="font-medium">{pct}%</span>
        </div>
      )}
      <div className="w-full bg-gray-800 rounded-full h-1.5">
        <div
          className={`${bg} h-1.5 rounded-full transition-all duration-500`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
