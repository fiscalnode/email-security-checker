'use strict';
// Offline browser acceptance test. All requests, including DNS, are intercepted.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname,'..');
const local = path.join(root,'.local');
const modules = path.join(local,'preview','node_modules');
const temp = path.join(local,'temp');
fs.mkdirSync(temp,{recursive:true});
Object.assign(process.env,{TEMP:temp,TMP:temp,TMPDIR:temp,PLAYWRIGHT_BROWSERS_PATH:path.join(local,'browsers')});
const {chromium} = require(path.join(modules,'playwright-core'));
const site = path.join(root,'public');
const headers = Object.fromEntries(fs.readFileSync(path.join(site,'_headers'),'utf8').trim().split(/\r?\n/).slice(1)
  .map(line => line.trim().split(/: (.*)/).slice(0,2)));
const origin = 'https://checker.example';
const expected = new Set(fs.readdirSync(site).filter(file => file !== '_headers'));

async function run() {
  const channel = process.argv[2] || 'msedge';
  const browser = await chromium.launch(channel === 'chromium' ? {executablePath: process.env.CHROMIUM_EXECUTABLE || '/usr/bin/chromium',args:['--no-sandbox']} : {channel});
  try {
    console.log(channel,browser.version());
    const page = await browser.newPage({viewport:{width:1280,height:900}});
    page.setDefaultTimeout(6000);
    const errors = [], requests = [], issues = [];
    page.on('pageerror',e => errors.push(e.message));
    page.on('console',msg => { if (/Content Security Policy/i.test(msg.text())) errors.push(msg.text()); });
    await page.addInitScript({path:path.join(modules,'axe-core','axe.min.js')});
    await page.addInitScript(() => {
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async text => {
        if (window.denied) throw Error();
        window.copied = text;
      }}});
    });
    let offline = false;
    await page.route('**/*',async route => {
      const req = route.request();
      const url = new URL(req.url());
      const file = url.pathname.slice(1) || 'index.html';
      if (url.origin === origin && expected.has(file) && !url.search) {
        return route.fulfill({path:path.join(site,file),headers});
      }
      if (url.origin !== 'https://cloudflare-dns.com' || url.pathname !== '/dns-query') {
        errors.push('Unexpected request: '+url.origin);
        return route.abort();
      }
      const name = url.searchParams.get('name');
      const type = {MX:15,TXT:16}[url.searchParams.get('type')];
      requests.push(name);
      if (!type || req.method() !== 'GET' || req.headers().referer || req.headers().cookie ||
          req.headers().accept !== 'application/dns-json') errors.push('Unexpected request metadata');
      const data = type === 15 ? '0 .' : name.startsWith('_dmarc.') ? 'v=DMARC1; p=none; rua=mailto:reports@example.com'
        : name.includes('._domainkey.') ? '<img src=x> <script>untrusted</script>' : 'v=spf1 -all';
      return route.fulfill({headers:{'Access-Control-Allow-Origin':'*'},json:{
        Question:[{name,type}],TC:false,Status:offline?2:0,Answer:offline?[]:[{name,type,data}]
      }});
    });
    async function audit(label) {
      const result = await page.evaluate(async () => {
        const {violations,incomplete} = await axe.run(document,{runOnly:{type:'tag',
          values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}});
        return {violations:violations.map(v => [v.id,v.nodes.map(n => n.target)]),manual:incomplete.map(v => v.id)};
      });
      console.log(label,JSON.stringify(result));
      issues.push(...result.violations);
    }
    await page.goto(origin);
    await page.evaluate(()=>document.fonts.ready);
    assert.deepEqual(await page.evaluate(()=>Array.from(document.fonts).map(font=>[font.family,font.weight,font.status]).sort()),
      [['Poppins','500','loaded'],['Poppins','700','loaded']]);
    await audit('Start');
    await page.locator('.custom summary').press('Enter');
    await page.fill('#selector','invalid@selector');
    await page.fill('#domain','example.com');
    await page.press('#selector','Enter');
    assert.ok(await page.locator('#selector:focus').count());
    assert.ok(await page.innerText('#error'));
    assert.equal(requests.length,0);
    await page.goto(origin+'/index.html');
    await page.goto(origin+'/');
    // Explicitly test both the white checker card and dark copy contrast.
    const ratios = await page.evaluate(() => {
      function luminance(rgb) {
        const channels = rgb.map(n => n/255).map(n => n<=0.04045 ? n/12.92 : ((n+0.055)/1.055)**2.4);
        return channels[0]*0.2126 + channels[1]*0.7152 + channels[2]*0.0722;
      }
      const lum = style => luminance(style.match(/\d+/g).slice(0,3).map(Number));
      const contrast = (a,b) => (Math.max(a,b)+0.05)/(Math.min(a,b)+0.05);
      const color = el => lum(getComputedStyle(el).color);
      const heroBg = lum(getComputedStyle(document.querySelector('.hero')).backgroundColor);
      const cardBg = lum(getComputedStyle(document.querySelector('.checker-card')).backgroundColor);
      const headline = [...document.querySelectorAll('.hero-copy strong,.hero-copy h1,.hero-copy em,.hero-copy p,.hero-byline')];
      const card = [...document.querySelectorAll('.checker-card h2,form label,form summary,form small,form a,#error')];
      const border=lum(getComputedStyle(document.querySelector('.box')).borderTopColor);
      return {hero:Math.min(...headline.map(el => contrast(heroBg,color(el)))),
        card:Math.min(...card.map(el => contrast(cardBg,color(el)))),input:contrast(cardBg,border)};
    });
    console.log('Minimum hero contrast',ratios);
    assert.ok(ratios.hero>=4.5 && ratios.card>=4.5 && ratios.input>=3);
    for (let i=0;i<5 && !(await page.locator('#domain:focus').count());i++) await page.keyboard.press('Tab');
    assert.ok(await page.locator('#domain:focus-visible').count());
    await page.keyboard.type('invalid');
    await page.keyboard.press('Enter');
    assert.ok(await page.innerText('#error'));
    assert.equal(requests.length,0);
    await page.keyboard.type('first.last#tag@example.com');
    await page.keyboard.press('Enter');
    await page.waitForSelector('#copy-report');
    assert.equal(await page.innerText('#heading'),'example.com');
    assert.ok(await page.locator('#results:focus').count());
    await audit('Results');
    await page.keyboard.press('Tab');
    if (await page.locator('#assessment a:focus').count()) await page.keyboard.press('Tab');
    assert.ok(await page.locator('#copy-report:focus-visible').count());
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(()=>window.copied.split('Overall assessment').length),2);
    assert.doesNotMatch(await page.evaluate(()=>window.copied),/first\.last|reports@|<script>/);
    await page.evaluate(()=>window.denied=true);
    await page.check('#include-technical');
    await page.click('#copy-report');
    assert.match(await page.inputValue('#manual-copy'),/<script>/);
    assert.equal(await page.locator('#results img,#print-report-body img').count(),0);
    await page.locator('article summary').last().press('Enter');
    await page.keyboard.press('Tab');
    assert.ok(await page.locator('article pre:focus-visible').count());
    for (const width of [320,375,768,1024,1440]) {
      await page.setViewportSize({width,height:760});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
      if (width<=768) {
        for (const selector of ['.checks','.options']) {
          const cards = await page.locator(selector+' > div').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect()));
          assert.ok(cards[1].top >= cards[0].bottom,selector+' should stack on small screens');
        }
      }
      for (const selector of ['header .brand','header .contact','footer .footer-brand']) {
        assert.ok(await page.locator(selector).isVisible(),selector+' should stay visible');
      }
      assert.ok(await page.locator('header .brand-logo').evaluate(el=>el.getBoundingClientRect().width)>=140);
      if (width===320) await audit('Mobile expanded');
    }
    await page.locator('#domain').evaluate(el=>{
      const clipboardData=new DataTransfer();
      clipboardData.setData('text/plain','first.last/tag@example.org');
      el.dispatchEvent(new ClipboardEvent('paste',{clipboardData,bubbles:true,cancelable:true}));
    });
    assert.equal(await page.inputValue('#domain'),'example.org');
    offline = true;
    await page.press('#domain','Enter');
    await page.waitForSelector('#retry');
    assert.ok(await page.isHidden('#report-tools'));
    await audit('Lookup failure');
    offline = false;
    await page.press('#retry','Enter');
    await page.waitForSelector('#copy-report');
    assert.equal(await page.innerText('#heading'),'example.org');
    assert.ok(requests.length>0 && requests.every(n=>/(^|\.)example\.(com|org)$/.test(n)));
    assert.equal(page.url(),origin+'/');
    assert.deepEqual(await page.evaluate(()=>[localStorage.length,sessionStorage.length,document.cookie]),[0,0,'']);
    assert.equal(await page.getAttribute('#assessment a','href'),'#help');
    const enquiry = 'https://fiscalnode.co.uk/contact?product=email-checker#enquiry';
    assert.equal(await page.getAttribute('#help .notice a','href'),enquiry);
    assert.equal(await page.locator('a[href^="mailto:"]').count(),0);
    for (const selector of ['header .contact','#help .quote','footer a[href*="/contact"]']) {
      for(const link of await page.locator(selector).all()) assert.equal(await link.getAttribute('href'),enquiry);
    }
    for (const selector of ['header .brand','footer .footer-brand']) {
      assert.equal(await page.getAttribute(selector,'href'),'https://fiscalnode.co.uk/');
    }
    const routes = await page.locator('#help a').evaluateAll(links=>links.map(link=>link.href));
    assert.doesNotMatch(decodeURIComponent(routes.join(' ')),/first\.last|example\.(com|org)|reports@/);
    await page.click('#assessment a');
    assert.equal(page.url(),origin+'/#help');
    await page.locator('.questions summary').first().press('Enter');
    await audit('Help and FAQ');
    // Intercept the fixed destination instead of sending a live contact request.
    await page.route('https://fiscalnode.co.uk/contact?product=email-checker', route =>
      route.fulfill({body:'<h1>Mock central contact destination</h1>',contentType:'text/html'}));
    await page.click('#help .quote');
    assert.equal(page.url(),enquiry);
    assert.deepEqual(errors,[]);
    assert.deepEqual(issues,[]);
    console.log('Stage 6 browser checks passed');
  } finally {await browser.close();}
}
run().catch(error=>{ console.error(error); process.exitCode=1; });
