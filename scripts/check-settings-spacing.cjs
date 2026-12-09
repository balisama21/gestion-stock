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
  const page = await browser.newPage();
  const errors = [],
    checks = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const sections = [
    "compte",
    "securite",
    "notifications",
    "preferences",
    "boutique",
    "documents",
    "categories",
    "prix",
    "rappels",
    "alertes-stock",
    "equipe",
    "paiement",
    "metier",
    "inspiration",
    "phrases",
    "photos-haut",
    "photos-sections",
    "ia",
  ];
  for (const width of [320, 390, 1440])
    for (const dark of [false, true])
      for (const section of sections) {
        await page.setViewportSize({ width, height: 844 });
        await page.goto(
          `http://127.0.0.1:3104/settings-preview/?role=admin&section=${section}&listes${dark ? "&sombre" : ""}`,
        );
        await page.locator(".settings-shell").waitFor();
        await page.waitForTimeout(100);
        const result = await page.evaluate(() => ({
          overflow: document.documentElement.scrollWidth > innerWidth,
          content: [...document.querySelectorAll(".settings-content")].map((e) => ({
            padding: getComputedStyle(e).paddingLeft,
            width: e.clientWidth,
          })),
        }));
        checks.push({ width, dark, section, ...result });
        if (section === "categories") {
          await page.getByLabel("Nouvelle valeur").waitFor();
          await page.locator(".settings-section").first().scrollIntoViewIfNeeded();
          await page.screenshot({
            path: `artifacts/settings-preview/listes-espacement-${width}${dark ? "-sombre" : ""}.png`,
          });
          if (width === 390 && !dark) {
            await page.getByLabel("Nouvelle valeur").scrollIntoViewIfNeeded();
            await page.screenshot({ path: "artifacts/settings-preview/listes-formulaire-390.png" });
          }
        }
      }
  fs.writeFileSync(
    "artifacts/settings-preview/spacing-checks.json",
    JSON.stringify({ checks, errors }, null, 2),
  );
  console.log(
    JSON.stringify({ pages: checks.length, overflow: checks.filter((c) => c.overflow), errors }),
  );
  await browser.close();
  if (errors.length || checks.some((c) => c.overflow)) process.exitCode = 1;
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
