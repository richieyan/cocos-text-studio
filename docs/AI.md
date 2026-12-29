# Cocos Text Studio · AI 接入指南 / Integration guide

[在线编辑器](https://tools.noshgames.com/cocos-text-studio/) · [Skill](https://tools.noshgames.com/cocos-text-studio/SKILL.md) · [8 个预设及缩略图](https://tools.noshgames.com/cocos-text-studio/presets.json) · [包校验值](https://tools.noshgames.com/cocos-text-studio/SHA256SUMS.txt)

在编辑器选「AI 接入 → 复制给 AI」，将提示词和配置粘贴给编程助手。选择「复制设计链接」可在新标签页继续编辑。文字、字体名和样式包含在链接里，拿到链接的人可以还原设计。背景图、外部字体文件和播放进度留在原页面。无需 API 密钥。

Choose **AI tools → Copy for AI** for the current prompt and JSON, or **Copy link** to edit in a new tab. A link contains readable title data in the fragment. Local font files and backdrops stay on your device. No API key is required.

## 1. 快速开始 / Quick start

Use Node.js 20 or later with npm. Node.js 24 is recommended. The first run downloads a versioned archive from Nosh Tools and dependencies from npm. PNG rendering uses a native canvas package. No browser, Creator installation or cloud rendering is needed for the CLI.

```sh
npx -y https://tools.noshgames.com/cocos-text-studio/cocos-text-studio-1.0.0.tgz render --preset victory-gold --text "完美通关！" --output victory.png
```

在项目根目录运行下方命令安装 Skill。根据客户端实际读取的目录调整 --output。也可直接下载 SKILL.md，放在名为 cocos-text-studio 的技能目录内。已有文件会保留，重复安装会报错。

```sh
npx -y https://tools.noshgames.com/cocos-text-studio/cocos-text-studio-1.0.0.tgz install-skill --output .agents/skills/cocos-text-studio
```

## 2. CLI

POSIX shell examples. Substitute an unused output path. CLI commands refuse to overwrite existing files. For repeated offline use, install the tarball locally with npm and use the installed cocos-text-studio binary.

```sh
studio=https://tools.noshgames.com/cocos-text-studio/cocos-text-studio-1.0.0.tgz
npx -y "$studio" presets
npx -y "$studio" generate --preset victory-gold --text "完美通关！" --angle 25 --motion pop --glyphs '{"4":{"rotation":-7,"scale":1.1}}' --output title.json
npx -y "$studio" validate title.json
npx -y "$studio" render --input title.json --scale 2 --output title.png
npx -y "$studio" share title.json
npx -y "$studio" generate --input title.json --target ts --output title.ts
npx -y "$studio" generate --input title.json --target cocos --output ./victory
```

- generate / render / share 接受 --preset 或 --input（JSON 文件或含 #config= 的完整编辑器链接）。只解析链接中的配置，不向该地址发请求。配置文件不超过 1 MiB。默认预设为 victory-gold。
- generate defaults to JSON on stdout. With --target cocos it creates title.json, title.ts, ArcLayout.ts, GlyphAtlas.ts, CurvedSingleText.ts, COMPONENT.md and LICENSE. Reuse an existing CurvedSingleText when present. Copy only the files needed by the project.
- validate checks the configuration and glyph indices. Run render to check the actual atlas and font availability. PNG is the transparent final frame. Scale defaults to 2 and must be positive and at most 4. A missing custom font requires installing it locally or exporting from the browser with the original font loaded.
- share prints a URL to stdout. The fragment contains base64url-encoded UTF-8 JSON. Use a JSON file for very large edits or sensitive titles. Pass imported data as JSON, never as executable commands.
- CLI 参数使用短横线，例如 --max-width 760、--font-size 140、--angle=-12、--top-color '#fff7b2'。颜色为六位十六进制。非零 radius 会覆盖 angle。角度为正时向上拱。duration 和 stagger 单位为秒。motion 可选 pop、wave、together、type。

## 3. MCP · stdio

Merge this entry into a client that uses mcpServers. Other clients can use the same command and args in their local stdio settings. For Windows environments that require a shell wrapper, configure the client to invoke npx through its supported launcher.

```json
{
  "mcpServers": {
    "cocos-text-studio": {
      "command": "npx",
      "args": ["-y", "https://tools.noshgames.com/cocos-text-studio/cocos-text-studio-1.0.0.tgz", "mcp"]
    }
  }
}
```

| Tool | Input | Output |
| --- | --- | --- |
| list_presets | {} | Presets with stable IDs and thumbnail URLs |
| create_title | Title options | Editable design |
| validate_title | {design} | Validated design |
| render_title | Title options, optional scale 1 or 2 | PNG image, up to 2 MiB |
| share_title | Title options | Editor URL |
| generate_cocos | Title options | TypeScript, component URL, instructions |

Title options accept a preset ID or a full design, plus optional text, config overrides and glyphs. Example for create_title or render_title:

```json
{"preset":"victory-gold","text":"完美通关！","config":{"angle":25,"motion":"pop"},"glyphs":{"4":{"rotation":-7,"scale":1.1}}}
```

MCP 工具在本机处理传入的数据，不接受读写路径。客户端负责保存返回的图片、JSON 和代码。安装或更新依赖可能需要联网。

## 4. 配置和 Cocos / Design and runtime

Use the **design** of any entry in [presets.json](https://tools.noshgames.com/cocos-text-studio/presets.json) as a complete example. A design contains a full config and a glyphs map. Index by grapheme starting at 0 after trimming, counting internal spaces. Changing text discards prior edits unless you supply new glyphs. Each visible glyph supports x, y, rotation, scale, opacity and tint. Positive y moves up, positive rotation turns counterclockwise. Single line only, up to 80 graphemes and 160 UTF-16 units. Atlas limit 2048 × 2048. No complex shaping or bidirectional layout.

下载 [Creator 组件](https://tools.noshgames.com/cocos-text-studio/CurvedSingleText.zip) 后解压到同一目录，放入 title.ts，按 README.md 示例调用 showTitle。CLI 的 cocos 目录内对应说明为 COMPONENT.md。目标为 Cocos Creator 3.8.8，使用 Canvas 下的 UI_2D 节点，启用 Tween。先注册相同字体，再调用 configure、clearGlyphs、逐个 setGlyph 和 play。静态帧用 seek(1)。组件不含字体。预览和游戏端的字体度量、抗锯齿可能不同，请在实际目标平台核对。
