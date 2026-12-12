import { buildAbout, renderAboutPlain } from '../about/volume.js';

/**
 * ABOUT — Volume II, the autobiography. Rashad's own account, in his words.
 *
 * Structure (js/about/volume.js turns this into pages):
 *   opening     the title page (the contents follow it)
 *   chapters    in reading order; each has id, numeral, title and `body`,
 *               a list read top to bottom:
 *                 'text'                 a paragraph
 *                 { sub: 'Heading' }     a section heading inside the chapter
 *                 { photo: {…} }         a photograph: src, width, height, alt,
 *                                        caption, and shape 'portrait' |
 *                                        'landscape' | 'wide' (sets its size)
 *                 { ink: 'id' }          the gap where a hidden note is written
 *                 { motto: 'id' }        a composed space for a hidden note that
 *                                        stands on its own (the philosophy)
 *                 { pageBreak: true }    the next item starts a new page
 *   ink         invisible ink: writing only the ultraviolet flashlight shows.
 *               Each note is placed by an { ink } or { motto } item above and
 *               never repeats the visible text.
 *
 * Photographs live in assets/images/about/ (WebP, metadata stripped).
 */
const IMG = 'assets/images/about/';

export const ABOUT = {
  opening: {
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
      body: [
        'I was born and raised in Khachmaz, Azerbaijan. What I associate most with Khachmaz is the feeling of home. Wherever I go, no matter how far away I am, Khachmaz remains a place where I feel safe.',
        "Until the age of nine, I wasn't exactly the most intellectually curious child. I spent much of my free time playing video games.",
        { ink: 'ink-games' },
        'Then, one day, a question came to my mind: where do the websites I visit actually come from?',
        { ink: 'ink-answer' },
        'That was how I accidentally discovered programming. It was something I discovered entirely independently.',
        'At home, we had an old family computer, which I used to learn programming. I started with HTML and CSS at the age of nine, copying what I saw in YouTube tutorials.',
        'My first website was a static news website. Looking back, I think it was surprisingly good-looking for something built by a nine-year-old.',
        'As I grew older, I spent much of my free time playing games such as Minecraft, CS:GO and Valorant. Eventually, much of that time shifted towards programming.',
        {
          photo: {
            src: `${IMG}childhood.webp`,
            width: 591,
            height: 810,
            shape: 'portrait',
            alt: 'Rashad as a small child in a white hooded top, smiling in front of a flowering lilac bush.',
          },
        },
      ],
    },
    {
      id: 'code',
      numeral: 'II',
      title: 'From Curiosity to Code',
      body: [
        { sub: 'Learning by Building' },
        "I never took any programming courses when I was starting out, and my English wasn't good enough to read technical documentation either.",
        'After learning enough HTML, CSS and JavaScript, I started spending my weekends building independent projects. These were the absolute basics: weather apps, calculators and other small websites.',
        { ink: 'ink-localhost' },
        'The first project I considered genuinely meaningful was one I built to solve my own problem. While preparing for my ninth-grade exams, I was attending private tutoring sessions for different subjects. I built a website to keep track of the assignments from each tutor more effectively.',
        { ink: 'ink-index' },
        { sub: 'Competitive Programming' },
        "Much like programming itself, I discovered competitive programming entirely by accident. I came across William Lin's videos on YouTube, which inspired me to participate in the National Informatics Olympiad.",
        { ink: 'ink-youtube' },
        'At the age of twelve, I started learning C++ and solving problems on Codeforces, CSES and AtCoder.',
        'My preparation was mostly independent, although I also attended private tutoring sessions and seasonal training camps.',
        'Throughout four years of participation, I never secured a medal. However, in both tenth and eleventh grades, I reached the final round of the national olympiad.',
        {
          photo: {
            src: `${IMG}icpc-volunteering.webp`,
            width: 1000,
            height: 831,
            shape: 'landscape',
            alt: 'A mirror selfie of Rashad and a friend in matching blue ICPC volunteer T-shirts.',
            caption: 'Volunteering at ICPC with a friend.',
          },
        },
        { sub: 'Beyond Web Development' },
        'At the age of eleven, I attended a workshop on information and network security as part of a hackathon. That experience ignited my interest in network security and understanding how the internet actually works.',
        'I also continued learning web development, eventually expanding my knowledge to include React, Next.js, Node.js and databases.',
        { sub: 'Towards Artificial Intelligence' },
        'Of all the areas of computer science, artificial intelligence is currently the one that interests me the most.',
        "AI is becoming an increasingly significant part of our lives, and I don't want to be left behind. However, I also want to understand the fundamentals behind it.",
        'Right now, I am focusing on strengthening my knowledge of computer science fundamentals, including data structures, algorithms and the mathematical foundations of machine learning, so that I can eventually specialize in AI engineering.',
      ],
    },
    {
      id: 'influences',
      numeral: 'III',
      title: 'Influences',
      body: [
        { sub: 'Rashad Bagiev' },
        "When I was around twelve or thirteen, I came across the videos of Rashad Bagiev on YouTube. At the time, I was already considering pursuing my bachelor's degree abroad, and his experience of studying in Estonia on a full scholarship caught my attention.",
        'However, his videos influenced many other aspects of my life. They made me want to change the way I lived, avoid getting stuck in a conventional nine-to-five job, become more disciplined, develop good habits and break bad ones.',
        'One of my small personal achievements was reading at least two pages of a self-development book every day for an entire month.',
        { sub: 'On True Friendship' },
        "True friendship is extremely important to me. Although many people believe that true friends are revealed during difficult times, I think it's the other way around.",
        'To me, true friends reveal themselves during your good days, when they are genuinely as happy as you are about your achievements.',
        { ink: 'ink-friends' },
        'They remain the same even during the happiest moments of your life.',
        { sub: 'Personal Philosophy' },
        { motto: 'ink-larp' },
      ],
    },
    {
      id: 'environment',
      numeral: 'IV',
      title: 'A New Environment',
      body: [
        { sub: 'A Spontaneous Decision' },
        'My decision to study at ADA School was quite spontaneous.',
        'One summer, I visited Baku Zoo, located next to the ADA University campus. From the upper part of the zoo, I saw the magnificent buildings of ADA University.',
        'That night, I called a friend who was studying at ADA School. She told me, “It’s cool down here. If you want, come.”',
        'I asked her, “Is it fun there?”',
        '“Yes, definitely,” she replied.',
        '“Okay, I’m coming next semester.”',
        'That very night, I collected all my documents and applied to ADA School. A few weeks later, I received my acceptance letter.',
        { ink: 'ink-zoo' },
        {
          photo: {
            src: `${IMG}ada-campus.webp`,
            width: 1000,
            height: 1146,
            shape: 'portrait',
            alt: 'A road curving between pine trees towards the glass-fronted buildings of ADA University on a sunny day.',
            caption: 'ADA University campus.',
          },
        },
        { sub: 'Finding Another Home' },
        'The biggest difference for me at ADA School was the mentality of the people. With a few exceptions, I felt that people here were genuinely sincere, whether it was the faculty, the staff or the friends I made. I found this environment particularly encouraging for self-improvement.',
        'I moved to Baku, leaving my family behind. It was hard at the beginning, but I eventually got used to it.',
        'I was also quite shy when I first arrived. Thanks to the support of the people around me, ADA gradually became another home to me.',
        {
          photo: {
            src: `${IMG}ada-classroom.webp`,
            width: 1000,
            height: 750,
            shape: 'landscape',
            alt: 'Students in white shirts gathered round a large table, working together on a classroom activity.',
            caption: 'One of our first classroom activities at ADA School.',
          },
        },
        { ink: 'ink-shy' },
        { sub: 'What I Miss' },
        'What I miss most about my school years are my friendships and the sincerity I had never experienced before in my relationships with faculty and staff.',
        'I regret not making the most of the time I had with my friends.',
        'Back then, I was so focused on my studies that I sometimes forgot to enjoy what I now consider one of the most enjoyable, entertaining and adventurous parts of life: high school.',
        'I miss it a lot.',
        {
          photo: {
            src: `${IMG}ada-graduation.webp`,
            width: 1000,
            height: 1080,
            shape: 'portrait',
            alt: 'Five friends at dusk outside a lit university building, three of them in green and red graduation gowns holding ADA School diplomas.',
            caption: 'ADA School, Class of 2026.',
          },
        },
        {
          photo: {
            src: `${IMG}ada-graduation-friends.webp`,
            width: 1000,
            height: 750,
            shape: 'landscape',
            alt: 'An evening selfie of Rashad with six friends after graduation, some in gowns and one holding a bouquet, with rows of chairs behind them.',
            caption: 'Some of the people who made ADA feel like home.',
          },
        },
        { sub: 'The ADA University Adventure' },
        "Deciding where to pursue my bachelor's degree was difficult. I was unsure whether to study abroad or stay at ADA University, as I believed studying abroad could offer me more opportunities for personal and academic development.",
        'For now, I have decided to continue my education at ADA University, although I currently plan to study abroad before my junior year.',
        'Now, as a freshman at ADA University, I feel as though I left home to go home.',
        'This time, I want to avoid making the same mistake I made in high school. I want to make the most of my university years at ADA.',
        {
          photo: {
            src: `${IMG}ada-university-friends.webp`,
            width: 1179,
            height: 1564,
            shape: 'portrait',
            alt: 'A close-up selfie of Rashad and a university friend in a bright common room with bookshelves behind them.',
            caption: 'An ordinary day at university.',
          },
        },
      ],
    },
    {
      id: 'beyond',
      numeral: 'V',
      title: 'Beyond Academics',
      body: [
        { sub: 'Music' },
        'My biggest hobby and passion is music. I sing and play several instruments, including the piano, electric, acoustic and classical guitars, the ukulele and the tar, a traditional Azerbaijani instrument.',
        'I am mostly self-taught, and I would also love to learn to play the qanun, oud, clarinet and many other instruments.',
        {
          photo: {
            src: `${IMG}piano.webp`,
            width: 1000,
            height: 562,
            shape: 'wide',
            alt: 'An overhead view of Rashad’s hands playing the keys of a digital piano.',
            caption: 'At the piano.',
          },
        },
        "The two genres I listen to the most are arabesque and rock. It's a rather unusual combination, but I love both. I enjoy listening to Turkish arabesque and classical music, as well as rock artists and bands such as Model, Duman and Şebnem Ferah.",
        { ink: 'ink-genres' },
        {
          photo: {
            src: `${IMG}koprualti-cover.webp`,
            width: 923,
            height: 1040,
            shape: 'portrait',
            alt: 'Rashad and a friend playing guitar together in a wood-panelled hall, one on an electric guitar, the other crouching with an acoustic.',
            caption: 'Covering Köprüaltı by Duman with my bro.',
          },
        },
        { pageBreak: true },
        { sub: 'Time with Friends' },
        'I really enjoy spending time with my friends. We usually just talk about life, make music, send reels to each other and hang out around the city.',
        { sub: 'Beyond a Career' },
        'Beyond my career, I want to have a close-knit group of friends with whom I can take spontaneous trips around the world, make music and go on road trips, driving through the day and night.',
        "I don't know. I just want to enjoy life to its fullest.",
      ],
    },
  ],

  ink: [
    { id: 'ink-games', text: 'Minecraft, CS:GO, Valorant — quite a lot of my free time.', rotate: -1.5, indent: 0.1 },
    { id: 'ink-answer', text: 'My original answer? God created them...', rotate: -2, indent: 0.18 },
    { id: 'ink-localhost', text: 'I used to proudly send localhost links to my friends, expecting them to open the websites I had built...', rotate: -1, indent: 0.04 },
    { id: 'ink-index', text: 'I even sent them my index.html files and wondered why none of the changes I made were visible on their computers.', rotate: 1, indent: 0.06 },
    { id: 'ink-youtube', text: 'Apparently, YouTube was responsible for another major turn in my life.', rotate: -1.5, indent: 0.08 },
    { id: 'ink-friends', text: 'They do not try to compete with you, but grow together.', rotate: 1.2, indent: 0.12 },
    { id: 'ink-larp', text: "LARP as much as you can until it's no more LARPing.", style: 'motto' },
    { id: 'ink-zoo', text: 'All because of a visit to the zoo...', rotate: -2, indent: 0.24 },
    { id: 'ink-shy', text: 'I was actually quite shy back then.', rotate: 1.5, indent: 0.2 },
    { id: 'ink-genres', text: 'Arabesque and rock. Two seemingly unrelated genres, yet somehow my favourites...', rotate: -1.2, indent: 0.06 },
  ],
};

export default {
  id: 'about',
  title: 'About',
  blocks: (context) => buildAbout(ABOUT, context),
  plain: () => renderAboutPlain(ABOUT),
};
