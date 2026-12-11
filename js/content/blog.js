import { SITE } from './blocks.js';
import { markdown } from './markdown.js';
import { POSTS } from './blog/posts.js';

/**
 * BLOG — Volume IV: articles, typeset as long-form reading.
 *
 * The contents page lists every article with its date, category and a
 * one-line summary; each article starts on a new page and flows across as
 * many pages as it needs. With no articles yet, the volume opens on an empty
 * contents page that says so.
 */
const formatDate = (iso) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

const posts = [...POSTS].sort((a, b) => b.date.localeCompare(a.date));

const titlePage = {
  page: 'title',
  html: `
    <div class="title-page">
      <p class="title-page__over">Volume IV</p>
      <h1 class="title-page__name">Blog</h1>
      <p class="title-page__line">Notes and essays by ${SITE.name}</p>
      <div class="title-page__rule" aria-hidden="true"></div>
      <p class="title-page__imprint">${posts.length ? `${posts.length} ${posts.length === 1 ? 'article' : 'articles'}` : 'Begun in 2026'}</p>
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

const articleBlocks = posts.flatMap((post) => [
  {
    chapter: post.title,
    id: post.slug,
    kicker: [post.category, formatDate(post.date)].filter(Boolean).join(' · '),
    summary: post.summary,
  },
  ...markdown(post.body).map((html, i) => (i === 0 ? html.replace(/^<p>/, '<p class="lead">') : html)),
  '<p class="end-mark keep" aria-hidden="true">❧</p>',
]);

export default {
  id: 'blog',
  title: 'Blog',
  blocks: posts.length ? [titlePage, { contents: true }, ...articleBlocks] : [titlePage, emptyState],
};
