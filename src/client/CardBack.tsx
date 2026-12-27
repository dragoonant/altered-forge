import React from 'react';

interface CardBackProps {
  className?: string;
  compact?: boolean;
  exhausted?: boolean;
}

/** Custom SVG Asgartha Compass-Rose Card Back (Rule 21 & Rule 30) */
export const CardBack: React.FC<CardBackProps> = ({ className = '', compact = false, exhausted = false }) => {
  return (
    <div className={`af-card-back ${compact ? 'af-card-back--compact' : ''} ${exhausted ? 'af-card-back--exhausted' : ''} ${className}`}>
      <svg viewBox="0 0 100 140" className="af-card-back-svg" aria-hidden="true">
        <defs>
          <linearGradient id="afBackBg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#352417" />
            <stop offset="50%" stopColor="#21160e" />
            <stop offset="100%" stopColor="#140d08" />
          </linearGradient>
          <linearGradient id="afBackBrass" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f2d48c" />
            <stop offset="100%" stopColor="#a8762c" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="96" height="136" rx="8" fill="url(#afBackBg)" stroke="url(#afBackBrass)" strokeWidth="2.5" />
        <rect x="8" y="8" width="84" height="124" rx="5" fill="none" stroke="#c99846" strokeWidth="1" opacity="0.55" />
        <circle cx="50" cy="70" r="28" fill="none" stroke="#5eead4" strokeWidth="1.2" opacity="0.5" />
        <circle cx="50" cy="70" r="20" fill="none" stroke="#c99846" strokeWidth="1" opacity="0.65" />
        <polygon points="50,36 55,64 82,70 55,76 50,104 45,76 18,70 45,64" fill="url(#afBackBrass)" opacity="0.9" />
        <polygon points="50,52 53,67 68,70 53,73 50,88 47,73 32,70 47,67" fill="#5eead4" opacity="0.7" transform="rotate(45 50 70)" />
        <circle cx="50" cy="70" r="4.5" fill="#1d140d" stroke="#f2d48c" strokeWidth="1.5" />
      </svg>
    </div>
  );
};
