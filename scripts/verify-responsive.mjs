import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright";

const HOST = "127.0.0.1";
const PORT = Number(process.env.RESPONSIVE_VERIFY_PORT ?? 44181);
const BASE_URL = `http://${HOST}:${PORT}`;
const PREVIEW_TIMEOUT_MS = 30_000;
const PREVIEW_STOP_TIMEOUT_MS = 5_000;
const VITE_CLI = fileURLToPath(new URL("../node_modules/vite/bin/vite.js", import.meta.url));

const pages = [
  { name: "home", hash: "" },
  { name: "writing", hash: "#writing" },
  { name: "projects", hash: "#projects" },
  { name: "design", hash: "#design" },
  { name: "health", hash: "#health" },
  { name: "resume", hash: "#resume" },
  { name: "contact", hash: "#contact" }
];

const viewports = [
  { name: "mobile", width: 390, height: 844, isMobile: true },
  { name: "desktop", width: 1440, height: 1000, isMobile: false }
];

function startPreview() {
  return spawn(process.execPath, [VITE_CLI, "preview", "--host", HOST, "--port", String(PORT), "--strictPort"], {
    cwd: process.cwd(),
    env: { ...process.env, NO_UPDATE_NOTIFIER: "1" },
    shell: false,
    stdio: ["ignore", "pipe", "pipe"]
  });
}

function assertPreviewPortAvailable() {
  return new Promise((resolve, reject) => {
    const probe = createServer();

    probe.once("error", (error) => {
      reject(new Error(`Preview port ${PORT} is unavailable before verification: ${error.message}`));
    });
    probe.listen(PORT, HOST, () => {
      probe.close((error) => {
        if (error) {
          reject(error);
          return;
        }
        resolve();
      });
    });
  });
}

function waitForProcessExit(child, timeoutMs) {
  if (child.exitCode !== null || child.signalCode !== null) {
    return Promise.resolve(true);
  }

  return Promise.race([
    new Promise((resolve) => child.once("exit", () => resolve(true))),
    delay(timeoutMs).then(() => false)
  ]);
}

async function stopPreview(preview) {
  if (preview.exitCode !== null || preview.signalCode !== null) {
    return;
  }

  preview.kill("SIGTERM");
  if (await waitForProcessExit(preview, PREVIEW_STOP_TIMEOUT_MS)) {
    return;
  }

  preview.kill("SIGKILL");
  await waitForProcessExit(preview, PREVIEW_STOP_TIMEOUT_MS);
}

