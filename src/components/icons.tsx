/**
 * UI icons from Lunicons (https://lunicons.app), the set this project's sponsor
 * ships. Pulled with the Lunicons MCP (outline style, 24px grid, 2px stroke) and
 * inlined as components so they take the surrounding text colour.
 */
type IconProps = { size?: number; className?: string | undefined };

const base = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

export function SearchIcon({ size = 14, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...base} className={className}>
      <circle cx="11" cy="11" r="7" />
      <path d="M8.1 10.22A3 3 0 0 1 10.22 8.1" />
      <path d="M16 16L20 20" />
    </svg>
  );
}

export function ListIcon({ size = 14, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...base} className={className}>
      <path d="M4 6h0" />
      <path d="M4 12h0" />
      <path d="M4 18h0" />
      <path d="M8 6H20" />
      <path d="M8 12H20" />
      <path d="M8 18H16" />
    </svg>
  );
}

export function GridIcon({ size = 14, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...base} className={className}>
      <rect x="3" y="3" width="7" height="7" rx="2" />
      <rect x="14" y="3" width="7" height="7" rx="2" />
      <rect x="3" y="14" width="7" height="7" rx="2" />
      <rect x="14" y="14" width="7" height="7" rx="2" />
    </svg>
  );
}
