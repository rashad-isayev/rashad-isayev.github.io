import { todo, photo, SITE } from './blocks.js';

/**
 * PROJECTS — a lab notebook with the three mandatory course projects.
 *
 * Each project has a title, a description and photographs/screenshots
 * (the assignment's minimum). Descriptions are Rashad's to write; images go
 * in assets/images/projects/ and replace the photo placeholders.
 */
const project = ({ n, id, title, kicker, prompts, figures }) => [
  { chapter: title, kicker: `Project ${String(n).padStart(2, '0')} · ${kicker}`, id },
  `<p class="lead">${todo(prompts.summary)}</p>`,
  `<h3>The brief</h3>`,
  `<p>${todo(prompts.brief)}</p>`,
  figures[0],
  `<h3>What I did</h3>`,
  `<p>${todo(prompts.did)}</p>`,
  figures[1],
  `<h3>What I learned</h3>`,
  `<p>${todo(prompts.learned)}</p>`,
];

export default {
  id: 'projects',
  title: 'Projects',
  blocks: [
    {
      page: 'title',
      html: `
        <div class="title-page">
          <p class="title-page__over">Volume III</p>
          <h1 class="title-page__name">Projects</h1>
          <p class="title-page__line">Three projects, each with the brief, what I built, and what I took away from it.</p>
          <div class="title-page__rule" aria-hidden="true"></div>
          <dl class="title-page__facts">
            <div><dt>Course</dt><dd>${SITE.course}</dd></div>
            <div><dt>Where</dt><dd>${SITE.university}</dd></div>
            <div><dt>Term</dt><dd>Fall 2026</dd></div>
          </dl>
        </div>`,
    },
    { contents: true },

    ...project({
      n: 1,
      id: 'logic-gates',
      title: 'Logic Gates',
      kicker: 'Digital logic',
      prompts: {
        summary: 'One or two sentences: what Project 1 was and what you made',
        brief: 'The task as it was given: what you had to build or show with logic gates',
        did: 'Your approach and the result: circuits, tools, the steps you took',
        learned: 'What you understood better afterwards; anything that surprised you',
      },
      figures: [
        photo({ alt: 'Project 1: circuit or diagram', caption: todo('Caption for the first image'), ratio: '4 / 3' }),
        photo({ alt: 'Project 1: result or screenshot', caption: todo('Caption for the second image'), ratio: '16 / 10' }),
      ],
    }),

    ...project({
      n: 2,
      id: 'hour-of-code',
      title: 'Hour of Code',
      kicker: 'Programming',
      prompts: {
        summary: 'One or two sentences: what Project 2 (Hour of Code / Hour of AI) was and what you made',
        brief: 'The activity you completed and what it asked of you',
        did: 'What you built or solved, and how',
        learned: 'What you learned from it',
      },
      figures: [
        photo({ alt: 'Project 2: screenshot of the activity', caption: todo('Caption'), ratio: '16 / 10' }),
        photo({ alt: 'Project 2: certificate or result', caption: todo('Caption'), ratio: '4 / 3' }),
      ],
    }),

    ...project({
      n: 3,
      id: 'robotics',
      title: 'Robotics',
      kicker: 'Hardware & control',
      prompts: {
        summary: 'One or two sentences: what Project 3 was and what your robot did',
        brief: 'The challenge, the kit or platform, and any team you worked with',
        did: 'How you built and programmed it; what went wrong and how you fixed it',
        learned: 'What you learned about hardware, programming or teamwork',
      },
      figures: [
        photo({ alt: 'Project 3: the robot', caption: todo('Caption'), ratio: '4 / 3' }),
        photo({ alt: 'Project 3: the robot in action or its code', caption: todo('Caption'), ratio: '4 / 3' }),
      ],
    }),

    {
      page: 'next-entry',
      html: `
        <div class="next-entry">
          <p class="next-entry__date">Next entry</p>
          <p class="next-entry__hand">More projects will be written in here.</p>
        </div>`,
    },
  ],
};
