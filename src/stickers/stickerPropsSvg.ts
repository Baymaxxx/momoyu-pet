import type { PropAnchor, PropId, StickerPerformanceScript } from './stickerPerformanceScripts';

export interface RenderStickerPropOptions {
  hasHeadTopAccessory?: boolean;
  hasFaceAccessory?: boolean;
}

export interface RenderedPropSpec {
  propId: PropId;
  anchor: PropAnchor;
  headLiftPx: number;
  svgHtml: string;
}

const INK = '#242537';

function wrapSvg(viewBox: string, body: string, label: string): string {
  return `<svg class="sm-prop-svg" viewBox="${viewBox}" fill="none" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="${label}">${body}</svg>`;
}

/**
 * All 24 V2 hand-drawn thick-outline SVG props (stroke="#242537" stroke-width="2.4").
 * Each prop features solid storybook fill + bottom shade band + top-left white capsule highlight,
 * paired with warm-white die-cut drop-shadow in CSS. ZERO system Emoji characters.
 */
export function renderStickerPropSvg(
  script: StickerPerformanceScript,
  opts?: RenderStickerPropOptions,
): RenderedPropSpec {
  const hasFaceAcc = Boolean(opts?.hasFaceAccessory);
  const hasHeadTopAcc = Boolean(opts?.hasHeadTopAccessory);
  let anchor: PropAnchor = script.propAnchor;
  const headLiftPx = anchor === 'head' && hasHeadTopAcc ? 14 : 0;
  let svgHtml = '';

  switch (script.propId) {
    case 'ghost_soul':
      // 01 灵魂已跑: translucent glowing mini cat-shaped ghost drifting upward
      svgHtml = wrapSvg(
        '0 0 64 64',
        `<path d="M21 15l-4-8 10 5h10l10-5-4 8c5 4 8 10 8 18v19l-6-4-6 4-7-4-7 4-6-4-6 4V33c0-8 3-14 8-18Z" fill="#E8F6FF" fill-opacity="0.94" stroke="${INK}" stroke-width="2.4"/>` +
          `<path d="M15 44c5 3 11 4 17 4s12-1 17-4v8l-6-4-6 4-7-4-7 4-6-4-2 1.3V44Z" fill="#C7E6FA" fill-opacity="0.72"/>` +
          `<rect x="20" y="19" width="7" height="3" rx="1.5" fill="#FFFFFF" opacity="0.82"/>` +
          `<circle cx="25" cy="30" r="2.6" fill="${INK}"/><circle cx="39" cy="30" r="2.6" fill="${INK}"/><ellipse cx="32" cy="37" rx="3.2" ry="4" fill="${INK}"/>`,
        '迷你猫魂',
      );
      break;

    case 'read_no_reply_sign':
      // 02 已读不回: warm hand-drawn wooden sign
      svgHtml = wrapSvg(
        '0 0 80 64',
        `<rect x="35" y="42" width="10" height="18" rx="3" fill="#B6804D" stroke="${INK}" stroke-width="2.4"/>` +
          `<rect x="6" y="10" width="68" height="34" rx="9" fill="#FFF7E2" stroke="${INK}" stroke-width="2.4"/>` +
          `<path d="M8 36h64v2a6 6 0 0 1-6 6H14a6 6 0 0 1-6-6v-2Z" fill="#EBD8B3"/>` +
          `<rect x="13" y="14" width="14" height="3.2" rx="1.6" fill="#FFFFFF" opacity="0.75"/>` +
          `<text x="40" y="31" text-anchor="middle" font-size="13" font-weight="800" fill="${INK}">已读不回</text>`,
        '已读不回木牌',
      );
      break;

    case 'sweat_blur_keys':
      // 03 在改了！: speed-blur arcs + big comic sweat drop
      svgHtml = wrapSvg(
        '0 0 64 64',
        `<path d="M10 46c7-13 15-13 22 0M32 46c7-13 15-13 22 0" stroke="#FF8C42" stroke-width="3.2"/>` +
          `<path d="M46 8c7 9 10 15 10 21a10 10 0 1 1-20 0c0-6 3-12 10-21Z" fill="#7CC7F2" stroke="${INK}" stroke-width="2.4"/>` +
          `<path d="M37 31a9.5 9.5 0 0 0 18 0c-3 4-15 4-18 0Z" fill="#52A5D8"/>` +
          `<rect x="41" y="18" width="3.5" height="9" rx="1.75" transform="rotate(-14 41 18)" fill="#FFFFFF" opacity="0.78"/>`,
        '狂敲汗滴',
      );
      break;

    case 'cat_strip_treat':
      // 04 瞳孔地震: tempting orange-white cat treat strip
      svgHtml = wrapSvg(
        '0 0 80 64',
        `<g transform="rotate(-14 40 32)">` +
          `<rect x="8" y="20" width="60" height="22" rx="7" fill="#FF8C42" stroke="${INK}" stroke-width="2.4"/>` +
          `<rect x="10" y="35" width="56" height="6" rx="3" fill="#DE6B24"/>` +
          `<rect x="22" y="20" width="32" height="22" fill="#FFFDF1" stroke="${INK}" stroke-width="2"/>` +
          `<rect x="14" y="23" width="12" height="3.2" rx="1.6" fill="#FFFFFF" opacity="0.76"/>` +
          `<circle cx="38" cy="31" r="4.5" fill="#FFCF45" stroke="${INK}" stroke-width="1.8"/>` +
          `<path d="M68 25l8-4v20l-8-4Z" fill="#FFCF45" stroke="${INK}" stroke-width="2.2"/>` +
          `</g>`,
        '小猫条',
      );
      break;

    case 'cool_sunglasses':
      // 05 别cue我: conflict avoidance — if cat already wears face accessory, omit 2nd sunglasses!
      if (hasFaceAcc) {
        anchor = 'paws';
        svgHtml = wrapSvg(
          '0 0 64 64',
          `<path d="M14 14L50 50M50 14L14 50" stroke="${INK}" stroke-width="11" />` +
            `<path d="M14 14L50 50M50 14L14 50" stroke="#F25C54" stroke-width="6.2"/>` +
            `<path d="M18 16l8 8" stroke="#FFFFFF" stroke-width="2.2" opacity="0.78"/>` +
            `<path d="M52 10l2.2 5.2L59.4 17l-5.2 2.2L52 24.4l-2.2-5.2L44.6 17l5.2-2.2L52 10Z" fill="#FFFDF1" stroke="${INK}" stroke-width="1.6"/>`,
          '别cue我红叉',
        );
      } else {
        svgHtml = wrapSvg(
          '0 0 80 64',
          `<rect x="8" y="10" width="26" height="19" rx="6" fill="#242537" stroke="${INK}" stroke-width="2.4"/>` +
            `<rect x="46" y="10" width="26" height="19" rx="6" fill="#242537" stroke="${INK}" stroke-width="2.4"/>` +
            `<path d="M34 18h12" stroke="${INK}" stroke-width="3.2"/>` +
            `<path d="M14 15l8 8M52 15l8 8" stroke="#FFFFFF" stroke-width="2.6" opacity="0.78"/>` +
            `<path d="M27 39l26 18M53 39L27 57" stroke="${INK}" stroke-width="7.4"/>` +
            `<path d="M27 39l26 18M53 39L27 57" stroke="#F25C54" stroke-width="3.8"/>`,
          '墨镜与红叉',
        );
      }
      break;

    case 'offwork_backpack':
      // 06 下班瞬移: orange mini backpack + horizontal speed lines
      svgHtml = wrapSvg(
        '0 0 80 64',
        `<path d="M4 20h18M2 32h14M6 44h16" stroke="#FFCF45" stroke-width="3.2"/>` +
          `<path d="M38 14v-4a8 8 0 0 1 16 0v4" stroke="${INK}" stroke-width="2.6"/>` +
          `<rect x="26" y="14" width="40" height="42" rx="13" fill="#E46835" stroke="${INK}" stroke-width="2.4"/>` +
          `<path d="M28 46h36v3a7 7 0 0 1-7 7H35a7 7 0 0 1-7-7v-3Z" fill="#C24F22"/>` +
          `<rect x="33" y="31" width="26" height="16" rx="5.5" fill="#FFCF45" stroke="${INK}" stroke-width="2.2"/>` +
          `<rect x="32" y="19" width="11" height="3.2" rx="1.6" fill="#FFFFFF" opacity="0.72"/>`,
        '下班小背包',
      );
      break;

    case 'smug_chin_spark':
      // 07 就这？: tilted hand-drawn comic question mark
      svgHtml = wrapSvg(
        '0 0 64 64',
        `<g transform="rotate(11 32 32)">` +
          `<path d="M22 22c0-7 5-11 12-11 7 0 12 4.5 12 10.5 0 5-3.2 7.5-7 9.5-3 1.6-4.5 3.2-4.5 6.5" stroke="${INK}" stroke-width="10.4"/>` +
          `<path d="M22 22c0-7 5-11 12-11 7 0 12 4.5 12 10.5 0 5-3.2 7.5-7 9.5-3 1.6-4.5 3.2-4.5 6.5" stroke="#9B6BFF" stroke-width="5.6"/>` +
          `<circle cx="34.5" cy="49" r="4.8" fill="#9B6BFF" stroke="${INK}" stroke-width="2.4"/>` +
          `<circle cx="33" cy="47.5" r="1.4" fill="#FFFFFF" opacity="0.8"/>` +
          `</g>`,
        '漫画问号',
      );
      break;

    case 'tremble_thumb':
      // 08 收到不想干: trembling upright thumbs-up paw
      svgHtml = wrapSvg(
        '0 0 64 64',
        `<path d="M24 29V15a5.5 5.5 0 0 1 11 0v11h11a5.5 5.5 0 0 1 5.2 7.2l-3 12A7 7 0 0 1 41.4 50H21a5 5 0 0 1-5-5V31a2 2 0 0 1 2-2h6Z" fill="#FFFDF1" stroke="${INK}" stroke-width="2.4"/>` +
          `<path d="M17 42h30l-1.4 4.2A4.5 4.5 0 0 1 41.4 49H21a4 4 0 0 1-4-4v-3Z" fill="#E6DEC8"/>` +
          `<rect x="27" y="13" width="3" height="8" rx="1.5" fill="#FFFFFF" opacity="0.82"/>` +
          `<path d="M10 22c-2 3-2 7 0 10M56 24c2 3 2 7 0 10" stroke="#8D867E" stroke-width="2.2"/>`,
        '颤抖大拇指',
      );
      break;

    case 'fur_lightning':
      // 09 原地炸毛: jagged lightning bolt + comic red anger vein
      svgHtml = wrapSvg(
        '0 0 64 64',
        `<path d="M35 6L15 34h14l-5 24 24-30H34l1-22Z" fill="#FFCF45" stroke="${INK}" stroke-width="2.4"/>` +
          `<path d="M28 34h8l-10 18 2-18Z" fill="#E6AE22"/>` +
          `<path d="M24 23l5-9" stroke="#FFFFFF" stroke-width="2.4" opacity="0.78"/>` +
          `<path d="M49 12c2 3 5 3 7 0M49 22c2-3 5-3 7 0M47 14c3 2 3 5 0 7M58 14c-3 2-3 5 0 7" stroke="#FF5E34" stroke-width="2.2"/>`,
        '炸毛闪电与青筋',
      );
      break;

    case 'overload_steam':
      // 10 大脑过载: twin billowing white steam puffs
      svgHtml = wrapSvg(
        '0 0 80 64',
        `<path d="M14 48a10 10 0 0 1 2-19.8A12 12 0 0 1 39 24a9 9 0 0 1 13 8.2A9 9 0 0 1 45 48H14Z" fill="#FFFDF1" stroke="${INK}" stroke-width="2.4"/>` +
          `<path d="M14 42h31a6 6 0 0 1-5 5H17a5 5 0 0 1-3-5Z" fill="#E3DDD0"/>` +
          `<circle cx="60" cy="24" r="10" fill="#FFFDF1" stroke="${INK}" stroke-width="2.4"/>` +
          `<rect x="20" y="24" width="10" height="3.2" rx="1.6" fill="#FFFFFF" opacity="0.82"/>` +
          `<path d="M36 52l-3 6M48 52l3 6" stroke="#FF5E34" stroke-width="2.2"/>`,
        '过载蒸汽云',
      );
      break;

    case 'polite_decline_wave':
      // 11 婉拒了哈: graceful wave arcs + gentle blossom
      svgHtml = wrapSvg(
        '0 0 64 64',
        `<path d="M12 20c5-4 10-4 14 0s9 4 14 0" stroke="#E46835" stroke-width="3"/>` +
          `<path d="M10 34c5-4 10-4 14 0s9 4 14 0" stroke="#E46835" stroke-width="2.6" opacity="0.72"/>` +
          `<circle cx="48" cy="42" r="5" fill="#FFCF45" stroke="${INK}" stroke-width="2"/>` +
          `<circle cx="48" cy="33" r="4.5" fill="#FFFDF1" stroke="${INK}" stroke-width="2"/>` +
          `<circle cx="56" cy="40" r="4.5" fill="#FFFDF1" stroke="${INK}" stroke-width="2"/>` +
          `<circle cx="53" cy="49" r="4.5" fill="#FFFDF1" stroke="${INK}" stroke-width="2"/>` +
          `<circle cx="43" cy="49" r="4.5" fill="#FFFDF1" stroke="${INK}" stroke-width="2"/>` +
          `<circle cx="40" cy="40" r="4.5" fill="#FFFDF1" stroke="${INK}" stroke-width="2"/>` +
          `<circle cx="48" cy="42" r="4.2" fill="#FFCF45" stroke="${INK}" stroke-width="1.8"/>`,
        '婉拒柔波花',
      );
      break;

    case 'warm_latte_cup':
      // 12 优雅摸鱼: warm ceramic latte mug with rising steam
      svgHtml = wrapSvg(
        '0 0 64 64',
        `<path d="M14 26h28v17a12 12 0 0 1-12 12h-4a12 12 0 0 1-12-12V26Z" fill="#FFFDF1" stroke="${INK}" stroke-width="2.4"/>` +
          `<path d="M15 44h26a11 11 0 0 1-11 10h-4a11 11 0 0 1-11-10Z" fill="#E6D8C3"/>` +
          `<ellipse cx="28" cy="26" rx="14" ry="4.5" fill="#C99563" stroke="${INK}" stroke-width="2.2"/>` +
          `<path d="M42 30h6a5.5 5.5 0 0 1 0 11h-6" stroke="${INK}" stroke-width="2.6"/>` +
          `<rect x="19" y="32" width="3.5" height="9" rx="1.75" fill="#FFFFFF" opacity="0.78"/>` +
          `<path d="M22 18c0-4 4-4 4-9M33 18c0-4 4-4 4-9" stroke="#C99563" stroke-width="2.4"/>`,
        '暖白热拿铁',
      );
      break;

    case 'sigh_puff':
      // 13 谁问你了: disgusted wind swirl puff
      svgHtml = wrapSvg(
        '0 0 64 64',
        `<path d="M10 36h28a9 9 0 1 0-9-9" stroke="${INK}" stroke-width="6.4"/>` +
          `<path d="M10 36h28a9 9 0 1 0-9-9" stroke="#E8E1D8" stroke-width="2.8"/>` +
          `<path d="M16 46h22a6 6 0 1 1-6 6" stroke="${INK}" stroke-width="5.6"/>` +
          `<path d="M16 46h22a6 6 0 1 1-6 6" stroke="#D5CCC0" stroke-width="2.4"/>`,
        '嫌弃叹气风',
      );
      break;

    case 'mini_rain_cloud':
      // 14 本喵累了: floating blue-gray rain cloud + 3 raindrops
      svgHtml = wrapSvg(
        '0 0 64 64',
        `<path d="M14 36h36a8.5 8.5 0 0 0 1-16.9A12 12 0 0 0 28 15a9.5 9.5 0 0 0-14 21Z" fill="#9EB2C7" stroke="${INK}" stroke-width="2.4"/>` +
          `<path d="M14 31h36a7 7 0 0 1-6 5H18a6 6 0 0 1-4-5Z" fill="#7A8DA3"/>` +
          `<rect x="21" y="18" width="9" height="3" rx="1.5" fill="#FFFFFF" opacity="0.68"/>` +
          `<path d="M22 43l-2.5 9M33 43l-2.5 9M44 43l-2.5 9" stroke="#7CC7F2" stroke-width="2.8"/>`,
        '小乌云',
      );
      break;

    case 'tiny_gold_thumb':
      // 15 点赞但高冷: mini gold-rimmed thumbs-up badge
      svgHtml = wrapSvg(
        '0 0 64 64',
        `<circle cx="32" cy="32" r="22" fill="#FFCF45" stroke="${INK}" stroke-width="2.4"/>` +
          `<path d="M13 40a21 21 0 0 0 38 0c-6 5-32 5-38 0Z" fill="#E3AD24"/>` +
          `<path d="M27 31v-8a3.2 3.2 0 0 1 6.4 0v6h6.4a3.4 3.4 0 0 1 3.2 4.4l-1.8 6.8a4 4 0 0 1-3.8 2.8H25a2.5 2.5 0 0 1-2.5-2.5V33a2 2 0 0 1 2-2h2.5Z" fill="#FFFDF1" stroke="${INK}" stroke-width="2.2"/>` +
          `<rect x="18" y="16" width="8" height="3" rx="1.5" transform="rotate(-24 18 16)" fill="#FFFFFF" opacity="0.78"/>`,
        '迷你金赞徽章',
      );
      break;

    case 'gold_fish_ingot':
      // 16 加钱就行: shiny gold fish-shaped ingot
      svgHtml = wrapSvg(
        '0 0 80 64',
        `<path d="M10 26h60l-8 24H18l-8-24Z" fill="#FFCF45" stroke="${INK}" stroke-width="2.4"/>` +
          `<path d="M16 42h48l-2.5 7H18.5L16 42Z" fill="#DE9E22"/>` +
          `<ellipse cx="40" cy="25" rx="18" ry="10" fill="#FFE680" stroke="${INK}" stroke-width="2.4"/>` +
          `<rect x="28" y="19" width="10" height="3.2" rx="1.6" fill="#FFFFFF" opacity="0.82"/>` +
          `<circle cx="40" cy="36" r="4" fill="#FFFDF1" stroke="${INK}" stroke-width="1.8"/>`,
        '金鱼元宝',
      );
      break;

    case 'watermelon_slice':
      // 17 前排吃瓜: crisp red-flesh green-rind watermelon slice with black seeds
      svgHtml = wrapSvg(
        '0 0 80 64',
        `<path d="M8 20a32 32 0 0 0 64 0Z" fill="#58B970" stroke="${INK}" stroke-width="2.4"/>` +
          `<path d="M13 20a27 27 0 0 0 54 0Z" fill="#FFFDF1"/>` +
          `<path d="M16 20a24 24 0 0 0 48 0Z" fill="#F25C54" stroke="${INK}" stroke-width="2.0"/>` +
          `<path d="M22 33a22 22 0 0 0 36 0c-6 4-30 4-36 0Z" fill="#D4413A"/>` +
          `<rect x="22" y="23" width="10" height="3" rx="1.5" fill="#FFFFFF" opacity="0.72"/>` +
          `<ellipse cx="30" cy="30" rx="2" ry="3.2" transform="rotate(-14 30 30)" fill="${INK}"/>` +
          `<ellipse cx="40" cy="34" rx="2" ry="3.2" fill="${INK}"/>` +
          `<ellipse cx="50" cy="30" rx="2" ry="3.2" transform="rotate(14 50 30)" fill="${INK}"/>`,
        '红瓤大西瓜',
      );
      break;

    case 'flying_alarm_clock':
      // 18 踹飞闹钟: retro red twin-bell alarm clock spinning away
      svgHtml = wrapSvg(
        '0 0 64 64',
        `<g transform="rotate(18 32 34)">` +
          `<circle cx="17" cy="18" r="7" fill="#FFCF45" stroke="${INK}" stroke-width="2.4"/>` +
          `<circle cx="47" cy="18" r="7" fill="#FFCF45" stroke="${INK}" stroke-width="2.4"/>` +
          `<circle cx="32" cy="35" r="18" fill="#F25C54" stroke="${INK}" stroke-width="2.4"/>` +
          `<path d="M16 42a18 18 0 0 0 32 0c-6 4-26 4-32 0Z" fill="#CC3E38"/>` +
          `<circle cx="32" cy="35" r="12.5" fill="#FFFDF1" stroke="${INK}" stroke-width="2"/>` +
          `<path d="M32 35v-7M32 35l6 3" stroke="${INK}" stroke-width="2.4"/>` +
          `<rect x="20" y="23" width="7" height="3" rx="1.5" transform="rotate(-32 20 23)" fill="#FFFFFF" opacity="0.78"/>` +
          `</g>`,
        '复古红闹钟',
      );
      break;

    case 'mischief_sparks':
      // 19 搓爪搞事: purple-gold mischievous sparks between paws
      svgHtml = wrapSvg(
        '0 0 64 64',
        `<path d="M32 8l5 16 16 5-16 5-5 16-5-16-16-5 16-5 5-16Z" fill="#9B6BFF" stroke="${INK}" stroke-width="2.4"/>` +
          `<path d="M32 16l3 10 10 3-10 3-3 10-3-10-10-3 10-3 3-10Z" fill="#FFCF45"/>` +
          `<circle cx="16" cy="16" r="4" fill="#FFCF45" stroke="${INK}" stroke-width="2"/>` +
          `<circle cx="50" cy="48" r="3.5" fill="#9B6BFF" stroke="${INK}" stroke-width="2"/>`,
        '紫金搞事火花',
      );
      break;

    case 'peek_keyboard_edge':
      // 20 暗中观察: two tiny cat paws gripping keyboard edge + dotted sightline
      svgHtml = wrapSvg(
        '0 0 80 64',
        `<ellipse cx="22" cy="42" rx="11" ry="9" fill="#FFFDF1" stroke="${INK}" stroke-width="2.4"/>` +
          `<ellipse cx="58" cy="42" rx="11" ry="9" fill="#FFFDF1" stroke="${INK}" stroke-width="2.4"/>` +
          `<path d="M18 44v5M26 44v5M54 44v5M62 44v5" stroke="${INK}" stroke-width="2"/>` +
          `<path d="M28 22h24" stroke="${INK}" stroke-width="2.4" stroke-dasharray="4 5"/>`,
        '暗中观察小爪',
      );
      break;

    case 'fish_and_fork':
      // 21 干饭第一: plump golden dried fish + hand-drawn fork
      svgHtml = wrapSvg(
        '0 0 80 64',
        `<path d="M10 34c11-14 31-14 43 0-12 14-32 14-43 0Z" fill="#FF9E44" stroke="${INK}" stroke-width="2.4"/>` +
          `<path d="M14 38c10 7 25 7 35 0-9 3-26 3-35 0Z" fill="#DE7620"/>` +
          `<path d="M53 34l12-10v20l-12-10Z" fill="#FFCF45" stroke="${INK}" stroke-width="2.4"/>` +
          `<circle cx="22" cy="31" r="2.4" fill="${INK}"/>` +
          `<rect x="26" y="26" width="11" height="3" rx="1.5" fill="#FFFFFF" opacity="0.76"/>` +
          `<path d="M68 10v38M64 10v11a4 4 0 0 0 8 0V10" stroke="${INK}" stroke-width="2.4"/>`,
        '小鱼干与小叉',
      );
      break;

    case 'giant_straw_cup':
      // 22 快去喝水: oversized translucent ice-blue straw tumbler
      svgHtml = wrapSvg(
        '0 0 64 64',
        `<path d="M36 6l8 2-6 14" stroke="#E46835" stroke-width="3.4"/>` +
          `<rect x="17" y="20" width="30" height="38" rx="8" fill="#7CC7F2" stroke="${INK}" stroke-width="2.4"/>` +
          `<path d="M18 46h28v5a6 6 0 0 1-6 6H24a6 6 0 0 1-6-6v-5Z" fill="#52A5D8"/>` +
          `<rect x="14" y="17" width="36" height="8" rx="4" fill="#FFFDF1" stroke="${INK}" stroke-width="2.4"/>` +
          `<rect x="22" y="28" width="4" height="14" rx="2" fill="#FFFFFF" opacity="0.76"/>`,
        '超大号吸管水杯',
      );
      break;

    case 'victory_confetti':
      // 23 好耶！: festive celebration stars & confetti ribbon
      svgHtml = wrapSvg(
        '0 0 80 64',
        `<path d="M10 42c10-16 20-16 30 0s20 16 30 0" stroke="#E46835" stroke-width="3.2"/>` +
          `<path d="M40 8l4.2 11.4L55.6 24l-11.4 4.2L40 39.6l-4.2-11.4L24.4 24l11.4-4.2L40 8Z" fill="#FFCF45" stroke="${INK}" stroke-width="2.4"/>` +
          `<circle cx="18" cy="18" r="5" fill="#7CC7F2" stroke="${INK}" stroke-width="2.2"/>` +
          `<circle cx="62" cy="18" r="5" fill="#F25C54" stroke="${INK}" stroke-width="2.2"/>` +
          `<rect x="54" y="44" width="9" height="6" rx="2" transform="rotate(-18 54 44)" fill="#58B970" stroke="${INK}" stroke-width="2"/>`,
        '好耶礼花彩带',
      );
      break;

    case 'flying_work_papers':
      // 24 明天再说: 3 hand-drawn curled work sheets fluttering backward
      svgHtml = wrapSvg(
        '0 0 80 64',
        `<g transform="rotate(-14 20 34)"><rect x="8" y="18" width="22" height="28" rx="4" fill="#FFFDF1" stroke="${INK}" stroke-width="2.4"/><path d="M13 26h12M13 32h10M13 38h8" stroke="#8D867E" stroke-width="1.8"/></g>` +
          `<g transform="rotate(10 44 26)"><rect x="33" y="10" width="22" height="28" rx="4" fill="#FFF7E2" stroke="${INK}" stroke-width="2.4"/><path d="M38 18h12M38 24h10M38 30h8" stroke="#8D867E" stroke-width="1.8"/></g>` +
          `<g transform="rotate(24 62 40)"><rect x="52" y="24" width="20" height="26" rx="4" fill="#FFFDF1" stroke="${INK}" stroke-width="2.4"/><path d="M56 32h10M56 38h8" stroke="#8D867E" stroke-width="1.8"/></g>`,
        '抛飞工作纸张',
      );
      break;
  }

  return {
    propId: script.propId,
    anchor,
    headLiftPx,
    svgHtml,
  };
}
