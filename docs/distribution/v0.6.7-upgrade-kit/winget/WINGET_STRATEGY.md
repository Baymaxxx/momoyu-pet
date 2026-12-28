# Windows 0.6.7 分发状态

截至 2026-12-28，Microsoft Store 和 Scoop 均已上线。WinGet 社区源已选 B 的标识和官网安装源，等待仓库管理员复核。对外使用商店产品 ID，避免把社区源 ID 当作已可用的安装入口。

## 商店优先

[Microsoft Store 产品 9MWJ1R4VJP6S](https://apps.microsoft.com/detail/9MWJ1R4VJP6S) 已分发 `MomoyuStudio.Momoyu` 版本 `0.6.7.0`。可用 `winget install 9MWJ1R4VJP6S`，建议明确指定来源。包身份见[商店更新说明](../msstore-0.6.7-release-notes.md)。

```powershell
winget show 9MWJ1R4VJP6S --source msstore
winget install 9MWJ1R4VJP6S --source msstore
Get-AppxPackage -Name MomoyuStudio.Momoyu | Select-Object Name, Version, Publisher
```

也可打开 `ms-windows-store://pdp/?productid=9MWJ1R4VJP6S`。这条路径由商店交付 MSIX，省去手动运行下载 EXE 时可能出现的 SmartScreen 蓝框。商店协议、账户提示、设备策略和分批推送仍可能影响安装。社区源 PR 的进度与商店无关。参见 [微软安装命令](https://learn.microsoft.com/en-us/windows/package-manager/winget/install)。

## Scoop

[公开桶](https://github.com/Baymaxxx/scoop-momoyu/blob/main/bucket/momoyu.json)当前为 0.6.7，与[本地清单](../scoop-momoyu.json)一致。首次使用时添加桶，已有用户运行 `scoop update momoyu`。

```powershell
scoop bucket add momoyu https://github.com/Baymaxxx/scoop-momoyu
scoop install momoyu/momoyu
```

## 社区源审核与备查清单

[PR #519476](https://github.com/microsoft/winget-pkgs/pull/519476) 使用 `MomoyuStudio.Momoyu` 0.6.7。Azure 检查已通过（`Azure-Pipeline-Passed`），仍有 `Validation-Domain`、`Policy-Test-2.7` 和 `Needs-Attention` 标签。作者已[补充域名与发布者证明](https://github.com/microsoft/winget-pkgs/pull/519476#issuecomment-8144548207)。等待管理员放行，勿重复提交。

| 备查方案 | 用途 | winget-pkgs 对应目录 |
| --- | --- | --- |
| [A](option-a-baymaxxx-0.6.7/) | 保留[旧 PR #507001](https://github.com/microsoft/winget-pkgs/pull/507001) 的标识和 GitHub Release 源，仅用于历史对照。 | `manifests/b/Baymaxxx/Momoyu/0.6.7/` |
| [B](option-b-momoyustudio-0.6.7/) | 已采用的包标识、版本、官网安装地址及哈希。 | `manifests/m/MomoyuStudio/Momoyu/0.6.7/` |

两套本地材料均指向同一份 x64 当前用户 NSIS 包。本地 B 稿沿用 EXE 的 `Momoyu Contributors`，PR 本地化文件采用 `Momoyu Studio` 并调整了简介。审核及后续升级以 [PR 实际文件](https://github.com/microsoft/winget-pkgs/pull/519476/files) 为准。

在 Windows 上从本目录运行下列命令。核对 SHA-256 后再在干净账户验收安装、覆盖升级和卸载。社区源和 Scoop 都不能承诺免除系统提示。

```powershell
winget validate --manifest .\option-a-baymaxxx-0.6.7
winget validate --manifest .\option-b-momoyustudio-0.6.7
Get-FileHash .\Momoyu_0.6.7_x64-setup.exe -Algorithm SHA256
```

两源期望 SHA-256 为 `65ACCD364AB390AE7C8048FB8A6DDA115F689CB96078E629C3911E71E8DFB938`。Scoop 的 `#/dl.7z` 用于解包。
