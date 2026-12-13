// @ts-expect-error Self-contained compiled ESM Layer C plugin bundle
import catHabitRpgBundle from '../../plugins-src/cat-habit-rpg/index.js';
import type { MomoyuPluginModule } from './types';

const catHabitRpgPlugin: MomoyuPluginModule = catHabitRpgBundle as MomoyuPluginModule;

export default catHabitRpgPlugin;
