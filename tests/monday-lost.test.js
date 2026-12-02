// monday-lost -- "Lost or cancelled" in the Monday update editor (asked by Kan): picking it on a project's line, choosing Lost or Cancelled and sending the update closes the project exactly as the Projects/WIP ⋯ row does, and the card reads "Lost"/"Cancelled". Browser test against index.html with Firebase stubbed (see tests/README.md).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const STUBS = require('./fbstub.js');
const REPO = path.resolve(__dirname, '..');
const OUT = process.cwd();

const results = [];
function check(name, ok, extra) { results.push((ok ? 'PASS ' : 'FAIL ') + name + (extra ? '  [' + extra + ']' : '')); }

function seed() {
  const now = new Date().toISOString();
  const P = (o) => Object.assign({ departmentChosen: true, lastSeen: now, photoURL: null, toursSeen: ["page:weekly","page:projects","page:wip","cl-2026-11-23d","cl-2026-11-04a","cl-2026-10-07l","cl-2026-10-06w","cl-2026-10-06v","cl-2026-10-06u","cl-2026-10-06t","cl-2026-10-06s","cl-2026-10-06r","cl-2026-10-06q","cl-2026-10-06p","cl-2026-10-06o","cl-2026-10-06n","cl-2026-10-06m","cl-2026-10-06l","cl-2026-10-06k","cl-2026-10-06j","cl-2026-10-06i","cl-2026-10-06h","cl-2026-10-06g","cl-2026-10-06f","cl-2026-10-06e","cl-2026-10-06d","cl-2026-10-06c","cl-2026-10-06b","cl-2026-10-06a","cl-2026-10-05z","cl-2026-10-05y","cl-2026-10-05x","cl-2026-10-05w","cl-2026-10-05v","cl-2026-10-05u","cl-2026-10-05t","cl-2026-10-05s","cl-2026-10-05r","cl-2026-10-05q","cl-2026-10-05p","cl-2026-10-05o","cl-2026-10-05n","cl-2026-10-05m","cl-2026-10-05l","cl-2026-10-05k","cl-2026-10-05j","cl-2026-10-05i","cl-2026-10-05h","cl-2026-10-05g","cl-2026-10-05f","cl-2026-10-05e","cl-2026-10-05d","cl-2026-10-05c","cl-2026-10-05b","cl-2026-10-05a","cl-2026-10-02","cl-2026-10-01","cl-2026-09-30","cl-2026-09-29","welcome","tours-intro"], updatesSeen: 'zzzz' }, o);
  const T = (o) => Object.assign({ priority: 'Medium', startDate: '2026-11-20', deadline: '2026-12-20', assignee: 'Deane Cheng', createdBy: 'Deane Cheng', checklist: [], comments: [], timeEntries: [], createdAt: '2026-09-01T00:00:00Z' }, o);
  window.__fb = {
    seq: 1, writes: [],
    auth: { currentUser: { uid: 'u1', displayName: 'Deane Cheng', email: 'deane@mediashock.com.sg', photoURL: null, metadata: { creationTime: '2025-01-01T00:00:00Z' } } },
    data: {
      people: {
        u1: P({ name: 'Deane Cheng', email: 'deane@mediashock.com.sg', departments: ['production'] }),
        u4: P({ name: 'Zenon Kwok Ze Yong', email: 'zenon@mediashock.com.sg', departments: ['copy'] })
      },
      tasks: {
        t4: T({ name: 'Storyboard', project: 'Cancel Job', status: 'In Progress' }),
        t7: T({ name: 'Script', project: 'Cancel Job', status: 'In Progress', assignee: 'Zenon Kwok Ze Yong', createdBy: 'Zenon Kwok Ze Yong' }),
        t5: T({ name: 'Shoot', project: 'Live Job', status: 'In Progress' }),
        t6: T({ name: 'Deck', project: 'Pitch Job', status: 'In Progress' })
      },
      archivedTasks: {},
      projects: { p1: { name: 'Pitch Job', wipCategory: 'pitch' } },
      activity: {}, notifications: {}, suggestions: {}, notificationDedup: {}
    }
  };
  try { localStorage.setItem('flowboard_dept_prompted', '1'); localStorage.setItem('flowboard_teamspace', 'all'); } catch (e) {}
}

