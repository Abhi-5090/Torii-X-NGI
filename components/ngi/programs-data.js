// =========================================================================
// ToriiMinds x NGI — Programs & Course Syllabus Data
// Structured curriculum with concise, high-impact statements for optimal UI readability.
// =========================================================================

// Shared "Roadmap" pipeline — used by the Bamboo Coder and SkillUp Coder tracks.
// Each node is an achievement badge that keeps its own brand colours; our palette
// lives in the frame / connectors / tags around it. Ordered as a learning arc —
// certify → practice platforms → compete → collaborate → interview — so it reads
// as "start the course → finish placement-ready". `tags` float beside each node;
// the final node is flagged as the destination.
//
// The first two nodes differ per track by language: Bamboo Coder (1st year) works
// in C, SkillUp Coder (2nd year) in C++, so each gets its own CISCO certificate
// and its own HackerRank 5-star badge. Everything from CodeChef onward is shared,
// so `buildRoadmap(cert, hackerRank)` stamps the right pair on the front.
//
// Most badges are square (1254x1254) and fill the figure with `cover`. The
// HackerRank ones are portrait (~385x418), so they carry `fit: 'contain'` — the
// figure letterboxes them on white instead of cropping the badge edges off. See
// `.ngi-journey-figure.is-contain`.
//
// `github_logo_square.png` is derived from the supplied GitHub-logo.png, which is
// a 3840x2160 (16:9) export whose artwork is only 2335x2095 of that canvas — the
// rest is transparent padding. Dropped in as-is it rendered at roughly half the
// visual weight of its neighbours, so it was trimmed and re-centred on a 1254x1254
// white square to match the rest of the set. Regenerate with `trim()` + `extend`
// if the source logo is ever replaced.
//
// `codechef_logo_square.png` / `leetcode_logo_square.png` replace the earlier
// codechef.jpeg / leetcode.jpeg screenshots with the real brand marks. Their
// sources ("codechef logo.png" / "leetcode logo.png", kept beside them) were
// exported with the transparency checkerboard flattened into the pixels — the
// alpha channel is opaque everywhere and the background is a 20px tile grid of
// #FFF / #F0F0F0, so dropping them in would have shown a grey chequer behind
// each logo. They were rebuilt by flood-filling that grid to white inwards from
// the border (border-connected only, so the cream chef hat and its highlights
// survive), trimming to the ink, then centring it at the same ~83% occupancy
// github_logo_square.png uses. Being square, they need no `fit: 'contain'`.
const JOURNEY_DIR = '/assets/images/ngi/project-images/course_journey_roadmap';

const CISCO_C_CERT = {
    image: `${JOURNEY_DIR}/Cisco_C_Essentials.png`,
    label: 'CISCO — C Essentials 1',
    caption: 'Verified certification',
    tags: ['Course Completion from CISCO']
};

const CISCO_CPP_CERT = {
    image: `${JOURNEY_DIR}/cisco_cpp_image.png`,
    label: 'CISCO — C++ Essentials 1',
    caption: 'Verified certification',
    tags: ['Course Completion from CISCO']
};

const HACKERRANK_C_BADGE = {
    image: `${JOURNEY_DIR}/HR_C_5star_badge.jpeg`,
    fit: 'contain',
    label: 'HackerRank — C (5 Star)',
    caption: 'Topic-wise mastery',
    tags: ['5-Star C Badge', 'Problem-Solving Practice', 'Topic-Wise Problem Solving', 'Mixed-Concept Problem Solving']
};

const HACKERRANK_CPP_BADGE = {
    image: `${JOURNEY_DIR}/HR_Cpp_5star_Badge.jpeg`,
    fit: 'contain',
    label: 'HackerRank — C++ (5 Star)',
    caption: 'Topic-wise mastery',
    tags: ['5-Star C++ Badge', 'Problem-Solving Practice', 'Topic-Wise Problem Solving', 'Mixed-Concept Problem Solving']
};

const SHARED_ROADMAP = [
    {
        image: `${JOURNEY_DIR}/codechef_logo_square.png`,
        label: 'CodeChef',
        caption: 'Contest problem solving',
        tags: ['CodeChef Problem Solving', 'CodeChef Contest Participation']
    },
    {
        image: `${JOURNEY_DIR}/leetcode_logo_square.png`,
        label: 'LeetCode',
        caption: 'Core problem solving',
        tags: ['LeetCode Problem Solving', 'LeetCode Contest Participation']
    },
    {
        image: `${JOURNEY_DIR}/monthly_coding_contest.jpeg`,
        label: 'Monthly Coding Contest',
        caption: 'Compete & win',
        tags: ['Monthly Coding Contest', 'Post-Contest Upsolving', 'Prizes for Winners']
    },
    {
        image: `${JOURNEY_DIR}/github_logo_square.png`,
        label: 'GitHub',
        caption: 'Store & manage your projects',
        tags: ['Git Version Control']
    },
    {
        image: `${JOURNEY_DIR}/Course_Completion_From_ToriiMinds.png`,
        label: 'ToriiMinds — Course Completion',
        caption: 'Program certificate',
        tags: ['Course Completion from ToriiMinds']
    },
    {
        image: `${JOURNEY_DIR}/Interivew_Prep.png`,
        label: 'Interview Preparation',
        caption: 'Job-ready',
        tags: ['Company Interview Questions', 'Pattern Breakdown'],
        destination: true
    }
];

const buildRoadmap = (cert, hackerRank) => [cert, hackerRank, ...SHARED_ROADMAP];

const BAMBOO_ROADMAP = buildRoadmap(CISCO_C_CERT, HACKERRANK_C_BADGE);
const SKILLUP_ROADMAP = buildRoadmap(CISCO_CPP_CERT, HACKERRANK_CPP_BADGE);

const HACKERRANK_PYTHON_BADGE = {
    image: `${JOURNEY_DIR}/HackerRank_logo.png`,
    fit: 'contain',
    label: 'HackerRank — Python (5 Star)',
    caption: 'Topic-wise mastery',
    tags: ['5-Star Python Badge', 'Problem-Solving Practice', 'Topic-Wise Problem Solving', 'Mixed-Concept Problem Solving']
};

const HACKERRANK_JAVA_BADGE = {
    image: `${JOURNEY_DIR}/HackerRank_logo.png`,
    fit: 'contain',
    label: 'HackerRank — Java (5 Star)',
    caption: 'Topic-wise mastery',
    tags: ['5-Star Java Badge', 'Problem-Solving Practice', 'OOP Problem Solving', 'Collections Practice']
};

const roadmapStep = (label) => SHARED_ROADMAP.find((step) => step.label === label);
const PYTHON_ROADMAP = [HACKERRANK_PYTHON_BADGE, ...SHARED_ROADMAP];
const JAVA_ROADMAP = [HACKERRANK_JAVA_BADGE, ...SHARED_ROADMAP];
// Industry Readiness and AI Engineer are project- and career-focused: build a
// portfolio on GitHub, earn the ToriiMinds certificate, then interview.
const CAREER_ROADMAP = [
    { ...roadmapStep('GitHub'), caption: 'Build your project portfolio', tags: ['Git Version Control', 'Portfolio Projects'] },
    roadmapStep('ToriiMinds — Course Completion'),
    roadmapStep('Interview Preparation'),
];

// Moon Coder's specialty — "Contest Upsolving". Instead of the certificate
// pipeline above, this track runs a standing weekly contest timeline: CodeChef
// on Monday and Wednesday, LeetCode's Biweekly on Saturday (every other week)
// and its Weekly on Sunday, with the days between kept for upsolving the
// problems that got away. Four such weeks lead into the month-end ToriiMinds
// Monthly Coding Contest. Rendered by ContestRoadmap in program-detail-modal.jsx:
// a seven-column strip on desktop, a vertical timeline on narrow screens.
//
//   day       Mon … Sun label; `upsolve: true` marks a quiet (practice) day
//   cadence   'weekly' | 'biweekly' — the finale is 'monthly'
//   platform  key into `logos`; the brand marks are the same square PNGs the
//             roadmap uses, plus the Torii mark for the house contest.
const MOON_CONTEST = {
    logos: {
        codechef: `${JOURNEY_DIR}/codechef_logo_square.png`,
        leetcode: `${JOURNEY_DIR}/leetcode_logo_square.png`,
        torii: '/assets/images/ngi/project-images/torii-mark.svg'
    },
    week: [
        { day: 'Mon', dayName: 'Monday', platform: 'codechef', brand: 'CodeChef', title: 'CodeChef Coding Contest', cadence: 'weekly' },
        { day: 'Tue', dayName: 'Tuesday', upsolve: true },
        { day: 'Wed', dayName: 'Wednesday', platform: 'codechef', brand: 'CodeChef', title: 'CodeChef Coding Contest', cadence: 'weekly' },
        { day: 'Thu', dayName: 'Thursday', upsolve: true },
        { day: 'Fri', dayName: 'Friday', upsolve: true },
        { day: 'Sat', dayName: 'Saturday', platform: 'leetcode', brand: 'LeetCode', title: 'LeetCode Biweekly Contest', cadence: 'biweekly' },
        { day: 'Sun', dayName: 'Sunday', platform: 'leetcode', brand: 'LeetCode', title: 'LeetCode Weekly Contest', cadence: 'weekly' }
    ],
    finale: {
        platform: 'torii',
        brand: 'ToriiMinds',
        title: 'Monthly Coding Contest',
        cadence: 'monthly',
        note: 'Four weeks of contests build up to one full-length contest set by ToriiMinds — the month’s scoreboard, upsolved together afterwards.',
        tags: ['Monthly Coding Contest', 'Post-Contest Upsolving', 'Prizes for Winners']
    }
};

