// Plays a race against a running server, and exits with an error if anything is wrong.
// Usage: node server/check.mjs [http://localhost:8787]
import assert from 'node:assert/strict';
import { gameOf, games, levels, trace } from '../levels.mjs';
import { CLOSED } from '../race.mjs';

const server = process.argv[2] ?? 'http://localhost:8787';
const headers = { Origin: 'https://roylee0704.github.io' };

function player(code, id = crypto.randomUUID()) {
  const socket = new WebSocket(`${server.replace('http', 'ws')}/rooms/${code}?id=${id}&animal=cat`, { headers });
  const me = { id, socket, view: null, closed: null, send: (message) => socket.send(JSON.stringify(message)) };
  socket.onmessage = ({ data }) => (me.view = JSON.parse(data));
  socket.onclose = (event) => (me.closed = event.code);
  return me;
}

async function until(what, ready) {
  for (let tries = 0; tries < 100; tries++) {
    if (ready()) return console.log('ok', what);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`Timed out: ${what}`);
}

const mine = (player) => player.view.players.find(({ me }) => me);

assert.equal((await fetch(`${server}/rooms`, { method: 'POST', headers: { Origin: 'https://example.com' } })).status, 403);
const { code } = await (await fetch(`${server}/rooms`, { method: 'POST', headers })).json();
assert.match(code, /^\d{4}$/);

const [a, b, c, d] = [player(code), player(code), player(code), player(code)];
const everyone = [a, b, c, d];
await until('four players join with different animals', () =>
  everyone.every(({ view }) => new Set(view?.players.map(({ animal }) => animal)).size === 4));
const late = player(code);
await until('a fifth player is turned away', () => late.closed === CLOSED.full);

const host = everyone.find((player) => mine(player).host);
const guest = everyone.find((player) => player !== host);
for (const text of ['nonsense', 'null', '{"type":"finish"}', '{"type":"start","game":"x"}']) host.socket.send(text);
guest.send({ type: 'start', game: 0 });
host.send({ type: 'start', game: 4 });
await until('only the host starts the race', () => everyone.every(({ view }) => view.round === 1 && gameOf(view.level) === 4));

guest.send({ type: 'progress', round: 1, progress: 0.5 });
await until('friends see progress', () => host.view.players.some(({ progress }) => progress === 0.5));
const { answer } = levels[host.view.level];
assert.equal(trace(levels[host.view.level], answer, games[4]).outcome, 'goal');
host.send({ type: 'finish', round: 1, answer: 'L' });
guest.send({ type: 'finish', round: 1, answer });
await until('a right answer wins', () => mine(guest).place === 1 && mine(guest).stars === 1);
assert.equal(mine(host).place, null);

guest.socket.close();
await until('friends see a player go', () => host.view.players.filter(({ here }) => here).length === 3);
const again = player(code, guest.id);
await until('the player comes back with their star', () => again.view && mine(again).stars === 1);
for (const player of [a, b, c, d, again]) if (player.socket.readyState === WebSocket.OPEN) player.send({ type: 'leave' });
await until('everyone leaves', () => again.closed !== null && host.closed !== null);
console.log('All good.');
