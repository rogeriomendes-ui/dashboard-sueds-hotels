// Executed only in a new, short-lived Vercel Sandbox. No portal/service credentials enter this process.
async function run() {
  const fs = require('node:fs/promises');
  const path = require('node:path');
  const { chromium } = require('playwright');
  const dir = '/vercel/deskhotel';
  const target = new URL('https://dash.chatbooking.com.br/reservas-hotel');
  const browser = await chromium.launch({headless:false, args:['--start-maximized']});
  const ctx = await browser.newContext({viewport:null, locale:'pt-BR', timezoneId:'America/Sao_Paulo', acceptDownloads:false});
  await ctx.route('**/*', route => {
    const r = route.request();
    if (r.isNavigationRequest() && !r.frame().parentFrame()) {
      const u = new URL(r.url());
      if (u.protocol !== 'https:' || !(u.hostname === 'chatbooking.com.br' || u.hostname.endsWith('.chatbooking.com.br'))) return route.abort();
    }
    return route.continue();
  });
  const page = await ctx.newPage();
  await page.goto(target.href, {waitUntil:'domcontentloaded', timeout:45000});
  if (new URL(page.url()).origin !== target.origin) throw Error('unexpected origin');
  await fs.writeFile(path.join(dir,'ready'),'ok',{mode:0o600});
  const delay = ms => new Promise(r => setTimeout(r,ms));
  for (;;) {
    await delay(250);
    try { await fs.unlink(path.join(dir,'verify')); } catch(e) { if(e.code==='ENOENT')continue; throw e; }
    let ready = false;
    try {
      const current = new URL(page.url());
      if (current.origin === target.origin && !/login|auth|verific|challenge/i.test(current.pathname)) {
        if (current.pathname !== target.pathname) await page.goto(target.href,{waitUntil:'domcontentloaded',timeout:15000});
        await page.locator('select.rh-input').first().waitFor({state:'visible',timeout:5000});
        const u = new URL(page.url());
        if (u.origin === target.origin && u.pathname === target.pathname) {
          const state = await ctx.storageState();
          const cookies = state.cookies.filter(c=>['chatbooking.com.br',target.hostname].includes(c.domain.replace(/^\./,'')));
          const origins = state.origins.filter(o=>o.origin === target.origin);
          if(cookies.length || origins.some(o=>o.localStorage?.length)) {
            await fs.writeFile(path.join(dir,'state.new'),JSON.stringify({source:'deskhotel',state:{cookies,origins}}),{mode:0o600});
            await fs.rename(path.join(dir,'state.new'),path.join(dir,'state'));
            ready = true;
          }
        }
      }
    } catch { /* No page data, inputs, or browser errors go to logs. */ }
    await fs.writeFile(path.join(dir,'checked'),ready?'ready':'login',{mode:0o600});
  }
}
const worker = '(' + run.toString() + ')().catch(()=>process.exit(1));';
const deps = 'set -eu; apt-get -qq update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends libnspr4 libnss3 libasound2t64';
const install = 'set -eu; umask 077; cd /vercel/deskhotel; npm install --no-audit --no-fund --ignore-scripts --save-exact playwright@1.63.0; ./node_modules/.bin/playwright install chromium --no-shell';
const boot = `set -eu
umask 077
cd /vercel/deskhotel
Xvfb :71 -screen 0 1280x800x24 -nolisten tcp >/dev/null 2>&1 &
for i in $(seq 1 40); do test -S /tmp/.X11-unix/X71 && break; sleep .25; done
screen-relay up -d --display :71 --desktop none --bind 0.0.0.0 --port 8080 --public "$1" > viewer.private 2>&1
exec env DISPLAY=:71 node browser.cjs >/dev/null 2>&1`;
module.exports = {worker, deps, install, boot};
