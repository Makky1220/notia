import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { applyFontSettings, getStoredFontSettings } from './lib/fonts';
import { applyPluginStyles, applyTheme, getStoredTheme } from './plugins';

applyPluginStyles();
applyTheme(getStoredTheme());
applyFontSettings(getStoredFontSettings());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
