import { MOVES, SET_SIZE, gameOf, games, isSuper, lessons, levels, levelsOf, trace } from './levels.mjs';
import { texts } from './text.mjs';
import { meetFriends } from './friends.mjs';
import { clips } from './voice/clips.mjs';

const $ = (selector) => document.querySelector(selector);
const tabs = [...document.querySelectorAll('nav button')];
const keys = { ArrowLeft: 'L', ArrowUp: 'U', ArrowDown: 'D', ArrowRight: 'R', m: 'M', M: 'M', ท: 'M' }; // ท is on the M key.
const signs = ['flower', 'mushroom', 'butterfly', 'snail']; // In the order of a level's `signs`.
const dialog = $('dialog');
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, hurry ? 0 : ms));
let language,
  t, // The texts of that language.
  index,
  game,
  words, // The texts of this game, or of its super levels.
  lesson, // The step of the guide in level 0, or null in a normal level.
  puzzle,
  program,
  selected,
  guess, // The square with the flag, in Look Ahead.
  footprints, // How many moves Look Ahead has given away.
  running = false,
  hurry = false; // Skips the rest of a run when friends start a new race.
let history = [];
let audio;
let sound = recall('quest-sound') !== false;
const stars = recall('quest-stars');
const earned = new Set([...levels.keys()].filter((i) => Array.isArray(stars) && stars.includes(i)));

const lessonsDone = recall('quest-lessons');
const taught = new Set(Array.isArray(lessonsDone) ? lessonsDone : []); // The games whose lesson is done or skipped.

function recall(name) {
  try {
    return JSON.parse(localStorage.getItem(name));
  } catch {
    return null; // Storage can be disabled or damaged.
  }
}

function remember(name, value) {
  try {
    localStorage.setItem(name, JSON.stringify(value));
  } catch {
    /* Keep playing in memory. */
  }
}

function tone(hz, duration = 0.14) {
  if (!sound || !window.AudioContext) return;
  audio ??= new AudioContext();
  if (audio.state === 'suspended') audio.resume();
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.frequency.value = hz;
  gain.gain.value = 0.09;
  gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + duration);
  oscillator.connect(gain).connect(audio.destination);
  oscillator.start();
  oscillator.stop(audio.currentTime + duration);
}

// Reads a text aloud if it has a recording, and stops what Pip was saying. It is one player for every clip,
// because a phone lets a page play sound later only from a player that a tap has started.
const speaker = new Audio();
function say(text) {
  speaker.pause();
  if (!Object.hasOwn(clips, text)) return;
  speaker.src = `voice/${clips[text]}`;
  speaker.play().catch(() => {}); // Before the first tap, the browser keeps the page quiet.
}

// What Pip says in a lesson, on the page and aloud.
function tell(text) {
  $('#message').textContent = text;
  $('#say').hidden = !Object.hasOwn(clips, text);
  say(sound ? text : null);
}

function image(name, alt = '') {
  const img = new Image();
  img.src = name + '.svg';
  img.alt = alt;
  return img;
}

function block(key) {
  if (key === 'M') return image('wand');
  const icon = $('#arrow').content.cloneNode(true);
  if (game.repeat > 1) {
    const repeat = document.createElement('small');
    repeat.textContent = `×${game.repeat}`;
    icon.append(repeat);
  }
  return icon;
}

function item(name, alt) {
  const img = image(name, alt);
  img.className = name;
  return img;
}

function signImage(sign) {
  const img = image(signs[sign], t.signs[sign]);
  img.className = 'sign';
  return img;
}

function openGate(open) {
  $('#cells .key').classList.toggle('taken', open);
  $('#cells .gate').src = open ? 'gate-open.svg' : 'gate.svg';
  $('#cells .gate').alt = open ? t.openGate : t.lockedGate;
}

function move(piece, position) {
  piece.style.left = `${(position % 5) * 20}%`;
  piece.style.top = `${Math.floor(position / 5) * 25}%`;
}

// Pip covers his square, so the page marks it and can lift a sign out from behind him.
function movePip(position) {
  move($('#pip'), position);
  $('#cells .here')?.classList.remove('here');
  $('#cells').children[position].classList.add('here');
}

