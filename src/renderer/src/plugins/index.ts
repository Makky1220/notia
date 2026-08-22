import { registerPack } from './registry';
import { themeDefaultsPack } from './theme-defaults';
import { themeOneDarkPack } from './theme-one-dark';
import { themeKanagawaPack } from './theme-kanagawa';
import { themeSolarizedPack } from './theme-solarized';
import { themeNordPack } from './theme-nord';

registerPack(themeDefaultsPack);
registerPack(themeOneDarkPack);
registerPack(themeKanagawaPack);
registerPack(themeSolarizedPack);
registerPack(themeNordPack);

export * from './types';
export * from './registry';
export * from './runtime';
