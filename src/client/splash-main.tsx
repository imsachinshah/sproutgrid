import { createRoot } from 'react-dom/client';
import { httpApi } from './api';
import { ErrorBoundary } from './ErrorBoundary';
import { Splash } from './Splash';
import { appReady } from './journeys';
import './splash.css';
void appReady();

document.documentElement.classList.add('splash');
const root = createRoot(document.getElementById('root')!);
if (import.meta.env.MODE === 'devvit') root.render(<ErrorBoundary className="splash"><Splash api={httpApi} /></ErrorBoundary>);
else void import('./mockApi').then(({ mockApi }) => root.render(<ErrorBoundary className="splash"><Splash api={mockApi} /></ErrorBoundary>));
