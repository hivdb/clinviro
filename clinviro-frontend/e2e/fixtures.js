const fs = require('fs');
const path = require('path');
const base = require('playwright/test');

const createDatabase = require('./mock/database');
const createGraphQL = require('./mock/graphql');
const answerSierra = require('./mock/sierra');
const qcReports = require('./mock/qc-reports');

const NOW = '2026-01-15T20:00:00Z';
const SITE = 'http://clinviro.test';
const SITE_DIR = path.resolve(
  process.env.E2E_SITE_DIR || path.join(__dirname, '../build')
);
const SCREENSHOTS = process.env.E2E_SCREENSHOTS;
const CONTENT_TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.png': 'image/png', '.ico': 'image/x-icon'
};

// The paths that nginx answers with index.html
const APP_PATH = new RegExp(
  '^/(patients|users|positive-controls|proficiency-samples|' +
  'quality-control-report|$)'
);

// Generated values that differ between two runs
const maskRandom = text => text
  .replace(/blob:http:\/\/clinviro\.test\/[\w-]+/g, 'blob:<random>')
  .replace(/__preview_\d+/g, '__preview_<random>');

/** Reads what a user can observe on a page. Runs in the browser. */
function readPage() {
  // Calendars and announcements to screen readers belong to third-party
  // components. The tests check their effect instead.
  const ignored = Array.from(document.querySelectorAll(
    '[aria-live], [id$="-live-region"], [class*="datepicker-popper"], [class*="datepicker__tether"],' +
    '.react-datepicker, .react-datepicker__aria-live, .Select-aria-only'
  )).filter(elem => elem.style.display !== 'none');
  ignored.forEach(elem => {
    elem.style.display = 'none';
  });
  const parts = [];
  (function collect(node, isText) {
    // Spaces and line breaks between elements are a matter of layout. A mark
    // that empties a dropdown is one of its component library.
    for (const child of node.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) {
        isText ? parts.push(parts.pop() + child.data) : parts.push(child.data);
        isText = true;
      }
      else if (child.nodeType === Node.ELEMENT_NODE) {
        isText = false;
        if (
          !['SCRIPT', 'STYLE', 'TEXTAREA', 'NOSCRIPT'].includes(child.tagName) &&
          (child.tagName === 'OPTION' || child.checkVisibility())
        ) {
          collect(child, false);
        }
      }
    }
  })(document.body, false);
  const text = parts.map(part => part.trim())
    .filter(part => part && part !== '×').join(' ');
  ignored.forEach(elem => {
    elem.style.display = '';
  });

  const singleLine = str => str.replace(/\s+/g, ' ').trim();
  const isVisible = elem => elem.getClientRects().length > 0;
  const fields = [];
  for (const elem of document.querySelectorAll(
    'input[name], select[name], textarea[name], [contenteditable][name]'
  )) {
    const name = elem.getAttribute('name');
    if (elem.type === 'file' || (elem.type === 'hidden' && !elem.value)) {
      continue;
    }
    const value = elem.type === 'checkbox' ?
      elem.checked : elem.isContentEditable ? elem.textContent : elem.value;
    fields.push([
      name, value,
      ...(elem.disabled ? ['disabled'] : []),
      ...(elem.placeholder && !value ? [`(${elem.placeholder})`] : [])
    ]);
  }
  return {
    url: decodeURIComponent(
      (location.pathname + location.search).replace(/\+/g, '%20')
    ),
    // One sentence per line makes differences easier to read
    text: singleLine(text).split(/(?<=[.:?!≫]) /),
    fields,
    buttons: Array.from(document.querySelectorAll('button')).filter(isVisible)
      .map(elem => [
        singleLine(elem.innerText) || elem.title || elem.name,
        ...(elem.disabled ? ['disabled'] : [])
      ]),
    links: Array.from(document.querySelectorAll('main a[href], #root a[href]'))
      .filter(isVisible)
      .map(elem => [
        singleLine(elem.innerText) || elem.title, elem.getAttribute('href'),
        ...(elem.target && elem.target !== '_self' ? [elem.target] : [])
      ])
  };
}

/** The log of one test, see README.md. */
class Journal {

  constructor(page, title, server) {
    this.page = page;
    this.title = title;
    this.server = server;
    this.entries = [];
    this.dialogs = [];
    this.popups = [];
    this.pictures = 0;
    this.confirmAnswer = true;

    page.on('dialog', async dialog => {
      this.dialogs.push([dialog.type(), dialog.message()]);
      if (dialog.type() === 'confirm' && !this.confirmAnswer) {
        await dialog.dismiss();
      }
      else {
        await dialog.accept();
      }
    });
    page.on('popup', popup => this.popups.push(popup));
  }

  /** Waits until all requests are answered and the page stops to change. */
  async settle(page = this.page) {
    let before;
    let sameCount = 0;
    await base.expect.poll(async () => {
      let content;
      try {
        content = JSON.stringify(await page.evaluate(readPage));
      }
      catch (e) {
        return false; // navigating
      }
      const same = content === before && this.server.pending === 0;
      sameCount = same ? sameCount + 1 : 0;
      before = content;
      // Longer than the animation of a closing dialog
      return sameCount >= 6;
    }, {intervals: [100], timeout: 20000}).toBe(true);
  }

