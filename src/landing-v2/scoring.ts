export const home = 'https://momoyu.dianmm.site/';

export const seconds = 5;
export type RecordCard = {
  score: number;
  timed: boolean;
  breed: string;
  id: string;
  portraits: HTMLImageElement[];
};

const levels: [number, string][] = [
  [0, '松弛感大师'],
  [6, '带薪拍拍手'],
  [18, '工位闪电侠'],
  [33, '无影猫猫爪'],
  [50, '键盘冒烟王'],
];

export function nextLevel(score: number) {
  return levels.find(([min]) => score < min)?.[0];
}

export function rank({ timed, score }: RecordCard) {
  if (!timed) return '自由摸鱼员';
  return levels.reduce((rank, [min, title]) => (score >= min ? title : rank), '');
}