function progress() {
  $('#score').textContent = earned.size;
  const zero = document.createElement('button');
  zero.className = 'zero';
  zero.textContent = 0;
  zero.setAttribute('aria-label', t.lessonName);
  zero.setAttribute('aria-current', lesson !== null);
  zero.onclick = () => teach(gameOf(index));
  $('#levels').replaceChildren(zero);
  for (const i of levelsOf(gameOf(index))) {
    const button = document.createElement('button');
    button.setAttribute('aria-label', earned.has(i) ? t.levelDone(levelName(i)) : levelName(i));
    button.setAttribute('aria-current', i === index && lesson === null);
    button.classList.toggle('super', isSuper(i));
    if (earned.has(i)) button.append(image('star', t.done));
    else button.textContent = number(i);
    button.onclick = () => load(i);
    $('#levels').append(button);
  }
}

function number(i) {
  return levelsOf(gameOf(i)).indexOf(i) + 1;
}

function levelName(i) {
  return isSuper(i) ? t.superLevel(number(i)) : t.level(number(i));
}

// Opens a level, but starts a game that is new to the player with its lesson.
function begin(i) {
  const g = gameOf(i);
  if (taught.has(g) || levelsOf(g).some((mine) => earned.has(mine))) load(i);
  else teach(g);
}

function teach(g) {
  load(levelsOf(g)[0], 0);
}

function load(i, step = null) {
  if (running) return;
  index = i;
  lesson = step;
  game = games[gameOf(i)];
  puzzle = lesson === null ? levels[i] : lessons[gameOf(i)];
  program = puzzle.initial;
  selected = guess = null;
  footprints = 0;
  history = [];
  draw();
}

// Builds the page for this level in this language, and keeps the player's work.
function draw() {
  const said = t.games[gameOf(index)];
  words = { ...said, ...(isSuper(index) && said.super) };
  $('main').dataset.game = game.name;
  tabs.forEach((tab, g) => tab.setAttribute('aria-pressed', g === gameOf(index)));
  showTab(tabs[gameOf(index)]);
  $('#mission').textContent = lesson === null ? words.mission : t.helpTitle(words.name);
  $('#owner').textContent = words.owner ?? t.yourCode;
  $('#level').textContent = t.level(lesson === null ? number(index) : 0);
  $('#level').classList.toggle('super', isSuper(index));
  $('#reset span').textContent = puzzle.initial ? t.reset : t.clear;
  $('#cells').replaceChildren();
  for (let p = 0; p < 20; p++) {
    const cell = document.createElement(game.look ? 'button' : 'div');
    const rock = puzzle.rocks.includes(p);
    if (rock) cell.append(image('rock', t.rock));
    if (puzzle.goal === p) cell.append(item('star', t.star));
    if (puzzle.key === p) cell.append(item('key', t.key));
    if (puzzle.gate === p) cell.append(item('gate', t.lockedGate));
    const sign = puzzle.signs?.findIndex((squares) => squares.includes(p));
    if (sign >= 0) cell.append(signImage(sign));
    if (game.look) {
      const extra = rock ? t.rockHere : p === puzzle.start ? t.startHere : '';
      cell.setAttribute('aria-label', t.square(Math.floor(p / 5) + 1, (p % 5) + 1) + extra);
      cell.disabled = rock;
      cell.onclick = () => {
        guess = p;
        tone(587);
        render();
      };
    }
    $('#cells').append(cell);
  }
  $('#arrows').replaceChildren();
  for (const key of game.commands) {
    const button = document.createElement('button');
    button.dataset.key = key;
    button.setAttribute('aria-label', t.directions[key]);
    button.append(block(key));
    $('#arrows').append(button);
  }
  showSpell(puzzle);
  render();
  progress();
  guide();
  if (lesson !== null && program !== puzzle.initial) stand(program.length, trace({ ...puzzle, times: 1 }, program, game).path);
}

