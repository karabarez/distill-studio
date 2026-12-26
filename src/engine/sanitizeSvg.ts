/**
 * Makes SVG from an untrusted project file safe to inject into the page.
 *
 * The markup is parsed and written out again from an allowlist, never edited in place. Nothing
 * reaches the page unless it was recognized, so malformed or nested tags cannot slip through.
 */

/** Elements that may stay. Anything else is dropped, but its children are kept. */
const ELEMENTS = new Map(
  [
    'svg', 'g', 'defs', 'symbol', 'use', 'switch', 'title', 'desc', 'style',
    'path', 'circle', 'ellipse', 'line', 'polygon', 'polyline', 'rect', 'image',
    'text', 'tspan', 'textPath', 'marker', 'mask', 'clipPath', 'pattern',
    'linearGradient', 'radialGradient', 'stop', 'filter',
    'feBlend', 'feColorMatrix', 'feComponentTransfer', 'feComposite', 'feConvolveMatrix',
    'feDiffuseLighting', 'feDisplacementMap', 'feDistantLight', 'feDropShadow', 'feFlood',
    'feFuncA', 'feFuncB', 'feFuncG', 'feFuncR', 'feGaussianBlur', 'feImage', 'feMerge',
    'feMergeNode', 'feMorphology', 'feOffset', 'fePointLight', 'feSpecularLighting',
    'feSpotLight', 'feTile', 'feTurbulence',
  ].map((name) => [name.toLowerCase(), name])
);

/** Dropped together with everything inside them. */
const DROP_WITH_CONTENT = new Set([
  'script', 'foreignobject', 'iframe', 'object', 'embed', 'applet', 'link', 'meta', 'base',
  'animate', 'animatetransform', 'animatemotion', 'set',
]);
/** Of those, the ones HTML never closes. */
const VOID = new Set(['embed', 'link', 'meta', 'base']);

/** CSS that only changes how shapes look. Others could cover the studio or load files. */
const CSS_PROPERTIES = new Set([
  'alignment-baseline', 'baseline-shift', 'clip-path', 'clip-rule', 'color',
  'color-interpolation', 'color-interpolation-filters', 'direction', 'display',
  'dominant-baseline', 'enable-background', 'fill', 'fill-opacity', 'fill-rule', 'filter',
  'flood-color', 'flood-opacity', 'font', 'font-family', 'font-size', 'font-stretch',
  'font-style', 'font-variant', 'font-weight', 'isolation', 'letter-spacing', 'lighting-color',
  'marker', 'marker-end', 'marker-mid', 'marker-start', 'mask', 'mask-type', 'mix-blend-mode',
  'opacity', 'overflow', 'paint-order', 'shape-rendering', 'stop-color', 'stop-opacity',
  'stroke', 'stroke-dasharray', 'stroke-dashoffset', 'stroke-linecap', 'stroke-linejoin',
  'stroke-miterlimit', 'stroke-opacity', 'stroke-width', 'text-anchor', 'text-decoration',
  'text-rendering', 'transform', 'transform-box', 'transform-origin', 'vector-effect',
  'visibility', 'white-space', 'word-spacing', 'writing-mode',
]);

const ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0',
  colon: ':', tab: '\t', newline: '\n', lpar: '(', rpar: ')', bsol: '\\', sol: '/',
};

/** Unknown entities stay as written: escaping makes them plain text, so they cannot hide anything. */
const decode = (value: string) =>
  value.replace(/&(?:#x([\da-f]+)|#(\d+)|([a-z]+));?/gi, (all, hex, dec, name) => {
    if (name) return ENTITIES[name.toLowerCase()] ?? all;
    const code = hex ? parseInt(hex, 16) : Number(dec);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
  });