async function waitForPreview(preview) {
  const startedAt = Date.now();

  while (Date.now() - startedAt < PREVIEW_TIMEOUT_MS) {
    if (preview.exitCode !== null || preview.signalCode !== null) {
      throw new Error(`Preview process exited before becoming ready (exit ${preview.exitCode ?? preview.signalCode}).`);
    }

    try {
      const response = await fetch(BASE_URL);
      if (response.ok) {
        return;
      }
    } catch {
      // Preview server is still starting.
    }

    await delay(500);
  }

  throw new Error(`Preview server did not become ready at ${BASE_URL}`);
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function verifyPage(browser, viewport, pageTarget) {
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    isMobile: viewport.isMobile
  });

  try {
    const page = await context.newPage();
    const errors = [];

    page.on("pageerror", (error) => {
      errors.push(error.stack ?? error.message);
    });
    page.on("console", (message) => {
      if (message.type() === "error") {
        errors.push(message.text());
      }
    });

    await page.goto(`${BASE_URL}/?qa=responsive-${viewport.name}-${pageTarget.name}${pageTarget.hash}`, {
      waitUntil: "networkidle"
    });

    const result = await page.evaluate(({ viewportName, pageTargetName }) => {
      const app = document.querySelector("#app");
      const expectedNav = document.querySelector(`[data-responsive-nav="${viewportName}"]`);
      const navStyle = expectedNav ? window.getComputedStyle(expectedNav) : null;
      const navRect = expectedNav?.getBoundingClientRect();
      const visibleNavLinks = expectedNav
        ? [...expectedNav.querySelectorAll("a, button, [data-page-link]")].filter((element) => {
            const style = window.getComputedStyle(element);
            const rect = element.getBoundingClientRect();
            return style.display !== "none" && style.visibility !== "hidden" && rect.width > 0 && rect.height > 0;
          }).length
        : 0;
      const navControlsAreSemantic = expectedNav
        ? [...expectedNav.querySelectorAll("[data-page-link]")].every((element) => element.matches("a, button"))
        : false;
      const homeQuickLinks = [...document.querySelectorAll("[data-home-quick-link]")];
      const homeQuickLinksAreAccessible =
        homeQuickLinks.length === 0 ||
        homeQuickLinks.every((element) => element.matches("a, button") && element.getAttribute("aria-label"));
      const homeQuickLinksUseSharedIcons =
        pageTargetName !== "home" ||
        homeQuickLinks.every((element) => {
          const page = element.getAttribute("data-home-quick-link-page");
          const icon = element.querySelector(".material-symbols-outlined")?.textContent?.trim();
          const expectedIcons = { projects: "hub", writing: "article", contact: "contact_mail" };

          return expectedIcons[page] === icon && Boolean(element.querySelector("[data-home-quick-link-label]"));
        });
      const assistantFocusControlIsClear =
        pageTargetName !== "home" ||
        (() => {
          const focusSelect = document.querySelector("[data-mode-select]");
          const modeButtons = document.querySelectorAll("[data-mode-id]");
          const expectedModes = ["profile", "fit", "evidence", "projects", "writing", "health", "resume"];

          return (
            focusSelect?.matches("select") &&
            focusSelect.getAttribute("aria-label") === "Assistant focus" &&
            modeButtons.length === 0 &&
            [...focusSelect.options].map((option) => option.value).join(",") === expectedModes.join(",")
          );
        })();
      const homeComposerIsAccessible =
        pageTargetName !== "home" ||
        Boolean(
          document.querySelector('[data-home-input][aria-label]') &&
            document.querySelector('[data-home-submit][aria-label]')
        );
      const brandLockup = document.querySelector("[data-brand-lockup]");
      const brandStyle = brandLockup ? window.getComputedStyle(brandLockup) : null;
      const brandRect = brandLockup?.getBoundingClientRect();
      const brandLockupIsVisible = Boolean(
        brandStyle &&
          brandRect &&
          brandStyle.display !== "none" &&
          brandStyle.visibility !== "hidden" &&
          brandRect.width > 0 &&
          brandRect.height > 0
      );
      const brandCopyIsCorrect =
        brandLockup?.querySelector("[data-brand-name]")?.textContent?.trim() === "James AI" &&
        brandLockup?.querySelector("[data-brand-tagline]")?.textContent?.trim() === "An AI-powered living resume";
      const homeIdentityTitleIsCorrect =
        pageTargetName !== "home" || document.querySelector("[data-home-identity-title]")?.textContent?.trim() === "Agentic Engineer";
      const homeEvidenceCards = [...document.querySelectorAll("[data-home-evidence-card]")];
      const homeEvidenceAffordancesAreHonest = homeEvidenceCards.every((card) => {
        const hasUrl = card.getAttribute("data-evidence-link") === "true";
        const icon = card.querySelector(".material-symbols-outlined")?.textContent?.trim();

        return hasUrl
          ? card.matches("a[href]") && icon === "open_in_new"
          : card.matches("article") && icon !== "open_in_new";
      });
      const interactiveTargets = document.querySelectorAll("button, a, input, textarea, [data-page-link]");
      const widthOverflow = document.documentElement.scrollWidth - window.innerWidth;

      return {
        bodyTextLength: document.body.innerText.trim().length,
        appExists: Boolean(app),
        interactiveTargetCount: interactiveTargets.length,
        expectedNavExists: Boolean(expectedNav),
        expectedNavVisible: Boolean(
          navStyle &&
            navRect &&
            navStyle.display !== "none" &&
            navStyle.visibility !== "hidden" &&
            navRect.width > 0 &&
            navRect.height > 0
        ),
        visibleNavLinks,
        navControlsAreSemantic,
        homeQuickLinksAreAccessible,
        homeQuickLinksUseSharedIcons,
        assistantFocusControlIsClear,
        homeComposerIsAccessible,
        brandLockupIsVisible,
        brandCopyIsCorrect,
        homeIdentityTitleIsCorrect,
        homeEvidenceAffordancesAreHonest,
        widthOverflow
      };
    }, { viewportName: viewport.name, pageTargetName: pageTarget.name });

    assert(errors.length === 0, `${viewport.name}/${pageTarget.name} browser errors: ${errors.join(" | ")}`);
    assert(result.appExists, `${viewport.name}/${pageTarget.name} did not render #app`);
    assert(result.bodyTextLength > 100, `${viewport.name}/${pageTarget.name} rendered too little visible text`);
    assert(result.interactiveTargetCount > 0, `${viewport.name}/${pageTarget.name} has no interactive targets`);
    assert(result.expectedNavExists, `${viewport.name}/${pageTarget.name} missing expected navigation`);
    assert(result.expectedNavVisible, `${viewport.name}/${pageTarget.name} expected navigation is not visible`);
    assert(result.visibleNavLinks > 0, `${viewport.name}/${pageTarget.name} expected navigation has no visible controls`);
    assert(result.navControlsAreSemantic, `${viewport.name}/${pageTarget.name} navigation includes non-semantic controls`);
    assert(result.homeQuickLinksAreAccessible, `${viewport.name}/${pageTarget.name} home quick links are not accessible controls`);
    assert(result.homeQuickLinksUseSharedIcons, `${viewport.name}/${pageTarget.name} home quick links do not use shared page icons and labels`);
    assert(result.assistantFocusControlIsClear, `${viewport.name}/${pageTarget.name} assistant focus controls are duplicated or unclear`);
    assert(result.homeComposerIsAccessible, `${viewport.name}/${pageTarget.name} home composer is missing accessible labels`);
    assert(result.brandLockupIsVisible, `${viewport.name}/${pageTarget.name} brand lockup is missing or hidden`);
    assert(result.brandCopyIsCorrect, `${viewport.name}/${pageTarget.name} brand copy is incorrect`);
    assert(result.homeIdentityTitleIsCorrect, `${viewport.name}/${pageTarget.name} home identity title is incorrect`);
    assert(result.homeEvidenceAffordancesAreHonest, `${viewport.name}/${pageTarget.name} evidence cards imply unavailable links`);
    assert(result.widthOverflow <= 2, `${viewport.name}/${pageTarget.name} has horizontal overflow of ${result.widthOverflow}px`);
  } finally {
    await context.close();
  }
}

