const test = require('node:test');
const assert = require('node:assert/strict');
const {assess} = require('../public/assessment.js');
const {spf} = require('../public/checks.js');
const {dmarc} = require('../public/dmarc.js');
const good = {state:'good'};
const unknown = {state:'unknown'};
const issue = {state:'problem',next:'Check records.'};
const baseline = {policy:{...good,effective:'reject'},incoming:good,outgoing:good,signed:good};
const score = overrides => assess({...baseline,...overrides});
const rows = value => ({state:'found',records:[{value,raw:value}]});

test('effective DMARC sets the baseline, including test mode and missing policies', async () => {
  for (const [rule,expected] of [['reject','good'],['quarantine','good'],['none','improve'],
    ['reject; t=y','good'],['quarantine; t=y','improve'],['invalid','problem']]) {
    const policy = await dmarc('example.com',async () => rows('v=DMARC1; p='+rule));
    const result = score({policy});
    assert.equal(result.state,expected,rule);
    if (rule === 'reject; t=y') assert.match(result.reason,/suspicious/);
  }
  const absent = await dmarc('example.com',async () => ({state:'empty',records:[]}));
  assert.equal(score({policy:absent}).state,'improve');
  assert.match(score({policy:absent}).reason,/no policy/);
});
test('broad sender permissions take precedence over enforcement or an unknown policy', async () => {
  for (const rule of ['+all','ip4:0.0.0.0/0 -all','include:a.example -all']) {
    const outgoing = await spf('example.com',rows('v=spf1 '+rule),async () => rows('v=spf1 +all'));
    for (const policy of [baseline.policy,unknown]) {
      const result = score({outgoing,policy});
      assert.equal(result.state,'problem');
      assert.match(result.priorities[0].title,/Restrict/);
    }
  }
});
test('unknown and inapplicable supporting results never penalise the rating', () => {
  for (const policy of [baseline.policy,{state:'improve',effective:'none'},issue,unknown]) {
    for (const check of ['outgoing','signed','incoming']) {
      for (const state of ['unknown','not applicable']) {
        const result = score({policy,[check]:{state}});
        assert.equal(result.state,score({policy}).state);
        assert.equal(result.pending.length,Number(state==='unknown')+Number(policy===unknown));
      }
    }
  }
  assert.equal(score({policy:unknown}).state,'unknown');
  assert.equal(score({signed:{...good,retry:true}}).pending.length,1);
});
test('explicit non-senders get relevant maintenance advice', async () => {
  const outgoing = await spf('example.com',rows('v=spf1 -all'));
  const report = score({outgoing,signed:unknown,incoming:{state:'not applicable'}});
  assert.equal(report.state,'good');
  assert.match(report.priorities[0].title,/sends no mail/);
  assert.doesNotMatch(report.priorities[0].next,/recent messages/);
});
test('delivery issues are listed separately, regardless of sending policy', () => {
  const report = score({incoming:issue});
  assert.equal(report.state,'good');
  assert.equal(report.delivery,issue.next);
  assert.equal(score({incoming:{state:'not applicable'}}).delivery,null);
});
test('confirmed issues precede policy changes and no activity is inferred from a key', () => {
  const report = score({signed:issue,outgoing:issue,policy:{state:'improve',effective:'none',next:'Review reports.'}});
  assert.deepEqual(report.priorities.map(item => item.next),[issue.next,issue.next,'Review reports.']);
  assert.equal(score({signed:issue}).state,'improve');
  assert.equal(score({outgoing:issue}).state,'improve');
  assert.equal(score({policy:issue,signed:issue}).state,'problem');
  assert.equal(score({policy:unknown,signed:unknown,outgoing:unknown,incoming:unknown}).priorities.length,0);
});
