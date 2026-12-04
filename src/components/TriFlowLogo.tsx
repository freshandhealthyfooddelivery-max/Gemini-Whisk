import React, { useId } from 'react';

export function TriFlowLogo({ className = 'w-8 h-8' }: { className?: string }) {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 120 120" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`tf-obs-${uid}`} x1="6" y1="6" x2="114" y2="114" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#12182B" />
          <stop offset="100%" stopColor="#06080E" />
        </linearGradient>
        <linearGradient id={`tf-core-${uid}`} x1="20" y1="20" x2="100" y2="100" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="50%" stopColor="#C084FC" />
          <stop offset="100%" stopColor="#2DD4BF" />
        </linearGradient>
        <radialGradient id={`tf-halo-${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.35" />
          <stop offset="55%" stopColor="#A855F7" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#06080E" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Luxury Obsidian Squircle + Subtle Prism Edge */}
      <rect
        x="4"
        y="4"
        width="112"
        height="112"
        rx="32"
        fill={`url(#tf-obs-${uid})`}
        stroke={`url(#tf-core-${uid})`}
        strokeWidth="3"
        strokeOpacity="0.82"
      />

      {/* Ambient Glow */}
      <circle cx="60" cy="60" r="46" fill={`url(#tf-halo-${uid})`} />

      {/* 3 Interlocking Orbital Triads (Gemini • Whisk • Flow) */}
      <ellipse
        cx="60"
        cy="60"
        rx="38"
        ry="17"
        stroke="#38BDF8"
        strokeWidth="4.2"
        strokeOpacity="0.92"
        transform="rotate(-35 60 60)"
      />
      <ellipse
        cx="60"
        cy="60"
        rx="38"
        ry="17"
        stroke="#C084FC"
        strokeWidth="4.2"
        strokeOpacity="0.88"
        transform="rotate(35 60 60)"
      />
      <ellipse
        cx="60"
        cy="60"
        rx="38"
        ry="17"
        stroke="#2DD4BF"
        strokeWidth="4.2"
        strokeOpacity="0.88"
        transform="rotate(90 60 60)"
      />

      {/* Luminous Crystal Prism Spark Core */}
      <path
        d="M60 35L66.5 53.5L85 60L66.5 66.5L60 85L53.5 66.5L35 60L53.5 53.5Z"
        fill={`url(#tf-core-${uid})`}
      />
      <circle cx="60" cy="60" r="5" fill="#FFFFFF" fillOpacity="0.95" />
    </svg>
  );
}
