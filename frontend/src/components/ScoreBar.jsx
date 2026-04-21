import React from 'react';

export default function ScoreBar({ score = 0 }) {
  const pct = Math.min(100, score);
  const { bar, text } =
    pct >= 60 ? { bar: 'bg-green-500',  text: 'text-green-400' } :
    pct >= 35 ? { bar: 'bg-amber-400',  text: 'text-amber-400' } :
                { bar: 'bg-red-400',    text: 'text-red-400'   };

  return (
    <div className="flex items-center gap-2 min-w-[80px]">
      <div className="flex-1 bg-gray-800 rounded-full h-1.5">
        <div className={`${bar} h-1.5 rounded-full`} style={{ width: `${pct}%` }} />
      </div>
      <span className={`text-xs font-semibold w-6 text-right ${text}`}>{score}</span>
    </div>
  );
}
