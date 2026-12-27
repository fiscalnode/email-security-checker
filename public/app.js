'use strict';
let lookup = resolver();
const select = id => document.getElementById(id);
const form = document.querySelector('form');
const input = select('domain');
const button = form.querySelector('button');
const retry = select('retry');
const results = select('results');
const records = select('records');
let current;
let reportChecks = [];
let snapshot;
let blocks;
const technical = select('include-technical');
const manual = select('manual-copy');
const feedback = select('copy-status');

function resetCopy() {
  feedback.textContent = '';
  manual.hidden = true;
  manual.value = '';
}

function clearReport() {
  snapshot = blocks = null;
  reportChecks = [];
  technical.checked = false;
  select('report-tools').hidden = true;
  select('print-report-body').replaceChildren();
  resetCopy();
}

function refreshReport() {
  resetCopy();
  if (!snapshot) return;
  blocks = reports.sections(snapshot,technical.checked);
  reports.render(select('print-report-body'),blocks);
  select('report-tools').hidden = false;
}

technical.addEventListener('change',refreshReport);
select('print-report').onclick = () => { if (snapshot) window.print(); };
select('copy-report').onclick = async () => {
  if (!snapshot) return;
  resetCopy();
  const source = blocks;
  const text = reports.text(source);
  try {
    await navigator.clipboard.writeText(text);
    if (source === blocks) feedback.textContent = 'Report copied.';
  } catch {
    if (source !== blocks) return;
    feedback.textContent = 'Automatic copying is unavailable. Use Copy on the selected text below.';
    manual.value = text;
    manual.hidden = false;
    manual.focus();
    manual.select();
  }
};

function line(parent, tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  parent.append(node);
  return node;
}

function show(title, checkResult, answer) {
  const {state, details} = checkResult;
  const card = line(records, 'article', '');
  const header = line(card, 'h3', title);
  const badge = line(header, 'span', state);
  badge.className = state.replace(' ', '-');
  for (const [label, key] of reports.fields) {
    const paragraph = line(card, 'p', '');
    line(paragraph,'b',label + '  ');
    paragraph.append(checkResult[key]);
  }
  const value = details ?? answer.records.map(row => row.raw).join('\n');
  const raw = value.length > 8192 ? value.slice(0,8192) + '… [shortened]' : value;
  reportChecks.push({title,...checkResult,raw});
  if (raw) {
    const section = line(card, 'details', '');
    const summary = line(section, 'summary', 'Technical details');
    summary.setAttribute('aria-label','Technical details for ' + title);
    const content = line(section, 'pre', raw);
    content.tabIndex = 0;
    content.setAttribute('role','region');
    content.setAttribute('aria-label',title + ' records');
  }
}

function showAssessment(report) {
  const panel = select('assessment');
  panel.hidden = false;
  panel.dataset.rating = report.state;
  const rating = line(panel,'span','Overall assessment · ' + report.state);
  rating.className = report.state;
  line(panel,'h3',report.title);
  line(panel,'p',report.reason);
  if (report.priorities.length) {
    line(panel,'h4','What to do next');
    const list = line(panel,'ol','');
    for (const {title,next} of report.priorities) {
      const item = line(list,'li','');
      line(item,'b',title + '. ');
      item.append(next);
    }
  }
  if (report.pending.length) {
    line(panel,'p','Still to confirm — ' + report.pending.join(', ') +
      '. These checks didn’t count against you. See the details below for how to confirm them.');
  }
  if (report.delivery) line(panel,'p','Separate delivery issue — ' + report.delivery);
  line(panel,'small',reports.limit);
  if (report.state === 'problem' || report.state === 'improve' || report.delivery) {
    const contact = line(panel,'a','Ask FiscalNode about a review or a fix ↗');
    contact.href = 'https://fiscalnode.co.uk/contact';
    line(panel,'small','Your domain and results aren’t shared with this link.');
  }
}

function showPolicy(policy) {
  show('Domain-based Message Authentication, Reporting and Conformance (DMARC)', policy);
}

async function check(domain, selector) {
  clearReport();
  let assessment, reportStatus;
  current = [domain, selector];
  results.hidden = false;
  retry.hidden = true;
  button.disabled = true;
  select('heading').textContent = domain;
  const status = select('status');
  status.textContent = 'Looking up public records…';
  records.replaceChildren();
  select('assessment').replaceChildren();
  select('assessment').hidden = true;
  results.focus();
  try {
    const answers = await Promise.all(['MX','TXT'].map(type => lookup(domain, type)));
    if (answers.every(answer => answer.state === 'missing')) {
      status.textContent = 'This domain doesn’t exist. Check the spelling. A parent policy may still cover mail claiming to come from it.';
      const policy = await policyCheck.dmarc(domain, lookup, false);
      showPolicy(policy);
      retry.hidden = !policy.retry;
    } else if (answers.some(answer => answer.state === 'missing') || answers.every(answer => answer.state === 'unknown')) {
      status.textContent = "We couldn't check this. The lookups didn’t confirm whether this domain exists.";
      retry.hidden = false;
    } else {
      const [incoming, outgoing, signed, policy] = await Promise.all([
        mailChecks.mx(domain, answers[0], lookup), mailChecks.spf(domain, answers[1], lookup),
        signing.dkim(domain, lookup, selector),
        policyCheck.dmarc(domain, lookup)
      ]);
      assessment = assess({policy, outgoing, signed, incoming});
      reportStatus = 'Can someone easily pretend to be us?';
      status.textContent = reportStatus;
      const announcement = line(status,'span',' Overall assessment — ' + assessment.state + '. ' + assessment.title);
      announcement.className = 'screen-reader';
      showAssessment(assessment);
      line(records,'h3','Individual checks');
      showPolicy(policy);
      show('Mail exchange (MX)', incoming, answers[0]);
      show('Sender Policy Framework (SPF)', outgoing, answers[1]);
      show('DomainKeys Identified Mail (DKIM)', signed);
      retry.hidden = !(incoming.retry || outgoing.retry || signed.retry || policy.retry);
    }
    const time = Math.min(...answers.map(answer => answer.time));
    if (reportChecks.length) {
      snapshot = {domain,time,status:reportStatus ?? status.textContent,assessment,checks:reportChecks};
      refreshReport();
    }
    line(records, 'small', 'Checked ' + new Date(time).toLocaleString('en-GB') +
      ' local time. DNS changes can take time to appear. Reload for a fresh lookup.');
  } catch {
    status.textContent = "We couldn't check this. Try again in a moment.";
    retry.hidden = false;
  } finally {
    button.disabled = false;
  }
}
form.addEventListener('submit', event => {
  event.preventDefault();
  select('error').textContent = '';
  const value = input.value;
  input.value = '';
  try {
    const domain = domainOf(value);
    input.value = domain;
    const selector = signing.selectorOf(select('selector').value,domain);
    check(domain,selector);
  } catch (error) {
    clearReport();
    results.hidden = true;
    select('error').textContent = error.message;
    if (input.value) {
      select('selector').closest('details').open = true;
      select('selector').focus();
    } else input.focus();
  }
});
retry.onclick = () => { lookup = resolver(); check(...current); };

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
