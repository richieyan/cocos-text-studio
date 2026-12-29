import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { bundle } from './bundle.mjs';
import { preset } from '../web/config.mjs';

export async function distribute() {
    const { name, version, license, type, engines, dependencies } = JSON.parse(await readFile('package.json'));
    const folder = await mkdtemp(resolve('.pack-'));
    try {
        const bin = 'cli/bin.mjs';
        const manifest = { name, version, private: true, license, type, engines, dependencies, bin: { [name]: bin } };
        await mkdir(join(folder, 'cli'));
        await writeFile(join(folder, bin), await bundle(), { mode: 0o755 });
        await writeFile(join(folder, 'package.json'), JSON.stringify(manifest, null, 2) + '\n');
        const skill = 'skills/cocos-text-studio/SKILL.md';
        for (const path of ['LICENSE', 'COMPONENT.md', skill,
            ...['fredoka.ttf', 'titan.ttf', 'rounded-heavy.woff2', 'sources.md', 'Fredoka-OFL.txt',
                'TitanOne-OFL.txt', 'ResourceHanRounded-OFL.txt'].map(k => 'web/fonts/' + k),
            ...['ArcLayout', 'GlyphAtlas', 'CurvedSingleText'].map(k => 'example/assets/scripts/curved-text/' + k + '.ts')]) {
            await cp(path, join(folder, path));
        }
        await cp(skill, 'dist/SKILL.md');
        await cp('docs/AI.md', 'dist/AI.md');
        await cp('docs/AI.md', join(folder, 'README.md'));

        // Use the actual distributable CLI for the machine-readable gallery.
        const run = (...args) => execFileSync(process.execPath, [join(folder, bin), ...args],
            { encoding: 'utf8', env: { ...process.env, DISABLE_SYSTEM_FONTS_LOAD: '1' } });
        const styles = JSON.parse(run('presets'));
        await mkdir('dist/previews');
        for (const [i, style] of styles.entries()) {
            style.design = preset(i);
            run('render', '--preset', style.id, '--scale', '0.5', '--output', 'dist/previews/' + style.id + '.png');
        }
        await writeFile('dist/presets.json', JSON.stringify(styles, null, 2) + '\n');
        execFileSync(process.execPath, [process.env.npm_execpath, 'pack', '--ignore-scripts', '--silent',
            '--pack-destination', resolve('dist')], { cwd: folder });
        const archive = name + '-' + version + '.tgz';
        const hash = createHash('sha256').update(await readFile('dist/' + archive)).digest('hex');
        await writeFile('dist/SHA256SUMS.txt', hash + '  ' + archive + '\n');
    } finally {
        await rm(folder, { recursive: true, force: true });
    }
}
