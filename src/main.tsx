import React from 'react';
import ReactDOM from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import App from './App';
import './styles.css';
import './scheme-b.css';
import './scheme-b-final.css';
import './immersion-v16.css';
import './brand-v17.css';
import './brand-v18.css';
import './stats-v19.css';
performance.mark('ledger-js-ready');

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </React.StrictMode>,
);
