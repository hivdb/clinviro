# Browser regression tests

These tests drive a build of the frontend in a real browser the way a user
does: signing in, searching, filling in the forms, uploading sequences,
previewing and submitting, generating reports. All data are made up, and
nothing reaches the network.

After each step they write down what a user can observe (address, text, links,
values of the fields, messages, pop-up windows) and what the page asked the
server for. `expected/` has the log of the build before the upgrade to React 19
(commit 906d27c), so a difference is a change of behavior.

## Usage

Needs Node 20 or later. In `e2e/`, once:

```sh
npm install && npx playwright install chromium
```

Then, after `npm run build` in the folder above:

```sh
npm test
npx playwright show-report   # every difference side by side
```

- `E2E_SITE_DIR` is the build under test, `../build` by default.
- `E2E_SCREENSHOTS=dir` also saves a picture of each step in `dir`.
- `npm run update` accepts the behavior of the build as the expected one.

## Files

- `mock/database.js`: the made-up records. Each test has its own copy.
- `mock/graphql.js`: ClinViro's GraphQL API on these records, with the types of
  `../schema.json`.
- `mock/sierra.js`: answers of the HIVDB web service.
- `mock/qc-reports.js`: quality control reports.
- `fixtures.js`: the log and the replies to requests. `form.js`: how to use the
  fields of a form.
