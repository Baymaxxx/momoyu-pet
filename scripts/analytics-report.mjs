#!/usr/bin/env node
/**
 * 摸摸鱼 Momoyu 产品迭代数据埋点分析报告脚本（官网漏斗 + 客户端漏斗）
 *
 * 用法：
 *   node scripts/analytics-report.mjs                  # 默认近 7 天（剔除 utm_source=smoke_test）
 *   node scripts/analytics-report.mjs 30               # 近 30 天
 *   node scripts/analytics-report.mjs 7 --json         # 纯 JSON 输出（供总控看板等程序消费）
 *   node scripts/analytics-report.mjs 7 --include-smoke # 包含 smoke_test 冒烟数据
 */
import { execFileSync } from 'node:child_process';

const rawArgs = process.argv.slice(2);
let parsedDays = 7;
let jsonOnly = false;
let includeSmoke = false;

for (let i = 0; i < rawArgs.length; i += 1) {
  const a = rawArgs[i];
  if (a === '--json') {
    jsonOnly = true;
  } else if (a === '--include-smoke') {
    includeSmoke = true;
  } else if (a === '--days' && rawArgs[i + 1]) {
    parsedDays = Number(rawArgs[i + 1]);
    i += 1;
  } else if (a.startsWith('--days=')) {
    parsedDays = Number(a.slice('--days='.length));
  } else if (/^\d+$/.test(a)) {
    parsedDays = Number(a);
  }
}

const days = Math.max(1, Math.min(90, Number.isFinite(parsedDays) ? parsedDays : 7));
const smokePredicate = includeSmoke
  ? 'TRUE'
  : `NOT (coalesce(props->>'utm_source', '') = 'smoke_test' OR coalesce(props->>'smoke', '') = 'true')`;

