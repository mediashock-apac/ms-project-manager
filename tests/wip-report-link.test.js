// wip-report-link -- a Closing reports project on WIP Meeting gets "+ Report link"; a pasted link shows as a clickable link that opens the report, and can be changed or removed. Browser test against index.html with Firebase stubbed (see tests/README.md).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const STUBS = require('./fbstub.js');
const REPO = path.resolve(__dirname, '..');
const OUT = process.cwd();

const results = [];
function check(name, ok, extra) { results.push((ok ? 'PASS ' : 'FAIL ') + name + (extra ? '  [' + extra + ']' : '')); }

function seed(asUser) {
  const now = new Date().toISOString();
  const P = (o) => Object.assign({ departmentChosen: true, lastSeen: now, photoURL: null, toursSeen: ["page:projects","page:wip","cl-2026-11-23d","cl-2026-11-04a","cl-2026-10-07l","cl-2026-10-06w","cl-2026-10-06v","cl-2026-10-06u","cl-2026-10-06t","cl-2026-10-06s","cl-2026-10-06r","cl-2026-10-06q","cl-2026-10-06p","cl-2026-10-06o","cl-2026-10-06n","cl-2026-10-06m","cl-2026-10-06l","cl-2026-10-06k","cl-2026-10-06j","cl-2026-10-06i","cl-2026-10-06h","cl-2026-10-06g","cl-2026-10-06f","cl-2026-10-06e","cl-2026-10-06d","cl-2026-10-06c","cl-2026-10-06b","cl-2026-10-06a","cl-2026-10-05z","cl-2026-10-05y","cl-2026-10-05x","cl-2026-10-05w","cl-2026-10-05v","cl-2026-10-05u","cl-2026-10-05t","cl-2026-10-05s","cl-2026-10-05r","cl-2026-10-05q","cl-2026-10-05p","cl-2026-10-05o","cl-2026-10-05n","cl-2026-10-05m","cl-2026-10-05l","cl-2026-10-05k","cl-2026-10-05j","cl-2026-10-05i","cl-2026-10-05h","cl-2026-10-05g","cl-2026-10-05f","cl-2026-10-05e","cl-2026-10-05d","cl-2026-10-05c","cl-2026-10-05b","cl-2026-10-05a","cl-2026-10-02","cl-2026-10-01","cl-2026-09-30","cl-2026-09-29","welcome","tours-intro"], updatesSeen: 'zzzz' }, o);
  const T = (o) => Object.assign({ priority: 'Medium', startDate: '2026-11-01', deadline: '2026-12-30', assignee: 'Deane Cheng', createdBy: 'Deane Cheng', checklist: [], comments: [], timeEntries: [], createdAt: '2026-09-01T00:00:00Z' }, o);
  const users = {
    deane: { uid: 'u1', displayName: 'Deane Cheng', email: 'deane@mediashock.com.sg' },
    zenon: { uid: 'u4', displayName: 'Zenon Kwok Ze Yong', email: 'zenon@mediashock.com.sg' }
  };
  window.__fb = {
    seq: 1, writes: [],
    auth: { currentUser: Object.assign({ photoURL: null, metadata: { creationTime: '2025-01-01T00:00:00Z' } }, users[asUser || 'deane']) },
    data: {
      people: {
        u1: P({ name: 'Deane Cheng', email: 'deane@mediashock.com.sg', departments: ['production'], favoriteChats: ['Dup Project'] }),
        u4: P({ name: 'Zenon Kwok Ze Yong', email: 'zenon@mediashock.com.sg', departments: ['copy'] })
      },
      tasks: {
        t1: T({ name: 'Edit', project: 'Done Job', status: 'Done', completedAt: '2026-11-17T03:00:00Z' }),
        t2: T({ name: 'Deliver', project: 'Done Job', status: 'Done', completedAt: '2026-11-17T04:00:00Z' }),
        t3: T({ name: 'Wrap', project: 'Already Listed', status: 'Done', completedAt: '2026-11-17T03:00:00Z' }),
        t4: T({ name: 'Storyboard', project: 'Cancel Job', status: 'In Progress' }),
        t5: T({ name: 'Shoot', project: 'Live Job', status: 'In Progress' })
      },
      archivedTasks: {},
      projects: {
        p1: { name: 'Already Listed', wipCategory: 'closing', wipOwner: 'Deane Cheng' }
      },
      activity: {}, notifications: {}, suggestions: {}, notificationDedup: {}
    }
  };
  try { localStorage.setItem('flowboard_dept_prompted', '1'); localStorage.setItem('flowboard_teamspace', 'all'); } catch (e) {}
}

