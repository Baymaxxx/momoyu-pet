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

const days = Math.max(1, Math.min(90, Number.isFinite(parsedDays) ? Math.floor(parsedDays) : 7));
const smokePredicate = includeSmoke
  ? 'TRUE'
  : `NOT (coalesce(props->>'utm_source', '') = 'smoke_test' OR coalesce(props->>'src', '') = 'smoke_test' OR coalesce(props->>'smoke', '') = 'true')`;

// Expressions are constants below. No CLI input becomes a SQL identifier.
const NON_INSTALLER_TARGETS_SQL = `('anchor_get', 'github')`;
const IS_REAL_INSTALLER_SQL = `coalesce(props->>'target', '') NOT IN ${NON_INSTALLER_TARGETS_SQL}`;
const IS_NON_INSTALLER_SQL = `coalesce(props->>'target', '') IN ${NON_INSTALLER_TARGETS_SQL}`;

const normOsSql = `CASE lower(btrim(coalesce(props->>'os', '')))
  WHEN 'ios' THEN 'iOS'
  WHEN 'macos' THEN 'macOS'
  WHEN 'windows' THEN 'Windows'
  WHEN 'android' THEN 'Android'
  WHEN 'linux' THEN 'Linux'
  ELSE nullif(btrim(coalesce(props->>'os', '')), '')
END`;

const normDeskOsSql = `CASE lower(btrim(coalesce(nullif(props->>'os', ''), nullif(props->>'platform', ''), platform, '')))
  WHEN 'macos' THEN 'macOS'
  WHEN 'mac' THEN 'macOS'
  WHEN 'darwin' THEN 'macOS'
  WHEN 'windows' THEN 'Windows'
  WHEN 'win' THEN 'Windows'
  WHEN 'win32' THEN 'Windows'
  WHEN 'linux' THEN 'Linux'
  ELSE nullif(btrim(coalesce(nullif(props->>'os', ''), platform, '')), '')
END`;

