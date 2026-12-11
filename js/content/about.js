import { todo } from './blocks.js';
import { buildJournal, renderJournalPlain } from '../about/journal.js';

/**
 * ABOUT — "The Unwritten Volume", an interactive autobiography.
 *
 * Each chapter is a spread: on the left, things tucked between the pages
 * (a photograph, a letter, a folded note…); on the right, the page where the
 * story gets written. Opening an object reveals a fragment of Rashad's life
 * and inks its paragraph onto the facing page. Some discoveries add a date to
 * the chronology at the front; one object per chapter holds a keepsake that
 * travels to the last chapter. When all five keepsakes are there, the seal on
 * the final chapter can be broken and the ambitions are written in, ending on
 * a sentence that is deliberately unfinished.
 *
 * Everything inside todo(...) is a prompt for Rashad's own words.
 */
export const JOURNAL = {
  owner: 'Rashad Isayev',

  chapters: [
    {
      id: 'origins',
      numeral: 'I',
      title: 'Where I come from',
      objects: [
        {
          id: 'photo',
          kind: 'photo',
          name: 'a photograph',
          keepsake: 'stamp',
          image: { src: null, alt: 'A photograph from where Rashad grew up' },
          reveal: todo('A line for the back of the photo: the place, the year, who took it'),
          written: todo('Where you grew up and what it was like: a short paragraph in your own words'),
        },
        {
          id: 'map',
          kind: 'map',
          name: 'a hand-drawn map',
          from: todo('Hometown'),
          to: 'ADA University',
          reveal: todo('One sentence about how you came to study at ADA University'),
          written: todo('The path from your hometown to ADA University: when and why'),
          milestone: { when: todo('Year'), what: todo('Came to ADA University') },
        },
      ],
    },
    {
      id: 'learning',
      numeral: 'II',
      title: 'Learning',
      objects: [
        {
          id: 'letter',
          kind: 'envelope',
          name: 'an envelope',
          keepsake: 'key',
          to: 'Rashad',
          reveal: todo('A short letter-style note about your school years: school name, what you were good at'),
          written: todo('Your secondary education: school, focus subjects, anything you are proud of'),
          milestone: { when: todo('Year'), what: todo('Graduated from (school name)') },
        },
        {
          id: 'transcript',
          kind: 'document',
          name: 'a paper-clipped document',
          title: 'ADA University',
          reveal: todo('Your programme at ADA University, year of study and why you chose it'),
          written: todo('University studies so far: programme, favourite courses, what you are learning'),
          milestone: { when: todo('Year'), what: todo('Started (programme) at ADA University') },
        },
      ],
    },
    {
      id: 'skills',
      numeral: 'III',
      title: 'What I can do',
      objects: [
        {
          id: 'drawing',
          kind: 'drawing',
          name: 'an unfinished drawing',
          labels: [todo('Skill'), todo('Skill'), todo('Tool')],
          reveal: todo('The tools and languages you actually use'),
          written: todo('Technical skills and how you got them, with a concrete example for each'),
        },
        {
          id: 'cards',
          kind: 'cards',
          name: 'a stack of index cards',
          keepsake: 'pin',
          cards: [todo('Qualification or certificate'), todo('Course or award'), todo('Language: level')],
          reveal: todo('Certificates, courses or awards (only real ones)'),
          written: todo('Qualifications: certificates, completed courses, languages you speak'),
        },
      ],
    },
    {
      id: 'activities',
      numeral: 'IV',
      title: 'What I have taken part in',
      objects: [
        {
          id: 'note',
          kind: 'note',
          name: 'a folded note',
          reveal: todo('An activity, club, competition or volunteering you took part in, and your role'),
          written: todo('Activities and experiences, in and outside ADA'),
          milestone: { when: todo('Year'), what: todo('An activity or experience') },
        },
        {
          id: 'ticket',
          kind: 'fragment',
          name: 'a torn scrap',
          keepsake: 'ticket',
          title: todo('Event'),
          reveal: todo('A memorable event, hackathon, trip or project day: what happened'),
          written: todo('A relevant experience and what it taught you'),
          milestone: { when: todo('Year'), what: todo('A memorable event') },
        },
      ],
    },
    {
      id: 'interests',
      numeral: 'V',
      title: 'What holds my attention',
      objects: [
        {
          id: 'margin',
          kind: 'annotation',
          name: 'a note in the margin',
          short: todo('One word'),
          reveal: todo('Something you are curious about lately, in two or three sentences'),
          written: todo('Interests outside the classroom: what you read, make, play or follow'),
        },
        {
          id: 'leaf',
          kind: 'glassine',
          name: 'something pressed under tissue paper',
          keepsake: 'leaf',
          reveal: todo('A hobby or interest that says something about you'),
          written: todo('Why these interests matter to you'),
        },
      ],
    },
  ],

  /** Notes that appear only once both discoveries have been made. */
  connections: [
    { requires: ['letter', 'transcript'], chapter: 'learning', note: todo('How school led to ADA: one handwritten sentence') },
    { requires: ['cards', 'note'], chapter: 'activities', note: todo('How a skill (Ch. III) showed up in an activity: one sentence') },
  ],

  keepsakes: {
    stamp: 'a postage stamp',
    key: 'a small brass key',
    pin: 'an enamel pin',
    ticket: 'a ticket stub',
    leaf: 'a pressed leaf',
  },

  /** Chapter ∞, written in when the seal is broken. */
  ambitions: [
    todo('Where you want to be in a few years: studies, work, the kind of problems you want to solve'),
    todo('What you are working towards right now to get there'),
  ],
  unfinished: 'And after that, I would like to',
};

export default {
  id: 'about',
  title: 'About',
  blocks: (context) => buildJournal(JOURNAL, context),
  plain: (context) => renderJournalPlain(JOURNAL, context),
};
