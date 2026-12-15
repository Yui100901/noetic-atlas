import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { remarkTypeArguments } from '../../web/shared/ui/remark-type-arguments.js';

const render = (children: string) =>
  renderToStaticMarkup(
    createElement(ReactMarkdown, {
      children,
      remarkPlugins: [remarkGfm, remarkTypeArguments],
      skipHtml: true,
    }),
  );

test('legacy prompts, choices, explanations and answers retain type arguments without enabling HTML', () => {
  const fields = [
    '泛型List<String>与List<Object>的普通赋值关系如何？',
    'Option<T>',
    'Box<T>常用于什么？',
    'Rust标准Vec<T>',
  ];
  for (const value of fields) {
    assert.equal(
      render(value),
      '<p>' + value.replaceAll('<', '&lt;').replaceAll('>', '&gt;') + '</p>',
    );
  }
  assert.equal(render('`List<String>`'), '<p><code>List&lt;String&gt;</code></p>');
  assert.equal(render('保留<b>正文</b><img src="some-url">'), '<p>保留正文</p>');
  assert.doesNotMatch(render('List<iframe src="some-url">'), /iframe|some-url/);
});
