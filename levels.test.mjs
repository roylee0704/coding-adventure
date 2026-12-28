import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SET_SIZE, gameOf, games, isSuper, lessons, levels, levelsOf, step, trace } from './levels.mjs';
import { existsSync } from 'node:fs';
import { texts } from './text.mjs';
import { clips } from './voice/clips.mjs';
import { spoken } from './voice/spoken.mjs';

const DIRECTIONS = ['U', 'D', 'L', 'R'];

function shortestPrograms(level, game) {
  let programs = [''];
  for (let length = 1; length <= 8; length++) {
    programs = programs
      .flatMap((program) => [...game.commands].map((command) => program + command))
      .filter((program) => trace(level, program, game).outcome !== 'blocked');
    const winners = programs.filter((program) => trace(level, program, game).outcome === 'goal');
    if (winners.length > 0) return winners;
  }
  return [];
}

function fullPrograms(level, game) {
  let programs = [''];
  for (let slot = 0; slot < level.answer.length; slot++) {
    programs = programs.flatMap((program) => [...game.commands].map((command) => program + command));
  }
  return programs;
}

// Every square Pip can stand on, however long the program.
function reachable({ start, key, gate, rocks }) {
  const explore = (walls) => {
    const squares = new Set([start]);
    for (const square of squares) {
      for (const direction of DIRECTIONS) {
        const next = step(square, direction, walls);
        if (next !== null) squares.add(next);
      }
    }
    return squares;
  };
  const locked = explore([...rocks, gate]);
  return locked.has(key) ? explore(rocks) : locked;
}

test('step moves one square in each direction', () => {
  assert.equal(step(7, 'U', []), 2);
  assert.equal(step(7, 'D', []), 12);
  assert.equal(step(7, 'L', []), 6);
  assert.equal(step(7, 'R', []), 8);
  assert.equal(step(1, 'L', []), 0);
});

test('step returns null at every edge and at rocks', () => {
  assert.equal(step(2, 'U', []), null);
  assert.equal(step(17, 'D', []), null);
  assert.equal(step(5, 'L', []), null);
  assert.equal(step(4, 'R', []), null);
  assert.equal(step(7, 'R', [8]), null);
});

test('trace tags each square with its command and finds the goal', () => {
  assert.deepEqual(trace(levels[0], 'RRR'), {
    path: [{ square: 11, command: 0 }, { square: 12, command: 1 }, { square: 13, command: 2 }],
    outcome: 'goal', stop: null, wrong: null, bump: null,
  });
  assert.deepEqual(trace(levels[10], 'RU', { repeat: 2 }).path, [
    { square: 11, command: 0 }, { square: 12, command: 0 },
    { square: 7, command: 1 }, { square: 2, command: 1 },
  ]);
});

test('trace finds the mistake even when the bump comes later', () => {
  assert.deepEqual(trace(levels[8], 'RLLDL'), {
    path: [{ square: 14, command: 0 }, { square: 13, command: 1 }],
    outcome: 'blocked', stop: 2, wrong: 0, bump: { direction: 'L', locked: false },
  });
  const { outcome, stop, wrong } = trace(levels[0], 'RD');
  assert.deepEqual({ outcome, stop, wrong }, { outcome: 'blocked', stop: 1, wrong: 1 });
});

test('trace tells a good start from a wrong turn', () => {
  for (const [program, wrong] of [['', null], ['RR', null], ['RL', 1]]) {
    const result = trace(levels[0], program);
    assert.deepEqual([result.outcome, result.stop, result.wrong], ['missed', null, wrong]);
  }
});

test('trace checks the goal only after both repeats', () => {
  const level = { start: 0, goal: 1, rocks: [], answer: 'R' };
  assert.equal(trace(level, 'R', { repeat: 2 }).outcome, 'missed');
  assert.equal(trace({ ...level, rocks: [2] }, 'R', { repeat: 2 }).outcome, 'blocked');
});

test('a gate blocks until Pip has been to the key', () => {
  const level = { start: 1, goal: 3, key: 0, gate: 2, rocks: [], answer: 'LRRR' };
  const locked = trace(level, 'R');
  assert.deepEqual([locked.outcome, locked.bump], ['blocked', { direction: 'R', locked: true }]);
  assert.equal(trace(level, 'LRRR').outcome, 'goal');
  assert.deepEqual(trace(level, 'LL').bump, { direction: 'L', locked: false }, 'an edge is not a gate');
});

