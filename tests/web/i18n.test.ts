import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import ts from 'typescript';
import { join, relative, resolve } from 'node:path';
import {
  applyLocale,
  locale,
  subscribeLocale,
  systemText,
  taskDiagnostic,
  tr,
} from '../../web/shared/i18n/locale';
import { aiResponseErrorInfo } from '../../web/features/ai/ai-error';
import { vocabularySimilarity } from '../../shared/questions/import-dedup.js';
import { guides, handbookLocation } from '../../web/features/help/handbook-model';
import {
  actionLabels,
  formattedAnswerKeys,
  truthLabel,
  typeLabels,
} from '../../web/shared/i18n/labels';
import { documentKindLabel, documentKindValue } from '../../web/shared/i18n/document-kind';
import { sqliteRecordLabels } from '../../web/features/settings/sqlite-record-labels';
import { recordTables } from '../../server/database/schema.js';
import { documentKinds } from '../../shared/models/library.js';
import { searchResultLabels, searchTypeLabels } from '../../web/features/search/search-navigation';
import { planMessages, planText } from '../../shared/i18n/plans.js';
import { planReason, studySetDescription } from '../../web/shared/i18n/study-labels';
import { englishDocumentKinds } from '../../shared/i18n/library.js';
import {
  customFrequencyBasis,
  defaultFrequencyBasis,
  presentCard,
} from '../../shared/i18n/study.js';
import { noticeLabels } from '../../shared/i18n/notice-labels.js';
import { aiWarnings } from '../../shared/i18n/ai-warnings.js';
import { publicationText } from '../../shared/i18n/publications.js';
import { reverseCardGradingRequirements } from '../../shared/questions/directional-grading.js';
import { paperMetadataForCount } from '../../shared/ai/paper-metadata.js';
import { DEFAULT_SETTINGS } from '../../shared/models/settings.js';
import { settingsSchema } from '../../server/modules/settings/service.js';
import { questionImportTemplate } from '../../server/modules/questions/import-template.js';
import { reverseVocabularyQuestion } from '../../server/modules/practice/vocabulary-practice.js';
import { questionSchema } from '../../server/core/validation.js';

const root = resolve(import.meta.dirname, '../..');
const web = resolve(root, 'web');
const slots = (text: string) => [...text.matchAll(/\{(\d+)\}/g)].map((match) => match[1]).sort();

