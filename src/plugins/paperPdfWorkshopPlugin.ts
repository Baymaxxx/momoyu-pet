// @ts-expect-error Self-contained compiled ESM Layer C plugin bundle
import paperPdfWorkshopBundle from '../../plugins-src/paper-pdf-workshop/index.js';
import type { MomoyuPluginModule } from './types';

const paperPdfWorkshopPlugin: MomoyuPluginModule = paperPdfWorkshopBundle as MomoyuPluginModule;

export default paperPdfWorkshopPlugin;
