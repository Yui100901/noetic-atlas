import test from 'node:test';
import assert from 'node:assert/strict';
import { questionSchema } from '../../server/core/validation.js';
import { GLOBAL_KNOWLEDGE_TAGS } from '../../shared/questions/knowledge-tags.js';
import { validatePack } from '../../scripts/content/manage.js';
import { materializeContentSets } from '../../scripts/content/question-sets.mjs';

test('code-reading inference requires evidence and keeps question and paper tags in sync', () => {
  const tag = 'method-code-reading';
  const domains = ['mechanics', 'circuits', 'control', 'computer-science'].map((id, i) => ({
    id,
    name: '领域' + i,
    description: '',
    sortOrder: i,
  }));
  const categories = domains.map(({ id, name }, i) => ({
    id: 'topic-' + i,
    domainId: id,
    name,
    parentId: null,
    description: '',
    sortOrder: i,
  }));
  const cases = [
    ['减速器的输出转矩', '已知输入转矩与传动比，求输出转矩。', 0, false],
    ['分压器的输出电压', '写出电路输出电压的表达式。', 1, false],
    ['控制系统输出', '阶跃输入作用下，输出信号如何变化？', 2, false],
    ['执行器饱和', '系统运行中输出受限的原因是什么？', 2, false],
    ['输入输出设备', '显示器属于哪类外设？', 3, false],
    ['程序输出', '以下程序运行后输出什么？', 3, true],
    ['计算输出值', '```python\nprint(1+2)\n```', 0, true],
    ['输出内容', 'console.log(1 + 2)', 1, true],
    ['手动指定', '求输出转矩。', 0, true],
  ] as const;
  const questions = cases.map(([title, stemMarkdown, index], i) =>
    questionSchema.parse({
      id: 'exercise-' + i,
      title,
      stemMarkdown,
      type: 'short_answer',
      answerMarkdown: '参考答案',
      status: 'pending',
      categoryIds: [categories[index]!.id],
      tagIds: i === cases.length - 1 ? [tag] : [],
    }),
  );
  const raw = materializeContentSets({
    schemaVersion: 1,
    domains,
    categories,
    tags: GLOBAL_KNOWLEDGE_TAGS.filter((t) => t.id === tag),
    questions,
    questionSets: [{ id: 'mixed', name: '跨学科', questionIds: questions.map((q) => q.id) }],
  });
  const result = validatePack(raw);
  for (const [i, [title, , , expected]] of cases.entries()) {
    assert.equal(result.questions[i]!.tagIds.includes(tag), expected, title);
    assert.deepEqual(result.papers[0]!.snapshot[i]!.tagIds, result.questions[i]!.tagIds);
  }
  const engineering = validatePack({
    ...raw,
    tags: [],
    questions: questions.slice(0, 4),
    papers: [],
  });
  assert.equal(!!engineering.tags.find((t) => t.id === tag), false);
});
