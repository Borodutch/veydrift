// *Send feedback…* (board #1699, after Plaintext's feedbackMail): the email to support, with only the app, the
// browser and its OS, and the language filled in. Never a wallet, player, planet or fleet id, a balance or the page
// address (inspect and referral links carry ids). apps/stats/src/feedback.ts is a byte-for-byte copy, since the stats
// image builds without apps/frontend; tests/feedback.test.ts checks the two match.

export const SUPPORT_EMAIL = "support@borodutch.com";

export type FeedbackMail = { subject: string; body: string; url: string; text: string };

/** `platform` is "Web" (veydrift.com) or "Stats" (stats.veydrift.com); the web has no app version of its own. */
export function feedbackMail({ platform, system = "", language = "" }: { platform: string; system?: string; language?: string }): FeedbackMail {
  const subject = `Veydrift feedback (${platform})`;
  const details = [["App", `Veydrift ${platform}`], ["System", system], ["Language", language]]
    .filter(([, value]) => value)
    .map(([key, value]) => `${key}: ${value}\n`)
    .join("");
  const body = `\n\n--\n${details}`;
  // RFC 6068: every reserved character percent-encoded, line breaks as CRLF.
  const encode = (value: string) => encodeURIComponent(value).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  const url = `mailto:${SUPPORT_EMAIL}?subject=${encode(subject)}&body=${encode(body.replace(/\n/g, "\r\n"))}`;
  return { subject, body, url, text: `To: ${SUPPORT_EMAIL}\nSubject: ${subject}\n\n${details}` };
}

/** This browser and its OS as the email names them, e.g. "Chrome 131 on macOS". */
export function browserName(ua: string): string {
  const browsers: Array<[string, RegExp]> = [["Edge", /Edg(?:iOS|A)?\/(\d+)/], ["Opera", /OPR\/(\d+)/], ["Firefox", /(?:Firefox|FxiOS)\/(\d+)/], ["Chrome", /(?:Chrome|CriOS)\/(\d+)/], ["Safari", /Version\/(\d+)[.\d]* .*Safari/]];
  const systems: Array<[string, RegExp]> = [["Android", /Android/], ["iOS", /iPhone|iPad/], ["ChromeOS", /CrOS/], ["macOS", /Mac OS X/], ["Windows", /Windows/], ["Linux", /Linux/]];
  const browser = browsers.map(([name, pattern]) => [name, ua.match(pattern)?.[1]] as const).find(([, version]) => version);
  const system = systems.find(([, pattern]) => pattern.test(ua))?.[0];
  return [browser && `${browser[0]} ${browser[1]}`, system].filter(Boolean).join(" on ");
}

/** The email for this browser, built at click time (never at render: the prerender runs in headless Chromium). */
export function feedbackMailHere(platform: string): FeedbackMail {
  return feedbackMail({ platform, system: browserName(navigator.userAgent), language: navigator.language });
}

/** Opens the email in a new tab, so a web mail handler (Gmail) never replaces the game. A page can't tell whether a
 *  mail app took the link, so the caller always offers the details to copy afterwards. */
export function openFeedbackMail(mail: FeedbackMail): void {
  try {
    window.open(mail.url, "_blank", "noopener");
  } catch {
    // Sandboxed frames and some wallet webviews refuse it; the copy offer is the way out there.
  }
}
