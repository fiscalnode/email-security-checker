'use strict';

// Both export formats use the same snapshot. No fresh lookups or storage.
const reports = (() => {
  const limit = 'This assessment covers use of your exact domain. It can’t detect lookalike domains or compromised accounts.';
  const fields = [['What we found','found'],['Why it matters','why'],['Next step','next']];
  const title = 'FiscalNode · Email security report';

  function sections({domain,time,status,assessment,checks},technical = false) {
    const blocks = [{
      kind:'intro',heading:title,lines:[domain,'Checked ' + new Date(time).toISOString().replace('T',' ').slice(0,19) + ' UTC',
        'Domain Name System (DNS) changes can take time to appear.']
    }];
    if (assessment) {
      const {state,reason,title,pending,delivery,priorities} = assessment;
      blocks.push({kind:'summary',heading:status,lines:['Overall assessment · ' + state,title,reason]});
      if (priorities.length) blocks.push({heading:'What to do next',
        lines:priorities.map(({title,next},i) => (i+1) + '. ' + title + '. ' + next)});
      if (pending.length) blocks.push({heading:'Still to confirm',
        lines:[pending.join(', ') + '. Unconfirmed checks didn’t count against you.']});
      if (delivery) blocks.push({heading:'Separate delivery issue',lines:[delivery]});
    } else {
      blocks.push({heading:'No overall rating',lines:[status]});
    }
    if (assessment) blocks.push({kind:'overview',heading:'Checks at a glance',
      lines:checks.map(check => check.title + ' · ' + check.state)});
    if (checks.some(check => check.retry)) blocks.push({heading:'Incomplete lookups',
      lines:['Some lookups failed. Retry the check before making changes.']});
    blocks.push({heading:'Scope',lines:[limit,'Public records alone cannot confirm delivery or signing of individual messages.',
      'For help with your settings, visit https://fiscalnode.co.uk/contact?product=email-checker#enquiry']});
    blocks.push({kind:'chapter',heading:'Individual checks · ' + domain,lines:[]});
    for (const check of checks) {
      blocks.push({kind:'check',heading:check.title + ' · ' + check.state,
        lines:fields.map(([label,key]) => label + ' — ' + check[key].replace('try it above.', 'enter it in the checker.'))});
    }
    if (technical) {
      if (checks.some(check => check.raw)) blocks.push({kind:'chapter',heading:'Technical details · ' + domain,lines:[]});
      for (const check of checks.filter(item => item.raw)) {
        blocks.push({kind:'technical',heading:check.title,lines:[check.raw]});
      }
    }
    return blocks;
  }

  function text(blocks) {
    return blocks.map(block => [block.heading,...block.lines].join('\n')).join('\n\n');
  }

  function render(paper,blocks) {
    paper.replaceChildren();
    for (const {kind,heading,lines} of blocks) {
      const section = document.createElement('section');
      section.className = kind || 'note';
      const label = document.createElement(kind === 'intro' ? 'h1' : 'h2');
      label.textContent = heading;
      section.append(label);
      for (const line of lines) {
        const p = document.createElement(kind === 'technical' ? 'pre' : 'p');
        p.textContent = line;
        section.append(p);
      }
      paper.append(section);
    }
  }
  return {sections,text,render,fields,limit};
})();
if (typeof module !== 'undefined') module.exports = reports;
