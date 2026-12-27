'use strict';

// Ordinal impersonation rating, not a probability. First matching rule wins.
// A broad SPF pass can satisfy DMARC even if the domain requests rejection.
// Otherwise DMARC determines the baseline. SPF/DKIM findings only qualify
// enforcement for review, since DNS cannot tell which services sign live mail.
// MX affects delivery only. Unknown and inapplicable findings cost no points.
function assess({policy, outgoing, signed, incoming}) {
  const checks = [
    ['Visible sender policy',policy],
    ['Approved senders',outgoing],
    ['Signing keys',signed],
    ['Incoming mail',incoming]
  ];
  const pending = checks.filter(([,check]) => check.state === 'unknown' || check.retry)
    .map(([name]) => name);
  const needsWork = check => ['problem','improve'].includes(check.state);
  const enforced = ['quarantine','reject'].includes(policy.effective);
  const action = policy.effective === 'reject' ? 'reject it' : 'treat it as suspicious';
  const explanation = enforced
    ? 'When mail using your domain fails authentication, you ask recipients to ' + action + '. Recipients decide how to handle it.'
    : policy.effective === 'none'
      ? 'Your current policy asks for monitoring only. It doesn’t ask recipients to block mail that fails authentication.'
      : policy.absent
        ? 'We found no policy asking recipients to act when a message using your domain fails authentication.'
        : 'We couldn’t confirm how recipients are asked to handle mail that fails authentication.';

  let rating;
  if (outgoing.broadAccess) {
    rating = ['problem','Outsiders may pass your sender check',
      'An outsider could use your domain in both the visible address and the return address. Your sender rule may let that mail pass authentication. ' + explanation];
  } else if (policy.state === 'problem') {
    rating = ['problem','Your sender policy needs attention',
      'We found a policy configuration problem. ' + explanation];
  } else if (policy.absent || policy.effective === 'none') {
    rating = ['improve','Fake mail may be harder to spot',explanation];
  } else if (!enforced) {
    rating = ['unknown','We can’t tell yet',explanation];
  } else if (needsWork(outgoing) || needsWork(signed)) {
    rating = ['improve','Your policy is active, with settings to review',
      explanation + ' The sender or signing settings below need checking with your provider.'];
  } else {
    rating = ['good','Your policy helps limit impersonation',explanation];
  }

  // Fix open authorisation and broken policies first. Review actual senders
  // and signing before tightening a monitoring policy. Delivery is separate.
  const priorities = [
    [outgoing.broadAccess, 'Restrict who can pass the sender check', outgoing],
    [policy.state === 'problem', 'Resolve conflicting or invalid policy settings', policy],
    [!outgoing.broadAccess && needsWork(outgoing), 'Review the list of approved senders', outgoing],
    [needsWork(signed), 'Check which signing keys are still used', signed],
    [policy.state === 'improve', 'Plan your policy with your provider', policy]
  ].filter(([include]) => include).map(([,title,check]) => ({title,next:check.next}));
  if (!priorities.length && enforced && outgoing.declaresNoSenders) priorities.push({
    title:'Confirm this domain sends no mail',
    next:'If that is intentional, keep the rule. Review it before using this domain for email.'
  });
  if (!priorities.length && enforced) priorities.push({
    title:'Check your genuine mail',
    next:'Review recent messages from each sending service with your provider to confirm they pass authentication.'
  });
  const [state,title,reason] = rating;
  return {state,title,reason,pending,priorities,delivery:needsWork(incoming) ? incoming.next : null};
}

if (typeof module !== 'undefined') module.exports = {assess};
