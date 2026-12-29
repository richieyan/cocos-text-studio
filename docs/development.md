# 开发、检查和静态部署

[项目首页](../README.md) · [使用指南](guide.md) · [组件接入](cocos.md)

## 选择构建方式

在仓库根目录运行。需要 Node.js 20+ 和 npm。首次检出或锁文件变化后执行 `npm ci`。

| 目标 | 命令 | 产物 |
| --- | --- | --- |
| 本地编辑，免装 Creator | `npm start` | 重建轻量版并启动服务 |
| 只生成轻量站点 | `npm run build` | dist |
| 只生成引擎示例 | `npm run build:creator` | example/build/web-mobile |
| 用现有引擎产物组装网页 | `npm run build -- --creator` | dist，包含 creator 子目录 |
| 从源码构建完整站点 | `npm run build:full` | 重建示例和完整 dist |
| 查看当前站点 | `npm run preview` | 只读取 dist |

网页构建会替换 dist，请把自定义素材和未提交的配置保存在其他目录。预览服务只监听本机，默认地址为 [127.0.0.1:8830](http://127.0.0.1:8830/)。若端口被占用，可在 macOS 或 Linux 终端运行 `PORT=8831 npm run preview`。

### 指定 Creator

完整构建需要 Creator 3.8.8。[构建脚本](../scripts/build-creator.mjs) 会把 example 的场景、脚本和配置复制到临时目录中执行导出。macOS 默认寻找标准安装目录，其他平台默认在 PATH 查找 CocosCreator。也可显式指定可执行文件，例如在 macOS 终端运行以下命令。

```sh
export COCOS_CREATOR="/Applications/Cocos/Creator/3.8.8/CocosCreator.app/Contents/MacOS/CocosCreator"
COCOS_VERBOSE=1 npm run build:full
npm run preview
```

仅修改网页控件时，可以沿用现有引擎产物。修改共享排版或动画算法后，请重新执行完整构建，避免画布和引擎使用不同版本。

## 源码位置

| 改动 | 对应文件 |
| --- | --- |
| 预设、数据校验、序列化 | [web/config.mjs](../web/config.mjs) |
| 控件、文件导入、动画播放、嵌入式预览 | [web/studio.js](../web/studio.js) |
| 画布绘制、透明图导出 | [web/renderer.ts](../web/renderer.ts) |
| 示例背景 | [web/landscapes.js](../web/landscapes.js) |
| 共享几何和动画 | [ArcLayout.ts](../example/assets/scripts/curved-text/ArcLayout.ts) |
| 字体测量和图集 | [GlyphAtlas.ts](../example/assets/scripts/curved-text/GlyphAtlas.ts) |
| 引擎节点、纹理和 Tween | [CurvedSingleText.ts](../example/assets/scripts/curved-text/CurvedSingleText.ts) |
| 网页产物、组件压缩包 | [scripts/build.mjs](../scripts/build.mjs) |

组件包中的 README 来自根目录 [COMPONENT.md](../COMPONENT.md)。修改公开 API 时请同步更新该文件和 [中文接入指南](cocos.md)。

## AI 接入和打包

两类构建都通过 scripts/distribute.mjs 在独立临时目录打包 CLI、MCP、Skill、组件和授权字体。构建机需要 npm 和当前系统的 @napi-rs/canvas 可选二进制依赖。发布包在 dist 内，随静态站点提供，不执行 npm publish。用 Node.js 24 构建验收。变更公开包时同步更新 package.json、锁文件、CLI/MCP 版本、命令示例和站点包校验规则，避免覆盖已发布的版本链接。

- 编辑器和 CLI 共用 web/config.mjs、web/share.mjs、web/renderer.ts 与 Creator 排版代码。CLI 构建单独注入 cli/canvas.mjs。
- npm run build 后，在临时目录运行 npx -y 加上构建产物 .tgz 的绝对路径和 presets 等命令。核验 SHA256SUMS.txt、安装的 Skill 和生成的组件。
- 打开 share 生成的链接，确认「链接设计」保留字形修正。检查无效链接、移动布局、剪贴板不可用时的手动复制，以及托管版中英文切换。
- 站点使用 nosh-tools 的独立发布流程。先核对变更范围，再执行获授权的部署。

## 提交前检查

```sh
npm test
npm run typecheck
npm run build
npm run preview
```

如有 Python Playwright 和 Chrome，可在另一个终端运行 `python3 tests/browser.py`。自定义端口时执行 `python3 tests/browser.py http://127.0.0.1:8831/`。测试会操作独立浏览器页面，检查导入导出、拖动、时间轴和窄屏布局。完整版本还会检查 Creator 预览。涉及引擎的改动请在上述流程中将 build 换成 build:full。

## 部署

将 dist **目录里的全部文件**放到静态网站的发布目录，保留原来的相对层级。站点可以位于子路径。请用 HTTP 或 HTTPS 访问，直接双击 index.html 可能无法加载模块或字体。

- 页面应能显示八个带背景的预设。首次访问请检查浏览器网络面板是否有资源加载失败。
- 点击「下载组件」，确认压缩包有三个 TypeScript 文件、README 和 LICENSE。
- 发布完整版时，保留 creator 和 notices 目录。在同一站点下加载预览页，确认「Cocos 预览」能重播并显示引擎版本。
- 保留字体目录下的版权与许可文件。自定义字体与背景的分发权限由素材使用方确认。
