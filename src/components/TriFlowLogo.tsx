import React, { useId } from 'react';

export function TriFlowLogo({ className = 'w-8 h-8' }: { className?: string }) {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 120 120" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`tf-main-${uid}`} x1="12" y1="12" x2="108" y2="108" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#4285F4" />
          <stop offset="50%" stopColor="#A855F7" />
          <stop offset="100%" stopColor="#00D2B8" />
        </linearGradient>
        <linearGradient id={`tf-wave-${uid}`} x1="20" y1="88" x2="100" y2="70" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#00D2B8" />
          <stop offset="100%" stopColor="#4285F4" />
        </linearGradient>
      </defs>
      <rect x="6" y="6" width="108" height="108" rx="28" fill="#0E111A" stroke={`url(#tf-main-${uid})`} strokeWidth="4" />
      <rect x="24" y="24" width="44" height="44" rx="12" stroke="#A855F7" strokeOpacity="0.85" strokeWidth="4.5" transform="rotate(-8 46 46)" />
      <path
        d="M64 20C65.2 41 69 44.8 90 46C69 47.2 65.2 51 64 72C62.8 51 59 47.2 38 46C59 44.8 62.8 41 64 20Z"
        fill={`url(#tf-main-${uid})`}
      />
      <path
        d="M22 86C42 70 58 100 78 82C87 74 94 76 99 81"
        stroke={`url(#tf-wave-${uid})`}
        strokeWidth="6.5"
        strokeLinecap="round"
      />
    </svg>
  );
          }
