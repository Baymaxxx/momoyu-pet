// @ts-expect-error Self-contained compiled ESM Layer C plugin bundle
import warmCardStudioBundle from '../../plugins-src/warm-card-studio/index.js';
import type { MomoyuPluginModule } from './types';

const warmCardStudioPlugin: MomoyuPluginModule = warmCardStudioBundle as MomoyuPluginModule;

export default warmCardStudioPlugin;
