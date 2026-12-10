Original prompt: 然后尝试出一个，外星球探索版本

- 独立原型《折叠行星》，以原创外星地貌和扫描任务展示距离触发的纸片铰链。
- 可玩项目位于 `D:/AIworkspace/alien-explorer/alien-explore`，入口为 `index.html`。项目自带依赖清单和锁文件。
- 在此目录运行 `npm ci` 安装依赖，再运行 `npm run dev`，打开 http://127.0.0.1:5189/alien-explorer/。
- 使用 `npm run build` 生成 dist，构建后可用 `npm run preview` 在 http://127.0.0.1:4190/ 查看。

## 2026-11-28

- WASD 移动，Shift 加速，鼠标指向并按左键发射脉冲手枪，E 扫描。手机使用方向键移动，点按场景开火。雷达标注调查点和当前位置。
- 地图的主要轴线尺度约为 102 × 84 米。以南极裂谷为起点，扩展了西部琥珀沙脊、东部盐湖群、北部黑石台原和南缘冰璃场。
- 地图上有 11 架练习靶机。赤晶巢、蓝盐湖、黑石门的三段扫描任务仍可从头走通。
- 在 Chromium 验证了点击只触发射击、冷却和命中、走遍五个区域、地图边界、三处信号归档、重置和手机触控。

- 桌面镜头纵向取景由 24.2 米缩至 17.2 米，窄屏由 20.2 米缩至 14.8 米。镜头按 160 毫秒前的位置跟随，移动、射击和扫描输入即时处理。
- 镜头与角色之间的剪纸片短暂淡出，视线恢复后复原。剪纸景物可直接穿过。
- 在 Chromium 实测跟随延时、遮挡淡出与复原、穿过晶簇，并复测键鼠射击、手机触控及完整扫描任务。

### 第一大关 · 黑石回响

- 试玩首页默认进入裂谷行动。自由调查可通过页首入口进入，也可使用 `?mode=survey`。
- 镜头继续拉近，桌面纵向取景 13.65 米，手机 12.75 米。Space 闪避，E 启动遭遇，普通区域清场后选择本轮遗物。
- 关卡有赤晶前哨、两条有不同奖励倾向的支路、盐镜哨站和两阶段首领。区域连接固定，敌人站位和遗物每轮变化。详见 `level-design.md`。
- 已验证生产构建、两条支路的奖励规则，以及 Chromium 实际输入通关、失败重开、手机闪避和自由调查。

### 第一关搜打撤 · 01 黑石回响（P0–P2）

- 默认首页进入《折叠行星》搜打撤模式（保留 `?mode=survey` 自由调查与 `?mode=incursion` 裂谷清场入口）。
- 落地飞船整备舱、本地存档（含未结算刷新自动放弃与按 `runId` 幂等入库）、6 格出击配装、商店与研究台（2 枚岩芯数据片解锁「便携扫描线圈」、1 个裂谷核心解锁飞船遗迹陈列）。
- 局内完整搭建「黑石回响」地形山脊与半高掩体碰撞、琥珀风廊至黑石门的 2 秒扫描折叠纸桥（展开产生 12 米噪声）、各区随机容器与保底弹药箱、脉冲手枪 12 发弹匣与 R 装填、巡逻警戒/追击/归位、5:00 后巡逻增压、可选首领裂谷核（退出心室归位回满）以及南侧 E1（10 秒）与北侧 E2（需黑石终端解锁、6 秒并惊动北区巡逻）双撤离点。
- **地形与视觉/UI 升级**：在 `field.js` 大幅抚平全局波纹与西南（左下角）起伏；使用 Blender 5.3 脚本 `scripts/build_models.py` 制作并导出 6 组大型折纸地标 `.glb` 模型（赤晶前哨主营地、折纸侦察着陆艇、黑石裂谷圆环巨门、黑石终端、八角撤离升降台、盐镜几何石拱遗迹）；重构五区战斗 HUD（顶部罗盘/计时/声波、左下 HP 与快捷胶囊、右下 12 格能量弹匣与闪避环）及 `Tab` 半透明三栏战术背包与容器换物界面。

## 2026-11-29 · 三张星球地图接入搜打撤

- 整备舱可直接选择黑石回响、镜潮群岛和风轨天井。三图共享 6 格背包、射击、巡逻、8 分钟限时、双撤离、仓库和研究。存档追加按星球统计及上次出击目的地，兼容原有黑石库存与研究进度。
- 镜潮群岛有常通高桥、潮汐低桥、两处信标与可选档案室。低桥按 45 秒干燥、15 秒预警、30 秒封闭循环。涨潮时会把低桥上的角色推到最近常干桥头，常规巡逻沿高桥和岛屿行动。潮泵房扫描解锁东堤信标，潮汐档案占 2 格并可在飞船陈列。
- 风轨天井有双向南北环道、西向东风轨和可选冠塔。西站需完成 1 秒登车，约 2.5 秒抵达涡轮组。受击、闪避或离开站区可中止登车。涡轮组扫描解锁东撤，风场晶匣占 2 格并可在飞船陈列。
- 新地图的桥面、崖缘、雷达与可行走区域共享 `planet-maps.js` 的几何。六个新地标由 Blender 5.3 导出，重建用 `blender --background --python scripts/build_planet_models.py`。产物在 `public/models/`。
- 生产构建和 Chromium 实测通过。已实际操作验证黑石折桥后绕开首领北撤、镜潮涨潮推回桥头后走高桥搜档案并东撤，以及风轨取消登车、顺向搭乘、取晶匣后回南撤。另验证移动端触控与拿取、入库后陈列、刷新读档、旧存档迁移和两个旧模式的入口。战斗难度、搜刮密度及局长仍需真人试玩数据校准。

### 纸艺搜打撤界面重制

