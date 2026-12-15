# 摸摸鱼 IP 2.0 · 2 轨盲盒 `.glb` 接入规格（`catEngine3d.ts`）

> 适用对象：Blender 4.2 建模/绑骨/导出与 `src/catEngine3d.ts`（`Character3DAdapter` + `src/glbCharacter3d.ts`）接入验收。  
> 视觉蓝图：`05-ip-v2-master/VISUAL_BIBLE_V2.md` §4（黑米 / 奶盖 / 花卷三猫哑光植绒盲盒）。

## 1. 坐标系、朝向、缩放与锚点

| 规范项 | 引擎源码事实（`catEngine3d.ts` / `customCharacterTypes.ts`） | Blender 导出要求 |
| :--- | :--- | :--- |
| 坐标与朝向 | 右手系 `+Y` 向上、`+X` 画面右侧、`+Z` 正对镜头 | 角色正面严格朝 **`+Z`**，导出前全选 `Apply All Transforms` |
| 原点与脚底 | 桌面平面 **`y = 0`**；角色归位 `homePos = (0.02, 0, -0.02)` | 模型底部/臀底贴合 `y = 0`，左右居中于 `x = 0` |
| 身高与比例 | `catRoot.scale = 0.90`；标准猫总高 `BODY_H = 1.98`、头心 `HEAD_CY = 1.56`、纵深 `Z_SCALE = 0.82` | 未缩放模型总高 **`1.85 ~ 1.98 m`**（头心 `y ≈ 1.50 ~ 1.56`），确保与桌面键盘匹配 |
| 相机与键鼠区 | `PerspectiveCamera(fov=22)` 盯向 `camAnchor = (0.06, 0.82, 0.36)`；键盘 `x∈[-1.2,1.0], y∈[0.06,0.24], z∈[0.55,1.45]`；鼠标 `x∈[1.05,1.65], z∈[0.80,1.35]` | 双爪自然前伸可覆盖键盘前缘，不穿模桌面 `y < 0` |

## 2. 骨骼层级与 ShapeKey（形态键）约定

- **骨骼层级**（对齐 `resolveGlbHumanoidRig` 自动识别规则，禁止中文/非法前缀）：
  - 主干：`Root → Hips → Spine → Chest → Neck → Head`（可选 `LeftEye` / `RightEye` 用于 `lookX/lookY ∈ [-1, 1]` 眼球微转）
  - 双臂 IK 链：`LeftShoulder → LeftUpperArm → LeftLowerArm → LeftHand` 与 `Right*`（注意 `+Z` 朝向时，模型 `-X` 侧为 `viewerLeftArm`，对应 `leftPawWorld`；`+X` 侧为 `viewerRightArm`，对应 `rightPawWorld`）
  - 次级弹簧链：`Tail_01 → Tail_02 → Tail_03`（自动被 `tailChains` 识别，尾部辅助骨若存在以 `End` 结尾）
- **形态键命名与引擎状态映射**（须挂在头部/主体网格上，供 `morphMeshes` 驱动，默认值 `0.0`）：

| ShapeKey 名称 | 视觉定义（VISUAL_BIBLE_V2 §4） | `catEngine3d.ts` / `Character3DFrameState` 驱动来源 |
| :--- | :--- | :--- |
| `idle_deadpan` | 常驻厌世半垂眼皮（默认态基准或权重 `1.0`） | 空闲待机基线（无强表情时生效） |
| `wide_treat` | 见肉条/惊吓瞬间瞳孔暴涨圆瞪 | `treatPhase ∈ {tracking, approach}` / `curiousAmt` / `surprised` |
| `squint_purr` | 摸头呼噜/闭眼享受眯眼 | `happyAmt` / `petEnergy` / `chinAmt` / `sleepAmt` |
| `typing_paw_L` / `typing_paw_R` | 左右拍键爪按压微形变（辅佐 IK 拍键手感） | `leftPawDown` / `rightPawDown`（`leftPawMode === 'key'`） |
| `blink` / `cross_brow`（推荐补齐） | 眨眼闭合 / 嫌弃皱眉 | `blinkAmt` / `crossAmt` / `boopAmt` |

