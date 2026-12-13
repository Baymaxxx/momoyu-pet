// @ts-expect-error Self-contained compiled ESM Layer C plugin bundle
import catImageStudioBundle from '../../plugins-src/cat-image-studio/index.js';
import type { MomoyuPluginModule } from './types';

const catImageStudioPlugin: MomoyuPluginModule = catImageStudioBundle as MomoyuPluginModule;

export default catImageStudioPlugin;
