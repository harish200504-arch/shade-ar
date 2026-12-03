import { createRoot } from 'react-dom/client';
import App from './App';
import './styles/global.css';

// StrictMode is intentionally not used: it mounts effects twice in development,
// which would open the camera and load the MediaPipe model twice.
createRoot(document.getElementById('root')).render(<App />);
