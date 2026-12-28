# 《合成大摸鱼》微信小游戏同源工程

本目录为官网 H5《合成大摸鱼》的微信小游戏同源封壳工程，100% 复用 `src/play-merge-cat/core/` 的零 DOM 物理引擎、8 阶三猫（黑米 / 花卷 / 奶盖）合成状态机、Canvas 2D 渲染器与「今日摸鱼段位证」海报绘制器。

## 1. 打包同源核心与三猫贴图

在仓库根目录执行：

```bash
npm run build:wechat-game
# 或直接执行
node scripts/build-wechat-game.mjs
```

执行后将自动生成：
- `wechat-game/dist-core/index.js`（CommonJS 单文件，可直接被 `game.js` `require`）
- `wechat-game/trio-avatars/{black,calico,ragdoll}.webp`（由构建脚本同步的现行官方黑米、花卷、奶盖 512×512 高清原图）

## 2. 微信开发者工具导入与真机调试

1. 打开「微信开发者工具」，选择「小游戏」→「导入项目」。
2. 项目目录选择本仓库的 `wechat-game/`。
3. AppID 填写已在微信公众平台注册的小游戏 AppID（本地体验可先选测试号）。
4. 在 `wechat-game/adapters/wxPlatform.js` 中：
   - 已内置 `navigateToMiniProgramAppIdList: ["wx55169ebbdfcda001"]` 跳转「桌角有只猫」预留能力；
   - 流量主开通后，填入 `adSlots.bannerAdUnitId` 与 `adSlots.rewardedVideoAdUnitId` 即可启用广告位。
5. 点击「真机调试」扫码即可在微信内实测触控投放、大卡片转发挑衅搭子、段位证保存相册。
