import Logo from './Logo';
import HeroGlasses from './HeroGlasses';
import StringLights from './StringLights';
import { GLASSES } from '../data/glasses';
import { sound } from '../audio/sound';

export default function Home({ onStart }) {
  const start = () => {
    sound.unlock();
    onStart();
  };

  return (
    <div className="home">
      <header className="home-nav">
        <Logo />
        <span className="nav-note">Diwali Edition</span>
        <StringLights />
      </header>

      <main className="hero">
        <section className="hero-copy">
          <span className="eyebrow">Festive Vision</span>
          <h1>
            Find your
            <br />
            <em>festive</em> look.
          </h1>
          <p className="hero-sub">
            This Diwali, light up your style with an interactive augmented reality eyewear experience.
          </p>
          <button className="btn btn-gold" onClick={start}>
            Start your festive experience
            <span aria-hidden="true">→</span>
          </button>
          <p className="hero-fine">Runs in your browser. Your camera feed never leaves your device.</p>
        </section>
        <div className="hero-art">
          <div className="hero-sparkles" aria-hidden="true">
            {Array.from({ length: 9 }, (_, i) => (
              <span key={i} style={{ '--i': i, left: `${8 + ((i * 37) % 84)}%`, top: `${10 + ((i * 53) % 76)}%` }} />
            ))}
          </div>
          <HeroGlasses />
        </div>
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
        <span>Light up your look. Celebrate your vision.</span>
        <span>© Lawrence &amp; Mayo · Festive Vision</span>
      </footer>
    </div>
  );
}
