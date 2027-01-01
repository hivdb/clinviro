/**
 * The keyboard and the mouse inside of single fields. The other tests only
 * care about what a field contains in the end.
 */
const {test, expect} = require('../fixtures');
const {group, edit} = require('../form');

const NEW_SAMPLE = '/patients/new-sample';
const PATIENT = '/patients/patient-101';
const SAMPLE = '/patients/patient-101/visits/502/sample-902';

/** Reads a field in the browser. */
function readField(field) {
  const active = document.activeElement;
  const textOf = selector => Array.from(field.querySelectorAll(selector))
    .map(elem => elem.innerText.trim());
  const state = {};
  const parts = Array.from(field.querySelectorAll('[contenteditable]'));
  const inputs = Array.from(field.querySelectorAll('input:not([type=hidden])'))
    .filter(elem => elem.getClientRects().length > 0);
  if (parts.length) {
    state.parts = parts.map(
      // Some browsers type a protected space at the end
      elem => elem.textContent.replace(/\u00a0/g, ' ')
    );
    if (parts.includes(active)) {
      const {anchorNode, anchorOffset} = getSelection();
      const range = document.createRange();
      range.selectNodeContents(active);
      range.setEnd(anchorNode, anchorOffset);
      state.caret = [parts.indexOf(active), range.toString().length];
    }
  }
  else if (inputs.length) {
    state.inputs = inputs.map(elem => elem.value);
    state.focused = inputs.includes(active);
  }
  else {
    state.text = field.innerText.replace(/\s+/g, ' ').trim();
  }
  const selected = textOf('.Select-value-label, .select__single-value');
  if (selected.length) {
    state.selected = selected;
  }
  const highlighted = textOf(
    '.Select-menu-outer .is-focused, .select__option--is-focused, ' +
    '.VirtualizedSelectFocusedOption'
  );
  if (highlighted.length) {
    state.highlighted = highlighted;
  }
  const calendar = document.querySelector('.react-datepicker');
  if (calendar) {
    state.calendar = calendar
      .querySelector('.react-datepicker__current-month').innerText;
  }
  return state;
}

/**
 * Opens a field, does each step and writes down the field after it. A step is
 * a key, a text to type (with a leading "=") or a function.
 */
async function drive({page, journal}, name, url, label, steps) {
  await page.goto(url);
  const field = group(page, label);
  if (url === NEW_SAMPLE) {
    await field.locator('[contenteditable], input:not([type=hidden])').first()
      .click({force: true});
  }
  else {
    await edit(page, label);
  }
  const log = [];
  const record = async step => {
    // Pictures aren't needed here, but timers and animation frames have to end
    await page.waitForTimeout(200);
    const entry = [step, await field.evaluate(readField)];
    const {mutations} = journal.server.takeLogs();
    const notes = [...journal.dialogs.splice(0), ...mutations];
    log.push(notes.length ? [...entry, notes] : entry);
  };
  await record('open');
  for (const step of steps) {
    if (typeof step === 'function') {
      await step(page);
    }
    else if (step.startsWith('=')) {
      await page.keyboard.type(step.slice(1));
    }
    else {
      await page.keyboard.press(step);
    }
    await record(typeof step === 'function' ? step.name : step);
  }
  journal.entries.push({name, log: log.map(entry => JSON.stringify(entry))});
}

const leave = page => page.locator('h1').first().click();
const paste = page => page.keyboard.insertText('Testdata, Ann, Jr');
const chooseYear = page => page.locator('.react-datepicker__year-select')
  .selectOption('1985');
const clickMonths = page => page.locator('.react-datepicker__month-select')
  .click();
const chooseMonth = page => page.locator('.react-datepicker__month-select')
  .selectOption('6');
const nextMonth = page => page.locator('.react-datepicker__navigation--next')
  .click();
const chooseDay = page => page.locator('.react-datepicker__day')
  .filter({hasText: /^15$/}).click();

test.use({editable: true});

test('keyboard in a name', async ({page, journal}) => {
  const run = (name, steps, url = NEW_SAMPLE) => drive(
    {page, journal}, name, url, 'Fullname:', steps
  );
  await run('move between the parts', [
    '=van ', '=der', ',', '=Jo', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft',
    'ArrowRight', 'ArrowRight', 'Home', 'ArrowRight', 'End', 'Enter', leave
  ]);
  await run('delete', [
    ' ', '=Ab', ',', '=J', 'Backspace', 'Backspace', 'ArrowRight', 'ArrowLeft',
    'Backspace'
  ]);
  await run('comma and space at once', ['=Testdata, Ann', '= B', ',', '=x']);
  await run('paste', [paste, 'End']);
  await run('first name first', ['Tab', '=Ann', 'Home', '=Te']);
  await run('saved name', ['End', '=x', 'Home', '=y', leave], PATIENT);
});

test('keyboard in a dropdown', async ({page, journal}) => {
  const run = (name, label, steps, url = NEW_SAMPLE) => drive(
    {page, journal}, name, url, label, steps
  );
  await run('find', 'Physician:', [
    '=mccoy ,  leonard', 'Enter', 'Escape', '=H\u00f4logram005', 'Enter',
    'Backspace', '=holo', 'ArrowDown', 'PageDown', 'End', 'ArrowDown', 'Tab'
  ]);
  await run('create', 'Physician:', [
    '=Nobody', '=,', '=x', 'Tab', 'Escape', '=crusher,', '=b', 'Enter'
  ]);
  journal.confirmAnswer = false;
  await run('not confirmed', 'Physician:', ['=Abc, De', 'Enter']);
  journal.confirmAnswer = true;
  await run('old and closed clinics', 'Clinic:', [
    '=star fleet', 'Escape', '=closed', 'Escape', '=SICKBAY', 'Tab'
  ]);
  await run('saved physician', 'Physician:', ['=mcc', leave], SAMPLE);
  await run('clear a saved clinic', 'Clinic:', ['Backspace', leave], SAMPLE);
});

test('keyboard and calendar of a date', async ({page, journal}) => {
  const run = (name, steps, url = NEW_SAMPLE) => drive(
    {page, journal}, name, url, 'DOB:', steps
  );
  await run('correct after the enter key', [
    '=03/22/1973', 'Enter', 'Backspace', '=5', leave
  ]);
  await run('correct after the escape key', [
    '=03/22/197', 'Escape', '=3', 'Tab'
  ]);
  await run('move in the calendar', [
    'ArrowDown', 'ArrowRight', 'ArrowDown', 'Enter', leave
  ]);
  await run('calendar', [
    chooseYear, clickMonths, chooseMonth, nextMonth, chooseDay, leave
  ]);
  await run('saved date', [
    clickMonths, chooseYear, chooseMonth, chooseDay, leave
  ], PATIENT);
});

test('keyboard in the MRNs', async ({page, journal}) => {
  const focus = () => group(page, 'MRNs:').locator('input').click();
  await drive({page, journal}, 'add', PATIENT, 'MRNs:', [
    focus, '=555', 'Enter', '=555', 'Enter', '=a b', leave
  ]);
});

test('go from an open calendar to another field', async ({page, journal}) => {
  await page.goto(NEW_SAMPLE);
  await group(page, 'DOB:').locator('input').click();
  await page.keyboard.type('03/22/1973');
  await group(page, 'Fullname:').locator('[contenteditable]').first().click();
  await page.keyboard.type('Testdata');
  await expect(page.locator('.react-datepicker')).toHaveCount(0);
  await expect(page.getByText('No similar name')).toBeVisible();
  await journal.observe('name');
});
