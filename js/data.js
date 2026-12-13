// Static data: exercise library, stretches, routine templates and the animal ladder.

// equip: barbell | dumbbell | cable | machine | bodyweight | kettlebell | band
// region: upper | lower | core (decides +5 lb vs +10 lb progression)
// perHand: logged weight is for one hand and two are lifted, so the animal total counts it twice
// bw: bodyweight move, never counted in the animal total
const E = (name, equip, region, extra = {}) => ({
  id: slug(name), name, equip, region,
  perHand: !!extra.perHand, bw: !!extra.bw,
  aliases: extra.aliases || [],
});

export function slug(s) {
  return String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export const EXERCISES = [
  // Chest / push
  E('Barbell Bench Press', 'barbell', 'upper', { aliases: ['bench press', 'flat bench press', 'flat barbell bench press', 'flat or low-incline barbell bench press', 'bb bench'] }),
  E('Incline Barbell Bench Press', 'barbell', 'upper', { aliases: ['incline bench press', 'low-incline barbell bench press'] }),
  E('Close-Grip Bench Press', 'barbell', 'upper'),
  E('Dumbbell Bench Press', 'dumbbell', 'upper', { perHand: true, aliases: ['db bench press', 'flat dumbbell press'] }),
  E('Low-Incline Dumbbell Press', 'dumbbell', 'upper', { perHand: true, aliases: ['incline dumbbell press', 'incline db press', 'low incline db press'] }),
  E('Machine Chest Press', 'machine', 'upper', { aliases: ['chest press'] }),
  E('Seated Cable Chest Fly', 'cable', 'upper', { aliases: ['cable fly', 'cable chest fly', 'cable crossover'] }),
  E('Pec Deck', 'machine', 'upper', { aliases: ['machine fly', 'pec deck fly'] }),
  E('Dumbbell Fly', 'dumbbell', 'upper', { perHand: true }),
  E('Push-Up', 'bodyweight', 'upper', { bw: true, aliases: ['push up', 'pushups', 'push-ups'] }),
  E('Dips', 'bodyweight', 'upper', { bw: true, aliases: ['dip', 'chest dips', 'triceps dips'] }),
  // Shoulders
  E('Barbell Overhead Press', 'barbell', 'upper', { aliases: ['overhead press', 'ohp', 'military press', 'standing press'] }),
  E('Dumbbell Overhead Press', 'dumbbell', 'upper', { perHand: true, aliases: ['db overhead press', 'dumbbell shoulder press', 'seated dumbbell press', 'db shoulder press'] }),
  E('Arnold Press', 'dumbbell', 'upper', { perHand: true }),
  E('Dumbbell Lateral Raise', 'dumbbell', 'upper', { perHand: true, aliases: ['lateral raise', 'side raise', 'lateral raises'] }),
  E('Incline Bench Lateral Raise', 'dumbbell', 'upper', { aliases: ['incline lateral raise', 'lean-in lateral raise'] }),
  E('Machine Lateral Raise', 'machine', 'upper'),
  E('Cable Lateral Raise', 'cable', 'upper'),
  E('Face Pull', 'cable', 'upper', { aliases: ['face pulls'] }),
  E('Rear Delt Fly', 'dumbbell', 'upper', { aliases: ['rear delt flye', 'rear delt flyes', 'reverse fly', 'rear delts'] }),
  E('Reverse Pec Deck', 'machine', 'upper'),
  // Arms
  E('Triceps Cable Pushdown', 'cable', 'upper', { aliases: ['triceps pushdown', 'tricep pushdown', 'triceps cable pushdowns', 'cable pushdown', 'triceps'] }),
  E('Overhead Cable Triceps Extension', 'cable', 'upper', { aliases: ['overhead triceps extension'] }),
  E('Skull Crusher', 'barbell', 'upper', { aliases: ['skull crushers', 'lying triceps extension'] }),
  E('Barbell Curl', 'barbell', 'upper', { aliases: ['bb curl', 'ez bar curl'] }),
  E('Dumbbell Curl', 'dumbbell', 'upper', { perHand: true, aliases: ['db curl', 'biceps curl', 'bicep curl'] }),
  E('Hammer Curl', 'dumbbell', 'upper', { perHand: true, aliases: ['hammer curls'] }),
  E('Bayesian Cable Curl', 'cable', 'upper', { aliases: ['bayesian cable curls', 'bayesian curl', 'curls'] }),
  E('Preacher Curl', 'machine', 'upper'),
  // Back / pull
  E('Pull-Up', 'bodyweight', 'upper', { bw: true, aliases: ['pull up', 'pullups', 'pull-ups'] }),
  E('Chin-Up', 'bodyweight', 'upper', { bw: true, aliases: ['chin up', 'chinups'] }),
  E('Assisted Pull-Up', 'machine', 'upper', { bw: true, aliases: ['assisted pull up', 'assisted pullup'] }),
  E('Inverted Row', 'bodyweight', 'upper', { bw: true, aliases: ['inverted rows', 'bodyweight row'] }),
  E('Lat Pulldown', 'cable', 'upper', { aliases: ['lat pull down', 'pulldown', 'lat pulldowns'] }),
  E('Seated Cable Row', 'cable', 'upper', { aliases: ['cable row', 'seated row'] }),
  E('Chest-Supported Row', 'machine', 'upper', { aliases: ['chest supported row', 'chest-supported dumbbell row', 'seal row'] }),
  E('Barbell Row', 'barbell', 'upper', { aliases: ['bent over row', 'bent-over row', 'bb row'] }),
  E('One-Arm Dumbbell Row', 'dumbbell', 'upper', { aliases: ['dumbbell row', 'single arm dumbbell row', 'db row'] }),
  E('T-Bar Row', 'barbell', 'upper'),
  E('Dumbbell Shrug', 'dumbbell', 'upper', { perHand: true, aliases: ['shrugs', 'shrug'] }),
  // Legs
  E('Barbell Back Squat', 'barbell', 'lower', { aliases: ['back squat', 'squat', 'squats', 'barbell squat'] }),
  E('Front Squat', 'barbell', 'lower'),
  E('Goblet Squat', 'dumbbell', 'lower', { aliases: ['heel-elevated goblet squat', 'heel elevated goblet squat'] }),
  E('Leg Press', 'machine', 'lower'),
  E('Hack Squat', 'machine', 'lower'),
  E('Bulgarian Split Squat', 'dumbbell', 'lower', { perHand: true, aliases: ['split squat', 'rear foot elevated split squat'] }),
  E('Walking Lunges', 'dumbbell', 'lower', { perHand: true, aliases: ['walking lunge', 'walking lunges (long stride)', 'lunges', 'lunge'] }),
  E('Step-Up', 'dumbbell', 'lower', { perHand: true, aliases: ['step ups', 'step-ups'] }),
  E('Romanian Deadlift', 'barbell', 'lower', { aliases: ['rdl', 'romanian deadlift (rdl)', 'rdls'] }),
  E('Deadlift', 'barbell', 'lower', { aliases: ['conventional deadlift'] }),
  E('Hip Thrust', 'barbell', 'lower', { aliases: ['barbell hip thrust', 'hip thrusts'] }),
  E('Glute Bridge', 'bodyweight', 'lower', { bw: true }),
  E('Seated Leg Curl', 'machine', 'lower', { aliases: ['leg curl', 'hamstring curl'] }),
  E('Lying Leg Curl', 'machine', 'lower'),
  E('Leg Extension', 'machine', 'lower', { aliases: ['leg extensions'] }),
  E('Standing Calf Raise', 'machine', 'lower', { aliases: ['standing calf raises', 'calf raise', 'calf raises', 'calves'] }),
  E('Seated Calf Raise', 'machine', 'lower'),
  E('Hip Abduction Machine', 'machine', 'lower', { aliases: ['hip abduction', 'abductor'] }),
  E('Kettlebell Swing', 'kettlebell', 'lower', { aliases: ['kb swing', 'kettlebell swings'] }),
  // Core
  E('Hanging Leg Raise', 'bodyweight', 'core', { bw: true }),
  E('Cable Crunch', 'cable', 'core'),
  E('Ab Wheel Rollout', 'bodyweight', 'core', { bw: true, aliases: ['ab wheel'] }),
  E('Plank', 'bodyweight', 'core', { bw: true }),
];

export const STRETCHES = {
  dynamic: [
    { name: 'Leg swings', amount: '10 per leg' },
    { name: 'Hip circles', amount: '10 each way' },
    { name: 'Arm circles', amount: '30 sec each way' },
    { name: "World's greatest stretch", amount: '5 per side' },
    { name: 'Band pull-aparts', amount: '15 reps' },
    { name: 'Cat-cow', amount: '10 reps' },
    { name: 'Inchworms', amount: '5 reps' },
    { name: 'Bodyweight squats', amount: '10 reps' },
  ],
  static: [
    { name: 'Hamstring stretch', amount: '30 sec per side' },
    { name: 'Quad stretch', amount: '30 sec per side' },
    { name: 'Hip flexor stretch', amount: '30 sec per side' },
    { name: 'Doorway chest stretch', amount: '30 sec per side' },
    { name: 'Cross-body shoulder stretch', amount: '30 sec per side' },
    { name: 'Figure-four glute stretch', amount: '30 sec per side' },
    { name: 'Calf stretch', amount: '30 sec per side' },
    { name: "Child's pose", amount: '45 sec' },
  ],
};

export const DEFAULT_WARMUP_STRETCHES = STRETCHES.dynamic.slice(0, 5);
export const DEFAULT_COOLDOWN_STRETCHES = STRETCHES.static.slice(0, 5);

// Template routines. Each exercise: [name, sets, repMin, repMax, restSec]; a nested array is a superset.
const T = (name, subtitle, items) => ({ name, subtitle, items });
export const TEMPLATES = [
  {
    id: 'ppl', name: 'Push / Pull / Legs', blurb: '3 days · each muscle group once a week',
    routines: [
      T('Push', 'Chest, shoulders, triceps', [
        ['Barbell Bench Press', 3, 6, 10, 150], ['Low-Incline Dumbbell Press', 3, 8, 12, 120],
        ['Dumbbell Overhead Press', 3, 8, 12, 90], [['Dumbbell Lateral Raise', 3, 12, 15, 60], ['Triceps Cable Pushdown', 3, 10, 15, 60]],
      ]),
      T('Pull', 'Back, rear delts, biceps', [
        ['Lat Pulldown', 3, 8, 12, 120], ['Seated Cable Row', 3, 8, 12, 120],
        ['Face Pull', 3, 12, 15, 60], [['Dumbbell Curl', 3, 10, 12, 60], ['Rear Delt Fly', 3, 12, 15, 60]],
      ]),
      T('Legs', 'Quads, hamstrings, calves', [
        ['Barbell Back Squat', 3, 6, 10, 180], ['Romanian Deadlift', 3, 8, 10, 120],
        ['Leg Press', 3, 10, 12, 120], [['Seated Leg Curl', 3, 10, 15, 60], ['Standing Calf Raise', 3, 12, 15, 60]],
      ]),
    ],
  },
  {
    id: 'upper-lower', name: 'Upper / Lower', blurb: '2 routines · run them 4 days a week',
    routines: [
      T('Upper', 'Push and pull', [
        ['Barbell Bench Press', 3, 6, 10, 150], ['Barbell Row', 3, 6, 10, 150], ['Dumbbell Overhead Press', 3, 8, 12, 90],
        ['Lat Pulldown', 3, 8, 12, 90], [['Hammer Curl', 3, 10, 12, 60], ['Triceps Cable Pushdown', 3, 10, 15, 60]],
      ]),
      T('Lower', 'Squat and hinge', [
        ['Barbell Back Squat', 3, 6, 10, 180], ['Romanian Deadlift', 3, 8, 10, 120], ['Bulgarian Split Squat', 3, 8, 12, 90],
        [['Leg Extension', 3, 12, 15, 60], ['Seated Calf Raise', 3, 12, 15, 60]],
      ]),
    ],
  },
  {
    id: 'full-ab', name: 'Full Body A / B', blurb: '2 routines · alternate them 3 days a week',
    routines: [
      T('Full Body A', 'Squat, press, row', [
        ['Barbell Back Squat', 3, 6, 10, 180], ['Barbell Bench Press', 3, 6, 10, 150], ['Seated Cable Row', 3, 8, 12, 90],
        [['Dumbbell Lateral Raise', 3, 12, 15, 60], ['Dumbbell Curl', 3, 10, 12, 60]],
      ]),
      T('Full Body B', 'Hinge, overhead, pull', [
        ['Romanian Deadlift', 3, 8, 10, 150], ['Dumbbell Overhead Press', 3, 8, 12, 90], ['Lat Pulldown', 3, 8, 12, 90],
        ['Leg Press', 3, 10, 12, 120], [['Triceps Cable Pushdown', 3, 10, 15, 60], ['Standing Calf Raise', 3, 12, 15, 60]],
      ]),
    ],
  },
  {
    id: 'dumbbell-home', name: 'Dumbbells at home', blurb: '2 routines · adjustable dumbbells only',
    routines: [
      T('Home A', 'Dumbbell push and legs', [
        ['Goblet Squat', 3, 10, 15, 90], ['Dumbbell Bench Press', 3, 8, 12, 90], ['Bulgarian Split Squat', 3, 8, 12, 90],
        [['Dumbbell Lateral Raise', 3, 12, 15, 60], ['Push-Up', 3, 8, 15, 60]],
      ]),
      T('Home B', 'Dumbbell pull and hinge', [
        ['Romanian Deadlift', 3, 10, 12, 90], ['One-Arm Dumbbell Row', 3, 8, 12, 90], ['Dumbbell Overhead Press', 3, 8, 12, 90],
        [['Hammer Curl', 3, 10, 12, 60], ['Kettlebell Swing', 3, 12, 15, 60]],
      ]),
    ],
  },
];

// Typical adult weights in lb, rounded. Sources checked Dec 2026 (see README).
export const ANIMALS = [
  { id: 'cat', name: 'House cat', lb: 10 },
  { id: 'dodo', name: 'Dodo', lb: 26, extinct: true },
  { id: 'kangaroo', name: 'Kangaroo', lb: 150 },
  { id: 'gorilla', name: 'Gorilla', lb: 400 },
  { id: 'sabretooth', name: 'Sabre-tooth cat', lb: 480, extinct: true },
  { id: 'grizzly', name: 'Grizzly bear', lb: 600 },
  { id: 'polar', name: 'Polar bear', lb: 1000 },
  { id: 'moose', name: 'Moose', lb: 1200 },
  { id: 'giraffe', name: 'Giraffe', lb: 2600 },
  { id: 'hippo', name: 'Hippo', lb: 3300 },
  { id: 'rhino', name: 'Rhino', lb: 5000 },
  { id: 'asian-elephant', name: 'Asian elephant', lb: 8000 },
  { id: 'mammoth', name: 'Woolly mammoth', lb: 12000, extinct: true },
  { id: 'african-elephant', name: 'African elephant', lb: 13000 },
  { id: 'trex', name: 'T. rex', lb: 15000, extinct: true },
  { id: 'whale-shark', name: 'Whale shark', lb: 20000 },
  { id: 'humpback', name: 'Humpback whale', lb: 60000 },
  { id: 'argentinosaurus', name: 'Argentinosaurus', lb: 160000, extinct: true },
  { id: 'blue-whale', name: 'Blue whale', lb: 250000 },
];

export const THEMES = {
  'Sunset': { bg: '#FFF7EC', card: '#FFFFFF', card2: '#FFEFD9', line: '#F3DFC4', text: '#2B2118', muted: '#6E5B48', accent: '#F97316', onAccent: '#2B2118', accentText: '#B4440C', done: '#E3F6F1', dark: false },
  'Ocean': { bg: '#EEF7FB', card: '#FFFFFF', card2: '#DDEFF7', line: '#CFE3EE', text: '#132B3A', muted: '#4A6577', accent: '#2DD4BF', onAccent: '#0B2A2A', accentText: '#0F766E', done: '#DDF5EF', dark: false },
  'Berry': { bg: '#FFF1F6', card: '#FFFFFF', card2: '#FFE0EC', line: '#F7CFDE', text: '#33121F', muted: '#7A4A5C', accent: '#F472B6', onAccent: '#33121F', accentText: '#BE185D', done: '#FCE7F3', dark: false },
  'Jungle': { bg: '#F3F8EA', card: '#FFFFFF', card2: '#E4F0D2', line: '#D6E6BF', text: '#1F2A12', muted: '#55623F', accent: '#A3E635', onAccent: '#1F2A12', accentText: '#4D7C0F', done: '#E6F4D4', dark: false },
  'Grape night': { bg: '#221A3A', card: '#2E2550', card2: '#3A2F63', line: '#4A3F78', text: '#FFF6EA', muted: '#C9BFE6', accent: '#FFB547', onAccent: '#2B1D00', accentText: '#FFC266', done: '#33305A', dark: true },
};

export function demoSearchUrl(name) {
  return 'https://www.youtube.com/results?search_query=' + encodeURIComponent(name + ' proper form #shorts');
}
