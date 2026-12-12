import { buildAbout, renderAboutPlain } from '../about/volume.js';

/**
 * ABOUT — Volume II, the autobiography. Rashad's own account, in his words.
 *
 * Structure (js/about/volume.js turns this into pages):
 *   opening     the frontispiece photograph and the title page
 *   chapters    in reading order; each has
 *                 id, numeral, title
 *                 paragraphs   the text, one string per paragraph; the
 *                              first is set as the opening lead
 *                 photo        optional { src, alt, caption }: without src a
 *                              marked placeholder is shown until the photo
 *                              arrives (put images in assets/about/)
 *                 plate        optional typeset record that follows the text
 *   ink         invisible ink: writing only the ultraviolet flashlight shows.
 *               Kept apart from the text on purpose. Each note names the
 *               paragraph it follows ({ chapter, after: paragraph index }) and
 *               leaves a small gap there for itself.
 *
 * To add a chapter, add an entry to `chapters`; to add a hidden note, add an
 * entry to `ink`. Nothing else needs to change.
 */
export const ABOUT = {
  opening: {
    photo: { src: null, alt: 'A photograph of Rashad Isayev' },
    over: 'Volume II',
    title: 'About',
    line: 'A little more than meets the eye.',
    author: 'Rashad Isayev',
    imprint: 'A Personal Collection',
  },

  chapters: [
    {
      id: 'origins',
      numeral: 'I',
      title: 'Origins',
      paragraphs: [
        'I was born and raised in Khachmaz, Azerbaijan. Growing up there meant experiencing life at a slower pace than in a large city. What I particularly remember about Khachmaz is its quiet streets and familiar surroundings.',
        "Until the age of nine, I wasn't exactly the most intellectually curious child. I spent much of my day playing video games and scrolling through social media.",
        'Then, one day, a question came to mind: where do the websites I visit actually come from?',
        'My answer at the time was rather ridiculous.',
        'That seemingly simple question marked the beginning of my journey into programming.',
      ],
      photo: { src: null, alt: 'Khachmaz, Azerbaijan', caption: 'Khachmaz, Azerbaijan.' },
    },
    {
      id: 'code',
      numeral: 'II',
      title: 'From Curiosity to Code',
      paragraphs: [
        'At the age of nine, I started learning HTML and CSS, initially copying exactly what I saw in YouTube tutorials, often without fully understanding what I was writing.',
        'As the years passed, I expanded my technology stack, learning JavaScript, React, Next.js, Node.js and databases.',
        'Much of the time I had previously spent playing video games gradually shifted towards programming. My curiosity also extended beyond software development to network security and understanding how the internet actually works.',
        'At twelve, I started learning C++ and participating in national informatics olympiads. Over the course of four years, I never secured a medal. However, in both tenth and eleventh grades, I made it to the final round — something I still consider a remarkable personal achievement.',
      ],
      // A typeset record of the chapter's own facts, nothing added.
      plate: {
        title: 'In the margin',
        rows: [
          ['Age nine', 'HTML and CSS, copied from YouTube tutorials'],
          ['The years after', 'JavaScript, React, Next.js, Node.js, databases'],
          ['Alongside', 'Network security, and how the internet works'],
          ['Age twelve', 'C++, and the national informatics olympiads'],
          ['Grades ten and eleven', 'The final round, both years'],
        ],
      },
    },
    {
      id: 'influences',
      numeral: 'III',
      title: 'Influences',
      paragraphs: [
        'One of the greatest influences on who I am today is, somewhat coincidentally, someone who shares my name: Rashad Isayev.',
        "When I was around twelve or thirteen, I began thinking about pursuing my bachelor's degree abroad. While searching through YouTube one day, I came across his video about moving to Estonia and studying on a full scholarship.",
        'Discovering someone with the same name as mine pursuing something I aspired to achieve was particularly motivating. Since then, his videos about discipline, motivation and travelling have been a significant source of inspiration for me.',
        'Growing up, I also learned the importance of empathy, discipline and true friendship — three values that I continue to appreciate.',
      ],
    },
    {
      id: 'environment',
      numeral: 'IV',
      title: 'A New Environment',
      paragraphs: [
        'After completing ninth grade in Khachmaz, I moved on to ADA School, where I spent my tenth and eleventh grades.',
        'It marked the beginning of a new chapter in my education, introducing me to a different academic and social environment.',
      ],
      // To be expanded: experiences at ADA School and ADA University.
    },
  ],

  ink: [
    { id: 'ink-origins', chapter: 'origins', after: 3, text: 'My original answer? God created them.', rotate: -2, indent: 0.14 },
    { id: 'ink-code', chapter: 'code', after: 0, text: 'It all started with copying HTML from YouTube, line by line.', rotate: -1.5, indent: 0.04 },
    { id: 'ink-influences', chapter: 'influences', after: 0, text: 'Yes, there is another Rashad Isayev.', rotate: 1.5, indent: 0.12 },
  ],
};

export default {
  id: 'about',
  title: 'About',
  blocks: (context) => buildAbout(ABOUT, context),
  plain: () => renderAboutPlain(ABOUT),
};
