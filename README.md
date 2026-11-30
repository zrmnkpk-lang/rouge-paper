# 折纸猎魔录

《鸦栖村与低语密林》是一款浏览器立体书动作撤离游戏。玩家携提灯入村，在 600 秒内调查失踪案、展开折纸捷径，并从马车或符文石门撤离。

## 本地运行

需要 Node.js 20.19+（20.x）或 22.12+。

```sh
npm ci
npm run dev
```

打开 [开发预览](http://127.0.0.1:5226/alien-explorer/)。运行 `npm run build` 生成 `dist/`，再用 `npm run preview` 打开 [生产预览](http://127.0.0.1:4226/)。

WASD 移动，左键射击，E 调查，F 拾取，Tab 打开探险手札，F2 打开实时调参工作台。游戏也支持触屏。

## 线上部署

[打开线上游戏](https://rouge-paper.zrmnkpk.workers.dev/)。

GitHub 的 `main` 分支触发 Cloudflare Workers Builds。构建命令为 `npm run build`，发布命令为 `npx wrangler deploy`，`wrangler.jsonc` 将 `dist/` 发布到 `rouge-paper` Worker。

首次访问会先打开猎魔手札，同时在后台准备场景。下载较慢时，手札会显示已下载的资源量。入村按钮在场景可以渲染后启用。网络错误或资源下载停滞可在手札内重试。

更新图集、纸纹或 `tiles.glb` 后，使用装有 Pillow 的 Python 运行 `py -3 tools/prepare-web-assets.py`，重新生成手札和场景的两个资源包。资源包内含 WebP 图集和精简建筑模型，Cloudflare 构建时直接使用。

## 项目资料

- [关卡与操作](level-design.md)
- [美术规范](ART_SPEC.md) · [项目总纲](GUIDELINE.md) · [机关设计](puzzle-system-design.md)
- [桌面实机](output/journal-ritual/ritual-overview.jpg) · [触屏实机](output/journal-ritual/touch-overview.jpg) · [浏览器验收](output/journal-ritual/checks.json)

## 第三方素材

部分场景模型、插画图集和纸张纹理来自 Shikhar 的 Papertrails 项目。MIT 版权及许可声明随资产分发。[Papertrails](https://github.com/xikhar/papertrails) · [许可声明](public/PAPERTRAILS-LICENSE.txt)
