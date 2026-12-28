import { games, gameOf, isSuper, levels, levelsOf, trace } from './levels.mjs';

// The rules of a room where friends race to solve the same puzzle. The server runs them, and the page
// shares the lists. Every function here works on a plain room, so the server can save it as it is.
export const ANIMALS = { cat: '🐱', dog: '🐶', rabbit: '🐰', panda: '🐼', fox: '🦊', frog: '🐸', tiger: '🐯', monkey: '🐵' };
export const MAX_PLAYERS = 4;
export const MIN_PLAYERS = 2;
export const CLOSED = { replaced: 4001, full: 4003, missing: 4004 }; // Why the server hangs up for good.

// A player is { id, animal, stars, place }, and `place` is null until they solve this round. The id is
// secret, because it is all a player needs to come back. The other players only ever see the animal.
export const newRoom = () => ({ round: 0, level: null, finished: 0, played: [], players: [] });

// `here` lists the ids that are connected. Returns false when the room is full of them.
export function join(room, id, animal, here) {
  if (room.players.some((player) => player.id === id)) return true;
  if (room.players.length >= MAX_PLAYERS) {
    const away = room.players.findIndex((player) => !here.includes(player.id));
    if (away < 0) return false;
    room.players.splice(away, 1);
  }
  const free = Object.keys(ANIMALS).filter((name) => room.players.every((player) => player.animal !== name));
  room.players.push({ id, animal: free.includes(animal) ? animal : free[0], stars: 0, place: null });
  return true;
}

export function leave(room, id) {
  room.players = room.players.filter((player) => player.id !== id);
}

// The host picks the games. When the host goes away, the next player takes over.
const hostOf = (room, here) => room.players.find((player) => here.includes(player.id));

// Picks a level of this game that the room has not had, and keeps the super levels for last.
export function start(room, id, game, here, random = Math.random) {
  if (hostOf(room, here)?.id !== id || here.length < MIN_PLAYERS || !Object.hasOwn(games, game)) return false;
  const mine = levelsOf(Number(game));
  if (mine.every((level) => room.played.includes(level))) {
    room.played = room.played.filter((level) => gameOf(level) !== Number(game));
  }
  const fresh = mine.filter((level) => !room.played.includes(level));
  const normal = fresh.filter((level) => !isSuper(level));
  const choices = normal.length ? normal : fresh;
  room.level = choices[Math.floor(random() * choices.length)];
  room.played.push(room.level);
  room.round++;
  room.finished = 0;
  for (const player of room.players) player.place = null;
  return true;
}

// An answer is the player's program, or in Look Ahead the square where Pip will stop.
export function solves(level, answer) {
  const puzzle = levels[level];
  const game = games[gameOf(level)];
  if (game.look) return trace(puzzle, puzzle.initial, game).path.at(-1).square === answer;
  if (typeof answer !== 'string' || !answer || answer.length > puzzle.answer.length) return false;
  if (game.whole && answer.length < puzzle.answer.length) return false;
  if ([...answer].some((command) => !game.commands.includes(command))) return false;
  return trace(puzzle, answer, game).outcome === 'goal';
}

// The round keeps a late answer to the last puzzle out of this one. Sending an answer twice is safe.
export function finish(room, id, round, answer) {
  const player = room.players.find((player) => player.id === id);
  if (!player || player.place !== null || room.level === null || round !== room.round) return false;
  if (!solves(room.level, answer)) return false;
  player.place = ++room.finished; // Counted, because a player who finished may have left.
  if (player.place === 1) player.stars++;
  return true;
}

// What one player may see. `progress` maps each connected id to how far that player is, from 0 to 1.
export function view(room, id, progress) {
  const host = hostOf(room, [...progress.keys()]);
  return {
    round: room.round,
    level: room.level,
    players: room.players.map((player) => ({
      animal: player.animal,
      stars: player.stars,
      place: player.place,
      progress: progress.get(player.id) ?? 0,
      here: progress.has(player.id),
      host: player === host,
      me: player.id === id,
    })),
  };
}

// How much of the work is done, right or wrong, so the bar never gives away an answer.
export function effort({ goal, initial, answer }, program, guess) {
  if (goal === undefined) return guess === null ? 0 : 1;
  if (!initial) return program.length / answer.length;
  const differ = (a, b) => [...a].filter((command, i) => command !== b[i]).length;
  return Math.min(1, differ(program, initial) / differ(answer, initial));
}
