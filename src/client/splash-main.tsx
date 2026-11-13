import { createRoot } from 'react-dom/client';
import { httpApi } from './api';
import { mockApi } from './mockApi';
import { Splash } from './Splash';
import './style.css';

document.documentElement.classList.add('splash');
const api = import.meta.env.MODE === 'devvit' ? httpApi : mockApi;
createRoot(document.getElementById('root')!).render(<Splash api={api} />);