async function verifyHomeQuickLinkInteraction(browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });

  try {
    const page = await context.newPage();
    await page.goto(`${BASE_URL}/?qa=responsive-quick-links`, { waitUntil: "networkidle" });

    for (const pageName of ["projects", "writing", "contact"]) {
      const quickLink = page.locator(`[data-home-quick-link-page="${pageName}"]`);
      const label = quickLink.locator("[data-home-quick-link-label]");

      await quickLink.scrollIntoViewIfNeeded();
      await quickLink.hover();
      await page.waitForFunction((element) => getComputedStyle(element).opacity === "1", await label.elementHandle());
      assert(await quickLink.evaluate((element) => getComputedStyle(element).boxShadow !== "none"), `${pageName} quick-link has no hover glow`);

      await quickLink.focus();
      await page.waitForFunction((element) => getComputedStyle(element).opacity === "1", await label.elementHandle());

      await page.mouse.move(0, 0);
      await quickLink.evaluate((element) => element.blur());
      await page.waitForFunction((element) => getComputedStyle(element).opacity === "0", await label.elementHandle());
    }
  } finally {
    await context.close();
  }
}

async function verifyAudioGuide(browser) {
  const mobileContext = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });

  try {
    const mobilePage = await mobileContext.newPage();

    await mobilePage.goto(`${BASE_URL}/?qa=responsive-audio-mobile#design`, { waitUntil: "networkidle" });

    const mobileInitial = await mobilePage.evaluate(() => {
      const dock = document.querySelector('aside[aria-label="Audio guide player"]');
      const nav = document.querySelector('[data-responsive-nav="mobile"]');
      const dockRect = dock?.getBoundingClientRect();
      const navRect = nav?.getBoundingClientRect();
      return {
        hasDock: Boolean(dock),
        overlapsNav: Boolean(dockRect && navRect && dockRect.bottom > navRect.top)
      };
    });

    assert(mobileInitial.hasDock, "mobile audio guide dock is missing on first visit");
    assert(!mobileInitial.overlapsNav, "mobile audio guide dock overlaps bottom navigation");

    await mobilePage.click('[data-audio-guide-action="close"]');

    const mobileClosed = await mobilePage.evaluate(() => {
      const launcher = document.querySelector('[data-audio-guide-action="open"]');
      const nav = document.querySelector('[data-responsive-nav="mobile"]');
      const launcherRect = launcher?.getBoundingClientRect();
      const navRect = nav?.getBoundingClientRect();
      return {
        hasLauncher: Boolean(launcher),
        launcherDisplay: launcher ? getComputedStyle(launcher).display : null,
        overlapsNav: Boolean(launcherRect && navRect && launcherRect.bottom > navRect.top)
      };
    });

    assert(mobileClosed.hasLauncher, "mobile audio guide launcher is missing after close");
    assert(mobileClosed.launcherDisplay !== "none", "mobile audio guide launcher is hidden after close");
    assert(!mobileClosed.overlapsNav, "mobile audio guide launcher overlaps bottom navigation");

    await mobilePage.click('[data-audio-guide-action="open"]');
    assert(await mobilePage.locator('[role="dialog"][aria-labelledby="audio-guide-title"]').isVisible(), "mobile audio guide prompt does not reopen");
  } finally {
    await mobileContext.close();
  }

  const desktopContext = await browser.newContext({ viewport: { width: 1440, height: 1000 } });

  try {
    const desktopPage = await desktopContext.newPage();

    await desktopPage.goto(`${BASE_URL}/?qa=responsive-audio-desktop`, { waitUntil: "networkidle" });
    const visibleDesktopDocks = await desktopPage.evaluate(
      () =>
        [...document.querySelectorAll('aside[aria-label="Audio guide player"]')].filter(
          (element) => getComputedStyle(element).display !== "none"
        ).length
    );
    assert(visibleDesktopDocks === 1, `expected one visible desktop audio guide dock, found ${visibleDesktopDocks}`);

    await desktopPage.click('[data-audio-guide-action="close"]');
    const visibleDesktopLaunchers = await desktopPage.evaluate(
      () =>
        [...document.querySelectorAll('[data-audio-guide-action="open"]')].filter(
          (element) => getComputedStyle(element).display !== "none"
        ).length
    );
    assert(visibleDesktopLaunchers === 1, `expected one visible desktop audio guide launcher, found ${visibleDesktopLaunchers}`);

    await desktopPage.locator('[data-audio-guide-action="open"]:visible').click();
    assert(await desktopPage.locator('[role="dialog"][aria-labelledby="audio-guide-title"]').isVisible(), "desktop audio guide prompt does not reopen");
  } finally {
    await desktopContext.close();
  }
}

