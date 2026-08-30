import type { PluginPack } from '../../src/renderer/src/plugins/types';
import { solarizedDark } from './solarized-dark';

export const themeSolarizedPack: PluginPack = {
  id: 'theme-solarized',
  themes: [solarizedDark],
};
