const FACES: [points: string, opacity: number][] = [
  ['51.7,5.93 84.18,24.55 51.7,23.36', 0.7],
  ['48.3,5.93 15.82,24.55 48.3,23.36', 0.5],
  ['11.36,28.11 46.99,26.81 24.39,65.92', 0.38],
  ['88.64,28.11 53.01,26.81 75.61,65.92', 0.56],
  ['10.7,36.64 10.7,71.36 21.78,68.77', 0.3],
  ['89.3,36.64 89.3,71.36 78.22,68.77', 0.46],
  ['13.59,74.17 40.52,89.61 23.45,71.88', 0.28],
  ['86.41,74.17 59.48,89.61 76.55,71.88', 0.38],
  ['50,94.55 28,71.7 72,71.7', 0.5],
  ['50,28.4 26.95,68.3 73.05,68.3', 1]
];

/** O dado aceso: um D20 com a face da frente iluminada. Fica na cor do texto em volta. */
export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="currentColor" aria-hidden="true" focusable="false">
      {FACES.map(([points, opacity]) => <polygon key={points} points={points} fillOpacity={opacity} />)}
    </svg>
  );
}
