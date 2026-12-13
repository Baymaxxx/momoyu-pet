/**
 * #15 零水印暖纸简历生成器（resume-studio · 严格仅官网 /tools/resume/）
 * 严格对齐 wave2-free-tools-design-spec.md 第 3 节：
 * - 两套克制高级模板：商务墨黑 (classic，默认纯白) | 极简暖纸 (cream，极浅象牙暖纸 + 纯白省墨勾选)
 * - 铁血禁令：0 技能进度条/星星、0 粗侧栏、0 卡通猫入纸、0 导出水印页脚、0 Lorem/John Doe 占位符
 * - 内置两套 100% 干净中文脱敏示范：春招应届示范 (campus) & 社招精简示范 (experienced)
 */

export const RESUME_TEMPLATES = [
  {
    id: 'classic',
    name: '商务墨黑',
    subtitle: '大厂 / 金融 / 国企 ATS 稳重满分',
    paperBg: '#FFFFFF',
    ink: '#1A1A1A',
    subInk: '#4A4A4A',
    mutedInk: '#666666',
    rule: '#D4D4D4',
    accent: '#1A1A1A',
    accentBar: false,
  },
  {
    id: 'cream',
    name: '极简暖纸',
    subtitle: '产品 / 设计 / 内容 / 新消费高级辨识度',
    paperBg: '#FDFBF7',
    ink: '#27201B',
    subInk: '#54483F',
    mutedInk: '#76695E',
    rule: '#DED4C7',
    accent: '#C94B1E',
    accentBar: true,
  },
];

export function createCampusResumePreset() {
  return {
    schemaVersion: 1,
    templateId: 'classic',
    printWhitePaper: false,
    compactLevel: 0, // 0=舒适, 1=微收紧, 2=紧凑, 3=极紧凑
    showPhoto: false,
    photoDataUrl: '',
    basics: {
      name: '林知夏',
      role: '产品经理（2027 届春招应届）',
      phone: '138-0013-8024',
      email: 'linzhixia@mail.example.com',
      city: '上海 · 可随时到岗',
      extra: '个人作品集：portfolio.example.com',
    },
    education: [
      {
        id: 'edu-1',
        school: '华东理工大学',
        degree: '信息管理与信息系统 · 本科',
        period: '2023.09 - 2027.06',
        detail: 'GPA 3.78 / 4.0（专业前 8%），国家励志奖学金；主修数据结构、人机交互与商业数据分析',
      },
    ],
    experiences: [
      {
        id: 'exp-1',
        org: '星尘互联科技有限公司',
        role: '效率工具产品实习生',
        period: '2026.06 - 2026.10',
        bullets: [
          '负责桌面轻工具新手引导改版，通过 30 秒分步卡片将首日核心功能触达率由 41% 提升至 63%。',
          '梳理用户反馈工单 420+ 条，推动上线「离线一键压缩」与「发票 4合1 拼版」两项高频需求，次周留存提升 9.4 个百分点。',
          '搭建漏斗分析看板并与设计、研发推进 6 个迭代版本按期交付，线上严重缺陷数为 0。',
        ],
      },
      {
        id: 'exp-2',
        org: '青禾校园数字工作室',
        role: '产品策划负责人',
        period: '2025.03 - 2026.05',
        bullets: [
          '从 0 到 1 主导校内二手书与自习室空位查询小程序，累计服务校内同学 6,800+ 人，学期峰值日活 1,100+。',
          '设计免登录直查路径，将首次查座操作步骤由 5 步压缩至 2 步，页面跳失率下降 28%。',
        ],
      },
    ],
    projects: [
      {
        id: 'prj-1',
        name: '极简离线办公工坊（独立策划与原型）',
        role: '独立产品设计',
        period: '2026.08 - 2026.11',
        bullets: [
          '针对求职与报销场景对隐私的顾虑，规划纯本地免上传网页工具集，支持图片精准瘦身与标准 A4 排版打印。',
          '邀请 25 名应届同学参与可用性走查，精简 40% 冗余配置项，平均任务完成时长缩短至 38 秒。',
        ],
      },
      {
        id: 'prj-2',
        name: '校园自习效率与专注节奏调研课题',
        role: '课题组长',
        period: '2025.09 - 2026.01',
        bullets: [
          '回收有效问卷 640 份并完成 18 场深度访谈，输出《轻量化学习工具留存动因报告》获校级优秀结题。',
          '提炼「低门槛单任务启动」与「视觉正向盖章反馈」两条核心原则，并应用于后续原型验证。',
        ],
      },
    ],
    skills: [
      '产品与原型：熟练使用 Figma、Axure、墨刀绘制交互原型与 PRD，具备移动端与桌面端跨端体验意识。',
      '数据与技术：掌握 SQL 数据提取与漏斗归因分析，了解 HTML / CSS 与基础前端实现边界，沟通高效。',
      '荣誉与语言：大学英语六级（CET-6 586 分），全国大学生电子商务创新大赛省级二等奖。',
    ],
  };
}

