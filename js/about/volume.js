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
const attr = (s) => esc(s).replace(/"/g, '&quot;');

/** Height of the gap a hidden note leaves in the text, in lines of handwriting. */
function inkLines(item) {
  const usable = 424 * (1 - (item.indent ?? 0)); // page body width in px
  return Math.max(1, Math.ceil((item.text.length * 8.6) / usable));
}

/** A photograph, printed on the page: a white border and a soft shadow. */
function print(p) {
  const caption = p.caption ? `<figcaption>${esc(p.caption)}</figcaption>` : '';
  return `
    <figure class="about-photo about-photo--${p.shape ?? 'landscape'}">
      <img src="${p.src}" alt="${attr(p.alt)}" width="${p.width}" height="${p.height}" decoding="async" style="aspect-ratio:${p.width} / ${p.height}">
      ${caption}
    </figure>`;
}

export function buildAbout(about, context) {
  const ink = new Map(about.ink.map((n) => [n.id, n]));
  context.pageHooks.about = {
    onPaginated(reader) {
      for (const page of reader.pages) {
        const ids = [...page.querySelectorAll('[data-ink-slot]')].map((s) => s.dataset.inkSlot);
        attachInk(page, ids.map((id) => ink.get(id)).filter(Boolean));
      }
      writer.prepare(reader);
    },
    onPageShown(reader) {
      writer.shown(reader);
    },
  };

  const o = about.opening;
  const blocks = [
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
    { contents: true },
  ];

  for (const chapter of about.chapters) {
    blocks.push({ chapter: chapter.title, kicker: `Chapter ${chapter.numeral}`, id: chapter.id });
    for (const item of chapter.body) {
      if (typeof item === 'string') blocks.push(`<p class="about-text no-widows">${esc(item)}</p>`);
      else if (item.sub) blocks.push(`<h3 class="about-sub about-text keep-next">${esc(item.sub)}</h3>`);
      else if (item.photo) blocks.push(print(item.photo));
      else if (item.pageBreak) blocks.push({ pageBreak: true });
      else if (item.ink) {
        const note = ink.get(item.ink);
        blocks.push(`<div class="ink-slot" data-ink-slot="${note.id}" style="--lines:${inkLines(note)}" aria-hidden="true"></div>`);
      } else if (item.motto) {
        // A small composed space: two rules and the lamp's mark, with room
        // between them for a line that only the flashlight shows.
        blocks.push(`
          <div class="motto keep" aria-hidden="true">
            <span class="motto__rule"></span>
            <div class="ink-slot ink-slot--motto" data-ink-slot="${item.motto}"></div>
            <span class="motto__rule"></span>
          </div>`);
      }
    }
  }
  // The book's last lines are followed only by the house's closing mark.
  blocks.push(`<p class="end-mark keep" aria-hidden="true">❧</p>`);
  return blocks;
}

/** The plain version: the same text as one readable column, photographs included. */
export function renderAboutPlain(about) {
  const el = document.createElement('div');
  const o = about.opening;
  let html = `<p class="plain__lede"><em>${esc(o.line)}</em></p>`;
  for (const chapter of about.chapters) {
    html += `<h3 class="plain__chapter"><span class="plain__kicker">Chapter ${chapter.numeral}</span>${esc(chapter.title)}</h3>`;
    for (const item of chapter.body) {
      if (typeof item === 'string') html += `<p>${esc(item)}</p>`;
      else if (item.sub) html += `<h4>${esc(item.sub)}</h4>`;
      else if (item.photo) {
        const p = item.photo;
        html += `<figure><img src="${p.src}" alt="${attr(p.alt)}" width="${p.width}" height="${p.height}" loading="lazy" decoding="async">${p.caption ? `<figcaption>${esc(p.caption)}</figcaption>` : ''}</figure>`;
      }
    }
  }
  if (about.ink.length) {
    html += `<h3 class="plain__chapter"><span class="plain__kicker">In invisible ink</span>Under the flashlight</h3>`;
    html += `<p>In the book these notes can only be read with the ultraviolet flashlight.</p><ul>${about.ink.map((n) => `<li>${esc(n.text)}</li>`).join('')}</ul>`;
  }
  el.innerHTML = html;
  return el;
}
