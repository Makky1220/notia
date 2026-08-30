import type { PluginPack } from '../../src/renderer/src/plugins/types';
import { defaultDark } from './default-dark';
import { defaultLight } from './default-light';
import { light } from './light';

export const themeDefaultsPack: PluginPack = {
  id: 'theme-defaults',
  themes: [defaultDark, defaultLight, light],
};