async function newPage(browser, when, asUser) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/favicon|manifest|sw\.js|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.clock.install({ time: new Date(when) });
  await page.addInitScript(seed, asUser);
  await page.route('https://www.gstatic.com/firebasejs/**', r => {
    const u = r.request().url();
    const key = /firebase-app/.test(u) ? 'app' : /firebase-auth/.test(u) ? 'auth' : /firebase-storage/.test(u) ? 'storage' : 'firestore';
    r.fulfill({ status: 200, contentType: 'text/javascript', body: STUBS[key] });
  });
  await page.route('http://pm.test/**', r => {
    let p = new URL(r.request().url()).pathname;
    if (p === '/') p = '/index.html';
    const f = path.join(REPO, decodeURIComponent(p));
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    const ct = f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : f.endsWith('.json') ? 'application/json' : 'text/plain';
    r.fulfill({ status: 200, contentType: ct, body: fs.readFileSync(f) });
  });
  await page.goto('http://pm.test/');
  await page.waitForSelector('#app:not(.hidden)', { timeout: 15000 });
  await page.waitForTimeout(1200);
  return { page, ctx, errors };
}

async function skipTours(page) {
  for (let i = 0; i < 6; i++) {
    const b = await page.$('[data-tour-skip]');
    if (!b) break;
    await b.click().catch(() => {});
    await page.waitForTimeout(250);
  }
}


const urlOf = (page) => page.evaluate(() => { const p = Object.values(window.__fb.data.projects).find(x => x.name === 'Already Listed'); return p ? (p.closingReportUrl || null) : undefined; });
const sel = '#wip-projects [data-wip-act="edit-report"][data-project="Already Listed"]';

(async () => {
  const browser = await chromium.launch();
  const { page, ctx, errors } = await newPage(browser, '2026-11-18T11:00:00');
  await skipTours(page);
  await page.click('[data-view-btn="wip"]'); await page.waitForTimeout(900); await skipTours(page);
  await page.click('#wip-projects button[data-wip-fold="Already Listed"]'); await page.waitForTimeout(400);
  check('Closing reports project offers + Report link', /\+ Report link/.test(await page.textContent(sel).catch(() => '')));
  check('a Client job does not', !(await page.$('#wip-projects [data-wip-act="edit-report"][data-project="Live Job"]')));

  await page.click(sel); await page.waitForTimeout(300);
  await page.fill('#wip-projects [data-wip-field="reportUrl"]', 'docs.google.com/document/d/abc/edit');
  await page.keyboard.press('Enter'); await page.waitForTimeout(600);
  check('saved with https://', (await urlOf(page)) === 'https://docs.google.com/document/d/abc/edit', String(await urlOf(page)));
  const a = await page.$('#wip-projects [data-wip-report] a');
  check('shows a clickable link', !!a);
  if (a) {
    check('link opens the report in a new tab', (await a.getAttribute('href')) === 'https://docs.google.com/document/d/abc/edit' && (await a.getAttribute('target')) === '_blank');
    check('link names the site', /Google Docs/.test(await a.textContent()));
  }
  await page.screenshot({ path: path.join(OUT, 'wip-report-link.png') });
  await page.evaluate(() => document.documentElement.classList.add('dark')); await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(OUT, 'wip-report-link-dark.png') });
  await page.evaluate(() => document.documentElement.classList.remove('dark'));

  // Pencil: change, then remove by clearing
  await page.click(sel); await page.waitForTimeout(300);
  check('editor starts with the saved link', (await page.inputValue('#wip-projects [data-wip-field="reportUrl"]')) === 'https://docs.google.com/document/d/abc/edit');
  await page.fill('#wip-projects [data-wip-field="reportUrl"]', '');
  await page.keyboard.press('Enter'); await page.waitForTimeout(600);
  check('clearing removes it', (await urlOf(page)) === null, String(await urlOf(page)));
  check('back to + Report link', /\+ Report link/.test(await page.textContent(sel).catch(() => '')));

  check('no page errors', errors.length === 0, errors.join(' | '));
  await ctx.close();
  await browser.close();
  console.log(results.join('\n'));
  if (results.some(r => r.startsWith('FAIL'))) process.exitCode = 1;
})();
