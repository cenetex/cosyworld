import { chromium } from "playwright";

// Use the illustrated stage for input checks. SwiftShader stalls the hand on CPU runners.
export function launchCardBrowser() {
  return chromium.launch({
    headless: true,
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || process.env.CHROMIUM_PATH,
    args: ["--disable-webgl"],
  });
}
