import React from 'react';

export const Logo: React.FC<{ className?: string }> = React.memo(({ className = "h-11 md:h-12 w-[140px] md:w-[180px] flex-shrink-0" }) => {
  return (
    <svg 
      xmlns="http://www.w3.org/2000/svg" 
      viewBox="0 0 400 100" 
      className={className}
      width="180" 
      height="44"
      aria-label="pdfore logo"
    >
      <defs>
        <linearGradient id="logo-primary" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ef4444"/>
          <stop offset="100%" stopColor="#991b1b"/>
        </linearGradient>
        <linearGradient id="logo-gold" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fcd34d"/>
          <stop offset="100%" stopColor="#b45309"/>
        </linearGradient>
        <filter id="logo-shadow">
          <feDropShadow dx="0" dy="3" stdDeviation="5" floodColor="#000" floodOpacity="0.08"/>
        </filter>
      </defs>

      {/* Icon */}
      <g transform="translate(5, 5)" filter="url(#logo-shadow)">
        <circle cx="45" cy="45" r="45" fill="url(#logo-primary)"/>
        <circle cx="45" cy="45" r="39.5" fill="#fff"/>
        <rect x="25.5" y="19.5" width="5.5" height="36" rx="1.5" fill="url(#logo-primary)"/>
        <circle cx="42" cy="33.5" r="13" fill="url(#logo-primary)"/>
        <circle cx="42" cy="33.5" r="8" fill="#fff"/>
        <path d="M41 20.5 Q55 20.5 55 33.5 L55 27 Q55 20.5 47 20.5 Z" fill="url(#logo-gold)"/>
        <circle cx="46.5" cy="27" r="2" fill="url(#logo-gold)"/>
      </g>

      {/* Text */}
      <text x="110" y="58" fontFamily="'Inter','Segoe UI','Helvetica Neue',Arial,sans-serif" fontSize="52" fontWeight="900" fill="#18181b" letterSpacing="-2">pdf</text>
      <text x="196" y="58" fontFamily="'Inter','Segoe UI','Helvetica Neue',Arial,sans-serif" fontSize="52" fontWeight="900" fill="url(#logo-gold)" letterSpacing="-2">ore</text>

      <rect x="110" y="70" width="161.8" height="2" rx="1" fill="url(#logo-gold)" opacity="0.3"/>
    </svg>
  );
});
