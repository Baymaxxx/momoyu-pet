/**
 * Pure state model and operations for the website interactive desktop stage
 * (folders, draggable files, and sweepable trash bin).
 * Kept DOM-free so Node unit tests can exercise every transition directly.
 */

export function createInitialDeskState() {
  return {
    openItemId: null,
    items: [
      {
        id: 'folder-snacks',
        kind: 'folder',
        title: '小鱼干清单',
        tone: 'gold',
        nx: 0.12,
        ny: 0.25,
        children: [
          {
            id: 'file-salmon',
            title: '三文鱼冻干.txt',
            fileType: 'note',
            tone: 'cream',
            preview: '今日配额：两颗冻干 + 三次摸头，不许克扣！',
          },
          {
            id: 'file-nap',
            title: '晒太阳计划.note',
            fileType: 'note',
            tone: 'cream',
            preview: '下午三点窗台有太阳，准时蜷成小团子。',
          },
        ],
      },
      {
        id: 'folder-album',
        kind: 'folder',
        title: '猫猫相册',
        tone: 'sky',
        nx: 0.12,
        ny: 0.67,
        children: [
          {
            id: 'file-heimi',
            title: '黑米大头照.png',
            fileType: 'image',
            tone: 'peach',
            preview: '金圈大眼直视镜头，圆润贴纸质感拉满。',
          },
          {
            id: 'file-huajuan',
            title: '花卷打盹.jpg',
            fileType: 'image',
            tone: 'peach',
            preview: '四仰八叉晒肚皮，呼噜声环绕立体声。',
          },
        ],
      },
      {
        id: 'file-todo',
        kind: 'file',
        title: '今日心愿.md',
        fileType: 'note',
        tone: 'cream',
        nx: 0.34,
        ny: 0.24,
        preview: '1. 扑一次毛线球\n2. 把我拖进文件夹藏起来\n3. 听小猫仰头喵一声',
        children: [],
      },
      {
        id: 'file-sticker',
        kind: 'file',
        title: '贴纸自拍.png',
        fileType: 'image',
        tone: 'peach',
        nx: 0.34,
        ny: 0.72,
        preview: '粗白描边限定贴纸！拖进「猫猫相册」收藏，或扔进废纸篓试试。',
        children: [],
      },
      {
        id: 'trash-bin',
        kind: 'trash',
        title: '废纸篓',
        tone: 'ink',
        nx: 0.87,
        ny: 0.72,
        children: [
          {
            id: 'scrap-doodle',
            title: '画歪的小鱼.txt',
            fileType: 'note',
            tone: 'cream',
            preview: '一只画得像香蕉的小鱼草稿。',
          },
          {
            id: 'scrap-can',
            title: '空罐头标签.png',
            fileType: 'image',
            tone: 'peach',
            preview: '已经被舔得反光发亮的罐头纸。',
          },
        ],
      },
    ],
  };
}

export function canAcceptDrop(draggedItem, targetItem) {
  if (!draggedItem || !targetItem) return false;
  if (draggedItem.id === targetItem.id) return false;
  if (draggedItem.kind !== 'file') return false;
  return targetItem.kind === 'folder' || targetItem.kind === 'trash';
}

export function findDropTarget(items, draggedId, px, py, stageW, stageH, hitRadius = 56) {
  const dragged = items.find((item) => item.id === draggedId);
  if (!dragged || dragged.kind !== 'file') return null;
  let best = null;
  let bestDist = hitRadius;
  for (const item of items) {
    if (!canAcceptDrop(dragged, item)) continue;
    const cx = item.nx * stageW;
    const cy = item.ny * stageH;
    const dist = Math.hypot(px - cx, py - cy);
    if (dist <= bestDist) {
      bestDist = dist;
      best = item;
    }
  }
  return best;
}

export function moveFileIntoContainer(state, fileId, containerId) {
  const fileIndex = state.items.findIndex((item) => item.id === fileId && item.kind === 'file');
  const container = state.items.find(
    (item) => item.id === containerId && (item.kind === 'folder' || item.kind === 'trash'),
  );
  if (fileIndex < 0 || !container) {
    return { ok: false, state };
  }
  const [file] = state.items.splice(fileIndex, 1);
  container.children.unshift({
    id: file.id,
    title: file.title,
    fileType: file.fileType || 'note',
    tone: file.tone || 'cream',
    preview: file.preview || '',
  });
  if (state.openItemId === file.id) {
    state.openItemId = null;
  }
  return { ok: true, movedFile: file, container, state };
}

export function popFileOutOfContainer(state, containerId, childId) {
  const container = state.items.find(
    (item) => item.id === containerId && (item.kind === 'folder' || item.kind === 'trash'),
  );
  if (!container) return { ok: false, state };
  const idx = container.children.findIndex((c) => c.id === childId);
  if (idx < 0) return { ok: false, state };
  const [child] = container.children.splice(idx, 1);

  const looseCount = state.items.filter((i) => i.kind === 'file').length;
  const nx = Math.min(0.76, Math.max(0.24, container.nx + 0.18 + (looseCount % 2) * 0.08));
  const ny = Math.min(0.76, Math.max(0.22, container.ny + (looseCount % 3 - 1) * 0.14));

  const popped = {
    id: child.id,
    kind: 'file',
    title: child.title,
    fileType: child.fileType || 'note',
    tone: child.tone || 'cream',
    nx,
    ny,
    preview: child.preview || '',
    children: [],
  };
  state.items.push(popped);
  return { ok: true, popped, container, state };
}

export function emptyTrashInState(state) {
  const trash = state.items.find((item) => item.kind === 'trash');
  if (!trash) return { emptiedCount: 0, state };
  const emptiedCount = trash.children.length;
  trash.children = [];
  return { emptiedCount, state };
}

export function refillTrashInState(state) {
  const trash = state.items.find((item) => item.kind === 'trash');
  if (!trash) return { refilled: false, state };
  if (trash.children.length > 0) return { refilled: false, state };
  trash.children = [
    {
      id: `scrap-doodle-${Date.now().toString(36)}`,
      title: '揉皱的草稿.txt',
      fileType: 'note',
      tone: 'cream',
      preview: '又画了一张小鱼涂鸦，随时可扫走。',
    },
    {
      id: `scrap-ticket-${Date.now().toString(36)}`,
      title: '零食包装袋.png',
      fileType: 'image',
      tone: 'peach',
      preview: '刚炫完的猫条空袋子。',
    },
  ];
  return { refilled: true, state };
}
