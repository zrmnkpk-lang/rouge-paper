# 《折纸猎魔录》加载页、马车初始场景、羊皮书选章与启程演出设计方案（ENTRY_FLOW_SPEC）

> **文档定位**：面向前端 UI、3D 立体书场景、角色骨骼姿态与状态机衔接的可执行工程方案。  
> **关联文档**：[GUIDELINE.md](GUIDELINE.md) ｜ [ART_SPEC.md](ART_SPEC.md) ｜ [AUDIO_VFX_SPEC.md](AUDIO_VFX_SPEC.md)  
> **核查基线**：基于当前工作区 `alien-explore` 现有代码（`index.html`、`main.js`、`assets.js`、`weald-ui.js`、`orbital-ui.css`、`extraction-ui.css`、`weald-view.js`、`illustrated-world.js`、`hunter.js`、`rift-map.js`）整理。

---

## 一、 整体状态机与流程重构

当前游戏仅在 `main.js` 中区分 `journal | launch | field | summary`，打开网页时手札直接盖满屏幕，缺少独立加载页、马车初始场景与发车过场。重构后的状态流转如下：

```text
[loading] ──(资源下载 + 3D 场景首帧就绪)──▶ [title] (马车待机初始页)
                                              │  ▲
                            点击「开启新游戏」│  │ 点击「合书返回」/ Esc
                                              ▼  │
                                        [chapter_book] (强化羊皮书 · 章节选择与行囊备战)
                                              │
                              点击「启程 · 驾车入村」
                                              ▼
                                         [departure] (合书 + 猎魔人驾马车沿村道驶出)
                                              │
                                              ▼
                                        [fade_black] (短暂黑屏转场 · 静默切换局内站姿与相机)
                                              │
                                              ▼
                                           [field] (正式进入局内游戏 + 章节墨幅)
                                              │
                                              ▼
                                          [summary] ──▶ 返回 [title] 或 [chapter_book]
```

> **无障碍与自动化兼容**：
> - 当 `prefers-reduced-motion: reduce` 启用时，缩短黑屏与驶出时长（或直接 `0.25s` 淡黑切入 `field`）。
> - 保留 `window.render_game_to_text()` 输出当前 `mode`，并兼容已有自动化测试中快速进入局内的路径。
> **视口适配原则**：仅面向 **PC 桌面端与横屏手机**（如 `844×390`、`667×375`），**不做手机竖屏适配**；短高度横屏下保持左菜单+右马车构图与双页摊开章节书，通过紧凑间距保证一屏完整操作。

---

## 二、 阶段 1：独立游戏加载页面（`mode === 'loading'`）

### 2.1 视觉构成
1. **氛围背景**：
   - 全屏覆盖层 `#loading-screen`（`z-index: 40`），PC 与横屏手机统一复用 `/textures/art/title_cover_desktop.webp`，叠加暗夜寒蓝到暖褐焦边的径向暗角、极淡羊皮纸纤维纹理与 12~18 颗缓慢飘浮的暖金/幽青微尘光点（纯 CSS 动画，零 JS 开销）。
2. **中世纪立体书 LOGO（纯矢量 SVG + 排版）**：
   - 顶部/居中放置专属徽章 LOGO：双环古铜刻度边框 + 狼徽/鹿角剪纸纹章 + 暖金提灯微光核心；
   - 主标题「折纸猎魔录」采用高对比羊皮烫金浮雕衬线字，副标题 `PAPER WEALD · CROW’S REST` 采用宽字距古典大写罗马衬线；下方以荆棘横线与小花饰 `❦` 收束。
3. **角色小人剪影特色进度条**：
   - **轨道设计**：横向羊皮/古铜细轨（宽 `min(460px, 82vw)`，高 `6px`），两端配黄铜铆钉，轨身刻有 4 个驿站里程小点（`25% / 50% / 75% / 100%`）；已加载段以暖琥珀金渐亮填充，并向右侧边缘晕开提灯暖光。
   - **行进小人剪影**：紧贴进度条前沿（`left: var(--progress)`）放置一个高约 `44px` 的**猎魔人 Q 版/小人剪影（SVG）**——披风微扬、背负长弓、右手前伸提着一盏暖金色微光小提灯：
     - 加载行进中触发 CSS 行走步态动画（双腿小幅交替摆动 + 身体轻快上下起伏 + 提灯微摆 + 脚下暖金光斑拖尾）；
     - 抵达 `100%` 时切换为轻停顿举灯致意态，随后整个加载页平滑淡出（`opacity: 0`，`0.55s`），无缝露出后方已渲染就绪的 3D 马车初始场景。
