import { defaultFrequencyBasis } from '../../../shared/i18n/study.js';
import type { Locale } from '../../../shared/models/settings.js';
import { parse, questionSchema } from '../../core/validation.js';

export function questionImportTemplate(locale: Locale = 'zh-CN') {
  const localized = (zh: string, en: string) => (locale === 'en' ? en : zh);
  const examples = [
    {
      title: localized('示例：说明概念的适用边界', 'Example: define the limits of a concept'),
      type: 'short_answer',
      stemMarkdown: localized(
        '请选择一个熟悉的概念，说明定义、适用条件与一个反例。',
        'Pick a familiar concept. Describe its definition, when it applies and one counterexample.',
      ),
      answerMarkdown: localized(
        '先定义概念，再说明适用条件，用具体例子和反例验证边界。',
        'Define the concept, explain its conditions and use an example and a counterexample to illustrate its limits.',
      ),
      explanationMarkdown: localized(
        '请将示例替换为自己的题目、答案和追问。',
        'Replace this example with your own prompt, answer and follow-up.',
      ),
    },
    {
      title: localized('示例：判断题', 'Example: true or false'),
      type: 'true_false',
      stemMarkdown: localized(
        '仅凭一个成功案例，就能证明方案适用于所有场景。',
        'A single successful example proves that a solution works in every situation.',
      ),
      correctAnswers: ['false'],
      answerMarkdown: localized('错误。', 'False.'),
      explanationMarkdown: localized(
        '单一成功案例无法覆盖所有条件，应检查前提与反例。',
        'One successful example cannot cover all conditions. Check the assumptions and look for counterexamples.',
      ),
    },
    {
      title: localized('示例：单选题', 'Example: single choice'),
      type: 'single_choice',
      stemMarkdown: localized(
        '发现结论与观测不一致时，应优先做什么？',
        'What should you do first when an observation contradicts a conclusion?',
      ),
      options: [
        {
          key: 'A',
          text: localized(
            '核对前提、数据和复现过程',
            'Check the assumptions, data and steps to reproduce it',
          ),
        },
        { key: 'B', text: localized('忽略不同的观测', 'Ignore conflicting observations') },
        {
          key: 'C',
          text: localized('直接推广原结论', 'Apply the original conclusion more broadly'),
        },
      ],
      correctAnswers: ['A'],
      answerMarkdown: localized('A。', 'A.'),
      explanationMarkdown: localized(
        '先验证信息和适用条件，避免凭预期筛掉反例。',
        'Check the evidence and assumptions before rejecting a counterexample.',
      ),
    },
    {
      title: localized('示例：多选题', 'Example: multiple choice'),
      type: 'multiple_choice',
      stemMarkdown: localized(
        '哪些做法有助于检查一个技术结论？',
        'Which actions help verify a technical claim?',
      ),
      options: [
        {
          key: 'A',
          text: localized('核对原始来源与版本', 'Check the original source and version'),
        },
        { key: 'B', text: localized('构造边界条件和反例', 'Test edge cases and counterexamples') },
        {
          key: 'C',
          text: localized('只保留支持结论的数据', 'Keep only data that supports the claim'),
        },
      ],
      correctAnswers: ['A', 'B'],
      answerMarkdown: localized('A、B。', 'A, B.'),
      explanationMarkdown: localized(
        '来源、版本与反例有助于验证结论；筛掉相反数据会导致偏差。',
        'Sources, versions and counterexamples help test a claim. Discarding contrary evidence introduces bias.',
      ),
    },
    {
      title: localized('示例：填空题', 'Example: fill in the blank'),
      type: 'fill_blank',
      stemMarkdown: localized(
        '常见的可靠、有序的传输层协议，其英文缩写为【空1】。',
        'A common transport protocol that provides reliable, ordered delivery is abbreviated ______.',
      ),
      blanks: [
        {
          id: 'protocol',
          label: localized('空1：协议缩写', 'Blank 1: protocol abbreviation'),
          answers: ['TCP'],
          caseSensitive: false,
          trim: true,
        },
      ],
      answerMarkdown: localized('TCP。', 'TCP.'),
      explanationMarkdown: localized(
        '空位按照数组顺序匹配；本题忽略大小写并去除首尾空白。别名可以在 answers 中列出，按字面匹配，不支持正则表达式。',
        'Blanks are checked in array order. This example ignores case and trims surrounding spaces. List alternatives in answers. Matching is literal and does not support regular expressions.',
      ),
    },
    {
      title: localized('示例：论述 / 写作题', 'Example: essay'),
      type: 'essay',
      stemMarkdown: localized(
        '为一个本地学习网站撰写数据备份与恢复方案，说明目标、约束、执行步骤、验证方法和失败处理。',
        'Design a backup and recovery plan for a local learning site. Cover goals, constraints, steps, verification and error handling.',
      ),
      answerMarkdown: localized(
        '应覆盖备份范围、一致性、版本兼容、恢复演练、失败回滚以及用户可理解的操作流程。',
        'Cover scope, consistency, version compatibility, restore drills, rollback and instructions users can follow.',
      ),
      explanationMarkdown: localized(
        '这是长篇主观题示例。可将评分维度写入参考答案；提交后可由用户人工评分，启用AI后也可辅助判题。',
        'This is a long-form response. Include assessment points in the reference answer. Grade it manually after submission or request AI feedback if enabled.',
      ),
    },
    {
      title: localized('示例：公共材料与独立小题', 'Example: shared passage and question parts'),
      type: 'group',
      stemMarkdown: localized(
        '阅读下列 JavaScript 程序，分别完成各小题。\n\n```js\nconst values = [1, 2, 3];\nconst doubled = values.map(n => n * 2);\n```',
        'Read this JavaScript code and answer each part.\n\n```js\nconst values = [1, 2, 3];\nconst doubled = values.map(n => n * 2);\n```',
      ),
      parts: [
        {
          id: 'result',
          title: localized('小题1：计算结果', 'Part 1: result'),
          type: 'single_choice',
          stemMarkdown: localized('doubled 的内容是什么？', 'What does doubled contain?'),
          options: [
            { key: 'A', text: '[2, 4, 6]' },
            { key: 'B', text: '[1, 2, 3]' },
          ],
          correctAnswers: ['A'],
          answerMarkdown: localized('A。', 'A.'),
          explanationMarkdown: localized(
            'map 为每个元素应用映射函数，并返回结果数组。',
            'map applies the callback to each element and returns a new array of results.',
          ),
          weight: 1,
        },
        {
          id: 'original',
          title: localized('小题2：说明原数组状态', 'Part 2: original array'),
          type: 'short_answer',
          stemMarkdown: localized(
            '上述代码执行后，values 的内容是什么？说明原因。',
            'What does values contain after execution? Explain why.',
          ),
          answerMarkdown: localized(
            'values 仍为 [1, 2, 3]。该回调只计算数值，没有修改原数组；map 返回新数组。',
            'values is still [1, 2, 3]. The callback calculates a number without changing the original array. map returns a new array.',
          ),
          explanationMarkdown: localized(
            '应结合具体回调判断副作用，不能笼统推断任意 map 回调都不会修改外部对象。',
            'Check what this callback does. Other callbacks may modify external objects.',
          ),
          weight: 2,
        },
      ],
    },
  ];

  return {
    format: 'learning-new-questions' as const,
    schemaVersion: 1 as const,
    questions: examples.map((example) => ({
      ...parse(questionSchema, example),
      frequencyBasis: defaultFrequencyBasis[locale],
      status: 'pending' as const,
    })),
  };
}
