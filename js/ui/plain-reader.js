/**
 * The plain version of the library: every book as one readable, scrollable
 * document, with no 3D, no animation and nothing to discover first.
 *
 * It is reachable from the navigation ("Read plainly"), is what screen
 * readers and keyboard users can rely on, and is the whole site when the
 * browser has no WebGL. It renders the same content files as the books, so
 * the two can never drift apart.
 */
export class PlainReader {
  constructor({ root, contents, context }) {
    this.root = root;
    this.contents = contents;
    this.context = context;
    this.rendered = false;
  }

  render() {
    const books = Object.values(this.contents);
    this.root.innerHTML = `
      <div class="plain__inner">
        <header class="plain__header">
          <p class="plain__over">The plain version</p>
          <h1 class="plain__title">Rashad Isayev</h1>
          <p class="plain__intro">Everything from the bookshelf, as plain text. <a href="#/">Back to the bookshelf</a></p>
          <nav aria-label="Books"><ul class="plain__toc">
            ${books.map((b) => `<li><a href="#/read/${b.id}">${b.title}</a></li>`).join('')}
          </ul></nav>
        </header>
      </div>`;
    const inner = this.root.querySelector('.plain__inner');
    for (const book of books) inner.appendChild(this.#renderBook(book));
    this.rendered = true;
  }

  #renderBook(book) {
    const section = document.createElement('section');
    section.className = `plain__book plain__book--${book.id}`;
    section.id = `read-${book.id}`;
    section.setAttribute('aria-labelledby', `read-${book.id}-title`);
    section.innerHTML = `<h2 class="plain__book-title" id="read-${book.id}-title">${book.title}</h2>`;
    const body = document.createElement('div');
    body.className = 'prose';
    section.appendChild(body);

    if (book.plain) {
      body.appendChild(book.plain(this.context));
      return section;
    }
    const blocks = typeof book.blocks === 'function' ? book.blocks(this.context, { mode: 'plain' }) : book.blocks;
    for (const block of blocks) {
      if (typeof block === 'string') {
        body.insertAdjacentHTML('beforeend', block);
      } else if (block.chapter) {
        body.insertAdjacentHTML(
          'beforeend',
          `<h3 class="plain__chapter">${block.kicker ? `<span class="plain__kicker">${block.kicker}</span>` : ''}${block.chapter}</h3>`
        );
      } else if (block.html) {
        body.insertAdjacentHTML('beforeend', `<div class="plain__composed plain__composed--${block.page}">${block.html}</div>`);
      } else if (block.build) {
        body.appendChild(block.build(this.context, { mode: 'plain' }));
      }
    }
    return section;
  }

  /** Content changed (a refreshed project list): render again when next shown. */
  invalidate() {
    if (this.root.hidden) this.rendered = false;
  }

  show(id) {
    if (!this.rendered) this.render();
    this.root.hidden = false;
    document.body.dataset.view = 'plain';
    const target = id ? document.getElementById(`read-${id}`) : this.root;
    requestAnimationFrame(() => {
      if (id) target?.scrollIntoView({ block: 'start' });
      else window.scrollTo(0, 0);
      (target?.querySelector('h1, h2') ?? target)?.focus?.({ preventScroll: true });
    });
  }

  hide() {
    this.root.hidden = true;
    document.body.dataset.view = 'library';
  }
}
