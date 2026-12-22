import type { ComponentChildren } from "preact";
import { render } from "preact";
import { MessageSquare, X } from "lucide-preact";
import { feedbackMailHere, openFeedbackMail, SUPPORT_EMAIL, type FeedbackMail } from "../feedback";
import { copyReferralText } from "../referralClipboard";

/** *Feedback* (board #1699): opens the support email, then offers the address and details to copy, since a page can't
 *  tell whether a mail app took the link. Hook-free, like SoundToggle: the bars that hold it are called as plain
 *  functions in tests, so the offer renders into its own root on <body>. */
export function FeedbackButton({ className = "", iconSize = 14, label }: { className?: string; iconSize?: number; label?: ComponentChildren }) {
  return (
    <button
      aria-label="Send feedback"
      className={className}
      onClick={() => {
        const mail = feedbackMailHere("Web");
        openFeedbackMail(mail);
        showOffer(mail);
      }}
      title="Send feedback"
      type="button"
    >
      <MessageSquare aria-hidden="true" size={iconSize} strokeWidth={2} />
      {label}
    </button>
  );
}

let offerRoot: HTMLElement | undefined;
let offerTimer: ReturnType<typeof setTimeout> | undefined;

function showOffer(mail: FeedbackMail, copied?: "copied" | "unavailable") {
  offerRoot ??= document.body.appendChild(document.createElement("div"));
  clearTimeout(offerTimer);
  // The hand-copy state stays until dismissed: selecting text on a phone can take longer than the timeout.
  if (copied !== "unavailable") offerTimer = setTimeout(closeOffer, 10_000);
  render(
    <div className="fixed inset-x-3 bottom-4 z-[100] mx-auto flex max-w-md items-start gap-3 rounded-lg surface p-3 text-sm leading-5 text-slate-200 shadow-2xl shadow-black/60" role="status">
      <div className="min-w-0 flex-1 select-text">
        <p>{copied === "copied" ? `Copied. Send them to ${SUPPORT_EMAIL}.` : copied === "unavailable" ? "Copying didn't work, so send this in an email:" : "No email opened? Copy the address and details, then paste them into an email."}</p>
        {copied === "unavailable" ? <pre className="mt-1.5 select-all whitespace-pre-wrap font-mono text-xs text-slate-300">{mail.text}</pre> : null}
      </div>
      {copied ? null : (
        <button
          className="shrink-0 rounded-md border border-cyan-300/35 bg-cyan-300/10 px-2.5 py-1 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-300/20"
          onClick={() => void copyReferralText(mail.text).then((outcome) => showOffer(mail, outcome))}
          type="button"
        >
          Copy
        </button>
      )}
      <button aria-label="Dismiss" className="shrink-0 text-slate-400 transition hover:text-white" onClick={closeOffer} type="button">
        <X aria-hidden="true" size={16} />
      </button>
    </div>,
    offerRoot,
  );
}

function closeOffer() {
  clearTimeout(offerTimer);
  if (offerRoot) render(null, offerRoot);
}
