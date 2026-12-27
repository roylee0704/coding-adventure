const COLUMNS = 5;
const ROWS = 4;
export const MOVES = { U: [0, -1], D: [0, 1], L: [-1, 0], R: [1, 0] };

// Returns null for a rock or the board edge. Square 0 is valid, so compare with null.
export function step(position, direction, rocks) {
  const [dx, dy] = MOVES[direction];
  const column = (position % COLUMNS) + dx;
  const row = Math.floor(position / COLUMNS) + dy;
  if (column < 0 || column >= COLUMNS || row < 0 || row >= ROWS) return null;
  const next = row * COLUMNS + column;
  return rocks.includes(next) ? null : next;
}

// Follows a program from the start. `stop` is the command that bumped, and `wrong` is the first one
// to run that differs from the answer. Both can be null, and a bump can come after the real mistake.
// `bump` is the move that failed. A level's `gate` is a wall until Pip has stood on its `key`.
// The command M runs the level's `magic` moves. In a `slide` game each arrow moves Pip until a wall or
// the goal stops him, so only an arrow that cannot move him at all is a bump. A level with `times`
// runs its whole program that many times. A level with `signs` lists the squares of each sign, and
// command 0 is the rule for the first sign. Pip walks on until the next sign, whose rule runs then.
export function trace(level, program, { repeat = 1, slide = false } = {}) {
  const { start, goal, rocks, key, gate, magic, times = 1, signs = [], answer } = level;
  const signAt = (place) => signs.findIndex((squares) => squares.includes(place));
  const path = [];
  let square = start;
  let walls = [...rocks, gate];
  let wrong = null;

  function* steps() {
    for (let turn = 0; turn < program.length * times; turn++) yield turn % program.length;
  }
  // Ends when Pip is back at a sign he has met, because from there he can only go in circles.
  function* rules() {
    const met = new Set();
    while (!met.has(square)) {
      met.add(square);
      yield signAt(square);
    }
  }

  const far = slide || signs.length > 0;
  for (const command of signs.length ? rules() : steps()) {
    if (program[command] !== answer[command]) wrong ??= command;
    const count = far ? COLUMNS : repeat; // No line of squares is longer than COLUMNS.
    const moves = program[command] === 'M' ? magic : program[command].repeat(count);
    for (const [i, direction] of [...moves].entries()) {
      const next = step(square, direction, walls);
      if (next === null) {
        if (slide && i > 0) break;
        const locked = step(square, direction, rocks) === gate;
        return { path, outcome: 'blocked', stop: command, wrong, bump: { direction, locked } };
      }
      square = next;
      if (square === key) walls = rocks;
      path.push({ square, command });
      if (far && (square === goal || signAt(square) >= 0)) break;
    }
    if (square === goal) return { path, outcome: 'goal', stop: null, wrong, bump: null };
  }
  return { path, outcome: 'missed', stop: null, wrong, bump: null };
}

