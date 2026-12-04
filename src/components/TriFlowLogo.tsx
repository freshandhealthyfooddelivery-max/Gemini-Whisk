import React, { useId } from 'react';

export function TriFlowLogo({ className = 'w-8 h-8' }: { className?: string }) {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 120 120" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`tf-bg-${uid}`} x1="8" y1="6" x2="112" y2="114" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#13192B" />
          <stop offset="100%" stopColor="#070910" />
        </linearGradient>
        <linearGradient id={`tf-prism-${uid}`} x1="16" y1="14" x2="104" y2="106" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="48%" stopColor="#A855F7" />
          <stop offset="100%" stopColor="#2DD4BF" />
        </linearGradient>
        <linearGradient id={`tf-flow-${uid}`} x1="20" y1="88" x2="100" y2="74" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2DD4BF" />
          <stop offset="55%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#818CF8" />
        </linearGradient>
        <radialGradient id={`tf-glow-${uid}`} cx="50%" cy="45%" r="50%">
          <stop offset="0%" stopColor="#A855F7" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#070910" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Outer Luxury Squircle */}
      <rect x="4" y="4" width="112" height="112" rx="30" fill={`url(#tf-bg-${uid})`} stroke={`url(#tf-prism-${uid})`} strokeWidth="3.5" />
      <circle cx="60" cy="54" r="44" fill={`url(#tf-glow-${uid})`} />

      {/* Whisk Prism Frame */}
      <rect
        x="24"
        y="24"
        width="45"
        height="45"
        rx="13"
        stroke="#C084FC"
        strokeOpacity="0.78"
        strokeWidth="4"
        transform="rotate(-10 46.5 46.5)"
      />

      {/* Gemini 4-Point Star */}
      <path
        d="M66 18C67.4 40.5 71.8 45 94 46.5C71.8 48 67.4 52.5 66 75C64.6 52.5 60.2 48 38 46.5C60.2 45 64.6 40.5 66 18Z"
        fill={`url(#tf-prism-${uid})`}
      />
      <circle cx="66" cy="46.5" r="4.2" fill="#FFFFFF" fillOpacity="0.88" />

      {/* Flow Kinetic Wave */}
      <path
        d="M22 86C41 69 57 99 77 81C87 72 94 75 99 80"
        stroke={`url(#tf-flow-${uid})`}
        strokeWidth="6.5"
        strokeLinecap="round"
      />
      <circle cx="99" cy="80" r="3.5" fill="#2DD4BF" />
    </svg>
  );
}
