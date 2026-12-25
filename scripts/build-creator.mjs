// Run Creator in a throwaway project so an open editor and local import caches are left alone.
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const example = fileURLToPath(new URL('../example/', import.meta.url));
const { creator: { version } } = JSON.parse(readFileSync(join(example, 'package.json')));
const creator = process.env.COCOS_CREATOR || (process.platform === 'darwin'
    ? `/Applications/Cocos/Creator/${version}/CocosCreator.app/Contents/MacOS/CocosCreator`
    : 'CocosCreator');
// Creator assigns script IDs by absolute path. A symlink (e.g. /var on macOS)
// can otherwise yield a successful build with a missing component.
const project = realpathSync(mkdtempSync(join(tmpdir(), 'cocos-text-studio-')));
const config = 'buildConfig_web-mobile.json';
const output = 'build/web-mobile';

function checkOutput(web) {
    const read = path => readFileSync(join(web, path), 'utf8');
    const settings = JSON.parse(read('src/settings.json'));
    const { startScene: uuid, scenes } = JSON.parse(readFileSync(join(project, config)));
    if (settings.CocosEngine !== version || settings.launch?.launchScene !== scenes[0].url) {
        throw new Error(`Expected the Example scene built with Creator ${version}.`);
    }

    // Creator can return success after replacing a missing script with null.
    const scene = JSON.parse(readFileSync(join(project, 'assets/scenes/Example.scene')));
    const entry = scene.find(item => !item.__type__.startsWith('cc.'))?.__type__;
    const imported = read(`assets/main/import/${uuid.slice(0, 2)}/${uuid}.json`);
    if (!entry || !imported.includes(entry) || !read('assets/main/index.js').includes(entry)) {
        throw new Error('The exported scene has no registered Example component.');
    }
}

try {
    for (const path of ['assets', 'settings', 'package.json', 'tsconfig.json', config]) {
        cpSync(join(example, path), join(project, path), { recursive: true });
    }
    console.log(`Building the example with Creator ${version}…`);
    const result = spawnSync(creator, [
        '--project', project, '--build', `configPath=${join(project, config)};platform=web-mobile`,
    ], { stdio: process.env.COCOS_VERBOSE === '1' ? 'inherit' : 'ignore' });
    if (result.error) {
        throw new Error(`Set COCOS_CREATOR to the Creator ${version} executable.`, { cause: result.error });
    }
    if (![0, 36].includes(result.status) || !existsSync(join(project, output, 'index.html'))) {
        throw new Error(`Creator build failed (${result.signal ?? result.status}). Run with COCOS_VERBOSE=1 to see Creator logs.`);
    }
    checkOutput(join(project, output));
    const dest = join(example, output);
    mkdirSync(join(example, 'build'), { recursive: true });
    rmSync(dest, { recursive: true, force: true });
    cpSync(join(project, output), dest, { recursive: true });
    console.log('Built example/build/web-mobile');
} finally {
    rmSync(project, { recursive: true, force: true });
}