// Shows the current step of a lesson, without a render, so Pip can stay where he bumped.
function guide() {
  delete $('main').dataset.lesson;
  $('.point')?.classList.remove('point');
  if (lesson === null) return say(null);
  const { look, tap, try: asks, footprints: shown } = puzzle.guide[lesson];
  if (shown) {
    footprints = shown;
    render();
  }
  const answer = asks ? 'try' : 'tap';
  $('main').dataset.lesson = look ? 'look' : answer;
  tell(words.lesson[lesson]);
  const target = $(look ?? tap);
  target.classList.add('point');
  target.scrollIntoView({ block: 'nearest' });
  pointHand();
}

function pointHand() {
  if (lesson === null) return;
  const { left, top, width, height } = $('.point').getBoundingClientRect();
  const play = $('.play').getBoundingClientRect();
  const across = width > height * 3 ? 0.8 : 0.5; // On a wide button, the hand stays off the word.
  $('#hand').style.left = `${left - play.left + width * across}px`;
  $('#hand').style.top = `${top - play.top + height * 0.6}px`;
}

function advance() {
  lesson++;
  guide();
}

// Pip answers a wrong try, and the hand comes to help.
function help() {
  $('main').dataset.lesson = 'tap';
  pointHand();
  tell(t.oops);
}

// Puts Pip where the commands before this one take him, and returns that square.
function stand(i, path) {
  const before = path.filter(({ command }) => command < i).map(({ square }) => square);
  const position = before.at(-1) ?? puzzle.start;
  for (const square of [puzzle.start, ...before]) $('#cells').children[square].classList.add('trail');
  if (before.includes(puzzle.key)) openGate(true);
  movePip(position);
  return position;
}

// In a lesson, Pip does each command at once, so the player sees what it means. A wrong one is undone.
async function practise(i) {
  const { path, outcome, stop, bump } = trace({ ...puzzle, times: 1 }, program, game);
  const slot = $('#code').children[i];
  const right = program[i] === puzzle.answer[i];
  const edited = i < history.at(-1).length;
  lock(true);
  let position = stand(i, path);
  slot.classList.add('playing');
  await wait(edited ? 400 : 100);
  for (const { square } of path.filter(({ command }) => command === i)) position = await walk(position, square, 300 + i * 65);
  if (outcome === 'blocked' && stop === i) bonk(slot, stop, stop, bump);
  slot.classList.remove('playing');
  await wait(right ? 250 : 900);
  lock(false);
  if (right) return advance();
  program = history.pop();
  selected = edited ? i : null;
  render();
  stand(i, path);
  help();
}

function leaveLesson() {
  taught.add(gameOf(index));
  remember('quest-lessons', [...taught]);
  load(index);
}

// On a phone the tabs scroll sideways. This moves only that row, never the page.
function showTab(tab) {
  const nav = tab.parentElement;
  nav.scrollLeft = tab.offsetLeft - (nav.clientWidth - tab.offsetWidth) / 2;
}

// Shows the moves inside the wand, or the rounds of a dance.
function showSpell({ magic, times }) {
  $('#spell').hidden = !magic && !times;
  if (magic) {
    const moves = [...magic].map((key) => {
      const move = chip(block(key));
      move.dataset.key = key;
      return move;
    });
    $('#spell').replaceChildren(image('wand'), '=', ...moves);
    $('#spell').setAttribute('aria-label', t.magicRuns([...magic].map((key) => t.directions[key])));
  }
  if (times) {
    const rounds = Array.from({ length: times }, (_, i) => chip(i + 1));
    $('#spell').replaceChildren(image('loop'), ...rounds);
    $('#spell').setAttribute('aria-label', game.look ? t.codeRuns(times) : t.danceRuns(times));
  }
}

function chip(content) {
  const span = document.createElement('span');
  span.append(content);
  return span;
}

