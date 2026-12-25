# 将标题接入 Cocos Creator 3.8.8

[项目首页](../README.md) · [制作标题](guide.md) · [参数速查](guide.md#参数速查) · [常见问题](faq.md)

固定文案只需要一张图时，可以直接把透明 PNG 导入项目。需要多语言、动态文字或逐字动画时，使用下面的运行时组件。

## 先看独立示例

在 Creator 中打开仓库的 [example](../example) 文件夹，打开 [Example.scene](../example/assets/scenes/Example.scene) 并运行。深色画面中央应出现 Level Up!，点击画面可重播。示例用代码创建标题节点，见 [Example.ts](../example/assets/scripts/Example.ts)。

## 接入导出的 TypeScript

1. 在工坊导入 [perfect.json](perfect.json)，选择「导出 → 参数代码」取得 `title.ts`，再点「下载组件」。
2. 在目标工程新建 `assets/scripts/titles/`。放入 `title.ts` 和压缩包里的 `ArcLayout.ts`、`GlyphAtlas.ts`、`CurvedSingleText.ts`。若已有同名组件，复用现有文件并调整导入路径，避免重复注册。
3. 确认项目启用了 2D、UI、Tween，运行环境提供 Canvas 2D。在 Canvas 下创建空节点 ResultTitle，设置图层为 UI_2D，缩放为 1。节点原点对应标题的视觉中心。
4. 在同一文件夹新建 `ResultTitle.ts`，粘贴以下代码，把 ResultTitle 挂到空节点上并运行。

```ts
import { _decorator, Component } from 'cc';
import { CurvedSingleText, type GlyphTransform } from './CurvedSingleText';
import { preset } from './title';

const { ccclass } = _decorator;

@ccclass('ResultTitle')
export class ResultTitle extends Component {
    start() {
        const title = this.node.getComponent(CurvedSingleText)
            ?? this.node.addComponent(CurvedSingleText);
        title.configure(preset.config);
        title.clearGlyphs();
        for (const [index, edit] of Object.entries<GlyphTransform>(preset.glyphs)) {
            title.setGlyph(Number(index), edit);
        }
        title.play();
    }
}
```

运行后应看到金色中文标题逐字弹入，感叹号略向右倾。想让它立即完整显示，把最后的 `title.play()` 换成 `title.seek(1)`。字体需在第一次 configure 前注册好。若字体稍后加载，注册完成后调用一次 `title.refresh(true)`。

## 使用项目内的 JSON 资源

如果策划直接交付 JSON，可把文件导入工程并作为 JsonAsset 引用。下面的函数接收已加载的资源，替代上一节读取 title.ts 的方式。仅传入可信的工坊配置，外部输入应先校验，见 [readPreset](../web/config.mjs)。

```ts
import type { JsonAsset } from 'cc';
import type { CurvedSingleText, TitleConfig, GlyphTransform } from './CurvedSingleText';

export function applyTitle(title: CurvedSingleText, asset: JsonAsset) {
    const data = asset.json as {
        config: TitleConfig;
        glyphs?: Record<string, GlyphTransform>;
    };
    title.configure(data.config);
    title.clearGlyphs();
    for (const [index, edit] of Object.entries(data.glyphs ?? {})) {
        title.setGlyph(Number(index), edit);
    }
    title.play();
}
```

## 更新文字与控制进度

| 目的 | 调用 |
| --- | --- |
| 换文案且保留其余样式 | `title.configure({ text: 'NEXT LEVEL' })` |
| 恢复水平排版 | `title.configure({ radius: 0, angle: 0 })` |
| 单独抬高第一个字 | `title.setGlyph(0, { y: 6 })` |
| 移除某一字的修正 | `title.setGlyph(0, null)` |
| 停在入场中点 | `title.seek(0.5)` |
| 从头重播 | `title.play()` |

`configure` 只更新传入的字段。`setGlyph` 每次替换该字的整组修正，同时修改位置和颜色时应一起传入。切换翻译后，检查原有单字索引是否仍适用。

游戏已有结算时间轴时，在它的更新回调里调用 `title.seek(elapsedSeconds / title.seconds)`。seek 会停止组件自身的 Tween，并把进度限制在 0 到 1。不要同时在每帧调用 play。

## 字体、布局和性能

- 网页里加载的字体不会进入组件包。请在目标平台注册相同的字体族和字重，或显式覆盖 family。系统字体可能造成不同的字宽。
- 使用 `title.layout.width` 和 `title.layout.height` 获取未含单字调整的静态边界。给回弹、旋转和偏移留出空间。画布分辨率不同，可调父节点缩放或 maxWidth。
- 同一实例内重复字形复用纹理。改字号、字距、弧度、进度或单字变换无需重建图集。换文案、字体、描边、颜色或厚度会触发重建。
- `title.stats.uploads` 是该实例的累计纹理上传次数，`bytes` 只估算图集像素占用。复用弹窗时保留组件。永久离开界面时销毁标题节点，释放动画和纹理。
- 浏览器预览不能替代目标平台验证。在微信或原生端至少检查字体是否生效、标点位置、渐变、纹理上传和反复进出场景。
