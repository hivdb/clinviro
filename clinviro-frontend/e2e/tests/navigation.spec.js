const {test, expect} = require('../fixtures');
const {fillText} = require('../form');

test('home and unknown pages', async ({page, journal}) => {
  await page.goto('/');
  await journal.observe('home');
  await page.getByRole('link', {name: 'List/search patients'}).click();
  await journal.observe('patients');
  await page.goBack();
  await journal.observe('back');
  await page.getByRole('link', {name: 'Add new patient sample'}).click();
  await journal.observe('new sample');
  await page.goto('/patients/nothing/here');
  await journal.observe('not found');
});

test('sign in and out', async ({page, journal, server}) => {
  server.db.authenticated = false;
  await page.goto('/patients?name_fuzzymatch=kirk&first=20');
  await journal.observe('redirected');
  await fillText(page, 'Email:', 'Spock@example.com');
  await fillText(page, 'Password:', 'illogical');
  await page.getByRole('button', {name: 'Sign in'}).click();
  await journal.observe('wrong password');
  await fillText(page, 'Password:', 'fascinating');
  await page.locator('input[name=password]').press('Enter');
  await journal.observe('enter does not submit');
  await page.getByRole('button', {name: 'Sign in'}).click();
  await expect(page.locator('h1')).toHaveText('Patient list');
  await journal.observe('signed in');
  await page.getByRole('link', {name: 'Sign out'}).click();
  await journal.observe('signed out');
  await page.getByRole('link', {name: 'Home', exact: true}).click();
  await journal.observe('home needs to sign in');
});

test('settings', async ({page, journal, context}) => {
  const editCookie = async () => (await context.cookies())
    .filter(({name}) => name === '__enabledEdits')
    .map(({value, path}) => [value, path]);

  await page.goto('/users/self/settings');
  await journal.observe('settings');
  journal.confirmAnswer = false;
  await page.getByRole('button', {name: 'Enable edit operations'}).click();
  await journal.observe('not confirmed');
  journal.confirmAnswer = true;
  await page.getByRole('button', {name: 'Enable edit operations'}).click();
  await journal.observe('enabled');
  expect(await editCookie()).toEqual([['true', '/']]);
  await page.goto('/patients');
  await journal.observe('patients can be edited');
  await page.goto('/users/self/settings');
  await page.getByRole('button', {name: 'Disable edit operations'}).click();
  await journal.observe('disabled');
  expect(await editCookie()).toEqual([['false', '/']]);
});

for (const [name, url] of [
  ['patient', '/depot/patient-902b.json'],
  ['unamplifiable sample', '/depot/patient-903.json'],
  ['positive control', '/depot/posctl-301.json'],
  ['proficiency sample', '/depot/profsample-401.json'],
  ['missing', '/depot/nothing.json']
]) {
  test(`QC report of ${name}`, async ({page, journal}) => {
    await page.goto(`/quality-control-report?data_url=${url}`);
    await journal.observe('report');
  });
}
