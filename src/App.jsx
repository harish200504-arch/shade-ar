import { useState } from 'react';
import Home from './components/Home';
import TryOn from './components/TryOn';

export default function App() {
  const [view, setView] = useState('home');
  return view === 'home' ? <Home onStart={() => setView('tryon')} /> : <TryOn onExit={() => setView('home')} />;
}
