/**
 * iYTDB's own two-tone icon set (24px grid): a solid "ink" layer in the current
 * colour and a translucent "duo" layer behind it (see .duo in styles.css).
 */
import type { ReactNode, SVGProps } from "react";

const base: SVGProps<SVGSVGElement> = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.9,
  strokeLinecap: "square",
  strokeLinejoin: "miter",
  "aria-hidden": true,
};

const Icon = ({ children, size }: { children: ReactNode; size?: number }) => (
  <svg {...base} {...(size ? { width: size, height: size } : {})} className="icon">
    {children}
  </svg>
);

/** Overview: a stepped bar chart on a baseline. */
export const HomeIcon = () => (
  <Icon>
    <rect className="duo" x="4" y="11" width="4" height="9" stroke="none" />
    <rect className="duo" x="10" y="5" width="4" height="15" stroke="none" />
    <rect className="duo" x="16" y="14" width="4" height="6" stroke="none" />
    <path d="M3 20.5h18M6 11v9M12 5v15M18 14v6" />
  </Icon>
);

/** Continue: a play symbol inside an unfinished progress ring. */
export const PlayIcon = () => (
  <Icon>
    <path d="M12 3a9 9 0 1 1-8.5 6" />
    <path className="duo-stroke" d="M3.5 9A9 9 0 0 1 12 3" />
    <path d="M10 8.5v7l5.5-3.5z" fill="currentColor" stroke="none" />
  </Icon>
);

/** Creators: a profile card with a play badge. */
export const UsersIcon = () => (
  <Icon>
    <rect className="duo" x="3" y="4" width="13" height="16" stroke="none" />
    <path d="M3 4h13v16H3z" />
    <circle cx="9.5" cy="10" r="2.5" />
    <path d="M5.5 17c.6-2 2.1-3 4-3s3.4 1 4 3" />
    <path d="M18 9l4 3-4 3z" fill="currentColor" stroke="none" />
  </Icon>
);

/** History: a clock that winds back. */
export const ClockIcon = () => (
  <Icon>
    <circle className="duo" cx="12.5" cy="12" r="8" stroke="none" />
    <path d="M4.6 9.5A8 8 0 1 1 4.5 14" />
    <path d="M2.5 6.5l2.2 3.2 3.3-2.1" />
    <path d="M12.5 7.5V12l3 2" />
  </Icon>
);

/** Diary: a notebook with spiral rings and a bookmark ribbon. */
export const BookIcon = () => (
  <Icon>
    <rect className="duo" x="6" y="3" width="14" height="18" stroke="none" />
    <path d="M6 3h14v18H6z" />
    <path d="M3.5 7h4M3.5 12h4M3.5 17h4" />
    <path d="M13 3v7l2-1.5 2 1.5V3" fill="currentColor" />
  </Icon>
);

/** Settings: three sliders. */
export const GearIcon = () => (
  <Icon>
    <path d="M3 6h18M3 12h18M3 18h18" className="duo-stroke" />
    <rect x="13" y="3.5" width="4" height="5" fill="currentColor" stroke="none" />
    <rect x="5" y="9.5" width="4" height="5" fill="currentColor" stroke="none" />
    <rect x="15" y="15.5" width="4" height="5" fill="currentColor" stroke="none" />
  </Icon>
);

export const HeartIcon = ({ filled = false }: { filled?: boolean }) => (
  <Icon size={16}>
    <path d="M12 20s-7.5-4.6-9-9.2C2 7.6 4.2 5 7 5c2 0 3.6 1.2 5 3 1.4-1.8 3-3 5-3 2.8 0 5 2.6 4 5.8-1.5 4.6-9 9.2-9 9.2z" fill={filled ? "currentColor" : "none"} strokeLinejoin="round" />
  </Icon>
);

/** Rewatch: a loop with one arrowhead. */
export const RepeatIcon = () => (
  <Icon size={14}>
    <path d="M20 12a8 8 0 1 1-2.3-5.7" />
    <path d="M20 3.5V8h-4.5" />
  </Icon>
);

/** Note: a page with a folded corner. */
export const NoteIcon = () => (
  <Icon size={16}>
    <path d="M5 3h10l4 4v14H5z" />
    <path className="duo" d="M15 3v4h4" fill="currentColor" />
    <path d="M8.5 12h7M8.5 16h5" />
  </Icon>
);

/** Lists: stacked cards with a bookmark corner. */
export const ListIcon = () => (
  <Icon>
    <rect className="duo" x="6" y="3" width="15" height="13" stroke="none" />
    <path d="M6 3h15v13H6z" />
    <path d="M3 7v14h14" />
    <path d="M10 8h7M10 11.5h5" />
  </Icon>
);
