import { useEffect, useRef } from 'react';

/** Horizontal, scroll-snapping strip of sunglasses styles. */
export default function StyleCarousel({ items, activeId, onSelect }) {
  const listRef = useRef(null);

  // Keep the active card in view (useful on narrow phones)
  useEffect(() => {
    const el = listRef.current?.querySelector('[aria-pressed="true"]');
    el?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [activeId]);

  const step = (dir) => {
    const i = items.findIndex((g) => g.id === activeId);
    onSelect(items[(i + dir + items.length) % items.length].id);
  };

  return (
    <div className="carousel">
      <button className="carousel-arrow" onClick={() => step(-1)} aria-label="Previous style">
        ‹
      </button>
      <ul className="carousel-list" ref={listRef}>
        {items.map((g) => (
          <li key={g.id}>
            <button
              className={`style-card ${g.id === activeId ? 'is-active' : ''}`}
              aria-pressed={g.id === activeId}
              onClick={() => onSelect(g.id)}
            >
              <img src={g.thumb} alt="" draggable="false" />
              <span className="style-name">{g.name}</span>
              <span className="style-tag">{g.tagline}</span>
            </button>
          </li>
        ))}
      </ul>
      <button className="carousel-arrow" onClick={() => step(1)} aria-label="Next style">
        ›
      </button>
    </div>
  );
}