export const programsData = [
    {
        id: 'bamboo',
        icon: '🎋',
        name: 'Bamboo Coder',
        year: '1st Year',
        banner: '/assets/images/ngi/project-images/Torii_Program_banners/Bamboo_Coder.png',
        tagline: 'Coding Foundation from Scratch',
        description: 'Build your programming foundation with core computer science principles, problem-solving mindset, and hands-on coding in C.',
        badge: 'Foundation Track',
        themeColor: 'var(--ngi-primary)',
        accentBg: 'var(--ngi-bg-coral-tint)',
        registrationsClosed: true, // 1st-year (2030) registrations closed — shows a badge on the card
        courses: [
            {
                id: 'bamboo-c',
                title: 'C Programming & Logic Building',
                level: 'Beginner to Intermediate',
                // prerequisites: 'None — Designed for B.Tech 1st Year Students', // hidden: no real prerequisite to show for this course
                overview: 'Master foundational computer science concepts, memory layout, pointer arithmetic, structures, arrays, strings and pointer-driven C programs.',
                outcomes: [
                    'Write, debug, and compile clean, modular C programs independently',
                    'Apply control structures, loops, and functions to solve logical and aptitude problems',
                    'Work confidently with 1D/2D arrays, strings, pointer arithmetic, and dynamic memory',
                    'Use structures and arrays of structures to model real-world data',
                    'Solve arithmetic, digit, array, string and pointer problems with confidence'
                ],
                modules: [
                    {
                        moduleNumber: 'Module 1',
                        title: 'Programming Fundamentals',
                        topics: [
                            'Installing C Compiler & IDE Setup',
                            'Basic Structure of a C Program',
                            'Variables & Data Types',
                            'Input & Output',
                            'Operators',
                            'Problem Solving on Arithmetic'
                        ]
                    },
                    {
                        moduleNumber: 'Module 2',
                        title: 'Conditional Statements',
                        topics: [
                            'If Statement',
                            'If-Else & Else-If Ladder',
                            'Nested If',
                            'Switch Case',
                            'Problem Solving on Conditional Statements'
                        ]
                    },
                    {
                        moduleNumber: 'Module 3',
                        title: 'Loops & Number Problems',
                        topics: [
                            'For Loop',
                            'While & Do-While Loop',
                            'Nested Loops',
                            'Digit Problems',
                            'Prime Numbers',
                            'Factors, GCD & LCM',
                            'Problem Solving on Digits & Numbers'
                        ]
                    },
                    {
                        moduleNumber: 'Module 4',
                        title: 'Functions & Recursion',
                        topics: [
                            'Introduction to Functions',
                            'Writing Basic Functions',
                            'Parameters & Return Values',
                            'Recursion',
                            'Problem Solving on Functions & Recursion'
                        ]
                    },
                    {
                        moduleNumber: 'Module 5',
                        title: 'Arrays',
                        topics: [
                            'Introduction to Arrays',
                            'Array Input, Output & Traversal',
                            'Searching & Sorting',
                            'Problem Solving on Arrays'
                        ]
                    },
                    {
                        moduleNumber: 'Module 6',
                        title: '2D Arrays',
                        topics: [
                            'Introduction to 2D Arrays',
                            'Matrix Input & Output',
                            'Matrix Operations',
                            'Problem Solving on 2D Arrays'
                        ]
                    },
                    {
                        moduleNumber: 'Module 7',
                        title: 'Strings',
                        topics: [
                            'Introduction to Strings',
                            'String Input & Output',
                            'String Functions',
                            'Problem Solving on Strings'
                        ]
                    },
                    {
                        moduleNumber: 'Module 8',
                        title: 'Pointers',
                        topics: [
                            'Introduction to Pointers',
                            'Call by Value & Call by Reference',
                            'Pointers with Arrays & Strings',
                            'Dynamic Memory Allocation',
                            'Problem Solving on Pointers'
                        ]
                    },
                    {
                        moduleNumber: 'Module 9',
                        title: 'Structures',
                        topics: [
                            'Introduction to Structures',
                            'Array of Structures',
                            'Pointers to Structures',
                            'Problem Solving on Structures'
                        ]
                    }
                ],
                journey: BAMBOO_ROADMAP
            },
            {
                id: 'bamboo-python',
                title: 'Python Programming & Logic Building',
                level: 'Beginner to Intermediate',
                overview: 'Learn to think like a programmer with Python: clean syntax, strong logic building and hands-on problem solving with lists, strings, dictionaries, files and object-oriented basics.',
                outcomes: [
                    'Write, run and debug clean Python programs independently',
                    'Build logic with conditions, loops and functions to solve number and pattern problems',
                    'Work confidently with lists, tuples, strings, dictionaries and sets',
                    'Handle files and errors gracefully in real programs',
                    'Model simple real-world problems with classes and objects'
                ],
                modules: [
                    {
                        moduleNumber: 'Module 1',
                        title: 'Python Fundamentals',
                        topics: [
                            'Installing Python & IDE Setup',
                            'Variables & Data Types',
                            'Input & Output',
                            'Operators & Expressions',
                            'Problem Solving on Arithmetic'
                        ]
                    },
                    {
                        moduleNumber: 'Module 2',
                        title: 'Conditional Statements',
                        topics: [
                            'If, Elif & Else',
                            'Nested Conditions',
                            'Match-Case',
                            'Problem Solving on Conditional Statements'
                        ]
                    },
                    {
                        moduleNumber: 'Module 3',
                        title: 'Loops & Number Problems',
                        topics: [
                            'For Loop & range()',
                            'While Loop',
                            'Nested Loops & Patterns',
                            'Break, Continue & Else on Loops',
                            'Digit Problems',
                            'Prime Numbers, Factors, GCD & LCM'
                        ]
                    },
                    {
                        moduleNumber: 'Module 4',
                        title: 'Functions & Recursion',
                        topics: [
                            'Defining Functions',
                            'Parameters, Default & Keyword Arguments',
                            'Return Values & Scope',
                            'Lambda Functions',
                            'Recursion',
                            'Problem Solving on Functions & Recursion'
                        ]
                    },
                    {
                        moduleNumber: 'Module 5',
                        title: 'Lists & Tuples',
                        topics: [
                            'List Operations & Slicing',
                            'List Comprehensions',
                            'Tuples & Unpacking',
                            'Searching & Sorting',
                            'Problem Solving on Lists'
                        ]
                    },
                    {
                        moduleNumber: 'Module 6',
                        title: 'Strings',
                        topics: [
                            'String Methods & Slicing',
                            'String Formatting',
                            'Palindromes & Anagrams',
                            'Problem Solving on Strings'
                        ]
                    },
                    {
                        moduleNumber: 'Module 7',
                        title: 'Dictionaries & Sets',
                        topics: [
                            'Dictionary Operations',
                            'Frequency Counting',
                            'Set Operations',
                            'Problem Solving on Dictionaries & Sets'
                        ]
                    },
                    {
                        moduleNumber: 'Module 8',
                        title: 'Files & Exception Handling',
                        topics: [
                            'Reading & Writing Files',
                            'Try, Except & Finally',
                            'Raising & Custom Exceptions'
                        ]
                    },
                    {
                        moduleNumber: 'Module 9',
                        title: 'Object-Oriented Basics',
                        topics: [
                            'Classes & Objects',
                            'Constructors & Methods',
                            'Inheritance',
                            'Mini Project'
                        ]
                    }
                ],
                journey: PYTHON_ROADMAP
            }
        ]
    },
    {
        id: 'skillup',
        icon: '📈',
        name: 'SkillUp Coder',
        year: '2nd Year',
        banner: '/assets/images/ngi/project-images/Torii_Program_banners/Skill_up_coder.png',
        tagline: 'Core Data Structures & Applied Algorithms',
        description: 'Level up with fundamental data structures, algorithm optimization, and interview-standard problem solving.',
        badge: 'Core Engineering Track',
        themeColor: 'var(--ngi-secondary)',
        accentBg: 'var(--ngi-bg-warm-tint)',
        registrationsClosed: true, // 2nd-year (2029) registrations closed — shows a badge on the card
        courses: [
            /* ==================================================================
               ARCHIVED — previous SkillUp 'DSA' & 'Problem Solving' syllabus.
               Preserved for rollback. If the new syllabus is not a good fit,
               revert by replacing the single merged skillup course below with these
               two archived course objects (and remove this comment wrapper).
               ================================================================== */
            /*
            {
                id: 'skillup-dsa',
                title: 'Data Structures & Algorithms (DSA)',
                code: 'SKL-201',
                duration: '80 Hours (11 Core Modules)',
                level: '',
                prerequisites: 'C / C++ or Java Fundamentals',
                overview: 'Comprehensive core DSA curriculum covering Big-O analysis, linear structures, trees, heaps, graphs, greedy methods, and foundational dynamic programming.',
                outcomes: [
                    'Analyze time and space complexity with Big-O notation',
                    'Implement Linked Lists, Stacks, Queues, Trees, and Graphs from scratch',
                    'Solve standard problems using Two Pointers, Sliding Window, and Hashing',
                    'Master Tree traversals, BST operations, BFS/DFS Graph traversals',
                    'Apply Greedy strategies, Recursion, and 1D Dynamic Programming',
                    'Crack product company technical online assessments (OA)'
                ],
                modules: [
                    {
                        moduleNumber: 'Module 1',
                        title: 'Complexity Analysis & Asymptotic Basics',
                        duration: '6 Hours',
                        topics: [
                            'Big-O, Big-Theta & Big-Omega Notations',
                            'Analyzing Linear & Nested Loop Complexities',
                            'Auxiliary Space vs Space Complexity Analysis'
                        ]
                    },
                    {
                        moduleNumber: 'Module 2',
                        title: 'Arrays & Matrix Foundations',
                        duration: '8 Hours',
                        topics: [
                            '1D Arrays & Memory Layout',
                            '2D Arrays & Matrix Traversals',
                            'Prefix Sum Arrays & Subarray Sum Problems'
                        ]
                    },
                    {
                        moduleNumber: 'Module 3',
                        title: 'Sorting & Searching Algorithms',
                        duration: '8 Hours',
                        topics: [
                            'Linear Search & Binary Search Fundamentals',
                            'Bubble Sort, Selection Sort & Insertion Sort',
                            'Merge Sort & Quick Sort Algorithmic Foundations'
                        ]
                    },
                    {
                        moduleNumber: 'Module 4',
                        title: 'Strings & Hashing Techniques',
                        duration: '8 Hours',
                        topics: [
                            'String Manipulation, Substrings & Palindrome Checking',
                            'HashMap & HashSet Architecture',
                            'Frequency Counting & Target Pair Lookup Problems'
                        ]
                    },
                    {
                        moduleNumber: 'Module 5',
                        title: 'Linked Lists (Singly, Doubly & Circular)',
                        duration: '8 Hours',
                        topics: [
                            'Singly Linked List: Insertion, Deletion & Traversal',
                            'Doubly & Circular Linked List Operations',
                            'Floyd\'s Cycle Detection & In-Place List Reversal'
                        ]
                    },
                    {
                        moduleNumber: 'Module 6',
                        title: 'Stacks & Queues',
                        duration: '6 Hours',
                        topics: [
                            'Stack Implementation & Balanced Parentheses Problem',
                            'Queue & Circular Queue Implementation',
                            'Deque & Introduction to Monotonic Stack Concepts'
                        ]
                    },
                    {
                        moduleNumber: 'Module 7',
                        title: 'Two Pointers & Sliding Window',
                        duration: '6 Hours',
                        topics: [
                            'Two Pointers Technique (Opposite Ends & Same Direction)',
                            'Fixed-Size vs Variable-Size Sliding Window',
                            'Maximum Subarray & Substring Problem Solving'
                        ]
                    },
                    {
                        moduleNumber: 'Module 8',
                        title: 'Recursion & Basic Backtracking',
                        duration: '8 Hours',
                        topics: [
                            'Recursion State Trees & Call Stack Principles',
                            'Subsets & Permutations Generation',
                            'Introduction to Grid & Board Backtracking'
                        ]
                    },
                    {
                        moduleNumber: 'Module 9',
                        title: 'Trees & Binary Search Trees (BST)',
                        duration: '8 Hours',
                        topics: [
                            'Binary Tree Traversals (In-order, Pre-order, Post-order, Level-order)',
                            'Binary Search Trees: Search, Insert & Delete Operations',
                            'Tree Height, Diameter & Lowest Common Ancestor (LCA)'
                        ]
                    },
                    {
                        moduleNumber: 'Module 10',
                        title: 'Heaps & Graphs Fundamentals',
                        duration: '8 Hours',
                        topics: [
                            'Min-Heap & Max-Heap Basics & Priority Queues',
                            'Graph Representations (Adjacency Matrix & List)',
                            'Breadth-First Search (BFS) & Depth-First Search (DFS)'
                        ]
                    },
                    {
                        moduleNumber: 'Module 11',
                        title: 'Greedy Strategy & DP (Intro)',
                        duration: '6 Hours',
                        topics: [
                            'Greedy Choice Property & Classic Activity Selection',
                            'Memoization (Top-Down) vs Tabulation (Bottom-Up)',
                            '1D Dynamic Programming: Climbing Stairs & 0/1 Knapsack Intro'
                        ]
                    }
                ]
            },
            {
                id: 'skillup-problem-solving',
                title: 'Applied Problem Solving & Contest Training',
                code: 'SKL-202',
                duration: '50 Hours (4 Modules)',
                level: '',
                prerequisites: 'Core DSA Knowledge',
                overview: 'Targeted problem-solving bootcamp focused on pattern recognition, edge-case analysis, and speed on online coding platforms.',
                outcomes: [
                    'Recognize algorithmic patterns within 2 minutes of reading problem statements',
                    'Avoid Time Limit Exceeded (TLE) & Memory Limit Exceeded (MLE) traps',
                    'Implement space-optimized solutions in competitive contests',
                    'Compete in weekly coding contests with top percentile rankings'
                ],
                modules: [
                    {
                        moduleNumber: 'Module 1',
                        title: 'Arrays, Strings, Math & Hashing Patterns',
                        duration: '15 Hours',
                        topics: [
                            'Array Math & Frequency Counting with HashMaps',
                            'String Manipulations & Anagram Checking',
                            'Number Theory: GCD, Prime Sieve & Divisibility',
                            'Prefix Sum & Difference Array Optimizations'
                        ]
                    },
                    {
                        moduleNumber: 'Module 2',
                        title: 'Two Pointers & Sliding Window Mastery',
                        duration: '12 Hours',
                        topics: [
                            'Two Pointers (Opposite Ends & Fast-Slow)',
                            'Fixed-Size vs Variable-Size Sliding Window',
                            'Subarray Sum Problems & Target Sum Optimization',
                            'Merge Intervals & Meeting Rooms Pattern'
                        ]
                    },
                    {
                        moduleNumber: 'Module 3',
                        title: 'Binary Search, Sorting & Bitwise Tricks',
                        duration: '10 Hours',
                        topics: [
                            'Binary Search on Rotated & Infinite Arrays',
                            'Binary Search on Answer Space (Predicate Functions)',
                            'Custom Sorting & Comparator Logic',
                            'Bitmasking & Bitwise Operations for Quick Subsets'
                        ]
                    },
                    {
                        moduleNumber: 'Module 4',
                        title: 'Recursion, Backtracking & Contest Mock OAs',
                        duration: '13 Hours',
                        topics: [
                            'Subset & Permutation Generation',
                            'Matrix Path Finding & Board Backtracking',
                            'Timed 90-Minute Mock Online Assessments',
                            'Editorial Walkthroughs & Benchmark Analysis'
                        ]
                    }
                ]
            }
            */

            /* Single merged track — the former 'DSA' and 'Problem Solving'
               courses were combined into one 10-module curriculum (was 21
               modules across two courses) by pairing sibling topics and
               dropping duplicated ones. */
            {
                id: 'skillup-problem-solving-dsa',
                title: 'Data Structures',
                level: '',
                prerequisites: 'Beginner Friendly — Basic Programming Syntax',
                overview: 'A single end-to-end track that starts from programming fundamentals and problem-solving basics and builds up to core data structures and algorithms — arrays, strings, searching, sorting, hashing, sets, two pointers, sliding window, recursion, stacks, queues, linked lists and binary trees.',
                outcomes: [
                    'Write clean programs using variables, operators, conditionals, loops & functions',
                    'Analyze time and space complexity with Big-O notation',
                    'Solve number system, digit, prime, factor, GCD & LCM problems',
                    'Manipulate arrays, matrices and strings with confidence',
                    'Apply searching, sorting, hashing, sets, two pointers and sliding window techniques',
                    'Implement stacks, queues and linked lists from scratch',
                    'Master recursion, backtracking and binary tree traversals'
                ],
                modules: [
                    {
                        moduleNumber: 'Module 1',
                        title: 'Programming Fundamentals & Basic Mathematics',
                        topics: [
                            'Variables & Data Types',
                            'Input & Output',
                            'Operators',
                            'Conditional Statements',
                            'Loops',
                            'Number System & Digit Problems',
                            'Factors, GCD & LCM'
                        ]
                    },
                    {
                        moduleNumber: 'Module 2',
                        title: 'Arrays & Matrices',
                        topics: [
                            'Array Basics & Traversal',
                            'Array Manipulation',
                            'Basic Mathematics with Arrays',
                            'Dynamic Arrays & Operations',
                            '2D Arrays & Matrices',
                            'Array-Based Problem Solving',
                            'Prime Numbers & Sieve of Eratosthenes'
                        ]
                    },
                    {
                        moduleNumber: 'Module 3',
                        title: 'Strings & Character Processing',
                        topics: [
                            'String Basics & Traversal',
                            'Character Operations',
                            'Character Frequency Problems',
                            'Palindrome & Anagram Problems',
                            'String-Based Problem Solving'
                        ]
                    },
                    {
                        moduleNumber: 'Module 4',
                        title: 'Functions & Complexity Analysis',
                        topics: [
                            'Writing Functions',
                            'Built-in Functions',
                            'Time & Space Complexity',
                            'Big-O Notation & Analysis of Solutions'
                        ]
                    },
                    {
                        moduleNumber: 'Module 5',
                        title: 'Searching & Sorting',
                        topics: [
                            'Linear Search',
                            'Binary Search',
                            'lower_bound & upper_bound',
                            'Search-Based Problems',
                            'Sorting-Based Problem Solving',
                            'Custom Sorting & Comparators'
                        ]
                    },
                    {
                        moduleNumber: 'Module 6',
                        title: 'Hashing, Maps & Sets',
                        topics: [
                            'Hashing Fundamentals',
                            'Hash Tables & Hash Maps',
                            'Key-Value Operations',
                            'Frequency & Counting Problems',
                            'Ordered & Unordered Sets',
                            'Set Operations',
                            'Hash & Set Based Problem Solving'
                        ]
                    },
                    {
                        moduleNumber: 'Module 7',
                        title: 'Two Pointers & Sliding Window',
                        topics: [
                            'Two Pointer Technique',
                            'Opposite & Same Direction Pointers',
                            'Fixed-Size Window',
                            'Variable-Size Window',
                            'Two Pointer & Sliding Window Problem Solving'
                        ]
                    },
                    {
                        moduleNumber: 'Module 8',
                        title: 'Recursion & Backtracking',
                        topics: [
                            'Recursion Fundamentals',
                            'Recursive Problem Solving',
                            'Recursion with Arrays & Strings',
                            'Backtracking Fundamentals',
                            'Backtracking Problem Solving'
                        ]
                    },
                    {
                        moduleNumber: 'Module 9',
                        title: 'Stacks & Queues',
                        topics: [
                            'Stack Fundamentals & Operations',
                            'Valid Parentheses & Expression Evaluation',
                            'Stack-Based Problem Solving',
                            'Queue Fundamentals & Operations',
                            'Circular Queue',
                            'Queue-Based Problem Solving'
                        ]
                    },
                    {
                        moduleNumber: 'Module 10',
                        title: 'Linked Lists & Binary Trees',
                        topics: [
                            'Linked List Fundamentals & Singly Linked List',
                            'Insertion, Deletion & Traversal',
                            'Linked List Problem Solving',
                            'Binary Tree Fundamentals & Terminology',
                            'Tree Representation',
                            'Preorder, Inorder & Postorder Traversals',
                            'Level Order Traversal',
                            'Binary Tree Problem Solving'
                        ]
                    }
                ],
                skillBuilding: {
                    title: 'Problem Solving & Skill Building',
                    items: [
                        'Monthly Coding Contest',
                        'OwlCoder Platform Access',
                        'LeetCode Problem Solving',
                        'LeetCode Contest Participation',
                        'CodeChef Problem Solving',
                        'CodeChef Contest Participation',
                        'Post-Contest Problem Solving (Upsolving)',
                        'HackerRank Programming Badge Completion',
                        'HackerRank Problem Solving Badge Completion',
                        'Topic-Wise Problem Solving',
                        'Mixed Concept Problem Solving'
                    ]
                },
                journey: SKILLUP_ROADMAP
            },
            {
                id: 'skillup-java',
                title: 'Java Programming',
                level: 'Beginner to Intermediate',
                overview: 'Master Java from the ground up: syntax, methods and arrays, then object-oriented programming, exception handling and the Collections Framework that every Java interview expects.',
                outcomes: [
                    'Write clean, structured Java programs with methods and arrays',
                    'Apply OOP principles: encapsulation, inheritance, polymorphism and abstraction',
                    'Handle errors robustly with exceptions',
                    'Use the Collections Framework (lists, maps, sets) to solve problems',
                    'Use modern Java features like lambdas and streams in a mini project'
                ],
                modules: [
                    {
                        moduleNumber: 'Module 1',
                        title: 'Java Fundamentals',
                        topics: [
                            'JDK & IDE Setup',
                            'Structure of a Java Program',
                            'Variables & Data Types',
                            'Operators',
                            'Input with Scanner'
                        ]
                    },
                    {
                        moduleNumber: 'Module 2',
                        title: 'Control Flow',
                        topics: [
                            'If-Else & Switch',
                            'For, While & Do-While Loops',
                            'Pattern Problems',
                            'Number Problems'
                        ]
                    },
                    {
                        moduleNumber: 'Module 3',
                        title: 'Methods & Arrays',
                        topics: [
                            'Methods & Method Overloading',
                            'Recursion',
                            '1D Arrays',
                            '2D Arrays',
                            'Problem Solving on Arrays'
                        ]
                    },
                    {
                        moduleNumber: 'Module 4',
                        title: 'Strings',
                        topics: [
                            'String & Immutability',
                            'StringBuilder',
                            'Common String Methods',
                            'Problem Solving on Strings'
                        ]
                    },
                    {
                        moduleNumber: 'Module 5',
                        title: 'Classes & Objects',
                        topics: [
                            'Classes, Objects & Constructors',
                            'this & static Keywords',
                            'Access Modifiers & Encapsulation',
                            'Packages'
                        ]
                    },
                    {
                        moduleNumber: 'Module 6',
                        title: 'Inheritance & Polymorphism',
                        topics: [
                            'Inheritance & super',
                            'Method Overriding',
                            'Abstract Classes',
                            'Interfaces',
                            'Runtime Polymorphism'
                        ]
                    },
                    {
                        moduleNumber: 'Module 7',
                        title: 'Exception Handling',
                        topics: [
                            'Try, Catch & Finally',
                            'Checked vs Unchecked Exceptions',
                            'Throw & Throws',
                            'Custom Exceptions'
                        ]
                    },
                    {
                        moduleNumber: 'Module 8',
                        title: 'Collections Framework',
                        topics: [
                            'ArrayList & LinkedList',
                            'HashMap & TreeMap',
                            'HashSet & TreeSet',
                            'Iterators',
                            'Comparable & Comparator'
                        ]
                    },
                    {
                        moduleNumber: 'Module 9',
                        title: 'Modern Java & Mini Project',
                        topics: [
                            'Lambda Expressions',
                            'Streams API',
                            'Mini Project'
                        ]
                    }
                ],
                journey: JAVA_ROADMAP
            },
            {
                id: 'skillup-industry-readiness',
                title: 'Industry Readiness',
                level: 'Intermediate',
                overview: 'Bridge the gap between college and the workplace: the tools, practices and professional skills companies expect, from Git and SQL to aptitude, communication and mock interviews.',
                outcomes: [
                    'Manage code professionally with Git and GitHub',
                    'Understand how web apps and databases work, and write SQL queries',
                    'Follow industry practices: Agile, clean code, debugging and testing',
                    'Clear aptitude and reasoning rounds with confidence',
                    'Present yourself well with a strong resume, LinkedIn and interview skills'
                ],
                modules: [
                    {
                        moduleNumber: 'Module 1',
                        title: 'Git & GitHub',
                        topics: [
                            'Version Control Basics',
                            'Branching & Merging',
                            'Pull Requests & Collaboration',
                            'Building a GitHub Portfolio'
                        ]
                    },
                    {
                        moduleNumber: 'Module 2',
                        title: 'Web Fundamentals',
                        topics: [
                            'How the Web Works',
                            'HTML & CSS Basics',
                            'JavaScript Basics'
                        ]
                    },
                    {
                        moduleNumber: 'Module 3',
                        title: 'Databases & SQL',
                        topics: [
                            'Relational Database Concepts',
                            'SQL Queries',
                            'Joins & Aggregations'
                        ]
                    },
                    {
                        moduleNumber: 'Module 4',
                        title: 'Software Engineering Practices',
                        topics: [
                            'SDLC & Agile',
                            'Clean Code',
                            'Debugging & Testing Basics'
                        ]
                    },
                    {
                        moduleNumber: 'Module 5',
                        title: 'Aptitude & Reasoning',
                        topics: [
                            'Quantitative Aptitude',
                            'Logical Reasoning',
                            'Verbal Ability'
                        ]
                    },
                    {
                        moduleNumber: 'Module 6',
                        title: 'Communication & Professional Skills',
                        topics: [
                            'Resume & LinkedIn Building',
                            'Professional Email Writing',
                            'Presentations',
                            'Group Discussions'
                        ]
                    },
                    {
                        moduleNumber: 'Module 7',
                        title: 'Mock Interviews',
                        topics: [
                            'HR Interview Practice',
                            'Technical Interview Practice',
                            'Feedback & Improvement Plan'
                        ]
                    }
                ],
                journey: CAREER_ROADMAP
            }
        ]
    },
    {
        id: 'aiready',
        icon: '🤖',
        name: 'AI Ready Engineer',
        year: '3rd Year',
        banner: '/assets/images/ngi/project-images/Torii_Program_banners/AI_ready_eng.png',
        tagline: 'AI Engineering & Placement Readiness',
        description: 'Two career tracks for the final stretch: become an AI Engineer who builds real AI products, and get placement-ready with coding, competitive programming and data structures & algorithms.',
        badge: 'Career & Industry Track',
        themeColor: 'var(--ngi-tertiary)',
        accentBg: 'var(--ngi-bg-warm-offwhite)',
        courses: [
            {
                id: 'aiready-ai-engineer',
                title: 'AI Engineer',
                level: 'Intermediate to Advanced',
                prerequisites: 'Programming fundamentals (Python preferred)',
                overview: 'Go from Python to production AI: machine learning and deep learning foundations, then generative AI, LLM APIs, RAG, AI agents and deploying complete AI applications, finishing with a capstone product.',
                outcomes: [
                    'Prepare and analyse data with NumPy and Pandas',
                    'Train and evaluate machine learning models',
                    'Build with LLM APIs using effective prompt engineering',
                    'Create RAG pipelines and tool-using AI agents',
                    'Ship and deploy a complete AI application as a capstone project'
                ],
                modules: [
                    {
                        moduleNumber: 'Module 1',
                        title: 'Python for AI',
                        topics: [
                            'NumPy',
                            'Pandas',
                            'Data Visualization',
                            'Working with Datasets'
                        ]
                    },
                    {
                        moduleNumber: 'Module 2',
                        title: 'Machine Learning Foundations',
                        topics: [
                            'Supervised & Unsupervised Learning',
                            'Regression & Classification',
                            'Model Evaluation',
                            'Scikit-learn'
                        ]
                    },
                    {
                        moduleNumber: 'Module 3',
                        title: 'Deep Learning Essentials',
                        topics: [
                            'Neural Networks',
                            'Training & Optimization',
                            'CNNs & Sequence Models',
                            'PyTorch Basics'
                        ]
                    },
                    {
                        moduleNumber: 'Module 4',
                        title: 'Generative AI & LLMs',
                        topics: [
                            'How LLMs Work',
                            'Tokens & Embeddings',
                            'Prompt Engineering',
                            'Using LLM APIs (Claude & OpenAI)'
                        ]
                    },
                    {
                        moduleNumber: 'Module 5',
                        title: 'RAG & Vector Databases',
                        topics: [
                            'Embeddings & Chunking',
                            'Vector Search',
                            'Building RAG Pipelines',
                            'Evaluating Answers'
                        ]
                    },
                    {
                        moduleNumber: 'Module 6',
                        title: 'AI Agents & Tool Use',
                        topics: [
                            'Agent Loops',
                            'Tool & Function Calling',
                            'Model Context Protocol (MCP)',
                            'Multi-Step Workflows'
                        ]
                    },
                    {
                        moduleNumber: 'Module 7',
                        title: 'Building AI Applications',
                        topics: [
                            'Backend APIs with FastAPI',
                            'Frontend Integration',
                            'Streaming Responses'
                        ]
                    },
                    {
                        moduleNumber: 'Module 8',
                        title: 'Deployment & MLOps',
                        topics: [
                            'Docker',
                            'Cloud Deployment',
                            'Monitoring, Cost & Safety'
                        ]
                    },
                    {
                        moduleNumber: 'Module 9',
                        title: 'Capstone Project',
                        topics: [
                            'Problem Definition & Design',
                            'Build an End-to-End AI Product',
                            'Demo & Review'
                        ]
                    }
                ],
                journey: CAREER_ROADMAP
            },
            {
                id: 'aiready-placement-readiness',
                title: 'Placement Readiness',
                level: 'Intermediate to Advanced',
                overview: 'Get placement-ready with coding, competitive coding and data structures & algorithms: master the interview patterns, compete in regular contests and practise company-wise questions with mock interviews.',
                outcomes: [
                    'Recognise and apply the core coding-interview patterns',
                    'Solve DSA problems on trees, graphs, heaps and dynamic programming',
                    'Compete confidently in timed coding contests and upsolve afterwards',
                    'Practise company-wise questions and clear coding rounds',
                    'Perform well in mock technical interviews'
                ],
                modules: [
                    {
                        moduleNumber: 'Module 1',
                        title: 'Coding Foundations Refresher',
                        topics: [
                            'Time & Space Complexity',
                            'Choosing Your Interview Language',
                            'Problem-Solving Approach'
                        ]
                    },
                    {
                        moduleNumber: 'Module 2',
                        title: 'Arrays, Strings & Hashing',
                        topics: [
                            'Prefix Sums',
                            'Hashing Patterns',
                            'String Manipulation Problems'
                        ]
                    },
                    {
                        moduleNumber: 'Module 3',
                        title: 'Two Pointers, Sliding Window & Binary Search',
                        topics: [
                            'Two Pointers',
                            'Sliding Window',
                            'Binary Search on Answers'
                        ]
                    },
                    {
                        moduleNumber: 'Module 4',
                        title: 'Recursion, Backtracking & Bit Manipulation',
                        topics: [
                            'Recursion Patterns',
                            'Backtracking',
                            'Bit Manipulation'
                        ]
                    },
                    {
                        moduleNumber: 'Module 5',
                        title: 'Linked Lists, Stacks & Queues',
                        topics: [
                            'Linked List Problems',
                            'Monotonic Stack',
                            'Queue & Deque Problems'
                        ]
                    },
                    {
                        moduleNumber: 'Module 6',
                        title: 'Trees, BSTs & Heaps',
                        topics: [
                            'Tree Traversals',
                            'Binary Search Trees',
                            'Heaps & Priority Queues'
                        ]
                    },
                    {
                        moduleNumber: 'Module 7',
                        title: 'Graphs',
                        topics: [
                            'BFS & DFS',
                            'Shortest Paths',
                            'Topological Sort',
                            'Union-Find'
                        ]
                    },
                    {
                        moduleNumber: 'Module 8',
                        title: 'Dynamic Programming & Greedy',
                        topics: [
                            '1D & 2D Dynamic Programming',
                            'Knapsack & Subsequence Problems',
                            'Greedy Algorithms'
                        ]
                    },
                    {
                        moduleNumber: 'Module 9',
                        title: 'Competitive Coding',
                        topics: [
                            'Contest Strategy',
                            'CodeChef, LeetCode & Codeforces Contests',
                            'Upsolving'
                        ]
                    },
                    {
                        moduleNumber: 'Module 10',
                        title: 'Interview Preparation',
                        topics: [
                            'Company-Wise Questions',
                            'Mock Coding Interviews',
                            'Aptitude for Placements'
                        ]
                    }
                ],
                journey: SHARED_ROADMAP
            }
            /* ARCHIVED: the previous AI Ready courses (Full Stack + AI, Flutter + AI,
               AWS Cloud & DevOps + AI, ServiceNow). Kept for reference; the program
               now runs two tracks: AI Engineer and Placement Readiness. Restore by
               moving these back into the array (and removing this wrapper).
            ,
            {
                id: 'aiready-fullstack',
                title: 'Full Stack Development + AI Integration',
                level: 'Beginner to Advanced',
                prerequisites: 'Basic Programming Fundamentals',
                overview: 'Master HTML5, CSS3, JavaScript, React.js, Node.js, Express, MongoDB, Generative AI API integrations, and cloud deployment.',
                outcomes: [
                    'Build responsive, accessible frontend user interfaces with HTML5, CSS3, and React.js',
                    'Develop secure RESTful backend APIs with Node.js, Express.js, and JWT authentication',
                    'Model and query scalable NoSQL databases with MongoDB Atlas and Mongoose',
                    'Integrate Generative AI APIs (Gemini, OpenAI, Claude) with streaming chat capabilities',
                    'Containerize applications with Docker and deploy to Vercel and AWS cloud infrastructure',
                    'Deliver an end-to-end production-ready AI-powered SaaS full-stack capstone project'
                ],
                modules: [
                    {
                        moduleNumber: 'Module 1',
                        title: 'Web Fundamentals: HTML5 & Modern CSS',
                        topics: [
                            'HTML5 Semantic Elements, Forms & Input Validations',
                            'CSS3 Box Model, Flexbox & CSS Grid Layouts',
                            'Responsive Web Design: Media Queries & Mobile-First Design',
                            'Mini-Project: Responsive Developer Portfolio Landing Page'
                        ]
                    },
                    {
                        moduleNumber: 'Module 2',
                        title: 'JavaScript Mastery & Async Programming',
                        topics: [
                            'JavaScript Core: Variables, Data Types, Operators, Control Flow & Loops',
                            'Functions, Arrow Functions & Array/Object Methods',
                            'DOM Manipulation, Events, Browser Storage & Debugging',
                            'Scope, Hoisting & Closures',
                            'Async JavaScript: Callbacks, Promises, Async/Await & Error Handling',
                            'Modern ES6+ Features, Modules & JSON',
                            'Consuming REST APIs with Fetch API, Axios & NPM Basics'
                        ]
                    },
                    {
                        moduleNumber: 'Module 3',
                        title: 'Frontend with React',
                        topics: [
                            'React Basics & JSX',
                            'Components, Props & State',
                            'React Hooks: useState & useEffect',
                            'Forms Handling & Client-Side Routing',
                            'REST API Integration in React',
                            'Styling Approaches in React'
                        ]
                    },
                    {
                        moduleNumber: 'Module 4',
                        title: 'Backend with Node & Express',
                        topics: [
                            'Node.js Architecture & Runtime',
                            'Express.js Framework Fundamentals',
                            'Routing & Middleware',
                            'Building REST APIs & CRUD Operations',
                            'JWT Authentication Basics',
                            'API Testing with Postman'
                        ]
                    },
                    {
                        moduleNumber: 'Module 5',
                        title: 'MongoDB & Full MERN Stack',
                        topics: [
                            'MongoDB Basics & Documents',
                            'Mongoose Schemas & Models',
                            'Database Integration',
                            'Full MERN Stack Flow',
                            'Authentication Flow',
                            'Deployment Basics'
                        ]
                    },
                    {
                        moduleNumber: 'Module 6',
                        title: 'Authentication, Authorization & Security',
                        topics: [
                            'Password Hashing & Salt Generation with bcrypt',
                            'JSON Web Tokens (JWT): Authentication & Token Verification',
                            'Role-Based Access Control (RBAC): Admin vs User Routes',
                            'Web Security: CORS'
                        ]
                    },
                    {
                        moduleNumber: 'Module 7',
                        title: 'AI API Integration & Generative AI Features',
                        topics: [
                            'Generative AI APIs: Google Gemini, OpenAI & Anthropic Claude',
                            'Connecting Backend APIs to LLMs using SDKs & Axios',
                            'Streaming Real-Time AI Responses with Server-Sent Events',
                            'Building an AI Chatbot UI with Message History',
                            'API Key Security, Rate Limiting & Prompt Engineering'
                        ]
                    },
                    {
                        moduleNumber: 'Module 8',
                        title: 'Cloud Deployment, DevOps & Production Capstone',
                        topics: [
                            'Environment Configurations & Production Secrets (.env)',
                            'Cloud Deployment: Frontend on Vercel & Backend on AWS / Render',
                            'Automated CI/CD Workflows with GitHub Actions',
                            'Full-Stack Capstone Project: AI-Powered SaaS Web Application'
                        ]
                    }
                ]
            },
            {
                id: 'aiready-flutter',
                title: 'Google Flutter + AI Integration',
                level: 'Beginner to Advanced',
                prerequisites: 'Basic Programming Fundamentals',
                overview: 'Build cross-platform mobile apps from Dart basics to Firebase backends, AI Chatbots, and Play Store / App Store publishing.',
                outcomes: [
                    'Build complete Android & iOS apps from a single codebase with Flutter',
                    'Master Material Design UI, theming, and state management with Provider',
                    'Integrate live REST APIs, Firebase Auth & Cloud Storage',
                    'Integrate Generative AI APIs (Gemini, Claude) and build AI Chatbots',
                    'Generate signed builds and publish to Google Play Store & Apple App Store',
                    'Master prompt engineering and structured AI outputs with Claude AI'
                ],
                modules: [
                    {
                        moduleNumber: 'Module 1',
                        title: 'Introduction to Dart Programming',
                        topics: [
                            'Basics of Dart: Variables, Data Types, Operators & Keywords',
                            'Control Flow: if / else if / else, switch-case statements',
                            'Loops & Control Statements: for, while, do-while, break, continue',
                            'Functions, Methods, Optional Parameters & Lambda Expressions',
                            'Collections Framework: List, Set, Map & Collection Methods'
                        ]
                    },
                    {
                        moduleNumber: 'Module 2',
                        title: 'Object-Oriented Programming in Dart',
                        topics: [
                            'Classes, objects, constructors & named parameters',
                            'Inheritance, encapsulation, polymorphism & abstract classes',
                            'Static variables, methods & factory constructors',
                            'Enums, mixins & generic types'
                        ]
                    },
                    {
                        moduleNumber: 'Module 3',
                        title: 'Introduction to the Flutter Framework',
                        topics: [
                            'Flutter SDK installation, CLI setup & emulator config',
                            'Flutter project creation & folder structure walkthrough',
                            'Widget Tree concepts: Stateless vs Stateful Widgets',
                            'Core Layout Widgets: Container, Row, Column, Stack, ListView'
                        ]
                    },
                    {
                        moduleNumber: 'Module 4',
                        title: 'Material Design, Navigation & State Management',
                        topics: [
                            'Material Design: Scaffold, AppBar, Bottom Navigation Bar',
                            'UI Components: Buttons, Forms, Input Fields, Dialogs, Bottom Sheets',
                            'Theming & Styling: Colors, typography, dark/light mode',
                            'State Management: setState fundamentals & Provider architecture'
                        ]
                    },
                    {
                        moduleNumber: 'Module 5',
                        title: 'REST API Integration & Firebase Services',
                        topics: [
                            'HTTP package, REST API calls & JSON model serialization',
                            'Error handling, network timeouts & async loading states',
                            'Firebase Setup: Authentication (Email/Password & Google Sign-In)',
                            'Firebase Cloud Storage: File uploads & cloud image rendering'
                        ]
                    },
                    {
                        moduleNumber: 'Module 6',
                        title: 'AI API Integration & AI Chatbot',
                        topics: [
                            'Connecting OpenAI & Google Gemini APIs using http/dio',
                            'Streaming AI responses for real-time token output',
                            'AI Chatbot UI: Message bubbles, typing indicators, chat history',
                            'State management for chat sessions with Provider',
                            'Voice AI: Speech-to-Text & Text-to-Speech integration'
                        ]
                    },
                    {
                        moduleNumber: 'Module 7',
                        title: 'App Deployment & Publishing',
                        topics: [
                            'Generating signed Android APK & Android App Bundle (AAB)',
                            'Keystore generation & release build configuration',
                            'Publishing to Google Play Store: Store listing & release tracks',
                            'Apple App Store preparation: Provisioning profiles & TestFlight',
                            'App versioning, OTA updates & staged rollouts'
                        ]
                    },
                    {
                        moduleNumber: 'Module 8',
                        title: 'Claude AI Training & Prompt Mastery',
                        topics: [
                            'Introduction to Claude & Anthropic API models',
                            'Setting up API keys, authentication & claude.ai interface',
                            'Claude API request/response architecture',
                            'Prompt Engineering: System prompts, role prompting, few-shot examples',
                            'Requesting structured JSON outputs & streamed responses',
                            'Practical use cases: Summarization, data extraction, coding help',
                            'Responsible AI: Safety guidelines, content moderation & cost control'
                        ]
                    }
                ]
            },
            {
                id: 'aiready-cloud-devops',
                title: 'AWS Cloud and Devops + AI Integration',
                level: 'Intermediate to Advanced',
                prerequisites: 'Basic Computer Networking & Operating System Fundamentals',
                overview: 'Master AWS cloud architecture, Linux, Docker, Kubernetes, Terraform CI/CD, and Amazon Bedrock GenAI with capstone project.',
                outcomes: [
                    'Master computer networking fundamentals, TCP/IP, VPC subnetting, and Linux Bash automation',
                    'Architect scalable AWS cloud infrastructure (EC2, S3, RDS, VPC, IAM, Serverless Lambda)',
                    'Containerize applications with Docker and orchestrate microservices using Kubernetes & Amazon EKS',
                    'Automate infrastructure as code with Terraform and build CI/CD pipelines with GitHub Actions / Jenkins',
                    'Integrate GenAI on AWS using Amazon Bedrock, Knowledge Bases for RAG, AgentCore, and Amazon Q Developer',
                    'Build a production 3-tier capstone application with CI/CD and prepare for AWS Certifications (CLF-C02, AIF-C01)'
                ],
                modules: [
                    {
                        moduleNumber: 'Module 1',
                        title: 'Networking Essentials',
                        topics: [
                            'OSI 7-Layer & TCP/IP Network Models, Ports & Protocols',
                            'IPv4 / IPv6 Addressing, Subnetting & CIDR Notation',
                            'Routing, Switching, DNS & DHCP Name Resolution',
                            'Network Security: Firewalls, VPNs, NAT Gateways & Proxies',
                            'Hands-on Lab: Subnet Design Exercise & Wireshark Packet Capture'
                        ]
                    },
                    {
                        moduleNumber: 'Module 2',
                        title: 'Linux Fundamentals & Shell Scripting',
                        topics: [
                            'Linux Architecture & Major Distributions (Amazon Linux, Ubuntu)',
                            'Filesystem Hierarchy, Users, Groups & Sudo Permissions',
                            'Package Management (yum/dnf, apt) & Systemd Service Controls',
                            'Bash Scripting: Variables, Loops, Conditionals & Functions',
                            'Remote Access (SSH Key-Auth), Cron Jobs & Journald System Logs',
                            'Hands-on Lab: Provision, Harden & Automate an EC2 Linux Server'
                        ]
                    },
                    {
                        moduleNumber: 'Module 3',
                        title: 'AWS Cloud Core Services',
                        topics: [
                            'AWS Global Infrastructure: Regions, Availability Zones & Edge Locations',
                            'Identity & Access Management (IAM): Users, Roles, Policies & MFA',
                            'Virtual Private Cloud (VPC): Subnets, Route Tables, NAT & Security Groups',
                            'Compute: Amazon EC2 Instances, AMIs, Auto Scaling & Elastic Load Balancing',
                            'Storage & Databases: S3 Lifecycle Policies, EFS, RDS & DynamoDB',
                            'Observability & Serverless: CloudWatch, CloudTrail, AWS Lambda & API Gateway',
                            'Cloud Security: Security Hub, GuardDuty, WAF & Well-Architected Framework',
                            'Mini-Project: Deploy a Highly Available 3-Tier Web App on AWS'
                        ]
                    },
                    {
                        moduleNumber: 'Module 4',
                        title: 'DevOps',
                        topics: [
                            'DevOps Culture, Branching Strategies & Git / GitHub Workflows',
                            'Automated CI/CD Pipelines with Jenkins, AWS CodePipeline & CodeBuild',
                            'Docker: Containerization, Multi-Stage Dockerfiles & Docker Compose',
                            'Kubernetes & Amazon EKS: Pods, Deployments, Services & Helm Charts',
                            'Infrastructure as Code (IaC) with Terraform & CloudFormation',
                            'Configuration Management with Ansible & DevSecOps Security Scanning',
                            'Hands-on Project: End-to-End CI/CD Pipeline Deploying App to EKS'
                        ]
                    },
                    // {
                    //     moduleNumber: 'Module 5',
                    //     title: 'AI on AWS (GenAI & MLOps)',
                    //     duration: '18 Hours',
                    //     topics: [
                    //         'AWS AI/ML Ecosystem & Foundation Models Overview',
                    //         'Amazon Bedrock: Unified Claude, Llama & Nova Model Access',
                    //         'Knowledge Bases for Retrieval-Augmented Generation (RAG)',
                    //         'Bedrock AgentCore: Autonomous Multi-Tool AI Agents',
                    //         'Amazon Q Developer: AI Pair-Programming (/dev, /transform, /test)',
                    //         'Amazon SageMaker Fundamentals & Responsible AI Guardrails',
                    //         'Hands-on Lab: Build a RAG Chatbot with Bedrock Knowledge Bases'
                    //     ]
                    // },
                    {
                        moduleNumber: 'Module 5',
                        title: 'Capstone Project & AWS Certification Prep',
                        topics: [
                            'Capstone Project: 3-Tier App with Full CI/CD, EKS & Bedrock AI Integration',
                            'Live Project Demonstration, Architecture Review & Defense',
                            'AWS Certified Cloud Practitioner (CLF-C02) Prep & Mock Questions',
                            'AWS Certified AI Practitioner (AIF-C01) & Solutions Architect Roadmap',
                            'Final Practical Assessment & Technical Interview Prep'
                        ]
                    }
                ]
            },
            {
                id: 'aiready-servicenow',
                title: 'ServiceNow Platform Engineering',
                level: 'Intermediate to Advanced',
                prerequisites: 'JavaScript Fundamentals & Relational Data Basics',
                overview: 'Master ServiceNow administration, GlideRecord scripting, Flow Designer, IntegrationHub, Now Assist AI, and CSA / CAD certification prep.',
                outcomes: [
                    'Configure ServiceNow tables, forms, lists, UI policies, and business rules',
                    'Implement Access Control Lists (ACLs), Security Rules, and delegated administration',
                    'Develop server-side & client-side scripts using GlideRecord, GlideAjax, and Script Includes',
                    'Automate enterprise workflows with Flow Designer and build integrations via IntegrationHub',
                    'Integrate Now Assist generative AI skills, predictive intelligence, and AI Agents',
                    'Prepare for Certified System Administrator (CSA) & Certified Application Developer (CAD) exams'
                ],
                modules: [
                    {
                        moduleNumber: 'Module 1',
                        title: 'Platform Orientation & Core Concepts',
                        duration: 'CSA Track',
                        topics: [
                            'Now Platform Architecture, Instance Model & PDI Setup',
                            'Platform Navigation: UI16, Lists, Filters, Forms & Related Lists',
                            'Tables & Data Model: Fields, Field Types, Dictionary & References'
                        ]
                    },
                    {
                        moduleNumber: 'Module 2',
                        title: 'Users, Groups, Roles & Security Basics',
                        duration: 'CSA Track',
                        topics: [
                            'Users, Groups, Roles & Company/Department Records',
                            'Introduction to Access Control Lists (ACLs)',
                            'Delegated Administration & Role Hierarchy'
                        ]
                    },
                    {
                        moduleNumber: 'Module 3',
                        title: 'Forms, Lists & Client-Side Configuration',
                        duration: 'CSA Track',
                        topics: [
                            'Form & List Layout Customization & List Control',
                            'UI Policies vs Client Scripts Best Practices',
                            'Business Rules (Before, After, Async, Display)'
                        ]
                    },
                    {
                        moduleNumber: 'Module 4',
                        title: 'Notifications, SLAs & Data Management',
                        duration: 'CSA Track',
                        topics: [
                            'Email Notifications, Templates & SLA / OLA Configuration',
                            'Update Sets: Creation, Capturing & Instance Migration',
                            'Import Sets & Transform Maps: Coalescing & Field Mapping'
                        ]
                    },
                    {
                        moduleNumber: 'Module 5',
                        title: 'ITSM Core Applications & CMDB',
                        duration: 'CSA Track',
                        topics: [
                            'Incident Management Lifecycle, States & Assignment',
                            'Problem & Change Management (CAB & Risk Assessment)',
                            'Service Catalog, Catalog Items, Variables & Record Producers',
                            'Configuration Management Database (CMDB) & Discovery Overview'
                        ]
                    },
                    {
                        moduleNumber: 'Module 6',
                        title: 'Advanced Administration & Security',
                        duration: 'CSA Track',
                        topics: [
                            'Access Control Lists (ACL) Deep-Dive: Roles, Conditions & Scripting',
                            'Data Policies, System Properties & Scheduled Jobs',
                            'System Logs, Troubleshooting & Script Debugger Basics'
                        ]
                    },
                    {
                        moduleNumber: 'Module 7',
                        title: 'Reporting, Dashboards & AI Administration',
                        duration: 'CSA Track',
                        topics: [
                            'Reports, Dashboards, Gauges & Performance Analytics',
                            'Predictive Intelligence: ML-Based Auto-Categorization & Assignment',
                            'Now Assist AI Architecture & GenAI Platform Overview'
                        ]
                    },
                    {
                        moduleNumber: 'Module 8',
                        title: 'CSA Exam Prep & Certification Checkpoint',
                        duration: 'CSA Track',
                        topics: [
                            'Full CSA Domain Review: Interface, UI, Users & Security',
                            'Automated Test Framework (ATF) Introduction',
                            'Timed Full-Length Mock Exams & Gap Analysis',
                            'Checkpoint: Certified System Administrator (CSA) Prep'
                        ]
                    },
                    {
                        moduleNumber: 'Module 9',
                        title: 'Scripting Foundations (Server & Client)',
                        duration: 'CAD Track',
                        topics: [
                            'JavaScript Refresher for ServiceNow (ES5 / ES6 Focus)',
                            'Server-Side: GlideRecord, GlideAggregate & Script Includes',
                            'Client-Side: GlideForm (g_form), GlideUser (g_user) & GlideAjax',
                            'Debugging: Background Scripts & gs.info Best Practices'
                        ]
                    },
                    {
                        moduleNumber: 'Module 10',
                        title: 'Scoped Application Development',
                        duration: 'CAD Track',
                        topics: [
                            'ServiceNow Studio IDE & Scoped Application Architecture',
                            'Custom Tables, Application Menus & Cross-Scope Access',
                            'Scoped Business Rules, Script Includes & Client Scripts'
                        ]
                    },
                    {
                        moduleNumber: 'Module 11',
                        title: 'Custom UI & Access Control',
                        duration: 'CAD Track',
                        topics: [
                            'UI Actions, UI Pages & UI Macros Customization',
                            'Scoped Access Control Lists (ACLs) & Custom Role Design'
                        ]
                    },
                    {
                        moduleNumber: 'Module 12',
                        title: 'Flow Designer & Process Automation',
                        duration: 'CAD Track',
                        topics: [
                            'Flow Designer: Triggers, Actions, Flows vs Subflows',
                            'Advanced Flow Automation: Approvals, Error Handling & Custom Actions'
                        ]
                    },
                    {
                        moduleNumber: 'Module 13',
                        title: 'IntegrationHub & Web Services',
                        duration: 'CAD Track',
                        topics: [
                            'Scripted REST APIs, Inbound REST Messages & SOAP Basics',
                            'IntegrationHub Spokes, Connections & Credential Aliases',
                            'Building Custom IntegrationHub Actions & Data Pipelines'
                        ]
                    },
                    {
                        moduleNumber: 'Module 14',
                        title: 'AI Agents & Generative AI Development',
                        duration: 'CAD Track',
                        topics: [
                            'Now Assist: GenAI Controller, LLM Connections & Now Assist Skills',
                            'Embedding Generative AI Summarization into Custom Scoped Apps',
                            'AI Agents on Now Platform: AI Agent Studio & Multi-Agent Orchestration',
                            'Responsible AI: Data Governance, PII Guardrails & Security Policies'
                        ]
                    },
                    {
                        moduleNumber: 'Module 15',
                        title: 'Testing, Capstone & CAD Exam Prep',
                        duration: 'CAD Track',
                        topics: [
                            'Automated Test Framework (ATF) Test Suites for Scoped Apps',
                            'Performance Optimization & GlideRecord Anti-Patterns Review',
                            'Capstone Project: Custom Scoped App with Flow Automation & Now Assist AI',
                            'Full CAD Domain Review, Mock Exams & Exam Checkpoint'
                        ]
                    }
                ]
            }
            */
        ]
    },
    // Owl Coder and Moon Coder are not offered right now: `visible: false` keeps
    // them off the site, while the catalogue still copies them into the admin
    // (Admin → Website → Programs We Offer), where one switch shows them again.
    {
        id: 'owlcoder',
        visible: false,
        icon: '🦉',
        name: 'Owl Coder',
        year: 'Exclusive For 2028 Passouts',
        banner: '/assets/images/ngi/project-images/Torii_Program_banners/Owlcoder.png',
        tagline: 'Elite Competitive Programming & Advanced DSA',
        description: 'An exclusive program for coding champions focusing on advanced algorithms, competitive programming, and high-package placement preparation.',
        badge: 'Elite Competitive Track',
        themeColor: 'var(--ngi-primary)',
        accentBg: 'var(--ngi-bg-coral-tint)',
        courses: [
            {
                id: 'owl-adv-dsa',
                title: 'Advanced Competitive Programming & DSA Mastery',
                level: '',
                prerequisites: 'Strong DSA & Coding Foundations',
                overview: 'Intensive 21-module advanced roadmap covering complexity analysis, advanced data structures, Graph algorithms, DP patterns, Segment Trees, and competitive number theory.',
                outcomes: [
                    'Master Big-O, Big-Theta, and Big-Omega asymptotic complexity analysis',
                    'Implement advanced Sorting, Searching on Answer, and Kadane / Prefix Sum patterns',
                    'Solve Hard-tier Recursion, Backtracking (N-Queens, Sudoku), and Monotonic Stacks',
                    'Master complete Tree and Graph algorithms (Shortest Paths, MST, DSU, Bridges)',
                    'Master Dynamic Programming patterns (1D, 2D Grid, Knapsack, Bitmask, Digit DP)',
                    'Implement Segment Trees, Fenwick Trees, String Algorithms (KMP, Z-Algorithm), and Number Theory'
                ],
                modules: [
                    {
                        moduleNumber: 'Module 1',
                        title: 'Complexity Analysis',
                        duration: 'Core',
                        topics: [
                            'Big-O, Big-Theta & Big-Omega Asymptotic Analysis (Detailed)',
                            'Recurrence Relations & Master Theorem'
                        ]
                    },
                    {
                        moduleNumber: 'Module 2',
                        title: 'Sorting (Advanced)',
                        duration: 'Core',
                        topics: [
                            'Merge Sort Implementation & Inversion Count',
                            'Quick Sort (Lomuto & Hoare Partitioning)',
                            'Heap Sort & Priority Queue Sorting'
                        ]
                    },
                    {
                        moduleNumber: 'Module 3',
                        title: 'Arrays (Advanced)',
                        duration: 'Core',
                        topics: [
                            'Array Rearrangement & Rotation Techniques',
                            'Kadane\'s Algorithm for Maximum Subarray Sum',
                            'Prefix Sum & 2D Difference Array Optimization'
                        ]
                    },
                    {
                        moduleNumber: 'Module 4',
                        title: 'Searching (Advanced)',
                        duration: 'Core',
                        topics: [
                            'Binary Search on Answer Space (Predicate Functions)',
                            'Binary Search on Rotated & Modified Arrays'
                        ]
                    },
                    {
                        moduleNumber: 'Module 5',
                        title: 'Strings (Advanced)',
                        duration: 'Core',
                        topics: [
                            'Advanced String Manipulation & Substring Problems',
                            'String Polynomial Rolling Hashing Basics'
                        ]
                    },
                    {
                        moduleNumber: 'Module 6',
                        title: 'Linked List (Advanced)',
                        duration: 'Core',
                        topics: [
                            'Singly, Doubly & Circular Linked List Operations',
                            'Floyd\'s Cycle Detection, K-Group Reversal & Multi-Way Merge'
                        ]
                    },
                    {
                        moduleNumber: 'Module 7',
                        title: 'Recursion & Backtracking (Advanced)',
                        duration: 'Core',
                        topics: [
                            'Advanced Recursion State Trees & Call Stack Memory',
                            'N-Queens, Sudoku Solver & Complex Matrix Backtracking',
                            'Full Permutations, Combinations & Subsets Generation'
                        ]
                    },
                    {
                        moduleNumber: 'Module 8',
                        title: 'Bit Manipulation',
                        duration: 'Core',
                        topics: [
                            'Bit Manipulation Full Pattern Set & Bitmasks',
                            'Fast Exponentiation & Bitwise Subsets Generation'
                        ]
                    },
                    {
                        moduleNumber: 'Module 9',
                        title: 'Stack & Queue',
                        duration: 'Core',
                        topics: [
                            'Stack Advanced Applications & Expression Evaluation',
                            'Queue, Deque & Circular Queue Architecture',
                            'Monotonic Stack & Monotonic Queue Patterns'
                        ]
                    },
                    {
                        moduleNumber: 'Module 10',
                        title: 'Two Pointer & Sliding Window',
                        duration: 'Core',
                        topics: [
                            'Two Pointer Advanced Problems (Opposite Ends & Meet in Middle)',
                            'Sliding Window Dynamic Subarray & Substring Patterns'
                        ]
                    },
                    {
                        moduleNumber: 'Module 11',
                        title: 'Hashing',
                        duration: 'Core',
                        topics: [
                            'Advanced Frequency Counting & Custom Hash Functions',
                            'Target Pair & Subarray Sum Hashing Optimization'
                        ]
                    },
                    {
                        moduleNumber: 'Module 12',
                        title: 'Heaps (Advanced)',
                        duration: 'Core',
                        topics: [
                            'Min-Heap & Max-Heap Custom Comparators',
                            'Priority Queue Advanced K-Way Merge & Median Maintenance'
                        ]
                    },
                    {
                        moduleNumber: 'Module 13',
                        title: 'Greedy Algorithms',
                        duration: 'Core',
                        topics: [
                            'Greedy Choice Property Proofs & Full Pattern Set',
                            'Interval Scheduling, Huffman Coding & Gas Station Problems'
                        ]
                    },
                    {
                        moduleNumber: 'Module 14',
                        title: 'Divide & Conquer',
                        duration: 'Core',
                        topics: [
                            'Divide and Conquer Algorithmic Paradigm',
                            'Closest Pair of Points & Matrix Multiplication'
                        ]
                    },
                    {
                        moduleNumber: 'Module 15',
                        title: 'Trees (Complete)',
                        duration: 'Core',
                        topics: [
                            'Binary Trees & Binary Search Trees (BST) Full Concepts',
                            'Recursive & Iterative Tree Traversals',
                            'Diameter, Lowest Common Ancestor (LCA) & Tree Views',
                            'Tree Serialization, Deserialization & Construction'
                        ]
                    },
                    {
                        moduleNumber: 'Module 16',
                        title: 'Tries',
                        duration: 'Core',
                        topics: [
                            'Trie Construction, Insertion & Prefix Search',
                            'Trie Advanced Applications (Auto-complete & Maximum XOR Pair)'
                        ]
                    },
                    {
                        moduleNumber: 'Module 17',
                        title: 'Graphs (Complete)',
                        duration: 'Core',
                        topics: [
                            'Graph Representations (Adjacency Matrix & List)',
                            'Advanced BFS & DFS Traversals & Cycle Detection',
                            'Shortest Path: Dijkstra, Bellman-Ford & Floyd-Warshall',
                            'Minimum Spanning Trees: Prim\'s & Kruskal\'s Algorithms',
                            'Topological Sorting & Disjoint Set Union (DSU / Union-Find)',
                            'Strongly Connected Components (SCC), Bridges & Articulation Points'
                        ]
                    },
                    {
                        moduleNumber: 'Module 18',
                        title: 'Dynamic Programming (Complete)',
                        duration: 'Core',
                        topics: [
                            'DP 1D Patterns & Transition States',
                            'DP 2D & Matrix Grid Patterns',
                            'Knapsack Patterns (0/1, Unbounded, Fractional)',
                            'String DP: Longest Common Subsequence (LCS), Edit Distance, Palindromes',
                            'Advanced DP: Bitmask DP, Digit DP & Tree DP'
                        ]
                    },
                    {
                        moduleNumber: 'Module 19',
                        title: 'Segment Tree & Fenwick Tree',
                        duration: 'CP Track',
                        topics: [
                            'Segment Tree Construction, Point Updates & Range Queries',
                            'Fenwick Tree (Binary Indexed Tree / BIT) Operations'
                        ]
                    },
                    {
                        moduleNumber: 'Module 20',
                        title: 'String Algorithms',
                        duration: 'CP Track',
                        topics: [
                            'Knuth-Morris-Pratt (KMP) Pattern Matching',
                            'Z-Algorithm for Pattern Searching',
                            'Rabin-Karp Rolling Hash Algorithm',
                            'Manacher\'s Algorithm for Longest Palindromic Substring'
                        ]
                    },
                    {
                        moduleNumber: 'Module 21',
                        title: 'Number Theory',
                        duration: 'CP Track',
                        topics: [
                            'Greatest Common Divisor (GCD) & Extended Euclidean Algorithm',
                            'Sieve of Eratosthenes & Prime Factorization',
                            'Modular Arithmetic, Modular Inverse & Fermat\'s Little Theorem'
                        ]
                    }
                ]
            }
        ]
    },
    {
        id: 'mooncoder',
        visible: false,
        icon: '🌙',
        name: 'Moon Coder',
        year: 'Exclusive For 2029 Passouts',
        banner: '/assets/images/ngi/project-images/Torii_Program_banners/Moon_coder.png',
        tagline: 'Core Problem Solving & DSA Readiness',
        description: 'Comprehensive 14-module core problem-solving curriculum taking learners from Arrays and Strings through Linear Data Structures, Two Pointers, and Backtracking — with weekly contest upsolving.',
        badge: 'Master Problem Solving Track',
        themeColor: 'var(--ngi-secondary)',
        accentBg: 'var(--ngi-bg-warm-tint)',
        // Intake ran 2026-10-24 → 2026-10-26 for the SkillUp Coder shortlist and is
        // now closed — the card carries the red badge and loses its Register CTA.
        // Flip back to `registrationsOpen: true` to reopen, together with the
        // matching `open` flag in lib/registration-schema.js, which is what the
        // form and the API actually enforce. `registrationKey` is the
        // REGISTRATION_PROGRAMS key the form opens on.
        registrationsClosed: true,
        registrationKey: 'mooncoder',
        courses: [
            {
                id: 'moon-dsa-mastery',
                title: 'Core Problem Solving & DSA Readiness',
                level: '',
                prerequisites: 'Beginner Friendly — Designed for BTech Coursework Pace',
                overview: 'Sequential 14-module coverage from Arrays and Strings through Math, Sorting, Searching, Hashing, Linked Lists, Stacks, Queues, Two Pointers, and Backtracking — paired with weekly contest upsolving on CodeChef and LeetCode.',
                // The program's specialty — rendered as the highlighted "Contest Upsolving" tab.
                contest: MOON_CONTEST,
                outcomes: [
                    'Compete every week on CodeChef and LeetCode, then upsolve what you missed',
                    'Solve standard problems in Arrays, Strings, Math, Sorting, and Searching',
                    'Implement core data structures: HashMaps, Linked Lists, Stacks, and Queues',
                    'Apply algorithmic patterns: Two Pointers, Sliding Window, Prefix Sum, and Backtracking',
                    'Build strong problem-solving foundations ready for competitive coding'
                ],
                modules: [
                    {
                        moduleNumber: 'Module 1',
                        title: 'Arrays',
                        duration: 'Core',
                        topics: [
                            '1D Arrays & Memory Layout',
                            '2D Arrays & Matrix Traversals',
                            'Basic Array Manipulations & Problem Solving'
                        ]
                    },
                    {
                        moduleNumber: 'Module 2',
                        title: 'Strings',
                        duration: 'Core',
                        topics: [
                            'String Basics & Memory Representation',
                            'String Manipulation Problems',
                            'Palindrome Checking & Pattern Matching'
                        ]
                    },
                    {
                        moduleNumber: 'Module 3',
                        title: 'Math & Number Problems',
                        duration: 'Core',
                        topics: [
                            'Number Theory & Digit Extraction Problems',
                            'Basic Math: GCD, LCM, Series & Prime Numbers'
                        ]
                    },
                    {
                        moduleNumber: 'Module 4',
                        title: 'Time & Space Complexity',
                        duration: 'Core',
                        topics: [
                            'Big-O Notation Fundamentals',
                            'Analyzing Loops, Nested Loops & Space Constraints'
                        ]
                    },
                    {
                        moduleNumber: 'Module 5',
                        title: 'Recursion',
                        duration: 'Core',
                        topics: [
                            'Recursion Fundamentals & Call Stack Memory',
                            'Array & String Recursion Problems',
                            'Introduction to Basic Backtracking'
                        ]
                    },
                    {
                        moduleNumber: 'Module 6',
                        title: 'Bit Manipulation (Basic)',
                        duration: 'Core',
                        topics: [
                            'Bitwise Operators (&, |, ^, ~, <<, >>)',
                            'Bitwise Masking & Problem Solving Basics'
                        ]
                    },
                    {
                        moduleNumber: 'Module 7',
                        title: 'Sorting',
                        duration: 'Core',
                        topics: [
                            'Bubble Sort Algorithm',
                            'Selection Sort Algorithm',
                            'Insertion Sort Algorithm'
                        ]
                    },
                    {
                        moduleNumber: 'Module 8',
                        title: 'Searching',
                        duration: 'Core',
                        topics: [
                            'Linear Search Implementation',
                            'Binary Search Fundamentals & Iterative / Recursive Logic'
                        ]
                    },
                    {
                        moduleNumber: 'Module 9',
                        title: 'Hashing',
                        duration: 'Core',
                        topics: [
                            'HashMap & HashSet Architecture',
                            'Frequency Counting & Fast Lookup Problems'
                        ]
                    },
                    {
                        moduleNumber: 'Module 10',
                        title: 'Linked List',
                        duration: 'Core',
                        topics: [
                            'Singly Linked List (Creation, Insertion, Deletion)',
                            'Doubly Linked List Implementation',
                            'Core Problems: Traversal, Reversal & Cycle Detection'
                        ]
                    },
                    {
                        moduleNumber: 'Module 11',
                        title: 'Stack',
                        duration: 'Core',
                        topics: [
                            'Stack Concepts & Array/Linked List Implementation',
                            'Basic Applications (Balanced Parentheses & Evaluation)'
                        ]
                    },
                    {
                        moduleNumber: 'Module 12',
                        title: 'Queue',
                        duration: 'Core',
                        topics: [
                            'Queue Concept & Implementation',
                            'Circular Queue & Deque Basics'
                        ]
                    },
                    {
                        moduleNumber: 'Module 13',
                        title: 'Two Pointer & Sliding Window',
                        duration: 'Core',
                        topics: [
                            'Two Pointer Technique (Opposite Ends & Same Direction)',
                            'Sliding Window Technique (Fixed & Dynamic Window)',
                            'Prefix Sum Basics & Subarray Problems'
                        ]
                    },
                    {
                        moduleNumber: 'Module 14',
                        title: 'Backtracking',
                        duration: 'Core',
                        topics: [
                            'Subsets & Permutations Generation',
                            'Basic Grid & Matrix Path Backtracking'
                        ]
                    }
                ]
            }
        ]
    }
];

export default programsData;

// Syllabi that are not inside any programme. The catalogue copies these into
// the admin as hidden courses (see lib/catalog-view.js). NGI has none.
export const UNLISTED_COURSES = [];