test('a magic block runs its whole move list as one command', () => {
  const level = { start: 5, goal: 7, magic: 'URRD', rocks: [6], answer: 'M' };
  assert.deepEqual(trace(level, 'M').path, [
    { square: 0, command: 0 }, { square: 1, command: 0 },
    { square: 2, command: 0 }, { square: 7, command: 0 },
  ]);
  assert.equal(trace({ ...level, goal: 2 }, 'M').outcome, 'missed', 'the goal waits for the whole block');
  assert.deepEqual(trace({ ...level, rocks: [2] }, 'M'), {
    path: [{ square: 0, command: 0 }, { square: 1, command: 0 }],
    outcome: 'blocked', stop: 0, wrong: null, bump: { direction: 'R', locked: false },
  });
});

test('a slide goes on until a rock, the edge or the star', () => {
  const level = { start: 5, goal: 14, rocks: [8, 17], answer: 'RDR' };
  assert.deepEqual(trace(level, 'RDRL', { slide: true }), {
    path: [
      { square: 6, command: 0 }, { square: 7, command: 0 },
      { square: 12, command: 1 },
      { square: 13, command: 2 }, { square: 14, command: 2 },
    ],
    outcome: 'goal', stop: null, wrong: null, bump: null,
  });
  const caught = trace({ ...level, goal: 13 }, 'RDR', { slide: true });
  assert.deepEqual([caught.outcome, caught.path.at(-1)], ['goal', { square: 13, command: 2 }]);
  const short = trace(level, 'RD', { slide: true });
  assert.deepEqual([short.outcome, short.wrong], ['missed', null]);
});

test('a slide that cannot move even one square is a bump', () => {
  const level = { start: 5, goal: 14, rocks: [8, 17], answer: 'RDR' };
  const { path, ...result } = trace(level, 'RR', { slide: true });
  assert.deepEqual(path.map(({ square }) => square), [6, 7]);
  assert.deepEqual(result, {
    outcome: 'blocked', stop: 1, wrong: 1, bump: { direction: 'R', locked: false },
  });
});

test('a dance runs whole, round after round', () => {
  const level = { start: 15, goal: 7, times: 2, rocks: [], answer: 'RU' };
  assert.deepEqual(trace(level, 'RU'), {
    path: [
      { square: 16, command: 0 }, { square: 11, command: 1 },
      { square: 12, command: 0 }, { square: 7, command: 1 },
    ],
    outcome: 'goal', stop: null, wrong: null, bump: null,
  });
  assert.equal(trace({ ...level, goal: 0 }, 'RU').path.length, 4, 'two rounds and no more');
});

test('a dance can bump in a later round than its mistake', () => {
  const level = { start: 15, goal: 9, times: 2, rocks: [8], answer: 'RRU' };
  const { path, ...result } = trace(level, 'RUR');
  assert.deepEqual(path.map(({ square }) => square), [16, 11, 12, 13]);
  assert.deepEqual(result, {
    outcome: 'blocked', stop: 1, wrong: 1, bump: { direction: 'U', locked: false },
  });
  const later = trace({ ...level, rocks: [13] }, 'RUR');
  assert.deepEqual([later.stop, later.wrong], [0, 1], 'the first step is right, and the second is not');
});

test('a sign turns Pip, and he walks straight on until the next one', () => {
  const level = { start: 10, goal: 4, signs: [[10, 7], [12]], rocks: [], answer: 'RU' };
  assert.deepEqual(trace(level, 'RU'), {
    path: [
      { square: 11, command: 0 }, { square: 12, command: 0 },
      { square: 7, command: 1 },
      { square: 8, command: 0 }, { square: 9, command: 0 },
    ],
    outcome: 'blocked', stop: 0, wrong: null, bump: { direction: 'R', locked: false },
  });
  const caught = trace({ ...level, goal: 8 }, 'RU');
  assert.deepEqual([caught.outcome, caught.path.at(-1)], ['goal', { square: 8, command: 0 }]);
});

