import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { fillBasicFields, missingRequiredFields } from "./application-fields.js";

test("fills legacy and employer-hosted layouts; detects required questions", async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    for (const prefix of ["", "edit-"]) {
      await page.setContent(`<form>
        <input id="${prefix}first_name" name="first_name" required>
        <input name="last_name" required><input name="email" type="email" required>
        <input name="phone"><input type="file" name="files[resume]">
        <label for="auth">Work authorization</label>
        <select id="auth" required><option value="">Choose</option><option value="yes">Yes</option></select>
        <label for="consent">Consent</label><input id="consent" type="checkbox" required>
      </form>`);
      await fillBasicFields(page, {firstName:"Test",lastName:"Candidate",email:"test@example.com",phone:"1234567890",resumePath:"package.json"});
      assert.equal(await page.locator('[name="first_name"]').inputValue(), "Test");
      assert.equal(await page.locator('[type="file"]').evaluate((input) => input.files[0].name), "package.json");
      assert.deepEqual(await missingRequiredFields(page), ["Work authorization", "Consent"]);
      await page.locator('#auth').selectOption('yes');
      await page.locator('#consent').check();
      assert.deepEqual(await missingRequiredFields(page), []);
    }
  } finally { await browser.close(); }
});
