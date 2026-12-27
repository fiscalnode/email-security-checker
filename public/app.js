'use strict';
const lookup = resolver();
const select = id => document.getElementById(id);
const form = document.querySelector('form');
const input = select('domain');
const button = form.querySelector('button');
const retry = select('retry');
const results = select('results');
const records = select('records');
let current;

function line(parent, tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  parent.append(node);
  return node;
}

async function check(domain) {
  current = domain;
  results.hidden = false;
  retry.hidden = true;
  button.disabled = true;
  select('heading').textContent = domain;
  select('status').textContent = 'Looking up public records…';
  records.replaceChildren();
  results.focus();
  const answers = await Promise.all(['MX','TXT'].map(type => lookup(domain, type)));
  const missing = answers.some(answer => answer.state === 'missing');
  const conflict = missing && answers.some(answer => ['found','empty'].includes(answer.state));
  const failed = conflict || answers.some(answer => answer.state === 'unknown');
  select('status').textContent = failed ? "We couldn't check this. Try again in a moment."
    : missing ? 'This domain doesn’t exist. Check the spelling and try again.'
    : 'These records alone can’t tell us whether someone can impersonate your business.';
  if (!missing) answers.forEach(({state, records: rows, time}, index) => {
    const name = index ? 'Text records (TXT)' : 'Mail exchange records (MX)';
    const description = state === 'unknown' ? "We couldn't check this"
      : state === 'empty' ? 'None found' : rows.length + ' found';
    line(records, 'h3', name + ' — ' + description);
    if (rows.length) {
      const details = line(records, 'details', '');
      line(details, 'summary', 'Technical details');
      const raw = rows.map(row => row.raw).join('\n');
      line(details, 'pre', raw.length > 4096 ? raw.slice(0,4096) + '… [shortened]' : raw);
    }
    line(records, 'small', new Date(time).toLocaleString('en-GB'));
  });
  line(records, 'p', 'DNS changes can take time to appear. Reload the page for a fresh lookup.');
  retry.hidden = !failed;
  button.disabled = false;
}

form.addEventListener('submit', event => {
  event.preventDefault();
  select('error').textContent = '';
  const value = input.value;
  input.value = '';
  try {
    const domain = domainOf(value);
    input.value = domain;
    check(domain);
  } catch (error) {
    results.hidden = true;
    select('error').textContent = error.message;
    input.focus();
  }
});
retry.onclick = () => check(current);

input.addEventListener('paste', event => {
  const text = event.clipboardData?.getData('text');
  if (!text?.includes('@')) return;
  event.preventDefault();
  select('error').textContent = '';
  input.value = '';
  try {
    input.value = domainOf(text);
  } catch (error) {
    select('error').textContent = error.message;
  }
});
