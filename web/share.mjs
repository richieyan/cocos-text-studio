import { readPreset } from './config.mjs';

export const studioUrl = 'https://tools.noshgames.com/cocos-text-studio/';
const limit = 16384;

// Keep title data out of HTTP requests. Only the validated title is portable.
export function shareLink(data, baseUrl = studioUrl) {
    const bytes = new TextEncoder().encode(JSON.stringify(readPreset(data)));
    if (bytes.length > limit * 3 / 4) throw Error('Design too large for a link. Export JSON instead.');
    const encoded = btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
    const url = new URL(baseUrl);
    url.hash = 'config=' + encoded;
    return url.href;
}

export function parseLink(url) {
    const hash = new URL(url).hash;
    if (!/^#config=[A-Za-z0-9_-]+$/.test(hash) || hash.length > limit + 8) throw Error('Invalid design link');
    const binary = atob(hash.slice(8).replaceAll('-', '+').replaceAll('_', '/'));
    const json = new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(binary, ch => ch.charCodeAt(0)));
    return readPreset(JSON.parse(json));
}