function render(message) {
  friends.progress(puzzle, program, guess);
  const full = program.length === puzzle.answer.length;
  const edited = program !== puzzle.initial;
  const ready = !running && (game.look ? guess !== null : full && edited && selected === null);
  document.body.className = ready ? 'ready' : '';
  $('#pip').src = 'bot.svg';
  movePip(puzzle.start);
  document.querySelectorAll('.trail,.suggest,.blocked').forEach((el) => el.classList.remove('trail', 'suggest', 'blocked'));
  if (game.look) renderGuess();
  if (puzzle.key !== undefined) openGate(false);
  $('#flag').hidden = guess === null;
  $('#code').replaceChildren();
  for (let i = 0; i < puzzle.answer.length; i++) {
    const slot = document.createElement(game.look ? 'span' : 'button');
    const key = program[i];
    slot.setAttribute('aria-label', t.slot(slotName(i), t.directions[key] ?? t.empty));
    if (puzzle.signs) slot.append(signImage(i));
    if (key) {
      slot.dataset.key = key;
      slot.append(block(key));
    }
    if (game.look) {
      slot.role = 'img';
      slot.classList.toggle('suggest', i === (footprints - 1) % program.length && !running);
    } else if (key) {
      slot.onclick = () => {
        const bumped = slot.classList.contains('blocked');
        selected = selected === i && !bumped ? null : i;
        render();
      };
    } else slot.disabled = true;
    slot.classList.toggle('selected', i === selected);
    slot.classList.toggle('next', i === program.length && selected === null && !running);
    $('#code').append(slot);
  }
  $('#undo').disabled = !history.length;
  $('#reset').disabled = !edited;
  $('#message').textContent = message || prompt(full);
}

function prompt(full) {
  if (game.look && guess === null) return t.guess;
  if (puzzle.signs && (selected !== null || !full)) return t.whichWay[selected ?? program.length];
  if (selected !== null) return puzzle.magic ? t.pickBlock : t.pickArrow;
  if (!game.look && puzzle.initial && program === puzzle.initial) return t.tapBug;
  if (full) return t.ready;
  return puzzle.magic ? t.addBlocks : t.addArrows;
}

function slotName(i) {
  return puzzle.signs ? t.signs[i] : t.step(i + 1);
}

function renderGuess() {
  const cells = [...$('#cells').children];
  cells.forEach((cell, p) => cell.setAttribute('aria-pressed', p === guess));
  if (guess !== null) move($('#flag'), guess);
  $('#flag').classList.toggle('held', guess === puzzle.start);
  if (running) return;
  const { path } = trace(puzzle, program, game);
  for (const { square } of path.slice(0, footprints)) cells[square].classList.add('trail');
  if (footprints) cells[path[footprints - 1].square].classList.add('suggest');
}

function add(key) {
  if (running) return;
  if (selected === null && program.length === puzzle.answer.length) {
    render(puzzle.signs ? t.changeRule : t.changeStep);
    return;
  }
  history.push(program);
  const i = selected ?? program.length;
  program = program.slice(0, i) + key + program.slice(i + 1);
  selected = null;
  tone({ L: 392, U: 494, D: 587, R: 659, M: 784 }[key]);
  if (lesson === null) return render();
  render($('#message').textContent); // Pip's words stay up while he moves.
  practise(i);
}

function footprint() {
  const last = program.length * (puzzle.times ?? 1);
  footprints = Math.min(footprints + 1, last);
  const key = program[(footprints - 1) % program.length];
  render(footprints < last ? t.pipGoes(footprints, key) : t.pipEnds(key));
  tone(880);
}

function hint() {
  if (game.look) return footprint();
  const i = [...puzzle.answer].findIndex((key, i) => key !== program[i]);
  selected = i >= 0 && i < program.length ? i : null;
  if (i < 0) return render(t.looksGood);
  const key = puzzle.answer[i];
  render(t.tryMove(slotName(i), key));
  $(`#arrows [data-key="${key}"]`).classList.add('suggest');
  tone(880);
}

function lock(on) {
  if (!on) hurry = false;
  running = $('main').inert = $('#help').disabled = $('#awards').disabled = $('#language').disabled = on;
}

// Moves Pip one square, and returns where he is.
async function walk(from, square, note) {
  $('#cells').children[from].classList.add('trail');
  movePip(square);
  tone(note);
  await wait(game.slide ? 150 : 490);
  if (square === puzzle.key && !$('#cells .taken')) {
    openGate(true);
    [784, 988, 1319].forEach((note, n) => setTimeout(() => tone(note, 0.3), n * 90));
    await wait(500);
  }
  return square;
}

