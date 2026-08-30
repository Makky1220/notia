import type { PluginPack } from '../../src/renderer/src/plugins/types';
import { oneDark } from './one-dark';

export const themeOneDarkPack: PluginPack = {
  id: 'theme-one-dark',
  themes: [oneDark],
};