test('only a rule that ran can be the wrong one', () => {
  const level = { start: 0, goal: 12, signs: [[0], [3], [2]], rocks: [], answer: 'RLD' };
  const first = trace(level, 'LUU');
  assert.deepEqual([first.outcome, first.stop, first.wrong], ['blocked', 0, 0]);
  const last = trace(level, 'RUU');
  assert.deepEqual([last.outcome, last.stop, last.wrong], ['blocked', 2, 2], 'the rule for square 3 never ran');
  const earlier = trace({ ...level, signs: [[0], [10], [2]], answer: 'RUD' }, 'DDD');
  assert.deepEqual([earlier.outcome, earlier.stop, earlier.wrong], ['blocked', 1, 0]);
});

test('Pip stops after one circle, when he is back at a sign he has met', () => {
  const level = { start: 0, goal: 19, signs: [[0], [2], [12]], rocks: [], answer: 'DRR' };
  const { path, ...result } = trace(level, 'RDU');
  assert.deepEqual(path.map(({ square }) => square), [1, 2, 7, 12, 7, 2]);
  assert.deepEqual(result, { outcome: 'missed', stop: null, wrong: 0, bump: null });
  const home = trace(level, 'RLU');
  assert.deepEqual(home.path.map(({ square }) => square), [1, 2, 1, 0], 'the start counts as met');
});

test('every game has five normal levels and then five super levels', () => {
  for (const g of games.keys()) {
    assert.deepEqual(levelsOf(g).map(isSuper), [...Array(5).fill(false), ...Array(5).fill(true)]);
  }
  assert.equal(levels.length, games.length * SET_SIZE * 2);
});

test('levels that players already have stars for never move', () => {
  assert.equal(
    levels.slice(0, 45).map(({ start, answer }) => start + answer).join(' '),
    '10RRR 15RRUU 0RDDRR 4LDLDL 15UURRDD 5RRDR 19LULL 1DDRRR 13ULLDL 16UURRUR ' +
      '10RU 9LD 8DLU 10RRU 10RURD 11RRU 4DLLD 15URRUR 2DDRRL 6RRDLLU ' +
      '15RRRU 4LLLDD 13DUURU 7DDLLUU 19ULLDUUL 12MU 16MMM 15UMM 14MDM 5MDMU ' +
      '10RU 19ULD 0RDL 4DLUL 2DLURD 15RU 4DL 15RRU 19LUL 10URRD 16UR 4DL 10URD 14UDL 15RUL',
  );
  assert.deepEqual(
    levels.slice(0, 45).map((_, i) => gameOf(i)),
    levels.slice(0, 45).map((_, i) => Math.floor(i / 5)),
  );
});

