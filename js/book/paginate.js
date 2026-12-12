/**
 * Flows a book's content into fixed-size pages.
 *
 * Content is a list of blocks:
 *   '<p>…</p>' / '<h3>…</h3>' …     flowing HTML, broken across pages
 *   { chapter, id, kicker }         starts a new page with a chapter heading
 *                                   and registers it in the table of contents
 *   { page, html | build }          a whole, specially composed page
 *   { contents: true }              the table of contents (filled in after
 *                                   the page numbers are known)
 *   { blank: true }                 an intentionally empty page
 *   { pageBreak: true }             the next flowing block starts a new page
 *
 * An element with the class `keep-next` (a section heading) never ends a
 * page: if what follows it moves on, it moves on with it.
 *
 * Blocks are measured in a hidden page of exactly the same size and styles
 * as the real one. A paragraph that does not fit is split between words, so
 * pages are filled like a typeset book rather than cut at arbitrary points.
 */
export function paginate(options) {
  // The table of contents is filled in last, once page numbers exist, but
  // its own length moves every page after it. So the book is laid out with
  // one contents page, the contents are measured, and if they need more
  // pages the book is laid out again with that many.
  let contentsPages = 1;
  for (let attempt = 0; attempt < 4; attempt++) {
    const result = layout({ ...options, contentsPages });
    if (result.contentsNeeded <= contentsPages) return result;
    contentsPages = result.contentsNeeded;
  }
  return layout({ ...options, contentsPages });
}

function layout({ blocks, bookId, title, width, height, mode, context, contentsPages }) {
  const host = document.createElement('div');
  host.className = `measure spread ${mode === 'single' ? 'is-single' : ''}`;
  host.setAttribute('aria-hidden', 'true');
  document.body.appendChild(host);

  const pages = [];
  const chapters = [];
  let currentChapter = title;
  let page = null;
  let body = null;
  let contentsBlock = null;
  const contentsAt = [];

  const newPage = (kind = 'flow') => {
    page = makePage({ bookId, kind, width, height, runningHead: kind === 'flow' ? currentChapter : '', bookTitle: title });
    body = page.querySelector('.page__body');
    host.appendChild(page);
    pages.push(page);
    return page;
  };
  const fits = () => body.scrollHeight <= body.clientHeight + 1;
  const isEmpty = () => body.childElementCount === 0;

  for (const block of blocks) {
    if (typeof block === 'object' && block !== null && !(block instanceof Node)) {
      if (block.chapter) {
        currentChapter = block.chapter;
        newPage('flow');
        page.querySelector('.page__head').textContent = '';
        page.classList.add('page--chapter-start');
        if (block.id) page.id = `${bookId}-${block.id}`;
        chapters.push({
          title: block.chapter,
          id: block.id,
          kicker: block.kicker,
          summary: block.summary,
          part: block.part,
          link: block.link,
          meta: block.meta,
          page: pages.length,
        });
        const head = document.createElement('header');
        head.className = 'chapter-head';
        head.innerHTML = `${block.kicker ? `<p class="chapter-head__kicker">${block.kicker}</p>` : ''}<h2 class="chapter-head__title">${block.chapter}</h2>`;
        body.appendChild(head);
        continue;
      }
      if (block.pageBreak) {
        if (page && !isEmpty() && !page.classList.contains('page--fixed')) page = null;
        continue;
      }
      if (block.contents) {
        contentsBlock = block;
        for (let i = 0; i < contentsPages; i++) {
          const p = newPage('fixed page--contents');
          p.dataset.contents = 'true';
          contentsAt.push(p);
        }
        page = null;
        continue;
      }
      if (block.page || block.blank) {
        const p = newPage(block.page ? `fixed page--${block.page}` : 'fixed page--blank');
        if (block.id) p.id = `${bookId}-${block.id}`;
        if (block.chapter_entry) chapters.push({ ...block.chapter_entry, page: pages.length });
        if (block.toc) p.dataset.toc = 'true';
        if (block.html) body.innerHTML = block.html;
        if (block.build) body.appendChild(block.build(context, { mode }));
        page = null; // the next flow block starts a fresh page
        continue;
      }
    }

    // Flowing HTML: each top-level element is placed on its own.
    const nodes = typeof block === 'string' ? htmlToNodes(block) : [block];
    for (const node of nodes) placeFlowing(node);
  }

  function placeFlowing(node) {
    if (!page) newPage('flow');
    body.appendChild(node);
    if (fits()) return;

    body.removeChild(node);
    const splitter = splitterFor(node);
    const room = body.clientHeight - contentHeight(body);
    if (splitter && room > 3 * lineHeight(body)) {
      const rest = splitter(node, body, fits);
      if (rest !== node) {
        newPage('flow');
        if (rest) {
          rest.classList.add('continued');
          placeFlowing(rest);
        }
        return;
      }
    }
    if (!isEmpty()) {
      // A heading left alone at the foot of the page goes along.
      const last = body.lastElementChild;
      const carry = last?.classList.contains('keep-next') && body.childElementCount > 1 ? last : null;
      carry?.remove();
      newPage('flow');
      if (carry) body.appendChild(carry);
    }
    body.appendChild(node);
    if (!fits()) {
      if (splitter) {
        body.removeChild(node);
        const rest = splitter(node, body, fits);
        if (rest === node) {
          body.appendChild(node);
          placeOversized(node, body);
          return;
        }
        newPage('flow');
        if (rest) placeFlowing(rest);
      } else {
        placeOversized(node, body);
      }
    }
  }

  // A book always ends on a full spread.
  if (pages.length % 2 === 1) newPage('fixed page--blank');

  pages.forEach((p, i) => {
    p.dataset.page = String(i + 1);
    p.querySelector('.page__folio').textContent = p.classList.contains('page--blank') ? '' : String(i + 1);
  });

  // Fill in the table of contents now that page numbers exist.
  let contentsNeeded = contentsAt.length;
  if (contentsBlock) contentsNeeded = fillContents(contentsAt, chapters, { bookId, title, block: contentsBlock, context, mode });

  for (const p of pages) host.removeChild(p);
  host.remove();
  return { pages, chapters, contentsNeeded };
}

