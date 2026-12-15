import type { Question } from '../models/types.js';

type Choice = Pick<
  Question,
  'id' | 'type' | 'options' | 'correctAnswers' | 'answerMarkdown' | 'explanationMarkdown'
>;
type RandomIndex = (size: number) => number;
const letters = 'ABCD';
const combinations = [
  [],
  ['A', 'B', 'C', 'D'],
  ['AB', 'CD', 'AC', 'BD', 'AD', 'BC'],
  ['ABC', 'BCD', 'ACD', 'ABD'],
];

function shuffle<T>(items: T[], random: RandomIndex) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = random(i + 1);
    [items[i], items[j]] = [items[j]!, items[i]!];
  }
  return items;
}

function answerText(options: Question['options'], answers: string[]) {
  return answers
    .map((key) => key + '：' + options.find((option) => option.key === key)?.text)
    .join('；');
}

// Only reorder the reviewed four-option catalogs whose answers were generated
// from the current keys. Preserve manual texts and all unrelated questions.
function eligible(q: Choice) {
  return (
    /^(COMPUTER|ENGLISH|JAPANESE|CHINESE|DRIVING|GEOGRAPHY|PHYSICS|CHEMISTRY|MEDICINE|PSYCHOLOGY|ECONOMICS)-COMMON-202610-[A-Z-]+-\d{3}$/.test(
      q.id,
    ) &&
    (q.type === 'single_choice' || q.type === 'multiple_choice') &&
    q.options.map((option) => option.key).join('') === letters &&
    q.correctAnswers.length >= 1 &&
    q.correctAnswers.length <= 3 &&
    q.correctAnswers.every((key) => /^[A-D]$/.test(key)) &&
    new Set(q.correctAnswers).size === q.correctAnswers.length &&
    answerText(q.options, q.correctAnswers) === q.answerMarkdown
  );
}

function cyclic(sequence: string[]) {
  // Four identical keys, or three consecutive repeats of a short pattern.
  for (let period = 1; period <= 4; period++) {
    let equal = 0;
    for (let i = period; i < sequence.length; i++) {
      equal = sequence[i] === sequence[i - period] ? equal + 1 : 0;
      if (equal >= (period === 1 ? 3 : period * 2)) return true;
    }
  }
  return false;
}

export function checkChoiceDistribution(rows: Pick<Choice, 'type' | 'correctAnswers'>[]) {
  const errors: string[] = [];
  for (const size of [1, 2, 3]) {
    const sequence = rows
      .filter((q) => q.type.endsWith('_choice') && q.correctAnswers.length === size)
      .map((q) => [...q.correctAnswers].sort().join(''));
    const counts = combinations[size]!.map(
      (pattern) => sequence.filter((key) => key === pattern).length,
    );
    const positions = [...letters].map(
      (letter) => sequence.filter((key) => key.includes(letter)).length,
    );
    if (
      Math.max(...counts) - Math.min(...counts) > 1 ||
      Math.max(...positions) - Math.min(...positions) > 1
    )
      errors.push(`${size} 个正确选项的题目答案位置不均衡`);
    if (cyclic(sequence)) errors.push(`${size} 个正确选项的题目存在连续重复或周期`);
  }
  return errors;
}

function balancedKeys(count: number, size: number, random: RandomIndex) {
  // Complementary pairs keep the marginal positions balanced even if the
  // number of two-answer questions is not divisible by six.
  const labels = shuffle([...letters], random);
  const patterns = combinations[size]!.map((pattern) =>
    [...pattern]
      .map((key) => labels[letters.indexOf(key)]!)
      .sort()
      .join(''),
  );
  const keys = Array.from({ length: count }, (_, i) => patterns[i % patterns.length]!);
  // Repair only the offending suffix. Restarting a whole 500-row shuffle
  // for each short run would be prohibitively expensive.
  for (let attempt = 0; attempt < 20; attempt++) {
    shuffle(keys, random);
    for (let i = 3; i < keys.length; i++) {
      if (!cyclic(keys.slice(Math.max(0, i - 11), i + 1))) continue;
      const j = keys.findIndex(
        (candidate, index) =>
          index > i && !cyclic([...keys.slice(Math.max(0, i - 11), i), candidate]),
      );
      if (j < 0) break;
      [keys[i], keys[j]] = [keys[j]!, keys[i]!];
    }
    if (!cyclic(keys)) break;
  }
  return keys;
}

function remapExplanation(q: Choice, mapping: Map<string, string>) {
  let text = q.explanationMarkdown
    .replace(
      '其他项分别缺be、误用原形或混用进行形式',
      '其他项存在缺be、误用原形或混用进行形式的问题',
    )
    .replace('其余项分别是否定许可、无经验和使役被动', '其余项涉及否定许可、无经验和使役被动')
    .replace('其余分别属于知觉、记忆和生物节律', '其余涉及知觉、记忆和生物节律');
  // Ordinal references occur in authored ABC answers. Spell out their labels
  // first, then translate all labels simultaneously. Never touch SI units or
  // variables in STEM catalogs, nor the two compared people in Japanese.
  if (q.correctAnswers.join('') === 'ABC')
    text = text.replace(/前三项|A至C/g, 'A、B、C').replace(/最后一项|最后一种/g, 'D');
  if (/^(PHYSICS|CHEMISTRY|MEDICINE|COMPUTER)-/.test(q.id)) return text;
  return text.replace(/(?<![A-Za-z0-9])([ABCD])(?![A-Za-z0-9]|更高)/g, (letter) =>
    mapping.get(letter)!,
  );
}

/** A fresh result for the new catalog or attempt. Existing answer sheets and
 * saved paper snapshots keep their own labels for grading and migration. */
export function layoutCommonChoices<T extends Choice>(rows: T[], random: RandomIndex): T[] {
  const sequences = new Map<number, string[]>();
  const choices = rows.filter(eligible);
  if (!choices.length) return rows;
  for (const size of [1, 2, 3]) {
    const count = choices.filter((q) => q.correctAnswers.length === size).length;
    if (count) sequences.set(size, balancedKeys(count, size, random));
  }
  return rows.map((q) => {
    if (!eligible(q)) return q;
    const correctAnswers = [...sequences.get(q.correctAnswers.length)!.pop()!];
    const right = shuffle([...correctAnswers], random);
    const wrong = shuffle(
      [...letters].filter((key) => !correctAnswers.includes(key)),
      random,
    );
    const mapping = new Map(
      q.options.map(({ key }) => [key, (q.correctAnswers.includes(key) ? right : wrong).pop()!]),
    );
    const options = q.options
      .map((option) => ({ ...option, key: mapping.get(option.key)! }))
      .sort((a, b) => a.key.localeCompare(b.key));
    return {
      ...q,
      options,
      correctAnswers,
      answerMarkdown: answerText(options, correctAnswers),
      explanationMarkdown: remapExplanation(q, mapping),
    };
  });
}
