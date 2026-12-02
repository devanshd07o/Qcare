import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';

if (import.meta.env.MODE === 'hospital' && location.pathname === '/' && !location.search && !location.hash) {
  history.replaceState(null, '', '/visits');
}
const connected = window.location.pathname.replace(/\/$/, '') === '/visits';
const App = React.lazy(() => connected ? import('./components/visits/VisitWorkspace') : import('./App'));

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <React.Suspense fallback={<p role="status" className="p-6">Opening QCare…</p>}><App /></React.Suspense>
  </React.StrictMode>
);
