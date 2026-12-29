# Preview fonts

The two TrueType fonts are unmodified copies from [Google Fonts at ba5b6e5](https://github.com/google/fonts/tree/ba5b6e57f9ba58c967fbe54dafb5eaa12fcc77c9/ofl). Local filenames are shorter for use in the preview. The fonts are licensed separately under the SIL Open Font License 1.1. Include their copyright notices and license files when redistributing them. The license files have trailing spaces removed.

| Local asset | Upstream font and version | Supported axes | License |
| --- | --- | --- | --- |
| [rounded-heavy.woff2](rounded-heavy.woff2) | [Resource Han Rounded CN Heavy 0.990](https://github.com/CyanoHao/Resource-Han-Rounded/releases/tag/v0.990) | Weight 900, non-ASCII GB 2312 subset made with fontTools | [Resource Han Rounded · OFL](ResourceHanRounded-OFL.txt) |
| [titan.ttf](titan.ttf) | [Titan One Regular 1.001](https://github.com/google/fonts/blob/ba5b6e57f9ba58c967fbe54dafb5eaa12fcc77c9/ofl/titanone/TitanOne-Regular.ttf) | Weight 400 | [Rodrigo Fuenzalida · OFL](TitanOne-OFL.txt) |
| [fredoka.ttf](fredoka.ttf) | [Fredoka 2.001](https://github.com/google/fonts/blob/ba5b6e57f9ba58c967fbe54dafb5eaa12fcc77c9/ofl/fredoka/Fredoka%5Bwdth%2Cwght%5D.ttf) | Weight 300–700, width 75–125% | [The Fredoka Project Authors · OFL](Fredoka-OFL.txt) |

## SHA-256

```text
563ff6de179bbd44bcd7d2a6c448d6dc3bf935834237cf1250e506e65cd86ff1  titan.ttf
2ba02e68b152868aef9ba28e24b3648c7d457fe6f25c761f2c2c53fb61a73fc8  fredoka.ttf
```

Titan One and Fredoka cover Latin characters. TitleHan uses the rounded-heavy.woff2 subset for Chinese. Load a local font for missing glyphs.
