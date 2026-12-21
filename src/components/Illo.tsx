import { useState } from 'react';

/** Resolve a public asset under the Vite base (/santas-christmas-rescue/ on Pages). */
export const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`;
export const img = (name: string) => asset(`assets/img/${name}`);
/** For small inline art: keep the box, drop the broken-image glyph if the file is missing. */
export const hideOnError = (e: React.SyntheticEvent<HTMLImageElement>) => {
  e.currentTarget.style.visibility = 'hidden';
};

/**
 * A storybook illustration in a fixed-ratio frame. The frame holds its shape
 * even before the art file exists, so nothing below it jumps.
 */
export default function Illo({
  name,
  alt,
  className = '',
  ratio,
  eager = false,
}: {
  name: string;
  alt: string;
  className?: string;
  /** CSS aspect-ratio, e.g. "16 / 10". */
  ratio?: string;
  eager?: boolean;
}) {
  const [missing, setMissing] = useState(false);
  return (
    <figure
      className={`illo ${missing ? 'is-missing' : ''} ${className}`}
      style={ratio ? { aspectRatio: ratio } : undefined}
    >
      <img
        src={img(name)}
        alt={alt}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        onError={() => setMissing(true)}
      />
    </figure>
  );
}
