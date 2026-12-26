import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { renderPrimitive } from '../primitives/Primitives';
import { sanitizeSvg } from '../sanitizeSvg';
import { STYLE_PACKS } from '../themes';

const svg = (inner: string) => `<svg viewBox="0 0 10 10">${inner}</svg>`;
const clean = (inner: string) => sanitizeSvg(svg(inner));

describe('sanitizeSvg keeps real drawings', () => {
  it.each([
    ['shapes', '<g transform="translate(1 2)"><path d="M0 0L5 5Z" fill="#f00"/><circle cx="5" cy="5" r="2"/><rect width="3" height="3" rx="1"/></g>'],
    ['gradients', '<defs><linearGradient id="g" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="red"/></linearGradient></defs><path d="M0 0h9" fill="url(#g)"/>'],
    ['clips and masks', '<clipPath id="c"><rect width="5" height="5"/></clipPath><g clip-path="url(#c)"><ellipse rx="2" ry="1"/></g>'],
    ['text', '<text x="1" y="5" font-family="Arial" text-anchor="middle">A &amp; B &lt; C<tspan dy="2">हिन्दी</tspan></text>'],
    ['reuse', '<symbol id="s"><line x2="5"/></symbol><use href="#s"/><use xlink:href="#s"/>'],
    ['filters', '<filter id="f"><feGaussianBlur stdDeviation="2"/></filter>'],
    ['pictures', '<image href="data:image/png;base64,iVBORw0KGgo=" width="5"/><image href="https://example.com/a.png?a=1"/>'],
    ['inline styles', '<path style="fill:#f00;stroke-width:2px;opacity:.5" d="M0 0h1"/>'],
    ['stylesheets', '<style>.cls-1, .cls-2{fill:#f00;stroke:url(#g)}</style><path class="cls-1" d="M0 0h1"/>'],
  ])('%s', (_, inner) => {
    expect(clean(inner)).toBe(svg(inner));
  });

  it('gives the same result when run twice', () => {
    const once = clean('<text>a & b &copy; "x"</text><path d=M0,0 fill=\'red\' /><img src=x>');
    expect(sanitizeSvg(once)).toBe(once);
  });

  it('drops file headers and comments, and closes what was left open', () => {
    const file = '<?xml version="1.0"?><!DOCTYPE svg><!-- made > by hand --><svg><g><path d="M0 0"/></svg>';
    expect(sanitizeSvg(file)).toBe('<svg><g><path d="M0 0"/></g></svg>');
  });

  it('wraps loose shapes in an <svg>, and leaves nothing as nothing', () => {
    expect(sanitizeSvg('<circle r="4"/>')).toMatch(/^<svg xmlns="[^"]+" viewBox="[^"]+"><circle r="4"\/><\/svg>$/);
    expect(sanitizeSvg('')).toBe('');
    expect(sanitizeSvg('<script>alert(1)</script>')).toBe('');
  });
});

describe('sanitizeSvg removes anything that can run', () => {
  it.each([
    ['script', '<script>alert(1)</script>'],
    ['script with a trick ending', '<ScRiPt x="</script>">if (a < b) alert(1)</sCrIpT >'],
    ['unclosed script', '<script>alert(1)'],
    ['foreignObject', '<foreignObject><div onclick="x()">hi</div><foreignObject/><b>hi</b></foreignObject>'],
    ['iframe', '<iframe srcdoc="<script>x</script>">hi</iframe>'],
    ['object', '<object data="x">hi</object>'],
    ['embed, link, meta, base', '<embed src="x"><link href="x"><meta http-equiv="refresh"><base href="x">'],
    ['applet', '<applet code="x">hi</applet>'],
    ['animate and set', '<animate attributeName="href" to="javascript:x"/><set attributeName="onclick" to="x">hi</set>'],
    ['images from HTML', '<img src=x onerror=alert(1)>'],
    ['CSS that loads files', '<style>@import "https://evil.example/a.css";.a{fill:url(https://evil.example)}</style>'],
    ['CSS aimed at the studio', '<style>input[value^="sk"]{fill:red}body{fill:red}.a{position:fixed;background:red}</style>'],
  ])('%s', (_, inner) => {
    expect(clean(inner)).toBe(svg(''));
  });

  it('nested and unfinished tags', () => {
    expect(clean('<scr<script>ipt>alert(1)</script>')).toBe(svg('ipt&gt;alert(1)'));
    expect(clean('<path onload="alert(1)"')).toBe(svg('<path svg=""></path>'));
  });

  it.each([
    'onload="x()"', "ONCLICK='x()'", 'onerror=x()', 'onmouseover = "x()"', '/onload=x()',
    'href="javascript:x()"', 'xlink:href="JaVaScRiPt:x()"', 'href="java&#10;script:x()"',
    'href="&#106;avascript&colon;x()"', 'href="\u0001javascript:x()"', 'href="vbscript:x"',
    'href="data:text/html,<script>x</script>"', 'href="https://evil.example/a.svg#x"',
    'href="//evil.example/a.svg#x"', 'src="x"',
    'style="fill:expression(x())"', 'style="fill:url(javascript:x())"',
    'style="fill:url(\'https://evil.example\')"', 'style="fi\\6cl:red"', 'style="position:fixed"',
    'fill="url(https://evil.example/#a)"', 'filter="url( &quot;//evil.example&quot;)"',
  ])('attribute %s', (attribute) => {
    expect(clean(`<use ${attribute} x="1"/>`)).toBe(svg('<use x="1"/>'));
  });

  it('allows only images in embedded pictures', () => {
    expect(clean('<image href="data:text/html;base64,AA"/>')).toBe(svg('<image/>'));
    expect(clean('<image href="javascript:x()"/>')).toBe(svg('<image/>'));
  });

  it('cannot be escaped through quotes', () => {
    expect(clean(`<path d='"><script>x</script>'/>`)).toBe(
      svg('<path d="&quot;&gt;&lt;script&gt;x&lt;/script&gt;"/>')
    );
  });
});

it('protects the CustomSVG visual', () => {
  const visual = renderPrimitive('CustomSVG', {
    localFrame: 0, fps: 30, durationFrames: 60, isVertical: false, words: [], beatStartMs: 0,
    pack: STYLE_PACKS['editorial-paper'],
    props: { svgCode: svg('<path d="M1 1"/><script>x</script><img src=x onerror=x>') },
  });
  const html = renderToStaticMarkup(createElement('div', null, visual));
  expect(html).toContain('<path d="M1 1"/>');
  expect(html).not.toMatch(/script|onerror|<img/);
});
