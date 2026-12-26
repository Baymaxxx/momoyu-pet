// 仅由旅行插件引入，直装、商店渠道与视图一起挂载。
export const TRAVEL_ARTWORK_CSS = `
/* Breed-specific cat corner stamps on Travel Postcards */
.cp-postcard-cat-stamps {
  position: absolute; right: 8px; bottom: 8px;
  display: flex; align-items: center;
  z-index: 3;
}

.cp-postcard-cat-dot {
  width: 30px; height: 30px; border-radius: 50%;
  background: #faf6ef; border: 2px solid #fffdf9; box-shadow: 0 3px 8px rgba(34, 20, 10, 0.28);
  display: grid; place-items: center;
  overflow: hidden;
}
.cp-postcard-cat-dot.friend { width: 26px; height: 26px; margin-right: -8px; z-index: 1; }

.cp-postcard-cat-dot img { width: 88%; height: 88%; object-fit: contain; display: block; }

/* Illustrated Travel Item Picker Grid (3-column stationery cards) */
.cp-pack-grid {
  display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px;
}
.cp-pack-tile {
  display: flex; align-items: center; flex-direction: column; justify-content: center; gap: 2px;
  min-width: 0; min-height: 68px; padding: 5px 4px; border-radius: var(--ui-control);
  color: var(--cp-ink); background: var(--cp-soft); line-height: 1.2;
  transition: transform var(--ui-press), background var(--ui-press);
}
.cp-pack-tile:hover { background: var(--cp-soft-hover); transform: translateY(-1px); }
.cp-pack-tile.active {
  background: var(--cp-accent-soft); color: var(--cp-accent-text);
  box-shadow: inset 0 0 0 1px var(--cp-accent);
}
.cp-pack-tile-art, .cp-pack-tile-art img {
  display: block; width: 26px; height: 26px; object-fit: contain; pointer-events: none;
}
.cp-pack-tile strong { font-size: var(--ui-note); font-weight: 600; line-height: 1.2; white-space: nowrap; }

.cp-pack-tile small {
  font-size: var(--ui-count);
  color: var(--cp-ink-3);
  line-height: 1.15; white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
}

/* Illustrated Travel Postcard Preview Card */
.cp-postcard-item {
  padding: 0; overflow: hidden;
  gap: 0;
  border-radius: 16px;
}

.cp-postcard-photo-wrap {
  position: relative; width: 100%;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  background: #f3eadb;
}
.cp-postcard-photo { width: 100%; height: 100%; object-fit: cover; display: block; }

.cp-postcard-scrim {
  position: absolute;
  inset: auto 0 0 0;
  padding: 22px 12px 8px;
  background: linear-gradient(180deg, rgba(31, 22, 14, 0) 0%, rgba(31, 22, 14, 0.62) 100%);
  display: flex; align-items: flex-end; justify-content: space-between; gap: 8px;
}

.cp-postcard-title {
  color: #fffdf9;
  font-size: var(--ui-body); font-weight: 600; letter-spacing: 0.01em;
  text-shadow: 0 1px 4px rgba(20, 12, 6, 0.45);
}

.cp-postcard-postmark {
  position: absolute; top: 8px; right: 8px;
  transform: rotate(-6deg);
  padding: 3px 7px; border-radius: 5px;
  background: rgba(250, 246, 239, 0.88); color: #c94b1e;
  font-size: var(--ui-count); font-weight: 600; line-height: 1.25; text-align: center;
  backdrop-filter: blur(4px);
  box-shadow: 0 2px 6px rgba(45, 28, 14, 0.14);
}
.cp-postcard-postmark small { display: block; font-size: var(--ui-count); font-weight: 600; color: #6d5c4e; }

.cp-postcard-body { padding: 10px 12px 11px; display: flex; flex-direction: column; gap: 7px; }
`;
