export interface CursorAnimalMeta {
  id: string;
  name: string;
  subtitle: string;
  zhBubble: string;
  voicePitch: number;
  isOfficialCat?: boolean;
}

export interface CursorClipMeta {
  id: string;
  label: string;
  group: '日常' | '互动' | '趣味';
  hint: string;
}

/**
 * 与桌面端 Momoyu v0.6.6 完全同款的 9 只粗白描边贴纸小动物。
 * 摸摸鱼官方三猫（黑米 / 花卷 / 奶盖）排在最前。
 */
export const CURSOR_ANIMALS: readonly CursorAnimalMeta[] = [
  { id: 'black', name: '黑米', subtitle: '黑猫 · 金圈大眼', zhBubble: '喵！', voicePitch: 1.0, isOfficialCat: true },
  { id: 'calico', name: '花卷', subtitle: '三花猫', zhBubble: '喵呜！', voicePitch: 1.08, isOfficialCat: true },
  { id: 'ragdoll', name: '奶盖', subtitle: '布偶猫 · 冰蓝眼', zhBubble: '喵～', voicePitch: 1.14, isOfficialCat: true },
  { id: 'orange', name: '橘猫', subtitle: '奶油暖橘', zhBubble: '喵呜！', voicePitch: 0.92 },
  { id: 'brown-dog', name: '棕狗', subtitle: '垂耳暖棕', zhBubble: '汪！', voicePitch: 0.84 },
  { id: 'pug', name: '巴哥犬', subtitle: '奶沙黑口鼻', zhBubble: '嗷呜！', voicePitch: 0.96 },
  { id: 'dachshund', name: '腊肠狗', subtitle: '黑棕双色', zhBubble: '汪汪！', voicePitch: 0.9 },
  { id: 'hamster', name: '小仓鼠', subtitle: '奶油橘白颊', zhBubble: '吱吱！', voicePitch: 1.28 },
  { id: 'bunny', name: '小灰兔', subtitle: '长耳粉内耳', zhBubble: '蹦哒！', voicePitch: 1.22 },
] as const;

/**
 * 与桌面端 v0.6.6 动作拆解台一致的 16 个完整动作。
 */
export const CURSOR_CLIPS: readonly CursorClipMeta[] = [
  { id: 'idle', label: '待机呼吸', group: '日常', hint: '微微晃尾，原地抬头张望' },
  { id: 'walk', label: '轻快慢走', group: '日常', hint: '小碎步跟在光标旁边散步' },
  { id: 'run', label: '加速奔跑', group: '日常', hint: '快速移动鼠标时的全力冲刺' },
  { id: 'sit', label: '乖巧坐下', group: '日常', hint: '停手 3 秒后安静坐好等你' },
  { id: 'loading', label: '加载等待', group: '日常', hint: '盯紧转圈加载，随时待命' },
  { id: 'lieDown', label: '趴下休息', group: '日常', hint: '安静片刻后慢慢舒展趴下' },
  { id: 'sleep', label: '蜷缩打盹', group: '日常', hint: '蜷成一团冒出 Zzz 小梦话' },
  { id: 'wake', label: '伸懒腰醒来', group: '日常', hint: '鼠标一动立刻伸大懒腰醒来' },
  { id: 'left', label: '左爪扑击', group: '互动', hint: '单击左键时抬起左爪扑一下' },
  { id: 'right', label: '右爪扑击', group: '互动', hint: '单击右键时抬起右爪回击' },
  { id: 'both', label: '双爪扑击', group: '互动', hint: '双爪齐出扑向小亮点' },
  { id: 'stretch', label: '拖动伸长', group: '互动', hint: '按住拖动物体或毛线球时拉长身子' },
  { id: 'roll', label: '滚轮翻滚', group: '趣味', hint: '滚动滚轮触发 360° 收身翻滚' },
  { id: 'purr', label: '轻摇呼噜', group: '趣味', hint: '轻轻左右晃动，眯眼呼噜飘爱心' },
  { id: 'spin', label: '猛摇晕倒', group: '趣味', hint: '快速猛摇鼠标，转圈晕倒再爬起' },
  { id: 'meow', label: '音量喵叫', group: '趣味', hint: '调节音量仰头张嘴，弹出漫画气泡' },
] as const;

export const EIGHT_DIRECTIONS: readonly { angle: number; label: string }[] = [
  { angle: 0, label: '正右 0°' },
  { angle: 45, label: '右前 45°' },
  { angle: 90, label: '正面 90°' },
  { angle: 135, label: '左前 135°' },
  { angle: 180, label: '正左 180°' },
  { angle: 225, label: '左后 225°' },
  { angle: 270, label: '背面 270°' },
  { angle: 315, label: '右后 315°' },
] as const;
