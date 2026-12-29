/**
 * How a user fills in the forms. Nothing here depends on the class names of a
 * component library.
 */
const {expect} = require('playwright/test');

/** The label, the field and the messages of a field. */
const group = (page, label) => page.locator(
  `xpath=//label[normalize-space()="${label}"]/..`
).first();

/** Turns a value that is only shown into a field. */
async function edit(page, label) {
  await group(page, label).getByText('(edit)').click();
}

async function fillText(page, label, value) {
  await group(page, label).locator('input').first().fill(value);
}

/** Types into the parts of a name. A comma leads from one part to the next. */
async function fillParts(page, label, value) {
  const field = group(page, label);
  const clear = async () => {
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('Delete');
  };
  await field.locator('[contenteditable]').first().click();
  for (const [idx, text] of value.split(',').entries()) {
    if (idx > 0) {
      await page.keyboard.press(',');
      await expect(field.locator('[contenteditable]').nth(idx)).toBeFocused();
    }
    await clear();
    await page.keyboard.type(text);
  }
}

async function fillDate(page, label, value) {
  const input = group(page, label).locator('input').first();
  await input.click();
  await input.press('ControlOrMeta+a');
  // In one go, lists search again when the user pauses with half a date
  await page.keyboard.insertText(value);
  // Tab may open the calendar of the next field, a click elsewhere closes it
  await input.press('Tab');
  await page.locator('h1').click();
}

const optionsOf = field => field.locator(
  '[role=option], .VirtualizedSelectOption, .Select-option'
);

/** Opens a dropdown, types to narrow it down and lists what it offers. */
async function openSelect(page, label, typed) {
  const field = group(page, label);
  await field.locator('input:not([type=hidden]), .Select-input').first()
    .click({force: true});
  if (typed) {
    await page.keyboard.type(typed);
  }
  const options = optionsOf(field);
  await expect(options.first()).toBeVisible();
  return options;
}

const listOptions = async options => (await options.allInnerTexts())
  .map(text => text.trim());

async function choose(page, label, option, typed) {
  const options = await openSelect(page, label, typed);
  await options.filter({hasText: option}).first().click();
}

/** Ticks or unticks a checkbox, which can be hidden behind its label. */
async function tick(input, checked = true) {
  if (await input.isVisible()) {
    await input.setChecked(checked, {force: true});
  }
  else if (await input.isChecked() !== checked) {
    const id = await input.getAttribute('id');
    await input.page().locator(`label[for="${id}"]`).click();
  }
  await expect(input).toBeChecked({checked});
}

/** Opens the dialog and pastes a sequence. */
async function pasteSequence(page, fasta) {
  await page.getByRole('button', {name: 'Upload...'}).click();
  await page.locator('textarea[name=sequence]').fill(fasta);
}

async function uploadSequence(page, name, fasta) {
  await page.getByRole('button', {name: 'Upload...'}).click();
  await page.locator('input[type=file]').setInputFiles({
    name, mimeType: 'text/plain', buffer: Buffer.from(fasta)
  });
}

module.exports = {
  group, edit, fillText, fillParts, fillDate, openSelect, listOptions, choose,
  tick, pasteSequence, uploadSequence
};
