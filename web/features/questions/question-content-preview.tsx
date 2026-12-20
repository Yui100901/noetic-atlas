import { tr } from '../../shared/i18n/locale';
import { formattedAnswerKeys, typeLabels } from '../../shared/i18n/labels';
import { DirectionalGradingRequirements } from './question-grading';
import { MathScope } from '../../shared/math/math-context';
import { type QuestionType } from '../../../shared/models/types';
import {
  QuestionContent,
  questionNoticeContents,
  SourceNoticeScope,
} from '../../shared/ui/content-notices';

const object = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
const text = (value: unknown) => (typeof value === 'string' ? value : '');
const values = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
const records = (value: unknown) => (Array.isArray(value) ? value.map(object) : []);

/** Import previews are not trusted saved questions. Render incomplete JSON
 * defensively, including structured answers; persistence still validates it. */
export function QuestionContentPreview({
  question,
  showGradingRequirements = true,
}: {
  question: unknown;
  showGradingRequirements?: boolean;
}) {
  const root = object(question);
  const parts = records(root.parts);
  const notices = {
    stemMarkdown: text(root.stemMarkdown),
    answerMarkdown: text(root.answerMarkdown),
    explanationMarkdown: text(root.explanationMarkdown),
    options: records(root.options).map((option) => ({ text: text(option.text) })),
    parts: parts.map((part) => ({
      stemMarkdown: text(part.stemMarkdown),
      answerMarkdown: text(part.answerMarkdown),
      explanationMarkdown: text(part.explanationMarkdown),
      options: records(part.options).map((option) => ({ text: text(option.text) })),
    })),
  };
  const content = (item: Record<string, unknown>) => {
    const type = text(item.type),
      answers = values(item.correctAnswers),
      blanks = records(item.blanks);
    const hasAnswer =
      !!text(item.answerMarkdown).trim() ||
      answers.length > 0 ||
      blanks.some((blank) => values(blank.answers).length > 0);
    return (
      <MathScope
        enabled={
          typeof item.mathEnabled === 'boolean' ? item.mathEnabled : root.mathEnabled === true
        }
      >
        <QuestionContent
          mathEnabled={
            typeof item.mathEnabled === 'boolean' ? item.mathEnabled : root.mathEnabled === true
          }
          questionType={type}
        >
          {text(item.stemMarkdown)}
        </QuestionContent>
        {records(item.options).map((option, index) => (
          <div className="part-reading-option" key={index}>
            <strong>{text(option.key)}.</strong>
            <QuestionContent>{text(option.text)}</QuestionContent>
          </div>
        ))}
        {type !== 'group' && (
          <section className="candidate-reference-answer">
            <h4>{tr('参考答案')}</h4>
            {answers.length > 0 && (
              <p>
                <strong>
                  {type === 'true_false'
                    ? tr('正确判断：')
                    : answers.length === 1
                      ? tr('正确答案：')
                      : tr('正确选项：')}
                </strong>
                {formattedAnswerKeys(type, answers)}
              </p>
            )}
            {blanks.length > 0 && (
              <div className="question-blank-hints">
                {blanks.map((blank, index) => (
                  <div key={index}>
                    <strong>
                      {index + 1}. {text(blank.label) || tr('第{0}空', index + 1)}
                    </strong>
                    <span>{values(blank.answers).join(' / ') || tr('尚未填写答案')}</span>
                    <small>
                      {blank.caseSensitive ? tr('区分大小写') : tr('不区分大小写')} ·{' '}
                      {blank.trim === false ? tr('保留首尾空白') : tr('忽略首尾空白')}
                    </small>
                  </div>
                ))}
              </div>
            )}
            <QuestionContent>{text(item.answerMarkdown)}</QuestionContent>
            {!hasAnswer && <p className="muted">{tr('尚未填写参考答案，请在导入前核对。')}</p>}
            {showGradingRequirements && (
              <DirectionalGradingRequirements
                question={item}
                mathEnabled={item.mathEnabled === true || root.mathEnabled === true}
              />
            )}
          </section>
        )}
        {type === 'group' && text(item.answerMarkdown) && (
          <MathScope
            enabled={
              typeof item.mathEnabled === 'boolean' ? item.mathEnabled : root.mathEnabled === true
            }
          >
            <h4>{tr('公共答案说明')}</h4>
            <QuestionContent>{text(item.answerMarkdown)}</QuestionContent>
          </MathScope>
        )}
        {text(item.explanationMarkdown) && (
          <MathScope
            enabled={
              typeof item.mathEnabled === 'boolean' ? item.mathEnabled : root.mathEnabled === true
            }
          >
            <h4>{tr('解析与追问')}</h4>
            <QuestionContent>{text(item.explanationMarkdown)}</QuestionContent>
          </MathScope>
        )}
      </MathScope>
    );
  };
  return (
    <SourceNoticeScope
      mathEnabled={root.mathEnabled === true}
      contents={questionNoticeContents(notices)}
    >
      <div className="question-content-preview">
        {content(root)}
        {text(root.type) === 'group' &&
          parts.map((part, index) => (
            <section className="question-part-reading" key={index}>
              <h4>{tr('小题 {0} · {1}', index + 1, text(part.title) || tr('未命名小题'))}</h4>
              <span className="badge">
                {typeLabels[text(part.type) as QuestionType] || text(part.type)}
              </span>
              {content(part)}
            </section>
          ))}
      </div>
    </SourceNoticeScope>
  );
}