// Each game owns the next LEVELS_PER_GAME levels, in this order. Saved stars are level indexes, so
// add new games at the end.
export const LEVELS_PER_GAME = 5;
export const games = [
  {
    name: 'Star Trail',
    badge: 'Trail Scout',
    mission: 'Help Pip reach the star!',
    help: [
      'Tap arrows to build Pip’s path.',
      'Go around the rocks to the star.',
      'Tap Run to watch Pip go!',
    ],
    commands: 'LUDR',
  },
  {
    name: 'Bug Fix',
    badge: 'Bug Detective',
    mission: 'Fix one arrow to reach the star!',
    help: [
      'One arrow is wrong.',
      'Tap it, then pick a new arrow.',
      'Tap Run to test your fix!',
    ],
    commands: 'LUDR',
  },
  {
    name: 'Loop Land',
    badge: 'Loop Wizard',
    mission: 'Each arrow moves Pip twice!',
    help: [
      'Every arrow moves Pip 2 squares.',
      'Count the squares in twos.',
      'Tap Run to watch Pip go!',
    ],
    commands: 'LUDR',
    repeat: 2,
  },
  {
    name: 'Look Ahead',
    badge: 'Code Reader',
    mission: 'Where will Pip stop?',
    help: [
      'Read Pip’s code in order.',
      'Tap the square where he will stop.',
      'Tap Run to see if you are right!',
    ],
    commands: '',
    owner: 'Pip’s code',
    look: true, // The program is fixed, and the player picks the square where it ends.
  },
  {
    name: 'Key Quest',
    badge: 'Key Keeper',
    mission: 'Get the key to open the gate!',
    help: [
      'The gate is locked.',
      'Go to the key first.',
      'Then use the gate to reach the star!',
    ],
    commands: 'LUDR',
  },
  {
    name: 'Magic Move',
    badge: 'Magic Maker',
    mission: 'The wand does many moves!',
    help: [
      'One wand does many moves.',
      'Tap the wand to use them all.',
      'Reach the star in fewer steps!',
    ],
    commands: 'LUDRM',
  },
  {
    name: 'Ice Slide',
    badge: 'Ice Explorer',
    mission: 'Slide until something stops Pip!',
    help: [
      'Every arrow makes Pip slide far.',
      'Rocks, edges and the star stop him.',
      'Tap Run to watch Pip slide!',
    ],
    commands: 'LUDR',
    slide: true,
  },
  {
    name: 'Dance Party',
    badge: 'Pattern Star',
    owner: 'Your dance',
    mission: 'Make a dance that repeats!',
    help: [
      'Make one short dance for Pip.',
      'He does it again in every round.',
      'Look for a pattern to the star!',
    ],
    commands: 'LUDR',
    whole: 'Fill every step of the dance first!', // Shown until the program is full enough to run.
  },
  {
    name: 'Garden Rules',
    badge: 'Rule Maker',
    owner: 'Your rules',
    mission: 'Make a rule for each sign!',
    help: [
      'Pick one arrow for each sign.',
      'Pip walks straight to the next sign.',
      'Same sign? Same rule, every time!',
    ],
    commands: 'LUDR',
    whole: 'Give every sign an arrow first!',
  },
];
export const gameOf = (level) => Math.floor(level / LEVELS_PER_GAME);

