/** @module workpdf/main */
import {createRoot} from 'react-dom/client';
import '@mentalok.io/app-sdk/theme.css';
import './style.css';
import {App} from './App.js';
createRoot(document.getElementById('root')!).render(<App/>);
