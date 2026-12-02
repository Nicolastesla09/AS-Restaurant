import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { PublicKioskApp } from './components/Kiosk/PublicKioskApp.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PublicKioskApp />
  </StrictMode>
);
