import type { Question } from '../../../shared/models/types.js';
import { readDataPackage } from '../../../shared/packages/data-package.js';
import { prepareEnglishReverse } from '../../../shared/questions/english-reverse.js';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

/** List groups with at least one disjoint pair, including mixed groups in
 * which two cards already allow the same spelling but a third does not. */
export function disjointReversePrompts(questions: Question[]) {
  const groups = new Map<string, Array<{ id: string; headword: string; answers: string[] }>>();
  for (const { id, vocabulary: v } of questions) {
    if (!v || v.reverseEnabled === false) continue;
    const key = JSON.stringify([v.language, v.meaningPrompt.trim().normalize('NFC')]);
    const cards = groups.get(key) || [];
    const answers = v.acceptedAnswers.map((answer) => answer.trim().normalize('NFC').toLowerCase());
    cards.push({ id, headword: v.headword, answers });
    groups.set(key, cards);
  }
  return [...groups].flatMap(([key, cards]) => {
    const disjoint = cards.some((left, index) =>
      cards
        .slice(index + 1)
        .some((right) => !left.answers.some((answer) => right.answers.includes(answer))),
    );
    if (!disjoint) return [];
    const [language, meaningPrompt] = JSON.parse(key);
    return [{ language, meaningPrompt, cards }];
  });
}

export function auditReversePrompts(source: Question[], prepared = prepareEnglishReverse(source)) {
  return {
    original: disjointReversePrompts(source),
    unresolved: disjointReversePrompts(prepared),
    disabledForReview: prepared
      .filter(
        (q, i) =>
          q.vocabulary?.reverseEnabled === false && source[i]?.vocabulary?.reverseEnabled !== false,
      )
      .map((q) => ({ id: q.id, headword: q.vocabulary!.headword })),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const path = process.argv[2];
  if (!path) throw new Error('请指定内容包 JSON 或分享 ZIP 路径');
  const bytes = await readFile(path);
  const questions = path.toLowerCase().endsWith('.zip')
    ? (await readDataPackage(bytes)).payloads.flatMap(
        (part) => (part.data as { questions: Question[] }).questions,
      )
    : JSON.parse(bytes.toString('utf8')).questions;
  console.log(JSON.stringify(auditReversePrompts(questions), null, 2));
}
