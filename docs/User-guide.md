# Noetic Atlas user guide

Noetic Atlas keeps your question bank, study sets, notes and history in a local database. The app starts with an empty library. You can use practice, review and search without a model account. See the [English README](./README.en.md) for installation, downloads and build instructions.

## Choose a language

Select **EN** in the top bar for English or **中文** for Simplified Chinese. You can also use **Settings → General → Interface language**. The change takes effect immediately and is saved separately from the other settings. The default is Simplified Chinese. The preference belongs to the active database, so a different installation can use another language.

The interface, built-in guide, system messages and headings in new exports follow this choice. Existing questions, answers, subject names, notes, custom tags, imported materials and past AI output keep their original text. Changing languages does not translate a textbook or change which answers are accepted. System file pickers, the keyboard and the Android launcher use device language settings.

## Start your first session

1. Open **Categories & tags** and add a subject and category, or import a question package with its own categories.
2. In **Question bank**, add a question. Write the prompt, choose a type and supply the expected answer. Save it for approval.
3. Open **Approval queue**. Review the prompt, answer and any missing references, then approve the question.
4. Open **Study sets**. Create a set, select your question, check the preview and save.
5. Start practice, answer and submit. Review the result and schedule another look if needed.

For a quick check, use random practice in **Study sets**. Select a subject, category or tags and draw a question. You can draw again without submitting.

## Find and organize content

A subject is a broad area of study. Categories form a tree inside one subject. Tags can describe a subject-specific topic or a reusable attribute across subjects. A question can appear in several categories or sets without duplicating the original.

Use the top search box for questions, sets, resources, study notes and other indexed content. Search in the language of the content. Matching text is highlighted. The language switch does not translate the query. A PDF needs a text index before its pages appear in search.

Use filters to narrow the question bank. Open a result to see the answer and explanation, your notes, recent responses and review schedule. Within a study set, the previous and next controls stay in that set.

## Write and check questions

- For **True / false**, select **True** or **False** as the answer key. If a statement is false, choosing **False** earns a **Correct** result. Use **Single-select** for one correct option and **Multi-select** for several.
- For **Fill in the blank**, define each blank and its accepted answers. Check the case and whitespace rules. The preview shows the blanks in reading order.
- For **Short answer** or **Essay**, supply a reference answer. Grading criteria can describe required points, accepted alternatives and important omissions. A separate explanation and sources are optional.
- For a **Question group**, write the shared passage or code, then add the parts. Each part has its own answer, score and review state.

Use the Markdown toolbar to insert lists, code, images or formulas. Check the preview before saving. If a prompt comes from a book, link its source version and specify PDF pages or Markdown paragraphs. A saved excerpt can still help identify the passage when another installation does not have the book.

**Approval queue** decides whether a new question can be used. **Quality checks** combines user feedback and scan findings under each question. Inspect the evidence, edit the question if needed and update each issue separately. A scan can flag a structural error or a possible duplicate. Verify the underlying facts yourself.

## Create a study set

Choose manual selection, random selection with filters or AI recommendations. Manual selection lets you expand a question in place. Check the preview to adjust order, points and grading criteria. A set can inherit a question’s criteria or override them for that set. Editing an override leaves the original question unchanged.

Scoring is optional. For scored random sets, check the total, the split between objective and open-ended questions and the points for each type. If the target cannot be met, adjust the total, filters or count and preview again. For large sets, choose a smaller session size when starting practice.

Use a vocabulary or concept set to practice in both directions. Forward practice asks for a meaning. Reverse practice shows a standalone clue and checks your term against the accepted answers. If a clue gives away the answer, edit it in the original card. Reverse practice must be enabled on the card.

## Practice and exams

Ordinary practice counts elapsed time. Leave through the app to save a draft and pause the practice timer. When you return, resume a draft or start over. The number of drafts kept per set is configurable in **Settings → Drafts and history**.

Exam mode uses a deadline. Check the duration before starting. You cannot browse other sections during the exam. Closing the app does not stop the countdown. On reopening, the exam resumes or submits at the original deadline. Submit early from the answer sheet if you finish first.

After submission, check the answer sheet for missed, correct, incorrect and ungraded responses. Objective questions are graded locally. For open-ended questions, compare the reference answer and apply a manual assessment or request AI feedback. An unanswered question in a set does not count as an individual attempt.

## Review and learning goals

Open a set to find mistakes, favorites, due reviews, drafts and history. The special sets collect these across sources. Clearing an old submitted paper keeps independent learning progress. Resetting progress is a separate action.

