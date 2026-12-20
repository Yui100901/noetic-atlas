import type { Locale } from '../../../shared/models/settings.js';
import { answerKeyText, presentCard, truthValueLabel } from '../../../shared/i18n/study.js';
import { publicationText } from '../../../shared/i18n/publications.js';
import { getSettings } from '../settings/service.js';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { literalMathMarkdown } from '../../../shared/math/markdown.js';
import { exportModeLabels,type ExportDocument,type ExportMode,type ExportQuestion } from '../../../shared/models/export-types.js';
import { typeLabels,type Question } from '../../../shared/models/types.js';
import { questionStemMarkdown } from '../../../shared/questions/blank-markers.js';
import { extractContentNotices } from '../../../shared/questions/content-notices.js';
import { reverseCardGradingRequirements } from '../../../shared/questions/directional-grading.js';
import { isSubjectiveType } from '../../../shared/questions/question-utils.js';
import { vocabularyPronunciationMarkdown } from '../../../shared/questions/vocabulary.js';
import { Store,now } from '../../core/store.js';
import { fail,id,parse } from '../../core/validation.js';
import { attemptView,expandPaper,isCorrect,type StoredAttempt,type StoredPaper } from '../practice/service.js';
import type { StoredLeafQuestion } from '../questions/structure.js';

const answerText = (value: string | string[] | undefined, type: Question['type'], locale: Locale) => {
  const t = publicationText(locale);
  const parts = Array.isArray(value) ? value : value ? [value] : [];
  return answerKeyText(type, parts, locale) || t("（未作答）");
};
const plain = (value: string) => value.replace(/[\r\n]+/g, ' ').trim();
const points = (value: number) => `${Number(value.toFixed(2))}`;
export function exportFilename(title: string, mode: ExportMode, locale: Locale = 'zh-CN') { const t = publicationText(locale); return `${plain(title).replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(0, 100) || t("题集")}-${t(exportModeLabels[mode])}`; }

function questionDocument(question: StoredLeafQuestion, number: number, document: ExportDocument, locale: Locale, attempt?: StoredAttempt): ExportQuestion {
  const q: ExportQuestion = { id: question.id, number, title: questionStemMarkdown({type:question.type,stemMarkdown:question.title}), type: question.type, stemMarkdown: questionStemMarkdown(question), options: question.type === 'true_false' ? [{ key: 'true', text: truthValueLabel('true', locale) }, { key: 'false', text: truthValueLabel('false', locale) }] : question.options, difficulty: question.difficulty, depth: question.depth, frequency: question.frequency, points: document.scoring.enabled ? document.scoring.questionPoints[question.id]! : null };
  Object.assign(q, {...(question.mathEnabled!==undefined?{mathEnabled:question.mathEnabled}:{}),...(question.groupMathEnabled!==undefined?{groupMathEnabled:question.groupMathEnabled}:{}), sourceQuestionId: question.sourceQuestionId || question.id, groupId: question.groupId, groupTitle: question.groupTitle, groupStemMarkdown: question.groupStemMarkdown, partId: question.partId, partIndex: question.partIndex, blanks: question.blanks?.map(({ answers: _answers, ...blank }) => blank) });
  if (document.mode === 'blank') return q;
  q.blanks = question.blanks;
  const reverseRules=reverseCardGradingRequirements(question, locale);
  if(reverseRules){if(attempt)q.gradingDirection=attempt.vocabularyDirection||(question.type==='fill_blank'?'meaning_to_word':'word_to_meaning');if(!attempt||q.gradingDirection==='meaning_to_word')q.reverseGradingRequirements=reverseRules;}
  Object.assign(q, { gradingRequirements:question.gradingRequirements, answerMarkdown: [vocabularyPronunciationMarkdown(question.vocabulary, locale), question.answerMarkdown].filter(Boolean).join('\n\n'), explanationMarkdown: question.explanationMarkdown, correctAnswers: question.correctAnswers, sourceRefs: question.sourceRefs });
  if (document.mode === 'completed' && attempt) {
    const answer = attempt.answers[question.id]; q.userAnswer = answer?.value ?? '';if(answer?.mathEnabled!==undefined)q.answerMathEnabled=answer.mathEnabled;
    q.correct = isSubjectiveType(question.type) ? null : isCorrect(question, answer);
    if (isSubjectiveType(question.type)) q.verdict = answer?.verdict ?? null;
    if (!document.scoring.enabled || (isSubjectiveType(question.type) && q.points === 0)) { q.grading = 'unscored'; q.earnedPoints = null; }
    else if (isSubjectiveType(question.type)) { q.earnedPoints = answer?.selfScore ?? null; q.grading = q.earnedPoints === null ? 'pending' : 'graded'; }
    else { q.earnedPoints = q.correct ? q.points : 0; q.grading = q.correct ? 'correct' : 'incorrect'; }
  }
  return q;
}

