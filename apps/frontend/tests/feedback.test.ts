import { describe, expect, test } from "bun:test";
import { browserName, feedbackMail } from "../src/feedback";

const frontendSource = await Bun.file(new URL("../src/feedback.ts", import.meta.url)).text();
const statsSource = await Bun.file(new URL("../../stats/src/feedback.ts", import.meta.url)).text();

describe("Send feedback email", () => {
  test("writes the subject, two empty lines and the details, nothing else", () => {
    const mail = feedbackMail({ platform: "Web", system: "Chrome 131 on macOS", language: "en-US" });

    expect(mail.subject).toBe("Veydrift feedback (Web)");
    expect(mail.body).toBe("\n\n--\nApp: Veydrift Web\nSystem: Chrome 131 on macOS\nLanguage: en-US\n");
    expect(mail.url).toBe(
      "mailto:support@borodutch.com?subject=Veydrift%20feedback%20%28Web%29"
      + "&body=%0D%0A%0D%0A--%0D%0AApp%3A%20Veydrift%20Web%0D%0ASystem%3A%20Chrome%20131%20on%20macOS%0D%0ALanguage%3A%20en-US%0D%0A",
    );
    expect(mail.text).toBe("To: support@borodutch.com\nSubject: Veydrift feedback (Web)\n\nApp: Veydrift Web\nSystem: Chrome 131 on macOS\nLanguage: en-US\n");
  });

  test("leaves out details the browser doesn't give", () => {
    expect(feedbackMail({ platform: "Stats" }).body).toBe("\n\n--\nApp: Veydrift Stats\n");
  });

  test("names the browser and its OS", () => {
    expect(browserName("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")).toBe("Chrome 131 on macOS");
    expect(browserName("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1")).toBe("Safari 18 on iOS");
    expect(browserName("Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36")).toBe("Chrome 131 on Android");
    expect(browserName("Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0")).toBe("Firefox 133 on Windows");
    expect(browserName("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1")).toBe("Chrome 131 on iOS");
    expect(browserName("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/133.0 Mobile/15E148 Safari/605.1.15")).toBe("Firefox 133 on iOS");
    expect(browserName("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 EdgiOS/131.2903.68 Mobile/15E148 Safari/605.1.15")).toBe("Edge 131 on iOS");
    expect(browserName("")).toBe("");
  });

  test("the stats app's copy is the same file", () => {
    expect(statsSource).toBe(frontendSource);
  });
});