async function newPage(browser, when) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/favicon|manifest|sw\.js|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.clock.install({ time: new Date(when) });
  await page.addInitScript(seed);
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

(async () => {
  const browser = await chromium.launch();
  const data = (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.__fb.data)));
  const rowIndex = (page, project) => page.$$eval('#weekly-modal-body [data-weekly-project-row]', (rs, project) => {
    const r = rs.find(x => x.innerText.replace(/​/g, '').includes(project));
    return r ? r.getAttribute('data-weekly-project-row') : null;
  }, project);
  const rowText = async (page, i) => (await page.textContent('#weekly-modal-body [data-weekly-project-row="' + i + '"]')).replace(/​/g, '');
  const card = (page, who) => page.$$eval('#weekly-view [data-weekly-card]', (ss, who) => { var s = ss.find(x => x.getAttribute('data-weekly-card') === who); return s ? s.innerText.replace(/​/g, '') : ''; }, who);

  const { page, errors } = await newPage(browser, '2026-12-01T11:00:00');
  await skipTours(page);
  await page.click('[data-view-btn="weekly"]');
  await page.waitForTimeout(1000);
  await skipTours(page);
  await page.click('#weekly-view [data-weekly-write]');
  await page.waitForSelector('#weekly-modal:not(.hidden)');

  const pi = await rowIndex(page, 'Pitch Job');
  const ci = await rowIndex(page, 'Cancel Job');
  check('editor lists the projects', pi !== null && ci !== null, pi + ' / ' + ci);
  const opts = await page.$$eval('#weekly-modal [data-weekly-select="' + pi + '"] option', os => os.map(o => o.value));
  check('project dropdown offers Lost or cancelled', opts.includes('closed'), JSON.stringify(opts));

  // A task line never offers it: it would close the whole project.
  await page.click('#weekly-modal [data-weekly-tadd="' + ci + '"]');
  await page.selectOption('#weekly-modal [data-weekly-tpick="' + ci + '"]', 't4');
  await page.waitForTimeout(100);
  const topts = await page.$$eval('#weekly-modal [data-weekly-tselect="' + ci + ':0"] option', os => os.map(o => o.value));
  check('task line has no Lost or cancelled', topts.length > 0 && !topts.includes('closed'), JSON.stringify(topts));
  await page.click('#weekly-modal [data-weekly-tremove="' + ci + ':0"]');

  // Pitch Job: a pitch, so Lost is picked for you.
  await page.selectOption('#weekly-modal [data-weekly-select="' + pi + '"]', 'closed');
  await page.waitForTimeout(100);
  check('pitch defaults to Lost', await page.$eval('#weekly-modal [data-weekly-outcome="' + pi + ':lost"]', b => b.getAttribute('aria-pressed') === 'true'));
  const pt = await rowText(page, pi);
  check('says what sending does', /closes for everyone/.test(pt) && /1 task comes off the board/.test(pt), pt);
  check('reason box appears', !!(await page.$('#weekly-modal [data-weekly-note="' + pi + '"]')) &&
    /Reason/.test(await page.$eval('#weekly-modal [data-weekly-note="' + pi + '"]', e => e.placeholder)));
  await page.fill('#weekly-modal [data-weekly-note="' + pi + '"]', 'Client went with another agency');

  // Cancel Job: nothing picked yet; warns that Zenon's work goes too.
  await page.selectOption('#weekly-modal [data-weekly-select="' + ci + '"]', 'closed');
  await page.waitForTimeout(100);
  const ct = await rowText(page, ci);
  check('warns about other owners\' work', /2 tasks come off/.test(ct) && /owned by Zenon/.test(ct), ct);
  check('not a pitch: neither picked yet', !(await page.$('#weekly-modal [data-weekly-outcome^="' + ci + ':"][aria-pressed="true"]')));
  check('reason kept on the other row', await page.$eval('#weekly-modal [data-weekly-note="' + pi + '"]', e => e.value === 'Client went with another agency'));
  const li = await rowIndex(page, 'Live Job');
  await page.selectOption('#weekly-modal [data-weekly-select="' + li + '"]', 'ontrack');
  await page.click('#weekly-modal [data-weekly-send]');
  await page.waitForTimeout(300);
  check('send waits for Lost or Cancelled', await page.$eval('#weekly-modal', e => !e.classList.contains('hidden')) &&
    /Pick Lost or Cancelled for Cancel Job/.test(await page.textContent('#toast-container')));
  let d = await data(page);
  check('nothing closed or saved yet', !!d.tasks.t4 && !d.people.u1.weekly);

  await page.click('#weekly-modal [data-weekly-outcome="' + ci + ':cancelled"]');
  check('Cancelled picked', await page.$eval('#weekly-modal [data-weekly-outcome="' + ci + ':cancelled"]', b => b.getAttribute('aria-pressed') === 'true'));
  await page.screenshot({ path: path.join(OUT, 'monday-lost-editor.png') });
  await page.click('#weekly-modal [data-weekly-send]');
  await page.waitForTimeout(800);
  check('editor closed', await page.$eval('#weekly-modal', e => e.classList.contains('hidden')));

  d = await data(page);
  const entry = (d.people.u1.weekly || []).find(e => e.week === '2026-11-30');
  const er = (p) => entry && entry.rows.find(r => r.project === p);
  check('update saved with the outcome', er('Pitch Job') && er('Pitch Job').status === 'closed' && er('Pitch Job').outcome === 'lost' && er('Cancel Job').outcome === 'cancelled', JSON.stringify(entry && entry.rows));
  check('tasks archived, not marked done', !d.tasks.t4 && !d.tasks.t6 && !d.tasks.t7 && d.archivedTasks.t4 && d.archivedTasks.t4.status === 'In Progress' && d.archivedTasks.t7);
  check('other project untouched', !!d.tasks.t5);
  const pd = (n) => Object.values(d.projects).find(p => p.name === n);
  check('Pitch Job closed as lost with the reason, off WIP', pd('Pitch Job').outcome && pd('Pitch Job').outcome.kind === 'lost' && pd('Pitch Job').outcome.reason === 'Client went with another agency' && !pd('Pitch Job').wipCategory, JSON.stringify(pd('Pitch Job')));
  check('Cancel Job closed as cancelled', pd('Cancel Job') && pd('Cancel Job').outcome && pd('Cancel Job').outcome.kind === 'cancelled');
  const closedLogs = Object.values(d.activity).filter(a => a.type === 'project_closed');
  check('logged once each', closedLogs.length === 2, closedLogs.length);
  const c = await card(page, 'Deane Cheng');
  check('card reads Lost and Cancelled', /Lost/.test(c) && /Cancelled/.test(c) && !/Lost or cancelled/.test(c), c);

  // Reopening the update: already closed, and saving again closes nothing twice.
  await page.click('#weekly-view [data-weekly-card="Deane Cheng"] [data-weekly-edit]');
  await page.waitForSelector('#weekly-modal:not(.hidden)');
  const pi2 = await rowIndex(page, 'Pitch Job');
  check('reopened: says it is already closed', pi2 !== null && /already closed/.test(await rowText(page, pi2)));
  await page.click('#weekly-modal [data-weekly-send]');
  await page.waitForTimeout(600);
  d = await data(page);
  check('saving again does not close twice', Object.values(d.activity).filter(a => a.type === 'project_closed').length === 2);

  // Projects lists them under Lost & cancelled.
  await page.click('[data-view-btn="projects"]');
  await page.waitForTimeout(600);
  const closedSec = await page.$('#projects-closed-details');
  const closedTxt = closedSec ? (await closedSec.innerText()).replace(/​/g, '') : '';
  check('Projects shows the Lost & cancelled section', /Lost & cancelled/.test(closedTxt) && /2/.test(closedTxt), closedTxt.slice(0, 120));

  await page.screenshot({ path: path.join(OUT, 'monday-lost.png') });
  check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  console.log(results.join('\n'));
  console.log('\n' + results.filter(r => r.startsWith('PASS')).length + '/' + results.length + ' passed');
})().catch(e => { console.error(e); process.exit(1); });
