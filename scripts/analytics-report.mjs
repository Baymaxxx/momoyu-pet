#!/usr/bin/env node
/**
 * 摸摸鱼 Momoyu 产品迭代数据埋点分析报告脚本
 *
 * 用法：
 *   node scripts/analytics-report.mjs        # 默认查询近 7 天漏斗报告
 *   node scripts/analytics-report.mjs 30     # 查询近 30 天漏斗报告
 */
import { execFileSync } from 'node:child_process';

const rawArg = process.argv.slice(2);
let parsedDays = 7;
for (let i = 0; i < rawArg.length; i++) {
  const a = rawArg[i];
  if (a === '--days' && rawArg[i + 1]) {
    parsedDays = Number(rawArg[i + 1]);
    break;
  } else if (a.startsWith('--days=')) {
    parsedDays = Number(a.slice('--days='.length));
    break;
  } else if (/^\d+$/.test(a)) {
    parsedDays = Number(a);
    break;
  }
}
const days = Math.max(1, Math.min(90, Number.isFinite(parsedDays) ? parsedDays : 7));

const sql = `
WITH recent AS (
  SELECT * FROM public.analytics_events
  WHERE created_at >= now() - interval '${days} days'
)
SELECT jsonb_pretty(jsonb_build_object(
  'windowDays', ${days},
  'totalEvents', (SELECT count(*)::int FROM recent),
  'activeDevices', (SELECT count(distinct anon_id)::int FROM recent),
  'byPlatform', coalesce((SELECT jsonb_object_agg(platform, cnt) FROM (SELECT platform, count(distinct anon_id)::int AS cnt FROM recent GROUP BY 1) x), '{}'::jsonb),
  'panelOpenSources', coalesce((SELECT jsonb_object_agg(src, cnt) FROM (SELECT coalesce(props->>'source','unknown') AS src, count(*)::int AS cnt FROM recent WHERE event_name='panel_open' GROUP BY 1) x), '{}'::jsonb),
  'tabSwitches', coalesce((SELECT jsonb_object_agg(tab, cnt) FROM (SELECT coalesce(props->>'tab','unknown') AS tab, count(*)::int AS cnt FROM recent WHERE event_name='tab_switch' GROUP BY 1) x), '{}'::jsonb),
  'studioFunnel', jsonb_build_object(
    'studioOpen', (SELECT count(*)::int FROM recent WHERE event_name='studio_open'),
    'studioRandom', (SELECT count(*)::int FROM recent WHERE event_name='studio_random'),
    'studioSave', (SELECT count(*)::int FROM recent WHERE event_name='studio_save'),
    'studioExportCard', (SELECT count(*)::int FROM recent WHERE event_name='studio_export_card')
  ),
  'pluginRanking', coalesce((
    SELECT jsonb_agg(jsonb_build_object('pluginId', pid, 'activeCats', cats, 'opens', opens, 'enables', enables, 'disables', disables) ORDER BY cats DESC, opens DESC)
    FROM (
      SELECT
        props->>'pluginId' AS pid,
        count(distinct anon_id)::int AS cats,
        count(*) FILTER (WHERE event_name='plugin_open')::int AS opens,
        count(*) FILTER (WHERE event_name='plugin_enable')::int AS enables,
        count(*) FILTER (WHERE event_name='plugin_disable')::int AS disables
      FROM recent
      WHERE event_name IN ('plugin_enable','plugin_open','plugin_disable') AND coalesce(props->>'pluginId','') <> ''
      GROUP BY 1
    ) p
  ), '[]'::jsonb),
  'socialFunnel', jsonb_build_object(
    'friendSend', (SELECT count(*)::int FROM recent WHERE event_name='friend_send'),
    'unreadBadgeClick', (SELECT count(*)::int FROM recent WHERE event_name='unread_badge_click'),
    'roomReplayClick', (SELECT count(*)::int FROM recent WHERE event_name='room_replay_click'),
    'inviteCopy', (SELECT count(*)::int FROM recent WHERE event_name='invite_copy')
  ),
  'emptySearches', coalesce((
    SELECT jsonb_agg(jsonb_build_object('query', q, 'cnt', cnt) ORDER BY cnt DESC)
    FROM (
      SELECT left(props->>'query', 32) AS q, count(*)::int AS cnt
      FROM recent
      WHERE event_name='toolbox_search_empty' AND coalesce(props->>'query','') <> ''
      GROUP BY 1 ORDER BY 2 DESC LIMIT 15
    ) s
  ), '[]'::jsonb),
  'dndToggles', (SELECT count(*)::int FROM recent WHERE event_name='dnd_toggle')
));
`;

const out = execFileSync(
  'ssh',
  ['jiandian', 'docker exec -i black-cat-pet-db-1 psql -U postgres -d pet_social -At'],
  { input: sql, encoding: 'utf8' },
);
console.log(`=== 摸摸鱼 Momoyu 产品迭代数据漏斗报告（近 ${days} 天）===`);
console.log(out.trim());
