import type { CSSProperties } from "react";

/**
 * Swalamban Physical Academy mark: olive-green tile, gold star, khaki chevrons
 * (Indian Army colours). Original artwork; it deliberately does not copy any
 * official crest or national emblem.
 */
export default function BrandLogo({
  size = 40,
  className = "",
  title = "Swalamban Physical Academy",
}: {
  size?: number;
  className?: string;
  title?: string;
}) {
  const style: CSSProperties = { width: size, height: size };
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      style={style}
      className={`shrink-0 drop-shadow-md ${className}`}
      role="img"
      aria-label={title}
    >
      <title>{title}</title>
      <defs>
        <linearGradient id="brandBg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#6B7A2F" />
          <stop offset="0.55" stopColor="#4B5320" />
          <stop offset="1" stopColor="#2F3615" />
        </linearGradient>
        <linearGradient id="brandGold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#F3D36B" />
          <stop offset="1" stopColor="#C99A1E" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill="url(#brandBg)" />
      <rect x="3.5" y="3.5" width="57" height="57" rx="12" fill="none" stroke="#D4AF37" strokeOpacity="0.85" strokeWidth="1.4" />
      <polygon points="32.00,12.50 34.59,19.44 41.99,19.76 36.18,24.36 38.17,31.49 32.00,27.40 25.83,31.49 27.82,24.36 22.01,19.76 29.41,19.44" fill="url(#brandGold)" />
      <path d="M17 37 L32 46 L47 37" fill="none" stroke="#D8CBA0" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M17 46 L32 55 L47 46" fill="none" stroke="#C3B091" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