- 整备舱分为出击、配装、档案三个页签。出击页按选中星球展示原画、稀有物资、撤离窗口和已带入的背包格数，配装继续使用同一飞船仓库。
- 局内使用全幅场景，外围显示生命、弹药、撤离计时、区域状态和雷达。世界路标按当前交互、撤离点与资源优先级避让。触屏版把可拿取物资排到背包顶部，保留实时计时、移动、闪避与换物。
- 撤离结算展示星球、结果、时间、回收或损失物资。`ship-ui.js` 管理整备与结算，`extraction-ui.js` 管理局内界面，`extraction-ui.css` 管理搜打撤视觉与响应式布局。
- 整备舱使用静态 WebP 原画，首次出击时加载 Three.js 场景模块，返回飞船后暂停 3D 帧循环。雷达更新约每 105 毫秒一次，罗盘按方向变化更新。首屏 JavaScript 构建体积由约 806 KB 降至 108 KB，3D 代码随出击单独加载。
- 生产构建通过。Chromium 检查了键盘页签、触屏移动和拾取、手机横竖屏、主动放弃和重新出击。三颗星球已复跑撤离、入库、陈列和读档流程，旧自由调查与裂谷清场入口验证可用。模拟关闭 WebGL 后，出击失败停留在整备舱，已选物资仍在仓库。

## 2026-11-29 · 三图环境美术

