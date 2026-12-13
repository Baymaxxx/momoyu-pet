// @ts-expect-error Self-contained compiled ESM Layer C plugin bundle
import roomLayoutSimBundle from '../../plugins-src/room-layout-sim/index.js';
import type { MomoyuPluginModule } from './types';

const roomLayoutSimPlugin: MomoyuPluginModule = roomLayoutSimBundle as MomoyuPluginModule;

export default roomLayoutSimPlugin;
