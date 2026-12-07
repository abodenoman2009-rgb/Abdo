import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(<App />);

if ('serviceWorker' in navigator) {
  const register = () => {
    registerSW({
      immediate: true,
      onOfflineReady() {
        // Service worker cached core assets for offline playback & editing
      },
    });
  };
  if (document.readyState === 'complete') {
    window.setTimeout(register, 0);
  } else {
    window.addEventListener('load', register, { once: true });
  }
}
