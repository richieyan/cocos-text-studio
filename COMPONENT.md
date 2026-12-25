# CurvedSingleText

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
