import { ANIMALS, CLOSED, MIN_PLAYERS, effort } from './race.mjs';

const SERVER = ['localhost', '127.0.0.1'].includes(location.hostname)
  ? 'http://localhost:8787'
  : 'https://code-quest.roylee0704.workers.dev';
const COUNTDOWN = [3, 2, 1];
const PING = 30_000;
const medal = (place) => ['🥇', '🥈', '🥉'][place - 1] ?? '⭐';

const $ = (selector) => document.querySelector(selector);

function make(tag, className, ...content) {
  const el = document.createElement(tag);
  el.className = className;
  el.append(...content);
  return el;
}

// Racing with friends: the room dialog, the bar of players, and the line to the server.
// `game` is the page's side: { t, show, hurry, play, tiles, recall, remember, tone, confetti }.
export function meetFriends(game) {
  const { show, recall, remember, tone } = game;
  const dialog = $('dialog');
  const bar = $('#room');
  let animal = recall('quest-animal');
  let code = null; // The room's number, or null when playing alone.
  let room = null; // What the server last said about it, or null until it answers.
  let socket = null;
  let retry;
  let id;
  let request = 0; // Counts the rooms asked for, so only the last one can open.
  let tries = 0;
  let counting = 0; // The round whose countdown is showing.
  let playing = 0; // The round whose puzzle is on the page.
  let done = null; // How far this player is, from 0 to 1.
  let sent = null; // The last progress sent on this line.
  let solved = null; // { round, answer }, kept so a lost line cannot lose the answer.
  if (!Object.hasOwn(ANIMALS, animal)) animal = null;

  const myself = () => room?.players.find((player) => player.me);
  const isOpen = (name) => dialog.open && dialog.dataset.about === name;
  const online = () => socket?.readyState === WebSocket.OPEN;

  function playerId() {
    let id = recall('quest-player');
    if (typeof id !== 'string') {
      // Unlike randomUUID, this also works on a page without HTTPS.
      id = [...crypto.getRandomValues(new Uint8Array(16))].map((n) => n.toString(16).padStart(2, '0')).join('');
      remember('quest-player', id);
    }
    return id;
  }

  function send(message) {
    if (online()) socket.send(JSON.stringify(message));
  }

  function sendProgress() {
    if (done === null || done === sent) return;
    sent = done;
    send({ type: 'progress', round: playing, progress: done });
  }

  setInterval(() => online() && socket.send('ping'), PING);

  // The door: pick an animal, then make a room or type a friend's number.
  function showDoor(message = '') {
    const t = game.t();
    const zoo = make('div', 'zoo');
    for (const [name, face] of Object.entries(ANIMALS)) {
      const button = make('button', '', face);
      button.setAttribute('aria-label', t.animals[name]);
      button.setAttribute('aria-pressed', name === animal);
      button.onclick = () => {
        animal = name;
        remember('quest-animal', animal);
        tone(587);
        if (code) return enter(code);
        showDoor();
      };
      zoo.append(button);
    }
    const details = make('div', 'door', make('p', 'note', message || t.pickAnimal), zoo);
    if (animal && !code) {
      const input = make('input', '');
      input.id = 'number';
      input.inputMode = 'numeric';
      input.autocomplete = 'off';
      input.maxLength = 4;
      input.placeholder = '0000';
      input.oninput = () => {
        input.value = input.value.replace(/\D/g, '');
        if (input.value.length === 4) enter(input.value);
      };
      details.append(make('label', '', t.friendNumber, input));
    }
    show(t.playTogether, details, animal && !code ? t.makeRoom : null, makeRoom, null);
    dialog.dataset.about = 'door';
  }

  async function makeRoom() {
    const mine = ++request;
    const wanted = () => mine === request && !code && isOpen('room');
    showWaiting();
    try {
      const response = await fetch(`${SERVER}/rooms`, { method: 'POST' });
      if (!response.ok) throw new Error(response.status);
      const made = await response.json();
      if (wanted()) enter(made.code);
    } catch {
      if (wanted()) showDoor(game.t().noServer);
    }
  }

  function showWaiting() {
    show(game.t().playTogether, game.t().connecting, null, null);
    dialog.dataset.about = 'room';
  }

  function enter(number) {
    code = number;
    history.replaceState(null, '', `#${code}`);
    if (!animal) return showDoor();
    showWaiting();
    connect();
  }

  function connect() {
    clearTimeout(retry);
    id ??= playerId();
    const old = socket;
    const line = new WebSocket(`${SERVER.replace('http', 'ws')}/rooms/${code}?id=${id}&animal=${animal}`);
    socket = line;
    old?.close();
    line.onopen = () => {
      sent = null;
      sendProgress();
    };
    line.onmessage = ({ data }) => {
      if (socket === line && data !== 'pong') receive(JSON.parse(data));
    };
    line.onclose = (event) => {
      if (socket !== line) return;
      const t = game.t();
      const goodbye = { [CLOSED.missing]: t.noRoom, [CLOSED.full]: t.roomFull, [CLOSED.replaced]: t.roomMoved };
      if (goodbye[event.code]) {
        forget();
        return showDoor(goodbye[event.code]);
      }
      retry = setTimeout(connect, Math.min(8000, 500 * 2 ** tries++));
      draw();
    };
  }

  function forget() {
    clearTimeout(retry);
    const line = socket;
    code = room = socket = done = sent = solved = null;
    tries = counting = playing = 0;
    line?.close();
    history.replaceState(null, '', location.pathname + location.search);
    draw();
  }

  function receive(news) {
    const first = !room;
    room = news;
    tries = 0;
    const me = myself();
    if (solved?.round === room.round && me.place === null) send({ type: 'finish', ...solved });
    if (room.level !== null && room.round !== counting && me.place === null) count(room.round);
    else if (first && !dialog.open) showRoom();
    draw();
  }

  async function count(round) {
    counting = round;
    solved = done = sent = null;
    game.hurry();
    for (const number of COUNTDOWN) {
      show(game.t().getReady, make('div', 'count', number), null, null, null);
      dialog.dataset.about = 'count';
      tone(440);
      await new Promise((resolve) => setTimeout(resolve, 700));
      if (counting !== round) return; // The host picked again, or this player left.
    }
    delete dialog.dataset.about;
    dialog.close();
    tone(880, 0.4);
    playing = round;
    game.play(room.level);
    draw();
  }

  function showRoom() {
    if (!room) return showWaiting();
    const t = game.t();
    const me = myself();
    const here = room.players.filter((player) => player.here);
    const host = room.players.find((player) => player.host);
    const racing = playing === room.round && playing > 0;
    const list = make('ul', 'players');
    for (const player of room.players) {
      const name = make('span', 'name', player.me ? t.you : t.animals[player.animal]);
      const place = racing && player.place ? make('span', 'place', medal(player.place)) : '';
      const row = make('li', player.here ? '' : 'away', make('b', '', ANIMALS[player.animal]), name, place, `⭐ ${player.stars}`);
      list.append(row);
    }
    const details = make('div', 'lobby', list);
    if (here.length < MIN_PLAYERS) details.append(make('p', 'note', t.tellNumber));
    else if (me.host) {
      const tiles = make('div', 'tiles');
      game.tiles().forEach((tile, g) => {
        tile.onclick = () => send({ type: 'start', game: g });
        tiles.append(tile);
      });
      details.append(make('p', 'note', t.pickRace), tiles);
    } else {
      const busy = racing && !host.place;
      details.append(make('p', 'note', (busy ? t.stillRacing : t.hostPicks)(ANIMALS[host.animal])));
    }
    const exit = make('button', 'exit', t.leaveRoom);
    exit.onclick = () => {
      send({ type: 'leave' });
      dialog.close();
      forget();
    };
    details.append(exit);
    const title = !racing || !me.place ? t.room(code) : me.place === 1 ? t.wonRace : t.won;
    show(title, details, racing && !me.place ? t.keepRacing : null, null, racing && me.place ? 'star' : null);
    dialog.dataset.about = 'room';
  }

  // Shows the news in the bar, in the open dialog, and on the page.
  function draw() {
    const racing = isRacing();
    const main = $('main');
    if (racing) main.dataset.race = room.players.some((player) => player.place) ? 'won' : 'on';
    else delete main.dataset.race;
    $('#level').disabled = racing;
    $('#friends').setAttribute('aria-pressed', code !== null);
    bar.hidden = !room;
    if (!room) return;
    bar.classList.toggle('offline', !online());
    bar.setAttribute('aria-label', game.t().room(code));
    const tracks = room.players.map((player) => {
      const fill = make('i', '');
      fill.style.width = `${(player.place ? 1 : player.progress) * 100}%`;
      const track = make('span', 'track', fill);
      const face = make('b', '', ANIMALS[player.animal]);
      const end = make('span', 'end', player.place ? medal(player.place) : `⭐${player.stars}`);
      return make('span', `racer${player.me ? ' me' : ''}${player.here ? '' : ' away'}`, face, track, end);
    });
    bar.replaceChildren(...tracks);
    if (isOpen('room')) showRoom();
  }

  const isCounting = () => dialog.dataset.about === 'count';
  const isRacing = () => room !== null && playing > 0;
  const open = () => (code && animal ? showRoom() : showDoor());
  bar.onclick = $('#friends').onclick = open;
  // The countdown stays up, so nobody can run the old puzzle while the new one is on its way.
  dialog.addEventListener('close', () => isCounting() && !dialog.open && dialog.showModal());

  return {
    isRacing,
    // Goes to the room in the page's address, so a link brings a friend in and a reload comes back.
    arrive() {
      const number = location.hash.match(/^#(\d{4})$/)?.[1];
      if (number) enter(number);
    },
    // Draws again in another language.
    draw,
    progress(puzzle, program, guess) {
      if (!isRacing() || playing !== room.round || counting !== playing) return;
      done = effort(puzzle, program, guess);
      sendProgress();
    },
    finish(answer) {
      solved = { round: playing, answer };
      send({ type: 'finish', ...solved });
    },
    // Ends this player's race, unless the next one has already begun.
    celebrate() {
      if (playing !== room?.round) return;
      showRoom();
      game.confetti();
    },
  };
}
