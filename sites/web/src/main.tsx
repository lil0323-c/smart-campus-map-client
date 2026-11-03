import '@smart-campus-map/tokens/tokens.css';
import './styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { CampusProvider } from '@smart-campus-map/components';
import { App } from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CampusProvider>
      <App />
    </CampusProvider>
  </StrictMode>,
);
