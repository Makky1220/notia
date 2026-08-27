import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { applyFontSettings, DEFAULT_FONT_SETTINGS } from './lib/fonts';
import { applyPluginStyles, applyTheme, DEFAULT_THEME_ID } from './plugins';
import { tauriApi } from './lib/tauri-api';

// Assign Tauri API to window.api for compatibility with existing code
(window as any).api = tauriApi;

applyPluginStyles();
applyTheme(DEFAULT_THEME_ID);
applyFontSettings(DEFAULT_FONT_SETTINGS);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
