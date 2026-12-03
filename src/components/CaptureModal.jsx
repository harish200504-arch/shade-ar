import { useEffect } from 'react';

export default function CaptureModal({ shot, onClose }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label="Your photo" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <span className="eyebrow">Your look</span>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <svg viewBox="0 0 24 24" width="18" height="18"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
          </button>
        </div>
        <img className="modal-photo" src={shot.url} alt="Your photo wearing virtual sunglasses" />
        <div className="panel-actions">
          <a className="btn btn-light" href={shot.url} download={shot.name}>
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