test('English catalogs cover UI literals and shared enum labels with no duplicate keys or lost slots', async () => {
  const dictionary = new Map<string, string>(
    Object.entries({ ...aiWarnings, ...noticeLabels, ...englishDocumentKinds, ...planMessages }),
  );
  const diagnostics = new Set([...Object.keys(aiWarnings), ...Object.keys(planMessages)]);
  const folder = join(web, 'shared/i18n/en');
  for (const entry of readdirSync(folder).filter((name) => name.endsWith('.json'))) {
    const source = readFileSync(join(folder, entry), 'utf8');
    const values = JSON.parse(source) as Record<string, string>;
    if (
      [
        'service.json',
        'study-service.json',
        'ai-service.json',
        'packages.json',
        'native.json',
      ].includes(entry)
    ) {
      for (const key of Object.keys(values)) diagnostics.add(key);
    }
    assert.equal(
      Object.keys(values).length,
      source.split('\n').filter((line) => line.startsWith('  "')).length,
      entry,
    );
    for (const [key, value] of Object.entries(values)) {
      assert.ok(!dictionary.has(key), 'Duplicate translation: ' + key);
      assert.ok(value.length, 'Empty translation: ' + key);
      assert.doesNotMatch(value, /\p{Script=Han}/u, key);
      if (key.startsWith(' · ')) assert.match(value, /^\s+\S/, 'Missing leading space: ' + key);
      assert.deepEqual(slots(value), slots(key), 'Lost or repeated slot: ' + key);
      for (const plural of value.matchAll(/\{(\d+)\?[^{}]+:[^{}]+\}/g))
        assert.ok(slots(key).includes(plural[1]!), 'Unknown plural slot: ' + key);
      dictionary.set(key, value);
    }
  }
  await applyLocale('en');
  try {
    for (const [key, value] of dictionary) assert.equal(tr(key), value, key);
    // A stored diagnostic arrives as a complete, interpolated sentence. Compare
    // lookup of that sentence to rendering its key directly, with distinct slots
    // so misplaced values and singular/plural regressions stay visible.
    for (const key of diagnostics) {
      if (!key.includes('{0}')) continue;
      for (const count of [1, 2]) {
        const args = slots(key).map((_, index) =>
          key === '模型服务返回 HTTP {0}' ? '401' : String(index * 10 + count),
        );
        const sentence = key.replace(/\{(\d+)\}/g, (_, index) => args[Number(index)]!);
        assert.equal(systemText(sentence), tr(key, ...args), sentence);
      }
    }
    const labels = await import('../../web/shared/i18n/labels');
    for (const group of Object.values(labels))
      for (const label of Object.values(group)) assert.doesNotMatch(label, /\p{Script=Han}/u);
    for (const key of documentKinds) assert.equal(documentKindValue(documentKindLabel(key)), key);
    assert.equal(documentKindLabel('正确'), '正确');
    assert.deepEqual(Object.keys(sqliteRecordLabels).sort(), [...recordTables].sort());
    for (const key of recordTables) {
      assert.doesNotMatch(sqliteRecordLabels[key], /\p{Script=Han}|_/u);
      assert.notEqual(sqliteRecordLabels[key], key);
    }
    assert.equal(sqliteRecordLabels.categories, 'Categories');
    assert.deepEqual(Object.values(searchTypeLabels), [
      'Questions',
      'Study sets',
      'Resources',
      'Notes',
      'Subjects',
      'Categories',
      'Tags',
    ]);
    assert.deepEqual(Object.values(searchResultLabels), [
      'Question',
      'Study set',
      'Resource',
      'Note',
      'Subject',
      'Category',
      'Tag',
    ]);
    assert.equal(tr('“{0}”共 {1} 条结果', 'test', 1), '1 result for “test”');
    assert.equal(
      tr('“{0}”在{1}中有 {2} 条结果', 'test', 'Resources', 2),
      '2 results for “test” in Resources',
    );
    assert.equal(tr(defaultFrequencyBasis['zh-CN']), defaultFrequencyBasis.en);
    for (const value of Object.values(defaultFrequencyBasis))
      assert.equal(customFrequencyBasis(value), '');
    assert.equal(customFrequencyBasis('老师的估计'), '老师的估计');
    const failures: string[] = [];
    for (const base of [web, join(root, 'server/modules'), join(root, 'shared/questions')]) {
      for (const path of readdirSync(base, { recursive: true, encoding: 'utf8' })) {
        if (!/\.tsx?$/.test(path)) continue;
        const file = join(base, path);
        const source = readFileSync(file, 'utf8');
        if (
          !path.endsWith('.tsx') &&
          !source.includes('i18n/locale') &&
          !source.includes('i18n/publications')
        )
          continue;
        const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
        function visit(node: ts.Node) {
          // The language menu deliberately shows each language in its native spelling.
          if (
            (ts.isJsxText(node) || ts.isStringLiteralLike(node) || ts.isTemplateExpression(node)) &&
            /\p{Script=Han}/u.test(
              ts.isTemplateExpression(node)
                ? node.head.text + node.templateSpans.map((span) => span.literal.text).join('')
                : node.text,
            )
          ) {
            const parent = ts.isJsxExpression(node.parent) ? node.parent.parent : node.parent;
            const visible =
              ts.isJsxText(node) ||
              (ts.isJsxExpression(node.parent) && !ts.isJsxAttribute(parent)) ||
              (ts.isJsxAttribute(parent) &&
                /^(?:title|aria-label|placeholder|alt|aria-description|aria-valuetext|aria-roledescription|data-open|data-close)$/.test(
                  parent.name.getText(),
                ));
            const nativeLabel =
              file === join(web, 'shared/i18n/language-picker.tsx') &&
              ts.isJsxText(node) &&
              node.text.trim() === '简体中文';
            if (visible && !nativeLabel) failures.push(relative(root, file) + ' ' + node.getText());
          }
          if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
            const name = node.expression.text;
            const first = node.arguments[0];
            if ((name === 'tr' || name === 't') && first && ts.isStringLiteralLike(first)) {
              const key = first.text;
              const english = name === 'tr' ? dictionary.get(key) : publicationText('en')(key);
              if (
                !english ||
                /\p{Script=Han}/u.test(english) ||
                slots(key).some((n) => Number(n) >= node.arguments.length - 1)
              )
                failures.push(relative(root, file) + ' ' + key);
            }
          }
          ts.forEachChild(node, visit);
        }
        visit(tree);
      }
    }
    assert.deepEqual(failures, []);
  } finally {
    await applyLocale('zh-CN');
  }
});

