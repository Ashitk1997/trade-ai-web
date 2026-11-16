type NexusAnimatedLogoProps = {
  size?: number;
  className?: string;
  title?: string;
};

/** Trade Nexus mark — trend stroke + orbit ring (used in global API loader). */
export function NexusAnimatedLogo({ size = 40, className = '', title = 'Trade Nexus AI' }: NexusAnimatedLogoProps) {
  return (
    <svg
      className={`nexus-logo ${className}`.trim()}
      width={size}
      height={size}
      viewBox="0 0 48 48"
      role="img"
      aria-label={title}
    >
      <defs>
        <linearGradient id="nexusLogoMint" x1="8" y1="8" x2="40" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#8de4bd" />
          <stop offset="100%" stopColor="#78d7ae" />
        </linearGradient>
        <filter id="nexusLogoGlow" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="1.4" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <rect
        className="nexus-logo__frame"
        x="4"
        y="4"
        width="40"
        height="40"
        rx="10"
        fill="#1a2821"
        stroke="url(#nexusLogoMint)"
        strokeWidth="1.5"
      />
      <g className="nexus-logo__orbit" style={{ transformOrigin: '24px 24px' }}>
        <circle cx="24" cy="24" r="15" fill="none" stroke="#78d7ae" strokeOpacity="0.22" strokeWidth="1" strokeDasharray="5 8" />
      </g>
      <path
        className="nexus-logo__trend"
        d="M12 31.5 L18.5 25.5 L24 28.5 L31.5 17.5 L36.5 20.5"
        fill="none"
        stroke="url(#nexusLogoMint)"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        filter="url(#nexusLogoGlow)"
      />
      <circle className="nexus-logo__node" cx="31.5" cy="17.5" r="2.6" fill="#78d7ae" />
      <rect className="nexus-logo__bar nexus-logo__bar--1" x="14" y="22" width="3" height="9" rx="1.2" fill="#526b59" />
      <rect className="nexus-logo__bar nexus-logo__bar--2" x="19" y="19" width="3" height="12" rx="1.2" fill="#6a8f7a" />
      <rect className="nexus-logo__bar nexus-logo__bar--3" x="24" y="21" width="3" height="10" rx="1.2" fill="#78d7ae" />
    </svg>
  );
}