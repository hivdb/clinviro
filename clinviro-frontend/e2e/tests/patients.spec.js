const {test, expect} = require('../fixtures');
const {
  group, edit, fillText, fillParts, fillDate, openSelect, choose, tick
} = require('../form');

test('search patients', async ({page, journal}) => {
  await page.goto('/patients');
  await journal.observe('all');
  await fillText(page, 'Patient name:', 'testk');
  await expect(page).toHaveURL(/name_fuzzymatch/);
  await journal.observe('by name');
  await fillText(page, 'Patient name:', '');
  await fillText(page, 'Medical record number:', '40000004');
  await expect(page).toHaveURL(/mrid=40000004/);
  await journal.observe('by MRN');
  await fillText(page, 'Medical record number:', '123');
  await expect(page).toHaveURL(/mrid=123/);
  await journal.observe('no result');
  await page.goto('/patients?name_fuzzymatch=testk&first=1');
  await journal.observe('from the address');
  await page.locator('select[name=patientVisitId]').selectOption('501');
  await journal.observe('open a visit');
});

test('daily reports', async ({page, journal}) => {
  await page.goto('/patients/daily-reports');
  await journal.observe('last week');
  await tick(page.locator('input[name=sample_ids]').last());
  await page.getByRole('button', {name: 'Permanent link'}).click();
  await journal.observe('link of a selected sample');
  await tick(page.locator('input[name=remove_approved]'));
  await expect(page).toHaveURL(/remove_approved=true/);
  await journal.observe('without approved ones');
  await page.goto('/patients/daily-reports');
  await fillDate(page, 'Entered date start:', '02/01/2025');
  await expect(page).toHaveURL(/start=02-01-2025/);
  await journal.observe('from another date');
  await fillDate(page, 'End:', '2025-03-01');
  await expect(page).toHaveURL(/end=03-01-2025/);
  await journal.observe('until another date');
  await page.getByRole('button', {name: 'Permanent link'}).click();
  await journal.observe('link of the dates');
  await page.goto('/patients/daily-reports?sample_ids=901,903');
  await journal.observe('chosen samples');
  await page.getByRole('button', {name: 'Permanent link'}).click();
  await journal.observe('link of the chosen samples');
});

test('view a patient', async ({page, journal}) => {
  await page.goto('/patients/patient-101');
  await journal.observe('patient');
  await page.getByText('Beverly').dblclick();
  await journal.observe('visit by double click');
  await page.goBack();
  await page.getByRole('link', {name: 'select this visit'}).last().click();
  await journal.observe('visit by link');
  await page.goto('/patients/patient-103');
  await journal.observe('patient without visits');
  await page.getByRole('link', {name: 'Add new sample'}).click();
  await journal.observe('new sample');
});