test('locale selection is race-safe and interpolation never reparses user content', async () => {
  const events: string[] = [];
  const unsubscribe = subscribeLocale(() => events.push(locale()));
  try {
    assert.equal(locale(), 'zh-CN');
    assert.equal(typeLabels.true_false, '判断');
    assert.equal(actionLabels.close, '关闭');
    assert.deepEqual(['true', 'false', 'A'].map(truthLabel), ['正确', '错误', 'A']);
    assert.equal(formattedAnswerKeys('true_false', ['false'], true), '错');
    assert.equal(formattedAnswerKeys('multiple_choice', ['true', 'false']), 'true、false');
    await Promise.all([applyLocale('en'), applyLocale('zh-CN')]);
    assert.equal(locale(), 'zh-CN');
    assert.deepEqual(events, []);
    await applyLocale('en');
    assert.equal(typeLabels.true_false, 'True / false');
    assert.equal(actionLabels.close, 'Close');
    assert.deepEqual(['true', 'false', 'A'].map(truthLabel), ['True', 'False', 'A']);
    assert.deepEqual(
      ['正确', '错误'].map((key) => tr(key)),
      ['Correct', 'Incorrect'],
    );
    assert.equal(formattedAnswerKeys('true_false', ['false']), 'False');
    assert.equal(formattedAnswerKeys('multiple_choice', ['true', 'false']), 'true, false');
    assert.equal(formattedAnswerKeys('single_choice', ['true'], true), 'true');
    assert.equal(tr('关闭'), 'Off');
    assert.equal(tr('知识题库'), 'Question bank');
    const publish = publicationText('en');
    for (const type of ['单选', '多选']) assert.equal(publish(type), tr(type));
    assert.equal(publish('最终总分：{0} / {1} 分', 1, 1), 'Final score: 1 / 1 point');
    assert.equal(publish('最终总分：{0} / {1} 分', 1, 3), 'Final score: 1 / 3 points');
    assert.equal(tr('…省略前{0}行…', 1), '…Skipped 1 line at the start…');
    assert.equal(tr('已完成 {0} / {1} 个步骤', 1, 1), '1 / 1 step complete');
    assert.equal(tr('{0}：{1}', '题库', '{0} $& 1'), '题库: {0} $& 1');
    assert.equal(tr('有 {0} 道知识点，等你再次巩固。', 1), 'You have 1 question to review.');
    assert.equal(tr('有 {0} 道知识点，等你再次巩固。', 2), 'You have 2 questions to review.');
    assert.equal(tr('__proto__'), '__proto__');
    assert.equal(
      systemText('正在推荐第11至20题（共37题，本批比较50道候选）'),
      'Selecting questions 11–20 of 37 from 50 candidates in this batch',
    );
    assert.equal(systemText('优先巩固正确'), 'Focus on 正确');
    assert.equal(systemText('正在总结：正确 · 题库'), 'Summarizing: 正确 · 题库');
    assert.match(
      systemText(
        '模型输出被截断（本次最大输出 2048 Token），未生成可应用结果。请在“系统配置 → AI辅助”提高最大输出 Token，或缩小编辑要求／分批处理后重试。',
      ),
      /^Model output was truncated \(output limit: 2048 tokens\)/,
    );
    assert.match(
      systemText('模型生成的第2题第3小题缺少可核对的参考解答，未保存预览，请重试或补充资料。'),
      /question 2, part 3/,
    );
    assert.equal(systemText('用户反馈：正确'), 'User feedback: 正确');
    assert.equal(
      systemText('第2条读音：请填写IPA音标。'),
      'Pronunciation 2: Enter an IPA transcription.',
    );
    assert.equal(
      systemText('第1条读音：请同时填写假名和罗马音。'),
      'Pronunciation 1: Enter both kana and romaji.',
    );
    assert.equal(systemText('JSON位置：第3行第8列'), 'JSON location: line 3, column 8');
    assert.equal(
      systemText('图片文件须为1字节至2MiB'),
      'Image size must be between 1 byte and 2 MiB.',
    );
    assert.equal(
      systemText('答案文字：题目；保存判定：缺失'),
      'Answer text: 题目. Saved value: Missing',
    );
    assert.equal(
      systemText('模型生成的答案正文不是合法JSON（解析器未提供字符位置），未修改题库或成绩'),
      'The model’s answer is not valid JSON (no character position reported). No questions or scores changed.',
    );
    assert.equal(
      systemText('词卡信息或提示无效：题目；第3条读音：请填写IPA音标。'),
      'Invalid card or hint for “题目”. Pronunciation 3: Enter an IPA transcription.',
    );
    const diagnostics = taskDiagnostic(
      '已尝试 2 个模型，均不可用。最后一次请求失败：模型服务返回 HTTP 401（鉴权失败），未保存本次结果；HTTP 401；JSON位置：第12行第3列；items.0.title：字段类型错误或缺失；检查服务端点、API密钥和账号权限后重试。',
    );
    assert.doesNotMatch(diagnostics, /\p{Script=Han}/u);
    assert.match(diagnostics, /HTTP 401 \(Authentication failed\)/);
    assert.match(diagnostics, /items.0.title: Missing field or incorrect type/);
    assert.doesNotMatch(
      taskDiagnostic(
        '模型结果不符合结构约定，未修改题库或成绩；结果：未通过题型或业务规则；模型未给出完整合法JSON，可重试当前批次；持续失败时减少题量或更换模型。',
      ),
      /\p{Script=Han}/u,
    );
    const zhPlan = planText('zh-CN'),
      enPlan = planText('en');
    const missing = '{0}复习题不足，已将{1}分目标补给新题。';
    const overdue = '复习任务积压，将{0}分新题额度用于到期复习。';
    const explanation = zhPlan(missing, zhPlan('到期'), 1) + zhPlan(overdue, 12);
    assert.equal(
      planReason(explanation),
      enPlan(missing, enPlan('到期'), 1) + ' ' + enPlan(overdue, 12),
    );
    assert.match(planReason(explanation), /due reviews\. 1 point was/);
    const description =
      '学习目标：正确。具体小题与词卡方向请从每日学习计划进入；题集保留完整材料。' + explanation;
    assert.match(
      studySetDescription({ id: 'daily-goal-1', description }),
      /^Goal: 正确\. .*due reviews\. 1 point was/,
    );
    assert.equal(studySetDescription({ id: 'manual', description }), description);
    assert.equal(systemText('自定义内容 {0}'), '自定义内容 {0}');
    assert.equal(systemText('题'.repeat(5000)), '题'.repeat(5000));
    await applyLocale('zh-CN');
    assert.equal(typeLabels.true_false, '判断');
    assert.equal(systemText('优先巩固英语'), '优先巩固英语');
    assert.deepEqual(events, ['en', 'zh-CN']);
  } finally {
    unsubscribe();
    await applyLocale('zh-CN');
  }
});