/**
 * Sets the contents across the reserved pages: a heading (or the book's own
 * head, such as the Blog's search field) on the first, then the entries,
 * grouped under their part headings, page after page. Returns how many pages
 * the contents actually needed.
 */
function fillContents(targets, chapters, { bookId, title, block, context, mode }) {
  const custom = block.render?.(chapters, { bookId, title, context, mode });
  const head = custom?.head ?? defaultContentsHead(title);
  const entries = custom?.entries ?? defaultContentsEntries(chapters, bookId);

  let i = 0;
  let list = null;
  const start = (n) => {
    const body = targets[n].querySelector('.page__body');
    body.innerHTML = '';
    const nav = document.createElement('nav');
    nav.className = 'contents';
    nav.setAttribute('aria-label', n === 0 ? `${title}: contents` : `${title}: contents, continued`);
    if (n === 0) nav.appendChild(head);
    list = document.createElement('ol');
    list.className = 'contents__list';
    nav.appendChild(list);
    body.appendChild(nav);
    return body;
  };
  if (!targets.length) return 0;
  let body = start(0);
  let needed = 1;
  for (const entry of entries) {
    list.appendChild(entry);
    if (body.scrollHeight <= body.clientHeight + 1) continue;
    // A part heading never stays alone at the foot of a page.
    const prev = entry.previousElementSibling;
    const carry = prev?.classList.contains('contents__part') ? [prev, entry] : [entry];
    needed++;
    if (i + 1 >= targets.length) {
      carry.forEach((n) => n.remove());
      // Keep counting how many pages it would take.
      return needed + countOverflow(entries.slice(entries.indexOf(entry) + 1), targets[0]);
    }
    i++;
    body = start(i);
    carry.forEach((n) => list.appendChild(n));
  }
  return needed;
}

function countOverflow(rest) {
  // A rough upper bound: one more page per eighteen remaining entries.
  return Math.ceil(rest.length / 18);
}

function defaultContentsHead() {
  const h = document.createElement('h2');
  h.className = 'contents__title';
  h.textContent = 'Contents';
  return h;
}

function defaultContentsEntries(chapters, bookId) {
  const out = [];
  let part = null;
  for (const c of chapters) {
    if (c.part && c.part !== part) {
      part = c.part;
      const li = document.createElement('li');
      li.className = 'contents__part';
      li.innerHTML = `<span class="contents__part-name">${c.part}</span>`;
      out.push(li);
    }
    out.push(contentsEntry(c, bookId));
  }
  return out;
}

/** One line of a table of contents, linked to its page. */
export function contentsEntry(c, bookId) {
  const li = document.createElement('li');
  li.className = 'contents__item';
  li.innerHTML = `<a href="#/${bookId}/${c.link ? c.id : c.page}" data-goto="${c.page}">
      ${c.kicker ? `<span class="contents__kicker">${c.kicker}</span>` : ''}
      <span class="contents__name">${c.title}</span>
      <span class="contents__dots" aria-hidden="true"></span>
      <span class="contents__page">${c.page}</span>
    </a>
    ${c.summary ? `<p class="contents__summary">${c.summary}</p>` : ''}`;
  return li;
}

function makePage({ bookId, kind, width, height, runningHead, bookTitle }) {
  const el = document.createElement('article');
  el.className = `page page--${bookId} page--${kind}`;
  el.style.width = `${width}px`;
  el.style.height = `${height}px`;
  el.innerHTML = `
    <p class="page__head" aria-hidden="true">${runningHead ? `<span class="rh-book">${bookTitle}</span><span class="rh-chapter">${runningHead}</span>` : ''}</p>
    <div class="page__body"></div>
    <p class="page__folio" aria-hidden="true"></p>`;
  return el;
}

