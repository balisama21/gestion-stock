const { chromium } = require(
  process.env.PLAYWRIGHT_MODULE ||
    "C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1207-868-0_26.1207.868.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/playwright",
);
const fs = require("fs");
(async () => {
  const browser = await chromium.launch({
    headless: true,
    args: ["--no-proxy-server"],
    executablePath: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  });
  const checks = [];
  for (const width of [320, 390, 1440]) {
    const context = await browser.newContext({
      viewport: { width, height: 844 },
      hasTouch: width < 1024,
      isMobile: width < 1024,
    });
    const page = await context.newPage();
    await page.goto("http://127.0.0.1:3104/settings-preview/?role=admin");
    await page.getByRole("searchbox").waitFor();
    const initial = await page.evaluate(() => document.activeElement?.tagName);
    if (initial === "INPUT") throw Error("Recherche sélectionnée à ouverture " + width);
    await page.getByRole("button", { name: /Listes Catégories/ }).click();
    await page.getByLabel("Nouvelle valeur").waitFor();
    if (width < 1024) {
      await page.getByRole("button", { name: "Tous les réglages", exact: true }).tap();
      await page.waitForFunction(() => document.activeElement?.tagName === "H1");
      checks.push({ width, returnFocus: "H1", unsolicitedInputFocus: false });
      await page.getByRole("searchbox").tap();
      await page.getByRole("searchbox").fill("logo");
      if (!(await page.getByRole("searchbox").evaluate((e) => document.activeElement === e)))
        throw Error("Toucher ne sélectionne pas la recherche");
      await page.getByRole("button", { name: /Ma boutique/ }).waitFor();
      checks.push({ width, directTapAndTyping: true });
    } else {
      await page.getByRole("searchbox").click();
      await page.keyboard.type("logo");
      await page.getByRole("button", { name: /Ma boutique/ }).waitFor();
      checks.push({ width, desktopTyping: true });
    }
    await context.close();
  }
  fs.writeFileSync("artifacts/settings-preview/focus-checks.json", JSON.stringify(checks, null, 2));
  console.log(JSON.stringify(checks));
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
