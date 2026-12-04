const { before, after, test } = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('../server');
const nodes = require('../data/node.json');
const templates = require('../data/resourceTemplate.json');
const responses = require('../data/response.json');

let api;
before(async () => { api = await start(0, 'integration-test'); });
after(async () => { await api?.server.stop(); });

async function query(query, variables = {}, authorization = 'Bearer integration-test') {
  const headers = { 'content-type': 'application/json' };
  if (authorization) headers.authorization = authorization;
  const res = await fetch(api.url, {
    method: 'POST', headers, body: JSON.stringify({ query, variables }),
  });
  return { status: res.status, body: await res.json() };
}

test('rejects missing, invalid and incorrectly formatted credentials', async () => {
  for (const header of ['', 'Bearer wrong', 'Basic integration-test']) {
    const { status, body } = await query('{ node { name } }', {}, header);
    assert.equal(status, 401);
    assert.equal(body.errors[0].extensions.code, 'UNAUTHENTICATED');
  }
});

test('resolves parent chains, templates, post-actions, JSON and millisecond timestamps', async () => {
  const { body, status } = await query(`query ($id: ID!) {
    node(nodeId: $id) {
      createdAt parentIds parents { compositeId parents { name } }
      triggerId trigger { _id resourceTemplate { createdAt schema } }
      actionIds actions { _id resourceTemplate { name } }
      responseIds responses { _id platforms { localeGroups {
        localeGroupId variations { responses }
      } } }
    }
  }`, { id: '6297172e70a0c165b989cd10' });
  assert.equal(status, 200);
  assert.equal(body.errors, undefined);
  const n = body.data.node;
  assert.equal(n.createdAt, 1654069038783);
  assert.equal(n.parents[0].compositeId, n.parentIds[0]);
  assert.equal(n.parents[0].parents[0].name, 'Greeting Message');
  assert.equal(n.trigger._id, n.triggerId);
  const template = templates.find(t => t.name === 'Predefined Triggers');
  assert.deepEqual(n.trigger.resourceTemplate.schema, template.schema);
  assert.equal(n.trigger.resourceTemplate.createdAt, parseInt(template._id.slice(0, 8), 16) * 1000);
  assert.deepEqual(n.actionIds, ['6530933e6a1690d2f0c78a92']);
  assert.equal(n.actions[0]._id, n.actionIds[0]);
  assert.equal(n.actions[0].resourceTemplate.name, 'Send Email');
  assert.equal(n.responses[0]._id, n.responseIds[0]);
  const group = n.responses[0].platforms[0].localeGroups[0];
  const fixture = responses.find(r => r._id === n.responseIds[0]).platforms[0].localeGroups[0];
  assert.equal(group.localeGroupId, fixture.localeGroup);
  assert.deepEqual(group.variations[0].responses, fixture.variations[0].responses);
});

test('looks up every supplied node and preserves empty and absent parent lists', async () => {
  for (const row of nodes) {
    const { body } = await query('query ($id: ID) { node(nodeId: $id) { name parents { compositeId } } }',
      { id: row._id });
    assert.deepEqual(body.data.node, {
      name: row.name, parents: row.parents?.map(compositeId => ({ compositeId })) ?? null,
    });
  }
});

test('returns null for missing and unknown node IDs', async () => {
  for (const variables of [{}, { id: null }, { id: 'unknown' }]) {
    const { body } = await query('query ($id: ID) { node(nodeId: $id) { name } }', variables);
    assert.deepEqual(body, { data: { node: null } });
  }
});