levels.forEach((level, index) => {
  const { start, goal, rocks, key, gate, signs, answer, initial } = level;
  const game = games[gameOf(index)];
  const { name } = game;
  const hard = isSuper(index);
  if (game.look) return;

  test(`level ${index + 1} (${name}) is a fair puzzle`, () => {
    const pieces = signs?.flat() ?? (key === undefined ? [start] : [start, key, gate]);
    const squares = [goal, ...rocks, ...pieces];
    assert.equal(new Set(squares).size, squares.length, 'start, goal and rocks overlap');
    assert.ok(squares.every((square) => Number.isInteger(square) && square >= 0 && square < 20));

    const solutions = game.whole
      ? fullPrograms(level, game).filter((program) => trace(level, program, game).outcome === 'goal')
      : shortestPrograms(level, game);
    assert.deepEqual(solutions, [answer], 'answer is not the only shortest one');
    const { path } = trace(level, answer, game);
    assert.equal(path.findIndex(({ square }) => square === goal), path.length - 1);

    assert.ok(answer.length <= 8, 'more slots do not fit on a phone');
    if (name === 'Star Trail') assert.ok(hard ? answer.length >= 7 : answer.length >= 3 && answer.length <= 6);

    if (name === 'Key Quest') assert.ok(answer.length <= (hard ? 8 : 7));
    assert.equal(
      key !== undefined,
      name === 'Key Quest' || (hard && ['Loop Land', 'Magic Move', 'Ice Slide'].includes(name)),
    );
    if (key !== undefined) {
      assert.ok(!reachable({ ...level, key: undefined }).has(goal), 'the star must need the key');
      assert.ok(reachable(level).has(goal));
    }

    if (name === 'Magic Move') {
      assert.match(level.magic, /^[LUDR]{2,4}$/);
      assert.ok(answer.includes('M'));
      const [plain] = shortestPrograms(level, { ...game, commands: 'LUDR' });
      assert.ok(!plain || plain.length > answer.length, 'arrows alone must not fit the slots');
    }

    if (game.slide) {
      const lengths = [...answer].map((_, i) => path.filter(({ command }) => command === i).length);
      assert.ok(Math.max(...lengths) > 1, 'one arrow must slide more than one square');
    }

    if (name === 'Dance Party') {
      assert.equal(path.length, answer.length * level.times, 'the star must wait for the last move');
      assert.ok(new Set(answer).size > 1, 'the dance needs two different arrows');
    }

    if (name === 'Garden Rules') {
      assert.equal(answer.length, signs.length);
      assert.ok(signs.flat().includes(start), 'Pip starts on a sign');
      const met = [start, ...path.map(({ square }) => square)]
        .map((square) => signs.findIndex((squares) => squares.includes(square)))
        .filter((sign) => sign >= 0);
      assert.equal(new Set(met).size, signs.length, 'the way to the star must use every rule');
      if (hard || index % SET_SIZE > 0) {
        assert.ok(met.length > signs.length, 'one rule must work in more than one place');
      }
    }

    if (name !== 'Bug Fix') {
      assert.equal(initial, '');
      return;
    }
    const broken = trace(level, initial, game).path;
    assert.ok(!broken.some(({ square }) => square === goal), 'broken program already reaches the goal');
    const bugs = [...initial].filter((command, i) => command !== answer[i]).length;
    assert.equal(bugs, hard ? 2 : 1);
    const edit = (program) =>
      [...program].flatMap((_, i) =>
        DIRECTIONS.map((direction) => program.slice(0, i) + direction + program.slice(i + 1)),
      );
    const edits = hard ? edit(initial).flatMap(edit) : edit(initial);
    const repairs = edits.filter((program) => trace(level, program, game).outcome === 'goal');
    assert.deepEqual([...new Set(repairs)], [answer], 'exactly one repair must fix the program');
  });
});

test('Magic Move uses the magic block more than once in at least three levels', () => {
  const twice = levels.filter(({ magic, answer }) => magic && answer.split('M').length > 2);
  assert.ok(twice.length >= 3);
});

test('Look Ahead shows a whole program that never bumps, and hides where it ends', () => {
  const reading = levels.filter((_, index) => games[gameOf(index)].look && !isSuper(index));
  assert.equal(reading.length, SET_SIZE);
  for (const level of reading) {
    const { start, goal, rocks, answer, initial } = level;
    assert.equal(goal, undefined, 'a star would give the end away');
    assert.equal(initial, answer);
    assert.match(answer, /(.)(?!\1)[LUDR]/, 'the path needs a turn');
    const { path, outcome } = trace(level, initial);
    assert.equal(outcome, 'missed');
    assert.equal(path.length, answer.length);
    assert.ok(![start, ...path.map(({ square }) => square)].some((square) => rocks.includes(square)));
  }
  assert.deepEqual(reading.map(({ answer }) => answer.length), [3, 4, 5, 5, 6]);
  const crossed = reading.map((level) => {
    const squares = [level.start, ...trace(level, level.answer).path.map(({ square }) => square)];
    return new Set(squares).size < squares.length;
  });
  assert.deepEqual(crossed, [false, false, false, true, true], 'only the last two double back');
});

test('super Look Ahead repeats a program that never bumps, and hides where it ends', () => {
  const reading = levels.filter((_, index) => games[gameOf(index)].look && isSuper(index));
  assert.equal(reading.length, SET_SIZE);
  const moves = reading.map((level) => {
    const { path, outcome } = trace(level, level.initial);
    assert.equal(level.goal, undefined, 'a star would give the end away');
    assert.equal(level.initial, level.answer);
    assert.ok(level.times > 1);
    assert.equal(outcome, 'missed');
    assert.equal(path.length, level.answer.length * level.times);
    assert.notEqual(path.at(-1).square, level.start);
    assert.ok(!level.rocks.includes(level.start));
    return path.length;
  });
  assert.deepEqual(moves, [6, 6, 8, 9, 12]);
});

