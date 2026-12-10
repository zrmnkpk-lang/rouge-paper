# 折昼残章 · Shattered Solstice（rougework）

纸艺立体书风格的欧陆奇幻 Roguelite 动作游戏与配套法术实验原型目录。

## 核心入口页面

- [ashen-vigil.html](./ashen-vigil.html)：《折昼残章 · Shattered Solstice》单文件完整版游戏。启动即进入「火漆充能加载封面 → 合卷待启封 → 双页翻书选角 → 两章六关实战」，并内置《折昼残章》编年世界观、三位破昼行者、九类魔物与两位首领的图鉴档案及 `F2` 参数配置台。
- [cover-loading-preview.html](./cover-loading-preview.html)：加载封面效果、四阶段状态机与全部文案/角色设定交互演示页（可实时切换 `加载充能 0%–94%+`、`待启封合卷`、`翻页展开`、`角色/魔物志弹窗`，并包含桌面端与移动端视角预览）。
- [spell-arena/free-aim-spells.html](./spell-arena/free-aim-spells.html)（说明见 [spell-arena/README.md](./spell-arena/README.md)）：独立法术自由瞄准原型；其构建脚本 [spell-arena/build.mjs](./spell-arena/build.mjs) 依赖上级目录的 `../../alien-explore` 资源。

## 目录结构

```text
rougework/
├── README.md                          # 本说明文档
├── ashen-vigil.html                   # 完整单文件游戏本体（含新装封面、自定义纹章与世界观图鉴）
├── game_server.py                     # 本地游戏与参数持久化服务
├── 启动游戏服务.cmd                    # Windows 双击启动服务
├── cover-loading-preview.html         # 加载封面动效、状态机与角色志交互预览页
├── assets/                            # 游戏专属品牌徽记、漫画写实头像 LOGO 与技能写实卡图集
│   ├── shattered-solstice-game-logo.png  # 烬火祭司（皮平·温斯洛）漫画写实风游戏本体头像 LOGO
│   ├── shattered-solstice-game-logo.webp # 内嵌于游戏页眉与图标的 WebP 压缩版游戏 LOGO
│   ├── skill-cards-atlas.png          # 36 张写实风独立技能卡与遗物图标原图集
│   ├── skill-cards-atlas.webp         # 内嵌于单文件游戏的 36 枚技能卡 WebP 精灵图集
│   ├── shattered-solstice-crest.svg   # 《折昼残章》裂阳·弦月·星棱·书翼矢量纹章徽记
│   └── shattered-solstice-logo.svg    # 《折昼残章 · SHATTERED SOLSTICE》矢量标题徽标
├── docs/                              # 设计文档与设定集
│   ├── 折昼残章_世界观全角色设定与加载封面文案.md
│   ├── 角色技能卡片大全.md
│   ├── UI_BOOK_OPTIMIZATION_SPEC.md
│   ├── HERO_MOTION_COMBAT_FEEL_SPEC.md
│   ├── HERO_ATTACK_FRAMES_SPEC.md
│   ├── COMBAT_VFX_REALISM_SPEC.md
│   └── HERO_ACTION_VFX_AUDIO_SPEC.md
├── art-review/
│   ├── 2026-12-02/                    # 立体书封面/展开页/角色设计视觉评审图与提示词
│   └── 2026-12-04/                    # 三位主角 2 帧攻击关键姿态参考图与 8 组半写实特效参考图
└── spell-arena/                       # 法术瞄准原型与离线打包工程
```

## 文档导航

