import { useMemo } from 'react';
import { img } from './Illo';

/** The gift night. Month is 0-based: 11 = December. */
const GIFT_NIGHT = new Date(2026, 11, 31);
/** The sleigh sets off from the North Pole on 1 December. */
const JOURNEY_START = new Date(2026, 11, 1);
const DAY = 86_400_000;

/**
 * The route drawn on tracker-santa.png, as % of the image box:
 * North Pole (top-left) → over the hills → home (bottom-right).
 */
const ROUTE: [number, number][] = [
  [14, 22],
  [34, 30],
  [50, 48],
  [68, 56],
  [84, 74],
];

function pointAlong(t: number): [number, number] {
  const segs = ROUTE.length - 1;
  const pos = Math.min(segs, Math.max(0, t * segs));
  const i = Math.min(segs - 1, Math.floor(pos));
  const f = pos - i;
  const [ax, ay] = ROUTE[i];
  const [bx, by] = ROUTE[i + 1];
  return [ax + (bx - ax) * f, ay + (by - ay) * f];
}

function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export default function SantaTracker({ now = new Date() }: { now?: Date }) {
  const { sleeps, x, y, t } = useMemo(() => {
    const today = startOfDay(now);
    const sleeps = Math.round((GIFT_NIGHT.getTime() - today.getTime()) / DAY);
    const total = Math.round((GIFT_NIGHT.getTime() - JOURNEY_START.getTime()) / DAY);
    const t = Math.min(1, Math.max(0, 1 - sleeps / total));
    const [x, y] = pointAlong(t);
    return { sleeps, x, y, t };
  }, [now]);

  const caption =
    sleeps > 1
      ? `${sleeps} sleeps until Santa reaches your house.`
      : sleeps === 1
        ? 'One more sleep until Santa reaches your house!'
        : sleeps === 0
          ? 'Tonight is the night. Santa is almost here!'
          : 'Santa has been. Merry Christmas!';

  return (
    <figure className="tracker">
      <div className="tracker__map" style={{ backgroundImage: `url(${img('tracker-santa.png')})` }}>
        <span
          className="tracker__marker"
          style={{ ['--x' as string]: `${x}%`, ['--y' as string]: `${y}%` }}
          role="img"
          aria-label={`Santa is ${Math.round(t * 100)}% of the way to your house`}
        />
      </div>
      <figcaption className="tracker__caption">
        <strong>Santa tracker</strong>
        <span>{caption}</span>
      </figcaption>
    </figure>
  );
}