test.describe('with edits enabled', () => {
  test.use({editable: true});

  test('edit a patient', async ({page, journal}) => {
    await page.goto('/patients/patient-101');
    await journal.observe('patient');
    await edit(page, 'Fullname:');
    await journal.observe('edit the name');
    await fillParts(page, 'Fullname:', 'Testkirk,George');
    await journal.observe('new name');
    await page.locator('h1').click();
    await journal.observe('leave the name');
    await edit(page, 'DOB:');
    await fillDate(page, 'DOB:', '1973-3-23');
    await journal.observe('new date of birth');

    const mrns = group(page, 'MRNs:');
    await mrns.getByText('(edit)').click();
    await journal.observe('edit the MRNs');
    await mrns.locator('input').fill('10000002');
    await journal.observe('similar MRN');
    await mrns.locator('input').fill('6000x006');
    await mrns.locator('input').press('Enter');
    await journal.observe('added MRN with a letter');
    await mrns.getByText('(remove)').first().click();
    await journal.observe('removed MRN');
    await page.getByRole('button', {name: 'Reset'}).click();
    await journal.observe('reset');
  });

  test('an invalid date does not submit the previous one', async (
    {page, journal}
  ) => {
    await page.goto('/patients/patient-101');
    await edit(page, 'DOB:');
    await fillDate(page, 'DOB:', '02/30/1973');
    await journal.observe('invalid date');
    await edit(page, 'Fullname:');
    await fillParts(page, 'Fullname:', 'Testkirk,Jim');
    await page.locator('h1').click();
    await page.getByRole('button', {name: 'Apply'}).click();
    await journal.observe('not submitted');
    await fillDate(page, 'DOB:', '02/20/1973');
    await page.getByRole('button', {name: 'Apply'}).click();
    await expect(page.getByRole('button', {name: 'Apply'})).toHaveCount(0);
    await journal.observe('corrected');
  });

  test('merge and submit a patient', async ({page, journal}) => {
    await page.goto('/patients/patient-101');
    const mrns = group(page, 'MRNs:');
    await mrns.getByText('(edit)').click();
    await mrns.locator('input').fill('70000007');
    await mrns.getByRole('button', {name: '+'}).click();
    await mrns.getByText('(merge to)').first().click();
    await journal.observe('merge dialog');
    await choose(page, 'Merge to:', '20000002');
    await journal.observe('chosen target');
    await page.getByRole('button', {name: 'Save'}).click();
    await expect(page.locator('h2')).toHaveCount(0);
    await journal.observe('to be merged');
    await edit(page, 'Fullname:');
    await fillParts(page, 'Fullname:', 'testkirk,Jim');
    journal.confirmAnswer = false;
    await page.getByRole('button', {name: 'Apply'}).click();
    await journal.observe('not submitted because of a warning');
    await edit(page, 'Fullname:');
    await fillParts(page, 'Fullname:', 'Testkirk,Jim');
    await page.locator('h1').click();
    await page.getByRole('button', {name: 'Apply'}).click();
    await expect(page.getByRole('button', {name: 'Apply'})).toHaveCount(0);
    await journal.observe('applied');
  });

  test('close the merge dialog', async ({page, journal}) => {
    await page.goto('/patients/patient-101');
    const mrns = group(page, 'MRNs:');
    await mrns.getByText('(edit)').click();
    await mrns.getByText('(merge to)').first().click();
    await page.locator('button[name=close]').click();
    await expect(page.locator('h2')).toHaveCount(0);
    await mrns.getByText('(edit)').or(mrns.locator('input')).first().waitFor();
    await journal.observe('closed with the button');
  });

  test('edit a sample', async ({page, journal}) => {
    await page.goto('/patients/patient-101/visits/502/sample-902');
    await journal.observe('sample');
    await edit(page, 'Accession #:');
    await fillText(page, 'Accession #:', '26X-010VI0009');
    await page.locator('h1').click();
    await journal.observe('new accession number');
    await edit(page, 'Collected on:');
    await fillDate(page, 'Collected on:', '01/12/2026');
    await journal.observe('collected after it was received');
    await edit(page, 'Received on:');
    await fillDate(page, 'Received on:', '1/13/2026');
    await edit(page, 'Physician:');
    await journal.observe('edit the physician');
    await choose(page, 'Physician:', 'McCoy, Leonard', 'mccoy,l');
    await edit(page, 'Clinic:');
    await openSelect(page, 'Clinic:');
    await journal.observe('clinics');
    await choose(page, 'Clinic:', 'Starfleet Medical', 'Starf');
    await edit(page, 'MRN:');
    await choose(page, 'MRN:', '30000003');
    await edit(page, 'Laboratory notes:');
    await page.locator('textarea[name=labnotes]').fill('  New note.\nMore.  ');
    await page.locator('h1').click();
    await journal.observe('all changed');
    await page.getByRole('button', {name: 'Preview & Submit'}).click();
    const popup = await journal.observePopup('preview');
    await popup.getByRole('button', {name: 'Submit'}).click();
    await expect.poll(() => journal.server.db.visits.find(
      ({id}) => id === '502').mrid).toBe('30000003');
    await journal.observe('submitted');
    await journal.observePopup('submitted report');
  });

  test('approve a sample', async ({page, journal}) => {
    await page.goto('/patients/patient-101/visits/502/sample-903');
    await journal.observe('unamplifiable sample');
    await tick(page.locator('input[name=manually_approved]'));
    await journal.observe('to be approved');
    await page.getByRole('button', {name: 'Reset'}).click();
    await journal.observe('reset');
    await tick(page.locator('input[name=manually_approved]'));
    await page.getByRole('button', {name: 'Preview & Submit'}).click();
    const popup = await journal.observePopup('preview');
    await popup.getByRole('button', {name: 'Submit'}).click();
    await expect(page.getByText('This sample has been approved')).toBeVisible();
    await journal.observe('approved');
  });

  test('refresh the notes of a sample', async ({page, journal}) => {
    await page.goto('/patients/patient-101/visits/502/sample-902');
    journal.confirmAnswer = false;
    await page.getByTitle(/physician notes$/).click();
    await journal.observe('not confirmed');
    journal.confirmAnswer = true;
    await page.getByTitle(/physician notes$/).click();
    await expect(page.getByText('Additional drug-resistance')).toBeVisible();
    await journal.observe('refreshed');
  });
});

test('view a sample', async ({page, journal}) => {
  await page.goto('/patients/patient-101/visits/502/sample-902');
  await journal.observe('read only');
  await page.getByRole('button', {name: 'Detail...'}).click();
  await journal.observe('sequence');
  await page.locator('button[name=close]').click();
  await expect(page.locator('textarea[name=sequence]')).toHaveCount(0);
  await page.getByRole('link', {name: 'select', exact: true}).click();
  await journal.observe('other sample');
  await page.getByRole('link', {name: 'Download Report'})
    .or(page.getByRole('button', {name: 'Download Report'})).click();
  await journal.observe('reports');
  await page.goto('/patients/patient-102/visits/503');
  await journal.observe('archived sample');
});

test('redirect after a submission', async ({page, journal}) => {
  await page.goto('/patients/patient-101/visits/501?redirect_to_new=yes');
  await expect(page.getByText('The page will be redirect')).toBeVisible();
  await page.getByRole('link', {name: 'Click here'}).click();
  await journal.observe('cancelled');
  await page.goto('/patients/patient-101/visits/501?redirect_to_new=yes');
  await expect(page).toHaveURL(/new-sample/, {timeout: 9000});
  await journal.observe('redirected');
});

test('patient reports', async ({page, journal}) => {
  await page.goto('/patients/patient-101/visits/502/sample-902/reports');
  await journal.observe('reports');
  journal.confirmAnswer = false;
  await page.getByRole('button', {name: 'Generate Report'}).click();
  await journal.observe('not confirmed');
  journal.confirmAnswer = true;
  await tick(page.locator('input[name=is_regenerated_report]'), false);
  await page.getByRole('button', {name: 'Generate Report'}).click();
  await expect(page.locator('tbody tr')).toHaveCount(3);
  await journal.observe('generated');
});

test.describe('with edits enabled', () => {
  test.use({editable: true});

  test('delete a report', async ({page, journal}) => {
    await page.goto('/patients/patient-101/visits/502/sample-902/reports');
    await journal.observe('reports');
    await page.locator('button[title="Delete this report"]').last().click();
    await expect(page.locator('tbody tr')).toHaveCount(1);
    await journal.observe('deleted');
  });
});
