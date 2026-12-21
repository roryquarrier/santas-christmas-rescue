/** Which of the 9 pip slots (3×3, reading order) are lit for each face. */
const PIPS: Record<number, number[]> = {
  1: [4],
  2: [2, 6],
  3: [2, 4, 6],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

/** A CSS die: a rounded square with a 3×3 grid of pips. `value` null = waiting face. */
export default function Dice({ value, rolling }: { value: number | null; rolling: boolean }) {
  const lit = value ? PIPS[value] : [];
  return (
    <span
      className={`dice ${rolling ? 'is-rolling' : ''} ${value ? '' : 'is-blank'}`}
      data-face={value ?? 0}
      aria-hidden="true"
    >
      {Array.from({ length: 9 }, (_, i) => (
        <span key={i} className={`dice__pip ${lit.includes(i) ? 'is-on' : ''}`} />
      ))}
    </span>
  );
}
