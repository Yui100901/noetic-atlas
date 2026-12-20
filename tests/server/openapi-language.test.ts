import assert from 'node:assert/strict';
import test from 'node:test';
import { buildApp } from '../../server/index.js';
import { apiCopy } from '../../server/http/openapi-copy.js';
import { englishGroups, englishOperations } from '../../server/http/openapi-operations.js';
import { createNodeTaskManager } from '../../server/modules/tasks/node-manager.js';

type Operation = { operationId: string; tags: string[]; summary: string; description?: string };
type Spec = { info: { title: string }; paths: Record<string, Record<string, Operation>> };

/** Keep all schema fields, examples, parameter names, IDs and defaults in the
 * comparison. Only the presentation fields may differ between languages. */
function contract(document: Spec) {
  return JSON.parse(
    JSON.stringify(document, function (key, value) {
      if (key === 'title' && this === document.info) return undefined;
      if (key === 'description' && typeof value === 'string') return undefined;
      if ((key === 'tags' || key === 'summary') && typeof this.operationId === 'string')
        return undefined;
      if (key === 'example' && [apiCopy.streamExample.zh, apiCopy.streamExample.en].includes(value))
        return undefined;
      return value;
    }),
  );
}

for (const native of [false, true]) {
  test(
    (native ? 'Native' : 'Web') +
      ' API docs follow the saved language and allow read-only overrides',
    async (t) => {
      const app = await buildApp({
        native,
        databasePath: ':memory:',
        dailyPushScheduler: false,
        logger: false,
        taskFactory: (store) => createNodeTaskManager(store, ':memory:'),
      });
      t.after(() => app.close());
      async function read(url: string, expected: string) {
        const reply = await app.inject(url);
        assert.equal(reply.statusCode, 200, url);
        assert.equal(reply.headers['content-language'], expected);
        assert.equal(reply.headers['cache-control'], 'no-store');
        return reply.json<Spec>();
      }
      const endpoint = '/api/openapi.json';
      const original = await read(endpoint, 'zh-CN');
      const english = await read(endpoint + '?lang=en', 'en');
      assert.equal(original.info.title, apiCopy.apiTitle.zh);
      assert.equal(english.info.title, 'Noetic Atlas API');
      assert.deepEqual(contract(english), contract(original));
      assert.match(english.paths['/api/search']!.get!.description!, /indexed PDF/i);
      const published: string[] = [];
      for (const [path, methods] of Object.entries(english.paths)) {
        const group = englishGroups[path.split('/')[2]!];
        assert.ok(group, path);
        for (const [method, operation] of Object.entries(methods)) {
          const name = method.toUpperCase() + ' ' + path;
          published.push(name);
          assert.ok(englishOperations[name], name);
          assert.equal(operation.summary, englishOperations[name], name);
          assert.deepEqual(operation.tags, [group], name);
        }
      }
      assert.deepEqual(published.sort(), Object.keys(englishOperations).sort());
      const remaining = new Set<string>();
      JSON.stringify(english, (key, value) => {
        if (typeof value === 'string' && /\p{Script=Han}/u.test(value)) {
          assert.equal(key, 'default', value);
          remaining.add(value);
        }
        return value;
      });
      assert.deepEqual(remaining, new Set(['学习笔记', '经验估计，非统计频率']));
      assert.deepEqual(await read(endpoint, 'zh-CN'), original);
      const saved = await app.inject({
        method: 'PUT',
        url: '/api/settings/locale',
        payload: { locale: 'en' },
      });
      assert.equal(saved.statusCode, 200);
      const [auto, forced, unsupported] = await Promise.all([
        read(endpoint, 'en'),
        read(endpoint + '?lang=zh-CN', 'zh-CN'),
        read(endpoint + '?lang=unknown', 'en'),
      ]);
      assert.deepEqual(auto, english);
      assert.deepEqual(unsupported, english);
      assert.deepEqual(forced, original);
      assert.equal((await app.inject('/api/settings')).json().locale, 'en');
      if (native) return;
      assert.deepEqual(await read('/api/docs/json', 'en'), english);
      assert.deepEqual(await read('/api/docs/json?lang=zh-CN', 'zh-CN'), original);
      const yaml = await app.inject('/api/docs/yaml?lang=en');
      assert.equal(yaml.statusCode, 200);
      assert.equal(yaml.headers['content-language'], 'en');
      assert.match(yaml.body, /title: Noetic Atlas API/);
      const ui = await app.inject('/api/docs/');
      assert.match(ui.body, /theme\/noetic\.css/);
      assert.doesNotMatch(String(ui.headers['content-security-policy']), /unsafe-inline/);
    },
  );
}
