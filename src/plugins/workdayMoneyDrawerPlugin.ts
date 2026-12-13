// @ts-expect-error Self-contained compiled ESM Layer C plugin bundle
import workdayMoneyDrawerBundle from '../../plugins-src/workday-money-drawer/index.js';
import type { MomoyuPluginModule } from './types';

const workdayMoneyDrawerPlugin: MomoyuPluginModule = workdayMoneyDrawerBundle as MomoyuPluginModule;

export default workdayMoneyDrawerPlugin;
