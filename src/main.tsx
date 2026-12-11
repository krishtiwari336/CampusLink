import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  registerSW({
    immediate: true,
    onRegisterError() {
      // Fail gracefully without noisy console errors in restricted preview sandboxes
    },
  });
}

createRoot(document.getElementById('root')!).render(<App />);
