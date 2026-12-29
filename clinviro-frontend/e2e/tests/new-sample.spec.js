const {test, expect} = require('../fixtures');
const {
  fillText, fillParts, fillDate, openSelect, listOptions, choose,
  pasteSequence, uploadSequence
} = require('../form');
const {SEQUENCES} = require('../mock/database');

test('new patient', async ({page, journal}) => {
  await page.goto('/patients/new-sample');
  await journal.observe('empty form');
  await fillParts(page, 'Fullname:', 'testkirk,Jim');
  await journal.observe('name');
  await expect(page.getByText('I found one patient')).toBeVisible();
  await journal.observe('similar patient');
  await fillParts(page, 'Fullname:', 'Testspock,Junior');
  await expect(page.getByText('No similar name')).toBeVisible();
  await journal.observe('other name');

  await openSelect(page, 'MRN:', '80000008');
  await journal.observe('create an MRN');
  await choose(page, 'MRN:', 'Create');
  await journal.observe('MRN');
  await fillDate(page, 'DOB:', '3/26/1980');
  await fillDate(page, 'Collected on:', '01-10-2026');
  await fillDate(page, 'Received on:', '01122026');
  await fillText(page, 'Accession #:', '26X-010VI0010');
  await journal.observe('dates');

  let options = await openSelect(page, 'Physician:', 'hologram14');
  expect(await listOptions(options)).toEqual([
    ...Array.from(
      {length: 10}, (_, idx) => `Hologram14${idx}, Emergency`),
  ]);
  await page.keyboard.press('Escape');
  await choose(page, 'Physician:', 'Create', 'Pulaski, Katherine');
  await expect.poll(() => journal.server.db.physicians.length).toBe(151);
  await journal.observe('new physician');
  options = await openSelect(page, 'Clinic:', 'sick');
  expect((await listOptions(options)).sort()).toEqual(
    ['Create clinic "sick"', 'Sickbay']);
  await options.filter({hasText: 'Create'}).click();
  await expect.poll(() => journal.server.db.clinics.length).toBe(5);
  await journal.observe('new clinic');
  options = await openSelect(page, 'Test code:');
  expect(await listOptions(options)).toEqual(['AVRT', 'AVIN']);
  await options.filter({hasText: 'AVRT'}).click();

  await uploadSequence(page, 'seq.fasta', `>one\n${SEQUENCES.prrt}\n`);
  await expect(page.locator('textarea[name=sequence]')).toHaveCount(0);
  await expect(page.getByText('similar sequences:')).toBeVisible();
  await journal.observe('sequence');
  await page.locator('textarea[name=notes]').fill('A note.');
  await journal.observe('complete');

  await page.getByRole('button', {name: 'Preview & Submit'}).click();
  const popup = await journal.observePopup('preview');
  await journal.observe('previewed');
  await popup.getByRole('button', {name: 'Submit'}).click();
  await expect(page).toHaveURL(/redirect_to_new/);
  await page.getByRole('link', {name: 'Click here'}).click();
  await journal.observe('submitted');
  await journal.observePopup('submitted report');
});

test('incomplete new patient', async ({page, journal}) => {
  await page.goto('/patients/new-sample');
  await fillText(page, 'Accession #:', 'x');
  await page.getByRole('button', {name: 'Preview & Submit'}).click();
  await journal.observe('errors');
  await page.locator('input[name=unamplifiable]').check({force: true});
  await journal.observe('unamplifiable');
  await fillParts(page, 'Fullname:', 'Testdata');
  await expect(page.getByText('No similar name')).toBeVisible();
  await fillDate(page, 'DOB:', '02/30/1990');
  await journal.observe('invalid date');
  await fillDate(page, 'DOB:', '02/20/2030');
  await journal.observe('date in the future');
  await page.getByRole('button', {name: 'Reset'}).click();
  await journal.observe('reset');
});

test('unamplifiable sample of a new patient', async ({page, journal}) => {
  await page.goto('/patients/new-sample');
  await fillParts(page, 'Fullname:', 'Testspock,Junior');
  await choose(page, 'MRN:', 'Create', '80000008');
  await fillDate(page, 'DOB:', '03/26/1980');
  await fillDate(page, 'Collected on:', '01/10/2026');
  await fillDate(page, 'Received on:', '01/12/2026');
  await fillText(page, 'Accession #:', '26X-010VI0010');
  await choose(page, 'Physician:', 'Bashir');
  await choose(page, 'Clinic:', 'Sickbay');
  await choose(page, 'Test code:', 'AVIN');
  await page.locator('input[name=unamplifiable]').check({force: true});
  await journal.observe('complete');
  await page.getByRole('button', {name: 'Preview & Submit'}).click();
  const popup = await journal.observePopup('preview');
  await popup.getByRole('button', {name: 'Submit'}).click();
  await expect(page).toHaveURL(/redirect_to_new/);
  await page.getByRole('link', {name: 'Click here'}).click();
  await journal.observe('submitted');
});