async function verifyResumeViewer(browser) {
  for (const viewport of viewports) {
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      isMobile: viewport.isMobile
    });

    try {
      const page = await context.newPage();
      const errors = [];

      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => {
        if (message.type() === "error") {
          errors.push(message.text());
        }
      });

      await page.goto(`${BASE_URL}/?qa=responsive-resume-${viewport.name}#resume`, { waitUntil: "networkidle" });
      await page.waitForSelector("[data-resume-viewer]");
      await page.waitForFunction(
        () => [...document.querySelectorAll("[data-resume-page]")].every((image) => image.complete && image.naturalWidth > 0)
      );

      const result = await page.evaluate(() => {
        const viewer = document.querySelector("[data-resume-viewer]");
        const download = document.querySelector("[data-resume-download]");
        const pages = [...document.querySelectorAll("[data-resume-page]")];

        return {
          viewerVisible: Boolean(viewer && viewer.getBoundingClientRect().height > 0),
          pageCount: pages.length,
          pagesLoaded: pages.every((image) => image.complete && image.naturalWidth > 0),
          pageLinksAreSemantic: [...document.querySelectorAll("[data-resume-page-link]")].every((link) => link.matches("a[href]")),
          downloadHref: download?.getAttribute("href"),
          downloadName: download?.getAttribute("download"),
          operationalIdentityVisible: document.body.innerText.includes("Operational Identity"),
          pageTitle: document.title,
          widthOverflow: document.documentElement.scrollWidth - window.innerWidth
        };
      });

      assert(errors.length === 0, `${viewport.name}/resume browser errors: ${errors.join(" | ")}`);
      assert(result.viewerVisible, `${viewport.name}/resume viewer is not visible`);
      assert(result.pageCount === 2, `${viewport.name}/resume expected 2 pages, found ${result.pageCount}`);
      assert(result.pagesLoaded, `${viewport.name}/resume page images did not load`);
      assert(result.pageLinksAreSemantic, `${viewport.name}/resume full-size page links are not semantic anchors`);
      assert(result.downloadHref === "/resume/James-Lane-Resume.pdf", `${viewport.name}/resume download targets the wrong file`);
      assert(result.downloadName === "James-Lane-Resume.pdf", `${viewport.name}/resume download filename is incorrect`);
      assert(!result.operationalIdentityVisible, `${viewport.name}/resume still shows the operational identity panel`);
      assert(result.pageTitle === "James AI | Resume", `${viewport.name}/resume page title is incorrect`);
      assert(result.widthOverflow <= 2, `${viewport.name}/resume has horizontal overflow of ${result.widthOverflow}px`);

      await page.goto(`${BASE_URL}/?qa=responsive-resume-focus-${viewport.name}`, { waitUntil: "networkidle" });
      await page.selectOption("[data-mode-select]", "resume");
      await page.waitForSelector("[data-resume-viewer]");
      assert(await page.locator("[data-resume-download]").isVisible(), `${viewport.name}/resume assistant focus no longer exposes the PDF download`);
      for (const mode of ["resume", "profile"]) {
        await page.selectOption("[data-mode-select]", mode);
        const input = page.locator("[data-home-input]");
        const history = page.locator("[data-home-history]");
        await input.fill("What technical skills are on James's resume?");
        await input.press("Enter");
        await history.getByText(/Playwright/).first().waitFor();
        const answer = await history.innerText();
        for (const term of ["model evaluation", "Codex", "React.js", "Godot", "PostgreSQL", "Cloud Run", "pytest"]) {
          assert(answer.includes(term), mode + " missing skill: " + term);
        }
        await input.fill("Was the claims assistant pilot 98% accurate?");
        await input.press("Enter");
        await history.getByText(/No measured pilot accuracy is documented/).first().waitFor();
        assert((await history.innerText()).includes("not the pilot"), "Claims accuracy misattributed");
      }
      await page.goto(BASE_URL + "/#projects", { waitUntil: "networkidle" });
      for (const repo of ["Conquestlands", "ai-audio-capability-lab"]) {
        const card = page.locator('article[data-open-url="https://github.com/Angry-TacoZ/' + repo + '"]');
        assert(await card.isVisible() && /GitHub/i.test(await card.innerText()), repo + " repository card missing");
      }
    } finally {
      await context.close();
    }
  }
}

