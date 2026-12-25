# CurvedSingleText

## 快速接入

1. 将 ArcLayout.ts、GlyphAtlas.ts、CurvedSingleText.ts 放到 Cocos Creator 3.8.8 工程 assets 下的同一目录。启用 2D、UI 和 Tween。
2. 在工坊选择「导出 → 参数代码」，将得到的 title.ts 放入同一目录。组件包不含字体。请先注册所需字体，或改用系统字体。
3. 把下方 showTitle 函数放在同目录的脚本中，在场景启动后传入 Canvas 下的 UI_2D 空节点。组件会以节点为视觉中心排版并播放入场动画。
4. 只需要静态标题时，将 play() 换成 seek(1)。外部时间轴可调用 seek(已过秒数 / title.seconds)。字体晚于标题注册时调用 refresh(true)。

逐字索引从 0 开始，计入中间空格。只接受可信配置。需要先处理外部 JSON 时，请校验字段类型和范围，再传给组件。

## Quick start

For Cocos Creator 3.8.8 with 2D, UI, Tween and Canvas 2D. Copy the three TypeScript files into the same folder under assets. Attach the component to a UI_2D node under a Canvas. The node origin is the ink centre. Register any custom font first. Use one instance per title.

```ts
import type { Node } from 'cc';
import { CurvedSingleText, type GlyphTransform } from './CurvedSingleText';
import { preset } from './title'; // TypeScript export from the editor

export function showTitle(node: Node) {
    const title = node.getComponent(CurvedSingleText) ?? node.addComponent(CurvedSingleText);
    title.configure(preset.config);
    title.clearGlyphs();
    for (const [index, edit] of Object.entries<GlyphTransform>(preset.glyphs)) {
        title.setGlyph(Number(index), edit);
    }
    title.play();
    return title;
}
```

The exported TypeScript file contains data only. For JSON exports, use the JSON asset's .json value as the preset instead. A numeric index refers to a grapheme in the trimmed string, counting internal spaces. Use menu-generated data or trusted files, never pass untrusted objects directly to configure().

- configure({ text: 'Hello!', family: 'sans-serif', angle: 30 }) updates the layout.
- Positive angle curves up. Nonzero radius overrides angle. Tilt 0 keeps glyphs upright, 1 follows the tangent.
- maxWidth and maxHeight fit the static bounds. Local edits and overshoot can exceed them.
- setGlyph(0, {y: 5, rotation: 8, scale: 1.1, tint: '#ffc060'}) edits one glyph. Positive Y points up and angles are counterclockwise. Pass null to clear one edit.
- play() starts the Tween. seek(0.5) stops it at halfway. Use title.seconds for timeline integration. Destroy the node to release its atlas.
- refresh(true) rebuilds the atlas after a late font load. The editor does not embed fonts in exports. Register the same family and weight in the game, or replace the font stack.
- Supports short single-line Latin and Chinese titles. Maximum 80 graphemes and 2048 × 2048 atlas. No complex script shaping, bidirectional or multiline layout. Validate fonts and Canvas support on each target.

MIT. See LICENSE.
