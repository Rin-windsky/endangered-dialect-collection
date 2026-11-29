type BrushMarkName = "seal" | "seal-saved" | "card" | "link";

const INK = "#5a5148";
const PAPER = "#f7f1e3";

export function BrushMark({ name, size = 16 }: { name: BrushMarkName; size?: number }) {
  if (name === "seal" || name === "seal-saved") {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" focusable="false">
        <rect x="1" y="1" width="14" height="14" rx="1" fill="#a44733" />
        {name === "seal" ? (
          <path
            d="M5.5 5.4C7 5.3 8.5 5.3 10.4 5.5c.1 1.5.1 3-.1 4.9-1.5.1-3.1 0-4.8-.1-.2-1.6-.2-3.3 0-4.9Z"
            fill="none"
            stroke={PAPER}
            strokeWidth="1"
            strokeLinejoin="round"
          />
        ) : (
          <path
            d="M4.9 8.3 6.9 10.2 11.2 5.7"
            fill="none"
            stroke={PAPER}
            strokeWidth="1.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </svg>
    );
  }

  const glyph =
    name === "card" ? (
      <>
        <path d="M2.8 11.9c1.8-3.5 3.2-4.6 4.7-2.3 1.5 2.3 2.7 2.6 4.1.4" />
        <path d="M3.4 13.4c3-.4 5.9-.4 9-.1" strokeOpacity=".5" strokeWidth="1.1" />
        <path d="M10.9 4.1c.5.5.9 1 1.2 1.6" strokeOpacity=".65" strokeWidth="1.7" />
      </>
    ) : (
      <>
        <path d="M5.6 4.3c2-.3 4-.3 6.1-.1.3 1.9.3 3.8.1 5.8" />
        <path d="M3.3 6.8c1.7-.3 3.4-.3 5.1-.1.3 2 .3 4 .1 6.1-1.8.3-3.6.2-5.3-.1-.3-2-.3-4 .1-5.9Z" />
        <path d="M4.4 7.9c1.1-.1 2.1-.1 3.1 0" strokeOpacity=".45" strokeWidth="1.8" />
      </>
    );

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke={INK}
      strokeWidth={1.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {glyph}
    </svg>
  );
}