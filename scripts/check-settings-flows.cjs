const { chromium } = require(
  process.env.PLAYWRIGHT_MODULE ||
    "C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1207-868-0_26.1207.868.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/playwright",
);
const assert = require("node:assert/strict");
const fs = require("fs");
(async () => {
  const browser = await chromium.launch({
    headless: true,
    args: ["--no-proxy-server"],
    executablePath: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const base = "http://127.0.0.1:3103/settings-preview/";
    await page.goto(base + "?section=boutique");
    const name = page.getByLabel("Nom de la boutique", { exact: true });
    await name.fill("Atelier enregistré");
    await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
    await page.getByText("Modifications enregistrées", { exact: true }).waitFor();
    assert.equal(await page.getByLabel("Téléphone", { exact: true }).inputValue(), "034 00 000 00");
    await page.getByLabel("Boutique fictive", { exact: true }).selectOption("demo-b");
    assert.equal(await name.inputValue(), "Boutique Tana");
    assert.equal(await page.getByLabel("Téléphone", { exact: true }).inputValue(), "032 00 000 00");
    await name.fill("Brouillon à abandonner");
    await page.getByLabel("Boutique fictive", { exact: true }).selectOption("demo-a");
    assert.equal(await name.inputValue(), "Atelier enregistré");
    await page.getByLabel("Boutique fictive", { exact: true }).selectOption("demo-b");
    assert.equal(await name.inputValue(), "Boutique Tana");
    await page.goto(base);
    const search = page.getByRole("searchbox");
    await search.focus();
    await search.fill("équipe");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await page.getByRole("heading", { name: "Équipe", exact: true }).waitFor();
    await page.getByRole("button", { name: "Tous les réglages", exact: true }).focus();
    await page.keyboard.press("Enter");
    await search.waitFor();
    await page.waitForFunction(() => document.activeElement?.getAttribute("type") === "search");
    fs.writeFileSync(
      "artifacts/settings-preview/flows.json",
      JSON.stringify(
        {
          storeSwitch: true,
          neighborUnchanged: true,
          otherStoreUnchanged: true,
          draftReset: true,
          keyboardSearchEnterBackFocus: true,
        },
        null,
        2,
      ),
    );
    console.log(
      "PASS: boutiques distinctes, brouillon réinitialisé, réglage voisin intact, recherche et retour au clavier.",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