## 3. 材质双层分离与 `FurShaderSystem` / Three.js PBR 兼容

- **渲染环境硬约束**：`KuroCatEngine3D` 使用 `THREE.SRGBColorSpace` + `NoToneMapping`，且**场景无全局 Three.js 灯光**（原生 3D 猫使用 `FurShaderSystem` 自发光着色器）。盲盒 `.glb` 适配器必须把 `createScopedAnimeLights(targetY)` 挂在 `this.root` 内，并在 `setVisible(false)` 时关闭灯光，严禁向原生场景漏光。
- **双层材质必须拆分独立材质槽**（防廉价塑料感，且接入时**禁止**对眼球执行 `tuneAnimeMaterials` 的 `minRoughness = 0.84` 强夹）：
  1. **`mat_body_flocked`（哑光植绒机身）**：`MeshPhysicalMaterial`（导出含 `KHR_materials_sheen`），`Roughness 0.85 ~ 0.92`、`Metalness 0.0`、`Sheen 0.65 ~ 0.85`、`SheenRoughness 0.70 ~ 0.85`（黑米取吸光丝绒黑 `#171719`，严禁偏灰棕）；可叠加 `0.18 ~ 0.24` 柔和自发光基底兜底暗部轮廓。
  2. **`mat_eye_glass`（高光玻璃眼球）**：独立网格置于哑光半垂眼皮之下，`MeshPhysicalMaterial` 保留 **`IOR 1.48`、`Roughness 0.03`、`Metalness 0.0`**，配合 `clearcoat: 1.0` 与轻量化预烘焙高光点贴图/局部反射探针，确保 `NoToneMapping` 下任意角度均有通透高光。
  3. **`mat_keycap_accent`（机械键帽/小星道具）**：`Roughness 0.35 ~ 0.48` 缎面 ABS 质感，色值锁死珊瑚橘 / 天蓝 / 嫩粉。

## 4. 预算上限、配饰挂点与导出检查清单

- **性能硬预算**：单猫总面数 **`≤ 25,000 tris`**（推荐 14K–20K）；贴图格式 **`WebP`**（开启 `EXT_texture_webp`），单张分辨率 **`≤ 1024×1024 px`**，开启 `EXT_meshopt_compression`（`glbCharacter3d.ts` 已内置 `MeshoptDecoder`）；单 `.glb` 体积建议 `≤ 2.5 MB`（守住桌面端 WebView 40 MiB 堆上限）。
- **配饰挂点（`wardrobeAccessories.ts` / `Character3DAccessoryFit`）**：在 `Head` / `Chest` 骨骼下绑定 `+X右/+Y上/+Z前` 对齐的 Empty 节点：
  - `mount_headTop`（绑定 `Head`，对齐原生头顶帽饰基准 `base y = 0.41`，对应槽位 `headTop`）
  - `mount_face`（绑定 `Head`，对齐眼镜/墨镜基准 `eyeY = 0.105, zFront = 0.545`，对应槽位 `face`）
  - `mount_neck`（绑定 `Chest/Neck`，对应槽位 `neck`）；`mount_headset`（绑定 `Head`，对应槽位 `headset`）
- **导出前必检清单**：
  - [ ] 坐标 `+Y` 上、`+Z` 前、脚底落 `y = 0`、全变换已 Apply、无负缩放。
  - [ ] `mat_body_flocked` 与 `mat_eye_glass` 独立拆槽；眼球位于眼皮内侧无穿模。
  - [ ] 至少具备 `idle_deadpan`、`wide_treat`、`squint_purr`、`typing_paw_L`、`typing_paw_R` 5 组 ShapeKey 且默认权重 `0`。
  - [ ] 三角面 `≤ 25K`、贴图 `≤ 1024px WebP`、已过 Meshopt 压缩、`SkinnedMesh.frustumCulled = false` 兼容。
  - [ ] 4 个 `mount_*` Empty 挂点朝向与骨骼父子关系完整，实测挂入 `wardrobeAccessories` 无错位。