export const levels = [
  // 0-4, sequence: build the whole path.
  { start: 10, goal: 13, rocks: [2, 4, 6, 9, 16, 18], answer: 'RRR', initial: '' },
  { start: 15, goal: 7, rocks: [1, 9, 10, 11, 13], answer: 'RRUU', initial: '' },
  { start: 0, goal: 13, rocks: [2, 5, 7, 14, 16], answer: 'RDDRR', initial: '' },
  { start: 4, goal: 11, rocks: [2, 6, 9, 13, 15], answer: 'LDLDL', initial: '' },
  { start: 15, goal: 17, rocks: [1, 3, 11, 13, 16], answer: 'UURRDD', initial: '' },

  // 5-9, debugging: one direction in `initial` is wrong.
  { start: 5, goal: 13, rocks: [1, 4, 8, 11, 17], answer: 'RRDR', initial: 'RRUR' },
  { start: 19, goal: 11, rocks: [5, 8, 14, 17], answer: 'LULL', initial: 'LDLL' },
  { start: 1, goal: 14, rocks: [3, 5, 7, 15, 17], answer: 'DDRRR', initial: 'DDRRL' },
  { start: 13, goal: 10, rocks: [3, 5, 12, 15, 17], answer: 'ULLDL', initial: 'RLLDL' },
  { start: 16, goal: 4, rocks: [2, 5, 9, 12, 17], answer: 'UURRUR', initial: 'UURDUR' },

  // 10-14, loops: every command runs twice, so 'RU' moves RRUU.
  { start: 10, goal: 2, rocks: [5, 8, 16, 19], answer: 'RU', initial: '' },
  { start: 9, goal: 17, rocks: [1, 6, 13, 14], answer: 'LD', initial: '' },
  { start: 8, goal: 6, rocks: [1, 4, 7, 12, 14], answer: 'DLU', initial: '' },
  { start: 10, goal: 4, rocks: [3, 5, 7, 16], answer: 'RRU', initial: '' },
  { start: 10, goal: 14, rocks: [1, 5, 8, 13, 17], answer: 'RURD', initial: '' },

  // 15-19, reading: `initial` is the whole program, and there is no goal because the end is the secret.
  { start: 11, rocks: [3, 6, 14, 15, 17], answer: 'RRU', initial: 'RRU' },
  { start: 4, rocks: [2, 6, 13, 15, 19], answer: 'DLLD', initial: 'DLLD' },
  { start: 15, rocks: [2, 5, 9, 13, 17], answer: 'URRUR', initial: 'URRUR' },
  { start: 2, rocks: [0, 4, 8, 11, 16], answer: 'DDRRL', initial: 'DDRRL' },
  { start: 6, rocks: [1, 4, 10, 15, 18], answer: 'RRDLLU', initial: 'RRDLLU' },

  // 20-24, conditions: the only way to the star is through the gate, and the key opens it.
  { start: 15, goal: 13, key: 16, gate: 17, rocks: [0, 2, 5, 7, 9, 12], answer: 'RRRU', initial: '' },
  { start: 4, goal: 11, key: 2, gate: 6, rocks: [7, 10, 12, 13, 18], answer: 'LLLDD', initial: '' },
  { start: 13, goal: 4, key: 18, gate: 9, rocks: [0, 3, 6, 14, 17], answer: 'DUURU', initial: '' },
  { start: 7, goal: 5, key: 17, gate: 10, rocks: [1, 3, 6, 8, 11, 19], answer: 'DDLLUU', initial: '' },
  { start: 19, goal: 6, key: 17, gate: 7, rocks: [1, 10, 11, 16, 18], answer: 'ULLDUUL', initial: '' },

  // 25-29, functions: M runs the `magic` moves, and arrows alone need more slots than there are.
  { start: 12, goal: 3, magic: 'RU', rocks: [0, 7, 10, 18], answer: 'MU', initial: '' },
  { start: 16, goal: 4, magic: 'RU', rocks: [1, 14, 18, 19], answer: 'MMM', initial: '' },
  { start: 15, goal: 14, magic: 'URRD', rocks: [3, 11, 13, 16, 18], answer: 'UMM', initial: '' },
  { start: 14, goal: 15, magic: 'ULLD', rocks: [6, 13, 18, 19], answer: 'MDM', initial: '' },
  { start: 5, goal: 9, magic: 'DRRU', rocks: [0, 4, 8, 13, 15, 16], answer: 'MDMU', initial: '' },

  // 30-34, repeat-until: every arrow slides Pip until something stops him.
  { start: 10, goal: 3, rocks: [0, 7, 14, 16], answer: 'RU', initial: '' },
  { start: 19, goal: 16, rocks: [4, 5, 12, 17], answer: 'ULD', initial: '' },
  { start: 0, goal: 11, rocks: [4, 6, 9, 18], answer: 'RDL', initial: '' },
  { start: 4, goal: 5, rocks: [0, 2, 10, 16], answer: 'DLUL', initial: '' },
  { start: 2, goal: 18, rocks: [0, 9, 17, 19], answer: 'DLURD', initial: '' },

  // 35-39, patterns: the whole program runs `times` times.
  { start: 15, goal: 3, times: 3, rocks: [0, 6, 9, 18], answer: 'RU', initial: '' },
  { start: 4, goal: 16, times: 3, rocks: [1, 7, 10, 14], answer: 'DL', initial: '' },
  { start: 15, goal: 9, times: 2, rocks: [2, 5, 8, 18], answer: 'RRU', initial: '' },
  { start: 19, goal: 5, times: 2, rocks: [1, 7, 10, 16], answer: 'LUL', initial: '' },
  { start: 10, goal: 14, times: 2, rocks: [1, 3, 11, 13, 18], answer: 'URRD', initial: '' },

  // 40-44, rules: `signs` lists the squares of each sign, and each command is the rule for one sign.
  { start: 16, goal: 4, signs: [[16], [1, 17]], rocks: [10, 13], answer: 'UR', initial: '' },
  { start: 4, goal: 16, signs: [[4, 6], [2, 8, 9]], rocks: [1, 17], answer: 'DL', initial: '' },
  { start: 10, goal: 19, signs: [[10], [5, 12, 16], [6]], rocks: [0, 9], answer: 'URD', initial: '' },
  { start: 14, goal: 5, signs: [[10, 14], [1, 12], [4, 11, 16]], rocks: [8, 15, 19], answer: 'UDL', initial: '' },
  { start: 15, goal: 1, signs: [[12, 15], [5, 14, 17], [2, 4]], rocks: [7, 18], answer: 'RUL', initial: '' },
];
