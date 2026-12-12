/**
 * The library's other books: everything on the shelves except the four
 * portfolio volumes. They are not interactive.
 *
 * The shelves are filled from a seed (js/scene/room.js), so the same books
 * stand in the same places on every visit. Each one has an id:
 *
 *     "bay/row/n"
 *       bay  −2 … 2, left to right (0 is the centre bay)
 *       row  0 = on the counter, 1 = lowest open shelf … 4 = top shelf
 *            (row 2 of bay 0 is the shelf with the four volumes)
 *       n    position from the left on that shelf, counting from 0
 *
 * In the browser console, `__library.catalogue` lists every book with its
 * id and current properties.
 *
 * To make a book into a particular book, add its id here with the
 * properties to change. Anything left out keeps its generated value.
 *
 *   title, author   lettered on the spine (otherwise the spine carries
 *                   lettering too small to read, or none)
 *   T, H, D         thickness, height, depth in cm
 *   style           'cloth' | 'quarter' | 'leather' | 'set' | 'jacket' |
 *                   'paperback' | 'archive'
 *   color           binding colour, e.g. '#34453b'
 *   accent          second colour (jacket band, paperback band)
 *   cover           colour of the sides of a 'quarter' binding
 *   layout          'lettered' | 'label' | 'plain' (cloth), 'band' | 'accent' (jacket)
 *   finish          'foil' | 'ink' | 'blind' (how the lettering is applied)
 *   lean            radians; the book leans left against its neighbour
 *   hidden          true removes the book from its shelf
 *   interaction     reserved for later (not used yet)
 *
 * To add a book next to an existing one, list it in ADDED_BOOKS with
 * `after` set to the id of the book it should follow.
 */
export const BOOK_OVERRIDES = {
  // '1/3/4': { title: 'A title', author: 'An author', color: '#34453b' },
};

export const ADDED_BOOKS = [
  // { after: '0/2/3', T: 2.6, H: 23.5, style: 'cloth', color: '#5e2f2b', title: 'A title' },
];