test('vocabulary conflicts and AI diagnostics read naturally in both languages', async () => {
  const card = {
    language: 'en' as const,
    headword: 'study',
    partOfSpeech: 'verb',
    meaningPrompt: 'to learn about something',
    acceptedAnswers: ['study'],
    pronunciations: [],
  };
  const reasons = [{ partOfSpeech: 'noun' }, { caseSensitive: true }, { pronunciations: [] }].map(
    (change) => vocabularySimilarity(card, { ...card, ...change }).reason,
  );
  const details = {
    failure: {
      code: 'AI_INVALID_OUTPUT',
      validationIssues: [{ path: 'items.0.title', rule: 'invalid_type' }],
      recommendation: 'PRIVATE',
    },
  };
  const failure = () =>
    aiResponseErrorInfo(
      { code: 'AI_INVALID_OUTPUT', message: '模型结果不符合结构约定，未修改题库或成绩', details },
      502,
    ).message;
  const original = failure();
  assert.match(original, /题库或成绩。校验问题：/);
  try {
    await applyLocale('en');
    const messages = reasons.map(systemText);
    assert.doesNotMatch(messages.join(' '), /\p{Script=Han}/u);
    assert.match(messages[0]!, /part of speech/);
    assert.match(messages[1]!, /matching rules/);
    assert.match(messages[2]!, /Other details differ/);
    assert.match(failure(), /changed\. Validation issues: items\.0\.title: .*\. Suggestion: /);
    assert.doesNotMatch(failure(), /PRIVATE|\.\.|\p{Script=Han}/u);
  } finally {
    await applyLocale('zh-CN');
  }
  assert.deepEqual(reasons.map(systemText), reasons);
  assert.equal(failure(), original);
});

