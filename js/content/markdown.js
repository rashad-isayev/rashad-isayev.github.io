/**
 * The Markdown used for Blog articles, turned into the HTML the book is
 * typeset from. It runs at build time (tools/build/blog.js) and is plain
 * JavaScript with no DOM, so the same code could also run in the browser.
 *
 * Supported: paragraphs; # to #### headings; *emphasis*, **strong**,
 * `code` and [links](url); images ![alt](src "caption"); > quotations;
 * - and 1. lists; ``` code blocks ```; | tables |; --- section breaks;
 * $inline$ and $$display$$ mathematics (set in italic, not typeset as
 * LaTeX).
 *
 * Safety: every piece of text is escaped, raw HTML in the source is shown
 * as text, and only http(s), mailto, in-page and relative links are kept.
 * Nothing an article contains can add a script, a style or an event
 * handler to the page.
 *
 * Returns one HTML string per top-level block, which is exactly what the
 * paginator needs to flow an article across pages.
 */
export const escapeHtml = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** A link or image address that is safe to put in the page, or null. */
export function safeUrl(url, { base = '', image = false } = {}) {
  const u = String(url).trim();
  if (/^https:\/\//i.test(u) || (!image && /^http:\/\//i.test(u))) return u;
  if (!image && /^mailto:[^\s<>"]+$/i.test(u)) return u;
  if (!image && /^#[\w/-]*$/.test(u)) return u;
  // Relative to the article's folder (./images/a.jpg) or the site root.
  if (/^(\.\/|\.\.\/)?[\w./-]+$/.test(u) && !u.includes('..', 3) && !/^\.\.\/\.\./.test(u)) {
    if (u.startsWith('/')) return u.replace(/^\/+/, '');
    const parts = (base ? `${base}/${u}` : u).split('/');
    const out = [];
    for (const p of parts) {
      if (p === '.' || p === '') continue;
      if (p === '..') out.pop();
      else out.push(p);
    }
    return out.join('/');
  }
  return null;
}

function inline(text, opts) {
  // Code and maths are cut out first, so nothing inside them is formatted.
  const held = [];
  const hold = (html) => `\u0000${held.push(html) - 1}\u0000`;
  let s = String(text)
    .replace(/`([^`]+)`/g, (_, c) => hold(`<code>${escapeHtml(c)}</code>`))
    .replace(/(^|[^\\$])\$([^$\n]+?)\$(?!\d)/g, (_, pre, m) => `${pre}${hold(`<span class="math">${escapeHtml(m)}</span>`)}`);
  s = escapeHtml(s)
    .replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt) => alt) // inline images: keep the words only
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (whole, t, url) => {
      const href = safeUrl(url.replace(/&amp;/g, '&'), opts);
      if (!href) return t;
      const external = /^https?:/i.test(href);
      return `<a href="${escapeHtml(href)}"${external ? ' target="_blank" rel="noopener noreferrer"' : ''}>${t}</a>`;
    })
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^\w*])\*([^*\n]+)\*(?!\w)/g, '$1<em>$2</em>')
    .replace(/(^|[^\w])_([^_\n]+)_(?!\w)/g, '$1<em>$2</em>');
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => held[Number(i)]);
}

const TABLE_RULE = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
const cells = (line) =>
  line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split(/(?<!\\)\|/)
    .map((c) => c.trim().replace(/\\\|/g, '|'));

export function markdown(source, opts = {}) {
  const lines = String(source).replace(/\r\n?/g, '\n').trim().split('\n');
  const out = [];
  let i = 0;
  const isBlank = (l) => !l || !l.trim();
  const startsBlock = (l) => /^(#{1,4}\s|>|```|\$\$|!\[|\s*([-*+]|\d+\.)\s|\|)/.test(l) || /^(-{3,}|\*{3,})\s*$/.test(l.trim());

  while (i < lines.length) {
    const line = lines[i];
    if (isBlank(line)) {
      i++;
      continue;
    }
    const fence = line.match(/^```\s*([\w+-]*)/);
    if (fence) {
      const code = [];
      i++;
      while (i < lines.length && !lines[i].startsWith('```')) code.push(lines[i++]);
      i++;
      const lang = fence[1] ? ` data-lang="${escapeHtml(fence[1])}"` : '';
      out.push(`<pre class="code"${lang}><code>${escapeHtml(code.join('\n'))}</code></pre>`);
      continue;
    }
    if (line.trim().startsWith('$$')) {
      const maths = [line.trim().replace(/^\$\$/, '')];
      let closed = /\$\$\s*$/.test(maths[0]) && maths[0].length > 2;
      i++;
      while (!closed && i < lines.length) {
        maths.push(lines[i]);
        closed = /\$\$\s*$/.test(lines[i++]);
      }
      const text = maths.join('\n').replace(/\$\$\s*$/, '').trim();
      out.push(`<p class="math-block keep"><span class="math">${escapeHtml(text)}</span></p>`);
      continue;
    }
    const heading = line.match(/^(#{1,4})\s+(.*)$/);
    if (heading) {
      const minor = heading[1].length >= 3;
      out.push(`<h3${minor ? ' class="minor"' : ''}>${inline(heading[2].replace(/\s+#+\s*$/, ''), opts)}</h3>`);
      i++;
      continue;
    }
    if (/^(-{3,}|\*{3,})\s*$/.test(line.trim())) {
      out.push('<p class="section-break keep" aria-hidden="true">⁂</p>');
      i++;
      continue;
    }
    const image = line.trim().match(/^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)$/);
    if (image) {
      const [, alt, src, caption] = image;
      const url = safeUrl(src, { ...opts, image: true });
      if (url) {
        out.push(
          `<figure><img src="${escapeHtml(url)}" alt="${escapeHtml(alt)}" loading="lazy" decoding="async">${caption ? `<figcaption>${inline(caption, opts)}</figcaption>` : ''}</figure>`
        );
      }
      i++;
      continue;
    }
    if (line.startsWith('|') && i + 1 < lines.length && TABLE_RULE.test(lines[i + 1])) {
      const head = cells(line);
      const align = cells(lines[i + 1]).map((c) => (/^:-+:$/.test(c) ? 'center' : /-+:$/.test(c) ? 'right' : ''));
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) rows.push(cells(lines[i++]));
      const td = (tag, c, k) => `<${tag}${align[k] ? ` style="text-align:${align[k]}"` : ''}>${inline(c, opts)}</${tag}>`;
      out.push(
        `<div class="table"><table><thead><tr>${head.map((c, k) => td('th', c, k)).join('')}</tr></thead><tbody>${rows
          .map((r) => `<tr>${head.map((_, k) => td('td', r[k] ?? '', k)).join('')}</tr>`)
          .join('')}</tbody></table></div>`
      );
      continue;
    }
    if (line.startsWith('>')) {
      const quote = [];
      while (i < lines.length && lines[i].startsWith('>')) quote.push(lines[i++].replace(/^>\s?/, ''));
      const paras = quote.join('\n').split(/\n\s*\n/).map((p) => `<p>${inline(p.replace(/\n/g, ' '), opts)}</p>`);
      out.push(`<blockquote>${paras.join('')}</blockquote>`);
      continue;
    }
    const listItem = /^(\s*)([-*+]|\d+\.)\s+/;
    if (listItem.test(line)) {
      const ordered = /\d+\./.test(line.match(listItem)[2]);
      const items = [];
      while (i < lines.length && (listItem.test(lines[i]) || (/^\s{2,}\S/.test(lines[i]) && items.length))) {
        if (listItem.test(lines[i])) items.push(lines[i++].replace(listItem, ''));
        else items[items.length - 1] += ` ${lines[i++].trim()}`;
      }
      const tag = ordered ? 'ol' : 'ul';
      out.push(`<${tag}>${items.map((t) => `<li>${inline(t, opts)}</li>`).join('')}</${tag}>`);
      continue;
    }
    const para = [];
    while (i < lines.length && !isBlank(lines[i]) && (para.length === 0 || !startsBlock(lines[i]))) para.push(lines[i++].trim());
    out.push(`<p>${inline(para.join(' '), opts)}</p>`);
  }
  return out;
}

/** The words of an article without any markup, for the search index. */
export function plainText(source) {
  return String(source)
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_`|$]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
