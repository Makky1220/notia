import type { PluginPack } from '../types';
import { defaultDark } from './default-dark';
import { defaultLight } from './default-light';

export const themeDefaultsPack: PluginPack = {
  id: 'theme-defaults',
  themes: [defaultDark, defaultLight],
};
