export function GoldMeshMicIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      className={className}
      aria-hidden="true"
      fill="none"
    >
      <defs>
        <linearGradient id="goldCapsuleGrad" x1="6" y1="3" x2="26" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fde047" />
          <stop offset="45%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#92400e" />
        </linearGradient>
        <pattern id="micMeshDots" width="3.2" height="3.2" patternUnits="userSpaceOnUse">
          <circle cx="1.6" cy="1.6" r="0.85" fill="#111827" fillOpacity="0.88" />
        </pattern>
        <linearGradient id="goldStandGrad" x1="10" y1="22" x2="22" y2="29" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fbbf24" />
          <stop offset="100%" stopColor="#78350f" />
        </linearGradient>
      </defs>

      <rect
        x="10.5"
        y="3.5"
        width="11"
        height="15.5"
        rx="5.5"
        fill="url(#goldCapsuleGrad)"
        stroke="#111827"
        strokeWidth="1.5"
      />
      <rect
        x="11.3"
        y="4.3"
        width="9.4"
        height="13.9"
        rx="4.7"
        fill="url(#micMeshDots)"
      />
      <path
        d="M13.5 6.8C14.1 6.1 15 5.8 16 5.8"
        stroke="#fef9c3"
        strokeWidth="1.3"
        strokeLinecap="round"
        opacity="0.8"
      />
      <path
        d="M7.5 14.5C7.5 19.2 11.3 22.8 16 22.8C20.7 22.8 24.5 19.2 24.5 14.5"
        stroke="url(#goldStandGrad)"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M16 22.8V27.5M11.5 27.5H20.5"
        stroke="url(#goldStandGrad)"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="16" cy="27.5" r="1.2" fill="#111827" />
    </svg>
  );
}