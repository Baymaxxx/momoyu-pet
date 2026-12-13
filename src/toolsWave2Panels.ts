import { createWave2PanelsA, type Wave2PanelCallbacks } from './toolsWave2PanelsA';
import { createWave2PanelsB } from './toolsWave2PanelsB';

export type { Wave2PanelCallbacks };

export interface Wave2StudioController {
  mountSalary(container: HTMLElement): Promise<void>;
  mountRoom(container: HTMLElement): Promise<void>;
  mountCopybook(container: HTMLElement): Promise<void>;
  mountResume(container: HTMLElement): Promise<void>;
  cleanup(): void;
}

export function createWave2StudioController(cb: Wave2PanelCallbacks): Wave2StudioController {
  const a = createWave2PanelsA(cb);
  const b = createWave2PanelsB(cb);
  return {
    mountSalary: a.mountSalary,
    mountRoom: a.mountRoom,
    mountCopybook: b.mountCopybook,
    mountResume: b.mountResume,
    cleanup: a.cleanup,
  };
}
