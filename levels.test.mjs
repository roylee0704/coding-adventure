import assert from 'node:assert/strict';
import { test } from 'node:test';
import { levels, step, trace } from './levels.mjs';

const DIRECTIONS = ['U', 'D', 'L', 'R'];

function shortestPrograms(level, repeat) {
  let programs = [''];
  for (let length = 1; length <= 6; length++) {
    programs = programs
      .flatMap((program) => DIRECTIONS.map((direction) => program + direction))
      .filter((program) => trace(level, program, repeat).outcome !== 'blocked');
    const winners = programs.filter((program) => trace(level, program, repeat).outcome === 'goal');
    if (winners.length > 0) return winners;
  }
  return [];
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
  assert.deepEqual(trace(levels[0], 'RRR', 1), {
    path: [{ square: 11, command: 0 }, { square: 12, command: 1 }, { square: 13, command: 2 }],
    outcome: 'goal', stop: null, wrong: null,
  });
  assert.deepEqual(trace(levels[10], 'RU', 2).path, [
    { square: 11, command: 0 }, { square: 12, command: 0 },
    { square: 7, command: 1 }, { square: 2, command: 1 },
  ]);
});

test('trace finds the mistake even when the bump comes later', () => {
  assert.deepEqual(trace(levels[8], 'RLLDL', 1), {
    path: [{ square: 14, command: 0 }, { square: 13, command: 1 }],
    outcome: 'blocked', stop: 2, wrong: 0,
  });
  const { outcome, stop, wrong } = trace(levels[0], 'RD', 1);
  assert.deepEqual({ outcome, stop, wrong }, { outcome: 'blocked', stop: 1, wrong: 1 });
});

test('trace tells a good start from a wrong turn', () => {
  for (const [program, wrong] of [['', null], ['RR', null], ['RL', 1]]) {
    const result = trace(levels[0], program, 1);
    assert.deepEqual([result.outcome, result.stop, result.wrong], ['missed', null, wrong]);
  }
});

test('trace checks the goal only after both repeats', () => {
  const level = { start: 0, goal: 1, rocks: [], answer: 'R' };
  assert.equal(trace(level, 'R', 2).outcome, 'missed');
  assert.equal(trace({ ...level, rocks: [2] }, 'R', 2).outcome, 'blocked');
});

test('there are 15 levels and the first is the agreed one', () => {
  assert.equal(levels.length, 15);
  assert.deepEqual(levels[0], {
    start: 10, goal: 13, rocks: [2, 4, 6, 9, 16, 18], answer: 'RRR', initial: '',
  });
});

levels.forEach((level, index) => {
  const { start, goal, rocks, answer, initial } = level;
  const kind = ['sequence', 'debug', 'loop'][Math.floor(index / 5)];
  const repeat = kind === 'loop' ? 2 : 1;

  test(`level ${index + 1} (${kind}) is a fair puzzle`, () => {
    const squares = [start, goal, ...rocks];
    assert.equal(new Set(squares).size, squares.length, 'start, goal and rocks overlap');
    assert.ok(squares.every((square) => Number.isInteger(square) && square >= 0 && square < 20));

    assert.deepEqual(shortestPrograms(level, repeat), [answer], 'answer is not the only shortest one');
    const { path } = trace(level, answer, repeat);
    assert.equal(path.findIndex(({ square }) => square === goal), answer.length * repeat - 1);

    if (kind === 'sequence') assert.ok(answer.length >= 3 && answer.length <= 6);

    if (kind !== 'debug') {
      assert.equal(initial, '');
      return;
    }
    const broken = trace(level, initial, repeat).path;
    assert.ok(!broken.some(({ square }) => square === goal), 'broken program already reaches the goal');
    const repairs = [...initial].flatMap((_, i) =>
      DIRECTIONS.map((direction) => initial.slice(0, i) + direction + initial.slice(i + 1)),
    ).filter((program) => trace(level, program, repeat).outcome === 'goal');
    assert.deepEqual(repairs, [answer], 'exactly one replacement must fix the program');
  });
});
