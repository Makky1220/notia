import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import './styles/themes/default-dark.css';
import './styles/themes/default-light.css';
import './styles/themes/one-dark.css';
import './styles/themes/one-light.css';
import './styles/themes/kanagawa-wave.css';
import './styles/themes/kanagawa-wave-light.css';
import './styles/themes/kanagawa-dragon.css';
import './styles/themes/kanagawa-dragon-light.css';
import './styles/themes/kanagawa-lotus.css';
import './styles/themes/solarized-dark.css';
import './styles/themes/solarized-light.css';
import './styles/themes/nord.css';
import './styles/themes/nord-light.css';
import App from './App';
import { applyFontSettings, DEFAULT_FONT_SETTINGS } from './lib/fonts';
import { applyTheme } from './plugins';
import { getOsThemeId, observeOsTheme } from './lib/os-theme';

applyTheme(getOsThemeId());
observeOsTheme((themeId) => {
  applyTheme(themeId);
});
applyFontSettings(DEFAULT_FONT_SETTINGS);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
