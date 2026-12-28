# 隐私政策 / Privacy Policy — 摸摸鱼（Momoyu）

最后更新 / Last updated: 2026-12-28

> **官方身份与防同名声明**：本项目唯一官方主站为 lingjidan.cn，唯一开源仓库为 github.com/Baymaxxx/momoyu-pet，未接入 Google Analytics（gtag）等任何第三方统计 SDK，与「悦嘉科技」及市面上同名计时器、动态壁纸软件无任何关联。

## 中文说明

**摸摸鱼（Momoyu）** 是一款开源（MIT 协议）跨平台桌面宠物伴侣软件，并提供同名 Chrome 浏览器扩展（**Momoyu - 网页桌宠、敲键盘猫咪与书签助手 / Momoyu - Typing Cat Desktop Pet & Bookmarks**）。我们严格坚持「最小数据、本地优先、零广告追踪」原则：

1. **绝不记录或上传任何按键内容**：
   - 本地监听键盘与鼠标事件**仅用于驱动桌面端或浏览器网页中的小猫实时拍键盘动作、眼球跟随与本地敲键频率（CPM）推导状态**（如「专心敲字中 / 发呆摸鱼中」）。
   - 任何按键字符、表单输入内容、剪贴板内容、屏幕画面、窗口标题或浏览历史**均不会离开你的设备**，也不会上传至任何服务器。
   - 检测到密码框、信用卡或验证码输入框时自动启用隐私保护，小猫立即闭眼并暂停按键动作响应。
2. **Chrome 浏览器扩展「个人书签管理」100% 本地处理**：
   - Chrome 扩展申请 `activeTab`、`bookmarks`、`contextMenus`、`favicon`、`scripting`、`storage`、`tabs` 权限，仅用于在你的浏览器本地完成「右键收藏当前页」「在当前页弹出书签瞬搜浮层与切换已开标签（无需刷新已打开网页）」「本地站点图标展示」「个人书签目录整理、安全去重与 HTML/JSON 导出」。
   - **你的所有书签标题、网址、目录结构、星标、个人备注与域名隐藏黑名单均仅保存在你的本地浏览器（`chrome.bookmarks` 与 `chrome.storage.local`），绝不上传至任何服务器。**
   - Chrome 扩展默认**零外部网络请求**；仅当你主动点击授权「工位搭子联机」可选域名权限（`https://www.dianmm.site/*`）后，才会发起搭子串门通信，且可随时在扩展设置页一键撤销。
3. **匿名设备 ID 与好友串门数据（可选）**：
   - 启用「工位搭子」好友功能时，软件会在本机生成一个随机匿名宠物 ID 与密钥（macOS 存于 Keychain、Windows 使用 DPAPI 加密，**不要求手机号、邮箱或实名信息**）。
   - 仅在你主动添加好友并点击互动或发送悄悄话时，将你设定的昵称、猫种、当前状态与互动指令通过 HTTPS 发送至好友服务（`https://www.dianmm.site/black-cat/`），用于实时同步至你的好友桌面。
   - 你可随时在设置面板导出「小猫护照」或关闭/清空本地数据。
4. **匿名体验改进统计（可选，设置页一键开关）**：
   - 为优化功能优先级与展示百宝箱道具热度榜，软件默认通过匿名随机 ID 批量上报脱敏的功能事件（如打开的 Tab、百宝箱领用道具、捏脸保存状态），**绝不采集任何键盘按键内容、聊天正文、窗口标题或个人身份信息**。
   - 客户端统计在线时长与敲键次数档位、摸猫次数、换猫与缩放、工坊操作类别、更新结果及错误类型与行列号。官网统计设备与浏览器类别、来源域名、活动渠道、停留与滚动、挑战及下载和复制按钮点击。
   - 服务端在内存中离线估算国家、省、市，用服务器私有盐生成截断的 IP 哈希以估算独立访问量。统计表不保存明文 IP。哈希在同一盐下可关联，地域和人数均为估算。
   - 你可随时在设置页关闭客户端「匿名体验改进统计」开关，关闭后客户端不再发送统计请求。
5. **无广告、无第三方追踪 SDK**：
   - 本项目不包含任何广告 SDK 或第三方用户画像追踪器。
   - 全部源码与 GitHub Actions 构建流水线公开可审阅：[https://github.com/Baymaxxx/momoyu-pet](https://github.com/Baymaxxx/momoyu-pet)。

---

## English Summary

**Momoyu** is an open-source (MIT License) cross-platform desktop pet companion and Chrome extension (**Momoyu - Typing Cat Desktop Pet & Bookmarks**). The only official website is [https://lingjidan.cn/](https://lingjidan.cn/) and the only official open-source repository is [https://github.com/Baymaxxx/momoyu-pet](https://github.com/Baymaxxx/momoyu-pet); Momoyu does not integrate Google Analytics (gtag) or any third-party analytics SDK, and is completely unaffiliated with Yuejia Technology ("悦嘉科技") or any similarly named timer or live-wallpaper apps.

1. **Zero Keystroke Logging**: Keyboard and pointer events are processed strictly on-device to animate the cat, track cursor gaze, and estimate local typing cadence. **No keystroke text, form inputs, clipboard content, screen pixels, or browsing history are ever recorded or transmitted.** Password and sensitive payment/OTP fields automatically trigger privacy guard mode.
2. **100% Local Chrome Extension Bookmark Management**: In the Chrome extension, `activeTab`, `bookmarks`, `contextMenus`, `favicon`, `scripting`, `storage`, and `tabs` permissions are used solely on-device to save pages, inject the in-page Spotlight search/bookmark overlay into already-open tabs on user action without requiring a page reload, display locally cached site favicons, switch to already-open tabs, deduplicate with local backup, and export HTML/JSON snapshots. **Your bookmarks, notes, and site hide-list never leave your browser.** The extension makes zero external network calls by default; the optional `https://www.dianmm.site/*` host permission is requested only if you explicitly enable Work Buddy friend visits and can be revoked anytime.
3. **Optional Anonymous Friend Sync**: If you opt in to friend visits, the app generates a random anonymous device pet ID stored securely on your machine (macOS Keychain / Windows DPAPI) without requiring an email or phone number. Only your chosen display name, cat breed, mood label, and explicit friend interactions/whispers are transmitted over HTTPS to deliver cross-desktop animations.
4. **Optional Anonymous Feature Usage Statistics**: To rank Toolbox popularity and prioritize improvements, Momoyu sends minimal anonymous feature events (e.g., tab switches, plugin enables, studio saves) using a random local ID — **never keystroke content, chat messages, window titles, or personal identifiers**. You can turn this off anytime in Settings.
5. **No Ads or Third-Party Trackers**: Momoyu contains no ad networks or third-party tracking SDKs. Full source code and reproducible CI builds are publicly auditable at [https://github.com/Baymaxxx/momoyu-pet](https://github.com/Baymaxxx/momoyu-pet).

## Contact

- GitHub Issues: [https://github.com/Baymaxxx/momoyu-pet/issues](https://github.com/Baymaxxx/momoyu-pet/issues)
- Official Website: [https://lingjidan.cn/](https://lingjidan.cn/)
