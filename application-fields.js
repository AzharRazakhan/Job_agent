export const firstNameSelector = '#first_name, #first-name, input[name="first_name"]';

export async function fillBasicFields(page, profile) {
  for (const [selector, value] of [
    [firstNameSelector, profile.firstName],
    ['#last_name, #last-name, input[name="last_name"]', profile.lastName],
    ['#email, input[name="email"], input[type="email"]', profile.email],
  ]) {
    await page.locator(selector).filter({ visible: true }).first().fill(value);
  }
  const phone = page.locator('#phone, input[name="phone"], input[type="tel"]').filter({ visible: true }).first();
  if (await phone.count()) await phone.fill(profile.phone || "");
  const resume = page.locator('input[type="file"][name*="resume"], input[type="file"][id*="resume"]');
  await (await resume.count() ? resume.first() : page.locator('input[type="file"]').first()).setInputFiles(profile.resumePath);
}

export async function missingRequiredFields(page) {
  return page.locator('input, select, textarea').evaluateAll((fields) => fields
    .filter((field) => field.type !== 'hidden' && field.type !== 'file'
      && !field.disabled && field.getClientRects().length
      && (field.required || field.getAttribute('aria-required') === 'true')
      && !field.checkValidity())
    .map((field) => field.labels?.[0]?.textContent?.trim() || field.name || field.id));
}