const sql = `
WITH raw_recent AS (
  SELECT * FROM public.analytics_events
  WHERE created_at >= now() - interval '${days} days'
),
recent AS (
  SELECT * FROM raw_recent
  WHERE ${smokePredicate}
),
web_ev AS (
  SELECT * FROM recent
  WHERE platform IN ('web', 'web_desktop', 'web_mobile') OR event_name LIKE 'web_%'
),
desk_ev AS (
  SELECT * FROM recent
  WHERE NOT (platform IN ('web', 'web_desktop', 'web_mobile') OR event_name LIKE 'web_%')
),
web_uv_base AS (
  SELECT
    (SELECT count(*)::int FROM web_ev WHERE event_name = 'web_pv') AS pv,
    (SELECT count(distinct anon_id)::int FROM web_ev) AS uv,
    (SELECT count(*)::int FROM web_ev WHERE event_name = 'web_download_click') AS dl_clicks,
    (SELECT count(distinct anon_id)::int FROM web_ev WHERE event_name = 'web_download_click') AS dl_clickers
)
SELECT jsonb_pretty(jsonb_build_object(
  'windowDays', ${days},
  'generatedAt', to_char(now() AT TIME ZONE 'Asia/Shanghai', 'YYYY-MM-DD HH24:MI:SS'),
  'excludeSmoke', ${includeSmoke ? 'false' : 'true'},
  'smokeFilteredEvents', (
    SELECT count(*)::int FROM raw_recent
    WHERE coalesce(props->>'utm_source', '') = 'smoke_test' OR coalesce(props->>'smoke', '') = 'true'
  ),
  'webFunnel', jsonb_build_object(
    'totalEvents', (SELECT count(*)::int FROM web_ev),
    'pv', (SELECT pv FROM web_uv_base),
    'uv', (SELECT uv FROM web_uv_base),
    'byDevice', coalesce((
      SELECT jsonb_object_agg(platform, cnt)
      FROM (SELECT platform, count(distinct anon_id)::int AS cnt FROM web_ev GROUP BY 1) d
    ), '{}'::jsonb),
    'byPage', coalesce((
      SELECT jsonb_agg(jsonb_build_object('path', p, 'pv', pv, 'uv', uv) ORDER BY pv DESC, p ASC)
      FROM (
        SELECT coalesce(nullif(props->>'path', ''), '/') AS p,
               count(*)::int AS pv,
               count(distinct anon_id)::int AS uv
        FROM web_ev
        WHERE event_name = 'web_pv'
        GROUP BY 1
        ORDER BY 2 DESC, 1 ASC
        LIMIT 20
      ) pg
    ), '[]'::jsonb),
    'byUtmSource', coalesce((
      SELECT jsonb_agg(jsonb_build_object('source', src, 'pv', pv, 'uv', uv) ORDER BY uv DESC, pv DESC)
      FROM (
        SELECT coalesce(nullif(props->>'utm_source', ''), 'direct') AS src,
               count(*) FILTER (WHERE event_name = 'web_pv')::int AS pv,
               count(distinct anon_id)::int AS uv
        FROM web_ev
        GROUP BY 1
        ORDER BY 3 DESC, 2 DESC
        LIMIT 20
      ) u
    ), '[]'::jsonb),
    'byTool', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'toolId', tid,
        'users', users,
        'runs', runs,
        'exports', exports,
        'downloads', downloads,
        'copies', copies,
        'total', total
      ) ORDER BY total DESC, users DESC)
      FROM (
        SELECT coalesce(nullif(props->>'toolId', ''), 'unknown') AS tid,
               count(distinct anon_id)::int AS users,
               count(*) FILTER (WHERE props->>'action' = 'run')::int AS runs,
               count(*) FILTER (WHERE props->>'action' = 'export')::int AS exports,
               count(*) FILTER (WHERE props->>'action' = 'download')::int AS downloads,
               count(*) FILTER (WHERE props->>'action' = 'copy')::int AS copies,
               count(*)::int AS total
        FROM web_ev
        WHERE event_name = 'web_tool_use'
        GROUP BY 1
      ) t
    ), '[]'::jsonb),
    'downloads', jsonb_build_object(
      'totalClicks', (SELECT dl_clicks FROM web_uv_base),
      'uniqueClickers', (SELECT dl_clickers FROM web_uv_base),
      'conversionRatePct', (
        SELECT CASE WHEN uv > 0 THEN round((dl_clickers::numeric / uv::numeric) * 100, 1) ELSE 0 END
        FROM web_uv_base
      ),
      'byTarget', coalesce((
        SELECT jsonb_object_agg(tgt, cnt)
        FROM (
          SELECT coalesce(nullif(props->>'target', ''), 'unknown') AS tgt, count(*)::int AS cnt
          FROM web_ev WHERE event_name = 'web_download_click' GROUP BY 1
        ) dt
      ), '{}'::jsonb),
      'byPlacement', coalesce((
        SELECT jsonb_object_agg(pl, cnt)
        FROM (
          SELECT coalesce(nullif(props->>'placement', ''), 'unknown') AS pl, count(*)::int AS cnt
          FROM web_ev WHERE event_name = 'web_download_click' GROUP BY 1
        ) dp
      ), '{}'::jsonb)
    ),
    'badgeShare', jsonb_build_object(
      'challengeVisit', (SELECT count(*)::int FROM web_ev WHERE event_name = 'web_badge_share' AND props->>'action' = 'challenge_visit'),
      'challengeDone', (SELECT count(*)::int FROM web_ev WHERE event_name = 'web_badge_share' AND props->>'action' = 'challenge_done'),
      'saveCard', (SELECT count(*)::int FROM web_ev WHERE event_name = 'web_badge_share' AND props->>'action' = 'save_card'),
      'copyLink', (SELECT count(*)::int FROM web_ev WHERE event_name = 'web_badge_share' AND props->>'action' = 'copy_link'),
      'uniquePlayers', (SELECT count(distinct anon_id)::int FROM web_ev WHERE event_name = 'web_badge_share')
    )
  ),
  'desktopFunnel', jsonb_build_object(
    'totalEvents', (SELECT count(*)::int FROM desk_ev),
    'activeDevices', (SELECT count(distinct anon_id)::int FROM desk_ev),
    'byPlatform', coalesce((
      SELECT jsonb_object_agg(platform, cnt)
      FROM (SELECT platform, count(distinct anon_id)::int AS cnt FROM desk_ev GROUP BY 1) x
    ), '{}'::jsonb),
    'byAppVersion', coalesce((
      SELECT jsonb_object_agg(app_version, cnt)
      FROM (SELECT app_version, count(distinct anon_id)::int AS cnt FROM desk_ev GROUP BY 1) v
    ), '{}'::jsonb),
    'eventsByAppVersion', coalesce((
      SELECT jsonb_object_agg(app_version, cnt)
      FROM (SELECT app_version, count(*)::int AS cnt FROM desk_ev GROUP BY 1) ve
    ), '{}'::jsonb),
    'panelOpenSources', coalesce((
      SELECT jsonb_object_agg(src, cnt)
      FROM (SELECT coalesce(props->>'source','unknown') AS src, count(*)::int AS cnt FROM desk_ev WHERE event_name='panel_open' GROUP BY 1) x
    ), '{}'::jsonb),
    'tabSwitches', coalesce((
      SELECT jsonb_object_agg(tab, cnt)
      FROM (SELECT coalesce(props->>'tab','unknown') AS tab, count(*)::int AS cnt FROM desk_ev WHERE event_name='tab_switch' GROUP BY 1) x
    ), '{}'::jsonb),
    'studioFunnel', jsonb_build_object(
      'studioOpen', (SELECT count(*)::int FROM desk_ev WHERE event_name='studio_open'),
      'studioRandom', (SELECT count(*)::int FROM desk_ev WHERE event_name='studio_random'),
      'studioSave', (SELECT count(*)::int FROM desk_ev WHERE event_name='studio_save'),
      'studioExportCard', (SELECT count(*)::int FROM desk_ev WHERE event_name='studio_export_card')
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
        FROM desk_ev
        WHERE event_name IN ('plugin_enable','plugin_open','plugin_disable') AND coalesce(props->>'pluginId','') <> ''
        GROUP BY 1
      ) p
    ), '[]'::jsonb),
    'socialFunnel', jsonb_build_object(
      'friendSend', (SELECT count(*)::int FROM desk_ev WHERE event_name='friend_send'),
      'unreadBadgeClick', (SELECT count(*)::int FROM desk_ev WHERE event_name='unread_badge_click'),
      'roomReplayClick', (SELECT count(*)::int FROM desk_ev WHERE event_name='room_replay_click'),
      'inviteCopy', (SELECT count(*)::int FROM desk_ev WHERE event_name='invite_copy')
    ),
    'emptySearches', coalesce((
      SELECT jsonb_agg(jsonb_build_object('query', q, 'cnt', cnt) ORDER BY cnt DESC)
      FROM (
        SELECT left(coalesce(props->>'query', props->>'q'), 32) AS q, count(*)::int AS cnt
        FROM desk_ev
        WHERE event_name='toolbox_search_empty' AND coalesce(props->>'query', props->>'q', '') <> ''
        GROUP BY 1 ORDER BY 2 DESC LIMIT 15
      ) s
    ), '[]'::jsonb),
    'dndToggles', (SELECT count(*)::int FROM desk_ev WHERE event_name='dnd_toggle')
  )
));
`;

