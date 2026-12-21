import { useMemo, type ReactNode } from 'react';
import { img, hideOnError } from './Illo';
import { STEP_ORDER } from '../game/progress';

/** The gift night. Month is 0-based: 11 = December. */
const GIFT_NIGHT = new Date(2026, 11, 31);
/** The sleigh sets off from the North Pole on 1 December. */
const JOURNEY_START = new Date(2026, 11, 1);
const DAY = 86_400_000;

/** Where Santa is heading: the house at the right-hand end of the trail. */
export const HOUSE_NAME = 'Stowe House';

function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** Whole sleeps from `now` until the gift night (negative once it has passed). */
export function sleepsUntilGiftNight(now: Date = new Date()) {
  return Math.round((GIFT_NIGHT.getTime() - startOfDay(now).getTime()) / DAY);
}

/** Days in the journey, 1 Dec → gift night. Kept for anyone wanting a date-based fraction. */
export const JOURNEY_DAYS = Math.round((GIFT_NIGHT.getTime() - JOURNEY_START.getTime()) / DAY);

function captionFor(sleeps: number) {
  if (sleeps > 1) return `${sleeps} sleeps until Santa reaches ${HOUSE_NAME}!`;
  if (sleeps === 1) return `One more sleep until Santa reaches ${HOUSE_NAME}!`;
  if (sleeps === 0) return `Tonight is the night. Santa is almost at ${HOUSE_NAME}!`;
  return `Santa has been to ${HOUSE_NAME}. Merry Christmas!`;
}

/**
 * Santa's journey, drawn inside the Trail: North Pole stamp (left) → the step dots → the house
 * (right), with the sleigh flying along the path. The sleigh's position follows the steps, not
 * the date: t = furthest reachable step / (steps - 1), so a fresh player sees it at the North Pole
 * and it hops forward each time a step is completed.
 */
export default function SantaTracker({
  furthest,
  arrived = false,
  now,
  children,
}: {
  /** Index into STEP_ORDER of the furthest step the player can reach. */
  furthest: number;
  /** The final step is done: park the sleigh at the house regardless of `furthest`. */
  arrived?: boolean;
  now?: Date;
  /** The step dots (the Trail's <ol>). */
  children: ReactNode;
}) {
  const last = STEP_ORDER.length - 1;
  const t = arrived ? 1 : Math.min(1, Math.max(0, furthest / last));
  const caption = useMemo(() => captionFor(sleepsUntilGiftNight(now)), [now]);
  const hops = Math.round(t * last);

  return (
    <div className="journey" style={{ ['--t' as string]: t }}>
      <div className="journey__row">
        <span className="journey__end journey__end--pole" title="The North Pole">
          <img src={img('hero-north-pole.png')} alt="" onError={hideOnError} />
        </span>

        <div className="journey__path">
          {children}
          <span
            className="journey__sleigh"
            role="img"
            aria-label={
              t >= 1
                ? `Santa's sleigh has reached ${HOUSE_NAME}`
                : `Santa's sleigh is ${hops} of ${last} hops from the North Pole to ${HOUSE_NAME}`
            }
          >
            <img src={img('tracker-sleigh.png')} alt="" onError={hideOnError} />
          </span>
        </div>

        <span className={`journey__end journey__end--house ${t >= 1 ? 'is-arrived' : ''}`} title={HOUSE_NAME}>
          <img src={img('tracker-stowe-house.png')} alt={HOUSE_NAME} onError={hideOnError} />
        </span>
      </div>
      <p className="journey__caption">{caption}</p>
    </div>
  );
}
