import { chromium } from "playwright";

export function launchCardBrowser() {
  return chromium.launch({
    headless: true,
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || process.env.CHROMIUM_PATH,
    args: ["--disable-webgl"],
  });
}
