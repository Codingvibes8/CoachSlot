import type { CSSProperties } from "react";

const STAR_COUNT = 52;

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const stars = (() => {
  const random = mulberry32(20261214);
  return Array.from({ length: STAR_COUNT }, (_, index) => {
    const sparkle = index % 7 === 0;
    return {
      sparkle,
      lime: sparkle && index % 14 === 0,
      glow: !sparkle && index % 6 === 0,
      left: random() * 100,
      top: random() * 100,
      size: sparkle ? 5 + random() * 4 : 1 + random() * 1.6,
      opacity: sparkle ? 0.36 + random() * 0.2 : 0.16 + random() * 0.3,
      twinkle: 5 + random() * 7,
      float: 8 + random() * 7,
      delay: -random() * 12,
    };
  });
})();

function StarSet() {
  return (
    <div className="absolute inset-y-0 left-0 w-1/2">
      {stars.map((star, index) => (
        <span
          key={index}
          className={`starfield-star${star.sparkle ? " starfield-sparkle" : ""}${star.lime ? " starfield-lime" : ""}${star.glow ? " starfield-glow" : ""}`}
          style={
            {
              left: `${star.left}%`,
              top: `${star.top}%`,
              width: star.size,
              height: star.size,
              "--star-opacity": star.opacity,
              "--star-twinkle": `${star.twinkle}s`,
              "--star-float": `${star.float}s`,
              "--star-delay": `${star.delay}s`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

export function HeroStarfield() {
  return (
    <div aria-hidden className="starfield pointer-events-none absolute inset-0">
      <div className="starfield-track">
        <StarSet />
        <StarSet />
      </div>
    </div>
  );
}
