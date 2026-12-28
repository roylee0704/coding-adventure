# Code Quest

[Play on GitHub Pages](https://roylee0704.github.io/coding-adventure/)

Help Pip reach the star without bumping into rocks. These nine games each have five puzzles for ages 6–7, and five harder super levels.

- **Star Trail:** Tap arrows in order, then tap **Run** to watch Pip follow your code.
- **Bug Fix:** One arrow points the wrong way. Tap it, then choose a replacement.
- **Loop Land:** Each arrow runs twice. Try counting the squares in pairs.
- **Look Ahead:** Read Pip's code and tap the square where you think he will stop. Then tap **Run** to check.
- **Key Quest:** The gate stays locked until Pip has been to the key.
- **Magic Move:** The wand block runs a short list of moves. Use it to fit your code into fewer steps.
- **Ice Slide:** Each arrow slides Pip until a rock, the edge, or the star stops him.
- **Dance Party:** Write a short dance. Pip repeats the whole dance once for each number under it.
- **Garden Rules:** Give each sign an arrow. Pip walks straight until he meets a sign, then follows its rule.

Levels 6 to 10 of each game are super levels, on the yellow buttons. Some have longer code. Others mix ideas: Bug Fix hides two bugs, Look Ahead repeats its code, Loop Land, Magic Move and Ice Slide add a key and a gate, and Garden Rules adds a fourth sign.

Each game starts with level 0, a short lesson. Pip explains the idea, aloud in English, and a hand points at what to tap. Pip does each arrow as soon as it is tapped, and then he asks the player to find one alone. It opens the first time a player tries a game. **Skip** leaves it, and the **0** button or **?** plays it again. Lessons earn no stars.

Play in English or Thai. The game starts in the browser's language, and the **ไทย** / **EN** button at the top switches it.

## Play together

Two to four friends can race to solve the same puzzle. Tap the button with two people, pick an animal, and make a room. Friends join by typing its four-digit number, or by opening the same link.

The host picks a game, and everyone gets the same puzzle after a countdown. The bar shows how far each friend is. The first to reach the star wins a star for the room, and the others can keep going, now with **Hint**. If the host leaves, the next player picks.

There are no accounts, names, or chat. The browser makes a random player id and keeps it, so a player who reloads gets their place back. A room is forgotten about ten minutes after everyone has gone.

## Tips

Tap **Hint** for the next move, or **?** for a reminder of the game you are in. On a phone, swipe the row of games to see them all. Use the number buttons to replay any puzzle. Each puzzle earns one star, and finishing the first five in a game earns a badge. Finishing the super levels earns a trophy. On a keyboard, use the arrow keys to add steps or rules, **M** for the wand, **Backspace** to undo, and **Enter** to run. In Look Ahead, use **Tab** to move between squares and **Enter** to choose one. The game reopens at your first unfinished puzzle. Stars, finished lessons, the language, and the sound setting stay in the current browser. The game has no sign-in, ads, or analytics. Only racing uses a server, which gets the player id, the animal, and the moves.

## Run locally

From this folder, run `python3 -m http.server 8000` and open <http://localhost:8000>. No build step is needed.

To race on your computer, also run `npx wrangler dev` in `server/`. The page uses that server when it is opened on `localhost`. Use a second browser or a private window as the second player.

Run `node --test` with Node.js 22 to check movement, how programs end, and that every puzzle is fair: one shortest solution, one repair for each bug puzzle, a gate that needs its key, slots that need the wand, one winning dance, and one winning set of rules.

`race.mjs` has the rules of a room, and `server/worker.mjs` runs them on Cloudflare, with one Durable Object for each room. With a server running, `node server/check.mjs` plays a whole race against it. To publish the server, run `npx wrangler deploy` in `server/`, and then `node server/check.mjs <its address>`. The page finds it through `SERVER` in `friends.mjs`.

Pip's English voice is recorded in `voice/`. When the words of a lesson change, run `node voice/record.mjs` to record the new ones. It needs a Cloudflare account and costs a few cents.

All the words are in `text.mjs`, once per language, and the tests check that both languages have every text.

Nunito and the Thai letters of Mali are bundled under the SIL Open Font License ([Nunito](OFL.txt), [Mali](OFL-Mali.txt)).
