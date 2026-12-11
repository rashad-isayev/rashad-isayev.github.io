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
 *
 * Blocks are measured in a hidden page of exactly the same size and styles
 * as the real one. A paragraph that does not fit is split between words, so
 * pages are filled like a typeset book rather than cut at arbitrary points.
 */
export function paginate({ blocks, bookId, title, width, height, mode, context }) {
  const host = document.createElement('div');
  host.className = `measure spread ${mode === 'single' ? 'is-single' : ''}`;
  host.setAttribute('aria-hidden', 'true');
  document.body.appendChild(host);

  const pages = [];
  const chapters = [];
  let currentChapter = title;
  let page = null;
  let body = null;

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
        chapters.push({ title: block.chapter, id: block.id, kicker: block.kicker, summary: block.summary, page: pages.length });
        const head = document.createElement('header');
        head.className = 'chapter-head';
        head.innerHTML = `${block.kicker ? `<p class="chapter-head__kicker">${block.kicker}</p>` : ''}<h2 class="chapter-head__title">${block.chapter}</h2>`;
        body.appendChild(head);
        continue;
      }
      if (block.page || block.contents || block.blank) {
        const p = newPage(block.page ? `fixed page--${block.page}` : block.contents ? 'fixed page--contents' : 'fixed page--blank');
        if (block.id) p.id = `${bookId}-${block.id}`;
        if (block.chapter_entry) chapters.push({ ...block.chapter_entry, page: pages.length });
        if (block.contents) p.dataset.contents = 'true';
        if (block.toc) p.dataset.toc = 'true';
        if (block.html) body.innerHTML = block.html;
        if (block.build) body.appendChild(block.build(context));
        page = null; // the next flow block starts a fresh page
        continue;
      }
    }

    // Flowing HTML: each top-level element is placed on its own.
    const nodes = typeof block === 'string' ? htmlToNodes(block) : [block];
    for (const node of nodes) {
      if (!page) newPage('flow');
      body.appendChild(node);
      if (fits()) continue;

      body.removeChild(node);
      const splittable = node.tagName === 'P' && !node.classList.contains('keep');
      const room = body.clientHeight - contentHeight(body);
      if (splittable && room > 3 * lineHeight(body)) {
        const rest = splitParagraph(node, body, fits);
        newPage('flow');
        if (rest) {
          rest.classList.add('continued');
          body.appendChild(rest);
          if (!fits()) placeOversized(rest, body);
        }
        continue;
      }
      if (!isEmpty()) newPage('flow');
      body.appendChild(node);
      if (!fits()) {
        if (splittable) {
          body.removeChild(node);
          const rest = splitParagraph(node, body, fits);
          newPage('flow');
          if (rest) body.appendChild(rest);
        } else {
          placeOversized(node, body);
        }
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
  for (const p of pages) {
    if (p.dataset.contents) {
      const b = p.querySelector('.page__body');
      b.innerHTML = '';
      b.appendChild(renderContents(chapters, bookId, title));
    }
  }

  for (const p of pages) host.removeChild(p);
  host.remove();
  return { pages, chapters };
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

/** Last resort for something taller than a page: scale figures down. */
function placeOversized(node, body) {
  node.classList.add('is-squeezed');
}

function renderContents(chapters, bookId, title) {
  const wrap = document.createElement('nav');
  wrap.className = 'contents';
  wrap.setAttribute('aria-label', `${title}: contents`);
  wrap.innerHTML = `
    <h2 class="contents__title">Contents</h2>
    <ol class="contents__list">
      ${chapters
        .map(
          (c) => `<li class="contents__item">
            <a href="#/${bookId}/${c.page}" data-goto="${c.page}">
              ${c.kicker ? `<span class="contents__kicker">${c.kicker}</span>` : ''}
              <span class="contents__name">${c.title}</span>
              <span class="contents__dots" aria-hidden="true"></span>
              <span class="contents__page">${c.page}</span>
            </a>
            ${c.summary ? `<p class="contents__summary">${c.summary}</p>` : ''}
          </li>`
        )
        .join('')}
    </ol>`;
  return wrap;
}
