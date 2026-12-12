import { escapeHtml as esc } from './markdown.js';

/**
 * Search over the Blog, entirely in the browser: no service, no database.
 *
 * Every word of the query must appear somewhere in an article (case and
 * accents are ignored). Articles are ranked by where the words were found:
 * a title counts most, then the summary, the category, the tags and, last,
 * the text itself. Each result carries a short excerpt around the first
 * match in the text, with the matched words marked.
 */
const fold = (s) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase();

const WEIGHTS = { title: 12, summary: 5, category: 4, tags: 4, text: 1 };

export function searchArticles(index, query) {
  const terms = [...new Set(fold(query).split(/[^\p{L}\p{N}]+/u).filter((t) => t.length > 0))];
  if (!terms.length) return [];
  const out = [];
  for (const article of index) {
    const fields = {
      title: fold(article.title),
      summary: fold(article.summary),
      category: fold(article.category),
      tags: fold((article.tags ?? []).join(' ')),
      text: fold(article.text),
    };
    let score = 0;
    let all = true;
    for (const term of terms) {
      let best = 0;
      for (const [field, weight] of Object.entries(WEIGHTS)) {
        const at = fields[field].indexOf(term);
        if (at < 0) continue;
        // A whole-word match counts a little more than part of a word.
        const whole = new RegExp(`(^|[^\\p{L}\\p{N}])${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}\\p{N}])`, 'u').test(fields[field]);
        best = Math.max(best, weight * (whole ? 1.5 : 1));
      }
      if (!best) {
        all = false;
        break;
      }
      score += best;
    }
    if (all) out.push({ article, score, excerpt: excerpt(article, terms) });
  }
  return out.sort((a, b) => b.score - a.score || String(b.article.date).localeCompare(String(a.article.date)));
}

function excerpt(article, terms) {
  const text = String(article.text ?? '');
  const folded = fold(text);
  const at = Math.min(...terms.map((t) => folded.indexOf(t)).filter((i) => i >= 0));
  if (!Number.isFinite(at)) return article.summary ? esc(article.summary) : '';
  const start = Math.max(0, text.lastIndexOf(' ', Math.max(0, at - 60)) + 1);
  const end = Math.min(text.length, start + 150);
  let snippet = esc(text.slice(start, end).trim());
  for (const t of terms) {
    snippet = snippet.replace(new RegExp(`(${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi'), '<mark>$1</mark>');
  }
  return `${start > 0 ? '… ' : ''}${snippet}${end < text.length ? ' …' : ''}`;
}
