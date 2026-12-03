import { useEffect } from 'react';
import { sound } from '../audio/sound';

/** Preview of the generated FESTIVE VISION poster: download or retake. */
export default function CaptureModal({ shot, onClose }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label="Your festive poster" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <span className="eyebrow">Festive Vision</span>
            <h2 className="modal-title">{shot.url ? 'Your festive look' : 'One moment...'}</h2>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <svg viewBox="0 0 24 24" width="18" height="18"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
          </button>
        </div>
        {shot.url ? (
          <img className="modal-photo" src={shot.url} alt="Your LAWRENCE & MAYO Festive Vision poster" />
        ) : (
          <div className="modal-making">
            <div className="loader" />
            <p>Creating your poster...</p>
          </div>
        )}
        <div className="panel-actions">
          <a
            className={`btn btn-gold ${shot.url ? '' : 'is-disabled'}`}
            href={shot.url || undefined}
            download={shot.name}
            onClick={() => sound.tick()}
          >
            Download PNG
          </a>
          <button className="btn btn-ghost" onClick={onClose}>
            Retake
          </button>
        </div>
      </div>
    </div>
  );
}
