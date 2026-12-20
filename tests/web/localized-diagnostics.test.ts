import assert from 'node:assert/strict';
import test from 'node:test';
import { questionSchema } from '../../server/core/validation.js';
import { inspectQuestionQuality } from '../../server/modules/content-quality/rules.js';
import { assertExportAllowed } from '../../server/modules/transfer/export-preflight.js';
import { exportBudget } from '../../shared/packages/export-budget.js';
import { applyLocale, systemText } from '../../web/shared/i18n/locale';
import { interruptedPdfRequest, pdfDiagnostic } from '../../web/shared/media/pdf-diagnostics';
import {
  qualityContext,
  qualityEvidence,
  qualityMessage,
  qualitySuggestion,
  rubricDiagnostic,
} from '../../web/shared/i18n/quality';

const stamp = '2026-11-03T00:00:00.000Z';
const input = {
  id: 'GRADING-DIAGNOSTIC',
  title: 'Example quality evidence',
  type: 'short_answer',
  stemMarkdown: 'Explain $\\noCmd{x}$',
  answerMarkdown: '$\\noCmd{4}$',
  gradingRequirements:
    '1. Explain a transaction.\n2.\n\n- ...\n\n' + '```ts\nconst example = "题目 $& {0}";',
  sourceRefs: [],
  categoryIds: ['cs-core'],
  status: 'published',
  createdAt: stamp,
  updatedAt: stamp,
  mathEnabled: true,
};

test('each scanner header and line number follows the UI, including stored AI review snapshots', async (t) => {
  const findings = inspectQuestionQuality(questionSchema.parse(input));
  const format = findings.find((entry) => entry.rule === 'rubric_format')!;
  const math = findings.find((entry) => entry.rule === 'math_syntax')!;
  assert.ok(format && math);
  assert.equal(qualityEvidence(format), format.evidence);
  const snapshot =
    '系统质量复核上下文（非用户反馈）\n' +
    format.message +
    '\n证据：' +
    format.evidence +
    '\n建议：' +
    format.suggestion;
  assert.equal(qualityContext(format.rule, snapshot), snapshot);
  t.after(() => applyLocale('zh-CN'));
  await applyLocale('en');
  assert.equal(rubricDiagnostic('列表项没有内容（第2行）'), 'Empty list item (line 2)');
  assert.equal(qualityMessage(format), 'Grading criteria have formatting issues');
  const preview = qualityEvidence(format);
  assert.match(preview, /Line 2 \(empty_list_item\): Empty list item/);
  assert.match(preview, /Line 4 \(punctuation_only_prose\): Item contains only punctuation/);
  assert.match(preview, /Line 6 \(unclosed_fence\): Unclosed code fence/);
  const source = 'const example = "题目 $& {0}";';
  assert.ok(preview.includes(source));
  assert.doesNotMatch(preview.replace(source, ''), /\p{Script=Han}|\.:/u);
  const context = qualityContext(format.rule, snapshot);
  assert.ok(context.includes(preview));
  assert.doesNotMatch(context.replace(source, ''), /\p{Script=Han}/u);
  assert.equal(qualityMessage(math), 'Could not render a formula in Prompt, Reference answer');
  const positions = qualityEvidence(math);
  assert.match(positions, /Prompt \(line 1, position 8\)/);
  assert.match(positions, /Reference answer \(line 1, position 0\)/);
  assert.doesNotMatch(positions, /\p{Script=Han}/u);
  assert.equal(
    systemText('题干、选项 A中的公式未能排版'),
    'Could not render a formula in Prompt, Option A',
  );
  assert.doesNotMatch(
    qualityMessage({ rule: 'structure', message: format.message + '；' + math.message }),
    /\p{Script=Han}/u,
  );
  assert.doesNotMatch(
    qualitySuggestion(format.suggestion + '\n' + math.suggestion),
    /\p{Script=Han}/u,
  );
});

test('evidence translation respects raw snippets even when they exactly match a UI phrase', async (t) => {
  t.after(() => applyLocale('zh-CN'));
  await applyLocale('en');
  for (const rule of [
    'user_feedback',
    'concept_prompt_leak',
    'vocabulary_prompt_leak',
    'vocabulary_metadata',
    'exact_duplicate',
    'conflicting_answers',
    'reference_placeholder',
    'redundant_stem',
  ] as const) {
    assert.equal(qualityEvidence({ rule, evidence: '知识题库' }), '知识题库');
  }
  const user = '正确；错误；知识题库 $& {0}';
  assert.ok(qualityMessage({ rule: 'user_feedback', message: '用户反馈：' + user }).endsWith(user));
  assert.equal(
    qualityEvidence({
      rule: 'answer_explanation_conflict',
      evidence: '答案文字：正确；保存判定：false',
    }),
    'Answer text: 正确. Saved value: False',
  );
  assert.equal(
    qualityEvidence({
      rule: 'duplicate_options',
      evidence: '选项 A 与 B：知识题库\n选项 A 与 C：正确',
    }),
    'Options A and B: 知识题库\nOptions A and C: 正确',
  );
  assert.equal(
    qualityEvidence({ rule: 'template_placeholder', evidence: '位置 2：知识题库\n位置 5：正确' }),
    'Position 2: 知识题库\nPosition 5: 正确',
  );
  assert.equal(
    qualityEvidence({
      rule: 'structure',
      evidence: 'options.0：列表项没有内容\ntitle：条目只有字段标签，缺少对应内容',
    }),
    'options.0: Empty list item\ntitle: Field label without content',
  );
});

