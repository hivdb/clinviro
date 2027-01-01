# Browser regression tests

These tests drive a build of the frontend in a real browser the way a user
does: signing in, searching, filling in the forms, uploading sequences,
previewing and submitting, generating reports. All data are made up, and
nothing reaches the network.

After each step they write down what a user can observe (address, text, links,
values of the fields, messages, pop-up windows) and what the page asked the
server for. A difference to the logs in `expected/` is a change of behavior.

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
  Take them with two builds to compare how they look. The site looks as it did
  before the upgrade, `theme-plugin.js` explains how. Only pictures of the
  differences listed below may differ.
- `npm run update` accepts the behavior of the build as the expected one.

## Files

- `mock/database.js`: the made-up records. Each test has its own copy.
- `mock/graphql.js`: ClinViro's GraphQL API on these records, with the types of
  `../schema.json`.
- `mock/sierra.js`: answers of the HIVDB web service.
- `mock/qc-reports.js`: quality control reports.
- `fixtures.js`: the log and the replies to requests. `form.js`: how to use the
  fields of a form.

## Intended differences to the build before the upgrade

`git log -p expected/` shows them all:

- Dates are shown as MM/DD/YYYY however they were typed.
- A date that is impossible, out of range or half typed stays in the field as
  before, now with a message. It can't be submitted. The old build submitted the
  previous date instead, without telling the user.
- The first arrow key goes from the input of a date to the calendar, and only
  the next ones to other days.
- A saved date turns into text again after a day was selected and the user went
  on. It used to stay an input.
- Uploading a sequence in the dialog no longer marks the empty fields of the
  form behind it as errors.
- A birthday that was missing can be corrected until the sample is saved.
- A record without a date shows "Unknown" instead of "Invalid date".
- The permanent link of daily reports keeps the "hide approved reports" option.
- The page of a patient loads the patient again after a change was saved.
- Parameters of the address and texts of dialogs come in another order.
