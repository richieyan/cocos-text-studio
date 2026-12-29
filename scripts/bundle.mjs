import { build } from 'esbuild';
export async function bundle(entry = 'cli/main.mjs') {
    const result = await build({
        entryPoints: [entry], bundle: true, platform: 'node', target: 'node20', tsconfig: 'tsconfig.json',
        packages: 'external', format: 'esm', write: false, inject: ['cli/canvas.mjs'],
    });
    return result.outputFiles[0].contents;
}
