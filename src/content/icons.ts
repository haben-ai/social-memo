/**
 * Icons for the injected UI, built with createElementNS — never innerHTML.
 * LinkedIn installs a Trusted Types default policy that strips SVG from HTML
 * strings, so string-based markup would silently lose the icons.
 */
const NS = 'http://www.w3.org/2000/svg';
type Shape = [tag: 'path' | 'circle', attrs: Record<string, string>];

function svgIcon(shapes: Shape[], size = 16): SVGSVGElement {
  const svg = document.createElementNS(NS, 'svg');
  const attrs: Record<string, string> = {
    width: String(size),
    height: String(size),
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '1.8',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
    focusable: 'false',
  };
  for (const [k, v] of Object.entries(attrs)) svg.setAttribute(k, v);
  for (const [tag, a] of shapes) {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(a)) el.setAttribute(k, v);
    svg.append(el);
  }
  return svg;
}

const BOOKMARK = 'M6.5 3.5h11v17l-5.5-4-5.5 4z';

export const iconBookmark = () => svgIcon([['path', { d: BOOKMARK }]]);
export const iconBookmarkCheck = () =>
  svgIcon([
    ['path', { d: BOOKMARK, fill: 'currentColor', 'fill-opacity': '.14' }],
    ['path', { d: 'm9.2 9.8 2 2 3.8-3.9' }],
  ]);
export const iconAlert = () => svgIcon([['circle', { cx: '12', cy: '12', r: '8.5' }], ['path', { d: 'M12 8v4.5M12 15.8v.2' }]]);
export const iconOpen = () => svgIcon([['path', { d: 'M14 4h6v6M20 4l-8.5 8.5M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5' }]], 15);
export const iconTrash = () =>
  svgIcon([['path', { d: 'M4.5 7h15M10 11v6M14 11v6M6 7l1 12.5a1 1 0 0 0 1 .9h8a1 1 0 0 0 1-.9L18 7M9 7V4.5h6V7' }]], 15);