async function verifyComposerTypingDuringDeferredStartup(browser) {
  for (const viewport of viewports) {
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      isMobile: viewport.isMobile
    });

    try {
      await context.addInitScript(() => {
        const idleCallbacks = [];
        window.requestIdleCallback = (callback) => {
          idleCallbacks.push(callback);
          return idleCallbacks.length;
        };
        window.__runIdleCallback = (index) => idleCallbacks[index]?.({ didTimeout: false, timeRemaining: () => 50 });
      });

      const page = await context.newPage();
      await page.goto(`${BASE_URL}/?qa=responsive-startup-composer-${viewport.name}`, { waitUntil: "networkidle" });

      const composer = page.locator("[data-home-input]");
      await composer.fill("draft question");
      await composer.evaluate((input) => input.setSelectionRange(5, 5));
      await composer.evaluate((input) => { window.__composerBeforeDeferredRender = input; });
      await page.evaluate(() => window.__runIdleCallback(1));
      await page.waitForSelector("[data-home-history] [data-home-turn-user-last]");

      const afterDeferredRender = await composer.evaluate((input) => ({
        focused: input === document.activeElement,
        sameNode: input === window.__composerBeforeDeferredRender,
        value: input.value,
        selectionStart: input.selectionStart,
        selectionEnd: input.selectionEnd
      }));

      assert(afterDeferredRender.focused, `${viewport.name}/startup deferred render stole focus from the composer`);
      assert(afterDeferredRender.sameNode, `${viewport.name}/startup deferred render replaced the active composer node`);
      assert(afterDeferredRender.value === "draft question", `${viewport.name}/startup deferred render lost composer text`);
      assert(afterDeferredRender.selectionStart === 5 && afterDeferredRender.selectionEnd === 5, `${viewport.name}/startup deferred render moved the composer caret`);

      await composer.pressSequentially("ed");
      assert(await composer.inputValue() === "drafted question", `${viewport.name}/startup typing did not continue at the preserved caret`);
    } finally {
      await context.close();
    }
  }
}

