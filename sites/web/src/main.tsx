import '@smart-campus-map/web-tokens/tokens.css';
import './styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { CampusProvider } from '@smart-campus-map/web-ui';
import { App } from './App';
import { FeedbackBridge } from './components/feedback-bridge';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CampusProvider>
      <BrowserRouter>
        <FeedbackBridge />
        <App />
      </BrowserRouter>
    </CampusProvider>
  </StrictMode>,
);