export function createExperiencedResumePreset() {
  return {
    schemaVersion: 1,
    templateId: 'cream',
    printWhitePaper: false,
    compactLevel: 0,
    showPhoto: false,
    photoDataUrl: '',
    basics: {
      name: '陈远舟',
      role: '高级前端工程师 · 跨端体验方向',
      phone: '139-0013-9052',
      email: 'chenyuanzhou@mail.example.com',
      city: '北京 · 5 年工作经验',
      extra: '博客：notes.example.com',
    },
    education: [
      {
        id: 'edu-1',
        school: '南京航空航天大学',
        degree: '软件工程 · 本科',
        period: '2017.09 - 2021.06',
        detail: '校级优秀毕业生；本科期间参与 Web 图形渲染与工程化提效课题研究',
      },
    ],
    experiences: [
      {
        id: 'exp-1',
        org: '明镜数字协作科技',
        role: '高级前端研发工程师',
        period: '2023.07 - 至今',
        bullets: [
          '主导桌面端与 Web 端统一设计系统落地，沉淀 34 个可访问性组件与自动化视觉回归流水线，页面交付效率提升 35%。',
          '重构核心文档编辑器大表格渲染链路，采用分片调度与虚拟列表，万行数据滚动帧率由 24 FPS 提升至稳定 60 FPS。',
          '推动静态资源按需分包与离线缓存策略，首屏可交互时间（TTI）从 2.8s 降至 1.1s，月度 Crash-Free 达 99.94%。',
        ],
      },
      {
        id: 'exp-2',
        org: '禾风新消费品牌集团',
        role: '前端研发工程师',
        period: '2021.07 - 2023.06',
        bullets: [
          '负责会员商城 H5 与运营活动搭建平台，支持双十一峰值 4.2 万 QPS 平稳运行，核心下单链路转化率提升 6.8%。',
          '设计可视化模板校验工具，自动拦截断链、溢出版面与低对比度配置，活动上线前返工率降低 52%。',
        ],
      },
    ],
    projects: [
      {
        id: 'prj-1',
        name: '纯本地离线文档与图片处理引擎',
        role: '架构负责人',
        period: '2025.02 - 2026.06',
        bullets: [
          '基于浏览器原生线程隔离与流式压缩，实现 0 字节上传的批量图片压缩、PDF 拼版与标准 A4 印刷导出，日均处理文件 12 万+。',
          '建立零依赖轻量化构建规范，核心运行时压缩后控制在 40 KB 内，兼容主流桌面与移动浏览器。',
        ],
      },
      {
        id: 'prj-2',
        name: '多端协同设计语言与自动化体验巡检平台',
        role: '核心共建者',
        period: '2024.01 - 2025.01',
        bullets: [
          '制定亮暗双主题色彩对比度基线与 4 档响应式断点规范，接入构建期自动校验，消除线上布局溢出事故。',
          '沉淀跨团队组件性能基线，推动 14 个核心业务页平均包体下降 38%，研发联调沟通成本降低近一半。',
        ],
      },
    ],
    skills: [
      '核心栈：TypeScript、Vue / React、Vite、Web 图形与打印排版、浏览器性能诊断与跨端桌面应用开发。',
      '工程化：擅长自动化端到端测试、组件库架构治理、无障碍对比度校验与高稳定性发布体系建设。',
      '协作与沉淀：带领 4 人前端小组完成 3 次核心架构演进，主导团队代码评审规范与新人上手指南建设。',
    ],
  };
}

export function normalizeResumeState(raw) {
  const def = createCampusResumePreset();
  const s = raw && typeof raw === 'object' ? raw : {};
  const b = s.basics && typeof s.basics === 'object' ? s.basics : {};

  return {
    schemaVersion: 1,
    templateId: s.templateId === 'cream' ? 'cream' : 'classic',
    printWhitePaper: Boolean(s.printWhitePaper),
    compactLevel: Math.max(0, Math.min(3, Math.floor(Number(s.compactLevel) || 0))),
    showPhoto: Boolean(s.showPhoto),
    photoDataUrl: typeof s.photoDataUrl === 'string' && s.photoDataUrl.startsWith('data:image/') ? s.photoDataUrl : '',
    basics: {
      name: String(b.name ?? def.basics.name).slice(0, 24),
      role: String(b.role ?? def.basics.role).slice(0, 48),
      phone: String(b.phone ?? def.basics.phone).slice(0, 28),
      email: String(b.email ?? def.basics.email).slice(0, 48),
      city: String(b.city ?? def.basics.city).slice(0, 32),
      extra: String(b.extra ?? def.basics.extra).slice(0, 56),
    },
    education: Array.isArray(s.education)
      ? s.education.map((e, idx) => ({
          id: String(e?.id || `edu-${idx + 1}`),
          school: String(e?.school || '').slice(0, 40),
          degree: String(e?.degree || '').slice(0, 48),
          period: String(e?.period || '').slice(0, 32),
          detail: String(e?.detail || '').slice(0, 140),
        }))
      : def.education,
    experiences: Array.isArray(s.experiences)
      ? s.experiences.map((ex, idx) => ({
          id: String(ex?.id || `exp-${idx + 1}`),
          org: String(ex?.org || '').slice(0, 44),
          role: String(ex?.role || '').slice(0, 40),
          period: String(ex?.period || '').slice(0, 32),
          bullets: Array.isArray(ex?.bullets)
            ? ex.bullets.map((x) => String(x || '').trim()).filter(Boolean)
            : [],
        }))
      : def.experiences,
    projects: Array.isArray(s.projects)
      ? s.projects.map((p, idx) => ({
          id: String(p?.id || `prj-${idx + 1}`),
          name: String(p?.name || '').slice(0, 48),
          role: String(p?.role || '').slice(0, 36),
          period: String(p?.period || '').slice(0, 32),
          bullets: Array.isArray(p?.bullets)
            ? p.bullets.map((x) => String(x || '').trim()).filter(Boolean)
            : [],
        }))
      : def.projects,
    skills: Array.isArray(s.skills)
      ? s.skills.map((x) => String(x || '').trim()).filter(Boolean)
      : def.skills,
  };
}