// Swaps every text for its kind, and calls the functions, so two languages can be compared.
function shape(text) {
  if (typeof text === 'function') return `function of ${text.length}`;
  if (typeof text !== 'object') return typeof text;
  return Object.fromEntries(Object.entries(text).map(([key, value]) => [key, shape(value)]));
}

test('Thai and English have the same texts', () => {
  assert.deepEqual(shape(texts.th), shape(texts.en));
  assert.deepEqual(texts.en.games.map(({ name }) => name), games.map(({ name }) => name));
});

test('each language is written in its own letters', () => {
  const words = (text) => {
    if (typeof text === 'function') return [text('L', 'L').replaceAll('L', '')]; // L is a direction, and stands in for names and numbers.
    return typeof text === 'object' ? Object.values(text).flatMap(words) : [text];
  };
  // The language button is in the other language, and `magicRuns` takes a list.
  const special = ['other', 'switchTo', 'magicRuns'];
  const read = (language) => [
    language.magicRuns([]),
    ...words(Object.fromEntries(Object.entries(language).filter(([key]) => !special.includes(key)))),
  ];
  for (const text of read(texts.th)) assert.doesNotMatch(text, /[a-z]|undefined/i, text);
  for (const text of read(texts.en)) assert.doesNotMatch(text, /[\u0e00-\u0e7f]|undefined/, text);
});

test('Pip has a recording of everything he says in English lessons', () => {
  assert.deepEqual(Object.keys(clips), spoken('en'), 'run `node voice/record.mjs`');
  for (const name of Object.values(clips)) assert.ok(existsSync(new URL(`voice/${name}`, import.meta.url)), name);
});

test('a game that needs a full program can say so', () => {
  for (const { games: said } of Object.values(texts)) {
    for (const [g, { whole = false }] of games.entries()) assert.equal(Boolean(said[g].fillFirst), whole);
  }
});

test('every game has a lesson, and following its guide wins', () => {
  assert.equal(lessons.length, games.length);
  lessons.forEach((lesson, g) => {
    const { name, look } = games[g];
    const { start, goal, key, gate, rocks, signs, answer, initial, guide } = lesson;
    const squares = [goal, key, gate, ...(signs?.flat() ?? [start]), ...rocks].filter((square) => square !== undefined);
    assert.equal(new Set(squares).size, squares.length, `${name}: pieces overlap`);
    for (const { games: said } of Object.values(texts)) assert.equal(said[g].lesson.length, guide.length, name);

    let program = initial;
    let selected = null;
    let guess = null;
    for (const { tap = '' } of guide) {
      const place = Number(tap.match(/nth-child\((\d+)\)/)?.[1]) - 1;
      const command = tap.match(/data-key="(.)"/)?.[1];
      if (tap.startsWith('#code')) selected = place;
      if (tap.startsWith('#cells')) guess = place;
      if (command) {
        const i = selected ?? program.length;
        program = program.slice(0, i) + command + program.slice(i + 1);
        selected = null;
      }
    }
    const asked = guide.filter((step) => step.try);
    assert.equal(asked.length, 1, `${name}: asks the player one question`);
    const right = asked[0].tap.match(/data-key="(.)"/)?.[1];
    const i = answer.length - 1;
    for (const wrong of right ? [...games[g].commands].filter((command) => command !== right) : []) {
      assert.notEqual(trace(lesson, answer.slice(0, i) + wrong, games[g]).outcome, 'goal', `${name}: ${wrong}`);
    }
    for (let length = 1; length <= answer.length; length++) {
      assert.notEqual(trace(lesson, answer.slice(0, length), games[g]).outcome, 'blocked', name);
    }
    assert.equal(guide.at(-1).tap, '#run', name);
    assert.equal(program, answer, name);
    const { outcome, path } = trace(lesson, program, games[g]);
    if (look) assert.equal(path.at(-1).square, guess, name);
    else assert.equal(outcome, 'goal', name);
  });
});