async function verifyComposerSubmissionClearsDraft(browser) {
  for (const viewport of viewports) {
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      isMobile: viewport.isMobile
    });

    try {
      const page = await context.newPage();
      await page.goto(`${BASE_URL}/?qa=responsive-submit-composer-${viewport.name}`, { waitUntil: "networkidle" });
      await page.waitForFunction(() =>
        document.querySelector("[data-home-history] [data-home-turn-user-last]") &&
        !document.body.innerText.includes("Thinking through the approved sources...")
      );

      const question = "Would James be good at software engineering?";
      const composer = page.locator("[data-home-input]");
      await composer.fill(question);
      await composer.press("Enter");
      await page.waitForFunction((submittedQuestion) =>
        [...document.querySelectorAll("[data-home-history] [data-home-turn-user-last]")]
          .some((turn) => turn.innerText.includes(submittedQuestion)), question
      );
      await page.waitForFunction(() =>
        document.querySelector("[data-home-input]")?.value === "" &&
        !document.body.innerText.includes("Thinking through the approved sources...")
      );

      assert(await composer.inputValue() === "", `${viewport.name}/submit left the completed question in the composer`);
    } finally {
      await context.close();
    }
  }
}

async function verifyAssistantChunkFailureRecovery(browser) {
  for (const viewport of viewports) {
    let failAssistantChunks = true;
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      isMobile: viewport.isMobile
    });

    try {
      await context.route(/\/assets\/(?:resumeCorpus|retrieval|synthesizer)-[^/]+\.js/, (route) =>
        failAssistantChunks ? route.abort("failed") : route.continue()
      );

      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(`${BASE_URL}/?qa=responsive-assistant-chunk-recovery-${viewport.name}`, { waitUntil: "networkidle" });
      await page.waitForSelector("[data-assistant-error][role='alert']");

      const question = "Would James be good at software engineering?";
      const composer = page.locator("[data-home-input]");
      await composer.fill(question);
      await composer.press("Enter");
      await page.waitForFunction(() =>
        document.querySelector("[data-assistant-error]") &&
        !document.body.innerText.includes("Thinking through the approved sources...")
      );
      assert(await composer.inputValue() === question, `${viewport.name}/chunk failure discarded the typed question`);

      failAssistantChunks = false;
      await page.locator("[data-assistant-retry]").click();
      await page.waitForFunction((submittedQuestion) =>
        [...document.querySelectorAll("[data-home-history] [data-home-turn-user-last]")]
          .some((turn) => turn.innerText.includes(submittedQuestion)), question
      );
      await page.waitForFunction(() =>
        document.querySelector("[data-home-input]")?.value === "" &&
        !document.querySelector("[data-assistant-error]") &&
        !document.body.innerText.includes("Thinking through the approved sources...")
      );

      assert(errors.length === 0, `${viewport.name}/chunk failure escaped the visible recovery path: ${errors.join(" | ")}`);
    } finally {
      await context.close();
    }
  }
}

async function assertCardLiftAndGlow(card, label) {
  const element = await card.elementHandle();
  assert(element, `${label} is missing`);
  await card.page().waitForFunction((target) => {
    const transform = new DOMMatrixReadOnly(getComputedStyle(target).transform);
    return Math.abs(transform.m42 + 3) < 0.1;
  }, element, { timeout: 2_000 });
  const hover = await card.evaluate((el) => ({
    translateY: new DOMMatrixReadOnly(getComputedStyle(el).transform).m42,
    shadow: getComputedStyle(el).boxShadow
  }));
  assert(Math.abs(hover.translateY + 3) < 0.1, `${label} does not lift 3px (computed ${hover.translateY}px)`);
  assert(hover.shadow.includes("128, 255, 112"), `${label} lacks green glow`);
}

