import { SERIES } from './book-faces.js';

/**
 * The four portfolio books form one bound series: the same height and
 * board size, the same quarter binding (espresso goatskin spine and corners,
 * bookcloth sides), the same raised bands, gilt lettering and typography.
 *
 * Only what a real series varies is allowed to differ: the cloth colour, the
 * thickness and the volume number. That makes the set read at once as "the
 * books that belong to this person" among everything else on the shelves.
 *
 * W = board width (spine to fore-edge), H = height, T = thickness, all in cm.
 */
const volume = (id, n, title, subtitle, cloth, ribbon, T, seed) => ({
  id,
  volume: n,
  title,
  subtitle,
  cloth,
  ribbon,
  seed,
  dims: { W: SERIES.W, H: SERIES.H, T, board: SERIES.board },
});

export const BOOK_DESIGNS = {
  home: volume('home', 'I', 'Home', 'An introduction', '#2a374b', '#8f2f2a', 2.7, 11),
  about: volume('about', 'II', 'About', 'An unfinished autobiography', '#2f4336', '#c39a3c', 4.3, 23),
  projects: volume('projects', 'III', 'Projects', 'Coursework, SITE 1101', '#5a2a27', '#c39a3c', 3.6, 37),
  blog: volume('blog', 'IV', 'Blog', 'Notes and essays', '#7d6236', '#2a374b', 3.1, 41),
};