const escapeText = (value: string) =>
  value
    .replace(/&(?!(?:#\d+|#x[\da-f]+|[a-z][a-z\d]*);)/gi, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

const escapeAttribute = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

/** Browsers ignore these inside a URL scheme, so "java\nscript:" would still run. */
// eslint-disable-next-line no-control-regex
const withoutBlanks = (value: string) => value.replace(/[\u0000-\u0020\u00a0]/g, '');

/** Rejects script and every url() that is not a "#fragment" of the drawing itself. */
const isSafeValue = (value: string) => {
  const compact = withoutBlanks(value).toLowerCase();
  return (
    !/(?:java|vb)script:|expression\(|@import|image-set\(|src\(/.test(compact) &&
    !/url\((?!["']?#)/.test(compact)
  );
};

/** Pictures may come from the web or be embedded. Everything else may only point inside the SVG. */
function isSafeLink(element: string, value: string): boolean {
  const url = withoutBlanks(value).toLowerCase();
  if (url.startsWith('#')) return true;
  if (element !== 'image' && element !== 'feImage') return false;
  return (
    /^https?:\/\//.test(url) ||
    /^data:image\/[a-z\d.+-]+[;,]/.test(url) ||
    !/^[a-z][a-z\d+.-]*:/.test(url)
  );
}

/** Keeps the harmless declarations of a style. Backslashes and comments can disguise names. */
const cleanDeclarations = (css: string) =>
  css
    .replace(/\/\*[\s\S]*?(?:\*\/|$)/g, '')
    .split(';')
    .flatMap((declaration) => {
      const colon = declaration.indexOf(':');
      const property = declaration.slice(0, colon).trim().toLowerCase();
      const value = declaration.slice(colon + 1).trim();
      const safe =
        colon > 0 && CSS_PROPERTIES.has(property) && !/[\\<>{}]/.test(value) && isSafeValue(value);
      return safe && value ? [`${property}:${value}`] : [];
    })
    .join(';');

/** Drawing apps export rules such as `.cls-1, .cls-2 { fill: red }`. Only that form is kept. */
const cleanStylesheet = (css: string) =>
  css
    .replace(/<!\[CDATA\[|\]\]>|<!--|-->/g, '')
    .replace(/\/\*[\s\S]*?(?:\*\/|$)/g, '')
    .split('}')
    .flatMap((rule) => {
      const [selector, body, ...nested] = rule.split('{');
      const isClassList = /^\s*\.[\w-]+(?:\s*,\s*\.[\w-]+)*\s*$/.test(selector);
      const declarations = body && nested.length === 0 && isClassList && cleanDeclarations(body);
      return declarations ? [`${selector.trim()}{${declarations}}`] : [];
    })
    .join('');

function cleanAttribute(element: string, name: string, raw: string): string {
  const key = name.toLowerCase();
  if (!/^[a-z][\w:.-]*$/i.test(name) || key.startsWith('on') || /^(?:src|srcset)$/.test(key)) {
    return '';
  }
  let value = decode(raw);
  if (key === 'style') value = cleanDeclarations(value);
  const isLink = key === 'href' || key.endsWith(':href');
  // An embedded picture may contain any text, so links have their own check.
  if (isLink ? !isSafeLink(element, value) : !isSafeValue(value)) return '';
  if (key === 'style' && !value) return '';
  return ` ${name}="${escapeAttribute(value)}"`;
}

const TAG_NAME = /<(\/?)([a-z][^\s/>]*)/iy;
const ATTRIBUTE = /[\s/]*([^\s/>=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/y;
const TAG_END = /[\s/]*>/y;

export function sanitizeSvg(raw: string): string {
  let out = '';
  let pos = 0;
  /** Open elements that were written, innermost last. */
  const open: string[] = [];
  /** The dangerous element being skipped, and how many of the same name are open inside it. */
  let skipping: { name: string; depth: number } | null = null;

  while (pos < raw.length) {
    const next = raw.indexOf('<', pos);
    const textEnd = next === -1 ? raw.length : next;
    if (!skipping) out += escapeText(raw.slice(pos, textEnd));
    if (next === -1) break;
    pos = next;

    if (raw.startsWith('<!--', pos)) {
      const end = raw.indexOf('-->', pos + 4);
      pos = end === -1 ? raw.length : end + 3;
      continue;
    }
    if (raw.startsWith('<![CDATA[', pos)) {
      const end = raw.indexOf(']]>', pos);
      if (!skipping) out += escapeText(raw.slice(pos + 9, end === -1 ? raw.length : end));
      pos = end === -1 ? raw.length : end + 3;
      continue;
    }
    if (raw[pos + 1] === '!' || raw[pos + 1] === '?') {
      const end = raw.indexOf('>', pos);
      pos = end === -1 ? raw.length : end + 1;
      continue;
    }

    TAG_NAME.lastIndex = pos;
    const tag = TAG_NAME.exec(raw);
    if (!tag) {
      if (!skipping) out += '&lt;';
      pos++;
      continue;
    }
    const closing = tag[1] === '/';
    const name = tag[2].toLowerCase();
    const element = ELEMENTS.get(name);
    pos = TAG_NAME.lastIndex;

    let attributes = '';
    const seen = new Set<string>();
    for (;;) {
      TAG_END.lastIndex = pos;
      const end = TAG_END.exec(raw);
      if (end) {
        pos = TAG_END.lastIndex;
        break;
      }
      ATTRIBUTE.lastIndex = pos;
      const attribute = ATTRIBUTE.exec(raw);
      if (!attribute) {
        // A stray "=" or an unfinished tag: skip a character, up to the end of the input.
        if (++pos >= raw.length) break;
        continue;
      }
      pos = ATTRIBUTE.lastIndex;
      const [, key, double, single, bare] = attribute;
      if (element && !closing && !skipping && !seen.has(key.toLowerCase())) {
        seen.add(key.toLowerCase());
        attributes += cleanAttribute(element, key, double ?? single ?? bare ?? '');
      }
    }
    const selfClosing = raw[pos - 1] === '>' && raw[pos - 2] === '/';

    if (skipping) {
      if (name === skipping.name && !selfClosing) skipping.depth += closing ? -1 : 1;
      if (skipping.depth === 0) skipping = null;
      continue;
    }
    if (DROP_WITH_CONTENT.has(name)) {
      if (closing || selfClosing || VOID.has(name)) continue;
      if (name === 'script' || name === 'iframe') {
        // Their content is plain text, where "<" and quotes mean nothing.
        const end = new RegExp(`</${name}[\\s/>]`, 'i').exec(raw.slice(pos));
        const close = end ? raw.indexOf('>', pos + end.index) : -1;
        pos = close === -1 ? raw.length : close + 1;
      } else {
        skipping = { name, depth: 1 };
      }
      continue;
    }
    if (!element) continue;

    if (element === 'style') {
      if (closing || selfClosing) continue;
      const end = raw.slice(pos).search(/<\/style[\s/>]/i);
      const css = cleanStylesheet(raw.slice(pos, end === -1 ? raw.length : pos + end));
      if (css) out += `<style>${css}</style>`;
      const close = end === -1 ? -1 : raw.indexOf('>', pos + end);
      pos = close === -1 ? raw.length : close + 1;
      continue;
    }
    if (closing) {
      const index = open.lastIndexOf(element);
      if (index === -1) continue;
      while (open.length > index) out += `</${open.pop()}>`;
    } else if (selfClosing) {
      out += `<${element}${attributes}/>`;
    } else {
      out += `<${element}${attributes}>`;
      open.push(element);
    }
  }
  while (open.length > 0) out += `</${open.pop()}>`;

  const markup = out.trim();
  // Loose shapes only draw inside an <svg>.
  return !markup || /^<svg[\s>/]/.test(markup)
    ? markup
    : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 120">${markup}</svg>`;
}
