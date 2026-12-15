import type { Question, VocabularyData } from '../models/types.js';
import { vocabularyPromptIsSafe } from './vocabulary.js';

// Reviewed variants for the senses in the generated English word bank only.
// Neither a shared gloss nor a shared WordNet sense establishes spelling equivalence.
const variants = new Map<string, string>();
for (const pair of [
  'adviser advisor',
  'aeroplane airplane',
  'ageing aging',
  'agonising agonizing',
  'aluminium aluminum',
  'anaemia anemia',
  'analog analogue',
  'auntie aunty',
  'ax axe',
  'blond blonde',
  'caliber calibre',
  'catalog catalogue',
  'centimeter centimetre',
  'characterise characterize',
  'cigaret cigarette',
  'civilised civilized',
  'color colour',
  'colored coloured',
  'cosy cozy',
  'counseling counselling',
  'counsellor counselor',
  'defence defense',
  'dialog dialogue',
  'diarrhea diarrhoea',
  'emphasise emphasize',
  'endeavor endeavour',
  'enrol enroll',
  'favorable favourable',
  'favorite favourite',
  'fertiliser fertilizer',
  'fiber fibre',
  'flavor flavour',
  'flier flyer',
  'fulfil fulfill',
  'gaol jail',
  'gram gramme',
  'gray grey',
  'grueling gruelling',
  'harbor harbour',
  'honor honour',
  'jewellery jewelry',
  'kilometer kilometre',
  'laborer labourer',
  'liter litre',
  'materialise materialize',
  'millimeter millimetre',
  'modernise modernize',
  'neighbor neighbour',
  'neighborhood neighbourhood',
  'odor odour',
  'organisational organizational',
  'organised organized',
  'parlor parlour',
  'rumor rumour',
  'sceptical skeptical',
  'scepticism skepticism',
  'scrutinise scrutinize',
  'sizable sizeable',
  'skilful skillful',
  'somber sombre',
  'specialisation specialization',
  'specialised specialized',
  'standardised standardized',
  'subsidised subsidized',
  'sulfur sulphur',
  'summarise summarize',
  'theater theatre',
  'tranquility tranquillity',
  'tumor tumour',
  'vapor vapour',
  'vigor vigour',
  'visualise visualize',
  'waggon wagon',
  'watercolor watercolour',
  'wilful willful',
  'world-wide worldwide',
]) {
  const [left, right] = pair.split(' ');
  variants.set(left!, right!);
  variants.set(right!, left!);
}

// Contrast the usage, register or sense, without reversing examples that may
// contain the answer or belong to a different sense on a multi-sense card.
const hints = new Map(
  Object.entries({
    adviser: '可指指导学生选课的学业顾问，接受两种拼写',
    advisor: '可指指导学生选课的学业顾问，接受两种拼写',
    consultant: '常指受聘提供专业咨询的顾问',
    accomplish: '侧重完成任务，常与 task 搭配',
    achieve: '侧重通过努力获得成果，常与 success 搭配',
    attain: '侧重达到某一水平，常与 level 搭配',
    accomplice: '指参与者本人',
    complicity: '指参与不当行为这一事实',
    ad: '写出两字母简称',
    advertisement: '单条广告，写全称',
    advertising: '广告活动或行业',
    absorb: '如海绵吸水',
    ingest: '如摄入食物',
    airfield: '供飞机起降的场地',
    airport: '通常设有航站楼的航空港',
    assure: '常接人作宾语，向某人保证',
    ensure: '强调确保某事发生',
    cm: '厘米的单位符号',
    km: '千米的单位符号',
    mm: '毫米的单位符号',
    gram: '公制质量单位，接受两种完整拼写',
    gramme: '公制质量单位，接受两种完整拼写',
    atm: '标准大气压的缩写',
    psi: '磅力每平方英寸的缩写',
    bookcase: '指整件家具',
    bookshelf: '可指一块放书的搁板',
    capacitance: '常指储存电荷的能力，即电容',
    capacitor: '指储存电荷的元件',
    clothing: '衣物的集合称呼',
    garment: '可以逐件计数的衣物',
    commemorate: '动词，如举行仪式以纪念',
    remembrance: '名词，如追思或纪念',
    diaper: '美式常用说法',
    nappy: '英式常用说法',
    napkin: '也可表示餐巾的词',
    ewe: '母绵羊',
    nanny: '母山羊',
    inquire: '用 i 开头的拼写',
    enquire: '用 e 开头的拼写',
    inquiry: '用 i 开头的名词',
    enquiry: '用 e 开头的名词',
    pavement: '人行道的英式说法',
    sidewalk: '人行道的美式说法',
    gasoline: '汽油的美式说法',
    petrol: '汽油的英式说法',
    whiskey: '采用爱尔兰常见的七字母拼写',
    whisky: '采用苏格兰常见的六字母拼写',
  }),
);

