import { distribute } from './distribute.mjs';
import { build } from 'esbuild';
import { zipSync } from 'fflate';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile, cp, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const creator = process.argv.includes('--creator');
if (creator && !existsSync('example/build/web-mobile/index.html')) {
    throw Error('Build the example first with npm run build:creator.');
}
await rm('dist', { recursive: true, force: true });
await mkdir('dist');
for (const file of ['index.html', 'studio.css', 'mark.svg', 'fonts']) {
    await cp('web/' + file, 'dist/' + file, { recursive: true });
}
await build({
    entryPoints: ['web/studio.js'],
    bundle: true,
    outfile: 'dist/studio.js',
    platform: 'browser',
    tsconfig: 'tsconfig.json',
    target: 'es2020',
    define: { HAS_CREATOR: JSON.stringify(creator) },
});
const files = { LICENSE: await readFile('LICENSE'), 'README.md': await readFile('COMPONENT.md') };
for (const name of ['ArcLayout', 'GlyphAtlas', 'CurvedSingleText']) {
    files[name + '.ts'] = await readFile('example/assets/scripts/curved-text/' + name + '.ts');
}
await writeFile('dist/CurvedSingleText.zip', zipSync(files, { mtime: new Date(2026, 0, 1) }));
await cp('LICENSE', 'dist/LICENSE.txt');
if (creator) {
    await cp('example/build/web-mobile', 'dist/creator', { recursive: true });
    await cp('notices', 'dist/notices', { recursive: true });
}
await distribute();
console.log('Built dist/ ' + (creator ? 'with Cocos Creator preview' : 'with Canvas preview'));
