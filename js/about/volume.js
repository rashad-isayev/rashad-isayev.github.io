import { photo } from '../content/blocks.js';
import { attachInk } from './ink.js';
import { PageWriter } from './writer.js';

/**
 * About, Volume II: turns the content in js/content/about.js into pages that
 * share Home's editorial design, and wires up the two things only this book
 * does:
 *   - the pages write themselves in when a spread is first shown (writer.js);
 *   - invisible ink, readable only under the ultraviolet flashlight (ink.js,
 *     the flashlight itself is js/about/uv/lamp.js).
 */

const writer = new PageWriter();
/** For main.js: the book has finished opening (or is closing). */
export const aboutWriter = writer;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Height of the gap a hidden note leaves in the text, in lines of handwriting. */
function inkLines(item) {
  const usable = 424 * (1 - (item.indent ?? 0)); // page body width in px
  return Math.max(1, Math.ceil((item.text.length * 8.6) / usable));
}

export function buildAbout(about, context) {
  context.onPaginated = (reader) => {
    if (reader.book.id !== 'about') return;
    for (const page of reader.pages) {
      const ids = [...page.querySelectorAll('[data-ink-slot]')].map((s) => s.dataset.inkSlot);
      attachInk(page, about.ink.filter((item) => ids.includes(item.id)));
    }
    writer.prepare(reader);
  };
  context.onPageShown = (reader) => {
    if (reader.book.id === 'about') writer.shown(reader);
  };

  const o = about.opening;
  const blocks = [
    {
      page: 'frontispiece',
      html: `<figure class="frontispiece">${photo({ ...o.photo, ratio: '4 / 5' })}</figure>`,
    },
    {
      page: 'title',
      html: `
        <div class="title-page">
          <p class="title-page__over">${esc(o.over)}</p>
          <h1 class="title-page__name">${esc(o.title)}</h1>
          <p class="title-page__line">${esc(o.line)}</p>
          <div class="title-page__rule" aria-hidden="true"></div>
          <p class="title-page__imprint">${esc(o.author)}<br>${esc(o.imprint)}</p>
        </div>`,
    },
  ];

  for (const chapter of about.chapters) {
    blocks.push({ chapter: chapter.title, kicker: `Chapter ${chapter.numeral}`, id: chapter.id });
    chapter.paragraphs.forEach((text, i) => {
      blocks.push(`<p class="${i === 0 ? 'lead ' : ''}about-text">${esc(text)}</p>`);
      for (const item of about.ink.filter((n) => n.chapter === chapter.id && n.after === i)) {
        blocks.push(`<div class="ink-slot" data-ink-slot="${item.id}" style="--lines:${inkLines(item)}" aria-hidden="true"></div>`);
      }
    });
    // Photographs and records follow the text on the same spread.
    if (chapter.photo) {
      blocks.push(photo({ ...chapter.photo, ratio: chapter.photo.ratio ?? '4 / 3', className: 'about-photo' }));
    }
    if (chapter.plate) {
      blocks.push(`
        <div class="record">
          <p class="record__title">${esc(chapter.plate.title)}</p>
          <dl class="record__rows">
            ${chapter.plate.rows.map(([when, what]) => `<div><dt>${esc(when)}</dt><dd class="about-text">${esc(what)}</dd></div>`).join('')}
          </dl>
        </div>`);
    }
  }
  return blocks;
}

/** The plain version: the same text as one readable column. */
export function renderAboutPlain(about) {
  const el = document.createElement('div');
  const o = about.opening;
  let html = `<p class="plain__lede"><em>${esc(o.line)}</em></p>`;
  for (const chapter of about.chapters) {
    html += `<h3 class="plain__chapter"><span class="plain__kicker">Chapter ${chapter.numeral}</span>${esc(chapter.title)}</h3>`;
    html += chapter.paragraphs.map((p) => `<p>${esc(p)}</p>`).join('');
  }
  if (about.ink.length) {
    html += `<h3 class="plain__chapter"><span class="plain__kicker">In invisible ink</span>Under the flashlight</h3>`;
    html += `<p>In the book these notes can only be read with the ultraviolet flashlight.</p><ul>${about.ink.map((n) => `<li>${esc(n.text)}</li>`).join('')}</ul>`;
  }
  el.innerHTML = html;
  return el;
}