test('guide shortcuts follow the language while document links open the selected edition', () => {
  const packages = 'docs/数据包格式.md';
  const publishing = 'docs/发布与部署.md';
  const available = new Set([
    ...Object.values(guides),
    packages,
    publishing,
    'README.md',
    'docs/README.en.md',
  ]);
  const resolve = (params: Record<string, string>, language: 'zh-CN' | 'en' = 'en') =>
    handbookLocation(new URLSearchParams(params), language, available);
  for (const [doc, anchor, section] of [
    [packages, '', 'package-format'],
    [publishing, '新版发布升级与回滚', 'back-up-update-and-restore'],
  ] as const) {
    assert.deepEqual(resolve({ doc, anchor }), { document: guides.en, anchor: section });
    assert.deepEqual(resolve({ doc, anchor }, 'zh-CN'), { document: doc, anchor });
    assert.deepEqual(resolve({ doc, anchor, edition: 'original' }), { document: doc, anchor });
  }
  assert.deepEqual(resolve({ doc: packages, anchor: '组织形式' }), {
    document: packages,
    anchor: '组织形式',
  });
  assert.deepEqual(resolve({ doc: 'README.md' }), { document: 'docs/README.en.md', anchor: '' });
  assert.deepEqual(resolve({ doc: 'README.md', edition: 'original' }), {
    document: 'README.md',
    anchor: '',
  });
  assert.deepEqual(resolve({ doc: '../other.md', edition: 'original' }), {
    document: guides.en,
    anchor: '',
  });
});

test('legacy settings default to Chinese and import examples keep the same schema and approvals', () => {
  const legacy: Partial<typeof DEFAULT_SETTINGS> = structuredClone(DEFAULT_SETTINGS);
  delete legacy.locale;
  assert.equal(settingsSchema.parse(legacy).locale, 'zh-CN');
  assert.equal(settingsSchema.safeParse({ ...legacy, locale: 'xx' }).success, false);
  const en = questionImportTemplate('en');
  const zh = questionImportTemplate();
  assert.equal(en.questions.length, 7);
  assert.doesNotMatch(JSON.stringify(en), /\p{Script=Han}/u);
  assert.match(zh.questions[0]!.title, /示例/);
  for (const [index, example] of en.questions.entries()) {
    assert.equal(example.status, 'pending');
    assert.equal(example.type, zh.questions[index]!.type);
    assert.deepEqual(example.correctAnswers, zh.questions[index]!.correctAnswers);
    assert.ok(questionSchema.safeParse(example).success);
  }
});

test('translated exercise frames never mutate or reveal the hidden vocabulary snapshot', () => {
  const word = questionSchema.parse({
    id: 'WORD-EN',
    type: 'short_answer',
    title: 'orbit',
    stemMarkdown: 'orbit',
    answerMarkdown: '轨道',
    vocabulary: {
      language: 'en',
      headword: 'orbit',
      meaningPrompt: '天体运行的路径',
      acceptedAnswers: ['orbit'],
      pronunciations: [],
      trim: true,
      caseSensitive: false,
    },
  });
  const snapshot = reverseVocabularyQuestion(word);
  const original = structuredClone(snapshot);
  const publicQuestion = {
    title: snapshot.title,
    stemMarkdown: snapshot.stemMarkdown,
    blanks: [{ id: 'word', label: '词语' }],
  };
  const display = presentCard(publicQuestion, 'meaning_to_word', 'en');
  assert.match(display.stemMarkdown, /天体运行的路径/);
  assert.doesNotMatch(JSON.stringify(display), /orbit|轨道/);
  assert.equal(display.blanks[0]?.label, 'Word');
  assert.equal(presentCard(publicQuestion, 'meaning_to_word', 'zh-CN'), publicQuestion);
  assert.equal(presentCard(publicQuestion, undefined, 'en'), publicQuestion);
  assert.match(reverseCardGradingRequirements(snapshot, 'en'), /Accepted answers/);
  assert.deepEqual(snapshot, original);
  const adjusted = paperMetadataForCount(
    { title: '50 questions', description: 'This batch contains 50 questions' },
    200,
    { providerBatch: true, locale: 'en' },
  );
  assert.match(adjusted.title, /200 questions/);
  assert.match(adjusted.description, /200 questions/);
});
