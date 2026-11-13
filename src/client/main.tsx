import { createRoot } from 'react-dom/client';
import { App } from './App';
import { httpApi } from './api';
import { ErrorBoundary } from './ErrorBoundary';
import { appReady } from './journeys';
import './style.css';
void appReady();

// `vite --mode devvit` builds the Reddit client (talks to /api/*). Every other mode lazily loads the
// in-browser mock server, so none of the mock/server code ships in the Reddit bundle.
const root = createRoot(document.getElementById('root')!);
if (import.meta.env.MODE === 'devvit') root.render(<ErrorBoundary><App api={httpApi} /></ErrorBoundary>);
else void import('./mockApi').then(({ mockApi }) => root.render(<ErrorBoundary><App api={mockApi} /></ErrorBoundary>));
