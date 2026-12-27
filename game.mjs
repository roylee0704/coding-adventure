import { levels, step } from './levels.mjs';

const $ = (selector) => document.querySelector(selector);
const games = [...document.querySelectorAll('nav button')];
const directions = { L: 'Left', U: 'Up', D: 'Down', R: 'Right' };
const missions = [
  'Help Pip reach the star!',
  'Fix one arrow to reach the star!',
  'Each arrow moves Pip twice!',
];
const badges = ['Trail Scout', 'Bug Detective', 'Loop Wizard'];
const dialog = $('dialog');
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let index,
  game,
  puzzle,
  program,
  selected,
  running = false;
let history = [];
let audio;
let sound = true;
let earned = new Set();
try {
  earned = new Set(JSON.parse(localStorage.getItem('quest-stars') || '[]'));
} catch {
  /* Private browsing may disable storage. */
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

function image(name, alt = '') {
  const img = new Image();
  img.src = name + '.svg';
  img.alt = alt;
  return img;
}

function arrow() {
  const icon = $('#arrow').content.cloneNode(true);
  if (game === 2) {
    const repeat = document.createElement('small');
    repeat.textContent = '×2';
    icon.append(repeat);
  }
  return icon;
}

function move(position) {
  $('#pip').style.left = `${(position % 5) * 20}%`;
  $('#pip').style.top = `${Math.floor(position / 5) * 25}%`;
}

function progress() {
  $('#score').textContent = earned.size;
  $('#levels').replaceChildren();
  for (let i = game * 5; i < game * 5 + 5; i++) {
    const button = document.createElement('button');
    button.setAttribute('aria-label', `Level ${(i % 5) + 1}${earned.has(i) ? ', done' : ''}`);
    button.setAttribute('aria-current', i === index);
    if (earned.has(i)) button.append(image('star', 'Done'));
    else button.textContent = (i % 5) + 1;
    button.onclick = () => load(i);
    $('#levels').append(button);
  }
}

function load(i) {
  if (running) return;
  index = i;
  game = Math.floor(i / 5);
  puzzle = levels[i];
  program = puzzle.initial;
  selected = null;
  history = [];
  games.forEach((button, j) => button.setAttribute('aria-pressed', j === game));
  $('#mission').textContent = missions[game];
  $('#level').textContent = `Level ${(i % 5) + 1}`;
  $('#reset').lastChild.textContent = game === 1 ? 'Reset' : 'Clear';
  $('#cells').replaceChildren();
  for (let p = 0; p < 20; p++) {
    const cell = document.createElement('div');
    if (puzzle.rocks.includes(p)) cell.append(image('rock', 'Rock'));
    if (puzzle.goal === p) {
      const star = image('star', 'Star');
      star.className = 'star';
      cell.append(star);
    }
    $('#cells').append(cell);
  }
  $('#arrows').replaceChildren();
  for (const [key, name] of Object.entries(directions)) {
    const button = document.createElement('button');
    button.dataset.key = key;
    button.setAttribute('aria-label', name);
    button.append(arrow());
    $('#arrows').append(button);
  }
  render();
  progress();
}

function render(message) {
  move(puzzle.start);
  document.querySelectorAll('.trail,.suggest').forEach((el) => el.classList.remove('trail', 'suggest'));
  $('#code').replaceChildren();
  for (let i = 0; i < puzzle.answer.length; i++) {
    const slot = document.createElement('button');
    const key = program[i];
    slot.setAttribute('aria-label', `Step ${i + 1}: ${directions[key] || 'empty'}`);
    if (key) {
      slot.dataset.key = key;
      slot.append(arrow());
      slot.onclick = () => {
        selected = selected === i ? null : i;
        render();
      };
    } else slot.disabled = true;
    slot.classList.toggle('selected', i === selected);
    $('#code').append(slot);
  }
  $('#undo').disabled = !history.length;
  $('#reset').disabled = program === puzzle.initial;
  const full = program.length === puzzle.answer.length;
  $('#message').textContent =
    message ||
    (selected !== null
      ? 'Pick a new arrow.'
      : game === 1 && !history.length
        ? 'Tap the arrow you want to fix.'
        : full
          ? 'Ready? Tap Run!'
          : 'Tap arrows to add steps.');
}

function add(key) {
  if (running) return;
  if (selected === null && program.length === puzzle.answer.length) {
    render('Tap a step to change it.');
    return;
  }
  history.push(program);
  const i = selected ?? program.length;
  program = program.slice(0, i) + key + program.slice(i + 1);
  selected = null;
  tone({ L: 392, U: 494, D: 587, R: 659 }[key]);
  render();
}

function hint() {
  const i = [...puzzle.answer].findIndex((key, i) => key !== program[i]);
  selected = i >= 0 && i < program.length ? i : null;
  if (i < 0) return render('Looks good! Tap Run.');
  const key = puzzle.answer[i];
  render(`Step ${i + 1}: try ${directions[key].toLowerCase()}!`);
  $(`#arrows [data-key="${key}"]`).classList.add('suggest');
  tone(880);
}

async function run() {
  if (running) return;
  if (!program) return hint();
  running = true;
  $('main').inert = true;
  $('#help').disabled = $('#awards').disabled = true;
  selected = null;
  render('Go, Pip, go!');
  let position = puzzle.start;
  await wait(320);
  for (let i = 0; i < program.length; i++) {
    const slot = $('#code').children[i];
    slot.classList.add('playing');
    for (let count = 0; count < (game === 2 ? 2 : 1); count++) {
      const next = step(position, program[i], puzzle.rocks);
      if (next === null) {
        $('#pip').animate([{ translate: '-7px' }, { translate: '7px' }, { translate: '0' }], {
          duration: 180,
          iterations: 2,
        });
        tone(180, 0.35);
        slot.classList.add('blocked');
        $('#message').textContent = 'Oops! Change the red step.';
        break;
      }
      $('#cells').children[position].classList.add('trail');
      position = next;
      move(position);
      tone(330 + i * 65 + count * 30);
      await wait(490);
    }
    slot.classList.remove('playing');
    if (position === puzzle.goal || slot.classList.contains('blocked')) break;
  }
  $('main').inert = false;
  $('#help').disabled = $('#awards').disabled = false;
  running = false;
  if (position === puzzle.goal) win();
  else if (!$('#code .blocked'))
    $('#message').textContent =
      program.length < puzzle.answer.length ? 'Add another step!' : 'Try changing an arrow.';
}

function show(title, details, label, action, art = 'bot') {
  $('#reward').replaceChildren(image(art));
  $('#title').textContent = title;
  $('#details').replaceChildren(details);
  $('#next').textContent = label;
  $('#next').onclick = () => {
    dialog.close();
    action?.();
  };
  dialog.showModal();
}

function badgeCount(g) {
  return levels.slice(g * 5, g * 5 + 5).filter((_, i) => earned.has(g * 5 + i)).length;
}

function win() {
  const fresh = !earned.has(index);
  earned.add(index);
  try {
    localStorage.setItem('quest-stars', JSON.stringify([...earned]));
  } catch {
    /* Keep playing in memory. */
  }
  progress();
  [523, 659, 784, 1047].forEach((note, i) => setTimeout(() => tone(note, 0.4), i * 105));
  const complete = earned.size === levels.length;
  const badge = fresh && badgeCount(game) === 5;
  const next = levels.findIndex((_, i) => i > index && !earned.has(i));
  const target = next >= 0 ? next : levels.findIndex((_, i) => !earned.has(i));
  show(
    complete ? 'Coding champion!' : badge ? badges[game] + '!' : 'You did it!',
    badge ? `You earned the ${badges[game]} badge!` : `Pip got the star! ${earned.size} of 15 stars.`,
    complete ? 'Play again' : 'Next level →',
    () => load(complete ? (index + 1) % levels.length : target),
    'star',
  );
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

games.forEach(
  (button, g) =>
    (button.onclick = () => {
      const first = levels.findIndex((_, i) => Math.floor(i / 5) === g && !earned.has(i));
      load(first < 0 ? g * 5 : first);
    }),
);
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
$('#run').onclick = run;
$('#hint').onclick = hint;
$('#close').onclick = () => dialog.close();
$('#sound').onclick = () => {
  sound = !sound;
  $('#sound').setAttribute('aria-pressed', sound);
  $('#waves').setAttribute('d', sound ? 'M16 8q4 4 0 8m3-11q7 7 0 14' : 'M17 10l5 5m0-5-5 5');
  tone(700);
};
$('#help').onclick = () =>
  show(
    'How to play',
    'Tap arrows to tell Pip where to go. Avoid the rocks.\nTap Run to watch Pip move.\nTap a step to change it. Try Hint if you need help.',
    'Got it!',
  );
$('#awards').onclick = () =>
  show(
    'My badges',
    badges
      .map((name, g) => `${badgeCount(g) === 5 ? '🏅' : '☆'} ${name} · ${badgeCount(g)}/5`)
      .join('\n'),
    'Keep playing',
    null,
    'star',
  );
$('#level').onclick = () => {
  const choices = $('#levels').cloneNode(true);
  choices.removeAttribute('id');
  choices.className = 'choices';
  show('Pick a level', choices, 'Back');
  document.querySelectorAll('.choices button').forEach(
    (button, i) =>
      (button.onclick = () => {
        dialog.close();
        load(game * 5 + i);
      }),
  );
};
document.onkeydown = (e) => {
  if (running || dialog.open || e.altKey || e.ctrlKey || e.metaKey) return;
  const key = Object.keys(directions).find((k) => 'Arrow' + directions[k] === e.key);
  if (key) {
    e.preventDefault();
    add(key);
  }
  if (e.key === 'Backspace') $('#undo').click();
};
load(0);
