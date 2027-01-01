const {test, expect} = require('../fixtures');

test('query again after an error of the server', async (
  {page, journal, server}
) => {
  await page.goto('/');
  await journal.settle();
  let failures = 0;
  server.fail = () => failures ++ < 1 ? {status: 503, body: 'Busy'} : null;
  await page.getByRole('link', {name: 'List/search patients'}).click();
  await expect(page.locator('h1')).toHaveText('Patient list');
  await journal.observe('patients');
});