async function run() {
  if (running) return;
  if (game.look && guess === null) return render(t.guessFirst);
  if (!program) return render(puzzle.magic ? t.blockFirst : t.arrowFirst);
  if (game.whole && program.length < puzzle.answer.length) return render(words.fillFirst);
  const { path, outcome, stop, wrong, bump } = trace(puzzle, program, game);
  const moves = outcome === 'blocked' ? [...path, { square: null, command: stop }] : path;
  lock(true);
  selected = null;
  render(t.go);
  const chips = $('#spell').querySelectorAll('span');
  let position = puzzle.start;
  await wait(320);
  for (const [i, { square, command }] of moves.entries()) {
    const slot = $('#code').children[command];
    const badge = slot.querySelector('small');
    const count = moves.slice(0, i + 1).filter((move) => move.command === command).length;
    const inner = puzzle.times
      ? chips[Math.floor(i / program.length)]
      : program[command] === 'M' && chips[count - 1];
    slot.classList.add('playing');
    if (inner) inner.classList.add('playing');
    if (badge) badge.textContent = count;
    if (square === null) {
      bonk(slot, stop, wrong, bump);
      if (inner) inner.classList.add('blocked');
      await wait(400);
    } else {
      position = await walk(position, square, 300 + command * 65 + count * 30);
    }
    if (inner) inner.classList.remove('playing');
    if (moves[i + 1]?.command !== command) {
      if (game.slide) await wait(280); // Pip rests, so each slide reads as one move.
      slot.classList.remove('playing');
      if (badge) badge.textContent = `×${game.repeat}`;
    }
  }
  if (game.look && position === guess) {
    $('#flag').hidden = true;
    $('#cells').children[position].append(item('star', t.star));
    return win();
  }
  if (outcome === 'goal') return win();
  lock(false);
  if (lesson !== null) {
    selected = null; // The lesson asks the player to tap the red step.
    return advance();
  }
  if (game.look) {
    $('#message').textContent = t.guessWrong;
    return;
  }
  if (outcome === 'missed') miss(wrong);
}

function miss(wrong) {
  if (puzzle.signs) {
    document.body.className = 'dizzy';
    [523, 440, 523, 440].forEach((note, n) => setTimeout(() => tone(note, 0.25), n * 140));
    $('#message').textContent = t.circles;
  } else if (wrong === null) {
    $('#code').children[program.length].classList.add('next');
    $('#message').textContent = t.goodStart;
  } else {
    $('#message').textContent = t.soClose;
  }
}

function bumpMessage(here, locked) {
  if (locked) return t.gateLocked;
  if (puzzle.signs) return here ? t.bonkRule : t.bonkOtherRule;
  if (here) return puzzle.magic ? t.bonkBlock : t.bonkArrow;
  return game.whole ? t.bonkOther : t.bonkEarlier;
}

// Shows the bump without a render, so Pip stays where it happened.
function bonk(slot, stop, wrong, { direction, locked }) {
  const [x, y] = MOVES[direction];
  $('#pip').style.setProperty('--x', x);
  $('#pip').style.setProperty('--y', y);
  $('#pip').src = 'bot-oops.svg';
  document.body.className = 'bonk';
  tone(180, 0.35);
  slot.classList.replace('playing', 'blocked');
  if (wrong === stop) {
    selected = stop;
    slot.classList.add('selected');
  }
  $('#message').textContent = bumpMessage(wrong === stop, locked);
}

function show(title, details, label, action, art = 'bot') {
  delete dialog.dataset.about;
  $('#reward').replaceChildren(...(art ? [image(art)] : []));
  $('#title').textContent = title;
  $('#details').replaceChildren(details);
  $('#next').hidden = !label;
  $('#next').textContent = label;
  $('#next').onclick = () => {
    dialog.close();
    action?.();
  };
  if (!dialog.open) dialog.showModal();
}

function unearned() {
  return levels.findIndex((_, i) => !earned.has(i));
}

// The normal levels earn a badge, and the super levels earn a trophy.
function award(g) {
  const mine = levelsOf(g);
  const count = mine.filter((i) => earned.has(i)).length;
  const [normal, hard] = [mine[0], mine.find(isSuper)].map(setDone);
  return `${hard ? '🏆' : normal ? '🏅' : '☆'} ${t.games[g].badge} · ${count}/${mine.length}`;
}