In **Focused review**, recall the answer before revealing it. Use **Again** for mistakes or important omissions, **Hard** for complete but effortful recall, **Good** for a normal recall and **Easy** for an effortless one. Parts of a grouped question and the two directions of a card can be reviewed independently.

In **Settings → Review and plans**, choose fixed intervals or adaptive review with FSRS. Set subjects, study days, daily time budgets and weekly goals. Daily recommendations prioritize due reviews and can use remaining points for new questions. Check today’s progress on Overview or in Study sets.

**Statistics** opens on the current week. Move through days, weeks or months, or choose a date range. Accuracy uses graded responses. Partial credit is reported separately. Totals by subject can overlap. The AI usage view shows recorded token counts without estimating provider charges.

## Library and PDF search

Create Markdown notes in **Library** or upload a Markdown or PDF file. Choose a resource type, subject and categories. Use the draft controls to save work in progress. For an archived resource, restore it before changing a link.

Index a PDF to search its extracted text. Use the task controls to pause, resume or retry indexing, then open a matching page to inspect it. Scans with no text layer need OCR before text search or AI extraction. Review page numbers and extracted formulas against the original.

## AI assistance and background tasks

AI is optional and off in a clean installation. In **Settings → AI assistance**, enable it and configure a provider URL, model and credentials. Check image support, fallback models, timeouts and output limits. Run a connection test. Selected content leaves the device when sent to an external provider. With automatic fallback, another configured provider may receive the same material.

- From a question, ask for an explanation or review suggested edits one at a time. You can undo a suggested edit before saving.
- From submitted work, request a suggested grade and feedback. Review the verdict, points and criteria before applying a result or adding a note.
- From **Study sets**, describe the set you want and add any required coverage. AI recommendations select existing questions. Check the complete preview.
- In **Share & import → AI question import**, choose a **Request mode**. For a short file or pasted text, choose **Single request** and set **AI task** to **Extract existing questions** or **Generate from textbook**. For a whole book, choose **Textbook batches**, review the section summaries and select the sections to use. Check the preview before importing. New questions still go to the approval queue.

Use the notification control in the top bar for background tasks. You can leave the page while supported tasks run. Keep the app or local service running. Cancellation may be unavailable during the final save. Check the activity record for failures, completed sections and retry options.

## Package format

Use **Share & import** to exchange content. Choose a ZIP for another installation of Noetic Atlas. Keep the ZIP intact, including its manifest, content parts, categories, tags and required attachments. A content share excludes personal study records, notes and credentials. A textbook reference does not include the entire book.

1. Select the ZIP and inspect the preview. Map incoming subjects, categories and tags to local ones where appropriate.
2. Leave duplicate checks on unless you know the content is distinct. Exact matches can reuse an existing question. For similar items, compare the differences and choose to keep the original, replace it or keep both.
3. Confirm the import and review new questions in **Approval queue**. Restore and edit a set if it was archived pending approval.

Use the downloadable template for your own bulk questions. Keep machine-readable IDs, type codes and JSON property names unchanged in both languages. For printing or reading, choose a PDF or Markdown export. A blank copy hides answers. An answer copy includes reference material. A completed copy uses the submitted snapshot.

## Back up, update and restore

In **Settings → Data & migration**, export a full database before an update, cleanup or reset. A full migration preserves learning records, attachments and drafts. Export selected subjects for a smaller transfer. Shared dependencies and complete cross-subject attempts can make it larger than the selected questions alone. Keep backups private.

- **Settings only** moves preferences. Review the preview for key removal and retention changes. Exported configuration does not include API keys.
- **Full restore** replaces the target database. Check the preview, available space and pre-restore backup before confirming. Use a trusted backup. After migration, check settings, AI credentials and daily recommendations before resuming.
- **Update** by closing the app, keeping the data directory and installing or extracting the new program separately. On Android, update in place with a package signed by the same key. Uninstalling or clearing app storage can remove local study data. Verify the updated app and your records before removing any backup.
- **Rollback** with the previous program and its matching pre-update backup in a separate location. Keep the newer database intact until you have checked the restored copy.

## Maintenance and troubleshooting

Run a data health check before removing unused files. Inspect the cleanup preview. A cleanup can remove old drafts and history, while a progress reset can also remove learning state. Confirm the selected scope and keep a current backup.

If an export exceeds the package limits, select fewer subjects or use database migration. If an AI response is truncated, reduce the batch size or increase the model’s supported output limit. If the interface cannot load, check available storage and the local service. Keep the data directory while troubleshooting.
