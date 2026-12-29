const shapes = {
    play: 'M7 4L20 12L7 20Z',
    pause: 'M7 5H10V19H7ZM14 5H17V19H14Z',
    upload: 'M12 15V3M7 8L12 3L17 8M4 14V20H20V14',
    download: 'M12 3V15M7 10L12 15L17 10M4 15V20H20V15',
    folder: 'M3 18V5H10L12 8H20V11M3 19L6 11H22L19 19Z',
    image: 'M3 4H21V20H3ZM3 16L9 10L18 20M14 15L17 12L21 16M17 8A1 1 0 1 1 15 8A1 1 0 1 1 17 8',
    cube: 'M12 2L21 7V17L12 22L3 17V7ZM12 22V12L3 7M12 12L21 7',
    box: 'M3 7L12 2L21 7V17L12 22L3 17ZM12 22V12L3 7M12 12L21 7M8 4L17 9V13',
    file: 'M6 2H14L19 7V21H6ZM14 2V8H19M9 12H16M9 16H14',
    code: 'M8 7L3 12L8 17M16 7L21 12L16 17M14 4L10 20',
    down: 'M6 9L12 15L18 9',
    flip: 'M3 12H6M10 12H14M18 12H21M5 8L12 3L19 8ZM5 16L12 21L19 16Z',
    flat: 'M5 5H19M12 5V15M9 15H15M3 19H21',
    guide: 'M5 5H19V19H5ZM12 2V22M2 12H22',
    reset: 'M3 5V10H8M3 10A9 9 0 1 1 4 16',
    expand: 'M4 10V4H10M14 4H20V10M20 14V20H14M10 20H4V14',
    shrink: 'M10 4V10H4M14 4V10H20M14 20V14H20M10 20V14H4',
    loop: 'M16 2L20 6L16 10M20 6H7A4 4 0 0 0 3 10V12M8 22L4 18L8 14M4 18H17A4 4 0 0 0 21 14V12',
    close: 'M6 6L18 18M6 18L18 6',
    check: 'M5 12L10 17L19 7',
    spark: 'M10 3Q11 11 19 12Q11 13 10 21Q9 13 1 12Q9 11 10 3ZM19 2V8M16 5H22',
    copy: 'M9 9H21V21H9ZM5 15H3V3H15V5',
    link: 'M10 14L14 10M8 12L5 15A3.5 3.5 0 0 0 10 20L14 16M16 12L19 9A3.5 3.5 0 0 0 14 4L10 8',
};
export function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(svg.namespaceURI, 'path');
    path.setAttribute('d', shapes[name]);
    if (name === 'play' || name === 'pause') path.setAttribute('fill', 'currentColor');
    svg.append(path);
    return svg;
}
