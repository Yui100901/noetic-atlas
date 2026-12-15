import test from 'node:test';
import assert from 'node:assert/strict';
import {handbookSections,handbookLink} from '../../web/features/help/handbook-model.js';
import {periodRange,moveAnalyticsPeriod,readAnalyticsLocation} from '../../web/features/analytics/range-navigation.js';
test('API contract stays navigable under docs from the manual, README and contract links', () => {
 const docs = new Set(['README.md', 'docs/API-CONTRACT.md', 'docs/使用说明书.md', 'docs/题目字段与质量规则.md']);
 assert.deepEqual(handbookLink('docs/使用说明书.md', './API-CONTRACT.md', docs), { kind: 'document', document: 'docs/API-CONTRACT.md', anchor: '' });
 assert.deepEqual(handbookLink('README.md', './docs/API-CONTRACT.md', docs), { kind: 'document', document: 'docs/API-CONTRACT.md', anchor: '' });
 assert.deepEqual(handbookLink('docs/API-CONTRACT.md', '../README.md', docs), { kind: 'document', document: 'README.md', anchor: '' });
 assert.deepEqual(handbookLink('docs/API-CONTRACT.md', './使用说明书.md', docs), { kind: 'document', document: 'docs/使用说明书.md', anchor: '' });
 assert.deepEqual(handbookLink('docs/API-CONTRACT.md', './题目字段与质量规则.md#字段清单', docs), { kind: 'document', document: 'docs/题目字段与质量规则.md', anchor: '字段清单' });
 assert.equal(handbookLink('docs/使用说明书.md', '../API-CONTRACT.md', docs).kind, 'disabled');
});
test('manual navigation stays in bundled documents and ignores unsafe or unavailable paths',()=>{const docs=new Set(['docs/使用说明书.md','docs/题目字段与质量规则.md','README.md']);assert.deepEqual(handbookLink('docs/使用说明书.md','./题目字段与质量规则.md#字段',docs),{kind:'document',document:'docs/题目字段与质量规则.md',anchor:'字段'});assert.deepEqual(handbookLink('docs/使用说明书.md','../README.md',docs),{kind:'document',document:'README.md',anchor:''});for(const value of ['javascript:alert(1)','../../secrets','/etc/passwd','https://user:pass@example.org','./missing.md','#/settings'])assert.equal(handbookLink('docs/使用说明书.md',value,docs).kind,'disabled');});
test('manual sections retain Markdown code fences without interpreting example headings as chapters',()=>{const sections=handbookSections('# 手册\n## 目录\n- A\n## 第一步\n```md\n## 假章节\n```\n内容\n## 第二步\n正文');assert.deepEqual(sections.map(value=>value.title),['第一步','第二步']);assert.ok(sections[0].body.includes('## 假章节'));});
test('plain bundled documents become a searchable chapter with a real directory target',()=>{const sections=handbookSections('Copyright notice\nRedistribution terms','许可证');assert.equal(sections.length,1);assert.equal(sections[0].title,'许可证');assert.equal(sections[0].id,'许可证');assert.ok(sections[0].body.startsWith('## 许可证\n'));assert.ok(sections[0].body.includes('Redistribution'));const titled=handbookSections('# 内置协议\n\n正文','文件名');assert.equal(titled[0].title,'内置协议');assert.ok(!titled[0].body.includes('\n# 内置协议'));assert.deepEqual(handbookSections(''),[]);});
test('calendar navigation respects leap months, year changes and natural weeks without local DST arithmetic',()=>{assert.deepEqual(periodRange('month','2024-02-29','2026-10-28'),{from:'2024-02-01',to:'2024-02-29'});assert.equal(moveAnalyticsPeriod('month','2025-01-31',-1),'2024-12-01');assert.deepEqual(periodRange('week','2026-01-01','2026-01-01'),{from:'2025-12-29',to:'2026-01-04'});assert.deepEqual(periodRange('month','2026-10-28','2026-10-28'),{from:'2026-10-01',to:'2026-10-28'});});
test('analytics opens the current week by default and normalizes invalid dates or oversized custom ranges',()=>{assert.equal(readAnalyticsLocation('#/analytics','2026-10-28').mode,'week');const value=readAnalyticsLocation('#/analytics?mode=custom&from=2020-01-01&to=2026-10-28','2026-10-28');assert.deepEqual(value.custom,{from:'2026-09-29',to:'2026-10-28'});assert.equal(readAnalyticsLocation('#/analytics?mode=month&date=2026-02-30','2026-10-28').anchor,'2026-10-28');});

test('the preamble is searchable and linked without repeating the front title or contents', () => {
  const sections = handbookSections('# 手册\r\n日期段中的题量 [格式](./数据包格式.md)\n## 目录\n- 章节\n## 章节\n正文');
  assert.deepEqual(sections.map(s => s.title), ['引言', '章节']);
  assert.equal(sections[0].body, '## 引言\n\n日期段中的题量 [格式](./数据包格式.md)');
  assert.equal(sections[0].id, '引言');
  assert.deepEqual(handbookSections('# 手册\n\n## 正文').map(s => s.title), ['正文']);
  assert.equal(handbookSections('# 手册')[0].title, '手册');
  const example = handbookSections('# 文档\n~~~~md\n## 示例\n```\n~~~\n## 仍是示例\n~~~~\n## 引言');
  assert.equal(example.length, 2);
  assert.notEqual(example[0].id, example[1].id);
  assert.match(example[0].body, /## 仍是示例/);
});
