/** Documentation prose is separate from the schemas. Keep the wire values
 * (including defaults, enum values and IDs) identical in both languages. */
export const apiCopy = {
  answerFragment: {
    zh: '模型生成的答案片段，不包含模型的私有推理内容。结构化结果须等待 result 事件验证完成。',
    en: 'A piece of the generated answer. It excludes private model reasoning. Wait for the validated result event before using structured output.',
  },
  dailyPoints: {
    zh: '已答题目的满分覆盖，非实际得分；提交、漏答及主观待判分别表示。',
    en: 'Maximum points available for the questions answered, regardless of points earned. Submission status, skipped questions and written answers awaiting grading are reported separately.',
  },
  missingTaxonomy: {
    zh: '旧任务分类或标签失效，新增题目与新保存的资料不自动归类',
    en: 'The selected category or tag no longer exists. New questions and saved resources will remain unassigned.',
  },
  examQuestion: {
    zh: 'ExamQuestion：题干、选项、难度与分值；交卷前不含参考答案',
    en: 'ExamQuestion contains the prompt, options, difficulty and points. The reference answer is withheld until submission.',
  },
  originList: {
    zh: '完整来源，不截断；错题为各仍错来源的最新已判错误，收藏/复习为当前成员关系及各来源最新历史。',
    en: 'All sources, without truncation. Mistakes include the latest incorrect graded attempt for each unresolved source. Favorites and due reviews include current set memberships and the latest retained attempt per source.',
  },
  overview: {
    zh: '由当前已注册接口在启动时自动生成。输入结构来自共用校验器；ID引用、版本冲突、计分和内容规则由服务继续校验。写操作仅限同源请求；此本地服务默认不提供多用户鉴权。',
    en: 'The API uses shared input validators. The service also checks referenced IDs, version conflicts, scoring and content rules. Writes require the same origin. The local service has no multi-user authentication by default.',
  },
  pdfIndex: {
    zh: 'PDF全文索引由前台PDF.js任务逐页提交，搜索仅查询派生FTS。扫描件返回needs_ocr；运行租约可取消、暂停及恢复。',
    en: 'The PDF.js client submits extracted pages. Search uses the derived full-text index. Scanned documents return needs_ocr. You can pause, resume or cancel an indexing job.',
  },
  taskQueued: { zh: '任务已进入设备队列', en: 'Task queued on this device.' },
  taskStart: {
    zh: '操作必须在允许的列表中。教材总结和生成支持使用 steps 分块提交；其他操作使用 body。',
    en: 'Only supported operations can be queued. Use steps to submit textbook summaries or question generation in batches. Use body for other operations.',
  },
  taskList: {
    zh: '返回任务状态摘要，不包含输入、结果文件或模型输出片段。',
    en: 'Returns task status summaries without inputs, output files or model response fragments.',
  },
  taskDownload: { zh: '下载已经完成的二进制结果', en: 'Download the completed binary output.' },
  acceptStream: {
    zh: '默认 application/json；Web/桌面传 text/event-stream 可实时接收执行阶段、答案片段和最终结果。',
    en: 'Defaults to application/json. Web and desktop clients can request text/event-stream for progress, answer fragments and the final result.',
  },
  aiStream: {
    zh: 'AI 流式模式：Accept: text/event-stream，逐帧 data: JSON + 两次换行；事件为 status、delta、result 或 error，注释心跳应忽略。result 仅在结构校验、版本校验与服务端写入成功后发送；delta 尚未验证，不代表已保存。流已建立时错误通过 error 事件的 statusCode/code/message 返回；建立流之前仍可能返回正常 HTTP 错误。取消或断开连接会中止模型请求，未完成的结果不保存。Android 使用同进程进度通道并等待 JSON 与本地持久化完成，不走 HTTP SSE。',
    en: 'Set Accept to text/event-stream for server-sent events. Each data frame contains JSON and ends with a blank line. Ignore heartbeat comments. The event types are status, delta, result and error. A delta is provisional. The service emits result only after validation, version checks and persistence succeed. An error event carries statusCode, code and message. Before streaming begins, the server can return an HTTP error. Canceling or disconnecting stops the model request and discards unfinished results. Android uses an in-process progress channel and waits for the JSON response and local save.',
  },
  streamResponse: {
    zh: '默认 JSON；可通过 Accept 请求执行进度事件流。',
    en: 'Returns JSON by default. Set the Accept header to request a progress stream.',
  },
  configuration: {
    zh: '独立配置迁移只处理常规偏好与可选 AI 非敏感设置，不含题目、笔记或 API 密钥。先 POST import/preview，再携带 fingerprint 与 confirmed:true 导入；若预览将清理历史/草稿，还须 confirmedRetention:true。配置或作答记录变化后须重新预览。更换服务端点会清除旧密钥，同端点保留本机密钥。',
    en: 'Transfers preferences and optional non-sensitive AI settings. Questions, notes and API keys are excluded. Call POST /api/settings/import/preview, then send the fingerprint and confirmed set to true. If history or drafts would be removed, also set confirmedRetention to true. Preview again after settings or attempts change. Changing a provider endpoint clears its local key. Keeping the endpoint preserves the key.',
  },
  databaseMigration: {
    zh: 'domainIds为空表示整体迁移，否则保留指定领域及相关完整历史和必要引用。导出必须携带最新预览fingerprint，源数据变化返回409。数据库下载返回application/vnd.sqlite3二进制，包含学习记录、作答、草稿及AI分析历史，清除AI密钥。导出只处理独立副本。',
    en: 'Leave domainIds empty for a complete migration. Otherwise the archive contains the selected subjects, related history and required references. Supply the latest preview fingerprint. A changed source returns 409. The download contains a separate SQLite snapshot with progress, attempts, drafts and AI history. API keys are removed from the copy.',
  },
  contentExport: {
    zh: '只读领域内容导出。domainIds为空只预览目录，build必须携带同scope的expectedFingerprint。两种组织方式都返回一个ZIP，包内manifest.json决定迁移或分享用途，按清单整包导入。combined合并去重，per_domain在包内按领域分片。响应dataBase64为ZIP字节。',
    en: 'An empty domainIds list only previews the catalog. To build a package, send expectedFingerprint for the same scope. Both modes return a single ZIP in dataBase64. The root manifest.json specifies whether to share or migrate content. Import the whole ZIP. The combined mode removes duplicates across subjects. The per_domain mode splits the contents by subject.',
  },
  packageManifest: {
    zh: 'ZIP根目录manifest.json描述包用途、分片与SHA256。导入先预览，再携带fingerprint确认，可信迁移需confirmedTrusted，超限清理需confirmedRetention。',
    en: 'The root manifest.json declares the package purpose, files and SHA-256 checksums. Preview the package first, then confirm with its fingerprint. Trusted migrations require confirmedTrusted. Changes that remove excess history or drafts require confirmedRetention.',
  },
  learning: {
    zh: '学习记录按题集或随机练习来源隔离。错误状态、必要题目快照及来源摘要独立于整卷历史保留；按交卷时间取最近已判结果，未判主观题不覆盖已有判定。历史已清理时historyAvailable=false，不提供失效的复盘链接。收藏属于整题，组合小题独立掌握、笔记与复习。读取只加载当前页正文，不写入缓存。重置学习进度另需预览指纹与显式确认，保留收藏、笔记、历史成绩和草稿。',
    en: 'Study sets and quick practice keep separate progress. Mistakes, essential snapshots and source summaries survive history cleanup. The latest graded submission takes precedence. An ungraded answer does not replace an earlier verdict. If historyAvailable is false, no replay link is returned. Favorites belong to the whole question. Each part keeps its own mastery, notes and reviews. Reads load only the current page without writing to the cache. Resetting progress requires a preview fingerprint and explicit confirmation. Favorites, notes, past scores and drafts are preserved.',
  },
  statistics: {
    zh: '只读学习统计，按配置时区的提交日期和复习日期归属。真实已答次数、去重知识项、漏答、未判与旧记录未知状态分开；正确率为正确/(正确+部分正确+错误)，无已判时为null。时长仅汇总实际答过且具有计时记录的提交，包含可能的停留时间。周报周一至周日；本周对比上周相同已过时段。历史裁剪保留学习摘要，主动重置后不借旧卷面重新灌入统计。',
    en: 'Dates use the configured time zone. Counts distinguish submitted answers, unique items, omissions, ungraded answers and legacy records with unknown status. Accuracy is the number of correct answers divided by all graded answers, including partial credit. It is null when none are graded. Time covers timed submissions with answers and can include idle time. Weeks run from Monday through Sunday. Comparisons use the same elapsed portion of the previous week. History cleanup retains summaries. Reset progress is never rebuilt from older submissions.',
  },
  search: {
    zh: '统一检索题目、题集、资料、学习笔记、领域、分类和标签，NFKC规范化并忽略大小写，多词取交集，SQL特殊字符按字面匹配。counts为所有类型命中量，total为当前类型，totalAll为总量。默认排除归档及未发布题目，可显式包含待审核和草稿题；不检索未保存草稿、历史回答、AI配置或密钥。PDF可检索元数据及已索引页面，Markdown可检索正文，题目答案解析仅用于匹配不返回原文。分页结果仅返回安全文本摘要，空词返回空结果；搜索派生索引可按需维护但不修改业务记录。考试期间受统一访问锁定。',
    en: 'Search questions, study sets, resources, notes, subjects, categories and tags. The search normalizes text with NFKC, ignores case, matches all terms and treats SQL characters literally. The counts field gives totals by type. The total field counts the selected type and totalAll counts all matches. Archived and unpublished questions are excluded by default. You can include pending questions and drafts. Search covers Markdown text, PDF metadata and indexed PDF pages. It excludes unsaved drafts, past answers, AI settings and keys. Answers and explanations can match without appearing in snippets. Empty queries return no results. The index can be rebuilt without changing study data. Search is unavailable during exams.',
  },
  reviewSchedule: {
    zh: 'FSRS-6调度，固定ts-fsrs 5.4.2；按原题、小题和词汇方向独立记录。默认复习目标90%，参数变更影响之后的事件。客观真实已答自动评级，主观判定后安排；漏答、未判、旧重置记录不推进。again/hard/good/easy为回忆质量，与掌握程度独立。手动新复习requestId幂等，作答评级更正重放原事件，不增加复习次数；GET预览和队列不建卡、不写入日期。暂停排除到期队列，dueAt:null清除手工改期恢复算法日期。',
    en: 'FSRS-6 uses ts-fsrs 5.4.2 and tracks each question, part and card direction separately. Target retention defaults to 90%. Changes affect future events. Submitted objective answers are rated automatically. Written answers are scheduled after grading. Skips, ungraded answers and pre-reset records do not advance the schedule. Again, Hard, Good and Easy measure recall independently of mastery. Reusing requestId cannot duplicate a manual review. Editing a rating replays the original event. GET previews and queue reads do not create cards or change due dates. Paused cards are excluded. Set dueAt to null to restore the algorithm’s date.',
  },
  specialSets: {
    zh: '特殊题集是只读聚合视图，不创建实体题集。全部错题按原题和叶题合并，来源A答对不会清除来源B仍错的题；展示最近错误快照，完整origins记录各仍错来源及历史版本。全部收藏/待复习覆盖未入集或未练习的存活原题，展示当前内容，origins保留当前题集成员关系及各来源最近保留作答，无关联来源标记library。',
    en: 'These read-only views do not create study sets. Mistakes are grouped by question and part. A correct answer in one source does not clear another source’s mistake. The most recent incorrect snapshot is shown. The origins list includes all unresolved sources and versions. Favorites and due reviews use the current questions, including questions outside study sets. Their origins include set memberships and each source’s latest retained attempt. An item without an associated source is marked library.',
  },
  cardCounts: {
    zh: '只读批量统计，最多100个不重复题集ID，返回顺序与请求一致。已删除题集按保留历史统计；完全不存在的ID返回零计数。',
    en: 'Reads statistics for up to 100 unique set IDs in request order. Deleted sets use retained history. Unrecognized IDs return zero counts.',
  },
  questionMetadata: {
    zh: '只读批量查询题目元数据，最多50000个唯一题号；按输入顺序返回 id/title/type/status，含待审核与归档题。不存在的题号列入 missingIds，不查询题干、答案、笔记。',
    en: 'Accepts up to 50,000 unique question IDs. Returns id, title, type and status in request order, including pending and archived questions. Unknown IDs appear in missingIds. No prompts, answers or notes are loaded.',
  },
  questionHistory: {
    zh: '单题统计仅计入真正填写并提交的作答，整卷漏答与草稿不计。正确、部分正确、错误、未判分别统计；answered为四类总和。组合题可按partId查小题，未指定时汇总整组。详情默认每个叶题保留最近10次，maxQuestionHistory可配置，0关闭详情保留；整卷仍保留时共享原回答，整卷裁剪前只归档仍在单题保留范围内的完整快照。详情裁剪不清累计统计或整卷。重置进度后旧详情标beforeReset，不参与重置后的统计。unknown表示旧内容已清理且不能确认是否实际填写，不计入answered。history传summary=false时省略累计统计且不执行统计查询，适用于侧栏已经单独读取statistics的页面。',
    en: 'Counts only answers actually submitted. Drafts and unanswered items are excluded. The answered total counts correct, partially correct, incorrect and ungraded responses. Specify partId for a single part or omit it for the whole group. Each part keeps 10 recent details by default. Set maxQuestionHistory to 0 to disable detail retention. Details refer to retained attempts and are copied only when those attempts are removed. Trimming details preserves totals and full attempts. Earlier records marked beforeReset are excluded after a reset. Older records whose completion cannot be verified are marked unknown and excluded from answered. Use summary=false to skip the statistics query when totals were loaded separately.',
  },
  grading: {
    zh: 'gradingRequirements为可选本次判题覆盖（最多10000字符）；省略时继承已提交作答冻结的要求，或指定题集版本的要求；显式空字符串取消本次额外要求。实际使用要求与题目、参考解析及作答一起发送，并写入AI结果，原题不受影响。结果verdict为correct/partial/incorrect；计分题与建议分数一致，不计分题仍返回判定。结果须经用户显式应用才改变作答、单题统计和错题状态。旧无分数且无明确判定的分析标记requiresRegrade，须重新判题后应用。',
    en: 'Use gradingRequirements to override the criteria for this request, up to 10,000 characters. Omit it to inherit the submitted snapshot or selected set version. An empty string clears extra criteria. The effective criteria are sent alongside the question, reference solution and response. They are recorded in the AI result without editing the original. A verdict of correct, partial or incorrect is returned even without scoring. For scored questions the verdict must agree with the suggested score. Applying the result explicitly updates responses, statistics and mistakes. Legacy unscored results without a verdict are marked requiresRegrade and must be graded again.',
  },
  timing: {
    zh: '普通练习累计活跃时长，GET不会启动或推进计时。resume需带当前expectedSessionId（首次为null），checkpoint/pause的elapsedMilliseconds为本session从零开始的单调累计毫秒；重复、过期checkpoint及旧session暂停不会重复计时。考试保持绝对截止时间，不支持此接口。',
    en: 'Practice counts active time. GET does not start or advance the timer. Send the current expectedSessionId when resuming, or null the first time. For checkpoint and pause, elapsedMilliseconds is the total since this session began. Repeated or stale checkpoints and pauses from older sessions do not add time twice. Exams use an absolute deadline and do not support this endpoint.',
  },
  setPreview: {
    zh: '全卷创作预览：questions仅导航元数据，previewQuestions仅本页完整题干、参考答案、解析及有效判题标准；inheritedGradingRequirements仅本页原标准，questionVersions为全卷源题版本。随机保存传previewQuestionIds与expectedQuestionVersions锁定预览选题，原题修改或不再符合筛选时409，绝不静默重新抽题。',
    en: 'The questions field contains navigation metadata. The previewQuestions field includes full prompts, reference answers, explanations and effective grading criteria for this page only. The inheritedGradingRequirements field contains the original criteria for this page. The questionVersions field covers the whole set. When saving a random set, supply previewQuestionIds and expectedQuestionVersions. A changed or ineligible question returns 409 without silently selecting a replacement.',
  },
  restoreSet: {
    zh: '恢复前确认所有成员原题已审核发布且题集非空。首次恢复且未经编辑的旧集合无分题集按原顺序重新读取已审核题目，保持无分数并产生新版本；其他题集保留原快照、版本和分值。恢复均不改写历史作答。',
    en: 'The set must be nonempty and every source question must be approved and published. On the first restore of an unedited legacy collection, the service loads approved questions in the original order and creates a new unscored version. Other sets retain their snapshots, versions and points. Existing attempts are unchanged.',
  },
  snapshot: {
    zh: '返回这份题集保存的单题快照与解析，含组合题公共材料；不从当前题库替换历史内容。',
    en: 'Returns the question snapshot and explanation saved in this set, including shared material for grouped questions. Later edits to the question bank do not replace the snapshot.',
  },
  navigation: {
    zh: 'summary=true 仅返回答题导航所需信息，省略题干、选项与材料正文，适用于大型题集浏览。',
    en: 'Use summary=true for navigation metadata without prompts, options or shared passages. This reduces the payload for large study sets.',
  },
  setCards: {
    zh: '题集卡片专用分页接口，数据库筛选、计数并仅解码当前页；说明最多1000字符，不包含成员题号、快照、筛选条件或逐题分值表。按更新时间降序、原始插入次序稳定排序。archived=true表示包含已归档；越界页收敛到最后一页。',
    en: 'Filters and counts in the database and decodes only the requested page. Descriptions are limited to 1,000 characters. Cards omit question IDs, snapshots, filters and per-question scores. The newest updates appear first, with ties in insertion order. Set archived=true to include archived sets. Out-of-range pages return the last page.',
  },
  setMetadata: {
    zh: '仅按ID查询题集是否存在及名称、归档状态和版本，不展开题目或计算分值。',
    en: 'Looks up the name, archive status and version by ID, without loading questions or calculating points.',
  },
  download: {
    zh: '文件导出可能按格式返回Markdown、PDF或二进制；JSON导出返回完整封包。',
    en: 'Depending on the requested format, the response contains Markdown, PDF, binary content or a complete JSON envelope.',
  },
  about: {
    zh: '运行时自动生成的本地学习站API。AI密钥仅用于请求服务商，不进入文档、AI记录与分享包。交互文档在本机运行，可直接试用接口。',
    en: 'This interactive API is generated from the routes and validators in the running app. You can try requests against the local database. API keys are used only when contacting providers and are excluded from the documentation, AI history and shared packages. Schema defaults are shown exactly as stored, including the default resource type and question frequency note.',
  },
  eventSchema: {
    zh: '每个 data 帧的 JSON 遵循 AiProgressEvent；仅 result 是完整验证后的结果。',
    en: 'Each data frame contains JSON matching AiProgressEvent. Only a result event contains a complete, validated response.',
  },
  apiTitle: { zh: '认知星图 · Noetic Atlas API', en: 'Noetic Atlas API' },
  success: { zh: '成功', en: 'Success' },
  failure: { zh: '请求失败', en: 'Request failed' },
  streamExample: {
    zh: 'data: {"type":"status","stage":"preparing","message":"正在准备 AI 任务"}\n\ndata: {"type":"result","result":{}}\n\n',
    en: 'data: {"type":"status","stage":"preparing","message":"Preparing AI request"}\n\ndata: {"type":"result","result":{}}\n\n',
  },
} as const;
