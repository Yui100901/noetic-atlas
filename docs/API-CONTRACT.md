# 认知星图 API 契约

认知星图（noetic-atlas）采用 React、Fastify、TypeScript 与 SQLite。桌面服务默认监听 `127.0.0.1:4317`；Android 使用同一业务模块和 SQLite WASM。本文说明关键行为和事务边界，字段结构以启动时自动生成的 OpenAPI 为准。

- [交互式接口文档](http://127.0.0.1:4317/api/docs/)：Swagger UI，可查看参数并在本机试用。
- [OpenAPI JSON](http://127.0.0.1:4317/api/openapi.json)：由当前注册路由及共用 Zod 校验器自动生成；Android 本地 API 也提供此 JSON。
- 文档默认跟随当前数据库的界面语言。Swagger UI 顶部可以选择 Auto、English 或简体中文。直接访问 [English OpenAPI JSON](http://127.0.0.1:4317/api/openapi.json?lang=en) 或 [中文 OpenAPI JSON](http://127.0.0.1:4317/api/openapi.json?lang=zh-CN) 可以临时指定语言。切换文档不写入配置，字段、枚举、默认值和接口行为保持不变。
- [数据类型](../shared/models/types.ts)、[系统配置](../shared/models/settings.ts)、[自适应复习](../shared/models/adaptive-review.ts)、[学习统计](../shared/models/analytics.ts)、[AI 类型](../shared/ai/ai.ts)、[分享封包](../shared/models/sharing.ts)。
- [使用说明书](./使用说明书.md)、[README](../README.md)。

服务为单用户本地应用，默认没有多用户鉴权。写操作限制同源，远程部署应在受保护的入口后使用。接口文档只生成说明，不安装额外业务校验器，也不改变响应序列化。返回错误统一为 `{error:{code,message,details?}}`；批量写入先验证后以事务提交。

## 分页与通用查询

分页数据使用 `{items,total,page,pageSize}`，页码从 1 开始。资料、题集、作答历史、领域、分类、标签、资源与 AI 记录等列表传入 `page` 或 `pageSize` 时返回分页对象；不传分页参数时可供内部选择器获取完整数组。常用每页数量为 10、20、50、100。题目列表始终返回分页对象。

所有筛选条件取交集。分类筛选包含子类；题目标签支持 `tagMode=all|any`。对字段版本的乐观校验使用返回记录的 `updatedAt`；发生 409 后应刷新记录，保留未提交的编辑内容，再重新确认。

| 接口 | 用途 |
| --- | --- |
| `GET /api/health` | `{ok:true}` 健康检查 |
| `GET /api/bootstrap` | 领域、分类、标签、默认配置和统计 |
| `GET /api/taxonomy` | 完整领域／分类／标签树，供选择器使用 |
| `GET /api/{domains,categories,tags}` | 对应实体列表与分页查询 |
| `POST /api/{domains,categories,tags}` | 新建知识归类 |
| `PUT /api/{domains,categories,tags}/:id` | 修改知识归类 |
| `DELETE /api/{domains,categories,tags}/:id` | 删除无引用项；有引用返回 409 |

领域 Domain 与多级 Category 表达知识归属。分类父子必须同领域，禁止循环。题目和资料可使用多个分类。Tag 的 `domainId:null` 表示全局标签；领域标签只用于匹配领域的内容。`kind` 为 `topic|method|custom`，method 表达概念、应用、对比、排错等全局学习方式。难度 D1–D4、深度 L1–L4、频次 F0–F3 使用独立结构化字段，不复制为普通标签。

## 题目

- `GET /api/questions`：支持 search、page、pageSize、domainId、categoryId、tagIds、tagMode、type、difficulty、depth、frequency、collection、status、favorite、due、wrong。
- `GET /api/questions/:id` 和 `GET /api/questions/:id/detail` 返回题目、答案解析与本机学习状态。备份中原题号为 `new`、`review`、`import` 或 `import-template` 时，请用带 `/detail` 的路径访问，网页入口为 `#/questions/:id/detail`。
- `GET /api/questions/:id/statistics?partId=...`：实际填写并提交的累计次数，以及 correct、partial、incorrect、ungraded；草稿与整卷漏答不计。answered 为四类总和，unknown 为旧数据无法确认是否填写的数量，不计入作答次数。
- `GET /api/questions/:id/history?partId=...&page=1&pageSize=10`：最近完整作答及 summary、retention，始终分页。包含当时题目、公共材料、答案解析、个人回答、判定、分值与来源；historyAvailable 表示整卷是否还在。组合题可按 partId 查询，省略时汇总各小题。
- 详细历史可加 `summary=false`，省略 summary 且不执行累计统计查询；用于“学习情况”侧栏已单独读取 statistics 的页面。默认仍返回 summary。
- `GET /api/vocabulary?word=...`：按NFKC及大小写规范化后的英语词头精确查找，返回`{word,matches:[{id,title,status}]}`。英文领域或题号经分享重映射后仍按实际领域及词头查询；缺词返回空数组，不自动新增或改变审核状态。多份词卡保留各自状态供选择。网页引用为`#/vocabulary/<词头>`，考试期间此接口同样受锁定。
- `POST /api/questions`：新增题目。显式 draft 保存为草稿，其他状态统一进入 pending；新题不能直接发布。
- `PUT /api/questions/:id`：修改题目，可携带 updatedAt 校验版本；未发布题不能借编辑直接变为 published。
- `DELETE /api/questions/:id?expectedUpdatedAt=...`：永久删除时必须提供所确认的题目版本，已更新或归档时返回 409 `QUESTION_VERSION_CONFLICT`，请刷新核对后重新确认。源题集仍引用时返回 `QUESTION_IN_PAPER`；删除清理该题学习状态及旧复习动作，保留历史作答快照与独立 FSRS 卡片／事件。原题不可用后不进入可复习队列，已有 FSRS 反馈仍可统计和迁移。保留历史的旧题号用于恢复备份，单题新建时复用此题号返回 409 `QUESTION_ID_HAS_HISTORY`，批量新增会分配新题号并在 `idMap` 中返回映射。
- `POST /api/questions/metadata`：严格接收 `{ids}`，1—50,000个不重复题号，返回 `{items,missingIds}`；按输入顺序提供 `id/title/type/status`，包含未发布状态，不读取正文或学习笔记。用于大型题集编辑与草稿恢复的只读批量核对。
- `POST /api/questions/review`：`{ids,action:'approve'|'return_to_draft',confirmed:true,expectedUpdatedAt}`。最多 500 道 pending 题，版本 map 恰好覆盖选题，整批校验后原子处理。
- `GET /api/questions/import-template`：新题 JSON 模板。
- `POST /api/questions/import-preview`：`{data:learning-new-questions封包,dedup?:{enabled?}}`，只读返回`ImportDedupPreview`，含完全重复、相似候选、输入索引与指纹。与新增和批量写入一致，含上述保留题号时返回 400 `QUESTION_ID_RESERVED`，关闭查重也会校验。
- `POST /api/questions/bulk-import`：`{data,confirmed:true,dedup?:{enabled?,expectedFingerprint?,decisions?}}`，单次最多500题。查重默认开启，新题待审核，完全重复复用；相似题必须显式确认。返回`added/reused/updated/items/idMap/dedup`，items与输入一一对应。
- `POST /api/questions/pending/export`：`{ids}`，导出带版本的待审核 JSON。
- `POST /api/questions/pending/import`：`{data,confirmed:true}`，批量修订原有待审核题，不新建、不自动发布；保留 id、pending 状态及导出时 updatedAt。
独立题库集合接口已移除，统一通过 `/api/papers` 管理题集。`QuestionBank` 与 `question_banks` 只作为旧数据库／旧 JSON 的迁移输入保留，不再是可创建的业务实体；迁移规则见下文。

题型为 `true_false、single_choice、multiple_choice、fill_blank、short_answer、essay、group`。判断答案为 `true|false`，选择题答案引用选项 key；填空题的 blanks 按顺序保存可接受答案、大小写及首尾空白规则。group 含 2–30 道独立子题，共用主干材料，组题按整组选择，作答时展开。题集可保存超过500个作答项，每次练习或考试最多500个独立作答项。图片采用托管资源链接或已验证的栅格 data URI。

查重决策为`{key:"i-N",action:"replace"|"keep"|"both",targetId?}`。保留或覆盖必须指向预览候选；所有相似项处理后才能提交。预览指纹过期、同时覆盖同一目标、无法安全映射小题标准均返回409，任何分片不落库。可信迁移与完整恢复不采用普通内容合题规则。

`dedup.enabled`省略为true；false跳过题目内容索引、hash计算、候选查询及合题，冲突题号另存，但不跳过格式、依赖、附件及准入校验。查重模式参与预览指纹，不可复用另一模式的预览。相似候选按映射后的领域相交筛选，不以细分类隔离；缺少领域时保守兜底，同ID冲突仍提示。完全重复使用全库摘要索引并核对实际学习内容，兼顾别名领域及跨学科题。批内候选按领域分别保留有限集合，避免跨域数据挤占，不进行全量两两比对。

## 资料与文件

- `GET /api/documents`：按 search、collection、kind、domainId、categoryId、tagIds、format 和分页查询。
- `GET /api/documents/kinds`：去重后的有效资料类型，不读取正文供类型选择器使用。
- `GET /api/documents/:id`、`POST /api/documents`、`PUT /api/documents/:id`、`DELETE /api/documents/:id`：管理资料，删除为归档，可传 `expectedUpdatedAt` 防止归档其他页面刚更新的版本。列表、分页及类型接口默认只返回正常资料，传 `status=archived` 查看已归档资料。详情传 `includeArchived=true` 可读取已归档资料。
- `GET /api/documents/:id/detail`：无歧义的资料详情路径。新建资料保留 `page`、`kinds`、`new`，使用这些 ID 返回 400 `DOCUMENT_ID_RESERVED`。已有资料和备份中的同名资料仍可用此路径查看，更新和归档沿用原接口。
- `POST /api/documents/:id/restore`：提交 `expectedUpdatedAt` 恢复已归档资料（旧资料无时间戳时填 null），版本冲突返回 409。保留正文、附件、历史版本和分类、标签关联。
- `GET /api/document-drafts?documentId=...`：该资料最近的编辑草稿；省略documentId仅返回新增资料上下文，按更新时间倒序，默认每个上下文最多3份。
- `POST /api/document-drafts`：`{documentId:null|string,baseDocumentUpdatedAt:null|string,state}`，允许未填标题／类型的独立草稿，返回201；不会写入正式资料。
- `PUT /api/document-drafts/:id`：`{expectedUpdatedAt,state}`，覆盖同ID草稿，版本冲突返回409；已删除稿不能通过更新复活。
- `DELETE /api/document-drafts/:id`：`{expectedUpdatedAt}`，仅删除匹配版本的草稿。
- `POST /api/document-drafts/:id/publish`：`{expectedUpdatedAt,asNew?:boolean}`，在事务内校验当前草稿、来源资料版本及正式资料规则，再保存资料并删除对应草稿；原资料更新／归档／删除时保留草稿并返回409，asNew可显式另存。

资料草稿保留完整可编辑字段及附件引用，支持SQLite和完整JSON的documentDrafts迁移。草稿不参与资料搜索、统计或内容分享；草稿引用的附件不能删除。只读取当前上下文的有界正文，保留裁剪读取轻量头部。配置maxDocumentDrafts默认3，自动保存等待复用autosaveDebounceMs。
- 资料字段含 title、kind、domainIds、categoryIds、tagIds、author、publisher、publishedYear、description。Markdown 正文保存为 bodyMarkdown；PDF 通过 assetId 关联 PDF 资源，fileName 记录文件名。
- `POST /api/assets`：`{filename,mimeType,dataBase64}`，验证字节、MIME、大小及图片尺寸，返回资源元信息。
- `GET /api/assets`：资源列表及 referenced 状态，支持分页。
- `GET /api/assets/:id`：元信息；`GET /api/assets/:id/data`：含 Base64 的完整资源；`GET /api/assets/:id/content`：准确二进制与 MIME。
- `DELETE /api/assets/:id`：仅可删除无引用资源。保护题目、资料、笔记、题集和历史作答快照中的资源引用。

支持 UTF-8 Markdown、PDF、PNG、JPEG、GIF、WebP；不接受 SVG。图片不超过单边 16384 像素及总计 4000 万像素，文件大小另受配置限制。资源字节包含在 SQLite 中，完整迁移不依赖外部文件目录。

## 题集、组题草稿与计分

- `GET /api/papers`：支持 archived、organization=domain|other、domainId 和分页；`GET /api/papers/:id` 返回题集及不含答案的题目快照，同时提供选题单位数 questionCount 与展开作答项数 answerCount。加 `?summary=true` 仅返回题目元数据，不传题干、选项和材料；需要完整内容时按题读取快照接口。
- `GET /api/papers/:id/questions/:questionId`：读取题集内指定作答项的完整快照与答案；前端独立阅读地址为`#/papers/:id/questions/:questionId`，返回目标为原题集，前后题按同一题集展开后的保存顺序确定。不会替换为当前源题内容。组合小题使用编码后的`原题ID::小题ID`。考试期间仍受其他功能访问锁限制。
- `POST /api/papers`、`PUT /api/papers/:id`：手动卷使用 questionIds；随机卷使用 filters、count 或 scoring。领域专项需 `organization:'domain',domainId`，其他卷使用 other。可选 `gradingRequirements` 为经trim的0—10000字符全卷补充要求；创建时省略或空白均无附加要求，编辑时省略保留，显式空字符串／空白清除。`questionGradingRequirements`以作答项ID为key：省略key沿用原题标准，显式字符串仅覆盖本集，空字符串本集清空。组合主观小题使用`原题ID::小题ID`，客观题或非成员ID不接受覆盖。修改创建新版本，不修改已开始作答的快照。
- `POST /api/papers/preview`：同一组题结构，返回`PaperPreview`而不保存；含题集摘要、`previewQuestions`当前页完整题目与答案解析、逐题标准、`inheritedGradingRequirements`、全部所选原题`questionVersions`及`previewPage/previewPageSize/previewTotal`。默认每页10个整题单位，`previewPageSize`支持5／10／20；公共材料与小题同页。随机首次预览返回具体选题，后续翻页或保存传`previewQuestionIds`锁定同一批ID和顺序，配合`expectedQuestionVersions`校验原题版本；服务器仍核对筛选范围和计分约束，失效返回冲突，不悄悄重新抽题。候选不足、无精确分值组合或展开后超限时拒绝，不静默放宽条件。
- `DELETE /api/papers/:id`：归档；加 `?permanent=true` 永久删除源卷，保留作答快照。其他题集和草稿中指向源卷的 `filters.paperId`、`random.paperId` 会同时清除，已选题和快照保留。源卷仍有自己的编辑草稿时拒绝删除。
- `POST /api/papers/:id/restore`：显式 `{confirmed:true}` 恢复非空且全部成员已发布的归档题集，保留原快照、版本和分值。已有作答不受影响，不因历史来源元数据而自动刷新内容。
- `GET /api/paper-drafts?context=...`：最近组题草稿数组，按 updatedAt 排序。
- `POST /api/paper-drafts`：`{context,state:PaperDraftState}`，保存新的组题草稿并按 context 裁剪最近 maxPaperDrafts 份。
- `PUT /api/paper-drafts/:id`：`{expectedUpdatedAt,state}`，继续原草稿时覆盖同一 ID，版本不符返回 `PAPER_DRAFT_VERSION_CONFLICT`。
- `DELETE /api/paper-drafts/:id` 需在请求体传入 `{expectedUpdatedAt}`，与当前草稿版本一致才可删除。

从草稿保存正式题集时，`POST /api/papers` 和 `PUT /api/papers/:id` 接受 `draft: {id, expectedUpdatedAt}`。创建时草稿的 context 应为 `new`，编辑时应为目标题集 ID。题集写入与草稿清理在同一事务完成，客户端无需再次删除。草稿已被修改、删除或不属于当前上下文时返回 409 `PAPER_DRAFT_VERSION_CONFLICT`，保留当前表单可重新选择草稿。

PaperDraftState 保存未完成的卷名、组织、题目顺序、筛选、随机规则、计分开关、逐题分值、总分及可选 gradingRequirements 等，不要求它已经满足正式成卷条件。组题草稿与答题草稿分别管理，默认上限均为 3。

Question与QuestionPart支持可选`gradingRequirements`：仅short_answer／essay可有非空值，最多10000字符，留空不触发质量缺失。Paper.gradingRequirements为全卷补充；逐题覆盖通过Paper.questionGradingRequirements保存，同时写入题集snapshot相应主观题或子题，不修改原题。`inheritedGradingRequirements`保存覆盖前标准，供编辑恢复沿用。无覆盖的题默认沿用源题要求；本集空覆盖必须与没有覆盖区分。

开始作答冻结全卷补充及每个AttemptQuestion.gradingRequirements；未提交的公开作答响应隐藏两层标准，提交后返回。继续草稿、已提交阅卷和完成卷导出使用作答快照，不从当前题库或题集回填。单题最近完整作答保留对应题目标准，可信JSON／SQLite迁移及题集分享保留两层要求；MD／PDF答案卷及完成卷显示对应要求，空白卷隐藏。普通题库自测使用原题标准，不继承任意题集的全卷补充。

计分使用最多两位小数的分值。手动卷逐题分值之和必须等于总分。随机计分卷按总分、题型分值和目标客观占比寻找组合；目标比例不能保证完全命中，会显示实际组成。计分配置随卷及作答快照保存，后续默认值变化不重算历史成绩。无分练习仍核对客观题答案，但不产生数字成绩。

## 统一搜索

`GET /api/bootstrap`的`stats.domainQuestionCounts`按领域返回`{published,pending}`。同领域多分类去重，跨领域分别计数；草稿与归档不计，零题领域由客户端显示0。计数使用紧凑题目元数据与当前分类归属，不载入题干、答案或学习笔记。

题目可含`concept:{term,meaningPrompt,acceptedAnswers}`，仅适用于简答题。`meaningPrompt`是独立短定义且不能包含主词或可接受别称。`Paper.practiceKind`支持`standard|vocabulary|concept`；概念题集复用`vocabularyDirection:word_to_meaning|meaning_to_word`传输值，界面按概念语境显示方向，不要求语言字段或读音。逆向作答隐藏概念名与解释，并按主词及收录别称核对；两个方向的FSRS计划分开保存。

词汇／概念卡的`gradingRequirements`是正向主观标准。逆向规则由快照中的`blanks.answers/caseSensitive/trim`派生（源卡预览由`acceptedAnswers`和默认配置派生），不新增可自由编辑但不影响客观判分的文本字段。默认逆向仅对双方字符串执行`trim()`和`toLowerCase()`后完全相等，不做NFKC或词内空白折叠。未提交响应仍隐藏词卡元数据及填空答案；规则只在参考阅读或交卷后呈现。答案导出`ExportQuestion`可含`reverseGradingRequirements`、`gradingDirection`，完成卷只呈现本次方向，源题附答案卷可同时展示双向规则；空白卷不含这些信息。旧`/api/papers/:id/export?answers=true`也包含双向规则。


`GET /api/search?q=关键词&type=all&sort=relevance&page=1&pageSize=20&includeUnpublished=false`。type可选`all|question|paper|document|note|domain|category|tag`，sort为`relevance|updatedAt`，pageSize为10／20／50／100。q最多100字符、8个空格分隔词，NFKC规范化、忽略大小写并取交集；SQL符号按字面匹配。空词返回零结果，不扫描或维护搜索投影；未知参数与非法值返回400。

返回`query、type、sort、includeUnpublished、page、pageSize、total、totalAll、counts、items、scope`。counts按所有类型计算，不随所选type变化；total为当前类型命中量，totalAll为合计。items只含当前页的key/type/id/title/excerpt/href/description、matchIn、domainIds及可选状态、原题／小题、更新时间。matchIn为title/id/content/reference；reference可匹配答案解析，响应只提供安全题干摘要及匹配标识，不返回参考答案全文。组合小题归原题结果，笔记按整题和小题独立；领域、分类、标签href指向题库筛选。

默认排除归档和未发布题目，显式includeUnpublished=true可加入pending/draft题及对应笔记，不加入archived。PDF 可检索元数据及已索引页面，Markdown 可检索正文，scope说明覆盖范围；AI配置、密钥、历史作答、编辑草稿和附件字节不建索引。搜索使用独立可重建`search_read_model`和`search_projection_pending`，源变更触发脏标记，按现有投影规则更新派生数据；不修改源记录。完整JSON迁移从源内容重建，SQLite／Android恢复丢弃外来索引和触发器后重建，独立版本为`search_projection_version=2`，旧索引升级时自动从原文重建。接口遵守考试访问锁定和统一安全头。

## 学习统计与周报

- `GET /api/analytics?from=YYYY-MM-DD&to=YYYY-MM-DD&timeZone=Asia/Shanghai`：默认近30天，日期含首尾，一次最多366天；时区省略时取系统配置。返回`range、summary、daily、domains、types、recommendations、quality`，以及可选的`adaptive`自适应复习统计。
- `GET /api/analytics/weekly?week=YYYY-MM-DD&timeZone=Asia/Shanghai`：任意日期归到周一，默认本周；返回`weekStart、weekEnd、timeZone、generatedAt、isCurrentWeek、current、comparison`。当前周`matched_elapsed`对比上周相同已过秒数，已结束周`full_week`对比完整上周。

summary及daily.metrics提供提交量、实际填答量、去重作答项／原题、correct／partial／incorrect／ungraded、漏答omitted和旧状态unknown、graded、accuracy、elapsedSeconds、可靠计时及缺时长提交数、复习动作与活跃天数。accuracy为0—100百分比或null，分母仅correct+partial+incorrect，部分正确不算完全正确。实际作答仅含非空回答的提交，空白交卷只增加提交量和漏答量；重复作答量与tuple原题／小题去重覆盖分开。时长只计真实答过且具有可靠计时的提交，不能等同专注时长。

domains/types为作答表现分布，不分摊整卷时长；领域允许重叠，分项不能加总。quality包含未知作答、缺失题型／领域／时长、已重置排除量及说明。读取只投影学习摘要、相关提交元数据和复习时间，不加载题库、笔记或作答正文，不修复缓存、不写入历史；已有reset标记阻止保留旧卷面回灌。新增提交在learning_results保存可选elapsedSeconds与item的type/categoryIds/tagIds/difficulty；旧备份缺字段可只读核实，无法恢复的部分明确缺失，完整迁移保留新字段。

comparison提供mode、对比日期及label、同口径summary，以及作答量、提交量、时长、活跃日绝对差和accuracyPoints百分点差；任一期间无已判样本时accuracyPoints为null。周报依据当前记录实时计算，后续判分会更新过去周的结果。两个接口都受考试锁定约束。

## 每日推荐与进度

- `GET /api/daily-push`：返回配置、today、最近30条recent、未读数量和下次推荐日期；读取不生成题集、不改写记录或重建派生数据。
- `POST /api/daily-push/check`：到达配置时间后按日期幂等生成普通计分题集，返回`{generated,record,overview}`。生成时冻结`answerItems`的原题／小题身份、题型和满分，不存答案正文。
- `POST /api/daily-push/:id/read`：标记已查看，不改变学习进度。

默认FSRS模式的复习候选仅含有效到期计划，优先短期重学、逾期及更早日期；暂停和未到期旧题不能用于补足复习分值。分钟步骤按准确时刻进入日计划，普通间隔复习可覆盖当天稍晚到期任务，实时队列则始终要求已到当前时刻。`reduceNewWhenOverdue`开启时，到期复习可用分值超过复习目标的部分可占用新题额度，结果以`reallocatedPoints`和`reason`说明；不足仍可补新题。组合小题任一到期可选择整组，但不将其他小题标为已完成复习。固定模式保持原学习证据与优先级。

today及recent的每条记录包含`paperAvailable`和`progress`。progress的status为`not_started|in_progress|submitted|completed|unavailable`；提供`totalQuestions、answeredQuestions、answeredPoints、totalPoints、percent、omittedQuestions、pendingGradingCount`，以及`resumeAttemptId、resultAttemptId、submittedAt、historyAvailable、detailsAvailable`。已答按保存的实际非空回答计算，组合题展开计数；answeredPoints为对应题目满分之和，percent为分值覆盖比例，与实际得分无关。全部填写且提交才completed，未判主观题另计；漏答提交为submitted。

统计仅使用原推荐版本，取覆盖分值最高的一份提交，依次以已答数、提交时间打破相同覆盖；没有提交时取最近草稿，不能把多次练习叠加。resumeAttemptId独立指向最近保留草稿，已有完成记录后重练也可继续。历史裁剪后使用轻量learning_results保留进度，但resultAttemptId为null；主动重置学习进度会清除该摘要。缺少原始分母时status为unavailable，不猜测数值。查询按最近推荐批量读取身份／分值／作答存在性，不传题干、参考答案或个人回答正文；SQLite特有表达式封装在数据库适配层。

## 作答计时与考试模式

- `POST /api/papers/:id/attempts`：可选 `{mode:'practice'|'exam',durationMinutes:1..1440,count?:1..500,selection?:'ordered'|'random'}`，创建一次独立作答。count 按父题／组合组选题，展开后仍不得超过500个作答项。大型题集必须显式指定本次题量，缺失返回 `QUESTION_SET_SESSION_LIMIT`；不能静默截取前500题。ordered 按题集顺序从头选题，random 不重复随机抽取，题集本身保持完整。普通练习默认顺计时；考试时长缺省取系统 examDurationMinutes，初始 120 分钟。
- `GET /api/papers/:id/drafts`：该卷最近未交卷作答，受 maxDraftsPerPaper 限制；继续答题使用原 attempt ID。
- `GET /api/attempts`：按 paperId、source=paper|quick、status=in_progress|submitted 与分页查询。
- `GET /api/attempts/:id`：作答快照；未交卷隐藏答案、解析和填空标准答案。
- `PUT /api/attempts/:id`：`{answers:Record<questionId,{value}>}`，合并并持久化本次传入答案，不新建草稿。
- `POST /api/attempts/:id/timing`：普通练习计时。开始或恢复时传`{action:'resume',sessionId,expectedSessionId}`，首次`expectedSessionId`为null，其后取已读取的当前会话ID；状态变化返回409，须重新读后按用户当前页面状态决定是否重试。检查点及暂停传`{action:'checkpoint'|'pause',sessionId,elapsedMilliseconds}`，毫秒数为该会话从零开始的单调累计，不是整份作答的累计。返回Attempt及`practiceTiming`。保存以最大已确认会话值增量累计；重复暂停、较旧检查点和过期会话不重复计时。考试不能使用此接口。
- `POST /api/attempts/:id/submit`：可选 `{answers}`，交卷并计算客观题得分，固定 elapsedSeconds；重复交卷不重复累计错题。
- `PUT /api/attempts/:id/review`：`{scores?,mastery?,verdicts?,ratings?}`，交卷后保存主观评分、掌握自评、correct／partial／incorrect 判定或本次回忆反馈；`ratings`按叶题ID传入`again|hard|good|easy|null`。数字评分限主观题 0 至快照满分，null 撤销评分。计分题判定必须与分值一致；不计分题可以只判对错。不能修改客观得分。
- `GET /api/exams/active`：`{attempt:Attempt|null}`，查询当前考试。
- `POST /api/exams/sync`：同步到期状态，返回当前考试；`POST /api/attempts/:id/sync` 同步一份作答并返回 Attempt。
- `POST /api/quick-practice`：指定 questionId，或使用 filters 与 excludeQuestionId 随机单题自测；`POST /api/attempts/:id/reveal` 仅允许随机／单题会话提前查看解析。

作答详情和写入结果的 `contentVersion` 对应本次作答的状态、答案和评分。客户端保存草稿、交卷和阅卷时应传 `expectedContentVersion`，取自上次读取或写入成功的返回值。计时心跳不改变此版本。冲突时返回 409 `ATTEMPT_VERSION_CONFLICT`，不写入任何修改。页面保留本地输入，重新读取后合并不同题的改动，同一项的冲突需确认。兼容未传版本的旧客户端，这些请求无法检测过期内容。

组合题中满分舍入为 0 的主观小题使用 `verdicts` 独立判定。传数字评分返回 400 `ZERO_POINT_VERDICT_REQUIRED`。AI 评价时该小题的 `score` 和 `maxPoints` 均为 null。完成卷中不计分的主观题保留 `grading: "unscored"`，另以 `verdict` 返回已确认判定或 null。Markdown 和 PDF 均显示文字判定，空白卷和答案卷不带出该记录。

普通练习只累计已确认的前台作答时段，GET及答案自动保存不会启动或推进计时。`practiceTiming`保存`elapsedMilliseconds、sessionId、sessionElapsedMilliseconds、sessionStartedAt、running`，其中时间戳只作会话信息，不用于补算离页时长；客户端使用单调时钟显示未确认的当前时段，前台每30秒保存检查点，离页／后台／交卷时发送最终暂停。提交前先保存当前时段，提交后冻结elapsedSeconds；异常结束而未发送暂停时只保留最近检查点，不把关闭间隔补入。旧普通草稿以已保存elapsedSeconds继续，既有已提交用时保留。

考试仍依据startedAt和deadlineAt的绝对时间，刷新或休眠不暂停。考试进行中网页路由固定在考试页面；API也限制使用其他功能，交卷完成后解除。到期通过界面或后续请求同步自动交卷，仅使用到期前已经保存的答案；到期后的请求不能替换答案。考试过期交卷的submittedAt固定为deadlineAt，并记录autoSubmitted。

作答页不挂载学习笔记编辑器，也不为展示学习控件额外请求原题内容或历史统计。笔记在题库和题集查阅组件中编辑；随机自测仍允许显式调用 reveal 查看参考解析，交卷后才展示阅卷与本次掌握自评。

答题卡的状态由共用规则计算：提交前为未作答／已作答；提交后为未作答／正确／部分正确／错误／未判定。主观题满分、部分得分和零分分别对应三种判定，不计分题使用已确认的判定；未判题保留未判定。

## FSRS 自适应复习

默认使用 FSRS-6，由固定版本`ts-fsrs@5.4.2`在本地计算；掌握程度0—3、判分和回忆评级分别记录。卡片身份为`[questionId,partId|null,direction]`，普通题为`standard`，词汇为`word_to_meaning|meaning_to_word`，组合题必须指定有效小题。不会把掌握程度0—3当作 FSRS 四档评级。

| 接口 | 用途 |
| --- | --- |
| `GET /api/review-scheduler/card` | 必填`questionId`，可选`partId、direction`；返回卡片记忆、到期、暂停状态、四档下次安排预览、事件数与最近评级。携带`attemptId、leafId`时按原提交时刻预览该事件的更正。 |
| `POST /api/review-scheduler/review` | `{questionId,partId?,direction?,rating,requestId}`，记录一次独立手工回忆；相同请求标识和相同内容重试不新增事件，不同内容复用标识返回`REVIEW_REQUEST_CONFLICT`。固定模式返回`REVIEW_FIXED_MODE`。 |
| `PATCH /api/review-scheduler/card` | `{questionId,partId?,direction?,suspended?,dueAt?}`，暂停／恢复或修改到期；`dueAt:null`恢复算法日期。这些操作不增加反馈次数。 |
| `GET /api/review-scheduler/queue` | 始终分页；支持`page、pageSize、domainId、categoryId、kind=all|overdue|relearning|today、direction`，返回`items、total、page、pageSize、summary`。短期重学先于普通任务，再按到期时刻排序。 |
| `GET /api/review-scheduler/attempts/:id` | 批量返回已提交作答各叶题的资格、原因、事件及卡片，不读取题目正文。 |
| `POST /api/review-scheduler/attempts/:id/rating` | `{leafId,rating}`，更正原事件；`rating:null`恢复自动评级，客观自动记录原本关闭时可撤销手工评级。固定模式返回`REVIEW_FIXED_MODE`。 |

四档为`again`重学（未能回忆、错误或关键遗漏）、`hard`困难（独立完整答对但费力）、`good`良好、`easy`轻松。默认客观题交卷后正确记 Good、错误记 Again；主观题实际填写且已判定后，完全正确记 Good、部分正确或错误记 Again。提前查看过参考解析的作答，即使答案正确也按 Again 处理。错误、部分正确或辅助作答不能强行改为 Hard／Good／Easy，返回`REVIEW_RATING_CONFLICT`。漏答、空白主观题、未判主观题、草稿和单纯查看解析均不创建遗忘事件。关闭客观自动记录后，可在交卷后显式确认评级。

同一提交、叶题和方向对应一个稳定事件，时间始终归属原`submittedAt`。人工或 AI 应用评分、更正评级会在同一事务中更新原事件，并以保存的参数按时间顺序重放卡片；不把改分时间当作新的回忆。撤销主观判定会移除相应事件；新一次实际作答才新增事件。`before/after`保存 FSRS 记忆状态，`parameters`保存当次调度参数及算法／库版本，供重放和迁移校验。

队列仅包含当前已到期且源题／小题可用的任务，已暂停和未到期任务不进入`items`；`summary`保留暂停数量，短期重学可与逾期重叠。旧整题／小题日期在第一次有效 FSRS 复习前保留；同一叶题已有任意方向卡片时不再从旧学习状态重复补任务。旧组合父题日期仅由尚无卡片和显式小题状态的有效小题继承，显式空日期、未来日期和暂停卡片均阻断该继承。

`SystemSettings.reviewScheduling`默认`strategy:'fsrs'、desiredRetention:0.9、maximumIntervalDays:36500、learningStepsMinutes:[1,10]、relearningStepsMinutes:[10]、enableFuzz:false、autoRateObjective:true、reduceNewWhenOverdue:true`。步骤单位分钟，每组1—10步，每步1—1440分钟；目标记忆率范围0.7—0.99。更改参数只影响后续有效反馈，历史事件仍保留原参数；不批量改写已有排期。`strategy:'fixed'`使用`reviewIntervalsDays`兼容旧固定间隔，保留 FSRS 历史；切回 FSRS 时由保留卡片的有效方向恢复兼容到期镜像。

统计的`adaptive`包含反馈次数、去重卡、四档分布、回忆成功次数／率、`timing`各时机表现、`queue`与`dueProcessing`；周报`comparison.adaptive`使用同一对比截止口径。回忆成功率＝（Hard＋Good＋Easy）÷全部反馈，Again为失败，与严格答题正确率分别计算；零样本返回null。时机按事件前 FSRS 记忆计划判定，首次尚无复习周期；历史手工改期及旧固定计划不能据此推断准时率。反馈按`occurredAt`与精确截止时刻统计，历史区间`range.asOf`为该区间实际截止时刻。本时段到期处理比例仅在包含今天且具有可靠当前队列时提供，定义为本时段完成的到期／逾期周期÷（这些周期＋当前仍到期的可复习任务，含旧计划），不等于历史计划完成率；历史终点缺少快照时`queue`和比例均为null并附说明。GET只读取 Kysely 元数据，不补写卡片、事件或题库正文。

## 题集学习记录与系统配置

- `GET /api/learning/summary?source=paper&paperId=ID`：当前题集的草稿、历史、错题、到期与收藏计数；随机／单题使用 `source=quick` 且不能携带 paperId。
- `GET /api/learning/attempts`：同一上下文，必填 `status=in_progress|submitted`，支持 page、pageSize，返回不含题目和答案正文的分页历史摘要。
- `GET /api/learning/questions`：同一上下文，必填 `kind=wrong|due|favorite`，支持分页，返回当次内容快照、关联作答及必要原题学习状态。
- `GET /api/learning/contexts`：分页返回仍有作答或独立学习结果、但源题集已永久删除的上下文，供题集页保留历史入口。
- `GET /api/learning/global/summary`：返回三个固定汇总题集的去重题数 `{counts:{wrong,favorite,due}}`。
- `GET /api/learning/global/questions?kind=wrong|favorite|due`：分页返回汇总题目、复合 `key`、完整 `origins` 及 `snapshotSource`。错题合并各来源仍待巩固的错误，默认返回最近错误快照；收藏与到期采用存活原题，包含没有题集或作答关联的题目。来源可含题集、版本、是否已删除、具体作答ID与时间；不截断来源列表。
- `POST /api/learning/card-summaries`：严格接收 `{paperIds}`，1—100个不重复题集ID，返回 `{items:[{paperId,counts:{wrong,favorite,due,drafts,submitted}}]}`。只读批量统计，不写学习状态；移动运行时不触发落盘。
- `GET /api/study`：`items`整题状态、`partItems`小题状态和复习记录；`GET /api/reviews` 可按 questionId、partId 与分页查询，`whole=true`仅查询整题旧记录。
- `PUT /api/study/:id`：`{partId?,favorite?,mastery?,notes?,nextReviewAt?}`；`POST /api/study/:id/review`兼容`{partId?,mastery:0..3}`，也接收`rating、direction、requestId`，其中`mastery`与`rating`至少一个。显式 FSRS 评级须附`requestId`；旧掌握自评调用在 FSRS 下以0／1→Again、2／3→Good兼容，保留StudyState响应，不按四档一一映射。整组公共材料自评不广播为各小题记忆事件。指定partId时掌握、日期和笔记仅作用于该小题，收藏仍在整题记录操作。题目详情返回`partStudies`，旧整组状态不克隆为各小题状态。
- `GET /api/learning/reset-preview`：读取影响数量及新鲜度指纹，含`reviewCards、reviewEvents`；`POST /api/learning/reset`接收`{confirmed:true,fingerprint}`，事务内重新核对。清除掌握、复习安排、错误状态、旧复习动作及 FSRS 卡片／事件，保留收藏、笔记、卷面历史成绩和草稿。过期返回`LEARNING_RESET_PREVIEW_STALE`，必须重新预览。
- `PUT /api/settings/locale` 单独提交 `{"locale":"zh-CN"}` 或 `{"locale":"en"}`，返回最新 `SystemSettings`。旧配置未指定 `locale` 时按 `zh-CN` 读取。语言切换只修改语言与配置版本，不执行历史清理。
- `GET /api/settings`：SystemSettings；`PUT /api/settings`：`{settings,confirmedRetention?,expectedRetention?}`。

`SystemSettings.theme`为`green|dark|pink|sky|mint`，默认`green`；旧配置缺少该字段时补默认值。主题属于可迁移的外观偏好，SQLite迁移及Android本地持久化均保留，未知主题拒绝写入。设置界面的数据交换统一为迁移子页，不再提供独立配置导入导出；早期配置协议保留为底层接口。

前端不再设置全局学习记录导航：题集详情组织各自草稿、历史、错题与复习，随机与单题在随机练习页单独组织。上下文错题取该范围内每个叶题最新已判结果，后续正确则移出，未判不覆盖已判，未答客观题需巩固。`learning_results`独立保存判定、来源及错误题目必要快照，不保留整卷答案；清理历史后仍可阅读公共材料和错误题目，`historyAvailable:false`表示不再有完整复盘，客户端不生成失效链接。组合小题使用原题ID与小题ID的元组保存学习状态；收藏整组，掌握、日期及笔记独立。

特殊题集阅读使用前端路由 `#/learning-reader`，`scope=global|paper|quick|queue` 区分系统全集、题集上下文、随机／单题来源及FSRS队列，保留题目复合定位、列表页码及每页数量；队列另保留任务类型、领域、分类和方向。阅读沿用上述分页API及原题／快照语义，不创建另一份题目。上一题／下一题可跨页，返回重建受限列表地址；未保存笔记离开确认，离开后中止仍在途的跨页请求，避免旧响应重新导航。当前题已不在实时范围时显示返回提示，不拼造替代题。

配置包括答题草稿上限、随机自测草稿、组题草稿 maxPaperDrafts、历史保留、考试分钟、组题默认值、每种题型分值、复习间隔、自动保存等待、资料及图片大小。初始答题／组题草稿各 3 份；提交历史 0 表示不限量；组题默认 20 题、不计分；计分时默认 100 分、客观目标 60%；考试默认 120 分钟。

单题详情由 maxQuestionHistory 独立控制，默认每个叶题10次，0关闭独立详情保留，不限制整卷历史。整卷存在时 question_history 仅引用原作答；整卷裁剪前只归档仍被单题保留的快照与回答。单题详情超限不清累计统计，也不清整卷；提高上限不会复活已裁剪详情。重评更新同一回答的分类，不增加作答次数。重置学习进度清累计统计，保留的旧详情标 beforeReset。旧备份仅能从尚存完整作答补建详情，已经清掉的回答不推算。

降低保留上限若会删除已有记录，首次返回 409 `RETENTION_CONFIRMATION_REQUIRED` 与 `{drafts,history,authoring?,documentDrafts?,questionHistory?,total}`。界面展示具体数量，用户确认后携带原 expectedRetention 再保存；确认期间数量改变再次要求确认。配置版本、记录裁剪与设置保存都在事务中处理。裁剪不删除独立错题状态、错误快照、来源摘要、笔记及复习安排。旧库启动和旧备份导入时从尚存历史补建学习证据，已提前删除的历史无法追溯恢复。

## AI 配置与任务

AI 使用 OpenAI-compatible Chat Completions 协议，结果为结构化 JSON，兼容普通和流式响应。默认关闭、端点与模型为空、无密钥；发布版不包含个人服务配置。调用由用户发起，输入作为不可信资料，模型不执行代码或工具。请求／输出仍由服务进行结构、版本、引用与分值校验。

| 接口 | 请求与结果 |
| --- | --- |
| `GET /api/ai/settings` | 主模型与有序备用列表。每项只返回 hasKey，不返回密钥 |
| `PUT /api/ai/settings` | enabled、baseUrl、model、supportsImages、sendImages、timeoutSeconds、maxTokens，可附 modelId、fallbacks、updatedAt、只写 key 或 clearKey |
| `POST /api/ai/test` | `{}` → `{ok,message,model}`，按保存顺序测试，model 为实际响应模型 |
| `GET /api/ai/capabilities` | 开启情况与支持的功能，不等于已验证远端在线 |
| `GET /api/ai/runs` | 按 kind、questionId、attemptId、状态、模型和日期过滤并分页 |
| `GET /api/ai/usage` | 使用相同筛选，汇总全范围实际Token及服务／模型／任务分组，不受历史分页限制 |
| `GET /api/ai/runs/:id` | 单条结构化分析记录 |
| `DELETE /api/ai/runs/:id` | 删除分析记录，不撤销已经采纳的内容 |

顶层 `enabled` 控制全部 AI 功能，`sendImages` 控制是否允许发送本地图片。其余连接参数描述主模型。旧配置无需迁移，默认主模型标识为 `primary`。`fallbacks` 按优先级从高到低排列，最多 7 项。直接 PUT 省略该数组时保留现有列表，传 `[]` 时清空。每项包含 `modelId`、`enabled`、`baseUrl`、`model`、`supportsImages`、`timeoutSeconds`、`maxTokens`，可另传 `key` 或 `clearKey`。备用项的 `enabled` 只控制该项。带图请求跳过不支持图片的备用项。

`modelId` 为 1 至 64 个英文字母、数字、下划线或连字符，整组唯一。排序或切换主模型时请连同标识移动。只在标识和规范化请求端点都相同且省略 `key` 时保留原密钥，空字符串或 `clearKey: true` 清除密钥。配置文件不含密钥，导入时若文件包含 AI 设置则整体替换列表，包括将旧版单模型文件视为空备用列表。

baseUrl 支持 HTTP(S) 根地址或完整 chat/completions 路径；不允许嵌入账号、查询参数或片段。密钥通过 Authorization Bearer 发送，不自动跟随重定向。默认超时 60 秒（可设 5–180），输出上限 16384 tokens（可设 256–32000）。

每次模型请求从主模型开始，遇到网络中断、超时、额度不足、限流、鉴权或服务不可用时，依序尝试启用的备用模型，成功即停。每项独立计时。取消、内容拒绝、达到输出上限、输入或输出校验失败时不切换。切换不会重放已经完成的业务步骤。

任务成功返回 `AiRun<Result>`，kind以共享AI类型为准（含`connection_test`连通测试），含 id、createdAt、model、warnings、questionIds、result 及应用标记。内部版本上下文和 API 凭据不对外返回。失败不伪造成功记录。记录的 `model` 及模型筛选以最后一次调用为准。`diagnostics.attempts` 按调用顺序保留最近 200 次尝试。明细完整时用量按每次实际调用分组，明细不足时按整条记录归组。

### 实时进度与取消

`POST /api/ai/test、explain、grade、import、review、paper-plan` 及 `POST /api/attempts/:id/ai-review` 默认保持 JSON 请求／响应。Web 和 Windows 桌面端发送 `Accept: text/event-stream`，服务立即建立 SSE，逐帧发送 `data: <JSON>\n\n`；注释心跳应忽略。事件协议见 [AiProgressUpdate / AiStreamEvent](../shared/ai/ai-progress.ts)：

| type | 字段及含义 |
| --- | --- |
| `status` | stage、message，以及可选 current、total；实际执行阶段与已完成数量 |
| `delta` | text；模型真实返回的答案片段，仍可能是未闭合、未验证的 JSON |
| `result` | result；完整校验并保存后的最终 JSON 结果，与普通调用的响应对象一致 |
| `error` | error:{code,message,statusCode?}；流建立后的失败，无最终成功结果 |

收到 `stage` 为 `model_start` 或 `model_fallback` 的 `status` 事件时，先清空当前预览，再接收新模型的片段。不能将 `delta` 用于保存、评分或导入。只有 `result` 表示本次处理完成。流建立前同源检查、考试锁等失败仍使用普通 HTTP 错误；流建立后 HTTP 已为 200，客户端必须处理 `error` 并检查最终事件，不能仅按 HTTP 状态判成功。连接中断且未收到 `result` 也不能当作成功。服务不发送模型隐藏思考、提供商原始错误、凭据或堆栈。

浏览器取消通过 AbortSignal 断开请求，服务中止提供商读取，并在异步模型请求后、保存记录或自动发布前检查取消状态。Android 通过 `x-atlas-ai-progress` 对应的同进程订阅接收阶段更新，仍等待 JSON 和 SQLite 文件持久化后确认成功；当前原生 HTTP 通道缓冲完整响应，因此只显示真实阶段，不模拟逐字输出。取消后忽略原生请求的迟到结果，不继续保存或应用未完成结果。

### 推荐组题

1. `POST /api/ai/paper-plan`：`{prompt,count?,filters?}`。count 可选，范围 1–500；手动指定时优先于提示词数量。省略时从提示词识别题量，未写数量默认 20。领域、分类、标签、题型、难度等可直接写入 prompt，无需先选择筛选；手动 filters 为硬约束，与提示词识别条件取交集，不能被模型扩大。
2. 候选范围不再设 300 题上限。先查询已发布题目的轻量元数据，从要求中识别范围并检索排序，按输入字节预算截取候选摘要，再分批推荐；小候选池且手动指定数量时可直接让选择阶段理解提示词。不把全库正文一次性发送给模型。仅发送候选题号、标题、题干摘要、类型、难度及相关分类标签等，不发送参考答案、解析、笔记、作答或图片。
3. 返回 `AiRun<AiPaperPlanResult>`：title、description、items:[{questionId,reason}]、requestedCount、candidateCount、candidates，以及 retrieval:{availableCount,matchedCount,reviewedCount,batches,interpreted,summary}。availableCount 是手动范围内可用题量，matchedCount／candidateCount 是识别条件匹配量，reviewedCount 是实际送入模型比较的不重复候选量；batches 是选题批次，interpreted 表示是否先单独解析提示词。模型必须返回要求数量的不重复候选 ID，跨批次也不得重复。每次AI推荐最多500个展开作答项，组合题按子题数量占用额度。
4. 用户可在预览中移除、添加本次实际比较过的候选题、修改顺序、题量和逐题分值。可用范围和匹配量不表示该范围内每题都已发给模型；补充选择只允许返回的 candidates。
5. `POST /api/ai/runs/:id/paper`：`{confirmed:true,title,description?,gradingRequirements?,questionIds,organization?,domainId?,scoring?}`。重新校验选题、发布状态、分析时版本与展开作答项上限，复用普通组题业务，返回 201 `{paper,run}`。同一结果只创建一次，保存后通过普通题集编辑。

相关错误：`AI_PAPER_INSUFFICIENT_QUESTIONS`、`AI_PAPER_COUNT_TOO_LARGE`、`AI_PAPER_FILTER_INVALID`、`AI_PAPER_TOO_MANY_PARTS`、`AI_PAPER_SELECTION_INVALID`、`AI_PAPER_CANDIDATE_MISMATCH`、`AI_PAPER_ALREADY_CREATED`、`AI_QUESTION_VERSION_CONFLICT`。数量不足、提示词条件不合法或题目变更时明确失败，不静默放宽范围；分批任务全部成功后才生成一条完整分析记录。

AI选择批次中的`selectionCount`（兼容字段`requestedCount`）只表示本批选题数，`paperQuestionCount`表示全卷题量。模型的title／description必须描述全卷，不得把首批数量作为总数或根据首批候选虚构全卷覆盖。最终按实际选题核对说明；单批语义或错误题量使用确定性全卷说明并记录警告，不额外增加模型轮次。预览增删题与创建时同步明确题量短语，不改N5／N1、章节、年份或不同的子集数量。

### 解析与主观评价

- `POST /api/ai/explain`：`{questionId,partId?}` → explanationMarkdown、followUpsMarkdown、pitfallsMarkdown。结合题干、原答案解析和追问补充说明，不替换原解析。
- `POST /api/ai/question-edit`：`{questionId,expectedUpdatedAt,question:QuestionInput,requirements?}` → `AiRun<AiQuestionEditResult>`，类型为`question_edit`；只分析提交的当前草稿并审计结果，不写原题或质量状态。结果含`summary/suggestions/warnings`，最多20条建议；每条含`id/title/reason/confidence/partId?/changes`。修改白名单为标题、题干、答案说明、解析、选项、判分答案、填空答案、主观题判题要求、分类和标签；小题允许自身内容和主观题判题要求，不允许修改分类、标签或身份。每条补丁合并后须满足题目结构及已有分类标签约束，禁止修改题号、题型、发布状态或小题身份。分析前后核对持久化题目版本，支持SSE及原生进度、取消和失败审计。浏览器按字段应用与撤回至表单，持久化仍使用原题目保存接口。
- `POST /api/ai/grade`：`{attemptId,questionIds?,gradingRequirements?}` 评价已提交卷中的 1–20 道主观题；或 `{questionId,answer,maxPoints?,gradingRequirements?}` 临时评价单道简答／论述。每个作答项默认使用当前原题、由paperId／paperVersion指定的题集快照或已提交AttemptQuestion中的本题判题要求。请求省略gradingRequirements时还继承Attempt／题集的全卷补充；显式字符串仅覆盖本次全卷补充（空字符串取消本次全卷补充，不抹掉逐题标准）。逐题标准作为items[].gradingRequirements发送并随结果保存，结果顶层gradingRequirements记录本次全卷补充；临时覆盖不改写题集、作答或题库。要求最多10000字符；单题满分范围0.01–1000、最多两位小数；卷题使用当时快照。`POST /api/attempts/:id/ai-review` 同样接收 questionIds 和 gradingRequirements。
- 评价返回逐题 verdict（correct／partial／incorrect）、score、maxPoints、comment、strengths、improvements。有分卷建议分与判定须一致；无分卷分数二者为 null，仍给出判定。服务保存实际使用的逐题标准及全卷补充gradingRequirements，不信任模型回填要求。旧无明确判定且无分值的分析标 requiresRegrade，显示未判定并阻止应用，须重新评价。
- `POST /api/ai/runs/:id/apply`：`{confirmed:true,applyScores?,appendNotes?,questionIds?}`。至少选择一项；applyScores 应用已提交作答的判定，有分题另应用分值；返回 appliedScores、appliedVerdicts。单次临时评价可写笔记，不能伪造已提交统计。笔记包含判题要求与结果并保留原内容，同一结果不重复追加。应用前校验源题／作答版本，客观成绩不变。

### AI材料容量与分批

界面统一为“分享与导入 → AI整理题目”，内部选择单次或教材分批；旧`tab=documents`、任务及资料链接保留上下文。不同模式分别保存原草稿，切换前完成保存，不自动请求模型。

`SystemSettings.aiImport`控制原始文件本机提取和任务正文预算：默认`fileMiB=128,totalMiB=256,files=20,pdfPages=5000,sourceCharacters=8000000,sourceMiB=24,blocks=1200`。缺失字段按默认值读取，设置及配置协议共用严格Schema；总文件大小不能小于单文件大小。安全上界分别为256MiB、512MiB、50文件、10000页、1200万字符、32MiB和2000块。

原始文件不上传服务器，前端读取前检查文件数量、单文件及总字节；提取时检查PDF页数、文本字符、UTF-8字节和块数。`POST /api/ai/document-jobs`独立核对当前配置的正文字符、UTF-8字节及拆分后的块数，超出返回413 `AI_DOCUMENT_TOO_LARGE`／`AI_DOCUMENT_TOO_MANY_BLOCKS`，事务不保存部分资料。每块仍最多12000字符／45000字节，当前任务最多2000道预览题，不放大单次模型上下文。HTTP请求体上限80MiB；可恢复AI草稿76MiB，并保留原有结构与深度校验，避免JSON转义及预览结构被较小旧限制提前拒绝。降低当前配置不删除既有任务，SQLite恢复按安全硬上限验证历史任务。

### 转换导入与审核

- `POST /api/ai/import`：`{text,sourceName?,categoryIds?,tagIds?,count?}`，每批最多 50 题，单次模型正文预算400,000 UTF-8字节／字符；超过返回413 `AI_IMPORT_USE_BATCH`并提示使用同页教材分批，未截断或请求模型。返回候选结构及领域／分类／标签名称建议；文件先在客户端提取文字，扫描 PDF 需先 OCR，不接受任意服务器文件路径。
- `POST /api/ai/runs/:id/import-preview`：`{indexes?或questions?,categoryIds?,tagIds?,dedup?}`，对同一规范化选择只读查重；dedup.enabled默认true。
- `POST /api/ai/runs/:id/import`：`{confirmed:true,indexes?或questions?,categoryIds?,tagIds?,dedup?}`，确认查重决策后新增／复用／覆盖，新题进入pending。返回逐输入结果及计数；run.importedQuestionIds去重。同一结果不可重复应用，失败不保存。教材分批的`POST /api/ai/document-jobs/:id/import-preview`与`import`使用相同选择体，保留其原有confirmed要求，选中多块整体查重、整体提交。
- `POST /api/ai/review`：`{questionIds,autoApprove?,expectedUpdatedAt}`。每批 1–20 道 pending 题。返回 valid／needs_changes／uncertain、issues 和可选 suggestedChanges。仅本次明确启用 autoApprove 且模型无问题、无缺图等警告时，valid 项通过审核；发布前再次校验版本。
- `POST /api/ai/runs/:id/correction`：`{confirmed:true,questionId}`，应用修订建议后仍为 pending，需要再次审核。

图片需同时开启 supportsImages 与 sendImages，仅发送用户选中资料中的托管／合法内嵌栅格图片，最多 8 张、Base64 总量 8 MiB；不自动下载远程图片。未发送、缺失或超限图片写入警告，阻止自动发布。推荐组题始终只使用文字摘要，不传图片。

单次模型文字输入上限 600000 字节，完整答案上限 2 MiB；提供商 SSE 传输另有 32 MiB 字节上限，客户端进度流累计接收上限 16000000 字节。分批组题按每次提供商请求执行超时和输出限制，不将整份大卷塞入一次响应。不透出提供商原始错误正文。常见错误为 `AI_DISABLED`、`AI_CANCELLED`、`AI_TIMEOUT`、`AI_PROVIDER_ERROR`、`AI_INVALID_JSON`、`AI_INVALID_OUTPUT`、`AI_OUTPUT_TRUNCATED`、`AI_SCORE_OUT_OF_RANGE` 和版本冲突。

## 审核与统一质量管理

题库准入仍由审核接口负责；用户反馈、规则发现、内容改进统一使用质量问题队列，处理不改发布状态、标准答案或学习成绩。参考来源可省略或为空数组，不生成缺来源问题；已填写来源的结构与地址仍校验。独立解析可省略或为空，答案可以已含完整解释，不生成空解析问题。

完整字段必填性、默认值及各题型的条件结构见[题目字段与质量规则](./题目字段与质量规则.md)。以`questionSchema`为结构契约，表单和通用导入不另加必填；客观题的判分答案与可选的答案说明文本分开。

网页审核和质量管理的详情入口均使用题目编辑器；管理上下文由仅允许 `#/questions/review`、`#/content-quality` 的规范 `returnTo` 保存筛选与分页，`qualityIssueId` 只用于定位本题的独立问题项，不替代服务端归属和版本校验。管理编辑页默认展开题面与参考答案，不加载学习状态或作答历史组件；保存留在编辑页，审核通过／退回后返回管理列表。质量主列表只呈现题目和问题简要行，扫描及批量处理收进工具区；具体证据、AI复核及单项状态在编辑页前置质量面板处理。

| 接口 | 行为与边界 |
| --- | --- |
| `POST /api/question-feedback` | `{questionId,partId?,kind,description,expectedUpdatedAt?}`；事务内保存一条反馈及对应质量待办，同题多条反馈独立保留。 |
| `POST /api/question-feedback/summaries` | 批量获取题目疑似标记；只统计待处理的用户反馈，不把扫描AI上下文计作用户反馈。 |
| `GET /api/content-quality/overview` | `totalQuestions/activeQuestions` 为去重根题数，`totalIssues/counts` 为问题项数；包含规则版本和覆盖边界，读取不启动扫描或模型。 |
| `GET /api/content-quality/questions` | 先按根题号分组再分页，`total` 为匹配题目数；每项含 `questionId/questionTitle/sourceAvailable/issueCount/matchedIssueCount/activeIssueCount/counts/origins/severity/updatedAt`。支持与问题项列表相同的来源、状态、题号、领域、严重度、规则及关键词筛选；匹配数只算筛选命中项，其余汇总包括该题全部非停用问题项。 |
| `GET /api/content-quality/issues` | 独立问题项分页，支持 `origin=all\|scan\|feedback`、`feedbackId`、`questionId`、领域、严重度、规则、状态及关键词；用于题内列表、明确选择问题项和编辑保存前核对。 |
| `GET /api/content-quality/issues/:id` | 返回 `{issue,question,relatedQuestions,feedbacks}`；含当前原题、关联候选、反馈原文／AI分析及版本变化提示。 |
| `POST /api/content-quality/scans` | `{filters?}` 建立扫描；`POST /scans/:id/process` 每批1—200题；支持继续、取消与历史。 |
| `POST /api/content-quality/issues/:id/resolve` | `{status,note,expectedUpdatedAt}`；`confirmed/resolved/dismissed` 必须提供备注，版本冲突拒绝；关联反馈状态在同一事务内同步。 |
| `POST /api/content-quality/issues/resolve` | `{ids,status,note,expectedUpdatedAt}`；最多100项，版本表按问题ID传入，整批原子处理。 |
| `POST /api/content-quality/issues/:id/review-context` | `{expectedUpdatedAt}` → `{issue,feedback}`；按原问题幂等准备AI上下文，不创建第二条待办。 |
| `POST /api/content-quality/review-contexts` | `{ids,expectedUpdatedAt}` → `{items:[{issue,feedback}]}`；最多20项，准备阶段不调用模型。 |
| `POST /api/question-feedback/ai-review` | 使用准备结果的反馈ID和反馈版本运行有进度的AI复核；成功、失败逐项保留，AI建议不自动改处理状态。 |

题目分组是只读视图，不迁移、合并或删除证据。公共材料及小题问题按根题聚合，各问题项仍保留自己的ID、版本、来源、状态及AI上下文；单项处理不影响同题其他项。题目已删除时保留分组和历史标题。分组接口始终排除停用规则；原问题项显式深链的历史读取行为保留。

单项状态提交使用该项最新 `updatedAt`，成功后只更新相应问题及关联反馈；同题其他项继续使用自己的版本独立处理。编辑页各问题卡片分别保存状态选择和备注，刷新一项不清空兄弟项未保存输入；空依据在当前卡片明确提示并不提交请求，服务端仍按相同规则验证。首次进入编辑器时依据全题待处理计数决定质量面板展开，无待处理项默认收起，`qualityIssueId` 深链强制展开定位。编辑页正文未保存或原题版本已变化时阻止陈旧操作。前端把控件提交与正文保存明确分开，问题状态操作不会冒泡触发题目表单提交。

质量状态为 `open/confirmed/resolved/dismissed/stale`；用户反馈的 `pending` 对应 `open`。来源变化后拒绝陈旧AI结果；修正原题后重新扫描，才能以依据关闭旧问题。扫描的系统上下文使用 `origin=quality`，关联原质量问题，保留证据而不冒充用户提交。历史反馈处理接口保留并委托同一质量状态服务。

启动、可信JSON导入及原生恢复幂等补齐历史反馈关联，拒绝跨题／小题、重复归属或缺失引用；删除旧 `missing_source` 自动问题，清理无人工处理及关联证据的旧 `missing_explanation` 提示，后者已有人工／AI证据则留作历史且不计入列表统计；显式feedbackId或issueId可查看，停用规则拒绝AI复核。保留历史扫描计数和人工反馈。题目、历史卷面及学习记录不因本次迁移改写。普通内容分享不携带私人质量记录。

## 分享、导出与迁移

- `POST /api/packages/export` 生成应用可导入的 ZIP。请求包含 `kind`。分享传 `selection`，配置可传 `includeAi`，待审核修改传 `ids`。响应包含 `filename`、`mimeType`、`dataBase64`、`byteLength`。
- `POST /api/packages/export-preview`：与export使用相同选择体，返回题量、附件、展开内容及ZIP保守上界、allowed、reasons与recommendations。只读，不生成ZIP，不将附件Base64读入应用。export会再次检查，超限422 `EXPORT_PREFLIGHT_BLOCKED`，details含同一预检及处理入口。
- `POST /api/packages/preview` 上传 `{dataBase64,dedup?,taxonomyMapping?}`。读取根manifest后返回用途、标题、变更统计、警告和绑定当前包、目标数据及所选查重／映射的`fingerprint`；分享包另返回来源`taxonomy:{domains,categories,tags}`。
- `POST /api/packages/import` 提交同一包、相同选项及 `{expectedFingerprint,confirmed:true}`。`dedup`为`{enabled?,expectedFingerprint?,decisions?}`，旧顶层`decisions`仍接受且优先。早期可信JSON迁移还需`confirmedTrusted:true`，旧配置清理超限记录时需`confirmedRetention:true`。分片共用一个事务。
- `GET /api/packages/import-question?fingerprint=...&index=N`：按预览指纹读取一条导入内容；图片仅在预览副本转为可显示的data URI，包及其指纹不变。缓存过期返回409，需要重新预览。
- `/api/sharing/export`继续提供内部JSON数据接口；`/api/sharing/preview`接受`{data,dedup?,taxonomyMapping?}`，`/api/sharing/import`另接受`confirmed:true、expectedFingerprint?`。应用的内容文件界面使用ZIP，SQLite迁移还可导出原始数据库。协议见[数据包格式](./数据包格式.md)。

分享的`taxonomyMapping`按`domains/categories/tags`分别传`[{sourceId,targetId?或name?}]`。targetId映射到已有项，name修改来源名称后按共享语义规则创建或复用，二者互斥；同一sourceId不得重复。分类必须属于映射后的领域，领域标签只能映射到对应领域或通用标签，不修改本机既有元数据。映射先于查重执行；未知来源、无效目标和跨领域映射拒绝且不落库。模板使用本地归类、可信旧JSON迁移保留身份，二者不接受来源归类映射。

含题目的新导出包自动生成`metadata/question-hashes.json`，算法标识`noetic-question-sha256-v1`，每组绑定payload路径、SHA-256、题目序号和数量。清单完整性校验后才读取缓存；未知算法、畸形缓存或绑定失效则回退计算，不绕过清单校验。归类／记录元数据变动不影响学习内容摘要；答案、标准、关联内容或附件身份变化使提示失效。hash命中仍比较规范学习内容，未命中回算真实hash，防止伪造缓存误合并或隐藏重复。预览`metrics.hashesReused/hashesComputed`表示内容hash复用／计算次数，并不表示跳过内容校验或所有SHA工作。

- `POST /api/sharing/export-document`：同一选择返回 ExportDocument，由网页／Android 共用渲染器生成含答案的 PDF 或 Markdown；普通题目选择单批最多500题，题集分享受封包大小和完整性校验。
- `GET /api/papers/:id/export-document?mode=blank|answers`：空白卷或答案卷；`GET /api/attempts/:id/export-document?mode=blank|answers|completed`：已提交会话的快照卷。
- `GET /api/papers/:id/export?answers=true|false`：Markdown 卷。网页下载转换托管图片为 data URI；PDF 中 PNG/JPEG 直嵌，GIF/WebP 使用首帧。
- `POST /api/content-exports/preview`：传`{domainIds,purpose?,mode?,status?,collection?}`，返回领域题量目录、范围、去重题量、归属次数、空领域、分类／标签数量、预计题目字节及`fingerprint`。领域空数组只查询目录，不默认导出全部。底层`purpose=migration|share`仍保留，省略为旧迁移用途；当前“分享与导入 → 按领域分享”界面显式使用share，默认`published/general`。`mode=combined|per_domain`，默认合并；旧迁移用途默认`all/all`且只导出内容，不代表完整SQLite领域迁移。
- `POST /api/content-exports`：相同范围加 `expectedFingerprint`，返回 `{filename,mimeType,dataBase64,byteLength,summary}`。两种模式都返回带 manifest 的 ZIP，`combined` 合并去重，`per_domain` 在包内分领域及分片。实际ZIP上限128MiB，单次去重题量最多50000。源题、依赖、范围变化返回409，需重新预览。
- `POST /api/migrations/preview`：`{domainIds?:string[]}`，省略或空数组为整体迁移；否则为指定的一个或多个领域。返回`{scope,domainIds,fingerprint,counts,seedQuestions,dependencyQuestions,warnings}`。只读图规划，不生成数据库、不改原库。
- `GET /api/migrations/database?domainIds=<JSON数组>&fingerprint=...`：返回`application/vnd.sqlite3`二进制一致性副本，附下载文件名及Content-Length。必须与预览范围和指纹相符；源数据在预览或异步备份期间变化返回409 `MIGRATION_PREVIEW_STALE`。`format=zip` 返回含 `manifest.kind=sqlite-backup` 的 ZIP 文件，省略或 `format=sqlite` 时返回裸 SQLite。二者数据语义一致。
- `GET /api/export`和`POST /api/import`（`{data,mode:'merge'}`）保留早期JSON白名单合并协议；同ID内容不静默覆盖，保留题目原审核状态。仅接收无format的可信迁移封包，拒绝learning-share等专用格式。设置界面不再以该协议导出迁移。
- `GET /api/backup.sqlite`保留旧整体下载接口；新设置迁移统一使用带范围预览和新鲜度校验的`/api/migrations/*`。所有产品导出的SQLite副本清除AI密钥，保留本机原库。

SQLite整体迁移保留全部业务表，包括完整作答／答案、学习摘要、笔记、草稿、FSRS链、计划及私人AI任务和历史。领域迁移以所选领域题目／资料为种子，保留相关完整题集、会话、学习日及其前向依赖，不拆分跨域答卷或重算分数，不因额外依赖题再次反向纳入它的所有其他题集。必要附件、原文版本、状态与来源跟随保留；归类结构、系统配置保留，副本每日推题关闭，无归属AI任务和草稿仅整体迁移保留。处理只发生于独立副本，重建派生索引、验证核心及私有记录并VACUUM清除废弃页；源数据和本机密钥不改写。

SQLite恢复是目标库整体替换，不是ID合并，领域迁移亦然。电脑停服后先备份目标库，再使用原始数据库或经`data:unpack`校验提取的SQLite文件启动；已有库追加题目使用分享包。

Android通过原生平台接口接收SQLite二进制进行完整恢复，不通过HTTP JSON传输。预览先检查原始文件头、完整性、版本、应用表结构及记录主键，再在隔离副本验证数据和引用，剥除输入触发器及派生缓存并由可信代码重建。确认绑定已校验文件、本机写入版本及磁盘基线；本机有活动考试时拒绝。替换前写入并回读独立原库副本，落盘失败回退原连接和原文件；成功后刷新应用，旧页面写入被拒绝。恢复后的AI密钥清除且AI关闭，需重新填写启用；原库私有副本仍含原配置，对外导出时脱敏。JSON完整备份包含`studyParts`、`learningResults`及`questionHistory`，与同包作答不一致的学习证据整批拒绝。合并时同ID保留本地记录，不用旧备份覆盖本地较新判题。

FSRS完整备份另含`reviewCards、reviewEvents`及`reviewScheduling`配置。卡片与完整事件链作为一个导入单元：核对身份、算法／版本、参数、事件前后状态和最终重放结果；不一致整批回滚。本机已有同ID卡片时同时跳过其导入事件链，不混用两个版本；新卡事件ID与本机其他卡片冲突时拒绝。旧备份缺少两数组时视为空，不从旧掌握或判分捏造 FSRS 回忆史，旧日期继续兼容。内容分享不携带卡片和私人反馈，独立配置文件仅携带调度设置。

旧数据库启动、可信 JSON 导入及旧分享包导入时，会把 questionBanks／question_banks 自动转为题集，保留名称、说明、顺序与完整题目快照；ID冲突使用迁移标记和新ID处理，重复导入不重复创建。含未发布题或空集合先归档。旧 bankId 筛选被清理，已有题目、笔记和作答历史不改写。

导入和读取旧记录时，也会清理已停用的专用复习元数据；题目、个人专项属性、笔记、成绩及作答时间保留。JSON和SQLite下载副本也采用相同清理规则，不改写正文中的普通词语或任意用户对象。

分享用于独立内容交付，完整迁移用于恢复工作空间。两者都由服务验证关系、图片字节和引用完整性；分享不携带个人笔记、作答和 AI 密钥。Android 的文件分享面板由用户选择应用及接收者，系统不自动向联系人发送文件。


## 专注复习会话

- `POST /api/focus-sessions`：从题集到期／全部题目或全局实时到期队列创建会话；默认20项，1～200项。支持领域、分类、方向、到期类型筛选。
- `GET /api/focus-sessions?paperId=...&status=in_progress&page=1&pageSize=10`：分页返回缓存摘要，不载入完整题干快照；不传paperId只查询全局会话。
- `GET /api/focus-sessions/:id`：当前任务与总结。回忆阶段仅返回安全题面；核对后才返回参考答案、解析和实际回答判定。学习笔记不进入题面。
- `PUT /api/focus-sessions/:id/current`：以index和revision提交save／reveal／rate／skip。多页面版本冲突返回409；重复核对或相同评级不重复计数。实际书面提交复用作答与统计，显式评级单独写入一个FSRS事件；心答不创建作答。
- `POST /api/focus-sessions/:id/timing`：复用普通练习的resume／checkpoint／pause累计计时和sessionId校验；不会按离开时间补计。计时更新不增加内容revision。
- `POST /api/focus-sessions/:id/finish`：提交revision结束会话，暂停计时并保留总结；未评级任务保留原排期。

原题内容指纹变化会阻止核对和评级，允许跳过。切换复习算法后应新开会话。JSON迁移包含focusSessions并校验快照、进度和计时，SQLite与Android完整恢复包含同一数据表。学习进度重置会结束进行中的会话；会话清理不删除独立作答统计与复习事件。


## 多领域学习计划

可选`settings.dailyPush.timeBudget`包含enabled、weekdayMinutes、weekendMinutes、weeklyMinutes；默认关闭、工作日30分钟、周末60分钟，weeklyMinutes=0时由启用时间计划的有效学习日推导。显式周目标可独立启用。

`GET /api/learning-plans/week?date=YYYY-MM-DD`按用户时区返回周起止、目标、正式完成及进行中时长、缺失计时数量和每日细分；日期必须真实有效。按普通答卷与专注来源去重，不回填历史未知时长。时间任务估计及预算保存在学习日快照。

长期目标保存于settings.dailyPush.goals，allocationMode为weights或fixed；单领域字段继续保留，未配置目标时使用原单领域规则。目标引用领域、分类、标签，启用时校验引用与预算；按星期筛选参与目标。

- `GET /api/daily-push`：多目标安排位于plan，返回进度与目标摘要，不返回tasks或taskProgress；today继续表示已有单领域推荐。
- `POST /api/daily-push/check`：复用定时检查入口。多目标生成后generated为true、record为null，通过overview.plan读取结果。按配置时区和日期生成一次，锁内复核配置与既有单领域／多目标记录。
- `GET /api/learning-plans?page=1&pageSize=10`：分页历史摘要，含动态进度。
- `GET /api/learning-plans/:id`：完整任务元数据、目标进度、独立任务结果、草稿及来源题集可用状态；不返回参考答案或题干快照，不写入学习状态。
- `POST /api/learning-plans/:id/start`：可传goalId、mode（focus／practice）、resume（默认true）；返回id、kind及resumed。恢复草稿或启动尚未完成的具体任务。普通练习按方向／内容类型分批，专注复习保留小题与方向身份、共用材料和每项目标题集来源。
- `POST /api/learning-plans/:id/read`：幂等标记已查看。

learning_days保存生成时的目标与任务快照，learning_task_results以每日计划＋任务ID保存独立完成记录，任务按原题＋小题＋方向去重。新题的实际非空回答或有效评级可完成任务；复习任务需要评级。作答与评级分别记录，分值只累计一次。事件处理与原作答／评级同事务，清理卷面和会话保留进度，重置学习进度清空进度。显式计划来源支持跨日补做，普通入口事件只覆盖其发生日期的任务。

完整JSON迁移增加learningDays、learningTaskResults；检查任务引用、时间、分值和完成条件，不同的同日计划拒绝混合进度。SQLite及Android完整恢复包括同一表。已生成记录不随目标配置更新重写。统计返回learningPlans，区分学习日与休息日，按计划日期汇总预算、安排量和完成量。


## 题目与资料原文关联

`Question.documentLinks`为可选数组，最多30项。每项包含`documentId`、`versionId`、`title`、`relation`（extracted/summarized/reference）、`label`、可选`pageStart/pageEnd`或`startOffset/endOffset`（互斥）和可选`excerpt`（最多2000字符）。段落范围为已保存Markdown原始字符串的UTF-16起止偏移，左闭右开。版本为内容摘要，正文或PDF附件身份变化产生不同版本；资料改名不改变定位。`documentId/versionId`必须同时有效或同时为null；后者用于未附原文的分享引用。新建、编辑、批量新增和待审核JSON修订共用字段验证及原文校验，并在事务内保留必要版本。

- `GET /api/documents/:id`增加只读`contentVersion`。
- `GET /api/documents/:id/versions/:versionId`读取不可变正文／PDF附件及当前版本信息，可读取已归档资料的保存版本；不存在时返回`DOCUMENT_SOURCE_UNAVAILABLE`。
- `GET /api/documents/:id/questions?page=1&pageSize=20&versionId=...&pageNumber=...&search=...`返回分页题目元数据和相关引用，不返回题干、答案、学习状态或整本教材。版本与页码必须匹配同一条引用。省略版本显示该资料全部版本，省略页码不限页。
- 教材任务摘要的可选字段 `taxonomyUnavailable` 表示原分类或标签失效。此时新导入题和新建摘录按未分类处理，既有内容不改归属。仍被任务引用的分类和标签在删除、跨领域移动或复用编号时返回 `409 TAXONOMY_IN_DOCUMENT_JOB`。

- `POST /api/ai/document-jobs`的每个section可带`sourceCitation`；必须与本机存在的版本和所选范围匹配。可选`saveSources:true`明确授权将未关联提取文字存入资料库。默认false，保持任务正文私有。来源由本机生成及校验，模型输出和导入编辑不能替换任务来源身份。
- `POST /api/ai/document-jobs/:id/link-sources`接收`{confirmed:true,expectedUpdatedAt}`，返回`{job,linked,skipped}`，为旧任务发布教材摘录并关联已有导入题。任务繁忙、版本变化或引用超额整批回滚。

完整迁移增加`documentVersions`数组；每个版本包含`id/documentId/versionId/title/format/bodyMarkdown/assetId/fileName/createdAt`。导入校验摘要、身份、位置与附件，失败回滚。PDF源附件与本机相同ID不同内容冲突时拒绝合并，避免错误定位。SQLite完整恢复采用同一验证。普通分享仅保留可移植引用上下文，清除本机资料ID和版本ID，不默认发布教材正文。原文版本参与附件引用保护。

## 公式排版字段

- 题目、小题、资料及资料草稿接受可选布尔值`mathEnabled`。缺省关闭；小题缺省继承整题，展平快照使用`groupMathEnabled`保存公共材料的模式。
- 学习记录使用可选`notesMathEnabled`；作答对象使用可选`mathEnabled`，草稿、提交、单题历史和整卷快照保留它。专注复习`PUT /api/focus-sessions/:id/current`接受可选`mathEnabled`，作用于本次书面回答。
- 不可变`documentVersions`可以携带`mathEnabled`；未启用模式的原摘要算法保持不变，启用的Markdown内容摘要增加`math:v1`标识。正文和UTF-16定位不改写。
- 导出文档及各题包含对应排版模式，已完成回答另外使用`answerMathEnabled`。混合MD导出仅转义未启用内容的文字美元符号，代码及链接目标保持原样。
- 新AI处理记录可含`mathEnabled`，用于排版结果。新生成题目支持相同字段；`AI_IMPORT_INVALID_FORMULA`表示候选题公式无法排版，失败有具体原因且不落入正式题库。AI修改建议的字段白名单包含`mathEnabled`，可与正文修改一起应用或撤回。
- `math_syntax`为质量规则中的警告项，检查已启用内容的分隔符、命令及限额。字段未启用或无公式均不报缺失。

## 数据维护与分级重置

- `GET /api/maintenance/health?integrity=true`：表数量、数据库页／空闲页、附件引用提示、活动教材任务及最近维护摘要；省略参数不执行深度一致性检查。
- `POST /api/maintenance/cleanup-preview`：`{kinds:["unused_assets"],olderThanDays:30}`，返回各类数量、记录体积、截止日期、示例与指纹。类别还包括`practice_drafts、paper_drafts、document_drafts、ai_drafts、attempt_history、question_history、focus_history、ai_history`。
- `POST /api/maintenance/cleanup`：`{selection,fingerprint,confirmed:true}`，必须与预览相同。旧整卷清理保留独立学习结果及仍保留的单题详情；保护引用附件、活动作答、教材任务及反馈关联AI证据。
- `POST /api/maintenance/reset-preview`：`{scope:"all"|"paper"|"quick",paperId?,mode:"progress"|"complete"}`；仅`paper`范围需要题集ID。结果区分调整／删除／保留数量。
- `POST /api/maintenance/reset`：`{selection,fingerprint,confirmed:true}`；进度重置保留历史并设置重置标记，完整清空按范围删除答卷、详细记录和关联AI作答评价。只有全局完整清空才删除共享笔记和收藏。内容、附件与系统配置保留。
- `POST /api/maintenance/compact`、`POST /api/maintenance/reindex`：`{confirmed:true}`，分别整理空闲页和重建派生索引，返回维护前后存储摘要。

预览POST声明只读存储语义，Android不会因预览重写SQLite文件。清理／重置事务内重新核对指纹，过期分别返回`MAINTENANCE_PREVIEW_STALE`或`LEARNING_RESET_PREVIEW_STALE`（409）。失败不写维护成功记录，Android持久化失败恢复原库。原`/api/learning/reset-preview`和`/api/learning/reset`继续返回全局进度重置原契约，内部复用同一维护实现。

## 阅读来源与AI分析

单题`/api/ai/explain`与临时作答`/api/ai/grade`支持`partId`以及成对提供的`paperId、paperVersion`。题库请求读取当前原题，题集请求仅从指定题集快照读取题干和参考内容，不接受浏览器提交任意参考答案。版本不符返回`AI_PAPER_VERSION_CONFLICT`（409），非本集题目返回404。生成后、应用前会复核原题及题集版本；小题内容保留公共材料，笔记写入原题对应小题。

完成记录的可选`readingSource`包含`questionId、questionVersion、partId?、paperId?、paperVersion?`。阅读面板仅自动使用来源匹配的近期解析；无来源的旧分析仍可在处理历史查看。临时评价不会创建作答记录，也不能应用整卷分值；写入笔记沿用显式确认与版本校验。

## 题目编辑草稿与内容修订

| 接口 | 作用 |
| --- | --- |
| `GET /api/question-drafts?questionId=&page=1&pageSize=10` | 指定题目或省略questionId的新题上下文，返回分页摘要；不包含完整表单 |
| `POST /api/question-drafts` | `{questionId:null或题号,baseUpdatedAt:null或源版本,state:{form,sources,reason}}`，允许未完成表单 |
| `GET /api/question-drafts/:id` | 按需读取一份完整草稿及源版本冲突标记 |
| `PUT /api/question-drafts/:id` | `{expectedUpdatedAt,state,baseUpdatedAt?}`覆盖同一草稿，显式重定基线仍核对当前源版本 |
| `DELETE /api/question-drafts/:id` | `{expectedUpdatedAt}`删除指定版本草稿 |
| `GET /api/questions/:id/revisions?page=1&pageSize=10` | 按每题修订序号倒序的摘要页，无完整历史正文 |
| `GET /api/questions/:id/revisions/:revisionId` | 历史作者内容及与当前原题的字段差异 |
| `POST /api/questions/:id/revisions/:revisionId/restore` | `{expectedUpdatedAt,confirmed:true,reason?}`严格校验后保存为新修订，保留当前身份及审核状态 |

普通题目POST／PUT可附`revisionReason`及配对的`draftId`／`draftUpdatedAt`，正式写入与当前草稿消费在同一事务内完成。草稿版本、上下文或源版本冲突拒绝覆盖；首次旧题编辑捕获原基线，正文无实质变化不生成重复修订。状态审核不属于内容修订。

维护表为`question_drafts`、`question_revisions`，完整JSON对应`questionDrafts`、`questionRevisions`，普通内容分享不带维护记录。默认每个编辑上下文3份草稿、每题20份修订，由`maxQuestionDrafts`／`maxQuestionRevisions`控制。配置预览与导入指纹包含这两表，调低上限的确认结果含`questionDrafts?`／`questionRevisions?`数量。

草稿仅保存安全、有界的作者字段，不能夹带身份时间戳、学习状态或反馈字段；恢复和正式保存使用完整题型及资源校验。损坏源题的`baseline`可保留无效答案或已丢失附件作为只读证据，不承诺该内容可直接恢复；其他修订、当前题和草稿仍严格检查附件引用。所有版本都参与现存附件的引用保护。

## PDF全文索引与原文定位

| 接口 | 用途 |
| --- | --- |
| `GET /api/pdf-index/jobs` | 轻量索引任务与逐页进度，不包含提取正文或工作租约 |
| `POST /api/pdf-index/jobs` | `{assetId}`建立单个PDF索引，或`{all:true}`为现有有效PDF资料排队；相同文件内容与提取器版本复用缓存 |
| `POST /api/pdf-index/jobs/:id/claim` | 领取任务及短期独占租约，返回下一待处理文件页；未过期的同文件任务不能被重复领取 |
| `POST /api/pdf-index/jobs/:id/pages` | 持租约提交连续页面，每批最多8页；`pageCount`声明文件页数，`complete:true`仅在全部页已提交后生效 |
| `POST /api/pdf-index/jobs/:id/control` | `pause / resume / retry / cancel`控制任务，`fail / release`用于持租约客户端的失败报告与后台暂停 |
| `GET /api/pdf-index/assets/:id/search?q=...` | 检索已索引页面，返回`{job,cache,total,hits,page,pageSize}`，命中包含`pageNumber,excerpt`，默认20页 |

新增PDF资料自动排队。客户端以PDF.js工作线程逐页提取，持久化原文、坐标、规范化文本和进度；应用切到后台会中止提取并释放任务，下次打开从已提交页继续。普通搜索和应用启动不会临时解析PDF。零文字文件标记为`needs_ocr`，混合文件说明无可提取文字的页数；这不等同于已经执行OCR。失败任务记录实际错误，可以重试。

统一搜索的`scope.pdf`为`indexed_text`。PDF资料仍按一个资料计数和分页，命中时提供`pdfTotalPages`与最多3项`pdfHits`；每项链接带固定内容版本、文件页码及关键词，读者可在原文中查找并显示坐标高亮。当前版本的全文参与全局搜索，旧版本通过原引用及文件内查找访问。

完整与按领域SQLite迁移保留相关的提取页、内容哈希与任务进度。FTS是可重建投影，原生恢复先丢弃传入虚表及影子表，再从验证过的提取页重建。普通题目分享不附带整本教材或全文缓存。

## 后台任务

- `POST /api/tasks` 接受 `{operation,method?,body?,steps?,title?,returnTo?}` 并返回 `202`。`operation` 只接受应用规定的耗时接口。`steps` 仅用于教材的总结或生成，每次提交一个知识块。
- `GET /api/tasks` 返回轻量摘要，`GET /api/tasks/:id` 返回进度及可能存在的临时 AI 正文片段。`GET /api/tasks/:id/input` 读取原操作参数，供原界面继续确认。考试期间禁止读取或新建任务。
- `POST /api/tasks/:id/cancel|retry|read` 分别取消、续跑、标为已读。事务提交阶段不能取消。`DELETE /api/tasks/:id` 移除终态任务及其文件。
- `GET /api/tasks/:id/result` 读取已经完成的结果。包含 `binaryByteLength` 时，从 `GET /api/tasks/:id/download` 下载原始二进制文件。
