# Cocos Text Studio

在浏览器中设计单行游戏标题，导出透明 PNG 或配置，交给 Cocos Creator 3.8.8 渲染。网页编辑器与游戏组件共用字形图集生成、圆弧排版和逐字动画算法。

A visual editor for single-line game titles. Design a curved headline in the browser, then export it as a transparent PNG or replay it in Cocos Creator. See the [English quick start](#english-quick-start) and [component guide](COMPONENT.md).

![Cocos Text Studio 编辑器界面](docs/studio.png)

## AI 接入

在[在线编辑器](https://tools.noshgames.com/cocos-text-studio/)选择「AI 接入」，复制当前标题的完整配置与提示词，或生成可继续编辑的设计链接。链接只在页面首次载入时导入独立预设。链接里的文字可被接收者读取，不含字体文件和背景图。

```sh
npx -y https://tools.noshgames.com/cocos-text-studio/cocos-text-studio-1.0.0.tgz render --preset victory-gold --text "完美通关！" --output title.png
```

[CLI 与 MCP 接入指南](docs/AI.md) · [项目级 Skill](skills/cocos-text-studio/SKILL.md) · [预设数据](https://tools.noshgames.com/cocos-text-studio/presets.json)

## 从这里开始

| 你想做什么 | 入口 |
| --- | --- |
| 做第一张弧形标题图 | [图文教程 · 完美通关！](docs/guide.md) · [可导入的 JSON](docs/perfect.json) |
| 在游戏里实时换文字、播放动画 | [Creator 接入指南](docs/cocos.md) · [英文组件手册](COMPONENT.md) |
| 查参数单位、索引和时长 | [配置速查](docs/guide.md#参数速查) |
| 排查预览、字体或导出问题 | [常见问题](docs/faq.md) |
| 构建和发布静态网页 | [开发与部署](docs/development.md) |

**只需要一张图片**时，启动轻量版，选预设并修改文字，然后点「导出 → 透明图像」。同时保留一份 JSON，方便以后改稿。需要动态换字时，选择「下载组件」和「导出 → 参数代码」，将两份文件一起交给开发者。

## 本地运行

使用 Node.js 20 或更高版本和 npm。默认网页不需要安装 Creator。

```sh
npm ci
npm start
```

打开 [本地工坊](http://127.0.0.1:8830/)。默认只监听本机。可设置 PORT 环境变量切换端口。修改源码后重新运行构建，再刷新预览。

### 带引擎对照的完整版本

先在仓库根目录执行一次 `npm ci`。如果轻量版正在运行，按 Ctrl+C 停止它，避免占用同一个端口。安装 Cocos Creator 3.8.8。macOS 默认使用标准安装路径，其他环境可将 COCOS_CREATOR 指向 Creator 可执行文件。构建脚本在临时目录导出独立 Web Mobile 工程。

```sh
npm run build:full
npm run preview
```

再次执行 `npm start` 会重新生成轻量版。保留已有完整版时直接运行 `npm run preview`。

顶部「Cocos 预览」会把同一份标题参数和字体交给嵌入的引擎实例。确认字距、描边和动画时可直接重播。引擎预览使用深色背景。主画布使用 Canvas 2D，字体度量、像素采样和抗锯齿可能随设备变化。

也可以将 [example](example) 作为独立工程导入 Creator，打开 [Example.scene](example/assets/scenes/Example.scene)，运行后点击重播。组件只需 [三个 TypeScript 文件](example/assets/scripts/curved-text)，接入示例见 [COMPONENT.md](COMPONENT.md)。

## 使用

1. 选一个预设。设置文案、字体、字距、弧度或半径，调节跟随切线的比例。正角度向上拱，零角度水平。最大宽高为零时取消对应限制。
2. 在「样式」中编辑渐变、描边和立体底边。点击画面里的字并拖动，可在「单字」中细调位置、旋转、缩放、透明度和乘色。
3. 「动画」提供四种入场方式。点击播放或用空格键暂停，拖动时间轴检查任意进度。开启「水平对照」时，导出也采用水平布局。
4. 上传本地字体或预览背景。文件在当前页面处理，刷新后需要重新加载。内置 Titan One、Fredoka 与资源圆体特粗中文子集。未覆盖的字形可能使用系统字体。字体、背景图片和播放进度不写入标题配置。

| 输出 | 用法 |
| --- | --- |
| 透明 PNG | 以 2 倍设计尺寸输出动画结束帧，含逐字修正，自动围绕字形取景，保留少量透明边距 |
| JSON | 保存当前配置和逐字参数。重新导入时替换选中的预设。刷新页面前请导出需要保留的修改 |
| TypeScript | 导出具名常量 preset。运行时先注册相同字体或替换 family |
| 下载组件 | 打包三个 TypeScript 文件、组件说明和 MIT 许可，不包含字体或引擎 |

针对中文和拉丁字母的短标题设计。单行最多 80 个字素，图集最大 2048 × 2048。没有多行排版、双向文字及复杂连写整形。大幅缩放时会受到图集采样分辨率限制。微信和原生平台需另行确认环境的 Canvas 2D、字体加载和贴图能力。

## 构建和检查

| 命令 | 作用 |
| --- | --- |
| npm test | 排版、图集、运动曲线、JSON 校验和导出测试 |
| npm run typecheck | 检查浏览器渲染器与共享 TypeScript 核心。Creator 工程使用编辑器生成的类型声明 |
| npm run build | 生成轻量网页到 dist，不需要 Creator。每次重建会替换 dist |
| npm run build:creator | 单独构建 example/build/web-mobile |
| npm run build -- --creator | 将已构建的 Creator 示例嵌入网页 |
| npm run build:full | 依次执行上面两步 |
| npm run preview | 预览已有 dist，不重新构建 |

可选端到端检查需要 Python Playwright 和本机 Chrome。保持本地预览服务运行，在另一终端执行 `python3 tests/browser.py`。也可以在命令后指定自定义预览 URL。测试使用独立浏览器上下文，检查预设、单字拖动、时间轴、导入导出、本地字体、移动端布局以及可用时的引擎对照。

发布静态站点时可将 dist 中的全部内容部署到子目录。请使用 HTTP 服务打开。不要将本地字体样本或其他受限素材添加到版本库。npm 包设置为 private，防止误发布到 npm。

## English quick start

Use Node.js 20+ and run `npm ci` followed by `npm start`. Open [the local editor](http://127.0.0.1:8830/). The interface is in Chinese. Click and drag a letter to move it. Use 导入配置 for JSON input, 下载组件 for the runtime ZIP and 导出 for PNG, JSON or TypeScript. Edits are held in memory. Save JSON before leaving the page.

For the optional engine preview, install Creator 3.8.8, set COCOS_CREATOR to its executable if needed, run `npm run build:full` and then `npm run preview`. The default build works without Creator. Deploy the contents of dist under any static HTTP path. The editor uses local assets only. Uploaded files stay in the browser. Use the same font in your game for a close visual match.

## License

Studio code, component and procedural scenery are available under the [MIT License](LICENSE). This is an independent project. The bundled fonts have separate [copyright notices and SIL OFL licenses](web/fonts/sources.md). The optional Creator build includes the [Cocos Engine license](notices/Cocos-Engine-MIT.md). The Creator editor is not included.