const out = execFileSync(
  'ssh',
  ['jiandian', 'docker exec -i black-cat-pet-db-1 psql -U postgres -d pet_social -At'],
  { input: sql, encoding: 'utf8', timeout: 20000 },
).trim();

if (jsonOnly) {
  console.log(out);
  process.exit(0);
}

const data = JSON.parse(out);
const wf = data.webFunnel || {};
const df = data.desktopFunnel || {};
const dl = wf.downloads || {};
const bs = wf.badgeShare || {};
const toolTotalUses = (wf.byTool || []).reduce((acc, item) => acc + (item.total || 0), 0);

console.log(`=== 摸摸鱼 Momoyu 产品漏斗报告（近 ${data.windowDays} 天 · ${data.generatedAt}）===`);
console.log(
  `[过滤口径] ${data.excludeSmoke ? '已默认剔除 utm_source=smoke_test' : '包含冒烟测试数据'}（窗口内冒烟记录：${data.smokeFilteredEvents || 0} 条）`,
);
console.log('');
console.log('【一、官网漏斗】');
console.log(
  `- 总浏览 PV: ${wf.pv || 0} | 独立访客 UV: ${wf.uv || 0} | 下载点击: ${dl.totalClicks || 0}（${dl.uniqueClickers || 0} 人，转化率 ${dl.conversionRatePct || 0}%）`,
);
console.log(
  `- 工坊使用总次数: ${toolTotalUses} | 工牌裂变: 接力访问 ${bs.challengeVisit || 0} / 完赛 ${bs.challengeDone || 0} / 存卡 ${bs.saveCard || 0} / 复制战绩 ${bs.copyLink || 0}`,
);
if ((wf.byPage || []).length) {
  console.log(
    `- Top 页面: ${(wf.byPage || [])
      .slice(0, 6)
      .map((x) => `${x.path}(PV ${x.pv}/UV ${x.uv})`)
      .join(' · ')}`,
  );
}
if ((wf.byUtmSource || []).length) {
  console.log(
    `- 渠道来源: ${(wf.byUtmSource || [])
      .slice(0, 6)
      .map((x) => `${x.source}(UV ${x.uv}/PV ${x.pv})`)
      .join(' · ')}`,
  );
}
if ((wf.byTool || []).length) {
  console.log(
    `- 工坊排行: ${(wf.byTool || [])
      .slice(0, 8)
      .map((x) => `${x.toolId}(${x.total}次/${x.users}人)`)
      .join(' · ')}`,
  );
}
console.log('');
console.log('【二、桌面端漏斗】');
console.log(
  `- 活跃设备: ${df.activeDevices || 0} | 总事件: ${df.totalEvents || 0} | 平台分布: ${JSON.stringify(df.byPlatform || {})}`,
);
console.log(`- 客户端版本分布(设备): ${JSON.stringify(df.byAppVersion || {})}`);
console.log('');
console.log('--- JSON 明细 ---');
console.log(out);
