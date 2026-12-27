import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

async function boot() {
  if (import.meta.env.VITE_STATIC_MODE === 'true') {
    const { installStaticFetchAdapter } = await import('./static/staticApi.ts');
    installStaticFetchAdapter();
  }
  createRoot(document.getElementById('root')!).render(<App />);
}

void boot();
