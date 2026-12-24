// Turns question text into safe HTML: `code`, fenced code, **bold**, $math$, line breaks.
export const MATH = /(?<!\\)\$([^$\n]+?)(?<!\\)\$/g;
export const CODE = /```[a-z]*\n?([\s\S]*?)```|`([^`\n]+)`/g;

export const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

let katexReady;
/** Load the math renderer only when some text needs it. */
export function prepareMath(text) {
  if (!text.includes('$') || globalThis.katex) return Promise.resolve();
  katexReady ??= new Promise((done) => {
    const css = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: 'vendor/katex/katex.min.css' });
    const js = Object.assign(document.createElement('script'), { src: 'vendor/katex/katex.min.js', onload: done, onerror: done });
    document.head.append(css, js);
  });
  return katexReady;
}

function renderMath(source) {
  if (!globalThis.katex) return escapeHtml(source);
  return katex.renderToString(source, { throwOnError: false });
}

export function format(text) {
  const kept = [];
  const keep = (html) => `\u0000${kept.push(html) - 1}\u0000`;
  const html = escapeHtml(
    String(text)
      .replace(CODE, (_, block, inline) =>
        keep(block !== undefined ? `<pre><code>${escapeHtml(block.trimEnd())}</code></pre>` : `<code>${escapeHtml(inline)}</code>`))
      .replace(MATH, (_, source) => keep(renderMath(source)))
      .replace(/\\\$/g, '$'),
  )
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\n/g, '<br>');
  return html.replace(/\u0000(\d+)\u0000/g, (_, i) => kept[i]).replace(/<br>(<pre>)|(<\/pre>)<br>/g, '$1$2');
}