4. **进度驱动与容错**：
   - 进度权重映射：
     - `0% ~ 78%`：实时映射 `sceneDownloadProgress()` 的 `bytes / total`（在 `assets.js` 中增加下载进度回调或每 `60ms` 平滑插值，避免从 `0%` 瞬间跳变）；
     - `78% ~ 92%`：`loadSceneModule()` 与 `createWealdView()` 初始化完成；
     - `92% ~ 100%`：完成首帧马车场景渲染与预热；
   - 下方单行古典小字提示当前阶段（如「正在展开羊皮书页…」「正在点亮鸦栖村灯火…」）及百分比数字（`tabular-nums`）；若下载中断，就地显示火漆样式「重试加载」按钮。

---

## 三、 阶段 2：马车初始页面（`mode === 'title'`）

### 3.1 3D 立体书猎魔马车与主角坐姿（工程实现核心）

现状中 [illustrated-world.js](illustrated-world.js#L395) 的 `witcher_wagon` 是一张 2D 纸片立牌，无法直接让 3D `hunter.glb` 自然坐上去并在镜头角度下行驶。采用**专属 3D 折纸马车组（`TitleWagon`）+ 主角骨骼坐姿后处理**方案：

1. **新建 `title-wagon.js`（立体书 3D 厚卡纸猎魔马车）**：
   - 严格遵循 [GUIDELINE.md](GUIDELINE.md) 的卡纸材质规范：复用 `card-models.js` 与 `paper-render.js` 的真实哑光厚卡纸材质（`card_albedo.png` + `card_normal.jpg`），并保持绘本温暖原色（深胡桃木车厢、奶油色帆布拱篷、古铜包边与炼金瓶挂架）。
   - **结构组件**：
     - `bodyGroup`（车身与帆布篷，支持行驶时的上下颠簸弹簧微振 `Math.sin(dist * 7)` 与微小侧倾）；
     - `seatAnchor`（车厢前方车夫木板座位锚点，提供给 `hunter.js` 精确落座）；
     - `wheels[4]`（前后四只带辐条的厚卡纸木轮，行驶时按 `distance / wheelRadius` 真实滚转）；
     - `lanternGroup`（车头侧方悬垂的暖金马灯，挂接独立柔和 `PointLight` + 随车速向后摆动的钟摆阻尼）；
     - `reins`（从车夫双手延伸至前方挽马/车辕的深褐皮缰绳，或双辕牵引折纸轮廓挽马，保证画面完整合理）。
   - **空间位置**：
     - 放置在南驿马车坪主路起点（`x: 0, z: 73.2`，车头朝北 `-Z`，正对鸦栖村主干道 `trail('village')`）。
     - 仅在 `mode === 'loading' | 'title' | 'chapter_book' | 'departure'` 期间显示；进入 `field` 后隐藏 `TitleWagon`，恢复局内原本的停驻点 `sites.wagon` 布局，零冲突。

2. **主角坐姿与驾车姿态（扩展 [hunter.js](hunter.js)）**：
   - 为 `createHunter` 的 `update()` 新增可选姿态参数 `stance = 'field' | 'wagon_idle' | 'wagon_drive'` 与 `wagonPose`（包含座位世界坐标、朝向、颠簸偏移）。
   - 在 `mixer.update(elapsed)` 之后执行坐姿骨骼覆盖（先保存并在退出时干净复位，不污染局内动作）：
     - `Hips` 落位于 `seatAnchor`，随马车起伏微动；
     - `LeftUpLeg` / `RightUpLeg` 绕 X 轴向前抬起约 `75°~82°`，`LeftLeg` / `RightLeg` 向下弯曲约 `75°~85°` 踏于车前脚踏板；
     - `Spine1` / `Spine2` 保持自然微前倾，`LeftArm` / `RightArm` 与前臂轻抬至胸前握持缰绳位置；
     - `wagon_idle`：轻微呼吸起伏、头部偶尔微幅环顾鸦栖村灯火；
     - `wagon_drive`：发车瞬间右手轻扬抖动缰绳、身体略微前倾迎风，随后随车速平稳颠簸，披风向后飘扬。
   - 坐车期间强制 `bow.reset()` 保持长弓斜背于背侧 `Back sling`，避免弓箭穿模。

3. **初始页专属镜头构图（扩展 [weald-view.js](weald-view.js)）**：
   - 新增 `titleCamera` 镜头模式：
     - 相机位于马车左前方偏高微距俯拍位（如相对马车 `offset = (-4.8, 3.6, -6.2)` 或右前侧三二分构图，让马车与猎魔人位于画面右侧/中偏右，左侧留出呼吸空间给主标题与菜单按钮；镜头穿过马车望向背景点亮十字暖窗的鸦栖村与微雨松林）。
     - 轻微呼吸轨道摇曳（幅度极克制，避免眩晕），夜晚暖灯氛围值约 `night = 0.68`，开启微细夜雨与飘雾，聚焦景深准确锁定在猎魔人胸口。

### 3.2 初始页面 UI（`#title-overlay`）
- **极简叠加层**，不遮挡马车与主角主体：
  - 左上/左中区域：收敛版《折纸猎魔录》烫金中世纪标题 + 副标题「鸦栖村与低语密林」；
  - 垂直排列中世纪羊皮书签/火漆风格菜单按钮：
    1. **「开启新游戏」**（主按钮，火漆红金强调；点击后播放翻页声并平滑展开羊皮章节书）；
    2. **「视效与调参」**（打开调参工作台或轻量设置弹窗）；
    3. （可选）若存在本地已探索记录，在「开启新游戏」旁或上方提示当前契约进度徽标（如已抄录线索数 / 银币）。

---

## 四、 阶段 3：羊皮纸书章节选择与中世纪排版强化（`mode === 'chapter_book'`）

点击「开启新游戏」后，背景马车场景柔和虚化，展开升级后的 `#journal` 双页精装羊皮纸书。

### 4.1 章节选择结构（保留并升级现有书本）
- **左页（`.leaf.brief` · 卷章目录页）**：
  - 顶部中世纪眉线：`CAPUT I · 卷章选录`；
  - **章节列表卡片**（单选切换，当前默认选中第一章）：
    - **第一章 · 鸦栖村与低语密林**（`CAPUT I` · 可启程）：显示手绘羊皮委托简图 `#brief-map`、中世纪首字下沉导语、当前进度印章（线索 `X/3`、首领讨伐印记）。
    - **第二章 · 溺雾钟楼（未启封）**（`CAPUT II` · 锁定占位）：灰褐火漆封缄样式，悬停提示「完成初卷契约后开启后续篇章」，建立完整的章节书卷仪式感。
  - 页脚增加轻量返回按钮「← 合上书卷，返回马车」（同时支持按 `Esc` 返回 `title`）。
- **右页（`.leaf.detail` · 章节详情与备战页）**：
  - 完整保留现有 4 个竖排纸签 Tab：**契约 / 行囊与商人 / 魔物图鉴 / 视效设置**，确保行囊配装、商店购置、图鉴浏览与原逻辑 100% 兼容；
  - 底部主触发按钮更新为火漆重印按钮：**「启程 · 驾车入村」**（点击触发发车演出）。

### 4.2 羊皮纸书材质与中世纪排版升级（`orbital-ui.css`）
1. **羊皮纸实体质感强化**：
   - 叠加 `/textures/paper/page_albedo.png` 真实纸张纤维纹理（低不透明度 `mix-blend-mode: multiply`），配合边缘焦茶色老化晕染（`inset` 多层暖褐阴影）、微弱折痕压线、四角古铜雕花包角（SVG `data:image/svg+xml` 装饰角纹）。
   - 书脊中缝加深立体凹陷阴影与手工双股麻线装订；书本右侧与底侧增加多层微微错位的羊皮纸叠页厚度边；顶部垂下一条暗红色丝绒书签带（燕尾下摆）。
2. **中世纪古籍排版规范**：
   - **字体栈**：
     - 标题与正文中文：`"Noto Serif SC", "Songti SC", "STZhongsong", "SimSun", Georgia, serif`；
     - 章节编号/拉丁副题/页码：`Cinzel, "Palatino Linotype", "Book Antiqua", Georgia, serif`，开启 `font-variant-caps: small-caps` 与宽字距（`0.16em ~ 0.24em`）。
   - **朱砂红标（Rubrication）**：小节标题、章节眉标与花饰符号使用古典朱砂红（`#8C2D23`）与古铜墨（`#4A2C1D`）双色印刷体系。
   - **首字下沉（Illuminated Drop Cap）**：左页章节导语首字使用 `::first-letter`（或独立 `.drop-cap` 框）放大至 `2.6rem`，配双线暗金方框与朱砂底色装饰。
   - **装饰分隔**：使用 SVG 细线菱形/荆棘卷草分隔符替代普通横线，页脚以罗马数字 `FOLIO I` / `FOLIO II` 标注左右页码。

---

## 五、 阶段 4：驾车驶出演出 → 短暂黑屏 → 进入游戏（`departure` → `fade_black` → `field`）

### 5.1 演出时间轴与镜头编排（总时长 `2.55s`）

| 时间段 | 状态阶段 | 画面与 3D 动作表现 | 音频与 UI 表现 |
| :--- | :--- | :--- | :--- |
| `0.00s ~ 0.45s` | `departure`（合书起行） | `#journal` 执行火漆盖印 + 羊皮书合拢下沉动画；背景 `#world` 景深 blur 快速褪去，画面完全清晰聚焦马车。 | 播放火漆盖印声 `seal` + 书页合拢声；马车轮轴发出轻微木质承重吱呀。 |
| `0.35s ~ 1.65s` | `departure`（驶出驿站） | 猎魔人切换 `wagon_drive` 挥缰前倾姿态；`TitleWagon` 沿南驿主道向北（`z: 73.2 → 58.0`）按缓入曲线 `easeInQuad` 加速驶向鸦栖村牌坊；四轮同步滚转、车身轻微颠簸、提灯向后摆动、轮后扬起轻量尘屑/水花粒子；镜头先微幅跟拍 `0.5s` 后逐渐缓停目送马车驶入灯火深处。 | 播放木轮滚石板/泥径的渐强行驶声（复用或扩展音频模块），无突兀截断。 |
| `1.55s ~ 2.10s` | `fade_black`（短暂黑屏） | 全屏纯黑幕布 `#scene-curtain` 在 `0.40s` 内平滑淡入至 `opacity: 1`；在全黑保持的 `0.15s`（约 `1.95s` 时刻）内**静默完成局内切换**：隐藏 `TitleWagon`，恢复猎魔人 `field` 站姿于 `WEALD.start`，相机执行 `cameraFollow(player, 1)` 瞬间就位，初始化局内状态。 | 车轮声在黑屏期间平滑淡出。 |
| `2.10s ~ 2.55s` | `field`（揭幕入局） | `#scene-curtain` 平滑淡出至 `opacity: 0`；局内 `#hud` 淡入显现；弹出水墨章节横幅「第一章 · 鸦栖村与低语密林」；玩家立即获得完整移动与射击控制权。 | 播放柔和入村提示微响，正式开始局内计时。 |

---

## 六、 代码改造挂点总览

| 模块文件 | 改造职责 |
| :--- | :--- |
| [index.html](index.html) | 新增 `#loading-screen`（LOGO + 角色剪影进度条）、`#title-overlay`（初始页标题与「开启新游戏」菜单）、`#scene-curtain`（黑屏转场幕布）；扩展 `#journal` 左页章节目录与「返回马车」按钮。 |
| [orbital-ui.css](orbital-ui.css) | 新增加载页、角色剪影行走动画、初始页菜单、黑屏幕布样式；全面强化 `.ledger` / `.leaf` 羊皮纸纤维、古铜包角、红丝带书签、朱砂红标与中世纪首字下沉排版。 |
| `title-wagon.js`（新建） | 构建立体书厚卡纸风格 3D 猎魔马车（车身、帆布篷、四轮滚转、车夫座位锚点 `seatAnchor`、摇晃马灯点光源、轮后尘粒），提供 `update(time, dt, driveProgress)` 与显隐控制。 |
| [hunter.js](hunter.js) | 支持 `stance`（`field` / `wagon_idle` / `wagon_drive`）与 `wagonPose`，通过骨骼后处理实现自然坐姿、呼吸微动与挥缰驶出姿态，退出时无残留复位。 |
| [weald-view.js](weald-view.js) | 挂载 `TitleWagon`；新增 `title` 与 `departure` 镜头模式（微距聚焦马车、驶出跟拍目送）；在 `field` 阶段隐藏 `TitleWagon`。 |
| [main.js](main.js) & [weald-ui.js](weald-ui.js) | 串联 `loading → title → chapter_book → departure → fade_black → field → summary` 完整状态机，真实驱动加载进度条、章节切换、发车演出时间轴与黑屏静默切换。 |
