// "Courses We Offer" — the built-in course cards.
//
// The cards that used to be hard-coded in courses.jsx, moved here unchanged
// (text, colours, icons, order: 1st year → 2nd year → 3rd year) so the
// catalogue can copy them into MongoDB once. From then on Admin → Website →
// Courses We Offer is where they are edited, shown or hidden, and reordered;
// this file is only the starting point and the fallback if the database is
// unreachable (see lib/catalog-view.js).
//
// Each card opens the course syllabus in programs-data.js named by
// `courseKey` (the syllabus `id`).
//
//   show      true = on the site now; false = kept but hidden (the Owl Coder and
//             Moon Coder cards — their programmes are hidden too). Shown again
//             from the admin with one switch.
//   icon      a key into components/ngi/catalog-icons.jsx
//   accent    a key into ACCENTS in lib/catalog-schema.js

const courseCards = [
    {
        courseKey: 'bamboo-c',
        show: true,
        programKey: 'bamboo',
        categoryLabel: 'Foundation',
        programLabel: 'Bamboo Coder',
        yearLabel: '1st Year',
        accent: 'sunset',
        icon: 'cpu',
        description: 'Master computer science fundamentals, memory models, pointer arithmetic, 2D arrays, strings, pointers and structures.',
        highlights: ['Pointer arithmetic & dynamic memory management', 'Searching, sorting & matrix problem solving'],
        tags: ['C Fundamentals', 'Pointer Arithmetic', 'Dynamic Memory', 'Structures', 'Modular Design'],
    },
    {
        courseKey: 'bamboo-python',
        show: true,
        programKey: 'bamboo',
        categoryLabel: 'Foundation',
        programLabel: 'Bamboo Coder',
        yearLabel: '1st Year',
        accent: 'sunset',
        icon: 'code',
        description: 'Learn to think like a programmer with Python: clean syntax, strong logic building and problem solving with lists, strings, dictionaries, files and OOP basics.',
        highlights: ['Loops, functions & recursion for logic building', 'Lists, strings, dictionaries & sets in practice'],
        tags: ['Python Basics', 'Logic Building', 'Lists & Strings', 'Dictionaries & Sets', 'OOP Basics'],
    },
    {
        courseKey: 'skillup-problem-solving-dsa',
        show: true,
        programKey: 'skillup',
        categoryLabel: 'Data Structures',
        programLabel: 'SkillUp Coder',
        yearLabel: '2nd Year',
        accent: 'orange',
        icon: 'graph',
        description: 'One end-to-end track from programming fundamentals through core data structures and algorithms — arrays, strings, searching, sorting, hashing, recursion, stacks, queues, linked lists and trees.',
        highlights: ['Big-O analysis, hashing, two pointers & sliding window', 'Stacks, queues, linked lists & binary tree traversals'],
        tags: ['Arrays & Strings', 'Searching & Sorting', 'Hashing & Sets', 'Recursion', 'Linked Lists & Trees'],
    },
    {
        courseKey: 'skillup-java',
        show: true,
        programKey: 'skillup',
        categoryLabel: 'Programming',
        programLabel: 'SkillUp Coder',
        yearLabel: '2nd Year',
        accent: 'orange',
        icon: 'cup',
        description: 'Master Java from the ground up: methods and arrays, object-oriented programming, exception handling and the Collections Framework every Java interview expects.',
        highlights: ['OOP: encapsulation, inheritance, polymorphism & abstraction', 'Collections Framework, lambdas & streams'],
        tags: ['Java Fundamentals', 'OOP', 'Exception Handling', 'Collections', 'Streams'],
    },
    {
        courseKey: 'skillup-industry-readiness',
        show: true,
        programKey: 'skillup',
        categoryLabel: 'Career Skills',
        programLabel: 'SkillUp Coder',
        yearLabel: '2nd Year',
        accent: 'orange',
        icon: 'briefcase',
        description: 'Bridge college and the workplace: Git and GitHub, web and SQL basics, industry practices, aptitude, communication skills and mock interviews.',
        highlights: ['Git, GitHub, SQL & industry engineering practices', 'Aptitude, resume building & mock interviews'],
        tags: ['Git & GitHub', 'SQL', 'Agile', 'Aptitude', 'Mock Interviews'],
    },
    {
        courseKey: 'aiready-ai-engineer',
        show: true,
        programKey: 'aiready',
        categoryLabel: 'AI Engineering',
        programLabel: 'AI Ready Engineer',
        yearLabel: '3rd Year',
        accent: 'ember',
        icon: 'sparkles',
        description: 'From Python to production AI: machine learning and deep learning, generative AI with LLM APIs, RAG, AI agents and deploying complete AI applications.',
        highlights: ['LLM APIs, prompt engineering, RAG & AI agents', 'Build and deploy an end-to-end AI capstone'],
        tags: ['Machine Learning', 'Generative AI', 'RAG', 'AI Agents', 'Deployment'],
    },
    {
        courseKey: 'aiready-placement-readiness',
        show: true,
        programKey: 'aiready',
        categoryLabel: 'Placements',
        programLabel: 'AI Ready Engineer',
        yearLabel: '3rd Year',
        accent: 'ember',
        icon: 'trophy',
        description: 'Get placement-ready with coding, competitive coding and data structures & algorithms: interview patterns, regular contests and company-wise mock interviews.',
        highlights: ['DSA interview patterns: trees, graphs & dynamic programming', 'Competitive coding contests & company-wise mock interviews'],
        tags: ['Coding', 'Competitive Coding', 'DSA', 'Contests', 'Mock Interviews'],
    },

    // ── Hidden (show: false) ──────────────────────────────────────────────
    {
        courseKey: 'owl-adv-dsa',
        show: false,
        programKey: 'owlcoder',
        title: 'Advanced Competitive Programming & DSA',
        categoryLabel: 'Expert CP',
        programLabel: 'Owl Coder',
        yearLabel: 'Exclusive 2028 Passouts',
        accent: 'coral',
        icon: 'layers',
        description: 'Elite competitive programming track covering advanced trees, graphs, Tries, segment trees, DP with bitmasks, and number theory.',
        highlights: ['Segment Trees, Fenwick Trees & Tries', 'String algorithms (KMP, Z-Algo) & Bitmask DP'],
        tags: ['Advanced Graphs', 'Segment Trees', 'Tries & Bitmask DP', 'String Algorithms', 'Number Theory'],
    },
    {
        courseKey: 'moon-dsa-mastery',
        show: false,
        programKey: 'mooncoder',
        categoryLabel: 'DSA Ready',
        programLabel: 'Moon Coder',
        yearLabel: 'Exclusive 2029 Passouts',
        accent: 'orange',
        icon: 'moon',
        description: 'Structured 15-module problem-solving curriculum from fundamentals through arrays, strings, recursion, hashing, and backtracking.',
        highlights: ['Array math, matrices & palindrome patterns', 'Recursion state trees & basic backtracking'],
        tags: ['Array Math', 'Strings & Palindromes', 'Recursion Stacks', 'HashMaps & HashSets', 'Backtracking'],
    },
];

export default courseCards;
