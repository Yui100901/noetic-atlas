/** Shared spacing and responsive layout checks use a disposable in-memory app. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { tsImport } from 'tsx/esm/api';
const { SETTINGS_SECTIONS, settingsSubsections } = await tsImport('../../web/features/settings/settings-navigation.ts', import.meta.url);

const root = resolve(import.meta.dirname, '../..');
const baseline = process.argv.includes('--baseline');
const full = process.argv.includes('--full');
const english = process.argv.includes('--english');
const output = resolve(root, 'test-results/'+(full?'full-page-experience':'layout-ui') + (english ? '-en' : '') + (baseline ? '-baseline' : ''));
await mkdir(output, { recursive: true });
await Promise.all(['failure.json', 'failure.png'].map(name => rm(resolve(output, name), { force: true })));
const playwright = await import(process.env.PLAYWRIGHT_MODULE ? pathToFileURL(resolve(process.env.PLAYWRIGHT_MODULE)).href : 'playwright');
const chromium = playwright.chromium ?? playwright.default.chromium;
const fixture = `import assert from 'node:assert/strict';
import {buildApp} from './server/index.ts';
import {Store} from './server/core/store.ts';
import {DEFAULT_SETTINGS} from './shared/models/settings.ts';
import {questionSchema} from './server/core/validation.ts';
import {buildPaper,createAttempt,submitAttempt,saveAttempt} from './server/modules/practice/service.ts';
import {importData,exportData} from './server/modules/transfer/migration.ts';
import {PDFDocument} from 'pdf-lib';
const sample = (zh, en) => ${english} ? en : zh;
const staging=new Store(':memory:'),stamp=new Date().toISOString();
staging.put('domains','layout-domain',{id:'layout-domain',name:sample('计算机基础与应用','Computer science and applications'),description:sample('隔离样式验收','Layout test workspace'),sortOrder:0});
staging.put('categories','layout-category',{id:'layout-category',domainId:'layout-domain',parentId:null,name:sample('软件与系统基础','Software and systems fundamentals'),description:sample('常用知识','Core concepts'),sortOrder:0});
staging.put('categories','layout-child',{id:'layout-child',domainId:'layout-domain',parentId:'layout-category',name:sample('并发与事务','Concurrency and transactions'),description:sample('细分类','Advanced topics'),sortOrder:1});
staging.put('tags','layout-tag',{id:'layout-tag',domainId:'layout-domain',name:sample('事务与一致性','Transactions and consistency'),kind:'topic',description:sample('概念与应用','Concepts and applications'),color:'#39C5BB'});
staging.put('settings','system',{...structuredClone(DEFAULT_SETTINGS),updatedAt:stamp});
for(let index=0;index<14;index++){
 const id='LAYOUT-'+index,type=index===1?'short_answer':'true_false';
 const expected = index === 2 ? 'false' : 'true';
 staging.put('questions',id,questionSchema.parse({id,title:index===1?sample('解释事务隔离性的边界','Explain the limits of transaction isolation'):sample('事务基础判断 ','Transaction basics ')+index,type,stemMarkdown:index===1?sample('解释隔离性及其对并发执行的约束。','Explain how isolation constrains concurrent operations.'):index===2?sample('事务允许任意部分提交。','A transaction allows arbitrary partial commits.'):sample('事务提交后，已持久化的数据应在重启后保持。','A committed transaction must survive a restart.'),answerMarkdown:type==='true_false'?(expected==='true'?sample('正确','True'):sample('错误','False')):sample('隔离性约束并发事务之间的可见性及相互影响。','Isolation controls visibility and interference between concurrent transactions.'),explanationMarkdown:sample('先说明概念，再给出边界案例。','Explain the concept, then give a boundary case.'),correctAnswers:type==='true_false'?[expected]:[],status:'published',categoryIds:['layout-child'],tagIds:['layout-tag'],createdAt:stamp,updatedAt:stamp}));
}
staging.put('questions','LAYOUT-PENDING',questionSchema.parse({id:'LAYOUT-PENDING',title:sample('待审核基础题','Question awaiting approval'),type:'true_false',stemMarkdown:sample('事务是否保证原子性？','Does a transaction guarantee atomicity?'),correctAnswers:['true'],status:'pending',categoryIds:['layout-child'],tagIds:['layout-tag'],createdAt:stamp,updatedAt:stamp}));
for(const value of [
 {id:'LAYOUT-CHOICE',type:'single_choice',options:[{key:'A',text:sample('整体提交或回滚','Commit or roll back as a unit')},{key:'B',text:sample('任意部分提交','Commit any subset of changes')}],correctAnswers:['A']},
 {id:'LAYOUT-MULTI',type:'multiple_choice',options:[{key:'A',text:sample('原子性','Atomicity')},{key:'B',text:sample('持久性','Durability')},{key:'C',text:sample('随机丢失已提交记录','Randomly drop committed records')}],correctAnswers:['A','B']},
 {id:'LAYOUT-FILL',type:'fill_blank',stemMarkdown:sample('一组操作整体提交或回滚的性质称为______。','The property that makes a group of operations succeed or fail together is called ______.'),blanks:[{id:'name',label:sample('性质','Property'),answers:[sample('原子性','Atomicity')],caseSensitive:false,trim:true}]},
 {id:'LAYOUT-GROUP',type:'group',parts:[{id:'explain',title:sample('说明原子性','Explain atomicity'),type:'short_answer',stemMarkdown:sample('说明整体提交的含义。','What does it mean to commit a transaction as a unit?'),answerMarkdown:sample('全部成功或全部回滚。','The changes either all succeed or all roll back.'),weight:1},{id:'decide',title:sample('判断整体结果','Evaluate a transaction outcome'),type:'true_false',stemMarkdown:sample('事务允许任意部分提交。','A transaction allows arbitrary partial commits.'),correctAnswers:['false'],weight:1}]},
 {id:'LAYOUT-CONCEPT',type:'short_answer',concept:{term:sample('原子性','Atomicity'),meaningPrompt:sample('一组操作整体提交或回滚的性质','A set of operations takes effect together or rolls back as a unit.'),acceptedAnswers:[sample('原子性','Atomicity')]}},
 {id:'LAYOUT-WORD',type:'short_answer',title:'transaction',vocabulary:{language:'en',headword:'transaction',meaningPrompt:sample('一组整体提交或回滚的操作','A group of operations committed or rolled back as a unit'),acceptedAnswers:['transaction'],pronunciations:[{label:sample('英语','English'),ipa:'/trænˈzækʃən/',sourceLabel:sample('合成测试数据','Synthetic test data'),sourceUrl:'https://example.invalid/fixture',license:sample('仅供隔离测试','For testing only'),method:'manual'}]}},
])staging.put('questions',value.id,questionSchema.parse({title:sample('交互测试 ','Example ')+value.id,stemMarkdown:sample('阅读条件并回答事务相关问题。','Read the scenario and answer the question about transactions.'),answerMarkdown:sample('原子性要求整体提交或回滚。','Atomicity means all the changes commit or they all roll back.'),explanationMarkdown:sample('结合失败恢复理解事务边界。','Consider what happens during recovery.'),categoryIds:['layout-child'],tagIds:['layout-tag'],status:'published',createdAt:stamp,updatedAt:stamp,...value}));
const paper=buildPaper(staging,{id:'LAYOUT-PAPER',title:sample('基础知识练习与复习题集','Transaction fundamentals and practice'),description:sample('用于验证题集操作、卡片、筛选和分隔间距。','Review transaction isolation, durability and atomicity with examples.'),mode:'manual',questionIds:['LAYOUT-0','LAYOUT-1','LAYOUT-2'],scoring:{enabled:false}});
staging.put('papers',paper.id,paper);
// Focused review randomly orders its set. Keep a stable false statement for the label and grading checks.
const truthSet=buildPaper(staging,{id:'LAYOUT-TRUTH',title:sample('判断练习','True or false practice'),mode:'manual',questionIds:['LAYOUT-2'],scoring:{enabled:false}});
staging.put('papers',truthSet.id,truthSet);
const draft=createAttempt(staging,paper);saveAttempt(staging,draft,{});
const completed=createAttempt(staging,paper);submitAttempt(staging,completed,{'LAYOUT-0':{value:'false'},'LAYOUT-2':{value:'false'},'LAYOUT-1':{value:sample('隔离性限制事务之间的干扰。','Isolation limits interference between transactions.')}});
const removedPaper=buildPaper(staging,{id:'LAYOUT-REMOVED',title:sample('已删除题集的保留学习记录','History retained for a deleted study set'),mode:'manual',questionIds:['LAYOUT-0'],scoring:{enabled:false}});
staging.put('papers',removedPaper.id,removedPaper);
const removedAttempt=createAttempt(staging,removedPaper);submitAttempt(staging,removedAttempt,{'LAYOUT-0':{value:'false'}});
staging.remove('papers',removedPaper.id);
staging.putStudy({...staging.study('LAYOUT-0'),favorite:true,notes:sample('注意隔离级别与数据库实现的区别。','Consider how isolation levels vary across databases.')});
staging.put('settings','system',{...structuredClone(DEFAULT_SETTINGS),updatedAt:stamp,dailyPush:{...DEFAULT_SETTINGS.dailyPush,enabled:true,timeZone:'Asia/Shanghai',goals:[{id:'layout-goal',name:sample('基础概念每日复习','Daily review of core concepts'),enabled:true,domainId:'layout-domain',categoryIds:['layout-child'],tagIds:[],tagMode:'all',weekdays:[1,2,3,4,5,6,7],priority:3,weight:1,reviewPoints:0,newPoints:3,mode:'practice',direction:'default'}]}});
const data=exportData(staging);staging.db.close();
const app=await buildApp({databasePath:':memory:',seedPath:'no-layout-seed',staticRoot:'dist/web',dailyPushScheduler:false,logger:false});
const imported=await app.inject({url:'/api/import',method:'POST',payload:{mode:'merge',data}});assert.equal(imported.statusCode,200,imported.body);
const doc=await app.inject({url:'/api/documents',method:'POST',payload:{title:sample('事务与并发基础阅读资料','Concurrency and transaction processing'),kind:'书籍',format:'markdown',bodyMarkdown:sample('# 事务基础\\n\\n先理解概念，再用场景检验。\\n\\n## 关键概念\\n\\n- 原子性\\n- 一致性\\n- 隔离性\\n- 持久性','# Transaction basics\\n\\nRead the concept and try an example.\\n\\n## Key concepts\\n\\n- Atomicity\\n- Consistency\\n- Isolation\\n- Durability'),collection:'general',domainIds:['layout-domain'],categoryIds:['layout-child'],tagIds:['layout-tag'],author:sample('样式验收','Layout testing'),description:sample('合成资料，仅用于布局检查。','Synthetic data for layout checks.')}});assert.equal(doc.statusCode,201,doc.body);
const feedback=await app.inject({url:'/api/question-feedback',method:'POST',payload:{questionId:'LAYOUT-0',kind:'answer',description:sample('请核对当前答案适用的隔离级别。','Please check which isolation level this answer assumes.')}});assert.equal(feedback.statusCode,201,feedback.body);
const pdf=await PDFDocument.create();pdf.addPage([400,600]);const bytes=Buffer.from(await pdf.save());
const asset=await app.inject({url:'/api/assets',method:'POST',payload:{filename:'Layout.pdf',mimeType:'application/pdf',dataBase64:bytes.toString('base64')}});assert.equal(asset.statusCode,201,asset.body);
const pdfDoc=await app.inject({url:'/api/documents',method:'POST',payload:{title:sample('PDF排版检查','PDF layout check'),kind:'书籍',format:'pdf',assetId:asset.json().id,domainIds:['layout-domain']}});assert.equal(pdfDoc.statusCode,201,pdfDoc.body);
const docVersion=(await app.inject('/api/documents/'+doc.json().id)).json().contentVersion;
const pdfVersion=(await app.inject('/api/documents/'+pdfDoc.json().id)).json().contentVersion;
const focus=await app.inject({url:'/api/focus-sessions',method:'POST',payload:{paperId:truthSet.id,scope:'all',count:1}});assert.equal(focus.statusCode,201,focus.body);
const daily=await app.inject({url:'/api/daily-push/check',method:'POST',payload:{}});assert.equal(daily.statusCode,200,daily.body);assert.ok(daily.json().overview.plan?.id,daily.body);
await app.inject({url:'/api/ai/settings',method:'PUT',payload:{enabled:true,baseUrl:'http://127.0.0.1:9',model:'layout-local',supportsImages:false,sendImages:false,maxTokens:16384,timeoutSeconds:30}});
const empty=await buildApp({databasePath:':memory:',seedPath:'no-empty-layout-seed',staticRoot:'dist/web',dailyPushScheduler:false,logger:false});
const emptyOrigin=await empty.listen({host:'127.0.0.1',port:0});
const wrong=(await app.inject('/api/learning/global/questions?kind=wrong&page=1&pageSize=20')).json();
const readerKey=wrong.items[0].key;
const origin=await app.listen({host:'127.0.0.1',port:0});
console.log('LAYOUT_READY '+JSON.stringify({origin,emptyOrigin,readerKey,pdfDocumentId:pdfDoc.json().id,issueId:feedback.json().qualityIssueId,paperId:paper.id,documentId:doc.json().id,docVersion,pdfVersion,focusId:focus.json().id,planId:daily.json().overview.plan.id,draftId:draft.id,submittedId:completed.id}));`;
const server = spawn(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', fixture], { cwd: root, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
let stdout = '', stderr = '', browser, page;
server.stdout.on('data', value => stdout += value);
server.stderr.on('data', value => stderr = (stderr + value).slice(-20000));
const checks = [], samples = [], findings = [], errors = [], externalRequests = [];
try {
  let state;
  for (let index = 0; index < 300; index++) {
    if (server.exitCode !== null) throw new Error(stderr);
    const line = stdout.split(/\r?\n/).find(value => value.startsWith('LAYOUT_READY '));
    if (line) { state = JSON.parse(line.slice('LAYOUT_READY '.length)); break; }
    await delay(100);
  }
  assert.ok(state, stderr); const { origin } = state;
  browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined), headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce', locale: english ? 'en-US' : 'zh-CN', timezoneId: 'Asia/Shanghai' });
  page = await context.newPage(); page.setDefaultTimeout(15000);
  page.on('pageerror', error => errors.push(error.message));
  const dismissDialog = dialog => void dialog.dismiss();
  page.on('dialog', dismissDialog);
  await context.route('**/*', route => { const url = new URL(route.request().url()); if ([origin,state.emptyOrigin].includes(url.origin) || ['blob:', 'data:'].includes(url.protocol)) return route.continue(); externalRequests.push(url.origin); return route.abort(); });
  const api = async (path, method = 'GET', data, status = 200) => {
    const response = await context.request.fetch(origin + path, { method, ...(data === undefined ? {} : { data }) });
    assert.equal(response.status(), status, path + ': ' + await response.text()); return response.json();
  };
  let navigation = 0;
  const go = async (path,site=origin) => {
    await page.goto(site + '/?layout-ui=' + ++navigation + '#/' + path);
    await page.waitForLoadState('networkidle');
    await page.locator('main').waitFor();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  };
  const geometry = async (label, expectedAlert) => {
    const result = await page.evaluate(expectedAlert => {
      const visible = element => { const rect = element.getBoundingClientRect(), css = getComputedStyle(element); return rect.width > 0 && rect.height > 0 && css.display !== 'none' && css.visibility !== 'hidden'; };
      const name = element => (element.getAttribute('aria-label') || element.className || element.tagName).toString().slice(0, 110);
      const issues = [];
      const alerts = [...document.querySelectorAll('main [role="alert"],main .fatal-error')].filter(visible);
      if (expectedAlert) {
        const match = alerts.findIndex(alert => alert.textContent.trim() === expectedAlert);
        if (match < 0) issues.push({ kind:'missing-expected-alert', expectedAlert });
        else alerts.splice(match, 1);
      }
      for (const alert of alerts) issues.push({kind:'unexpected-page-error',message:alert.textContent.trim().slice(0,250)});
      if (document.documentElement.scrollWidth > innerWidth + 1) issues.push({ kind: 'horizontal-overflow', amount: document.documentElement.scrollWidth - innerWidth, offenders: [...document.querySelectorAll('main *')].filter(visible).filter(element => element.getBoundingClientRect().right > innerWidth + 1).slice(0, 7).map(name) });
      if (document.documentElement.lang === 'en') {
        // English fixtures contain no Chinese study content. The two native language
        // controls are intentional even when the rest of the interface is English.
        const leaks = new Set();
        const inspect = value => {
          if (value && /\p{Script=Han}/u.test(value)) leaks.add(value.trim().slice(0, 120));
        };
        inspect(document.title);
        inspect(document.querySelector('meta[name="description"]')?.content);
        for (const el of document.querySelectorAll('body *')) {
          if (el.closest('.language-toggle, .language-picker option[lang="zh-CN"]')) continue;
          // The guide names the native switch button and the real Windows script.
          if (el.matches('.handbook-content strong') && el.textContent === '中文') continue;
          if (el.matches('.handbook-content a') && el.textContent === '简体中文') continue;
          if (el.matches('.handbook-content code') && el.textContent === '启动学习站.cmd') continue;
          if (!visible(el) && !(el instanceof HTMLOptionElement && el.closest('select') && visible(el.closest('select')))) continue;
          for (const attr of ['aria-label', 'aria-description', 'aria-valuetext', 'aria-roledescription', 'placeholder', 'title', 'alt', 'data-open', 'data-close'])
            inspect(el.getAttribute(attr));
          for (const child of el.childNodes) if (child.nodeType === Node.TEXT_NODE) inspect(child.textContent);
          if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) inspect(el.value);
        }
        for (const text of leaks) issues.push({kind:'untranslated-interface', text});
        for (const control of document.querySelectorAll('button,label,a,h1,h2,h3,span,strong,small,summary')) {
          if (!visible(control) || control.clientWidth < 2 || control.scrollWidth <= control.clientWidth + 3) continue;
          if (!['auto','hidden'].includes(getComputedStyle(control).overflowX))
            issues.push({ kind: 'clipped-english-control', name: name(control), text: control.textContent.trim().slice(0,80) });
        }
        // Native text fields can clip their contents without overflowing their box.
        // Check placeholders and the selected captions in the isolated fixture.
        const measurer = document.createElement('canvas').getContext('2d');
        for (const field of document.querySelectorAll(':is(main, .topbar, [role=dialog]) :is(select, input[placeholder]:placeholder-shown)')) {
          if (!visible(field) || field.type === 'number' || field.type === 'password') continue;
          const select = field instanceof HTMLSelectElement;
          const text = select ? field.selectedOptions[0]?.text : field.placeholder;
          if (!text) continue;
          const style = getComputedStyle(field);
          measurer.font = style.fontSize + ' ' + style.fontFamily;
          const space = field.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - (select ? 17 : 0);
          const clipped = Math.round(measurer.measureText(text).width - space);
          if (space > 0 && clipped > 5) issues.push({kind:'clipped-english-field', text:text.slice(0,72), clipped});
        }
        const content = document.querySelector('main')?.innerText ?? '';
        if (/\{\d+\?[^{}]+:[^{}]+\}|\[object Object\]/.test(content))
          issues.push({ kind: 'unformatted-message' });
        const typo = /(?:^|\s)1 (?:times|questions|items|sets|subjects|drafts|answers|minutes|results)\b|[a-z]\.{2}(?=\s+[A-Z])|\S·(?=\s+[A-Z])/m.exec(content);
        if (typo) issues.push({kind:'english-formatting', text:typo[0]});
      }
      for (const controls of document.querySelectorAll('main .pagination')) {
        const buttons = [...controls.querySelectorAll('button')].filter(visible);
        if (buttons.length !== 2) continue;
        const [previous, next] = buttons.map(button => button.getBoundingClientRect());
        if (Math.abs(previous.top - next.top) > 3) issues.push({kind: 'split-page-navigation', name: name(controls)});
      }
      for (const row of document.querySelectorAll('.ai-settings-panel .list-toolbar')) {
        const copy = row.querySelector('p'), buttons = row.querySelector('.action-row');
        if (!copy || !buttons || !visible(row)) continue;
        const gap = Math.round(buttons.getBoundingClientRect().top - copy.getBoundingClientRect().bottom);
        if (gap > 40) issues.push({kind: 'excess-toolbar-gap', gap});
      }
      for (const chart of document.querySelectorAll('.analytics-chart')) {
        let right = -Infinity;
        for (const tick of chart.querySelectorAll('.analytics-chart-column > small')) {
          if (!visible(tick) || !tick.textContent.trim()) continue;
          const box = tick.getBoundingClientRect();
          if (box.left < right) issues.push({ kind: 'chart-dates-overlap', text: tick.textContent });
          right = box.right;
        }
      }
      const cards = [...document.querySelectorAll('main .card')].filter(visible);
      for (const card of cards) {
        const next = card.nextElementSibling;
        if (!next?.matches('.card') || !visible(next)) continue;
        const first = card.getBoundingClientRect(), second = next.getBoundingClientRect();
        const overlap = Math.min(first.right, second.right) - Math.max(first.left, second.left);
        if (overlap > Math.min(first.width, second.width) * .5 && second.top >= first.bottom - 1 && second.top - first.bottom < 11) issues.push({ kind: 'stacked-cards', first: name(card), next: name(next), gap: Math.round(second.top - first.bottom) });
      }
      for (const next of [...document.querySelectorAll('main *')].filter(visible)) {
        if (next.matches('button,a,input,select,textarea,.badge,.tag')) continue;
        if (parseFloat(getComputedStyle(next).borderTopWidth) < 1) continue;
        const previous = next.previousElementSibling;
        if (!previous || !visible(previous) || !previous.matches('.button,.form-actions,.action-row,.header-actions,.ui-actions,.settings-footer')) continue;
        const controls = previous.matches('.button') ? [previous] : [...previous.querySelectorAll('button,a.button')].filter(visible);
        if (!controls.length) continue;
        const a = { bottom: Math.max(...controls.map(control => control.getBoundingClientRect().bottom)) }, b = next.getBoundingClientRect();
        if (b.top >= a.bottom - 1 && b.top - a.bottom < 11) issues.push({ kind: 'action-before-divider', first: name(previous), next: name(next), gap: Math.round(b.top - a.bottom) });
      }
      const footer = document.querySelector('main > .page-footer');
      // Overlay dialogs are fixed to the viewport and do not participate in the page flow.
      let previous = footer?.previousElementSibling;
      while (previous && (!visible(previous) || ['fixed','absolute'].includes(getComputedStyle(previous).position))) previous = previous.previousElementSibling;
      if (footer && previous) {
        const gap = footer.getBoundingClientRect().top - previous.getBoundingClientRect().bottom;
        if (gap < 15) issues.push({ kind: 'page-footer', gap: Math.round(gap) });
      }
      for(const heading of [...document.querySelectorAll('main .quality-item-heading')].filter(visible)){const labels=[...heading.children].filter(visible).map(child=>child.textContent.trim()).filter(Boolean);if(new Set(labels).size!==labels.length)issues.push({kind:'duplicate-quality-label',labels});}
      const headers=[...document.querySelectorAll('main .page-header')].filter(visible).map(header=>({title:header.querySelector('h1')?.textContent?.trim(),actions:[...header.querySelectorAll('.header-actions button,.header-actions a')].filter(visible).map(control=>({label:control.getAttribute('aria-label')||control.textContent.trim(),href:control.getAttribute('href')}))}));
      for(const header of headers){const seen=new Set();for(const action of header.actions){const key=action.label+'|'+(action.href||'');if(seen.has(key))issues.push({kind:'duplicate-header-action',title:header.title,action:action.label});seen.add(key);}}
      return { width: innerWidth, documentWidth: document.documentElement.scrollWidth, cards: cards.length, headers,issues };
    }, expectedAlert);
    samples.push({ label, ...result });
    for (const issue of result.issues) findings.push({ label, ...issue });
  };
  const capture = async name => {
    await page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); window.scrollTo(0, 0); });
    await page.screenshot({ path: resolve(output, name + '.png'), fullPage: !name.startsWith('handbook-') });
  };
  const routes = [
    ['overview', ''], ['settings', 'settings'], ['settings-daily', 'settings?tab=review&sub=daily'],
    ['settings-ai', 'settings?tab=ai'], ['settings-backup', 'settings?tab=backup'], ['settings-assets', 'settings?tab=assets'],
    ['questions', 'questions'], ['question-detail', 'questions/LAYOUT-0'], ['question-editor', 'questions/LAYOUT-1/edit'],
    ['question-import', 'sharing?tab=template'], ['question-review', 'questions/review'],
    ['papers', 'papers'], ['paper-detail', 'papers/' + state.paperId],
    ['paper-editor', 'papers/' + state.paperId + '/edit'], ['paper-random', 'papers/new/random'],
    ['attempt', 'attempts/' + state.draftId], ['attempt-review', 'attempts/' + state.submittedId],
    ['quick', 'quick'], ['review-queue', 'learning/due'],
    ['documents', 'documents'], ['document-detail', 'documents/' + state.documentId], ['document-editor', 'documents/' + state.documentId + '/edit'],
    ['taxonomy', 'taxonomy'], ['search', english ? 'search?q=transaction' : 'search?q=事务'], ['analytics', 'analytics'], ['weekly', 'analytics?tab=weekly'],
    ['sharing', 'sharing'], ['ai', 'papers/new/ai'],
  ];
  // Derive the full settings inventory from product navigation so newly split
  // settings panels cannot silently disappear from responsive regression QA.
  if (full) for (const section of SETTINGS_SECTIONS) {
    const subsections = settingsSubsections(section.id);
    for (const sub of subsections.length ? subsections : [{ id: '' }]) {
      const route = 'settings?tab=' + section.id + (sub.id ? '&sub=' + sub.id : '');
      if (!routes.some(([, existing]) => existing === route))
        routes.push(['settings-' + section.id + (sub.id ? '-' + sub.id : ''), route]);
    }
  }
  if(full)routes.push(
    ['question-new','questions/new'],['question-study','questions/LAYOUT-1?answer=1'],['vocabulary-reference','vocabulary/transaction'],
    ['quality','content-quality'],['quality-editor','questions/LAYOUT-0/edit?returnTo='+encodeURIComponent('#/content-quality')+'&issueId='+state.issueId],
    ['feedback-redirect','question-feedback?questionId=LAYOUT-0'],
    ['paper-manual','papers/new/manual'],['paper-reading','papers/'+state.paperId+'/questions/LAYOUT-0'],
    ['deleted-paper-activity','papers/LAYOUT-REMOVED/activity'],
    ...['history','drafts','wrong','favorite','review'].map(tab=>['paper-'+tab,'papers/'+state.paperId+'?tab='+tab]),
    ...['wrong','favorite'].map(kind=>['global-'+kind,'learning/'+kind]),
    ['learning-reader','learning-reader?scope=global&kind=wrong&item='+encodeURIComponent(state.readerKey)+'&page=1&pageSize=20'],
    ['quick-history','quick?tab=history'],['quick-drafts','quick?tab=drafts'],
    ['search-empty','search'],['document-new','documents/new'],['document-pdf','documents/'+state.pdfDocumentId],
    ['document-source','documents/'+state.documentId+'/source?version='+state.docVersion+'&start=0&end=20'],
    ['pdf-source','documents/'+state.pdfDocumentId+'/source?version='+state.pdfVersion+'&page=1'],
    ['focus-review','focus-review/'+state.focusId],['daily-plan','daily-plan/'+state.planId],
    ['ai-import','sharing?tab=import'],['ai-documents','sharing?tab=documents'],['ai-history','analytics?tab=ai&mode=all'],
    ['analytics-day','analytics?mode=day'],['analytics-month','analytics?mode=month'],['analytics-custom','analytics?mode=custom'],['analytics-year','analytics?mode=year'],['handbook','help'],['handbook-readme','help?doc=README.md']
  );
  if(full)for(const id of ['CHOICE','MULTI','FILL','GROUP','CONCEPT','WORD'])routes.push(['question-'+id.toLowerCase(),'questions/LAYOUT-'+id],['editor-'+id.toLowerCase(),'questions/LAYOUT-'+id+'/edit']);
  // Verify interactive selectors before the expensive multi-width scan.
  await go('questions/LAYOUT-0');
  await page.getByRole('button', { name: '展开答案与解析', exact: true }).click();
  await page.locator('#reference-answer').waitFor();
  await geometry('question-expanded-answer');
  await go('papers/' + state.paperId);
  await page.getByLabel(/^查看题目：/).first().click();
  await page.waitForURL(/#\/papers\/[^/]+\/questions\//); assert.equal(await page.getByRole('dialog').count(), 0);
  await page.locator('.question-viewer').waitFor(); await geometry('paper-question-page'); await capture('paper-question-page');
  await page.getByRole('link', { name: /^返回题集(?:\s|$)/ }).click();
  checks.push('展开解析和题集独立看题页面可用，操作栏、分隔及滚动边界保持正常');
  // Use the regular routes and real settings API for both languages, including the empty database.
  const setTestLocale = async locale => {
    for (const site of [origin, state.emptyOrigin]) {
      const response = await context.request.put(site + '/api/settings/locale', { data: { locale } });
      assert.equal(response.status(), 200);
      assert.equal((await response.json()).locale, locale);
    }
  };
  const widths = english ? [1440, 1101, 1024, 900, 768, 420, 390, 320] : [1440, 1024, 390, 320];
  const captureNames = full
    ? ['overview','settings','settings-ai','settings-backup','paper-detail','papers','paper-editor','question-detail','question-editor','document-editor','documents','taxonomy','quality','handbook','ai-import','sharing','document-source','pdf-source','focus-review','daily-plan','attempt','attempt-review']
    : ['settings','settings-backup','paper-detail','paper-editor','question-detail','document-editor','taxonomy'];
  if (english) {
    await setTestLocale('en');
    routes.push(['task-center','tasks'], ['sharing-export','sharing?tab=export'], ['sharing-sets','sharing?tab=papers'], ['setup','',state.emptyOrigin]);
  }
  for (const [name, route, site] of routes) {
    for (const width of widths) {
      await page.setViewportSize({ width, height: 1000 });
      // Load the original Chinese checks at each initial width. Also cover resizing a live page in English.
      if (!english || width === widths[0]) await go(route, site);
      else await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      if (width <= 390) await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; document.documentElement.style.colorScheme = 'dark'; });
      assert.equal(await page.locator('html').getAttribute('lang'), english ? 'en' : 'zh-CN', name);
      if (name === 'focus-review' && width === widths[0]) {
        const options = page.locator('.focus-options label');
        await options.first().waitFor();
        const truthValues = await options.allInnerTexts();
        assert.deepEqual(truthValues.map(value => value.trim()), english ? ['True', 'False'] : ['正确', '错误']);
      }
      await geometry(name + '-' + width);
      if ((width === 1440 || width === 390) && captureNames.includes(name)) await capture(name + '-' + width);
    }
  }
  checks.push(`${routes.length}个${english ? '英文' : '中文'}页面/状态在${widths.join('、')}宽度检查横向溢出、卡片/操作间距与重复头部动作`);
  if (full) {
    const emptyRoutes = ['', 'questions', 'questions/review', 'content-quality', 'papers', 'documents', 'taxonomy', 'sharing', 'papers/new/ai', 'sharing?tab=import', 'sharing?tab=documents', 'analytics?tab=ai&mode=all', 'analytics', 'settings', 'help'];
    for (const width of [1440,390]) {
      await page.setViewportSize({ width, height: 1000 });
      for (const route of emptyRoutes) {
        await go(route, state.emptyOrigin);
        assert.equal(await page.locator('html').getAttribute('lang'), english ? 'en' : 'zh-CN', route);
        await geometry('empty-' + (route || 'overview') + '-' + width);
      }
    }
    checks.push(emptyRoutes.length + '个空库页面在桌面和手机验证首次使用布局及唯一操作入口');
    if (english) {
      const click = label => page.getByRole('button', { name: label, exact: true }).first().click();
      const measure = async (label, expectedAlert) => {
        for (const width of [1440, 390, 320]) {
          await page.setViewportSize({ width, height: 900 });
          await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
          await geometry(label + '-' + width, expectedAlert);
        }
      };
      await go('papers/new/manual');
      await click('Filters');
      await page.locator('.filter-expanded').waitFor();
      await measure('manual-filters');
      await go('learning/due');
      await page.locator('.adaptive-queue-counts').waitFor();
      await measure('due-counts');
      await go('settings?tab=review&sub=scheduler');
      const advanced = page.locator('.adaptive-settings-advanced');
      if (!await advanced.evaluate(el => el.open)) await advanced.locator('summary').click();
      await advanced.locator('.review-steps-list button').first().waitFor();
      for (const width of [1101, 1024, 768, 390, 320]) {
        await page.setViewportSize({width, height:900});
        await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
        await geometry('review-steps-' + width);
      }
      // The same response is correct for a false statement and incorrect for a true one.
      for (const [id, answer, verdict] of [['2','False','Correct'], ['0','True','Incorrect']]) {
        await go('questions/LAYOUT-' + id);
        await page.locator('.question-history-toggle').first().click();
        const record = page.locator('.question-history-record').first();
        await record.locator('summary').click();
        await record.locator('.question-history-user-answer').waitFor();
        assert.equal((await record.locator('.question-history-answer-text').innerText()).trim(), 'False');
        assert.equal((await record.locator('.question-history-verdict').innerText()).trim(), verdict);
        assert.equal((await record.locator('.question-history-reference h4').first().innerText()).trim(), 'Reference answer at submission · ' + answer);
        await measure('history-' + verdict.toLowerCase());
      }
      await go('focus-review/' + state.focusId);
      await page.getByRole('radio', { name: 'False', exact: true }).check();
      await page.getByRole('button', { name: /^Submit and check/ }).click();
      await page.locator('.focus-submitted-answer').getByText('False', { exact: true }).waitFor();
      await page.locator('.focus-reference').getByText('Reference answer: False', { exact: true }).waitFor();
      assert.match(await page.locator('.focus-reference .notice').innerText(), /^Correct\./);
      await measure('focus-graded-false');
      checks.push('专注复习与作答历史中区分 True / False 和 Correct / Incorrect，同一选项分别核对判对与判错');
      await go('questions/LAYOUT-0');
      await click('Find similar');
      const similar = page.locator('.similar-question-row').first();
      await similar.locator('summary').first().click();
      await similar.locator('.similar-question-preview').waitFor();
      await similar.getByText('Hide preview', {exact:true}).waitFor();
      await similar.locator('.similar-question-reason:visible').first().waitFor();
      await measure('similar-question-reasons');
      await go('taxonomy');
      await page.getByRole('button', {name:/^Subject and global tags/}).click();
      await page.locator('.tag-management-toolbar').waitFor();
      await measure('tag-filters');
      await page.locator('.taxonomy-tabs button').first().click();
      await click('Add subject');
      await page.getByRole('dialog', { name: 'Add subject', exact: true }).waitFor();
      await measure('add-subject');
      await click('Cancel');
      await go('settings?tab=backup&sub=reset');
      await click('Preview reset');
      const reset = page.getByRole('dialog', { name: 'Confirm progress reset', exact: true });
      await reset.getByText('All study records', { exact: true }).waitFor();
      await reset.getByRole('button', {name:'Close', exact:true}).waitFor();
      await measure('reset-preview');
      await reset.getByRole('button', { name:'Cancel', exact:true }).click();
      await go('settings?tab=backup&sub=migration');
      await click('Preview migration');
      await page.locator('.migration-counts').waitFor();
      assert.doesNotMatch(await page.locator('.migration-counts').innerText(), /[a-z]+_[a-z]+/);
      await measure('migration-preview');
      await go('papers/' + state.paperId);
      await click('Share');
      await page.getByRole('dialog').waitFor();
      await measure('study-set-share');
      await go('papers/' + state.paperId);
      await click('Select practice mode');
      await page.getByText('Exam mode', { exact:true }).first().waitFor();
      await measure('practice-mode');
      await go('documents');
      await click('Advanced filters');
      await measure('resource-filters');
      await go('sharing?tab=import');
      await page.getByRole('heading', { name: 'Request mode', exact: true }).waitFor();
      const purpose = page.getByRole('combobox', { name: 'AI task', exact: true });
      await purpose.waitFor();
      assert.deepEqual(await purpose.locator('option').allTextContents(), ['Extract existing questions', 'Generate from textbook']);
      // Both import modes should reject a bad file locally and use the same
      // translated diagnostic, without a model request or a stored import.
      const malformed = {name:'invalid.pdf', mimeType:'application/pdf', buffer:Buffer.from('%PDF-1.7\n%%EOF')};
      const invalidPdfMessage = 'This PDF is empty or has an invalid structure. Check the file and import it again.';
      const invalidPdf = page.getByRole('alert').filter({ hasText:invalidPdfMessage });
      await page.getByLabel('Source file for AI import', { exact:true }).setInputFiles(malformed);
      await invalidPdf.waitFor();
      await measure('single-import-pdf-error', invalidPdfMessage);
      await click('Textbook batches');
      await measure('textbook-import');
      await page.getByLabel('Source files for batch processing', { exact:true }).setInputFiles(malformed);
      await invalidPdf.waitFor();
      await measure('batch-import-pdf-error', invalidPdfMessage);
      // Keep this edit inside the disposable question editor and do not submit it.
      const previousPage = page;
      page = await context.newPage();
      page.on('pageerror', error => errors.push(error.message));
      try {
        await go('questions/LAYOUT-WORD/edit');
        await click('Add pronunciation');
        await page.getByText(/Pronunciation 2: Enter an IPA transcription/).first().waitFor();
        await measure('pronunciation-validation');
      } finally {
        await page.close();
        page = previousPage;
      }
      checks.push('英文组题与标签筛选、复习队列与步骤编辑、近似题依据、分类新增、重置与迁移预览、题集分享、练习模式、资料筛选、教材批处理和读音校验');
      checks.push('英文单次与分批导入共用无效 PDF 提示，三档宽度下可读');
    }
  }
  if (english) await setTestLocale('zh-CN');
  for (const theme of ['green', 'dark', 'pink', 'sky', 'mint']) {
    const settings = await api('/api/settings');
    await api('/api/settings', 'PUT', { settings: { ...settings, theme } });
    await page.setViewportSize({ width: 390, height: 1000 });
    await go('settings');
    assert.equal(await page.locator('html').getAttribute('data-theme'), theme);
    await geometry('settings-theme-' + theme); await capture('settings-theme-' + theme);
  }
  checks.push('五个内置主题从真实配置加载，手机设置布局和表单保持可用');
  // Exercise reusable controls without creating application content.
  await page.setViewportSize({ width: 1440, height: 1000 }); await go('settings?tab=practice');
  const duration = page.getByLabel('考试模式默认时长（分钟）', { exact: true });
  await duration.fill('90');
  await page.getByRole('button', { name: '保存系统配置', exact: true }).click();
  for (let index = 0; index < 30 && (await api('/api/settings')).examDurationMinutes !== 90; index++) await delay(100);
  assert.equal((await api('/api/settings')).examDurationMinutes, 90);
  await page.getByRole('navigation', { name: '系统配置分区', exact: true }).getByRole('link', { name: '数据与迁移', exact: false }).click();
  await page.getByRole('heading', { name: '数据迁移', exact: true }).waitFor();
  await geometry('settings-backup-tab-click');
  checks.push('设置保存及分区切换通过真实按钮操作，复用样式未影响表单与导航');
  // Exercise both controls against the same database. A display preference must
  // not save other draft fields or navigate away from an unfinished editor.
  await go('settings');
  const waitForLanguage = async (lang) => {
    await page.locator('html[lang="' + lang + '"] .language-toggle:not([disabled])').waitFor();
    assert.equal((await api('/api/settings')).locale, lang);
  };
  const toggle = page.locator('.language-toggle');
  const initialDelay = (await api('/api/settings')).autosaveDebounceMs;
  const delayField = page.locator('main input[type=number][max="10000"]').first();
  const changedDelay = initialDelay === 850 ? '875' : '850';
  await delayField.fill(changedDelay);
  await toggle.click();
  await waitForLanguage('en');
  assert.equal(await delayField.inputValue(), changedDelay);
  assert.equal((await api('/api/settings')).autosaveDebounceMs, initialDelay);
  await page.getByRole('button', { name: 'Save settings', exact: true }).click();
  await page.waitForSelector('main .form-save-bar:not(.is-dirty)');
  assert.equal((await api('/api/settings')).autosaveDebounceMs, Number(changedDelay));
  await page.reload({waitUntil:'networkidle'});
  await waitForLanguage('en');
  assert.match(await page.title(), /Noetic Atlas/);
  await page.locator('.language-picker select').selectOption('zh-CN');
  await waitForLanguage('zh-CN');

  // A locale change during practice must not replace the answers or question data.
  await toggle.click();
  await waitForLanguage('en');
  await go('attempts/' + state.draftId);
  await waitForLanguage('en');
  const choice = page.getByRole('radio', { name: 'True', exact: true }).first();
  const essay = page.locator('main textarea:visible').first();
  const mixedAnswer = 'Isolation 隔离性 {0} $&';
  await choice.check();
  await essay.fill(mixedAnswer);
  await toggle.click();
  await waitForLanguage('zh-CN');
  assert.equal(await page.getByRole('radio').first().isChecked(), true);
  assert.equal(await essay.inputValue(), mixedAnswer);
  await toggle.click();
  await waitForLanguage('en');
  assert.equal(await choice.isChecked(), true);
  assert.equal(await essay.inputValue(), mixedAnswer);
  const submission = page.waitForResponse(res => res.url().endsWith('/attempts/' + state.draftId + '/submit'));
  let confirmation;
  page.off('dialog', dismissDialog);
  page.once('dialog', dialog => { confirmation = dialog.message(); void dialog.accept(); });
  await page.getByRole('button', { name: 'Submit and review', exact: true }).first().click();
  const submitted = await submission;
  page.on('dialog', dismissDialog);
  assert.equal(submitted.status(), 200);
  assert.match(confirmation, /^1 question is unanswered\. Submit now\?/);
  const explanation = page.locator('details.attempt-answer summary').first();
  assert.match(await explanation.innerText(), /^Answer and explanation/);
  await explanation.click();
  await page.getByText(english ? 'Explain the concept, then give a boundary case.' : '先说明概念，再给出边界案例。', { exact: true }).first().waitFor();
  const savedAttempt = await api('/api/attempts/' + state.draftId);
  assert.equal(savedAttempt.status, 'submitted');
  assert.equal(savedAttempt.answers['LAYOUT-0'].value, 'true');
  assert.equal(savedAttempt.answers['LAYOUT-1'].value, mixedAnswer);
  assert.ok(!savedAttempt.answers['LAYOUT-2']?.value);
  await toggle.click();
  await waitForLanguage('zh-CN');
  assert.match(await explanation.innerText(), /^参考答案与解析/);
  await page.getByText(english ? 'Explain the concept, then give a boundary case.' : '先说明概念，再给出边界案例。', { exact: true }).first().waitFor();
  checks.push('作答中切换语言、中文题目及输入保留、英文交卷和中文复查');

  await go('questions/LAYOUT-1/edit');
  const titleInput = page.locator('input[required][maxlength="300"]').first();
  await titleInput.fill('Editable 中文 {0} $&');
  const editingUrl = page.url();
  await toggle.click();
  await waitForLanguage('en');
  assert.equal(page.url(), editingUrl);
  assert.equal(await titleInput.inputValue(), 'Editable 中文 {0} $&');
  await toggle.click();
  await waitForLanguage('zh-CN');
  assert.equal(await titleInput.inputValue(), 'Editable 中文 {0} $&');
  await toggle.click();
  await waitForLanguage('en');
  // A fresh browser has no locale cache, as on a portable desktop port change.
  await page.evaluate(() => localStorage.removeItem('noetic-atlas-locale'));
  const cleanPage = await context.newPage();
  const bootstrapGate = Promise.withResolvers();
  await cleanPage.route('**/api/bootstrap*', async route => {
    await bootstrapGate.promise;
    await route.continue();
  }, { times: 1 });
  try {
    await cleanPage.goto(origin + '/#/help', { waitUntil: 'domcontentloaded' });
    await cleanPage.locator('.app-startup[aria-busy=true]').waitFor();
    assert.equal(await cleanPage.title(), 'Noetic Atlas');
    assert.equal((await cleanPage.locator('.app-startup').innerText()).trim(), 'Noetic Atlas');
  } finally {
    bootstrapGate.resolve();
  }
  await cleanPage.locator('html[lang=en] #choose-a-language').waitFor();
  assert.match(await cleanPage.title(), / · Noetic Atlas$/);
  assert.doesNotMatch(await cleanPage.locator('meta[name=description]').getAttribute('content'), /\p{Script=Han}/u);
  assert.ok((await cleanPage.locator('.handbook-content').innerText()).includes('Package format'));
  const guide = cleanPage.locator('.handbook-content');
  await guide.getByRole('link', { name: 'English README', exact: true }).click();
  await guide.locator('#run-from-source').waitFor();
  const releaseLink = guide.getByRole('link', { name: /^\d+\.\d+(?:\.\d+)? release notes$/i });
  await releaseLink.click();
  await guide.locator('#english').waitFor();
  assert.equal(await guide.locator('#english').innerText(), 'English');
  assert.ok((await guide.locator('#english').locator('..').innerText()).includes('Noetic Atlas'));
  assert.equal(await cleanPage.locator('html').getAttribute('lang'), 'en');
  await cleanPage.goBack();
  await guide.locator('#run-from-source').waitFor();
  await guide.getByRole('link', { name: 'Package format', exact: true }).click();
  await guide.locator('#组织形式').waitFor();
  assert.equal(await cleanPage.locator('html').getAttribute('lang'), 'en');
  await cleanPage.goBack();
  await guide.locator('#run-from-source').waitFor();
  await guide.getByRole('link', { name: '简体中文', exact: true }).click();
  await guide.getByRole('link', { name: 'English README', exact: true }).click();
  await guide.locator('#get-started').waitFor();
  assert.equal(await cleanPage.locator('html').getAttribute('lang'), 'en');
  await cleanPage.getByRole('link', { name: 'Back to guide', exact: true }).click();
  await guide.locator('#choose-a-language').waitFor();
  if (english) {
    const docs = await context.newPage();
    docs.on('pageerror', error => errors.push(error.message));
    docs.on('console', entry => { if (entry.type() === 'error') errors.push(entry.text()); });
    try {
      await docs.goto(origin + '/api/docs/');
      const title = docs.locator('.info .title');
      await title.filter({ hasText: /^Noetic Atlas API/ }).waitFor();
      const selector = docs.locator('.topbar select');
      await selector.selectOption({ label: '简体中文' });
      await title.filter({ hasText: /^认知星图/ }).waitFor();
      await selector.selectOption({ label: 'English' });
      await title.filter({ hasText: /^Noetic Atlas API/ }).waitFor();
      assert.equal((await api('/api/settings')).locale, 'en');
      await docs.locator('.opblock-tag').filter({ hasText: /^Service health/ }).click();
      await docs.locator('.opblock-summary-control').first().click();
      await docs.locator('.responses-table').first().waitFor();
      for (const width of [320, 390, 768, 1440]) {
        await docs.setViewportSize({ width, height: 800 });
        const overflow = await docs.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        assert.ok(overflow <= 1, 'API explorer overflow at ' + width + 'px');
      }
      checks.push('接口文档跟随英文设置、中英文切换、展开响应表及手机到桌面四档宽度');
    } finally {
      await docs.close();
    }
  }
  await cleanPage.locator('.language-toggle').click();
  await cleanPage.locator('html[lang="zh-CN"] .handbook-content').getByText('开始使用', { exact: true }).first().waitFor();
  await cleanPage.close();
  checks.push('无缓存启动、中英文切换、页面保留、配置草稿隔离、语言持久化及离线手册');
  assert.deepEqual(errors, [], 'browser errors'); assert.deepEqual(externalRequests, [], 'unexpected external request');
  const report = { passed: checks.length, checks, samples: samples.length, findings, errors, externalRequests, baseline, full, language: english ? 'en' : 'zh-CN', routes:routes.length, isolated: true, databasePath: ':memory:' };
  await writeFile(resolve(output, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
  if (!baseline) assert.deepEqual(findings, [], 'layout spacing or overflow findings');
} catch (error) {
  if (page) await page.screenshot({ path: resolve(output, 'failure.png'), fullPage: true }).catch(() => {});
  await writeFile(resolve(output, 'failure.json'), JSON.stringify({ message: error.message, checks, samples, findings, errors, externalRequests, stderr }, null, 2));
  throw error;
} finally { await browser?.close(); server.kill(); }
