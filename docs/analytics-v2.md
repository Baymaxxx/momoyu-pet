# 摸摸鱼埋点 v2 上线与回滚

仅供 v0.6.3 发版锁解除、生产变更获授权后执行。本次开发只在子分支提交。生产机只读核对日期为 2026-12-14。网关基线 SHA-256 为 `f350f8d73776408be54d8831fba12c70257cbef6b053756cf38626cbe18a9730`。仓库原先没有此网关源码，现存放在 `server/`。线上沿用 Node 22、pg 8.23.1、现有 Dockerfile、invite 资源和数据库函数。无表结构迁移。

## 1. 在主工作树合入并构建

确认工作树干净，已同步发布线，使用以下命令合入。出现冲突或测试失败时停止后续发布。

```sh
git switch main && git pull --ff-only && git merge --no-ff Baymaxxx/feat-analytics-full-v2
npm ci && npm ci --prefix server --registry=https://registry.npmjs.org/ --ignore-scripts
node --test scripts/test-analytics-v2.mjs scripts/test-telemetry-version.mjs
npm run build && ./node_modules/.bin/vite build --config vite.landing.config.ts
```

测试依赖本地 PostgreSQL 的 initdb、pg_ctl、psql。测试仅创建临时目录内的 Unix 套接字，不连接生产。按发布线流程推送合入结果。8797 读取主工作树的脚本，自有缓存约 5 分钟。本机已应用 `docs/orca-dashboard-analytics.patch`，其他机器在看板目录用 `patch -p1` 应用该文件。旧 JSON 不渲染新增卡片，回滚用 `patch -R -p1`，无需重启。

## 2. 先部署 jiandian 网关

核对基线，若线上已变更，先将差异带回子分支再测试。确认 Caddy 仍覆盖 X-Pet-Client-IP，网关 8080 不允许客户端直连。若代理只看到 CDN 地址，归属地与独立 IP 也只代表该代理。服务使用离线 ip2region 2.3.0 内存库，无外部查询。环境变量 ANALYTICS_IP_SALT 优先，默认读取 /run/secrets/analytics-ip-salt。缺失或不足 32 字符时阻止启动。部署只挂载到网关，不把盐打进镜像、构建上下文或版本库。

```sh
set -e
stage=$(ssh jiandian 'mktemp -d')
scp server/{gateway.cjs,package.json,package-lock.json} "jiandian:$stage/"
ssh jiandian "bash -se -- '$stage'" <<'REMOTE'
cd /opt/black-cat-pet
echo 'f350f8d73776408be54d8831fba12c70257cbef6b053756cf38626cbe18a9730  gateway.cjs' | sha256sum -c -
backup=backups/analytics-$(date +%Y%m%d-%H%M%S)
mkdir -p "$backup"
tar -cf "$backup/previous.tar" gateway.cjs deploy/{package.json,package-lock.json,compose.yaml}
echo "$backup"
docker image tag black-cat-pet-gateway:latest black-cat-pet-gateway:before-analytics
install -d -m 0700 /etc/momoyu
if ! test -s /etc/momoyu/analytics-ip-salt; then
  (umask 077; openssl rand -hex 32 > /etc/momoyu/analytics-ip-salt)
fi
chown 1000:1000 /etc/momoyu/analytics-ip-salt
chmod 0400 /etc/momoyu/analytics-ip-salt
cp "$1/gateway.cjs" .
cp "$1"/package*.json deploy/
sed -i '/^  gateway:$/,$ { /gateway-password:ro/a\      - /etc/momoyu/analytics-ip-salt:/run/secrets/analytics-ip-salt:ro
}' deploy/compose.yaml
dc() { docker compose --project-directory /opt/black-cat-pet -f deploy/compose.yaml "$@"; }
dc config -q
dc up -d --build --no-deps --wait gateway
dc exec -T gateway node -e "fetch('http://127.0.0.1:8080/health').then(async r=>{if(!r.ok||(await r.json()).status!=='ok')process.exit(1)})"
REMOTE
```

确认宿主使用官方镜像 node 的 UID 1000。若启用用户映射，按映射调整文件属主。失败时在远端根目录用 `tar -xf <上一步备份目录>/previous.tar` 还原，执行 `docker image tag black-cat-pet-gateway:before-analytics black-cat-pet-gateway:latest`，再运行 `docker compose --project-directory /opt/black-cat-pet -f deploy/compose.yaml up -d --no-build --no-deps --force-recreate --wait gateway`。不要重启数据库。

## 3. 官网双源和客户端

1. 先备份上海站点静态文件并记录 EdgeOne 现网部署 ID。两边使用同一份 dist-landing。上海先传带哈希的资源，最后覆盖 HTML。禁止 --delete，保留 downloads、hot-update 及其他独立目录。
   ```sh
   dest=jiandian:/opt/jiandian-workspace/apps/merchant-studio-immersive/deploy/site/momoyu/
   rsync -az --exclude='*.html' dist-landing/ "$dest" && rsync -az dist-landing/ "$dest"
   ```
2. 在现有 EdgeOne Pages 绑定 lingjidan.cn 的项目上传 dist-landing 根目录，核对预览资源后切换生产。仓库未提供可核实的项目 ID 或发布命令。刷新两端 HTML 缓存，核对 https://lingjidan.cn/ 和 https://www.dianmm.site/momoyu/ 的首页、tools/、invite/、privacy/ 及 JS 均为 200。异常时回退 EdgeOne 部署并恢复上海站点备份。
3. 桌面端走正常签名版本发布和灰度验证。商店版随安装包更新，不开启代码 OTA。回滚沿用现有客户端发布机制。
4. 双源各用 ?utm_source=smoke_test 验证挑战、复制、切换页面与下载。检查 /analytics/web 返回 200 且 ok=true、accepted>0。用 `node scripts/analytics-report.mjs 1 --include-smoke --json` 和默认输出对比，检查地域和终端、冒烟过滤、无明文地址，观察网关健康、错误率、内存、好友请求与客户端异常。确认 8797 刷新后展示新卡片。没有成熟样本时留存显示横线，满 1 和 7 个完整观察日后复查。

## 统计口径与限制

- 地域和终端排行按官网 PV。UV/IP 只用有哈希的官网事件。盐轮换会切断跨期关联，NAT、代理和 48 位截断碰撞均可能影响估算。
- 停留按每次页面浏览首次隐藏、离开或工坊路由切换结算，最多 1800 秒。复制统计点击。挑战 ID 串联同页开始、完赛、分享和下载，下载不等于安装。
- 新增按历史首次出现时间，回访为窗口之前已出现的活跃设备。D1/D7 分母是对应回访日在最近 N 个已结束上海自然日内的首见设备，分子是当日再次出现的同一匿名 ID。时间按服务端入库，离线补报可能跨日。
- 心跳为设备当日累计快照，每分钟保存，跳过超过两分钟的挂起间隔。退出尽力发送，强杀可能丢失末次。不要累加快照推算总时长。异常按窗口会话去重，最多 5 条，仅含标准错误类型和数字行列号。热更成功按主窗口健康确认的版本变化计，首次运行建立基线。工坊依赖现有插件成功提示，只提交枚举，静默操作或提示变更可能漏计。
