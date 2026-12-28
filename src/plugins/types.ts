export interface CatHostPresence {
  mode: 'normal' | 'away';
  presentation?: 'hop';
  pluginId: string;
  badge?: string;
  title?: string;
  note?: string;
  returnAt?: number;
  updatedAt?: number;
}

export interface CatHostMailItem {
  pluginId: string;
  title: string;
  subtitle?: string;
  createdAt?: number;
}

export interface CoopTravelPostcardPayload {
  v: 1;
  cardId: string;
  destId: string;
  city: string;
  title: string;
  souvenir: string;
  snack?: string;
  gear?: string;
  diary: string;
  fromName: string;
  fromBreed: string;
  toName?: string;
  toBreed?: string;
  replyToId?: string;
}

export interface CloudTravelPostcardRecord {
  id: string;
  kind: 'travel_postcard' | 'travel_reply';
  mine: boolean;
  createdAt: string;
  from: { id: string; name: string; breed: string };
  to: { id: string; name: string; breed: string };
  payload: CoopTravelPostcardPayload;
}

export interface PetContextSnapshot {
  breed: string;
  breedName: string;
  petName: string;
  petId: string;
  collarColor: string;
  friendNames: string[];
  friendPeers?: Array<{ id: string; name: string; breed: string }>;
  soundMuted: boolean;
  isStorePackaged: boolean;
}

export interface ToolboxPluginMeta {
  id: string;
  version: string;
  name: string;
  subtitle: string;
  badge: string;
  iconKey: 'backpack' | 'timer' | 'spark' | string;
  delivery: 'builtin-lazy' | 'signed-ota';
  sizeHint: string;
  /** True if a local Vite dynamic chunk loader exists for this plugin ID */
  hasBuiltinChunk: boolean;
  remoteEntryPath?: string;
  /** Explicit opt-in with a silent switch on the toolbox shelf. */
  useSwitch?: boolean;
}

export interface MomoyuPluginHost {
  readonly pluginId: string;
  readonly pet: {
    getContext(): PetContextSnapshot;
    setPresence(presence: CatHostPresence | null): Promise<void>;
    setDesktopMail(mail: CatHostMailItem | null): Promise<void>;
    showToast(message: string, isError?: boolean): void;
    showDesktopNotice(text: string, durationMs?: number): Promise<void>;
    playSound(kind: 'bell' | 'boop' | 'unlock'): void;
    awardPoints(delta: number, reason: string): void;
    copyOrDownloadBlob(blob: Blob, filename: string): Promise<'copied' | 'downloaded'>;
    renderCatPortrait(breedId?: string, size?: number, collarColor?: string): string;
    sendCoopPostcard?(
      peerId: string,
      kind: 'travel_postcard' | 'travel_reply',
      payload: CoopTravelPostcardPayload,
    ): Promise<{ id?: string } | null>;
    fetchCoopPostcards?(): Promise<CloudTravelPostcardRecord[]>;
  };
  readonly storage: {
    load<T>(fallback: T): Promise<T>;
    save<T>(value: T): Promise<void>;
  };
  readonly content: {
    getPluginData<T>(fallback: T): T;
  };
  readonly ui: {
    requestRerender(): void;
    openPluginView(pluginId: string): void;
    goBackToToolbox(): void;
  };
}

export interface MomoyuPluginModule {
  id: string;
  version: string;
  /** Compact status strip on the Friends home screen ONLY when active (e.g. traveling / timer running). */
  renderStatusStrip?(host: MomoyuPluginHost): string | null;
  bindStatusStrip?(container: HTMLElement, host: MomoyuPluginHost): void;
  /** Full interactive workspace inside the companion panel when the user opens this tool. */
  renderView(container: HTMLElement, host: MomoyuPluginHost): void;
  /** Optional generic `host.dropzone` file receiver when files are dropped onto the desktop cat. */
  onDropFiles?(files: File[], actionId: string, host: MomoyuPluginHost): Promise<void> | void;
  /** Periodic 1-second heartbeat while the plugin is enabled. */
  onTick?(host: MomoyuPluginHost): void;
  /** Clean up desktop presence / timers when user puts the tool away. */
  onDisable?(host: MomoyuPluginHost): Promise<void> | void;
}