function htmlToNodes(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return [...t.content.children];
}

function contentHeight(body) {
  const last = body.lastElementChild;
  if (!last) return 0;
  const style = getComputedStyle(last);
  return last.offsetTop + last.offsetHeight + parseFloat(style.marginBottom || 0) - body.offsetTop;
}

function lineHeight(el) {
  const lh = parseFloat(getComputedStyle(el).lineHeight);
  return Number.isFinite(lh) ? lh : 27;
}

/**
 * Puts as many words of the paragraph as fit on the current page (binary
 * search on the word count) and returns a new paragraph with the rest.
 */
function splitParagraph(p, body, fits) {
  const words = p.innerHTML.split(/(?<=\S)\s+(?=\S)(?![^<]*>)/);
  if (words.length < 6) return p;
  let lo = 0;
  let hi = words.length;
  const probe = p.cloneNode(false);
  body.appendChild(probe);
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    probe.innerHTML = words.slice(0, mid).join(' ');
    if (fits()) lo = mid;
    else hi = mid - 1;
  }
  // Avoid a widow of one or two words at the top of the next page.
  if (words.length - lo < 3) lo = Math.max(0, lo - 3);
  // Prose that asks for it (the About book) keeps at least two lines on each
  // side of the break: no single line left at a foot or carried to a head.
  if (p.classList.contains('no-widows') && lo > 0 && lo < words.length) {
    const lh = lineHeight(probe);
    const lines = (from, to) => {
      probe.classList.toggle('continued', from > 0); // set flush, as it will be
      probe.innerHTML = words.slice(from, to).join(' ');
      return Math.round(probe.offsetHeight / lh);
    };
    while (lo > 0 && lines(lo, words.length) < 2) lo--;
    if (lines(0, lo) < 2) lo = 0;
    probe.classList.toggle('continued', p.classList.contains('continued'));
  }
  if (lo < 3) {
    body.removeChild(probe);
    return p;
  }
  probe.innerHTML = closeTags(words.slice(0, lo).join(' '));
  probe.classList.add('split');
  const rest = p.cloneNode(false);
  rest.innerHTML = words.slice(lo).join(' ');
  return rest;
}

/** The split may cut through inline tags; let the browser rebalance them. */
function closeTags(html) {
  const t = document.createElement('template');
  t.innerHTML = html;
  return t.innerHTML;
}

/**
 * How an element too long for the rest of the page is broken: paragraphs
 * between words, lists between items, code between lines. Anything else
 * (figures, tables, quotations) moves to the next page whole.
 */
function splitterFor(node) {
  if (node.classList?.contains('keep')) return null;
  if (node.tagName === 'P') return splitParagraph;
  if (node.tagName === 'UL' || node.tagName === 'OL') return splitList;
  if (node.tagName === 'PRE') return splitCode;
  return null;
}

function splitList(list, body, fits) {
  const items = [...list.children];
  if (items.length < 2) return list;
  const head = list.cloneNode(false);
  body.appendChild(head);
  let n = 0;
  while (n < items.length) {
    head.appendChild(items[n]);
    if (!fits()) {
      head.removeChild(items[n]);
      break;
    }
    n++;
  }
  if (n === 0) {
    body.removeChild(head);
    items.forEach((li) => list.appendChild(li));
    return list;
  }
  if (n === items.length) return null;
  head.classList.add('split');
  const rest = list.cloneNode(false);
  if (list.tagName === 'OL') rest.setAttribute('start', String(Number(list.getAttribute('start') || 1) + n));
  items.slice(n).forEach((li) => rest.appendChild(li));
  return rest;
}

function splitCode(pre, body, fits) {
  const code = pre.querySelector('code') ?? pre;
  const lines = code.textContent.split('\n');
  if (lines.length < 4) return pre;
  const make = (part) => {
    const p = pre.cloneNode(false);
    const c = document.createElement('code');
    c.textContent = part.join('\n');
    p.appendChild(c);
    return p;
  };
  let lo = 0;
  let hi = lines.length;
  const probe = make([]);
  body.appendChild(probe);
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    probe.firstChild.textContent = lines.slice(0, mid).join('\n');
    if (fits()) lo = mid;
    else hi = mid - 1;
  }
  if (lo < 2) {
    body.removeChild(probe);
    return pre;
  }
  probe.firstChild.textContent = lines.slice(0, lo).join('\n');
  probe.classList.add('split');
  return lo >= lines.length ? null : make(lines.slice(lo));
}

/** Last resort for something taller than a page: scale figures down. */
function placeOversized(node, body) {
  node.classList.add('is-squeezed');
}
