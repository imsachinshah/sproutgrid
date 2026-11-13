import { createRoot } from 'react-dom/client';
import { App } from './App';
import { httpApi } from './api';
import { mockApi } from './mockApi';
import { appReady } from './journeys';
import './style.css';
void appReady();

// `vite --mode devvit` builds the Reddit client (talks to /api/*); every other mode uses the in-browser mock server.
const api = import.meta.env.MODE === 'devvit' ? httpApi : mockApi;
createRoot(document.getElementById('root')!).render(<App api={api} />);
