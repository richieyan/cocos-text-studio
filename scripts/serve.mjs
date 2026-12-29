import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../dist/', import.meta.url));
const port = Number(process.env.PORT || 8830);
const mime = {
    '.js': 'text/javascript',
    '.html': 'text/html',
    '.css': 'text/css',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpeg': 'image/jpeg',
    '.jpg': 'image/jpeg',
    '.webp': 'image/webp',
    '.ttf': 'font/ttf',
    '.zip': 'application/zip',
    '.wasm': 'application/wasm',
    '.json': 'application/json',
    '.woff2': 'font/woff2',
    '.tgz': 'application/gzip',
    '.md': 'text/plain; charset=utf-8',
    '.txt': 'text/plain',
};
createServer(async (req, res) => {
    try {
        const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
        const file = resolve(root, '.' + path + (path.endsWith('/') ? 'index.html' : ''));
        if (!file.startsWith(root) || file.slice(root.length).includes('..' + sep)) throw Error();
        const data = await readFile(file);
        res.writeHead(200, {
            'Content-Type': mime[extname(file)] || 'application/octet-stream',
            'Cache-Control': 'no-store',
        });
        res.end(data);
    } catch {
        res.writeHead(404);
        res.end('Not found');
    }
}).listen(port, '127.0.0.1', () => console.log('Cocos Text Studio  http://127.0.0.1:' + port + '/'));
