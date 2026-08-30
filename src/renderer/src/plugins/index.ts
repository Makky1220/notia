import { registerPack } from './registry';
import { themeDefaultsPack } from '../../../../plugins/theme-defaults';
import { themeOneDarkPack } from '../../../../plugins/theme-one-dark';
import { themeKanagawaPack } from '../../../../plugins/theme-kanagawa';
import { themeSolarizedPack } from '../../../../plugins/theme-solarized';
import { themeNordPack } from '../../../../plugins/theme-nord';

registerPack(themeDefaultsPack);
registerPack(themeOneDarkPack);
registerPack(themeKanagawaPack);
registerPack(themeSolarizedPack);
registerPack(themeNordPack);

export * from './types';
export * from './registry';
export * from './runtime';
