import test from 'node:test';
import assert from 'node:assert/strict';
import { questionSchema } from '../../server/core/validation.js';
import {
  buildContentCatalogPackage,
  validatePack,
  verifyCatalogCoverage,
  wordlistPapers,
} from '../../scripts/content/manage.js';
import { readDataPackage } from '../../shared/packages/data-package.js';
import type { Question } from '../../shared/models/types.js';
import type { StoredPaper } from '../../server/modules/practice/service.js';

function mixedPack(count: number, before: number[]) {
  const english = { id: 'english', name: '英语', sortOrder: 1, description: '' };
  const word = questionSchema.parse({
    id: 'EN-V-000001',
    title: 'word',
    stemMarkdown: '单词',
    type: 'short_answer',
    answerMarkdown: '测试',
    status: 'pending',
  });
  const questions = Array.from({ length: count }, (_, index) => ({
    ...word,
    id: 'EN-V-' + String(index + 1).padStart(6, '0'),
    title: 'word-' + index,
  }));
  before.forEach((i, n) =>
    questions.splice(i, 0, {
      ...word,
      id: 'EN-G-' + String(n + 1).padStart(6, '0'),
      title: '语法' + n,
    }),
  );
  return validatePack({
    schemaVersion: 1,
    domains: [english],
    categories: [],
    tags: [],
    questions,
  });
}

for (const [count, before] of [
  [500, [0]],
  [500, [500]],
  [503, [1, 99, 499, 500]],
] as const)
  test(`wordlist partition coverage for ${count} words with ordinary cards at ${before}`, async () => {
    const data = mixedPack(count, [...before]);
    const originals = wordlistPapers(data);
    const packs = [{ name: 'english', data }];
    const opened = await readDataPackage(await buildContentCatalogPackage(packs));
    const parts = opened.payloads.map(
      (part) => part.data as { questions: Question[]; papers: StoredPaper[] },
    );
    assert.deepEqual(
      parts.map((p) => p.questions.length),
      [500, count + before.length - 500],
    );
    const papers = parts.flatMap((part) => part.papers);
    assert.deepEqual(
      papers.map((p) => [p.id, p.questionIds]),
      originals.map((p) => [p.id, p.questionIds]),
    );
    for (const part of parts) {
      const ids = new Set(part.questions.map((q) => q.id));
      for (const p of part.papers) {
        assert.ok(p.questionIds.every((id) => ids.has(id)));
        assert.deepEqual(
          p.snapshot.map((q) => q.id),
          p.questionIds,
        );
        assert.ok(opened.files.has('wordlists/english/' + p.id + '.md'));
      }
    }
    const removed = parts[0]!.papers.pop()!;
    assert.throws(() => verifyCatalogCoverage(opened, packs), /缺少 0 题、1 份/);
    parts[0]!.papers.push(removed);
    parts[0]!.papers.push(removed);
    assert.throws(() => verifyCatalogCoverage(opened, packs), /题集重复/);
    parts[0]!.papers.pop();
    removed.questionIds[0] = 'unknown';
    assert.throws(() => verifyCatalogCoverage(opened, packs), /引用不完整/);
  });