type Gloss = Pick<VocabularyData, 'headword' | 'meaningPrompt'>;

/** Match only unedited, generated WordNet glosses. Shared imports can remap
 * IDs. Custom hints, aliases, stricter grading and disabled cards are preserved. */
export function generatedEnglishGloss(question: Question): VocabularyData | undefined {
  const v = question.vocabulary;
  if (
    !v ||
    v.language !== 'en' ||
    v.reverseEnabled === false ||
    v.caseSensitive ||
    v.trim === false ||
    v.acceptedAnswers.length !== 1 ||
    v.acceptedAnswers[0] !== v.headword ||
    question.type !== 'short_answer' ||
    question.title !== v.headword ||
    !question.stemMarkdown.startsWith('**' + v.headword + '**\n\n请回忆其英文含义、中文释义') ||
    !question.sourceRefs.some((source) => source.url === 'https://wordnet.princeton.edu/')
  )
    return;
  const clauses = [...question.answerMarkdown.matchAll(/中文义项[：:]([^\n]+)/g)].flatMap((match) =>
    match[1]!
      .split(/[；;]|。(?!$)/)
      .map((text) => text.trim())
      .filter(Boolean),
  );
  if (v.meaningPrompt === [...new Set(clauses)].join('；')) return v;
}

function formHint(word: string, others: string[]) {
  if (word.length < 2 || !/^[a-z-]+$/.test(word)) return;
  const peers = others.filter((other) => other.length === word.length);
  // Reveal at most one distinguishing character. Do not guess a semantic
  // distinction when the source explicitly gives the same sense to both words.
  const position = [...word].findIndex((letter, i) => peers.every((other) => other[i] !== letter));
  if (position < 0) return;
  return `共 ${word.length} 个字符，${position === 0 ? '首字母' : '第 ' + (position + 1) + ' 个字符'}为 ${word[position]}`;
}

export function prepareEnglishReverse(questions: Question[], peers: Gloss[] = []): Question[] {
  const groups = new Map<string, Set<string>>();
  const cards = questions.map(generatedEnglishGloss);
  for (const item of [...cards, ...peers]) {
    if (!item) continue;
    const words = groups.get(item.meaningPrompt) || new Set<string>();
    words.add(item.headword);
    groups.set(item.meaningPrompt, words);
  }
  return questions.map((question, index) => {
    const v = cards[index];
    if (!v) return question;
    const alias = variants.get(v.headword);
    const acceptedAnswers = alias ? [v.headword, alias] : v.acceptedAnswers;
    const others = [...groups.get(v.meaningPrompt)!].filter(
      (word) => !acceptedAnswers.includes(word),
    );
    if (!others.length && !alias) return question;
    const hint = others.length ? hints.get(v.headword) || formHint(v.headword, others) : '';
    const meaningPrompt = hint ? `${v.meaningPrompt}（${hint}）` : v.meaningPrompt;
    const vocabulary = { ...v, acceptedAnswers, meaningPrompt };
    if (
      (others.length && !hint) ||
      meaningPrompt.length > 8000 ||
      !vocabularyPromptIsSafe(vocabulary)
    )
      return { ...question, vocabulary: { ...v, reverseEnabled: false } };
    return { ...question, vocabulary };
  });
}