function setDone(i) {
  const first = i - (i % SET_SIZE);
  return levels.slice(first, first + SET_SIZE).every((_, n) => earned.has(first + n));
}

async function win() {
  if (lesson !== null) return graduate();
  const fresh = !earned.has(index);
  earned.add(index);
  remember('quest-stars', [...earned]);
  progress();
  cheer(fresh);
  if (friends.isRacing()) {
    friends.finish(game.look ? guess : program);
    await wait(700);
    lock(false);
    return friends.celebrate();
  }
  const complete = earned.size === levels.length;
  const badge = fresh && setDone(index);
  const prize = isSuper(index) ? t.superBadge(words.badge) : words.badge;
  const next = levels.findIndex((_, i) => i > index && !earned.has(i));
  const target = next >= 0 ? next : unearned();
  const nextGame = gameOf(complete ? index : target);
  await wait(700);
  lock(false);
  show(
    complete ? t.champion : badge ? t.prize(prize) : t.won,
    badge
      ? isSuper(index)
        ? t.earnedTrophy(prize)
        : t.earnedBadge(prize)
      : t.stars(earned.size, levels.length),
    complete
      ? t.playAgain
      : nextGame === gameOf(index)
        ? t.nextLevel
        : (isSuper(target) ? t.nextSuper : t.nextGame)(t.games[nextGame].name),
    () => (complete ? load((index + 1) % levels.length) : begin(target)),
    'star',
  );
  confetti();
}

async function graduate() {
  cheer(false);
  await wait(700);
  lock(false);
  const { learned } = words;
  leaveLesson();
  show(t.won, learned, t.playNow, null, 'star');
  if (sound) say(learned);
  confetti();
}

function cheer(fresh) {
  document.body.className = fresh ? 'won fresh' : 'won';
  [523, 659, 784, 1047].forEach((note, i) => setTimeout(() => tone(note, 0.4), i * 105));
}

function confetti() {
  for (let i = 0; i < 38; i++) {
    const piece = document.createElement('i');
    piece.style.background = ['#ffc12b', '#9167ff', '#16cf99', '#ff7575'][i % 4];
    dialog.append(piece);
    piece.animate(
      [
        { transform: 'translate(0,0)' },
        {
          transform: `translate(${Math.random() * 520 - 260}px,${Math.random() * -200 - 80}px) rotate(180deg)`,
        },
        { transform: `translate(${Math.random() * 600 - 300}px,320px) rotate(450deg)`, opacity: 0 },
      ],
      { duration: 950 + Math.random() * 600 },
    ).onfinish = () => piece.remove();
  }
}

