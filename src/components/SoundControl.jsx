import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { sound } from '../audio/sound';

let snapshot = sound.getState();
const subscribe = (cb) =>
  sound.subscribe((s) => {
    snapshot = s;
    cb();
  });
const getSnapshot = () => snapshot;

const SpeakerIcon = ({ muted }) => (
  <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
    <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
    {muted ? (
      <path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    ) : (
      <path d="M16 8.5a5 5 0 010 7M18.5 6a8.5 8.5 0 010 12" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" />
    )}
  </svg>
);

/** One sound button: opens a small panel with sound on/off, volume and music. */
export default function SoundControl() {
  const s = useSyncExternalStore(subscribe, getSnapshot);
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const muted = s.muted || s.volume === 0;

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => {
      if (!wrapRef.current?.contains(e.target)) setOpen(false);
    };
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [open]);

  return (
    <div className="sound" ref={wrapRef}>
      <button
        className={`icon-btn ${open ? 'is-open' : ''}`}
        onClick={() => {
          sound.unlock();
          setOpen((o) => !o);
        }}
        aria-label="Sound settings"
        aria-expanded={open}
        title={muted ? 'Sound off' : 'Sound on'}
      >
        <SpeakerIcon muted={muted} />
      </button>
      {open && (
        <div className="sound-pop" role="dialog" aria-label="Sound settings">
          <button className={`toggle ${!s.muted ? 'is-on' : ''}`} onClick={() => sound.setMuted(!s.muted)} aria-pressed={!s.muted}>
            <span>Sound effects</span>
            <span className="toggle-track"><span className="toggle-knob" /></span>
          </button>
          <button className={`toggle ${s.music ? 'is-on' : ''}`} onClick={() => sound.setMusic(!s.music)} aria-pressed={s.music}>
            <span>Festive music</span>
            <span className="toggle-track"><span className="toggle-knob" /></span>
          </button>
          <label className="sound-row">
            <span>Volume</span>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={s.muted ? 0 : s.volume}
              onChange={(e) => sound.setVolume(parseFloat(e.target.value))}
              onPointerUp={() => sound.tick()}
              aria-label="Volume"
            />
          </label>
        </div>
      )}
    </div>
  );
}
