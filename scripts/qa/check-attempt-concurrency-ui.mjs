/** Real browser pages share an isolated database. No intercepted write replies. */
import assert from 'node:assert/strict';
import { startBrowserHarness } from './helpers/browser-harness.mjs';

const harness = await startBrowserHarness({ name: 'attempt-concurrency-ui' });
const { page, origin } = harness;
const checks = [];
const button = (tab, name) => tab.getByRole('button', { name, exact: true });
const title = (tab) => tab.getByLabel('题集名称 *', { exact: true });
const input = (tab, index) => tab.locator(`#exam-${index} textarea`);
const score = (tab, id) => tab.getByLabel(id + ' 人工得分', { exact: true });
const api = async (path, method = 'GET', data) => {
  const response = await page.request.fetch(origin + path, { method, data });
  assert.ok(response.ok(), await response.text());
  return response.json();
};
async function write(tab, path, method, action, expected = 200) {
  const pending = tab.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === path && response.request().method() === method,
  );
  const [response] = await Promise.all([pending, action()]);
  assert.equal(response.status(), expected, await response.text());
  return response.json();
}

try {
  const popup = page.waitForEvent('popup');
  await page.evaluate(() => !!window.open('about:blank', '_blank'));
  const other = await popup;
  other.setDefaultTimeout(20000);
  other.on('dialog', (dialog) => void dialog.accept());
  other.on('pageerror', (error) => harness.errors.push(error.message));
  await other.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin === origin || ['blob:', 'data:'].includes(url.protocol)) return route.continue();
    harness.external.push(url.href);
    return route.abort();
  });
  const questionIds = ['A', 'B'];
  const questions = questionIds.map((id) => ({
    id,
    title: '简答题' + id,
    type: 'short_answer',
    stemMarkdown: '请解释概念' + id,
    status: 'published',
    answerMarkdown: '参考' + id,
  }));
  await api('/api/import', 'POST', {
    mode: 'merge',
    data: {
      schemaVersion: 1,
      domains: [],
      categories: [],
      tags: [],
      questions,
      documents: [],
      papers: [],
    },
  });
  const paper = await api('/api/papers', 'POST', {
    title: '两页作答',
    mode: 'manual',
    questionIds,
    scoring: { enabled: true, questionPoints: { A: 3, B: 3 } },
  });
  const attempt = await api('/api/papers/' + paper.id + '/attempts', 'POST', {});
  const url = '/api/attempts/' + attempt.id;
  await api(url, 'PUT', { answers: { A: { value: '第一题旧回答' } } });
  for (const tab of [page, other]) {
    await tab.goto(origin + '/#/attempts/' + attempt.id);
    await input(tab, 1).waitFor();
    assert.equal(await input(tab, 1).inputValue(), '第一题旧回答');
  }
  await write(other, url, 'PUT', () => input(other, 1).fill('第一题新回答'));
  await write(page, url, 'PUT', () => input(page, 2).fill('第二题回答'), 409);
  await button(page, '合并最新内容').waitFor();
  assert.equal(await input(page, 2).inputValue(), '第二题回答');
  assert.equal((await api(url)).answers.A.value, '第一题新回答');
  await write(page, url, 'PUT', () => button(page, '合并最新内容').click());
  assert.equal(await input(page, 1).inputValue(), '第一题新回答');
  const submitted = await write(page, url + '/submit', 'POST', () =>
    button(page, '交卷并查看解析').first().click(),
  );
  assert.equal(submitted.answers.A.value, '第一题新回答');
  assert.equal(submitted.answers.B.value, '第二题回答');
  checks.push('两页自动保存冲突时保留输入，合并后交卷保留两题');
  await other.reload();
  await score(other, 'A').fill('3');
  const saveReview = (tab, status = 200) =>
    write(tab, url + '/review', 'PUT', () => button(tab, '保存人工阅卷与自评').click(), status);
  await saveReview(other);
  await score(page, 'B').fill('3');
  await saveReview(page, 409);
  await button(page, '合并最新内容').click();
  await page.waitForFunction(
    () => document.querySelector('#exam-1 .human-grade input')?.value === '3',
  );
  assert.equal(await score(page, 'B').inputValue(), '3');
  assert.equal((await saveReview(page)).totalScore, 6);
  checks.push('人工评分冲突时保留本页给分，合并后成绩正确');

  const settings = await api('/api/settings');
  await api('/api/settings', 'PUT', { settings: { ...settings, autosaveDebounceMs: 10000 } });
  const drafts = '/api/paper-drafts';
  const author = origin + '/#/papers/new';
  await page.goto(author);
  await title(page).fill('原草稿');
  await page.getByLabel('选择 A', { exact: true }).check();
  const draft = await write(page, drafts, 'POST', () => button(page, '保存组题草稿').click(), 201);
  await other.goto(author);
  await other
    .getByRole('dialog', { name: '继续组题草稿' })
    .getByRole('button', { name: /原草稿/ })
    .click();
  await title(other).fill('新版草稿');
  await other.getByLabel('选择 B', { exact: true }).check();
  const current = await write(other, drafts + '/' + draft.id, 'PUT', () =>
    button(other, '保存组题草稿').click(),
  );
  await write(page, '/api/papers', 'POST', () => button(page, '创建题集').click(), 409);
  assert.equal(await title(page).inputValue(), '原草稿');
  assert.deepEqual(await api(drafts), [current]);
  await button(page, '重新选择组题草稿').click();
  await page
    .getByRole('dialog', { name: '继续组题草稿' })
    .getByRole('button', { name: /新版草稿/ })
    .click();
  assert.equal(await title(page).inputValue(), '新版草稿');
  const created = await write(
    page,
    '/api/papers',
    'POST',
    () => button(page, '创建题集').click(),
    201,
  );
  assert.deepEqual(created.questionIds, questionIds);
  assert.deepEqual(await api(drafts), []);
  checks.push('旧页创建被拦截，载入新版组题草稿后原子保存并清理');
  harness.assertClean();
  console.log(JSON.stringify({ passed: checks.length, checks }));
} catch (error) {
  await harness.captureFailure(error, { checks });
  throw error;
} finally {
  await harness.close();
}