test('PDF diagnostics follow the reader language and only interrupted requests can retry', async (t) => {
  const password = Object.assign(new Error('No password given'), { name: 'PasswordException' });
  const invalid = Object.assign(new Error('Invalid PDF structure.'), {
    name: 'InvalidPDFException',
  });
  const network = new TypeError('Failed to fetch');
  assert.equal(interruptedPdfRequest(network), true);
  for (const error of [
    password,
    invalid,
    new Error('Failed to fetch'),
    new TypeError('Invalid PDF structure.'),
  ]) {
    assert.equal(interruptedPdfRequest(error), false);
  }
  for (const name of [
    'Failed to fetch',
    'Load failed',
    'NetworkError when attempting to fetch resource.',
  ]) {
    assert.match(pdfDiagnostic(name), /连接中断/);
  }
  assert.match(pdfDiagnostic(password), /需要密码/);
  assert.match(pdfDiagnostic(invalid), /文件结构无效/);
  assert.equal(pdfDiagnostic('EIO: sample.pdf'), 'EIO: sample.pdf');
  t.after(() => applyLocale('zh-CN'));
  await applyLocale('en');
  assert.match(systemText(pdfDiagnostic(password)), /requires a password/);
  assert.match(systemText(pdfDiagnostic(invalid)), /invalid structure/);
  assert.match(systemText(pdfDiagnostic(network)), /connection was lost/);
  assert.equal(systemText(pdfDiagnostic('Failed to fetch')), systemText(pdfDiagnostic(network)));
  assert.equal(systemText(pdfDiagnostic('EIO: sample.pdf')), 'EIO: sample.pdf');
});

test('restore errors localize nested storage failures and preserve recovery identifiers', async (t) => {
  const prefix = '恢复失败，原数据已保留，应用可继续使用。恢复前副本：';
  const source = prefix + 'qa-original。数据库提交校验失败';
  assert.equal(systemText(source), source);
  t.after(() => applyLocale('zh-CN'));
  await applyLocale('en');
  assert.match(systemText(source), /qa-original\. Database commit verification failed$/);
  assert.match(
    systemText(prefix + 'qa-original。写入的数据库副本不完整'),
    /qa-original\. Incomplete database copy$/,
  );
  assert.match(
    systemText(prefix + 'qa-original。SQLite 备份校验失败：不是 SQLite 3 数据库文件'),
    /qa-original\. SQLite backup validation failed: This is not a SQLite 3 database$/,
  );
  assert.match(
    systemText(prefix + '知识题库。ENOSPC: unknown device'),
    /知识题库\. ENOSPC: unknown device$/,
  );
  assert.equal(
    systemText('SQLite 备份校验失败：记录主键与内容不一致：drafts'),
    'SQLite backup validation failed: Record key differs from content: drafts',
  );
});

test('a late export rejection translates all reasons, recommendations and the final hint', async (t) => {
  const report = exportBudget({
    questionCount: 51000,
    attachmentBytes: 454000000,
    jsonBytes: 503024000,
    largestFileBytes: 104857601,
    fileCount: 50000,
    payloadCount: 3000,
  });
  assert.ok(report.reasons.length >= 5);
  let detail = '';
  assert.throws(
    () => assertExportAllowed(report),
    (error) => {
      if (!(error instanceof Error)) return false;
      detail = error.message;
      return true;
    },
  );
  assert.equal(systemText(detail), detail);
  t.after(() => applyLocale('zh-CN'));
  await applyLocale('en');
  const rendered = systemText(detail);
  assert.doesNotMatch(rendered, /\p{Script=Han}/u);
  assert.ok(rendered.includes('51000'));
  assert.match(rendered, /Use the export method suggested below\.$/);
  for (const reason of report.reasons) assert.ok(rendered.includes(systemText(reason)));
  for (const link of report.recommendations)
    assert.doesNotMatch(systemText(link.label), /\p{Script=Han}/u);
  assert.equal(systemText('PDF全文 · 1个匹配页面'), 'PDF full text · 1 matching page');
  assert.equal(systemText('PDF全文 · 2个匹配页面'), 'PDF full text · 2 matching pages');
});
