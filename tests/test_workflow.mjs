import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const workflow = JSON.parse(readFileSync(new URL('../us-recall-watch.json', import.meta.url)));
const code = Object.fromEntries(workflow.nodes.filter((node) => node.parameters.jsCode).map((node) => [node.name, node.parameters.jsCode]));

const recall = (id, title, date = '2026-12-17', published = date) => ({
  RecallID: id, Title: title, Description: '', RecallDate: `${date}T00:00:00`, LastPublishDate: `${published}T00:00:00`,
  Products: [{ Name: title, Type: 'Thing', NumberOfUnits: '10' }], RemedyOptions: [{ Option: 'Refund' }], URL: `https://example.com/${id}`,
});

const answer = (body) => ({ body, statusCode: 200 });
const node = (name) => workflow.nodes.find((entry) => entry.name === name);
const targets = (name, output) => (workflow.connections[name].main[output] || []).map((link) => link.node);

const run = (name, { items = [], settings = {}, memory = {}, previous = {}, body }) => {
  const nodes = { 'Your settings': settings, ...previous };
  const $ = (node) => ({ first: () => ({ json: nodes[node] }) });
  const input = name === 'Match and tidy' ? [answer(body ?? JSON.stringify(items))] : items;
  const $input = { all: () => input.map((json) => ({ json })), first: () => ({ json: input[0] }) };
  return new Function('$', '$input', '$getWorkflowStaticData', code[name])($, $input, () => memory).map((item) => item.json);
};

test('keywords match the start of a word, not the middle', () => {
  const items = [recall(1, 'Toy car'), recall(2, 'Toys set'), recall(3, 'Storytoyland'), recall(4, 'Ladder')];
  assert.deepEqual(run('Match and tidy', { items, settings: { keywords: ' toy ' } }).map((row) => row.recallId), [1, 2]);
});

test('empty keywords return every recall', () => {
  assert.equal(run('Match and tidy', { items: [recall(1, 'A'), recall(2, 'B')], settings: { keywords: '' } }).length, 2);
});

test('symbols in a keyword are plain text', () => {
  assert.equal(run('Match and tidy', { items: [recall(1, 'A (b) c++')], settings: { keywords: 'c++, (b)' } })[0].matchedKeywords, 'c++, (b)');
});

test('an empty recall list gives no rows', () => {
  assert.deepEqual(run('Match and tidy', { items: [], settings: { keywords: '' } }), []);
});

test('sent recalls stay quiet until they are updated', () => {
  const memory = { sent: { 1: '2026-12-17', 2: '2026-12-01' } };
  const rows = run('Match and tidy', { items: [recall(1, 'A'), recall(2, 'B', '2026-12-01', '2026-12-20')], settings: {}, memory });
  assert.deepEqual(rows.map((row) => [row.recallId, row.status]), [[2, 'Updated']]);
});

test('message names old recalls as updates and caps its length', () => {
  const rows = run('Match and tidy', { items: [recall(99, 'Old <b>', '1999-04-15', '2026-12-24'), ...Array.from({ length: 20 }, (_, i) => recall(i + 1, `R${i}`))], settings: {} });
  const [message] = run('Write the message', { items: rows });
  assert.match(message.text, /^21 new or updated US product recalls/);
  assert.match(message.text, /Updated 2026-12-24, first issued 1999-04-15: Old &lt;b&gt;/);
  assert.match(message.text, /and 6 more/);
  assert.equal(message.sent.length, 21);
});

test('remembering adds to what was already remembered', () => {
  const memory = { sent: { 9: '2026-01-01' } };
  run('Remember what was sent', { memory, previous: { 'Write the message': { sent: [[1, '2026-12-17']] } } });
  assert.deepEqual(memory.sent, { 1: '2026-12-17', 9: '2026-01-01' });
});

const serviceError = { RecallID: 0, RecallDate: null, LastPublishDate: null, Products: [], Title: 'Error retrieving Recalls: An error occurred while reading' };

for (const [what, body, reason] of [
  ['its own error record', JSON.stringify([serviceError]), /Error retrieving Recalls/],
  ['an error record among recalls', JSON.stringify([recall(1, 'A'), serviceError]), /Error retrieving Recalls/],
  ['a maintenance page', '<html>Down for maintenance</html>', /did not send a recall list/],
  ['an empty answer', '', /did not send a recall list/],
  ['one object instead of a list', JSON.stringify(recall(1, 'A')), /did not send a recall list/],
  ['records in another shape', JSON.stringify([{ id: 1 }]), /no details/],
  ['nothing inside the list', '[null]', /no details/],
]) {
  test(`a success answer that holds ${what} is a failure`, () => {
    assert.throws(() => run('Match and tidy', { body, settings: { keywords: 'toy' } }), reason);
  });
}

test('both kinds of failure lead to the failure message and a failed run', () => {
  for (const name of ['Get US recalls', 'Match and tidy']) {
    assert.equal(node(name).onError, 'continueErrorOutput');
    assert.deepEqual(targets(name, 1), ['Channel set for alerts?']);
  }
  assert.deepEqual(targets('Channel set for alerts?', 0), ['Send failure message']);
  assert.deepEqual(targets('Channel set for alerts?', 1), ['Mark run as failed']);
  assert.deepEqual(targets('Send failure message', 0), ['Mark run as failed']);
});

test('any accepted reply from the chat tool counts, so a message is not sent three times', () => {
  for (const name of ['Send to channel', 'Send failure message']) {
    assert.equal(node(name).parameters.options.response.response.responseFormat, 'text');
  }
});

test('the setup note says that the first scheduled message repeats the list, and names the licence', () => {
  assert.match(node('Read me').parameters.content, /first Monday message repeats the last 30 days/);
  assert.match(node('Read me').parameters.content, /Licence: MIT/);
  assert.match(readFileSync(new URL('../LICENSE', import.meta.url), 'utf8'), /MIT License/);
});

test('the file holds no credentials or webhook address', () => {
  assert.ok(workflow.nodes.every((node) => !node.credentials));
  assert.doesNotMatch(JSON.stringify(workflow), /hooks\.slack\.com|api[_-]?key|token|localhost|kc-n8n/i);
});
