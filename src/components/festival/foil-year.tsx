// The year as gold foil number balloons: SVG strokes stacked in depth, so
// they have real sides when they turn. Digits that change ("2026" → "2027")
// carry the new digit on their back and spin round to it.

import styles from './festival.module.css';

const DIGITS: Record<string, string> = {
  '0': 'M50 20C28 20 22 44 22 70s6 50 28 50 28-24 28-50-6-50-28-50Z',
  '1': 'M30 40 54 20V120',
  '2': 'M22 46A28 28 0 1 1 72 64L24 120H79',
  '3': 'M24 26A27 24 0 1 1 48 68A28 26 0 1 1 22 104',
  '4': 'M62 120V20L20 88H80',
  '5': 'M76 20H32L27 64A29 29 0 1 1 24 108',
  '6': 'M70 21C40 34 22 62 22 92A28 28 0 1 0 78 92A28 28 0 0 0 24 82',
  '7': 'M22 21H78L42 120',
  '8': 'M50 68A24 24 0 1 1 50.1 68A27 26 0 1 1 50 68',
  '9': 'M30 119C60 106 78 78 78 48A28 28 0 1 0 22 48A28 28 0 0 0 76 58',
};
const SIDES = [1, 2, 3, 4, 5];

function Foil({ digit }: { digit: string }) {
  const d = DIGITS[digit];
  return (
    <>
      {SIDES.map((i) => (
        <svg key={i} viewBox="0 0 100 140" className={styles.foil} style={{ transform: `translateZ(${i * -5}px)` }}>
          <path d={d} stroke={i === 5 ? '#7a4a05' : '#a9690c'} strokeWidth={30} />
        </svg>
      ))}
      <svg viewBox="0 0 100 140" className={styles.foil}>
        <path d={d} stroke="#c98a16" strokeWidth={30} />
        <path d={d} stroke="#f2b632" strokeWidth={25} />
        <path d={d} stroke="#ffd867" strokeWidth={15} transform="translate(-1.5 -1.5)" />
        <path d={d} stroke="#fff6d8" strokeWidth={4} strokeDasharray="34 18 9 40" transform="translate(-5 -5)" />
      </svg>
    </>
  );
}

export function FoilYear({ from, to, turned, className = '' }: { from: number; to: number; turned: boolean; className?: string }) {
  const before = String(from);
  return (
    <div className={`${styles.year} ${className}`} aria-hidden>
      {[...String(to)].map((digit, i) => (
        <div key={i} className={styles.digit} style={{ '--i': i } as React.CSSProperties}>
          <div className={`${styles.flip} ${turned && digit !== before[i] ? styles.turned : ''}`}>
            <div className={styles.face}>
              <Foil digit={before[i] ?? digit} />
            </div>
            {digit !== before[i] && (
              <div className={`${styles.face} ${styles.back}`}>
                <Foil digit={digit} />
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
