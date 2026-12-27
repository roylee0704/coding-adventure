import assert from 'node:assert/strict';
import { test } from 'node:test';
import { levels, step } from './levels.mjs';

const DIRECTIONS = ['U', 'D', 'L', 'R'];

// Squares visited, ending in null if the program hits a rock or the edge.
function walk({ start, rocks }, program, repeat) {
  const visited = [start];
  for (const command of program) {
    for (let i = 0; i < repeat; i++) {
      const next = step(visited.at(-1), command, rocks);
      visited.push(next);
      if (next === null) return visited;
    }
  }
  return visited;
}

const solves = (level, program, repeat) => walk(level, program, repeat).at(-1) === level.goal;

function shortestPrograms(level, repeat) {
  let programs = [''];
  for (let length = 1; length <= 6; length++) {
    programs = programs
      .flatMap((program) => DIRECTIONS.map((direction) => program + direction))
      .filter((program) => walk(level, program, repeat).at(-1) !== null);
    const winners = programs.filter((program) => solves(level, program, repeat));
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
    assert.equal(walk(level, answer, repeat).indexOf(goal), answer.length * repeat);

    if (kind === 'sequence') assert.ok(answer.length >= 3 && answer.length <= 6);

    if (kind !== 'debug') {
      assert.equal(initial, '');
      return;
    }
    assert.ok(!walk(level, initial, repeat).includes(goal), 'broken program already reaches the goal');
    const repairs = [...initial].flatMap((_, i) =>
      DIRECTIONS.map((direction) => initial.slice(0, i) + direction + initial.slice(i + 1)),
    ).filter((program) => solves(level, program, repeat));
    assert.deepEqual(repairs, [answer], 'exactly one replacement must fix the program');
  });
});
