import { todo } from './blocks.js';

/** ABOUT — temporary content until the interactive journal is built. */
export default {
  id: 'about',
  title: 'About',
  blocks: [
    { chapter: 'About', kicker: 'An unfinished autobiography', id: 'start' },
    `<p>${todo('Background, education, qualifications, activities and ambitions')}</p>`,
  ],
};