- Blender 5.3 新增三套环境 GLB，包含分层掩体、矿脉与晶屑、码头和停机坪检修板、礁盘与风化崖壁。制作脚本读取现有地图的地面高度、掩体段和桥面轮廓。GLB 加载期间先显示原有掩体。
- 三张正射背景通过 `level-backdrop.js` 按 204 × 192 米范围铺在场景下层。镜潮背景随水位升降，保留水纹和低桥涨潮效果。三张图的视觉对应见 [关卡设计](planet-level-design.md#游戏内背景与场景细节)。
- 在项目目录运行 `blender --background --factory-startup --python-exit-code 1 --python scripts/build_level_scenes.py` 重建。Blender 通过 PATH 上的 Node.js 运行 `scripts/scene_layout.mjs` 读取关卡配置。文件写入 `public/models/*-scenery.glb` 和 `public/level-backgrounds/*.jpg`。
- 通过生产构建和 Chromium 验证。从整备舱依次降落三张图，检查背景与 GLB 加载、键盘移动、赤晶补给箱扫描、镜潮低桥封闭与重新开放，以及风轨天井在 390 × 844 窄屏中的显示。

### 轨道选关与冷青仪表

- 主菜单改为轨道选关。三颗星球使用各自的纸艺关卡图，选中卡居中，旁边两张可点按切换。卡片获得焦点后可用左右方向键、Home 和 End 选择。着陆简报同步显示目标、撤离窗口和配装格数。
- 轨道舱背景使用 ImageGen 制作。画面取景为深石墨色折纸舱壁、八边形观测窗和带冷青大气边缘的远处行星，部署资源为 `public/planet-previews/orbital-chamber.webp`。三张卡片沿用已有 WebP 缩略图，Three.js 仍在实际降落时加载。
- `orbital-ui.css` 提供飞船、地表面板与公共导航的视觉样式。自由调查加入冷青扫描控件和同心刻度雷达，移动端保留方向键及射击提示。
- 生产构建和 Chromium 验证通过。验证桌面键盘、触屏横竖屏、自由调查首次扫描、裂谷清场入口、配装和档案切换、出击与战术背包、放弃行动与结算。三张星球复跑搜刮、撤离、战利品入库、研究和刷新读档。

### 剪纸摆件与水面

- `paper-scenery.js` 为镜潮与风轨布置可穿过的纸珊瑚、芦苇、岩片和风旗，使用黑石现有的翻起、收折和遮挡淡出逻辑。补给箱使用有切边的纸板与插舌翻盖。固定地貌、碰撞掩体和地标的造型分类见 [关卡设计](planet-level-design.md#游戏内背景与场景细节)。
- `paper-water.js` 在镜潮海床上方绘制独立的半透明水面，沿既有平台轮廓绘制泡沫，并按潮位覆盖低桥。黑石原有盐池也使用动态水纹。
- 生产构建通过。Chromium 实测三图换场、穿过剪纸摆件、遮挡淡出与恢复、补给箱扫描及低桥从退潮到封闭再开放，并检查了风轨窄屏显示和黑石盐池实机画面。

### 游戏 LOGO 与主视觉

- 《折叠行星》的标志以冷青纸面、斜向折痕、轨道和琥珀信标构成。透明 PNG 供游戏页首和浏览器标签图标共用，文件为 [游戏标志](public/brand/folding-planet-logo.png)。
- [PAVO IX · 初次着陆](public/brand/pavo-ix-first-landing.webp) 从调查员视角展示折纸着陆艇、盐湖、折叠岩桥与黑石门。可在整备舱「档案」查看，也可打开大图。
- 两张图使用内置 ImageGen 制作，[生成提示词](level-maps/concept-prompts.md#游戏标志与主视觉)已归档。

### 航线界面与宇航员头像

- 航线页改为大幅着陆预览和固定星球列表。选中星球时同步更新原画、简报、稀有回收物、撤离窗口和降落按钮。黑石回响使用《PAVO IX · 初次着陆》，镜潮群岛和风轨天井使用各自的横幅图。桌面列表支持上下方向键，窄屏列表缩为三张并列触控卡。
- 游戏页首、浏览器图标和行动生命面板共用 ImageGen 制作的[纸艺宇航员头像](public/brand/folding-planet-surveyor.png)。[生成提示词](level-maps/concept-prompts.md#纸艺宇航员头像)已归档。
- 深石墨底色、淡黄操作高亮和青色生命读数用于区分导航、交互与生存状态。配装、档案、战术背包和撤离结算使用同一套面板样式。航线交互由 `ship-ui.js` 更新，主题与响应式布局见 `orbital-ui.css`。
- 生产构建通过。Chromium 在 1440 × 900 桌面、390 × 844 和 320 × 640 竖屏及 844 × 390 横屏验证三图切换、配装和档案。实际降落三颗星球，检查生命头像、触控移动、战术背包、放弃结算和返回整备舱。自由调查与裂谷清场入口也已复测。

### 镜潮与风轨区域场景扩充

- 镜潮的码头、珠礁仓、北桥、档案塔、泵房和东堤补齐了作业与观测设施。浮筏、货运浮台和航道浮标随可见水面升降。风轨的南坪、发车与到站口、涡轮区、冠塔和东撤点新增检修棚、门架、散热器与测风仪器。沿途补充了会立起和淡出的剪纸摆件。具体位置见 [关卡设计](planet-level-design.md#镜潮群岛与风轨天井的区域布置)。
- 用 `blender --background --factory-startup --python-exit-code 1 --python scripts/build_planet_setpieces.py` 重建。场景组输出至 `public/models/neris-iv-setpieces.glb` 和 `public/models/vesper-vi-setpieces.glb`，分别随两关加载。
- 生产构建通过。Chromium 从整备舱实走了镜潮的码头、低桥、泵房、档案塔和北桥，以及风轨的西站、东向乘轨、东站和冠塔，并检查了窄屏显示。

### 建筑和地貌的剪纸统一

- 三图的主要建筑、场景设施和地貌使用统一的哑光纸纹。Blender 模型补上剪切边、折面阴影和实际折脊，覆盖前哨、着陆艇、仓屋、档案塔、泵房、检修棚与冠塔等。发光的撤离灯和任务终端沿用状态色。
- 岩石、掩体、礁盘和井壁外的岩柱用错开的纸层塑形。黑石的散石改为薄屑；镜潮和风轨的平台、桥面用纸层露边与裁切缝表现结构。现有地图数据继续定义可行走面、战斗掩体和机关。
- 建筑重建使用 `scripts/build_models.py`、`scripts/build_planet_models.py` 和 `scripts/build_planet_setpieces.py`。只需重建岩石和地貌模型时，运行 `blender --background --factory-startup --python-exit-code 1 --python scripts/build_level_scenes.py -- --geometry-only`。
- 生产构建通过。Chromium 检查三图的主要地标、潮汐低桥、风轨搭乘、摆件遮挡淡出及窄屏，并验证了自由调查和裂谷清场的加载与移动。

### 失联调查与关卡文字引导

- 搜打撤三图新增着陆通讯与可选现场记录。黑石门终端、镜潮档案室和冠塔封存台完成扫描后，在任务卡显示各自的线索。
- 带着三图的稀有物证成功撤离，在整备舱「档案」自动保留调查记录。已出售或用于陈列的物资对应的记录仍可查看。旧档从仓库、已完成的陈列和仍保留的成功回收历史补记证据。三份齐全后还原求救广播尾段。
- 文案和触发点见 `level-story.js`，设定与关卡对应见 [失联调查与文字引导](planet-level-design.md#失联调查与文字引导)。

### 游戏主菜单、选关与整备

- 默认打开全屏场景式主菜单。纸艺宇航员头像、游戏名及「继续游戏」「新游戏」「设置」置于轨道舱背景上。自由调查和裂谷清场仍可从主菜单直接打开。
- 新游戏或继续游戏先进入选关页。确认星球进入出击整备，整备页显示目的地和降落按钮。整备中可返回选关调整目的地，也可打开档案或返回主菜单。结算中的「返回飞船」回到对应关卡的整备页。
- 继续游戏读取原有本地存档及最后一次出击的星球。已有存档时，「新游戏」须经覆盖确认。显示设置存入独立键，支持全屏切换、3D 渲染分辨率和减少界面动效。
- 生产构建及 Chromium 验证通过。检查了桌面、390 × 844 和 320 × 640 竖屏与 844 × 390 横屏上的菜单流程、设置读写、覆盖取消和确认、旧存档继续；实际从整备页带入物资降落并返回飞船。直接出击链接和两个旧模式入口已复测。

### 首页封面《折痕外的黎明》

- 使用内置 ImageGen 制作横竖两幅纸艺日出画面。横屏给左侧标题和菜单留空，竖屏把日出、纸岩和宇航员布置在上半部。主菜单按屏幕方向和宽度加载 [横版](public/brand/title-dawn-desktop.webp) 或 [竖版](public/brand/title-dawn-mobile.webp)。
- [生成提示词](level-maps/concept-prompts.md#折痕外的黎明)已归档。生产构建通过，Chromium 实测桌面、390 × 844 和 320 × 640 竖屏及 844 × 390 横屏的图片请求、菜单显示、设置与选关入口。
- 生产构建通过。Chromium 使用测试定位逐图验证扫描、拾取、撤离和档案解锁，检查扫描中断、出售后读档、旧档补记、320 × 640 触屏任务卡及自由调查入口。存档逻辑另验证了失败、空包撤离和重复结算不会解锁新记录。

### 剪纸交互视觉方案

- [交互预览](public/ui-concepts/index.html) 提供三套独立原型。立体纸景以墨绿纸层、橙色折角按钮和侧边星球签承接首页；勘探手账用米白纸、装订中缝和左侧航线目录串起选关；折叠舷窗用深紫切面、黄绿提示和横向星球卡组织信息。
- 每套都有主菜单、选关、整备和设置演示。切换方案时保留当前页面、目的地和样例配装。方向键可切换星球，背包支持取放物资及六格容量反馈。预览使用独立的临时状态。
- 通过生产构建，并在 Chromium 验证三套方案的桌面、390 × 844 和 320 × 640 触屏布局及完整预览操作。开发地址为 `http://127.0.0.1:5189/alien-explorer/ui-concepts/index.html`。
- 三套方案的按钮分别做成厚纸折角、打孔纸签和斜切舱键。主菜单、确认关卡、物资取放与设置开关使用相应风格。选中星球标明勾选，仓库按钮直接显示「带入」或「取出」。生产构建通过，Chromium 复测了悬停、按下、键盘焦点及 390 和 320 像素宽的触屏操作。

### 场景剪纸比例

- 参考 Papertrails 的大小层次，将黑石回响的剪纸簇抬高 38%，镜潮群岛与风轨天井的平台摆件抬高约 48%–83%。窄桥沿线的摆件抬高 29%，横向仅加宽 13%。平台上的摆件按距交互点的余量调整尺度，并沿用立起铰链和遮挡淡出。
- 生产构建通过。Chromium 检查三图的桌面与 390 × 844 窄屏画面，并实测码头补给箱扫描、穿过放大后的风旗与岩片，以及剪纸遮挡淡出和恢复。

### 异次元大关卡《折境回廊》

- 默认出击合为一张约 223 × 147 米的大地图。路网串起折岩驿站和黑石祠、镜潮水乡、风轨高地。保留折纸铰链、高低双跨河路线、风轨越谷、首领、双撤离和三类稀有物证。出击总时限为 12 分钟，旧存档的仓库和证据沿用。
- `rift-map.js` 定义两岸陆地、峡谷边界、道路、聚落和交互位置，`rift-terrain.js` 负责纸层地形、桥面和峡谷，`rift-paper.js` 将 Papertrails 的部件重新编排到地图中。批渲染支持纸片逐渐立起和角色附近的遮挡淡出。
- 场景组件与印刷图集来自同工作区的 Papertrails，分发资产随附 [原 MIT 许可证](public/papertrails/LICENSE)。新版菜单封面和出击预览取自实机地景。三处区域关系见 [关卡设计](planet-level-design.md#现行关卡--折境回廊)。
- 生产构建通过。Chromium 从主菜单进入单图，实际检验了驿站扫描、折纸桥通行、涨潮推离低桥、高桥过河、风轨抵达东岸及第二界门撤离，并检查了 390 × 844 触屏画面。存档逻辑覆盖同一局回收多份物证、失败出击、重复结算和旧档读取。

## 2026-11-29 · 折纸猎魔录

- 当前关卡和操作见 [折纸猎魔录 · 鸦栖村与低语密林](level-design.md)。本节以上记录均为旧科幻原型。
- 重制 116 × 96 米单关、三处铰链、双撤离、三段线索归档和羊皮手札。原创纸艺资产与共享渲染取代旧科幻资产。
- Chromium 已验证 A 桥、B 捷径、E1 取消及重试、三火盆开门、女巫手札、绕过首领从 E2 撤离、三段归档和刷新保留。
- 在生产预览通过 E 跟踪、75 秒水位循环、魔物打断调查、树洞取物与双向换物、实际瞄准射击和装填、饮药、折纸鹿首精战、C 栈道、古树之心两格带回与封存、商人交易、蚀月增压及超时。B 落稳后实测沿村井冲刺约 3.71 秒回到 E1。
- 最终桌面 Chromium 样本为 1280 × 800，使用 RTX 4060 Laptop GPU。女巫石环附近 240 帧的浏览器帧回调平均为 229.5 FPS。截图与数据在 `output/`。
- Chromium 390 × 844 触屏模拟通过旧物资转译、手札标签、闪避、地图与确认放弃。最终 `npm run build` 通过，产物为原创关卡资源。

### 对照 Papertrails 的画面返工

- 依据参考项目的村庄昼夜实机截图，重画原创瓦纹、木纹、叶脉和纸披风图集，减薄裁切边。增加村落树景、印刷投影、马车纸棚和带手绘边缘的浅色窄径。
- 使用透视微距景深和暖窗光池，晚段过渡到冷蓝月光与细雨。遮挡角色的树冠按整片淡出，避免在纸面挖出明显的抖动圆洞。
- 最终生产构建零报错、零警告。实机复测 1440 × 900 桌面和 390 × 844 触屏，走通 A、B、E1、E2 与三段线索归档。石环附近 240 帧采样为 240 FPS、34 次绘制提交。成图和数据位于 `output/art-pass/`。

### 2026-11-29 · 原版印刷资产、猎魔纸偶与特殊机关

- 项目内独立打包原版 GLB、场景 / 动物 / 图标图集和五张物理纸纹。12 个源文件逐项 SHA-256 比对一致。原版 GLB 读 UV1，建筑、纸偶与地表接收实时阴影。移除横向树冠与遮挡挖洞。
- 内置 ImageGen 按运行期间更新的 ART_SPEC 重制了三头身猎魔人、五种魔物、正立面机关、手札图标和剪纸特效。五个运行时图集共 64 帧，PNG、脚底锚点、重心和轮廓 JSON 在 `public/textures/art`。封面同目录提供横竖 WebP。剪纸由 `tools/pack-cutouts.py` 去雾、筛连通域并做 6px RGB 外扩。
- 公开的两个入口为 `npm run dev` 和 `npm run preview`。生产构建零报错、零警告。Playwright 在桌面 Chromium 实际运行 41 项验收，包括跨岸射栓、A 双态过桥和阁楼、B / C 捷径、铜铃调查、魔像撞墙、雨灭与遮檐、对焦门碰撞、普通与净化首领奖励、两处撤离、永久提灯和刷新归档。
- 实机回归按点定位玩家，按键、发射、计时、通行、掉落和结算均走游戏逻辑。角色同屏对照另外摆放魔物。截图及结果见 `output/papertrail-remake/`。1440 × 900 两组 240 帧回调样本为村庄 214.9 FPS / 27 次绘制，雨夜药圃 236.1 FPS / 25 次绘制。390 × 844 为桌面浏览器模拟视口。
- 重跑机关回归可在开发服务运行时执行 `node tools/verify-weald.cjs`，脚本从本机安装的 Playwright 或 `PLAYWRIGHT_MODULE` 指定的模块加载 Chromium。生产预览另做浏览器启动、入村和渲染检查。

<details><summary>历史图集的生图指令与裁切（角色与封面以新版 ART_SPEC 为准）</summary>

共用画风采用 ART_SPEC 的平涂剪纸前后缀，分别以原始 `animals.png` 和 `game_icons.png` 锚定造型。以下为各次调用的具体画面要求。

- **hero** — 2 rows of FOUR, wide 2:1 sheet. Same three-heads-tall hero from the animal fairy tale on all eight cells. VERY LARGE pale face and big snow-white tied fluffy hair, white wolf badge, big triangular midnight indigo rain cloak with strong scarlet lining, oversized ivory silver sword hilt on back, compact silver crossbow and LARGE warm amber octagonal lantern. All figures entirely SIDE PROFILE looking RIGHT, level feet. Row1: holding light forward standing; walking left leg forward; walking right leg forward; aiming level crossbow. Row2: raising light high over head; low horizontal forward dash; kneeling to investigate; leaning back from hit. Cut paper NOT fantasy illustration.
- **creatures** — Square 4 rows of FOUR. RIGHT facing side-view, charming FAT round flat paper beasts matching the reference fox and owl. Row 1: red white-spotted mushroom with two teal toes; same mushroom-cap frog goblin large ears teal cheeks standing; goblin marching; lunging. Row2: royal blue and ivory tasselled paper spirit with large round ivory crescent mask holding violet-cyan lantern idle; same spirit floating back; casting with raised lantern; recoiling. Row3: deep gray stacked paper pebble golem curled into gravestone and sprig; same squat golem walking, 5 LARGE stone plates, glowing golden ogham on chest; holding broad stone forearms into shield; charging arms open. Row4: side-running black wolfhound with ivory paper rib saddle and teal fire tail; same hound leaping; LARGE WHITE stag-skull-faced oak bark puppet with red ribbon antlers and red heart on golden oak-leaf robe, standing; same deer spirit casting with branch arm outstretched and three black paper crows. No detail smaller than its eye!
- **mechanisms** — Square 4 x 4 picture book toy-carpentry prop sheet, all ORTHOGRAPHIC front or pure side elevation like the flat buildings on these stamps, no postage circles. Row1: bright scarlet winding-key bone pin tied with rope; golden bell hanging from wood crook with red tassel; ochre oilpaper canopy on bamboo folding legs pure side elevation; open herb porch under terracotta fishscale roof with 3 herb bunches, FRONT. Row2: unlit shallow copper brazier on a single flat stone plinth FRONT; isolated three-layer golden cut paper flame; two pale antlers framing an EMPTY circle; small ochre crescent moon and star that fit same circle. Row3: LEFT HALF ONLY of an arched bark door inside mossy trunk; matching RIGHT HALF ONLY of same door; curled red root tied with cream bone loop; low cracked three-layer grey corrugated wall with lightning-bolt crack, front. Row4: open grimoire on small lectern, illustrated with moons and 3-fire seal, front; small cream wagon painted with red and green vines, spoked wheels lantern, PURE SIDE VIEW like a toy; mossy three-stone dolmen arch with three round runes on lintel; isolated round portal spiral of pastel teal and ivory concentric cut paper rings.
- **icons** — Square FOUR by FOUR icon sheet. Match reference game icons. Row1: four ROUND scalloped kraft postage stamps: terracotta ink cottage and raven; teal ink watermill; pine-green pine trail and hoofprints; ochre ink three fires in a stone ring. Row2: ROUND brown ink stamp of ancient oak and antlers; ROUND teal ink stamp of dolmen portal; red wax seal wolf-head map pin; SQUARE creased parchment clue diagram antlers and moon. Row3: four stand-alone folded-paper collectibles without round stamp borders: red round potion bottle, three tied silver arrows, gold spherical censer with teal smoke, bundle sage and purple herbs. Row4: non-stamp paper collectibles: three claws beside a scarlet mushroom; slate rune shard with gold crease; folded witch notebook tied with red wax ribbon; large faceted amber-red jewel heart cupped in golden oak leaves.
- **fx** — Wide 2:1 two rows of FOUR. Eight independent cut-paper magic and weather graphics seen frontally on clean transparent background. Row1: single silver fletched crossbow bolt pointing right; small purple teal spiral paper fireball; warm cream-yellow folded four-point hit star; row of crooked brown paper thorns facing up. Row2: black paper crow flying wings lifted; same crow wings down; horizontal luminous turquoise watercolor runic stripe with crescent / half / full moon and tiny tally marks; thin irregular white watercolor ripple ring with very pale blue underside, EMPTY center.
- **Cover** — Wide 16:9 landscape, macro tilt-shift photograph of an open handmade hardcover pop-up book at rainy dusk. Keep the left 38% softly defocused. Frame terracotta-roofed village, glowing windows, stone bridge, silver-haired three-head paper hunter with indigo cloak, red lining and raised amber lantern on the right, facing pine mist and ivory antlers. No typography. Export a 1920 × 1080 desktop plate and a 1080 × 1920 portrait crop focused on the bridge.

</details>

### 2026-11-29 · 恢复首版偏写实水彩剪纸造型

猎魔人的站姿、迈步和五种魔物的十幅姿态从首版原稿恢复。内置 ImageGen 以原稿为图像参考补绘其余十二个动作，并校正石桥封面中的猎魔人。原稿和补帧存放在 `tools/art-sources/`。造型、补帧提示与重建图集的方法见 [ART_SPEC.md](ART_SPEC.md)。

生产构建通过。浏览器 41 项回归通过，含 A/B/C 捷径、三段线索、雨夜机关与双撤离。黄昏、林雾和雨夜的同屏截图使用测试摆位。1440 × 900 下，村庄和雨夜药圃各取 240 帧，分别为 218.3 和 222.4 FPS。详见 [测试结果](output/papertrail-remake/checks.json)。

### 2026-11-29 · 俯视可读性、微风、银弩与翻起范围

- 游戏中的猎魔人改用 ImageGen 绘制的两组 Q 版原稿，打包为八个独立动作。站姿 2.46 米，宽度系数 0.78，焦点追踪胸口。五种魔物沿用原版造型。重建命令见 [美术规范](ART_SPEC.md)。
- 林下采样步长 1.02 × 1.08 米，乔木高 2.8–4.4 米，路缘保留 1.35 米。树木、林下植被与河岸芦苇绕根部微摆；巡查时为祭坛两根腐根保留了射击空间。
- 银弩增加四节衰减残影、0.85 米枪口和命中纸星。扫掠测试使用水平圆与垂直容差带的交集，保留障碍截断与最近命中顺序。
- 驿站与局内手札共享环境翻折开关和 13 / 19 / 26 米感知半径，本机浏览器保存选择。3.5 米翻折带位于半径内侧；关闭环境翻折，怪物和预警仍受半径限制。
- 构建通过；[关卡回归](output/papertrail-remake/checks.json) 41 项通过。1440 × 900 的 240 帧样本中，村庄 214.2 FPS、雨夜药圃 223.3 FPS。[专项验证](tools/verify-book-vision.cjs) 检查三个边界、过渡角、跨菜单持久化、固定树根、各向异性过滤、曳光实例与弹道容差。[截图与实测](output/book-vision/) 含实机入村、夜间射击、微风与同位摆放的祭坛首领对照。生产预览另验证桌面入村和 390 × 844 移动视口调节范围。

### 2026-11-29 · 微距工作台与多环关卡扩建

- 默认相机 15.2 米，俯仰 37°、偏角 20°、FOV 32°。跟随阴影默认 ±13.5 米，景深锚定主角胸口。F2 或反引号键在驿站和局内打开工作台。参数支持复制、保存和恢复默认。
- 场景候选按固定随机种子生成，随滑块过渡显隐。乔木渲染、碰撞和遮雨采用相同的密度权重。村落地被以草、低灌木和苔石为主，窗下点缀花坛。
- 关卡扩至 196 × 168 米和 600 秒，新增渔夫河湾、林缘岗楼、迷雾石冢与树洞溪泉。A 到 E 的落点、沟谷、永久桥、纸页坐标及手绘地图读取同一组关卡数据。
- 当前浏览器回归使用 [verify-expansion.cjs](tools/verify-expansion.cjs)。旧版纸页与关卡回归脚本所用点位对应此前地图。截图和测试结果见 [expanded-weald](output/expanded-weald/)。

### 2026-11-29 · 触感手札与空间交互

- 驿站采用实时雨夜，纸签执行 3D 翻页，出击依次压印、合书、推近、展现章节。行囊为两列三行皮槽，商店、魔物及线索使用可交互图集卡。各类魔物击退数按现有存档保存。
- Tab 地图支持滚轮、双指缩放、平移与红蜡图钉。开图时相机抬高，出图后金色引路箭头使用图钉的世界坐标。投影浮签跟随目标，F 快捷取物，Shift+F 全屏。返程手札绘制局内移动路线与携出物资估值。
- 工作台增加三套即时预设、黄铜滑块、可折叠分组和自定义开关。桌面与 390 × 844 触屏交互回归使用 [verify-journal-ritual.cjs](tools/verify-journal-ritual.cjs)。

### 2026-12-02 · 鱼梁回环、苍狼石坡与战斗读数

鱼梁木桩从河湾南岸单向通往芦苇栈道。岗楼可经苍狼石坡登顶或横切鹿蹄径。石冢俯射台与三折古墓阶通往药圃、铃阵和 E2。手札沿用实际路网，药圃、圣坛门前的纸幡与两处营地余烬随风摆动。

第四节的 M1–M16 共 25 只常驻魔物。M2 的北岸巡逻和定点伞菌、M8 的谷底灯妖和高脊哨位分别编队，各自共享遭遇警戒。这对应 18 支常驻编队、375 秒同时启用的 6 支增援和 1 名独立首领，共 32 个预置单位。首领半血召唤的两只孽鬼单独生成。

F2 工作台的「战斗血条」可以切换智能显隐和视野内常显。普通银矢造成 1 点伤害，撞晕的魔像承受 1.5 倍伤害。圣坛两侧腐根各锁去原始血槽的 15%，西根从左扣，东根从右扣。

主角沿 `hunter.glb` 的蒙皮外轮廓闪红，微血条跟随头骨。魔物沿图集透明轮廓闪红。两者共享受击计时，血片回缩耗时 0.4 秒。高脊缺口和石冢岩台会把下层铜铃带入默认镜头，玩家可以从两处高地直接射铃引怪。

桌面 Chromium 完成 42 项专项验收。走图与巡逻共检查 210 段，9 对掩体均可阻挡弹道。实战包含河湾双子诱离、石冢前后排协同、魔像撞墙后 1.5 点掉血，以及首领断根和半血召唤。另以 390 × 844 视口检查了首领血槽。见[专项记录](output/deep-weald/checks.json)与[实机截图](output/deep-weald/)。

30 项原关卡回归覆盖五座折桥、三条线索、首领击杀和双撤离点。生产构建通过，已从驿站正常入局、移动、射击、切换工作台和开合手札。见[关卡回归](output/deep-weald/expansion-checks.json)与[生产预览记录](output/deep-weald/production-checks.json)。

复测时先运行 `npm run dev`，再执行 `node tools/verify-deep-weald.cjs`。若 Playwright 安装在项目之外，可通过 `PLAYWRIGHT_MODULE` 指定其模块路径。

### 2026-12-03 · 夜间提灯与建筑投影

猎魔人右前方的暖光与背后补光随持弓、移动和翻滚的朝向平滑转动。村屋窗光固定在窗格，主光靠墙收回，角色和屋体都会遮住照向地面的灯光。工作台照明半径和净化提灯升级均作用于这对随身灯。

在村口同一栋房的中线和相邻房屋的分界，分别移动 4 厘米、2 厘米，两盏灯均跟随相同距离。每秒 60 帧采样时，180° 转身的灯位单帧最大转角为 7.64°。专项回归通过逐帧位置和 WebGL 像素验证随动与投影。启动开发服务后可运行 `node tools/verify-lantern.cjs`。[验收记录](output/lantern-light/checks.json) · [生产版本村口走行录像](output/lantern-light/village-lantern.mp4)

### 2026-12-03 · 战斗音频、猎弓前摇和体积法球

工作台开放拉弓基准时长、混音总音量和空间音效。主角和五种魔物共用采样与合成音频管理器。场景帧消费同一份战斗事件驱动声音和特效，银矢区分肉体、盾、石墙、木件与击杀。灯妖提灯和鹿首精的手端可聚能，三种法球使用 3D 内核、外壳、轨迹与地面色光。近战带状弧光随冲锋更新。

开发服务启动后运行 `node tools/verify-combat-av.cjs` 验证真实音频输出、拉弓打断、破风、飞行与爆裂。新增采样放入 `public/audio/`，按规格的 ID 和 `_01` 至 `_04` 命名。开发目录随文件增删更新，生产部署需重新构建目录清单。[验收记录](output/combat-av/checks.json)

`npm run build` 通过。Chromium 跑完 52 项音画专项、42 项关卡回归及 30 项整关回归，覆盖首领实战击杀和双撤离点。1440 × 900 下三种天气各采样 240 帧，测得 176–236 FPS，落点爆破截图为 74 个 Draw Call。采样用实际 OGG 和 MP3 验证，另测过损坏的 OGG 回退。[采样记录](output/combat-av/samples.json) · [关卡回归](output/combat-av/level-regression.json) · [整关回归](output/combat-av/extraction-regression.json)



## 战斗动作与调参

- 移动射箭时叠加跑步腿部动作，面向目标后撤时用较慢的反向步伐。主角体积设置同步影响模型、弓箭、碰撞和镜头。
- 五种怪物的尺寸和战斗数值可在工作台实时调整。近战默认前摇缩短至 0.22–0.31 秒。鹿首精警戒、脱战、起手及落点半径加倍，金色落点圈沿地形绘制并与伤害范围对齐。
- 浏览器验证覆盖前进与后撤射箭、正在进行的前摇实时调整、参数刷新保留，以及首领伤害边界。生产构建通过。

## 2026-12-04 · 南驿启动流程

- 独立加载页以资源分片下载推进至 78%，场景初始化推进至 92%，局内与马车画面预热后推进至 100%。模拟资源请求连续中断后，加载页内重试可恢复。
- 新增南驿 3D 马车、坐姿、按路程滚转的四轮和驾车镜头。黑幕后恢复原起点、站姿、局内镜头与 HUD。章节书保留原委托、行囊、商店、图鉴和视效设置。
- 正常演出按 2.55 秒编排，浏览器实测约 2.62 秒。减少动态效果时缩短为 0.65 秒。`?entry=quick` 为既有自动化保留直接打开章节书和快速入局的方式。
- Chromium 在 1440 × 900 与 390 × 844 验证加载、章节书、正常与缩短转场，并检查配装、商店、图鉴、局内移动、射击及翻滚。正常流程控制台无报错。

### 2026-12-04 · 世界雨水与屏幕雨效

- 雨滴与涟漪使用固定的世界落点。镜头移动只改变可见范围，雨滴沿同一斜风方向落下，屋檐和树冠仍能遮雨。
- 场景合成增加近景斜雨、边缘水滴和轻微折射，与世界雨共用天气雨量。屏幕中央减弱，减少动态效果模式关闭屏幕层。
- 生产构建通过。Chromium 验证晴天、雨天、转镜头、移动、屋顶遮挡与移动视口。逐帧对比确认屏幕雨层随时间移动，并保留中心可读性。

### 2026-12-04 · 行囊、箭矢与转身

- 探险手札占视口宽、高各 80%，双页等比例展开，地图保留原始比例。同类物品默认每组最多 49 件。先点击外部战利品再点击行囊物品即可替换，双格战利品会等空间足够后再交换。
- 驿站商人和多处补给箱加入普通、火焰、毒液箭矢。1 切换持有的类型，各类型保留已装数量。火焰默认 1.5 倍命中伤害，毒液为普通命中外加每层独立的 10 秒伤害。
- 空弓点击默认自动装箭并继续本次攻击，角色旁显示上箭进度。工作台提供手札大小、叠放上限、箭矢伤害与掉落倍率、装箭时长及选项、转身时间。默认 180° 转身用时 0.1 秒。
- 生产构建和离线启动通过。Chromium 桌面及横屏触控验证放大手札、满包替换、箭种切换、自动装箭、设置持久化与转身计时，核心逻辑校验验证三种直接伤害、重叠毒液和盾牌拦截。

### 2026-12-05 · 工作台实际数值与配置文件

- 工作台按实际范围和单位编辑数值。本机 Vite 开发及生产预览将确认的修改写入 `config/workbench.json`。游戏重开后读取该文件，「恢复初始值」使用最近一次成功保存的设置。
- 离线 HTML 内嵌构建时的初始值，并支持导入和导出 JSON。浏览器检查覆盖实际数值显示、落盘、服务重启后读回、生产预览、离线导入导出及旧浏览器缓存优先级。

### 2026-12-05 · 精力与随身箭矢

- 血条下方集中显示精力和有库存的箭矢。击发直接消耗行囊中的箭矢，空缺的类型自动从切换顺序中跳过。取消装箭操作和攻击声波光圈，拾取浮窗保留纵向滚动。
- 精力默认 100，攻击消耗 10，翻滚消耗 15，疾跑每秒消耗 10。其他时段每秒恢复 25。击发间隔默认 1 秒，翻滚可以在动作结束的当帧接续。数值可通过参数工作台写入项目配置文件。
- 横屏触屏布局在左侧状态区上方留出方向键空间，右侧提供疾跑和翻滚按钮。

### 2026-12-05 · 离线 HTML 参数保存

- 单文件构建将参数保存在 HTML 中。直接打开文件后，首次通过「保存」选择当前 HTML 并授权写入，此后修改参数自动写回文件，重新打开后读取已保存的值。
- 本机开发与预览继续使用项目配置文件，离线 HTML 的参数独立保存在所选 HTML 文件中。

### 2026-12-05 · 项目文件整理

- 项目根目录的 `折纸猎魔录.html` 是独立运行入口。开发代码、依赖、打包配置和素材源文件收纳在 `开发工程/`，说明及历史记录保留在 `docs/`。
- 构建生成的 HTML 位于开发工程内部，根目录游戏文件中的已保存参数由使用者保留。

### 2026-12-06 · 三种箭矢视觉反馈

- 普通箭矢的箭头带银白光；火焰箭带跳动火光、火星与飞行尾迹，命中或击杀敌人时迸出火焰碰撞效果。毒液箭呈绿色，敌人中毒期间周身浮现绿色气泡，毒效结束后消失。
- 效果沿用现有的箭矢伤害、命中和可叠加毒伤机制。根目录独立 HTML 已更新并保留原有内嵌工作台配置。
- 生产构建通过；浏览器效果及实际战斗中的视觉观感仍需进一步验证。

## 2026-12-06 · 行囊、战斗界面与敌人运动

- 行囊由六格增加为八格；左下 HUD 放大生命、精力和血瓶，加入猎魔人头像，血瓶右侧依次显示三种箭矢及数量，空箭矢保持可见但不可选。所有角色头顶血条宽高增加 50%。
- 敌人的位置和朝向现在与主角一样在固定模拟步之间插值，改善高刷新率下的运动断续；景深和受击边缘效果仍保留，离焦时仍可能看见柔化。
- 验证：生产构建通过；八格装满及溢出检查通过；Chromium 桌面和 800×400 横屏检查头像、三种箭矢和空库存状态，无页面异常。尚未在实体手机或不同刷新率的显示器上实测敌人观感。根目录独立 HTML 保留原有参数，未自动覆盖；新构建位于开发工程/dist/index.html。

## 2026-12-06 · 雨天屏幕边缘

- 加强屏幕边缘的近景雨丝、镜头水滴及折射，雨量继续控制效果强度；中央视野保持较清晰，减少动态效果设置仍会关闭屏幕雨效。
- 生产构建通过；Chromium 分别检查晴天及暴雨入局，未发现页面报错。未在实体手机上测试。

- 更正雨效方向：雨丝恢复原有强度，增强的是屏幕边缘附着镜头的雨滴、折射和缓慢下滑水痕。暴雨预设下 Chromium 画面和生产构建检查通过，无页面错误。

## 2026-12-06 · 根目录交付规范

- 按用户要求，所有游戏调整必须更新根目录 `折纸猎魔录.html`。构建流程现自动同步该文件，并保留其中原有的内嵌工作台设置；项目规范记录于 `AGENTS.md`。
- 已将本次背包、UI、敌人运动和镜头雨滴调整同步到根目录。校验原调参内容哈希未变，直接打开根目录 HTML 入局，头像及三种箭矢显示正常，无页面异常。

## 2026-12-06 · 修复动画重置

- 用户反馈所有动画无法正常播放。原因是敌人插值每帧创建新的运行状态对象，导致猎魔人动画混合器与怪物纸片运动状态每帧被误判为新一局而重置。改为每一局复用固定的渲染状态对象，保留敌人帧间插值。
- 构建已同步根目录游戏并保留原调参。Chromium 实时行走采样确认腿部骨骼持续变化；深林回归脚本完成，包括五种敌人的瞄准、命中、攻击及首领流程。此前只验证游戏时间和静态截图，没有验证骨骼动画，不能作为动画正常的依据。

## 2026-12-06 · 镜头水渍与雨声音量

- 镜头边缘水滴增加明显的出现、快速滑落与消失过程，并拉开水滴大小差异；雨丝保持原有设计。两层雨声增益降至原来的约 55%，遮挡下的衰减仍保留。
- 构建已同步根目录游戏并保留内嵌调参；直接打开根目录 HTML，在暴雨中按真实时间检查连续画面，无页面报错。未进行人工听音评价。

- 镜头水滴改为沿屏幕完整高度快速下滑，从上方出现后滑出底部，出现频率也提高；水滴仍集中在左右边缘，不会在屏幕中途因分格而消失。构建同步根目录，Chromium 暴雨连续画面检查无页面报错。

- 修复镜头水滴偏向右侧的问题。水滴覆盖全屏宽度，左右较密、中央较疏，并沿屏幕完整高度下滑。根目录 HTML 的实时暴雨画面无错误。另在九帧中单独检查水滴，确认左右均有较多水滴，中央较少。构建保留已保存的工作台设置。

## 2026-12-06 · 手机横屏操作与界面

- 手机横屏放大正文、补给数量和操作按钮。章节书改为双栏加横向纸签，地图与八格行囊并排，商人、图鉴、工作台、返程界面采用横屏滚动布局并避开屏幕安全区域。
- 左侧摇杆支持斜向移动，右手可点按场景射箭或拖动修正瞄准，并可用疾跑、翻滚、调查和拾取。移动、疾跑与射箭使用各自的触点。游戏中旋至竖屏会清空触控状态并暂停战斗计时。
- 生产构建更新根目录游戏并保留已存工作台参数。直接打开根目录文件，在 844×390 和 568×320 的 Chromium 触屏模拟中验证多指战斗、商店、图鉴、背包、调参、返程和旋转恢复。
既有章节与手札回归全部通过，包含桌面键鼠操作、双格交换，以及手机地图双指缩放、图钉和成功撤离。满包测试数据改为按实际容量填满。

## 2026-12-10 · 网页工作台自动保存

- 网页工作台在滑块、开关、预设、滚轮镜头距离和 JSON 导入发生变化时保存到当前浏览器。刷新和重新打开会载入已存调参，其他玩家使用各自的设置或网站默认配置。
- 网页工作台可导入、导出配置。「恢复默认」清除当前浏览器为该游戏保存的调参。本机项目预览与离线 HTML 仍分别写入配置文件和用户授权的 HTML。