test('pasted sequences', async ({page, journal}) => {
  const textarea = page.locator('textarea[name=sequence]');
  const upload = page.getByRole('button', {name: 'Upload', exact: true});
  await page.goto('/patients/new-sample');
  await choose(page, 'Test code:', 'AVIN');
  await pasteSequence(page, 'not a sequence');
  await expect(page.getByText('Invalid sequence')).toBeVisible();
  await journal.observe('invalid sequence');
  await textarea.fill(`>a\n${SEQUENCES.prrt}\n>b\n${SEQUENCES.int}`);
  await expect(page.getByText('Gene(s): PR, RT')).toBeVisible();
  await journal.observe('two sequences for another test code');
  journal.confirmAnswer = false;
  await upload.click();
  await journal.observe('warnings not confirmed');
  await page.getByRole('button', {name: 'Reset'}).first().click();
  await journal.observe('reset');
  journal.confirmAnswer = true;
  await textarea.fill(`>a\n${SEQUENCES.prrt}`);
  await expect(page.getByText('Gene(s): PR, RT')).toBeVisible();
  await upload.click();
  await expect(textarea).toHaveCount(0);
  await journal.observe('mismatched sequence');
  await page.getByTitle('clear sequence').click();
  await journal.observe('cleared');
  // Files with a warning are not taken over right away
  await uploadSequence(page, 'two.fasta', `>a\n${SEQUENCES.prrt}\n>b\nACGT`);
  await expect(page.getByText('Gene(s): PR, RT')).toBeVisible();
  await journal.observe('file with two sequences');
});

test('new sample of a patient', async ({page, journal}) => {
  await page.goto('/patients/patient-101/new-sample');
  await journal.observe('empty form');
  await openSelect(page, 'MRN:');
  await journal.observe('MRNs');
  await choose(page, 'MRN:', '20000002');
  await fillDate(page, 'Collected on:', '01/10/2026');
  await choose(page, 'Test code:', 'AVRT');
  await journal.observe('existing sample');
  await fillDate(page, 'Collected on:', '01/13/2026');
  await fillDate(page, 'Received on:', '01/14/2026');
  await fillText(page, 'Accession #:', '26X-013VI0010');
  await choose(page, 'Physician:', 'Bashir');
  await choose(page, 'Clinic:', 'Sickbay');
  await uploadSequence(page, 'seq.fasta', `>one\n${SEQUENCES.prrtClean}\n`);
  await expect(page.locator('textarea[name=notes]')).not.toHaveValue('');
  await journal.observe('additional mutations before');
  await page.getByRole('button', {name: 'Preview & Submit'}).click();
  const popup = await journal.observePopup('preview');
  await popup.getByRole('button', {name: 'Submit'}).click();
  await expect(page).toHaveURL(/redirect_to_new/);
  await page.getByRole('link', {name: 'Click here'}).click();
  await journal.observe('submitted');
});

test('new sample adds an MRN and a birthday', async ({page, journal}) => {
  await page.goto('/patients/patient-102/new-sample');
  await journal.observe('without a birthday');
  await choose(page, 'MRN:', 'Create', '90000009');
  await fillDate(page, 'DOB:', '01/19/1980');
  await fillDate(page, 'Collected on:', '01/13/2026');
  await fillDate(page, 'Received on:', '01/14/2026');
  await fillText(page, 'Accession #:', '26X-013VI0010');
  await choose(page, 'Physician:', 'Crusher');
  await choose(page, 'Clinic:', 'Sickbay');
  await choose(page, 'Test code:', 'AVRT');
  await uploadSequence(page, 'seq.fasta', `>one\n${SEQUENCES.prrt}\n`);
  await expect(page.locator('textarea[name=notes]')).not.toHaveValue('');
  await journal.observe('no additional mutations');
  await page.getByRole('button', {name: 'Preview & Submit'}).click();
  const popup = await journal.observePopup('preview');
  await popup.getByRole('button', {name: 'Submit'}).click();
  await expect(page).toHaveURL(/redirect_to_new/);
  await page.getByRole('link', {name: 'Click here'}).click();
  await journal.observe('submitted');
});