export function paperExportDocument(paper: StoredPaper, mode: 'blank' | 'answers', locale: Locale = 'zh-CN'): ExportDocument {
  const expanded = expandPaper(paper);
  const document: ExportDocument = { version: 1, locale, mode, title: paper.title, description: paper.description, ...(mode !== 'blank' && paper.gradingRequirements ? {gradingRequirements:paper.gradingRequirements} : {}), filename: exportFilename(paper.title, mode, locale), paperId: paper.id, paperVersion: paper.version, generatedAt: now(), snapshotCreatedAt: paper.updatedAt, scoring: expanded.scoring, questions: [], markdown: '' };
  document.questions = expanded.questions.map((q, index) => questionDocument(q, index + 1, document, locale));
  if(document.questions.some(q=>q.mathEnabled||q.groupMathEnabled||q.answerMathEnabled))document.mathEnabled=true;
  document.markdown = exportMarkdown(document); return document;
}

export function attemptExportDocument(attempt: StoredAttempt, mode: ExportMode = 'completed', locale: Locale = 'zh-CN'): ExportDocument {
  const t = publicationText(locale);
  if (attempt.status !== 'submitted') fail(409, 'NOT_SUBMITTED', t("请先交卷，再导出完成卷或本次练习的答案"));
  const view = attemptView(attempt);
  const document: ExportDocument = { version: 1, locale, mode, title: attempt.paperTitle, ...(mode !== 'blank' && attempt.gradingRequirements ? {gradingRequirements:attempt.gradingRequirements} : {}), description: [attempt.vocabularyDirection === 'meaning_to_word' ? attempt.practiceKind==='concept'?t("概念逆向练习：看描述想概念。"):t("词汇逆向练习：看释义想单词。") : attempt.vocabularyDirection === 'word_to_meaning' ? attempt.practiceKind==='concept'?t("概念顺向练习：看概念想含义。"):t("词汇顺向练习：看单词想释义。") : '', t("基于本次练习的历史题目、分值和作答快照导出。")].filter(Boolean).join(' '), filename: exportFilename(attempt.paperTitle, mode, locale), paperId: attempt.paperId, paperVersion: attempt.paperVersion, attemptId: attempt.id, generatedAt: now(), snapshotCreatedAt: attempt.startedAt, submittedAt: attempt.submittedAt, scoring: view.scoring!, questions: [], markdown: '' };
  if (mode === 'completed') document.summary = { objectiveScore: view.objectiveScore, objectiveMax: view.objectiveMax, subjectiveScore: view.subjectiveScore, subjectiveMax: view.subjectiveMax, pendingSubjectiveCount: view.pendingSubjectiveCount ?? 0, totalScore: view.totalScore ?? null, correctObjectiveCount: attempt.questions.filter(q => !isSubjectiveType(q.type) && isCorrect(q, attempt.answers[q.id])).length, objectiveCount: attempt.questions.filter(q => !isSubjectiveType(q.type)).length };
  document.questions = attempt.questions.map((q, index) => questionDocument(presentCard(q, attempt.vocabularyDirection, locale), index + 1, document, locale, attempt));
  if(document.questions.some(q=>q.mathEnabled||q.groupMathEnabled||q.answerMathEnabled))document.mathEnabled=true;
  document.markdown = exportMarkdown(document); return document;
}

