const {test, expect} = require('../fixtures');
const {
  group, edit, fillText, fillParts, fillDate, openSelect, listOptions, choose,
  uploadSequence
} = require('../form');
const {SEQUENCES} = require('../mock/database');

test('positive controls', async ({page, journal}) => {
  await page.goto('/positive-controls');
  await journal.observe('list');
  await fillDate(page, 'Entered after:', '01/01/2026');
  await expect(page).toHaveURL(/entered_after=01-01-2026/);
  await journal.observe('after a date');
  await page.goto('/positive-controls?entered_before=01-01-2026');
  await journal.observe('before a date');
  await page.getByRole('link', {name: 'View'})
    .or(page.getByRole('button', {name: 'View'})).click();
  await journal.observe('not approved');
  await page.goto('/positive-controls/posctl-301/reports');
  await journal.observe('reports');
  await page.goto('/positive-controls/posctl-302/reports');
  await journal.observe('no reports');
  await page.getByRole('button', {name: 'Generate Report'}).click();
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await journal.observe('first report');
});

test('new positive control', async ({page, journal}) => {
  await page.goto('/positive-controls/new');
  await journal.observe('empty form');
  await fillText(page, 'Note:', '');
  await page.getByRole('button', {name: 'Submit'}).click();
  await journal.observe('errors');
  await page.getByRole('button', {name: 'Reset'}).click();
  await journal.observe('reset');
  await choose(page, 'Test code:', 'AVRT');
  await uploadSequence(page, 'pos.fasta', SEQUENCES.prrt);
  await expect(page.getByText('similar sequences:')).toBeVisible();
  await page.locator('textarea[name=labnotes]').fill('A note.');
  await journal.observe('complete');
  await page.getByRole('button', {name: 'Submit'}).click();
  await expect(page).toHaveURL(/posctl-/);
  await journal.observe('submitted');
});

test('proficiency samples', async ({page, journal}) => {
  await page.goto('/proficiency-samples');
  await journal.observe('list');
  await page.getByRole('button', {name: 'Mutations'}).first().click();
  await expect(page.getByText('RT Mutations')).toBeVisible();
  await journal.observe('mutations');
  await page.locator('button[name=close]').click();
  await expect(page.getByText('RT Mutations')).toHaveCount(0);
  const options = await openSelect(page, 'Source:');
  expect(await listOptions(options)).toEqual(['CAP', 'VQA']);
  await options.filter({hasText: 'VQA'}).click();
  await expect(page).toHaveURL(/source=VQA/);
  await journal.observe('by source');
  await choose(page, 'Source:', 'Other', 'Other');
  await expect(page).toHaveURL(/source=Other/);
  await journal.observe('by a new source');
  await page.goto('/proficiency-samples?vnum_prefix=26X');
  await journal.observe('by accession number');
  await page.goto('/proficiency-samples');
  await fillDate(page, 'Before:', '12/31/2025');
  await expect(page).toHaveURL(/received_before=12-31-2025/);
  await journal.observe('before a date');
  await page.goto('/proficiency-samples/profsample-401');
  await journal.observe('sample');
  await page.goto('/proficiency-samples/profsample-401/reports');
  await journal.observe('reports');
});

test('new proficiency sample', async ({page, journal}) => {
  await page.goto('/proficiency-samples/new');
  await journal.observe('empty form');
  await fillParts(page, 'Sample:', 'CAP,2026-B-02');
  await fillText(page, 'Accession #:', '26X-013VI0020');
  await fillDate(page, 'Received on:', '01/13/2026');
  await choose(page, 'Test code:', 'AVRT');
  await uploadSequence(page, 'cap.fasta', SEQUENCES.prrt);
  await expect(page.getByText('similar sequences:')).toBeVisible();
  await page.locator('textarea[name=notes]').fill('A note.');
  await journal.observe('complete');
  await page.getByRole('button', {name: 'Preview & Submit'}).click();
  const popup = await journal.observePopup('preview');
  await popup.getByRole('button', {name: 'Submit'}).click();
  await expect(page).toHaveURL(/profsample-/);
  await journal.observe('submitted');
});

test.describe('with edits enabled', () => {
  test.use({editable: true});

  test('edit a proficiency sample', async ({page, journal}) => {
    await page.goto('/proficiency-samples/profsample-401');
    await journal.observe('sample');
    await edit(page, 'Sample:');
    await fillParts(page, 'Sample:', 'VQA,V-78');
    await page.locator('h1').click();
    await group(page, 'Notes:').getByText('(edit)').click();
    await page.locator('textarea[name=notes]').fill('');
    await page.locator('h1').click();
    await journal.observe('changed');
    await page.getByRole('button', {name: 'Reset'}).click();
    await journal.observe('reset');
    await edit(page, 'Sample:');
    await fillParts(page, 'Sample:', 'VQA,V-78');
    await page.getByRole('button', {name: 'Preview & Submit'}).click();
    const popup = await journal.observePopup('preview');
    await popup.getByRole('button', {name: 'Submit'}).click();
    await expect.poll(
      () => journal.server.db.proficiencySamples[0].name).toBe('V-78');
    await journal.observe('submitted');
  });

  test('edit a positive control', async ({page, journal}) => {
    await page.goto('/positive-controls/posctl-301');
    await edit(page, 'Lot number:');
    await fillText(page, 'Lot number:', '262229');
    await journal.observe('changed');
    await page.getByRole('button', {name: 'Apply'}).click();
    await journal.observe('applied');
  });
});
