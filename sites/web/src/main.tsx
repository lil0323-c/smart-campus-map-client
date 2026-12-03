import '@smart-campus-map/web-tokens/tokens.css';
import './styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { CampusProvider } from '@smart-campus-map/web-ui';
import { App } from './App';
import { FeedbackBridge } from './components/FeedbackBridge';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CampusProvider>
      <FeedbackBridge />
      <App />
    </CampusProvider>
  </StrictMode>,
);
