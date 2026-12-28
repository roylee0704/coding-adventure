import { texts } from '../text.mjs';

// Everything Pip says aloud in the lessons of this language.
export function spoken(language) {
  const { oops, games } = texts[language];
  return [...new Set([oops, ...games.flatMap(({ lesson, learned }) => [...lesson, learned])])];
}