- [《折昼残章》世界观、全角色设定与加载封面文案](./docs/折昼残章_世界观全角色设定与加载封面文案.md)：包含命名立意、封面四段式加载状态机、五段充能文案、至日折昼世界观编年、三名主角/九类普通与精英敌兵/两位章节首领的完整姓名与身世故事、角色关系图及源码映射表。
- [角色技能卡片大全](./docs/角色技能卡片大全.md)：三位主角的初始武器、新版专属卡与通用强化，以及五种附属技能的成长规则。
- [立体书选角界面优化规范](./docs/UI_BOOK_OPTIMIZATION_SPEC.md)：合卷封面、火漆月印交互与翻页构图设计规范（视觉评审见 [art-review/2026-12-02/prompts.md](./art-review/2026-12-02/prompts.md)）。
- [角色动作与打击感规范](./docs/HERO_MOTION_COMBAT_FEEL_SPEC.md)：三位主角的移动、闪避、主武器三拍动作、元素反馈与浏览器验收记录。
- [主角动作偏差修正与 2 帧攻击关键姿态规范](./docs/HERO_ATTACK_FRAMES_SPEC.md)：修正折纸拆层局限，为夜巡者、星弦猎手、烬火祭司接入「蓄势 Frame 1 → 爆发 Frame 2」全姿态攻击关键帧与全部对比参考图。
- [攻击与附属技能半写实特效优化规范](./docs/COMBAT_VFX_REALISM_SPEC.md)：3 项主武器与 5 项附属技能升级半写实绘本发光特效的分层设计、参考图与渲染规范。
- [主角全动作与全特效音效需求与合成规范](./docs/HERO_ACTION_VFX_AUDIO_SPEC.md)：覆盖移动脚步、急停折返、角色差异化闪避、攻击前摇/爆发与全附属技能特效的 Web Audio 合成方案。

## 战斗判定

攻击命中以角色卡片的投影矩形为基础，并随体型参数缩放。玩家受击框的宽高各为卡片框的 92%，从四边等比例内缩。敌方弹体、范围攻击和接触伤害都使用这个受击框。高速弹体使用连续碰撞检测。远程敌人（含首领）弹体速度为原来的 1.5 倍，发射后先飞行 0.1 秒，再开始检测命中。敌方弹体和高对比拖尾绘制在战斗特效上方。近战冲刺与砸地的前摇缩短一半。

两章战场默认长宽各为原版的一半，纸艺装饰单件缩放为原来的 1.5 倍。装饰按场地分散生成，数量随密度参数调整。六关和两场首领战在入场时各随机生成一座月井，沿用原有回血和吸取月烬的规则。旧 F2 存档载入时会换算场地尺寸，保留其他参数。

F2 参数台的「技能卡」按通用、角色与抽卡分组。「武器参数」包含初始武器和五种附属技能的基础数值。「场景装饰」可调整密度和建筑立起距离；密度按类别影响石门、墓碑、普通石柱、植物等装饰，0 可清空装饰，1 为基准数量，回血月井不受密度影响。战斗中的场景调整即时生效，普通石柱的碰撞也随之更新。

幽影怨灵会短暂蓄力并发射紫色弹体，弹体与其拖尾可见，命中按弹体路径判定。

## 网页版与参数保存

在线试玩 [《折昼残章》](https://zrmnkpk-lang.github.io/rouge-paper/rougework/)。在 F2 参数台调整数值后，设置会立即生效并自动保存到当前浏览器。同一浏览器刷新、关闭后重开或在网站更新后重新访问时，会读取上次的设置。换浏览器或设备、退出无痕窗口，或清除网站数据后，需要重新设置。可以在参数台的 JSON 工具中复制配置，并在另一台设备上粘贴应用。

## 本地运行和参数保存

直接双击 `ashen-vigil.html` 即可启动，无需开启服务。在支持文件系统访问的 Chromium 或 Edge 浏览器中，第一次打开 F2 参数台后，点击「授权保存到 HTML」并选择当前的游戏 HTML 文件。授权后每次修改参数会自动写入该文件，关闭并重新打开后直接读取 HTML 内的数值。浏览器可能在重新启动后要求再次授权，参数台顶部会显示当前保存状态。

已有项目配置已合并到 HTML 中。若浏览器不支持文件写入，参数台会提示，此时可以使用参数台的「下载固化 HTML」导出当前设置。
