import { tr } from '../../shared/i18n/locale';
import {formattedAnswerKeys} from '../../shared/i18n/labels';
import {QuestionGradingRequirements} from '../questions/question-grading';
import type {Question} from '../../../shared/models/types';
import {questionStemMarkdown} from '../../../shared/questions/blank-markers';
import {href,idPath} from '../../shared/lib/api';
import {MathScope} from '../../shared/math/math-context';
import {Markdown} from '../../shared/ui/components';

const text=(value:unknown)=>typeof value==='string'?value:'';
const list=(value:unknown):any[]=>Array.isArray(value)?value:[];
function SourceBody({value}:{value:any}){
  if(!value||typeof value!=='object')return <p className="notice">{tr('该部分内容结构不完整，请在编辑页核对。')}</p>;
  const keys=list(value.correctAnswers).filter(v=>typeof v==='string');
  return <><Markdown>{questionStemMarkdown({type:text(value.type),stemMarkdown:text(value.stemMarkdown)})}</Markdown>
    {list(value.options).map((option,index)=>option&&typeof option==='object'&&<div className="quality-source-option" key={index}><strong>{text(option.key)}.</strong><Markdown>{text(option.text)}</Markdown></div>)}
    <h4>{tr('参考答案{0}', keys.length?' · '+formattedAnswerKeys(value.type, keys):'')}</h4>
    {list(value.blanks).map((blank,index)=>blank&&typeof blank==='object'&&<p key={index}><strong>{index+1}. {text(blank.label)||tr('填空')}</strong>{tr('：{0}', list(blank.answers).filter(v=>typeof v==='string').join(' / ')||tr('未填写可接受答案'))}</p>)}
    {text(value.answerMarkdown)?<Markdown>{value.answerMarkdown}</Markdown>:!keys.length&&!list(value.blanks).length&&<p className="muted">{tr('未填写独立参考答案。')}</p>}
    {text(value.explanationMarkdown)&&<><h4>{tr('解析')}</h4><Markdown>{value.explanationMarkdown}</Markdown></>}
    <QuestionGradingRequirements value={text(value.gradingRequirements)} mathEnabled={value.mathEnabled===true}/>
  </>;
}
/** Shared, defensive evidence view. Broken structures remain inspectable. */
export function QualitySource({question,partId,actions=true}:{question:Pick<Question,'id'>&Partial<Question>;partId?:string;actions?:boolean}){
  const parts=list(question.parts),part=partId?parts.find(p=>p&&p.id===partId):undefined;
  return <MathScope enabled={!!question.mathEnabled}><div className="quality-source">
    {partId?<><h4>{tr('公共材料')}</h4><Markdown>{text(question.stemMarkdown)}</Markdown>{part?<section><h4>{text(part.title)||partId}</h4><MathScope enabled={part.mathEnabled??!!question.mathEnabled}><SourceBody value={part}/></MathScope></section>:<p className="notice">{tr('指定小题已不存在，反馈和历史证据仍保留。')}</p>}</>:<><SourceBody value={question}/>{parts.map((value,index)=><section key={value?.id||index}><h4>{tr('小题 {0} · {1}', index+1, text(value?.title))}</h4><MathScope enabled={value?.mathEnabled??!!question.mathEnabled}><SourceBody value={value}/></MathScope></section>)}</>}
    {actions&&<div className="quality-actions"><a className="button" href={href('questions', question.id)} target="_blank" rel="noopener noreferrer">{tr('打开原题（新窗口）')}</a><a className="button" href={`#/questions/${idPath(question.id)}/edit`} target="_blank" rel="noopener noreferrer">{tr('编辑原题（新窗口）')}</a></div>}
  </div></MathScope>;
}
