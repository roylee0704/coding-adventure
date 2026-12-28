import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gameOf, games, isSuper, levels, levelsOf, trace } from './levels.mjs';
import { MAX_PLAYERS, effort, finish, join, leave, newRoom, solves, start, view } from './race.mjs';

const winning = (level) => {
  const game = games[gameOf(level)];
  return game.look ? trace(levels[level], levels[level].initial, game).path.at(-1).square : levels[level].answer;
};

function roomOf(...ids) {
  const room = newRoom();
  ids.forEach((id) => join(room, id, 'cat', ids));
  return room;
}

test('every player in a room gets a different animal', () => {
  const room = roomOf('a', 'b', 'c', 'd');
  assert.equal(new Set(room.players.map(({ animal }) => animal)).size, 4);
  assert.equal(room.players[0].animal, 'cat');
});

test('an unknown animal becomes a known one', () => {
  const room = newRoom();
  join(room, 'a', '<b>', []);
  assert.equal(room.players[0].animal, 'cat');
});

test('a player who comes back keeps their stars and animal', () => {
  const room = roomOf('a', 'b');
  start(room, 'a', 0, ['a', 'b']);
  finish(room, 'b', 1, winning(room.level));
  const before = structuredClone(room.players);
  assert.equal(join(room, 'b', 'frog', ['a']), true);
  assert.deepEqual(room.players, before);
});

test('a full room turns a new player away, unless someone has gone', () => {
  const ids = ['a', 'b', 'c', 'd'];
  const room = roomOf(...ids);
  assert.equal(join(room, 'e', 'frog', ids), false);
  assert.equal(join(room, 'e', 'frog', ['a', 'b', 'd']), true);
  assert.equal(room.players.length, MAX_PLAYERS);
  assert.ok(!room.players.some(({ id }) => id === 'c'));
});

test('only the host can start a race, and only with a friend', () => {
  const room = roomOf('a', 'b');
  assert.equal(start(room, 'b', 0, ['a', 'b']), false);
  assert.equal(start(room, 'a', 0, ['a']), false);
  assert.equal(start(room, 'a', 'toString', ['a', 'b']), false);
  assert.equal(start(room, 'a', 9, ['a', 'b']), false);
  assert.equal(room.level, null);
  assert.equal(start(room, 'a', 0, ['a', 'b']), true);
});

test('the next player becomes the host when the host is away or leaves', () => {
  const room = roomOf('a', 'b', 'c');
  assert.equal(start(room, 'b', 0, ['b', 'c']), true);
  leave(room, 'a');
  assert.equal(start(room, 'b', 0, ['b', 'c']), true);
});

test('a room plays all ten levels of a game before one comes back, super levels last', () => {
  const room = roomOf('a', 'b');
  const next = () => (start(room, 'a', 4, ['a', 'b']), room.level);
  const seen = Array.from({ length: 10 }, next);
  assert.deepEqual([...seen].sort((a, b) => a - b), levelsOf(4));
  assert.deepEqual(seen.map(isSuper), [...Array(5).fill(false), ...Array(5).fill(true)]);
  assert.equal(isSuper(next()), false);
});

test('the answer to every level wins, and a wrong one does not', () => {
  for (const level of levels.keys()) {
    assert.ok(solves(level, winning(level)), `level ${level}`);
    for (const wrong of ['', 'X', 'LRLRLRLRLRLR', null, undefined, {}, -1, ['R']]) {
      assert.ok(!solves(level, wrong), `level ${level} accepts ${JSON.stringify(wrong)}`);
    }
  }
});

test('the first to finish wins one star, and later friends still get a place', () => {
  const room = roomOf('a', 'b');
  start(room, 'a', 0, ['a', 'b']);
  const answer = winning(room.level);
  assert.equal(finish(room, 'b', 1, 'L'), false);
  assert.equal(finish(room, 'b', 1, answer), true);
  assert.equal(finish(room, 'b', 1, answer), false);
  assert.equal(finish(room, 'a', 1, answer), true);
  assert.deepEqual(room.players.map(({ stars, place }) => [stars, place]), [[0, 2], [1, 1]]);
});

test('a winner who leaves keeps their place, so nobody else gets it', () => {
  const room = roomOf('a', 'b', 'c');
  start(room, 'a', 0, ['a', 'b', 'c']);
  const answer = winning(room.level);
  finish(room, 'a', 1, answer);
  leave(room, 'a');
  finish(room, 'b', 1, answer);
  finish(room, 'c', 1, answer);
  assert.deepEqual(room.players.map(({ stars, place }) => [stars, place]), [[0, 2], [0, 3]]);
  start(room, 'b', 0, ['b', 'c']);
  finish(room, 'c', 2, winning(room.level));
  assert.deepEqual(room.players.map(({ stars, place }) => [stars, place]), [[0, null], [1, 1]]);
});

test('an answer to an earlier round does not count', () => {
  const room = roomOf('a', 'b');
  start(room, 'a', 0, ['a', 'b']);
  start(room, 'a', 0, ['a', 'b']);
  assert.equal(finish(room, 'a', 1, winning(room.level)), false);
  assert.equal(finish(room, 'a', 2, winning(room.level)), true);
});

test('a player never sees an id', () => {
  const room = roomOf('secret-a', 'secret-b');
  const seen = view(room, 'secret-b', new Map([['secret-b', 0.5]]));
  assert.ok(!JSON.stringify(seen).includes('secret'));
  assert.deepEqual(seen.players.map(({ me, here, host, progress }) => [me, here, host, progress]), [
    [false, false, false, 0],
    [true, true, true, 0.5],
  ]);
});

test('effort grows with the work, and is full when the work is done', () => {
  assert.equal(effort(levels[0], '', null), 0);
  assert.equal(effort(levels[0], 'LLL', null), 1);
  assert.equal(effort(levels[50], levels[50].initial, null), 0);
  assert.equal(effort(levels[50], levels[50].answer, null), 1);
  assert.equal(effort(levels[15], levels[15].initial, null), 0);
  assert.equal(effort(levels[15], levels[15].initial, 3), 1);
});