export function exportMarkdown(document: ExportDocument, locale: Locale = document.locale ?? 'zh-CN'): string {
  const t = publicationText(locale);
  const literal=(value:string='',enabled=false)=>document.mathEnabled&&!enabled?literalMathMarkdown(value):value;
  const notices = new Map<string, {title:string;markdown:string;questions:Set<number>}>();
  const content = (markdown: string, number: number,enabled=false) => {
    const result = extractContentNotices(markdown);
    for (const notice of result.notices) {
      const key = JSON.stringify([notice.title, notice.markdown]);
      let entry = notices.get(key);
      if (!entry) { entry = {...notice, questions:new Set()}; notices.set(key, entry); }
      entry.questions.add(number);
    }
    return literal(result.markdown,enabled);
  };
  const lines = [`# ${literal(plain(document.title))}`, '', t("**{0}** · v{1} · {2} 题", t(exportModeLabels[document.mode]), document.paperVersion, document.questions.length), '', literal(document.description), '', document.scoring.enabled ? t("卷面总分：{0} 分", points(document.scoring.totalPoints)) : t("无分练习：不计算分数。"), t("导出时间：{0}", document.generatedAt), t("题目快照时间：{0}", document.snapshotCreatedAt)];
  if (document.mode !== 'blank' && document.gradingRequirements) lines.push('', t("## 主观题判题要求"), '', literal(document.gradingRequirements), '');
  if (document.mode === 'blank') lines.push('', t("姓名：________________　日期：________________"), '', t("请在每题的答题区作答。"));
  if (document.mode === 'completed' && document.summary) {
    const s = document.summary;
    lines.push(t("提交时间：{0}", document.submittedAt || t("未记录")), '', t("客观题正确：{0} / {1} 题", s.correctObjectiveCount, s.objectiveCount));
    if (document.scoring.enabled) lines.push(t("客观题得分：{0} / {1} 分", points(s.objectiveScore), points(s.objectiveMax)), t("主观题已评得分：{0} / {1} 分；待阅 {2} 题", points(s.subjectiveScore), points(s.subjectiveMax), s.pendingSubjectiveCount), s.totalScore === null ? t("最终总分：待主观题阅卷完成后生成。") : t("最终总分：{0} / {1} 分", points(s.totalScore), points(document.scoring.totalPoints)));
    else lines.push(t("本次练习不计分；客观题显示正误，主观题对照参考答案复盘。"));
  }
  for (const q of document.questions) {
    if (q.groupId && q.partIndex === 0) lines.push('', '---', '', t("## 公共材料：{0}", literal(plain(q.groupTitle || ''),q.groupMathEnabled??q.mathEnabled)), '', content(q.groupStemMarkdown || '',q.number,q.groupMathEnabled??q.mathEnabled), '');
    lines.push('', '---', '', `## ${q.number}. ${literal(plain(q.title),q.mathEnabled)}`, '', t("{0} · 难度 D{1} · 深度 L{2}{3}", t(typeLabels[q.type]), q.difficulty, q.depth, q.points !== null ? t(" · 本题 {0} 分", points(q.points)) : ''), '', content(q.stemMarkdown,q.number,q.mathEnabled), '');
    for (const option of q.options) lines.push(`${q.type === 'true_false' ? '□' : `${option.key}.`} ${content(option.text,q.number,q.mathEnabled)}`, '');
    if (document.mode === 'blank') {
      lines.push(t("### 答题区"), '', q.type === 'fill_blank' ? (q.blanks || []).map((b, i) => t("{0}. {1}：________________", i + 1, literal(b.label,q.mathEnabled))).join('\n\n') : isSubjectiveType(q.type) ? '________________________________________________________________\n\n________________________________________________________________\n\n________________________________________________________________\n\n________________________________________________________________' : t("我的答案：________________"), '');
      continue;
    }
    if (document.mode === 'completed') {
      lines.push(t("### 我的作答"), '', literal(answerText(q.userAnswer, q.type, locale),q.answerMathEnabled), '');
      if (!isSubjectiveType(q.type)) lines.push(t("判定：{0}{1}", q.correct ? t("正确") : t("错误或未作答"), q.points === null ? t("（无分练习）") : t("；得分 {0} / {1} 分", points(q.earnedPoints ?? 0), points(q.points))), '');
      else if (q.points === null || q.grading === 'unscored') {
        const verdict = q.verdict ? { correct: t("正确"), partial: t("部分正确"), incorrect: t("错误") }[q.verdict] : t("未判定");
        lines.push(t("阅卷：{0}（{1}）", verdict, q.points === null ? t("无分练习") : t("本小题不计分")), '');
      } else lines.push(q.grading === 'pending' ? t("阅卷：待阅（本题 {0} 分），当前不计入最终总分。", points(q.points)) : t("人工阅卷：{0} / {1} 分", points(q.earnedPoints ?? 0), points(q.points)), '');
    }
    if(q.gradingRequirements&&q.gradingDirection!=='meaning_to_word')lines.push(q.reverseGradingRequirements||q.gradingDirection==='word_to_meaning'?t("### 正向判题标准：看词语／概念写释义"):t("### 本题判题要求"),'',literal(q.gradingRequirements),'');
    if(q.reverseGradingRequirements&&q.gradingDirection!=='word_to_meaning')lines.push(t("### 逆向判题规则：看释义／描述写词语或概念"),'',literal(q.reverseGradingRequirements),'');
    lines.push(t("### 参考答案"), '');
    if (q.blanks?.length) lines.push(...q.blanks.map((b, i) => t("{0}. {1}：{2}（{3}大小写；{4}首尾空白）", i + 1, literal(b.label,q.mathEnabled), literal(b.answers?.join(' / ') || '',q.mathEnabled), b.caseSensitive ? t("区分") : t("不区分"), b.trim ? t("忽略") : t("保留"))), '');
    if (q.correctAnswers?.length) lines.push(t("正确选项：{0}", answerKeyText(q.type, q.correctAnswers, locale), q.correctAnswers.length), '');
    if (q.answerMarkdown?.trim() || (!q.correctAnswers?.length && !q.blanks?.length)) {
      lines.push(content(q.answerMarkdown || t("（暂无参考答案）"), q.number, q.mathEnabled), '');
    }
    lines.push(t("### 解析"), '', content(q.explanationMarkdown || t("（暂无补充解析）"),q.number,q.mathEnabled), '');
    if (q.sourceRefs?.length) lines.push(t("参考资料："), '', ...q.sourceRefs.map(ref => `- [${literal(ref.label)}](${ref.url})`), '');
  }
  if (notices.size) {
    lines.push('', '---', '', t("## 学习说明与资料许可"), '', t("以下说明集中保留；相同条款仅列一次，题号对应本卷。"), '');
    for (const notice of notices.values()) lines.push(`### ${literal(t(notice.title))}`, '', t("适用题号：{0}", [...notice.questions].join(t("、"))), '', literal(notice.markdown), '');
  }
  return lines.join('\n').trimEnd() + '\n';
}

/** The same routes run in Fastify and the offline Android runtime. */
export function registerExportRoutes(app: FastifyInstance, store: Store) {
  app.get('/api/papers/:id/export-document', async request => {
    const paperId = parse(id, (request.params as { id: string }).id);
    const query = parse(z.object({ mode: z.enum(['blank', 'answers']).default('blank') }).strict(), request.query);
    return paperExportDocument(store.require<StoredPaper>('papers', paperId), query.mode, getSettings(store).locale);
  });
  app.get('/api/attempts/:id/export-document', async request => {
    const attemptId = parse(id, (request.params as { id: string }).id);
    const query = parse(z.object({ mode: z.enum(['blank', 'answers', 'completed']).default('completed') }).strict(), request.query);
    return attemptExportDocument(store.require<StoredAttempt>('attempts', attemptId), query.mode, getSettings(store).locale);
  });
}
