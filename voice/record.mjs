// Records what Pip says in the English lessons, with a voice from Cloudflare Workers AI.
// Usage: node voice/record.mjs [--check], after `npx wrangler login`. It records only what is new, so run
// it whenever a lesson's words change. To change the voice, change SPEAKER. --check transcribes each clip.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { spoken } from './spoken.mjs';

const SPEAKER = 'luna'; // Or cora, thalia, and others: https://developers.cloudflare.com/workers-ai/models/aura-2-en/
const folder = new URL('.', import.meta.url);
const token = execFileSync('npx', ['--yes', 'wrangler', 'auth', 'token'], {
  encoding: 'utf8',
  env: { ...process.env, WRANGLER_HIDE_BANNER: 'true' },
}).trim().split(/\s+/).at(-1);
const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
const API = 'https://api.cloudflare.com/client/v4/accounts';

async function call(url, body) {
  const response = await fetch(url, body ? { method: 'POST', headers, body: JSON.stringify(body) } : { headers });
  if (!response.ok) throw new Error(`${response.status} ${await response.text()}`);
  return response;
}

const account = process.env.CLOUDFLARE_ACCOUNT_ID ?? (await (await call(API)).json()).result[0].id;
const readable = (text) => text.replaceAll('×2', 'times two').replace('Brrr, ice!', 'Ooh, ice! So cold!').replace('“if, then”', 'if... then').replaceAll('’', "'").replaceAll(/[“”]/g, '');

const clips = {};
let characters = 0;
for (const text of spoken('en')) {
  const words = readable(text);
  const name = `${createHash('sha256').update(`${SPEAKER}: ${words}`).digest('hex').slice(0, 10)}.mp3`;
  const file = new URL(name, folder);
  clips[text] = name;
  if (!existsSync(file)) {
    const audio = await call(`${API}/${account}/ai/run/@cf/deepgram/aura-2-en`, { text: words, speaker: SPEAKER, encoding: 'mp3' });
    writeFileSync(file, Buffer.from(await audio.arrayBuffer()));
    characters += words.length;
  }
  if (process.argv.includes('--check')) {
    const audio = readFileSync(file).toString('base64');
    const heard = await (await call(`${API}/${account}/ai/run/@cf/openai/whisper-large-v3-turbo`, { audio, language: 'en' })).json();
    console.log(`${words}\n  → ${heard.result.text.trim()}`);
  }
}
for (const name of readdirSync(folder)) {
  if (name.endsWith('.mp3') && !Object.values(clips).includes(name)) rmSync(new URL(name, folder));
}
writeFileSync(new URL('clips.mjs', folder), `// Made by record.mjs. The clip for each text that Pip can say.\nexport const clips = ${JSON.stringify(clips, null, 2)};\n`);
console.log(`${Object.keys(clips).length} clips, ${characters} new characters.`);
