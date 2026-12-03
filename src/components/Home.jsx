import Logo from './Logo';
import HeroGlasses from './HeroGlasses';
import { GLASSES } from '../data/glasses';

export default function Home({ onStart }) {
  return (
    <div className="home">
      <header className="home-nav">
        <Logo />
        <span className="nav-note">Virtual Eyewear Try-On</span>
      </header>

      <main className="hero">
        <section className="hero-copy">
          <span className="eyebrow">Collection 01 · Augmented Reality</span>
          <h1>
            Find your
            <br />
            <em>perfect</em> shade.
          </h1>
          <p className="hero-sub">Experience eyewear in augmented reality.</p>
          <button className="btn btn-primary" onClick={onStart}>
            Start virtual try-on
            <span aria-hidden="true">→</span>
          </button>
          <p className="hero-fine">Runs in your browser. Your camera feed never leaves your device.</p>
        </section>
        <HeroGlasses />
      </main>

      <section className="lineup" aria-label="Styles">
        {GLASSES.map((g, i) => (
          <div className="lineup-item" key={g.id}>
            <span className="lineup-num">0{i + 1}</span>
            <img src={g.thumb} alt="" />
            <div>
              <strong>{g.name}</strong>
              <span>{g.finish}</span>
            </div>
          </div>
        ))}
      </section>

      <footer className="home-foot">
        <span>© SHADE AR</span>
        <span>Face tracking by MediaPipe · 3D by Three.js</span>
      </footer>
    </div>
  );
}
