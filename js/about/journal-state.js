/**
 * What the visitor has discovered in the About journal.
 *
 * Kept in localStorage so a returning visitor finds the journal as they left
 * it. The state is tiny and derived values (which keepsakes have arrived,
 * whether the seal can be broken) are computed, never stored twice.
 */
const KEY = 'rashad-library:about:v1';

export class JournalState extends EventTarget {
  constructor(journal) {
    super();
    this.journal = journal;
    this.objects = journal.chapters.flatMap((c) => c.objects.map((o) => ({ ...o, chapter: c.id })));
    this.revealed = new Set();
    this.sealBroken = false;
    this.readAll = false;
    this.inkFound = new Set(); // invisible ink read under the lamp (never shown without it)
    this.#load();
  }

  isRevealed(id) {
    return this.readAll || this.revealed.has(id);
  }

  reveal(id) {
    if (this.revealed.has(id)) return false;
    this.revealed.add(id);
    this.#save();
    this.#emit('reveal', { id });
    if (this.canBreakSeal && !this.sealBroken) this.#emit('seal-ready', {});
    return true;
  }

  /** Keepsakes that have arrived in Chapter ∞. */
  get keepsakes() {
    return this.objects.filter((o) => o.keepsake && this.isRevealed(o.id)).map((o) => o.keepsake);
  }

  get allKeepsakes() {
    return this.objects.filter((o) => o.keepsake).map((o) => o.keepsake);
  }

  get canBreakSeal() {
    return this.keepsakes.length === this.allKeepsakes.length;
  }

  breakSeal() {
    if (!this.canBreakSeal || this.sealBroken) return false;
    this.sealBroken = true;
    this.#save();
    this.#emit('seal', {});
    return true;
  }

  /** "Read without exploring": everything open at once. */
  revealAll() {
    this.readAll = true;
    for (const o of this.objects) this.revealed.add(o.id);
    this.sealBroken = true;
    this.#save();
    this.#emit('all', {});
  }

  /** Records that a passage of invisible ink has been read under the lamp. */
  findInk(id) {
    if (this.inkFound.has(id)) return false;
    this.inkFound.add(id);
    this.#save();
    this.#emit('ink', { id });
    return true;
  }

  reset() {
    this.revealed.clear();
    this.inkFound.clear();
    this.sealBroken = false;
    this.readAll = false;
    this.#save();
    this.#emit('reset', {});
  }

  get progress() {
    return { found: this.objects.filter((o) => this.isRevealed(o.id)).length, total: this.objects.length };
  }

  connectionVisible(c) {
    return c.requires.every((id) => this.isRevealed(id));
  }

  #load() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (!raw) return;
      const known = new Set(this.objects.map((o) => o.id));
      for (const id of raw.revealed || []) if (known.has(id)) this.revealed.add(id);
      this.readAll = !!raw.readAll;
      this.sealBroken = !!raw.sealBroken && this.canBreakSeal;
      const inkIds = new Set((this.journal.ink || []).map((i) => i.id));
      for (const id of raw.ink || []) if (inkIds.has(id)) this.inkFound.add(id);
    } catch {
      /* private mode or corrupted data: start fresh */
    }
  }

  #save() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ revealed: [...this.revealed], sealBroken: this.sealBroken, readAll: this.readAll, ink: [...this.inkFound] }));
    } catch {
      /* storage unavailable: discoveries last for this visit only */
    }
  }

  #emit(type, detail) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }
}
