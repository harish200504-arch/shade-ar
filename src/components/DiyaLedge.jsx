import { ledgeDiyaSVG } from '../festive/diya';

const DIYA_SVG = ledgeDiyaSVG();

/** A quiet row of brass diyas the user taps to light (or blow out). */
export default function DiyaLedge({ lit, onToggle }) {
  const noneLit = !lit.some(Boolean);
  return (
    <div className="diya-ledge" onPointerDown={(e) => e.stopPropagation()}>
      {noneLit && <span className="diya-hint">Tap a diya to light it</span>}
      {lit.map((on, i) => (
        <button
          key={i}
          className={`diya ${on ? 'is-lit' : ''}`}
          style={{ '--d': `${i * 0.37}s` }}
          onClick={(e) => onToggle(i, e.currentTarget)}
          aria-label={on ? `Blow out diya ${i + 1}` : `Light diya ${i + 1}`}
          aria-pressed={on}
        >
          <span className="diya-glow" />
          <span className="diya-art" dangerouslySetInnerHTML={{ __html: DIYA_SVG }} />
        </button>
      ))}
    </div>
  );
}
