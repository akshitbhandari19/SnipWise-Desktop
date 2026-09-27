/**
 * The Snipwise brand mark.
 *
 * A small 4-spoke radial glyph (echoing the editorial spike-mark feel from
 * the design system) painted as inline SVG so it scales with text and stays
 * crisp at every size.
 */
export function BrandMark({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="currentColor"
      aria-hidden="true"
    >
      {/* 4 elongated diamonds radiating from the center */}
      <path d="M12 2c.6 3.1 1.9 4.4 5 5-3.1.6-4.4 1.9-5 5-.6-3.1-1.9-4.4-5-5 3.1-.6 4.4-1.9 5-5z" />
    </svg>
  );
}