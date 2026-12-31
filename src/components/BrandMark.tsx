/** Duas salas e um corredor: a menor planta possível. */
export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true" focusable="false">
      <path d="M2 2h14v8h10v16H12V16H8v-3H2z" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinejoin="miter" />
      <rect x="16.5" y="15.5" width="5" height="5" fill="var(--color-torch)" />
    </svg>
  );
}