async function verifyInteractiveCards(browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  try {
    const page = await context.newPage();
    for (const target of pages) {
      await page.goto(`${BASE_URL}/?qa=card-hover${target.hash}`, { waitUntil: "networkidle" });
      const cards = page.locator("article[data-open-url], div[data-open-url], a[data-home-evidence-card]");
      for (let index = 0; index < await cards.count(); index += 1) {
        const card = cards.nth(index);
        assert(await card.evaluate((el) => el.classList.contains("interactive-card") && el.tabIndex === 0), `${target.name}/card ${index} lacks shared interaction or keyboard access`);
        await card.hover();
        await assertCardLiftAndGlow(card, `${target.name}/card ${index}`);
      }
    }
    await page.goto(`${BASE_URL}/#writing`, { waitUntil: "networkidle" });
    const synthesisCard = page.locator("article").filter({ hasText: "Request Synthesis" }).first();
    assert(await synthesisCard.getAttribute("data-page-link") === "home", "Request Synthesis navigation card is missing its existing route");
    assert(await synthesisCard.evaluate((el) => el.classList.contains("interactive-card") && el.tabIndex === 0 && el.getAttribute("role") === "link"), "Request Synthesis navigation card lacks shared visual and keyboard interaction");
    await synthesisCard.hover();
    await assertCardLiftAndGlow(synthesisCard, "Request Synthesis navigation card");
    await synthesisCard.focus();
    await synthesisCard.press("Enter");
    await page.waitForSelector("[data-home-input]");
    assert(await page.locator("[data-home-input]").evaluate((el) => el === document.activeElement), "Request Synthesis keyboard activation no longer focuses the assistant composer");

    await page.goto(`${BASE_URL}/#resume`, { waitUntil: "networkidle" });
    const resumePreview = page.locator("[data-resume-page-link]").first();
    assert(await resumePreview.evaluate((el) => el.matches("a[href]") && el.classList.contains("interactive-card") && el.tabIndex >= 0), "Resume preview no longer has its native link and shared card interaction");
    await resumePreview.hover();
    await assertCardLiftAndGlow(resumePreview, "Resume preview");

    await page.goto(`${BASE_URL}/#writing`, { waitUntil: "networkidle" });
    const card = page.locator(".interactive-card[data-open-url]").first();
    await page.mouse.move(0, 0);
    await card.focus();
    assert(await card.evaluate((el) => getComputedStyle(el).outlineStyle === "solid"), "Keyboard card focus lacks an outline");
    const popupPromise = page.waitForEvent("popup");
    await card.press("Enter");
    const popup = await popupPromise;
    await popup.close();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await card.hover();
    assert(await card.evaluate((el) => getComputedStyle(el).transform === "none"), "Reduced-motion card still moves");
    assert(await card.evaluate((el) => getComputedStyle(el).boxShadow.includes("128, 255, 112")), "Reduced-motion card lost its glow");
    await page.goto(`${BASE_URL}/#health`, { waitUntil: "networkidle" });
    assert(await page.locator(".health-condition-card").count() > 0, "Health control cards are missing");
    assert(await page.locator(".health-condition-card.interactive-card").count() === 0, "Informational cards must not advertise a card action");
  } finally {
    await context.close();
  }
}

async function main() {
  await assertPreviewPortAvailable();
  const preview = startPreview();
  let previewOutput = "";

  preview.stdout.on("data", (chunk) => {
    previewOutput += chunk.toString();
  });
  preview.stderr.on("data", (chunk) => {
    previewOutput += chunk.toString();
  });

  try {
    await waitForPreview(preview);

    const browser = await chromium.launch({ headless: true });
    try {
      for (const viewport of viewports) {
        for (const pageTarget of pages) {
          await verifyPage(browser, viewport, pageTarget);
        }
      }

      await verifyAudioGuide(browser);
      await verifyResumeViewer(browser);
      await verifyComposerTypingDuringDeferredStartup(browser);
      await verifyComposerSubmissionClearsDraft(browser);
      await verifyAssistantChunkFailureRecovery(browser);
      await verifyHomeQuickLinkInteraction(browser);
      await verifyInteractiveCards(browser);
    } finally {
      await browser.close();
    }
  } catch (error) {
    console.error(previewOutput);
    throw error;
  } finally {
    await stopPreview(preview);
  }

  console.log("Responsive verification passed for mobile and desktop.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
