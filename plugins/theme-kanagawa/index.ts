import type { PluginPack } from '../src/plugins/types';
import { kanagawaWave } from './kanagawa-wave';
import { kanagawaDragon } from './kanagawa-dragon';
import { kanagawaLotus } from './kanagawa-lotus';

export const themeKanagawaPack: PluginPack = {
  id: 'theme-kanagawa',
  themes: [kanagawaWave, kanagawaDragon, kanagawaLotus],
};