function top(source, field, filter = 'TRUE') {
  return `(SELECT coalesce(jsonb_object_agg(label, n),'{}'::jsonb) FROM (
    SELECT left(${field},80) label, count(*) n FROM ${source}
    WHERE (${filter}) AND nullif(${field},'') IS NOT NULL GROUP BY 1 ORDER BY 2 DESC,1 LIMIT 15
  ) ranked)`;
}
const webTop = (key) => top('web_ev', `props->>'${key}'`, "event_name='web_pv'");
const deskTop = (event, field) => top('desk_ev', field, `event_name='${event}'`);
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
first_seen AS (
  SELECT anon_id, min(created_at) AS first_at,
    (min(created_at) AT TIME ZONE 'Asia/Shanghai')::date first_day
  FROM public.analytics_events
  WHERE platform NOT IN ('web','web_desktop','web_mobile') AND event_name NOT LIKE 'web_%'
    AND ${smokePredicate} GROUP BY 1
),
device_days AS (
  SELECT DISTINCT anon_id, (created_at AT TIME ZONE 'Asia/Shanghai')::date AS day
  FROM public.analytics_events
  WHERE platform NOT IN ('web','web_desktop','web_mobile') AND event_name NOT LIKE 'web_%'
    AND ${smokePredicate} AND created_at >= now() - interval '${days + 1} days'
),
retention AS (
  SELECT 'd'||lag_days AS metric, count(f.anon_id) AS eligible, count(d.anon_id) AS returned
  FROM (VALUES (1),(7)) l(lag_days)
  LEFT JOIN first_seen f ON f.first_day + lag_days
    BETWEEN (now() AT TIME ZONE 'Asia/Shanghai')::date - ${Math.floor(days)}
        AND (now() AT TIME ZONE 'Asia/Shanghai')::date - 1
  LEFT JOIN device_days d ON d.anon_id=f.anon_id AND d.day=f.first_day + lag_days GROUP BY 1
),
day_series AS (
  SELECT gs::date AS day
  FROM generate_series(
    (now() AT TIME ZONE 'Asia/Shanghai')::date - ${days - 1},
    (now() AT TIME ZONE 'Asia/Shanghai')::date,
    interval '1 day'
  ) gs
),
web_daily AS (
  SELECT
    (created_at AT TIME ZONE 'Asia/Shanghai')::date AS day,
    count(*) FILTER (WHERE event_name = 'web_pv')::int AS web_pv,
    count(distinct anon_id)::int AS web_uv,
    count(*) FILTER (WHERE event_name = 'web_download_click' AND ${IS_REAL_INSTALLER_SQL})::int AS web_downloads
  FROM web_ev
  GROUP BY 1
),
desk_daily AS (
  SELECT
    (created_at AT TIME ZONE 'Asia/Shanghai')::date AS day,
    count(distinct anon_id)::int AS desktop_dau,
    count(*)::int AS desktop_events
  FROM desk_ev
  GROUP BY 1
),
web_uv_base AS (
  SELECT
    (SELECT count(*)::int FROM web_ev WHERE event_name = 'web_pv') AS pv,
    (SELECT count(distinct anon_id)::int FROM web_ev) AS uv,
    (SELECT count(*)::int FROM web_ev WHERE event_name = 'web_download_click' AND ${IS_REAL_INSTALLER_SQL}) AS dl_clicks,
    (SELECT count(distinct anon_id)::int FROM web_ev WHERE event_name = 'web_download_click' AND ${IS_REAL_INSTALLER_SQL}) AS dl_clickers,
    (SELECT count(*)::int FROM web_ev WHERE event_name = 'web_download_click' AND ${IS_NON_INSTALLER_SQL}) AS nav_github_clicks,
    (SELECT count(distinct anon_id)::int FROM web_ev WHERE event_name = 'web_download_click' AND ${IS_NON_INSTALLER_SQL}) AS nav_github_clickers
),
installer_web_clicks AS (
  SELECT
    anon_id,
    created_at,
    props->>'ip_hash' AS ip_hash,
    ${normOsSql} AS os_norm,
    coalesce(nullif(props->>'target', ''), 'unknown') AS target,
    coalesce(nullif(props->>'utm_source', ''), nullif(props->>'src', ''), 'direct') AS utm_source,
    coalesce(nullif(props->>'ref_host', ''), nullif(props->>'referrer_host', ''), 'direct') AS ref_host,
    coalesce(nullif(props->>'path', ''), '/') AS path
  FROM web_ev
  WHERE event_name = 'web_download_click' AND ${IS_REAL_INSTALLER_SQL}
),
first_seen_desktop_info AS (
  SELECT DISTINCT ON (d.anon_id)
    d.anon_id,
    f.first_at,
    d.props->>'ip_hash' AS ip_hash,
    ${normDeskOsSql.replaceAll('props->>', 'd.props->>').replaceAll('platform', 'd.platform')} AS os_norm,
    coalesce(nullif(btrim(d.props->>'install_channel'), ''), 'unknown') AS install_channel
  FROM first_seen f
  JOIN public.analytics_events d
    ON d.anon_id = f.anon_id
   AND d.platform NOT IN ('web','web_desktop','web_mobile')
   AND d.event_name NOT LIKE 'web_%'
   AND d.created_at >= f.first_at
   AND d.created_at <= f.first_at + interval '30 minutes'
   AND d.props->>'ip_hash' ~ '^[a-f0-9]{12}$'
  WHERE f.first_at >= now() - interval '${days} days'
  ORDER BY d.anon_id, d.created_at ASC
),
click_install_matches AS (
  SELECT DISTINCT ON (d.anon_id)
    d.anon_id AS desktop_anon_id,
    c.anon_id AS web_anon_id,
    c.utm_source,
    c.ref_host,
    c.path,
    c.target,
    d.os_norm,
    d.install_channel,
    EXTRACT(EPOCH FROM (d.first_at - c.created_at))::int AS lag_sec
  FROM first_seen_desktop_info d
  JOIN installer_web_clicks c
    ON c.ip_hash = d.ip_hash
   AND c.os_norm = d.os_norm
   AND c.ip_hash ~ '^[a-f0-9]{12}$'
   AND d.first_at >= c.created_at
   AND d.first_at <= c.created_at + interval '30 minutes'
  ORDER BY d.anon_id, c.created_at DESC
)
SELECT jsonb_pretty(jsonb_build_object(
  'windowDays', ${days},
  'generatedAt', to_char(now() AT TIME ZONE 'Asia/Shanghai', 'YYYY-MM-DD HH24:MI:SS'),
  'excludeSmoke', ${includeSmoke ? 'false' : 'true'},
  'smokeFilteredEvents', (
    SELECT count(*)::int FROM raw_recent
    WHERE coalesce(props->>'utm_source', '') = 'smoke_test' OR coalesce(props->>'src', '') = 'smoke_test' OR coalesce(props->>'smoke', '') = 'true'
  ),
  'dailyTrend', coalesce((
    SELECT jsonb_agg(jsonb_build_object(
      'date', to_char(ds.day, 'YYYY-MM-DD'),
      'webPv', coalesce(wd.web_pv, 0),
      'webUv', coalesce(wd.web_uv, 0),
      'webDownloads', coalesce(wd.web_downloads, 0),
      'desktopDau', coalesce(dd.desktop_dau, 0),
      'desktopEvents', coalesce(dd.desktop_events, 0)
    ) ORDER BY ds.day ASC)
    FROM day_series ds
    LEFT JOIN web_daily wd ON wd.day = ds.day
    LEFT JOIN desk_daily dd ON dd.day = ds.day
  ), '[]'::jsonb),
  'recentEvents', coalesce((
    SELECT jsonb_agg(jsonb_build_object(
      'createdAt', created_at_txt,
      'scope', scope,
      'eventName', event_name,
      'platform', platform,
      'appVersion', app_version,
      'path', path,
      'city', city,
      'os', os_norm,
      'browser', browser,
      'utmSource', utm_source
    ) ORDER BY created_at DESC)
    FROM (
      SELECT
        created_at,
        to_char(created_at AT TIME ZONE 'Asia/Shanghai', 'YYYY-MM-DD HH24:MI:SS') AS created_at_txt,
        CASE
          WHEN platform IN ('web', 'web_desktop', 'web_mobile') OR event_name LIKE 'web_%' THEN 'web'
          ELSE 'desktop'
        END AS scope,
        coalesce(event_name, '') AS event_name,
        coalesce(platform, '') AS platform,
        coalesce(app_version, '') AS app_version,
        coalesce(left(props->>'path', 80), '') AS path,
        coalesce(left(props->>'city', 40), '') AS city,
        coalesce(left(${normOsSql}, 40), '') AS os_norm,
        coalesce(left(props->>'browser', 40), '') AS browser,
        coalesce(left(coalesce(nullif(props->>'utm_source', ''), nullif(props->>'src', '')), 40), '') AS utm_source
      FROM recent
      ORDER BY created_at DESC
      LIMIT 20
    ) re
  ), '[]'::jsonb),
  'webFunnel', jsonb_build_object(
    'country', ${webTop('country')}, 'province', ${webTop('province')}, 'city', ${webTop('city')},
    'os', ${top('web_ev', normOsSql, "event_name='web_pv'")}, 'browser', ${webTop('browser')}, 'referrerHost', ${webTop('referrer_host')},
    'network', (SELECT jsonb_build_object('uniqueIps', count(distinct props->>'ip_hash'),
      'uvPerIp', round(count(distinct anon_id)::numeric/nullif(count(distinct props->>'ip_hash'),0),2))
      FROM web_ev WHERE props->>'ip_hash' ~ '^[a-f0-9]{12}$'),
    'engage', (SELECT jsonb_build_object('samples',count(*),
      'avgDwellSec',round(avg(case when props->>'dwell_sec' ~ '^[0-9]{1,4}$' then least(1800,(props->>'dwell_sec')::int) end),1),
      'avgScrollPct',round(avg(case when props->>'max_scroll_pct' ~ '^[0-9]{1,3}$' then least(100,(props->>'max_scroll_pct')::int) end),1))
      FROM web_ev WHERE event_name='web_engage'),
    'mobileCopies', (SELECT count(*) FROM web_ev WHERE event_name='web_mobile_copy_link'),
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
      SELECT jsonb_agg(jsonb_build_object('source', src, 'pv', pv, 'uv', uv, 'downloads', downloads, 'dlClickers', dl_clickers) ORDER BY uv DESC, pv DESC)
      FROM (
        SELECT coalesce(nullif(props->>'utm_source', ''), nullif(props->>'src', ''), 'direct') AS src,
               count(*) FILTER (WHERE event_name = 'web_pv')::int AS pv,
               count(distinct anon_id)::int AS uv,
               count(*) FILTER (WHERE event_name = 'web_download_click' AND ${IS_REAL_INSTALLER_SQL})::int AS downloads,
               count(distinct anon_id) FILTER (WHERE event_name = 'web_download_click' AND ${IS_REAL_INSTALLER_SQL})::int AS dl_clickers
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
      'navAndGithubClicks', (SELECT nav_github_clicks FROM web_uv_base),
      'navAndGithubClickers', (SELECT nav_github_clickers FROM web_uv_base),
      'nonInstallerByTarget', coalesce((
        SELECT jsonb_object_agg(tgt, cnt)
        FROM (
          SELECT coalesce(nullif(props->>'target', ''), 'unknown') AS tgt, count(*)::int AS cnt
          FROM web_ev WHERE event_name = 'web_download_click' AND ${IS_NON_INSTALLER_SQL} GROUP BY 1
        ) ni
      ), '{}'::jsonb),
      'byTarget', coalesce((
        SELECT jsonb_object_agg(tgt, cnt)
        FROM (
          SELECT coalesce(nullif(props->>'target', ''), 'unknown') AS tgt, count(*)::int AS cnt
          FROM web_ev WHERE event_name = 'web_download_click' AND ${IS_REAL_INSTALLER_SQL} GROUP BY 1
        ) dt
      ), '{}'::jsonb),
      'byPlacement', coalesce((
        SELECT jsonb_object_agg(pl, cnt)
        FROM (
          SELECT coalesce(nullif(props->>'placement', ''), 'unknown') AS pl, count(*)::int AS cnt
          FROM web_ev WHERE event_name = 'web_download_click' AND ${IS_REAL_INSTALLER_SQL} GROUP BY 1
        ) dp
      ), '{}'::jsonb)
    ),
    'badgeShare', jsonb_build_object(
      'challengeStart', (SELECT count(*) FROM web_ev WHERE event_name='web_challenge_start'),
      'postChallengeDownloads', (SELECT count(*) FROM web_ev WHERE event_name='web_download_click'
        AND props->>'challengeStage' IN ('challenge_done','save_card','copy_link')
        AND props->>'target' IN ('win_exe','win_zip','mac_dmg','ms_store','github_releases')),
      'challengeVisit', (SELECT count(*)::int FROM web_ev WHERE event_name = 'web_badge_share' AND props->>'action' = 'challenge_visit'),
      'challengeDone', (SELECT count(*)::int FROM web_ev WHERE event_name = 'web_badge_share' AND props->>'action' = 'challenge_done'),
      'saveCard', (SELECT count(*)::int FROM web_ev WHERE event_name = 'web_badge_share' AND props->>'action' = 'save_card'),
      'copyLink', (SELECT count(*)::int FROM web_ev WHERE event_name = 'web_badge_share' AND props->>'action' = 'copy_link'),
      'uniquePlayers', (SELECT count(distinct anon_id)::int FROM web_ev WHERE event_name = 'web_badge_share')
    ),
    'demoFunnel', jsonb_build_object(
      'overall', (
        SELECT jsonb_build_object(
          'viewUv', count(distinct anon_id) FILTER (WHERE event_name = 'web_demo_action' AND props->>'action' = 'section_view')::int,
          'interactUv', count(distinct anon_id) FILTER (WHERE event_name = 'web_demo_action' AND coalesce(props->>'action','') NOT IN ('section_view','auto_preview','roam_auto_start'))::int,
          'interactEvents', count(*) FILTER (WHERE event_name = 'web_demo_action' AND coalesce(props->>'action','') NOT IN ('section_view','auto_preview','roam_auto_start'))::int,
          'attributedDlUv', count(distinct anon_id) FILTER (WHERE event_name = 'web_download_click' AND ${IS_REAL_INSTALLER_SQL} AND coalesce(props->>'demo_last_section','') <> '')::int,
          'attributedDlClicks', count(*) FILTER (WHERE event_name = 'web_download_click' AND ${IS_REAL_INSTALLER_SQL} AND coalesce(props->>'demo_last_section','') <> '')::int,
          'dlConversionPct', CASE
            WHEN count(distinct anon_id) FILTER (WHERE event_name = 'web_demo_action' AND coalesce(props->>'action','') NOT IN ('section_view','auto_preview','roam_auto_start')) > 0
            THEN round(
              count(distinct anon_id) FILTER (WHERE event_name = 'web_download_click' AND ${IS_REAL_INSTALLER_SQL} AND coalesce(props->>'demo_last_section','') <> '')::numeric * 100.0 /
              count(distinct anon_id) FILTER (WHERE event_name = 'web_demo_action' AND coalesce(props->>'action','') NOT IN ('section_view','auto_preview','roam_auto_start'))::numeric,
              1
            )
            ELSE 0
          END
        ) FROM web_ev
      ),
      'bySection', coalesce((
        SELECT jsonb_agg(jsonb_build_object(
          'section', s.sec,
          'viewUv', coalesce(d.view_uv, 0),
          'interactUv', coalesce(d.interact_uv, 0),
          'interactEvents', coalesce(d.interact_events, 0),
          'attributedDlUv', coalesce(dl.dl_uv, 0),
          'attributedDlClicks', coalesce(dl.dl_clicks, 0),
          'dlConversionPct', CASE WHEN coalesce(d.interact_uv, 0) > 0 THEN round(coalesce(dl.dl_uv, 0)::numeric * 100.0 / d.interact_uv::numeric, 1) ELSE 0 END
        ) ORDER BY s.ord ASC)
        FROM (VALUES ('hero',1),('folders',2),('switch',3),('visit',4),('skeleton',5)) s(sec, ord)
        LEFT JOIN (
          SELECT coalesce(props->>'section', '') AS sec,
                 count(distinct anon_id) FILTER (WHERE props->>'action' = 'section_view')::int AS view_uv,
                 count(distinct anon_id) FILTER (WHERE coalesce(props->>'action','') NOT IN ('section_view','auto_preview','roam_auto_start'))::int AS interact_uv,
                 count(*) FILTER (WHERE coalesce(props->>'action','') NOT IN ('section_view','auto_preview','roam_auto_start'))::int AS interact_events
          FROM web_ev
          WHERE event_name = 'web_demo_action'
          GROUP BY 1
        ) d ON d.sec = s.sec
        LEFT JOIN (
          SELECT coalesce(props->>'demo_last_section', '') AS sec,
                 count(distinct anon_id)::int AS dl_uv,
                 count(*)::int AS dl_clicks
          FROM web_ev
          WHERE event_name = 'web_download_click' AND ${IS_REAL_INSTALLER_SQL} AND coalesce(props->>'demo_last_section','') <> ''
          GROUP BY 1
        ) dl ON dl.sec = s.sec
      ), '[]'::jsonb),
      'topActions', ${top('web_ev', "(coalesce(props->>'section','unknown')) || '/' || (coalesce(props->>'action','unknown'))", "event_name='web_demo_action'")},
      'fxModes', ${top('web_ev', "props->>'mode'", "event_name='web_demo_action' AND props->>'section'='switch'")}
    )
  ),
  'clickToInstallFunnel', jsonb_build_object(
    'windowMinutes', 30,
    'installerClicks', (SELECT count(*)::int FROM installer_web_clicks),
    'installerClickers', (SELECT count(distinct anon_id)::int FROM installer_web_clicks),
    'matchedInstalls', (SELECT count(*)::int FROM click_install_matches),
    'clickToInstallRatePct', (
      SELECT CASE
        WHEN (SELECT count(distinct anon_id) FROM installer_web_clicks) > 0
        THEN round(
          (SELECT count(*)::numeric FROM click_install_matches) * 100.0 /
          (SELECT count(distinct anon_id)::numeric FROM installer_web_clicks),
          1
        )
        ELSE 0
      END
    ),
    'medianLagSec', (
      SELECT coalesce(round((percentile_cont(0.5) WITHIN GROUP (ORDER BY lag_sec))::numeric, 1), 0)
      FROM click_install_matches
    ),
    'bySource', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'utmSource', s.utm_source,
        'refHost', s.ref_host,
        'clickers', s.clickers,
        'matchedInstalls', coalesce(m.installs, 0),
        'installRatePct', CASE WHEN s.clickers > 0 THEN round(coalesce(m.installs, 0)::numeric * 100.0 / s.clickers::numeric, 1) ELSE 0 END
      ) ORDER BY coalesce(m.installs, 0) DESC, s.clickers DESC)
      FROM (
        SELECT utm_source, ref_host, count(distinct anon_id)::int AS clickers
        FROM installer_web_clicks
        GROUP BY 1, 2
      ) s
      LEFT JOIN (
        SELECT utm_source, ref_host, count(*)::int AS installs
        FROM click_install_matches
        GROUP BY 1, 2
      ) m ON m.utm_source = s.utm_source AND m.ref_host = s.ref_host
    ), '[]'::jsonb),
    'byPath', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'path', p.path,
        'clickers', p.clickers,
        'matchedInstalls', coalesce(m.installs, 0),
        'installRatePct', CASE WHEN p.clickers > 0 THEN round(coalesce(m.installs, 0)::numeric * 100.0 / p.clickers::numeric, 1) ELSE 0 END
      ) ORDER BY coalesce(m.installs, 0) DESC, p.clickers DESC)
      FROM (
        SELECT path, count(distinct anon_id)::int AS clickers
        FROM installer_web_clicks
        GROUP BY 1
      ) p
      LEFT JOIN (
        SELECT path, count(*)::int AS installs
        FROM click_install_matches
        GROUP BY 1
      ) m ON m.path = p.path
    ), '[]'::jsonb)
  ),
  'desktopFunnel', jsonb_build_object(
    'devices', (SELECT jsonb_build_object(
      'new',count(*) FILTER (WHERE first_at >= now()-interval '${days} days'),
      'returning',count(*) FILTER (WHERE first_at < now()-interval '${days} days'))
      FROM first_seen JOIN (SELECT DISTINCT anon_id FROM desk_ev) a USING(anon_id)),
    'retention', (SELECT jsonb_object_agg(metric,jsonb_build_object('eligible',eligible,'returned',returned,
      'ratePct',round(100.0*returned/nullif(eligible,0),1))) FROM retention),
    'online', ${deskTop('app_heartbeat', "props->>'online'")},
    'petCounts', ${deskTop('app_heartbeat', "props->>'pets'")},
    'keys', ${deskTop('app_heartbeat', "props->>'keys'")},
    'breeds', ${deskTop('cat_breed_switch', "props->>'to'")},
    'scales', ${deskTop('pet_scale_change', "props->>'scalePct'")},
    'actions', ${deskTop('plugin_action', "(props->>'pluginId') || '/' || (props->>'action')")},
    'updateFailures', ${deskTop('hot_update_apply_fail', "(props->>'targetVersion') || '/' || (props->>'reason')")},
    'updateSuccesses', ${deskTop('hot_update_apply_ok', "props->>'targetVersion'")},
    'errors', ${deskTop('client_js_error', "props->>'name'")},
    'signals', (SELECT jsonb_build_object(
      'heartbeats',count(*) FILTER (WHERE event_name='app_heartbeat'),
      'workshopUses',count(*) FILTER (WHERE event_name='plugin_action'),
      'applyOk',count(*) FILTER (WHERE event_name='hot_update_apply_ok'),
      'applyFail',count(*) FILTER (WHERE event_name='hot_update_apply_fail'),
      'jsErrors',count(*) FILTER (WHERE event_name='client_js_error')) FROM desk_ev),
    'totalEvents', (SELECT count(*)::int FROM desk_ev),
    'activeDevices', (SELECT count(distinct anon_id)::int FROM desk_ev),
    'byPlatform', coalesce((
      SELECT jsonb_object_agg(platform, cnt)
      FROM (SELECT platform, count(distinct anon_id)::int AS cnt FROM desk_ev GROUP BY 1) x
    ), '{}'::jsonb),
    'byInstallChannel', coalesce((
      SELECT jsonb_object_agg(ch, cnt)
      FROM (
        SELECT coalesce(nullif(props->>'install_channel', ''), 'unknown') AS ch,
               count(distinct anon_id)::int AS cnt
        FROM desk_ev
        WHERE event_name = 'app_boot'
        GROUP BY 1
      ) ic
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

function runReport() {
  if (rawArgs.includes('--sql')) return console.log(sql);
  const out = execFileSync(
    'ssh',
    ['jiandian', 'docker exec -i black-cat-pet-db-1 psql -X -v ON_ERROR_STOP=1 -U postgres -d pet_social -At'],
    { input: sql, encoding: 'utf8', timeout: 20000 },
  ).trim();

  const data = JSON.parse(out);
  if (jsonOnly) return console.log(out);

  const wf = data.webFunnel || {};
  const df = data.desktopFunnel || {};
  const dl = wf.downloads || {};
  const bs = wf.badgeShare || {};
  const dfWeb = wf.demoFunnel || {};
  const toolTotalUses = (wf.byTool || []).reduce((acc, item) => acc + (item.total || 0), 0);

  console.log(`=== 摸摸鱼 Momoyu 产品漏斗报告（近 ${data.windowDays} 天 · ${data.generatedAt}）===`);
  console.log(
    `[过滤口径] ${data.excludeSmoke ? '已默认剔除 utm_source=smoke_test' : '包含冒烟测试数据'}（窗口内冒烟记录：${data.smokeFilteredEvents || 0} 条）`,
  );
  console.log('');
  console.log('【一、官网漏斗】');
  console.log('地域与终端', wf.country, wf.province, wf.city, wf.os, wf.browser, wf.referrerHost);
  console.log('网络与停留', wf.network, wf.engage, '手机复制', wf.mobileCopies, '挑战', bs);
  console.log(
    `- 总浏览 PV: ${wf.pv || 0} | 独立访客 UV: ${wf.uv || 0} | 真实安装包点击: ${dl.totalClicks || 0}（${dl.uniqueClickers || 0} 人，转化率 ${dl.conversionRatePct || 0}%）| 导航/GitHub 点击: ${dl.navAndGithubClicks || 0}`,
  );
  const c2i = data.clickToInstallFunnel || {};
  console.log(
    `- 点击→首装归因(${c2i.windowMinutes || 30}m): 安装包点击人 ${c2i.installerClickers || 0} → 匹配首装桌面设备 ${c2i.matchedInstalls || 0}（首装率 ${c2i.clickToInstallRatePct || 0}%，中位耗时 ${c2i.medianLagSec || 0}s）`,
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
  if (dfWeb.overall) {
    const ov = dfWeb.overall;
    console.log(
      `- 试玩漏斗: 曝光 ${ov.viewUv || 0} UV → 主动互动 ${ov.interactUv || 0} UV (${ov.interactEvents || 0} 次) → 试玩归因下载 ${ov.attributedDlUv || 0} UV (${ov.dlConversionPct || 0}%)`,
    );
  }
  console.log('');
  console.log('【二、桌面端漏斗】');
  console.log('设备与留存', df.devices, df.retention, '行为与异常', df.signals);
  console.log(
    `- 活跃设备: ${df.activeDevices || 0} | 总事件: ${df.totalEvents || 0} | 平台分布: ${JSON.stringify(df.byPlatform || {})}`,
  );
  console.log(`- 客户端版本分布(设备): ${JSON.stringify(df.byAppVersion || {})}`);
  console.log('');
  console.log('--- JSON 明细 ---');
  console.log(out);
}
runReport();
