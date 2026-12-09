const { chromium } = require(
  process.env.PLAYWRIGHT_MODULE ||
    "C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1207-868-0_26.1207.868.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/playwright",
);
const fs = require("fs");
const out = "artifacts/settings-preview";
fs.mkdirSync(out, { recursive: true });
(async () => {
  const browser = await chromium.launch({
    headless: true,
    args: ["--no-proxy-server"],
    executablePath: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  });
  const page = await browser.newPage();
  page.setDefaultNavigationTimeout(180000);
  page.setDefaultTimeout(45000);
  const errors = [],
    checks = [];
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.log("ERROR", e.message);
  });
  // La CSP du banc interdit les connexions externes.
  const base = "http://127.0.0.1:3103/settings-preview/";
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
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const dark of [false, true]) {
      for (const section of sections) {
        await page.goto(`${base}?section=${section}&role=admin${dark ? "&sombre" : ""}`);
        await page.getByRole("heading", { name: "Paramètres", exact: true }).waitFor();
        await page.waitForTimeout(80);
        console.log(width, dark, section);
        const overflow = await page.evaluate(() => ({
          width: innerWidth,
          scroll: document.documentElement.scrollWidth,
          offenders: [...document.querySelectorAll("main *")]
            .filter((e) => {
              const r = e.getBoundingClientRect();
              return r.width && r.right > innerWidth + 1;
            })
            .slice(0, 8)
            .map((e) => ({ tag: e.tagName, cls: e.className, text: e.textContent.slice(0, 70) })),
        }));
        checks.push({
          width,
          dark,
          section,
          overflow: overflow.scroll > width,
          details: overflow.scroll > width ? overflow : undefined,
        });
        if (!dark && ["boutique", "documents", "equipe"].includes(section) && width !== 320)
          await page.screenshot({ path: `${out}/${section}-${width}.png`, fullPage: false });
        if (dark && section === "boutique" && width === 390)
          await page.screenshot({ path: `${out}/boutique-390-sombre.png` });
      }
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base);
  await page.getByRole("searchbox").waitFor();
  await page.screenshot({ path: `${out}/navigation-390.png` });
  await page.getByRole("searchbox").fill("logo");
  await page.getByRole("button", { name: /Ma boutique/ }).click();
  await page.getByLabel("Nom de la boutique", { exact: true }).fill("Atelier modifié");
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await page.getByText("Modifications enregistrées", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Tous les réglages", exact: true }).click();
  await page.getByRole("button", { name: /Ma boutique/ }).click();
  if (
    (await page.getByLabel("Nom de la boutique", { exact: true }).inputValue()) !==
    "Atelier modifié"
  )
    throw new Error("Valeur non conservée");
  await page.getByLabel("Simuler un échec").check();
  await page.getByLabel("Nom de la boutique", { exact: true }).fill("Ne doit pas être enregistré");
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await page.getByText(/Échec simulé : aucune modification/).waitFor();
  await page.getByRole("button", { name: "Annuler", exact: true }).click();
  if (
    (await page.getByLabel("Nom de la boutique", { exact: true }).inputValue()) !==
    "Atelier modifié"
  )
    throw new Error("Échec a modifié la valeur");
  await page.goto(`${base}?section=champs&role=collaborateur`);
  await page.getByRole("heading", { name: "Mon compte", exact: true }).waitFor();
  if (await page.getByLabel("Nom de la boutique", { exact: true }).count())
    throw new Error("Accès interdit monté");
  await page.goto(`${base}?section=paiement&sans-abonnement`);
  await page.getByRole("heading", { name: "Mon compte", exact: true }).waitFor();
  await page.goto(`${base}?section=vocabulaire`);
  await page.getByRole("button", { name: "Réafficher Clients", exact: true }).click();
  await page.getByText("Modification enregistrée.", { exact: true }).waitFor();
  if (await page.getByRole("button", { name: "Réafficher Clients", exact: true }).count())
    throw new Error("Module toujours masqué");
  await page.goto(`${base}?fiche`);
  if ((await page.locator('input[value="DOS-0042"]').count()) !== 1) throw new Error("Champ perdu");
  await page.goto(base);
  await page.keyboard.press("Tab");
  const keyboard = await page.evaluate(() => document.activeElement?.tagName);
  fs.writeFileSync(
    `${out}/checks.json`,
    JSON.stringify(
      {
        checks,
        errors,
        keyboard,
        flows: "save/reopen/failure/unauthorized/brand/restore/field passed",
      },
      null,
      2,
    ),
  );
  console.log(
    JSON.stringify({
      checked: checks.length,
      overflows: checks.filter((c) => c.overflow),
      errors,
      keyboard,
    }),
  );
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