tabs.forEach((tab, g) => {
  tab.append(document.createElement('span'));
  tab.onclick = () => {
    const mine = levelsOf(g);
    begin(mine.find((i) => !earned.has(i)) ?? mine[0]);
  };
});
$('#arrows').onclick = (e) => {
  const button = e.target.closest('button');
  if (button) add(button.dataset.key);
};
$('#undo').onclick = () => {
  program = history.pop();
  selected = null;
  render();
};
$('#reset').onclick = () => {
  history.push(program);
  program = puzzle.initial;
  selected = null;
  render();
};
// In a lesson, only the step's own target works, or any answer when Pip asks. Looking around needs just a
// tap on Next or the board.
$('.play').addEventListener(
  'click',
  (e) => {
    if (lesson === null || e.target.closest('#skip, #say')) return;
    const { look, try: asks } = puzzle.guide[lesson];
    if (!look && $('.point').contains(e.target)) return;
    if (asks && e.target.closest('#arrows button, #cells button')) return;
    e.stopPropagation();
    if (look && e.target.closest('#onward, #field, .point')) {
      tone(700);
      return advance();
    }
    tone(260);
    $('#hand').getAnimations().forEach((animation) => animation.cancel());
    $('#hand').animate([{ scale: 1 }, { scale: 1.5 }, { scale: 1 }], 400);
  },
  true,
);
// Runs after the target's own click. When Pip moves, the lesson goes on once he stops.
$('.play').onclick = (e) => {
  if (lesson === null || running) return;
  // Only a square can be a wrong answer here, because a wrong arrow makes Pip move.
  if (puzzle.guide[lesson].try && !$('.point').contains(e.target)) help();
  else advance();
};
$('#say').onclick = (e) => {
  e.stopPropagation();
  say($('#message').textContent);
};
$('#skip').onclick = (e) => {
  e.stopPropagation();
  leaveLesson();
};
window.onresize = pointHand;
document.fonts.ready.then(pointHand);
$('#run').onclick = run;
$('#hint').onclick = hint;
$('#close').onclick = () => dialog.close();
function showSound() {
  $('#sound').setAttribute('aria-pressed', sound);
  $('#waves').setAttribute('d', sound ? 'M16 8q4 4 0 8m3-11q7 7 0 14' : 'M17 10l5 5m0-5-5 5');
}
$('#sound').onclick = () => {
  sound = !sound;
  remember('quest-sound', sound);
  showSound();
  if (!sound) say(null);
  tone(700);
};
function speak(choice) {
  language = Object.hasOwn(texts, choice) ? choice : 'en';
  t = texts[language];
  document.documentElement.lang = language;
  document.querySelectorAll('[data-text]').forEach((el) => (el.textContent = t[el.dataset.text]));
  document.querySelectorAll('[data-label]').forEach((el) => el.setAttribute('aria-label', t[el.dataset.label]));
  tabs.forEach((tab, g) => (tab.querySelector('span').textContent = t.games[g].name));
  $('#pip').alt = t.pip;
  $('#language').textContent = t.other;
  $('#language').lang = language === 'en' ? 'th' : 'en';
  $('#language').setAttribute('aria-label', t.switchTo);
}
$('#language').onclick = () => {
  speak(language === 'en' ? 'th' : 'en');
  remember('quest-language', language);
  draw();
  friends.draw();
  tone(700);
};
$('#help').onclick = () => {
  const details = document.createDocumentFragment();
  const replay = document.createElement('button');
  replay.className = 'replay';
  replay.append(image('hand'), t.showMe);
  replay.onclick = () => {
    dialog.close();
    teach(gameOf(index));
  };
  details.append(words.help.join('\n'));
  if (!friends.isRacing()) details.append(replay);
  show(t.helpTitle(words.name), details, t.gotIt);
};
$('#awards').onclick = () =>
  show(
    t.myBadges,
    games.map((_, g) => award(g)).join('\n'),
    t.keepPlaying,
    null,
    'star',
  );
$('#level').onclick = () => {
  const choices = $('#levels').cloneNode(true);
  choices.removeAttribute('id');
  choices.className = 'choices';
  show(t.pickLevel, choices, t.back);
  document.querySelectorAll('.choices button').forEach(
    (button, i) =>
      (button.onclick = () => {
        dialog.close();
        $('#levels').children[i].click();
      }),
  );
};
document.onkeydown = (e) => {
  if (running || dialog.open || e.altKey || e.ctrlKey || e.metaKey) return;
  const key = keys[e.key];
  if (game.commands.includes(key)) {
    e.preventDefault();
    $(`#arrows [data-key="${key}"]`).click();
  }
  if (e.key === 'Backspace') $('#undo').click();
  // A focused button handles Enter itself.
  if (e.key === 'Enter' && !e.repeat && !e.target.closest('button')) {
    $(lesson !== null && puzzle.guide[lesson].look ? '#onward' : '#run').click();
  }
};
const friends = meetFriends({
  t: () => t,
  show,
  recall,
  remember,
  tone,
  confetti,
  hurry: () => (hurry = running),
  play: (i) => load(i),
  tiles: () =>
    tabs.map((tab) => {
      const tile = tab.cloneNode(true);
      tile.removeAttribute('aria-pressed');
      return tile;
    }),
});
['bot-oops', 'gate-open'].forEach((name) => image(name)); // Preload, so they show at once.
$('#total').textContent = levels.length;
showSound();
speak(recall('quest-language') ?? navigator.language.slice(0, 2));
begin(Math.max(unearned(), 0));
friends.arrive();
