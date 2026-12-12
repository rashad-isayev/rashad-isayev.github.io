import { SITE } from './blocks.js';
import { DATA, loadSearchIndex } from './store.js';
import { escapeHtml as esc } from './markdown.js';
import { contentsEntry } from '../book/paginate.js';
import { searchArticles } from './blog-search.js';

/**
 * BLOG — Volume IV, an anthology: every published article is a chapter.
 *
 * Articles are Markdown files in content/blog/ (see docs/managing-content.md).
 * The site build checks them and turns them into data/blog.json; nothing
 * here needs editing to publish one.
 *
 * Each article has a permanent address made from its slug (#/blog/a-slug),
 * so links keep working when new articles move the page numbers.
 */
export const formatDate = (iso) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

const articles = () => DATA.blog?.articles ?? [];

const titlePage = {
  page: 'title',
  html: `
    <div class="title-page">
      <p class="title-page__over">Volume IV</p>
      <h1 class="title-page__name">Blog</h1>
      <p class="title-page__line">Thoughts, observations, and ideas.</p>
      <div class="title-page__rule" aria-hidden="true"></div>
      <p class="title-page__imprint">${SITE.name}<br>A Personal Collection</p>
    </div>`,
};

const emptyState = {
  page: 'blog-empty',
  html: `
    <div class="blog-empty">
      <h2 class="contents__title">Contents</h2>
      <ol class="blog-empty__lines" aria-hidden="true">
        ${'<li><span></span><span class="contents__dots"></span><span></span></li>'.repeat(5)}
      </ol>
      <p class="blog-empty__note">The first article is yet to be written.</p>
      <p class="blog-empty__sub">New writing will be bound into this volume as it is published.</p>
    </div>`,
};

function articleBlocks(a) {
  const meta = [a.category, formatDate(a.date)].filter(Boolean);
  return [
    {
      chapter: esc(a.title),
      id: a.slug,
      link: true,
      kicker: esc(meta.join(' · ')),
      summary: a.summary ? esc(a.summary) : '',
      meta: { date: a.date, category: a.category },
    },
    ...(a.cover ? [`<figure class="article-cover"><img src="${esc(a.cover.src)}" alt="${esc(a.cover.alt)}" loading="lazy" decoding="async"></figure>`] : []),
    // The HTML was made from the Markdown by the build, which escapes all
    // text and keeps only safe links (js/content/markdown.js).
    ...a.blocks.map((html, i) => (i === 0 ? html.replace(/^<p>/, '<p class="lead">') : html)),
    `<p class="end-mark keep" aria-hidden="true">❧</p>`,
    `<p class="back-to-contents keep"><a href="#/blog/contents" data-goto-contents>Back to the contents</a></p>`,
  ];
}

/**
 * The contents page, with a search line set into it like a catalogue's
 * index: type, and the list below narrows to the matching articles.
 */
function renderContents(chapters, { bookId }) {
  const head = document.createElement('div');
  head.className = 'blog-contents';
  head.innerHTML = `
    <h2 class="contents__title">Contents</h2>
    <form class="blog-search" role="search" autocomplete="off">
      <label class="blog-search__label" for="blog-search-${bookId}">Search the articles</label>
      <input class="blog-search__input" id="blog-search-${bookId}" type="search" spellcheck="false"
             placeholder="Search by title, subject or word" aria-describedby="blog-search-${bookId}-status">
      <p class="blog-search__status" id="blog-search-${bookId}-status" role="status" aria-live="polite"></p>
      <ol class="blog-search__results contents__list" hidden></ol>
    </form>`;
  const entries = chapters.map((c) => contentsEntry(c, bookId));
  wireSearch(head, chapters, bookId);
  return { head, entries };
}

function wireSearch(head, chapters, bookId) {
  const form = head.querySelector('form');
  const input = head.querySelector('input');
  const status = head.querySelector('.blog-search__status');
  const results = head.querySelector('.blog-search__results');
  const page = (slug) => chapters.find((c) => c.id === slug)?.page;
  let run = 0;

  const show = async () => {
    const query = input.value.trim();
    const list = head.closest('nav')?.querySelector(':scope > .contents__list');
    const ticket = ++run;
    if (!query) {
      results.hidden = true;
      results.replaceChildren();
      status.textContent = '';
      if (list) list.hidden = false;
      return;
    }
    const index = await loadSearchIndex();
    if (ticket !== run) return; // a newer keystroke won
    const found = searchArticles(index, query).slice(0, 6);
    if (list) list.hidden = true;
    results.hidden = false;
    status.textContent = found.length ? `${found.length === 1 ? 'One article' : `${found.length} articles`} found.` : 'Nothing found.';
    results.replaceChildren(
      ...found.map(({ article, excerpt }) => {
        const n = page(article.slug);
        const li = contentsEntry(
          {
            title: esc(article.title),
            id: article.slug,
            link: true,
            page: n,
            kicker: esc([article.category, formatDate(article.date)].filter(Boolean).join(' · ')),
            summary: excerpt,
          },
          bookId
        );
        return li;
      })
    );
  };

  input.addEventListener('input', show);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    results.querySelector('a')?.click();
  });
  // Typing never reaches the shelf's shortcuts. Escape clears the field
  // (the browser does that), and on an empty field lets go of it.
  input.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape' && !input.value) input.blur();
  });
  input.addEventListener('keyup', (e) => e.stopPropagation());
  // A click on a result is an ordinary contents link (data-goto), handled by
  // the reader; the field is cleared once the reader has moved on.
  results.addEventListener('click', (e) => {
    if (e.target.closest('a')) setTimeout(() => {
      input.value = '';
      show();
    }, 900);
  });
}

export default {
  id: 'blog',
  title: 'Blog',
  blocks: () => {
    const list = articles();
    if (!list.length) return [titlePage, emptyState];
    return [titlePage, { contents: true, render: renderContents }, ...list.flatMap(articleBlocks)];
  },
};
