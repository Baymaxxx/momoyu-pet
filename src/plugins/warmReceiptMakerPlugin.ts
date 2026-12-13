// @ts-expect-error Self-contained compiled ESM Layer C plugin bundle
import warmReceiptMakerBundle from '../../plugins-src/warm-receipt-maker/index.js';
import type { MomoyuPluginModule } from './types';

const warmReceiptMakerPlugin: MomoyuPluginModule = warmReceiptMakerBundle as MomoyuPluginModule;

export default warmReceiptMakerPlugin;