  async picture(page, step) {
    if (SCREENSHOTS) {
      const name = [this.title, ++ this.pictures, step].join('-')
        .replace(/[^\w]+/g, '-').toLowerCase();
      await page.screenshot({
        path: path.join(SCREENSHOTS, `${name}.png`), fullPage: true,
        animations: 'disabled'
      });
    }
  }

  /** Writes down the state of the page after a step. */
  async observe(step) {
    await this.settle();
    const {queries, mutations} = this.server.takeLogs();
    const entry = {step, ...await this.page.evaluate(readPage)};
    if (queries.length) {
      entry.queries = queries;
    }
    if (mutations.length) {
      entry.mutations = mutations;
    }
    if (this.dialogs.length) {
      entry.dialogs = this.dialogs.splice(0);
    }
    this.entries.push(entry);
    await this.picture(this.page, step);
  }

  /** Writes down the pop-up window that was opened last. */
  async observePopup(step) {
    await base.expect.poll(
      () => this.popups.length && this.popups.at(-1).url()
    ).toContain('/quality-control-report');
    const popup = this.popups.at(-1);
    await base.expect(popup.locator('h1')).toBeVisible();
    await this.settle(popup);
    this.server.takeLogs();
    this.entries.push({step, ...await popup.evaluate(readPage)});
    await this.picture(popup, step);
    return popup;
  }

  save() {
    base.expect.soft(
      maskRandom(`${JSON.stringify(this.entries, null, 1)}\n`)
    ).toMatchSnapshot(`${this.title.replace(/[^\w]+/g, '-')}.json`);
  }
}


/** Answers all requests of the browser. */
async function serve(context) {
  const db = createDatabase();
  const {execute, queryLog, mutationLog} = createGraphQL(db, NOW);
  const searches = new Set();
  const server = {
    db, pending: 0, unexpected: [],
    // May return a failed response for the body of a request
    fail: () => null,
    takeLogs() {
      // Whether a search is repeated when nothing changed is an inner matter
      const queries = Array.from(queryLog).sort().filter(query => {
        const isSearch = /^similarSequences|^patients\({"first":5,/.test(query);
        const isKnown = isSearch && searches.has(query);
        searches.add(query);
        return !isKnown;
      });
      queryLog.clear();
      return {queries, mutations: mutationLog.splice(0)};
    }
  };
  const json = (route, data) => route.fulfill({
    contentType: 'application/json', body: JSON.stringify(data),
    headers: {'access-control-allow-origin': '*'}
  });

  async function answer(route) {
    const request = route.request();
    const url = new URL(request.url());
    if (url.href === 'https://hivdb.stanford.edu/graphql') {
      if (request.method() === 'OPTIONS') {
        return route.fulfill({status: 204, headers: {
          'access-control-allow-origin': '*',
          'access-control-allow-headers': 'content-type'
        }});
      }
      return json(route, answerSierra(request.postDataJSON()));
    }
    if (url.origin !== SITE) {
      server.unexpected.push(request.url());
      return route.abort();
    }
    if (url.pathname === '/graphql') {
      const failure = server.fail(request.postDataJSON());
      return failure ?
        route.fulfill(failure) :
        json(route, await execute(request.postDataJSON()));
    }
    if (url.pathname.startsWith('/depot/')) {
      const name = url.pathname.slice('/depot/'.length);
      const report = name.startsWith('patient-903') ?
        qcReports.unamplifiable : qcReports[name.split(/[_-]/)[0]];
      return report && name.endsWith('.json') ?
        json(route, report) :
        route.fulfill({status: 404, body: 'Not found'});
    }
    const file = path.join(
      SITE_DIR, APP_PATH.test(url.pathname) ? 'index.html' : url.pathname
    );
    if (!file.startsWith(SITE_DIR + path.sep) || !fs.existsSync(file)) {
      return route.fulfill({status: 404, body: 'Not found'});
    }
    return route.fulfill({
      body: fs.readFileSync(file),
      contentType: CONTENT_TYPES[path.extname(file)] ||
        'application/octet-stream'
    });
  }

  await context.route('**/*', async route => {
    server.pending ++;
    try {
      await answer(route);
    }
    finally {
      server.pending --;
    }
  });
  return server;
}


const test = base.test.extend({
  server: async ({context}, use) => {
    await use(await serve(context));
  },
  /** Whether the user allowed edits in the settings */
  editable: [false, {option: true}],
  /** Page errors that a test expects */
  allowErrors: [false, {option: true}],
  journal: async (
    {page, context, server, editable, allowErrors}, use, testInfo
  ) => {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    // Only the date stands still, timers work
    await context.clock.setFixedTime(new Date(NOW));
    if (editable) {
      await context.addCookies([
        {name: '__enabledEdits', value: 'true', url: SITE}
      ]);
    }
    const journal = new Journal(page, testInfo.title, server);
    await use(journal);
    journal.save();
    base.expect.soft(server.unexpected, 'requests to other hosts').toEqual([]);
    if (!allowErrors) {
      base.expect.soft(errors, 'uncaught page errors').toEqual([]);
    }
  }
});

module.exports = {test, expect: base.expect};
