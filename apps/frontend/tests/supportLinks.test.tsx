import { describe, expect, test } from "bun:test";
import type { ComponentChildren, VNode } from "preact";
import { SiteHeader } from "../src/components/SiteHeader";
import { FeedbackButton } from "../src/components/FeedbackButton";
import { TopBar } from "../src/components/TopBar";
import { TELEGRAM_SUPPORT_URL } from "../src/supportLinks";

const landingSource = await Bun.file(new URL("../src/ComingSoonApp.tsx", import.meta.url)).text();

describe("Telegram support links", () => {
  test("landing CTA points to the Telegram support invite", () => {
    expect(landingSource).toContain("href={TELEGRAM_SUPPORT_URL}");
    expect(landingSource).toContain('target="_blank"');
    expect(landingSource).toContain('rel="noopener noreferrer"');
  });

  test("settlement app chrome includes the Telegram support invite", () => {
    const link = linksIn(SiteHeader({ current: "home", overlay: true })).find((item) => item.props?.["aria-label"] === "Telegram support");

    expect(link?.props?.href).toBe(TELEGRAM_SUPPORT_URL);
    expect(link?.props?.target).toBe("_blank");
    expect(link?.props?.rel).toBe("noopener noreferrer");
  });

  test("playable top bar includes the Telegram support invite", () => {
    const link = linksIn(renderTopBar()).find((item) => item.props?.["aria-label"] === "Telegram support");

    expect(link?.props?.href).toBe(TELEGRAM_SUPPORT_URL);
    expect(link?.props?.target).toBe("_blank");
    expect(link?.props?.rel).toBe("noopener noreferrer");
  });

  test("playable top bar includes the docs help button", () => {
    const link = linksIn(renderTopBar()).find((item) => item.props?.["aria-label"] === "Veydrift documentation");

    expect(link?.props?.href).toBe("/docs");
    expect(link?.props?.title).toBe("Veydrift documentation");
  });
});

describe("Feedback buttons", () => {
  test("public pages' header has one", () => {
    expect(feedbackButtonsIn(SiteHeader({ current: "home", overlay: true }))).toHaveLength(1);
  });

  test("the game's top bar has one on phones and one on wider screens, outside the More popover", () => {
    expect(feedbackButtonsIn(renderTopBar())).toHaveLength(2);
    expect(feedbackButtonsIn(TopBar({ caps: { metal: 0, crystal: 0, deuterium: 0 }, isWalletConnected: false, rates: { metal: 0, crystal: 0, deuterium: 0 }, resourceStatus: "ready" }))).toHaveLength(2);
    const more = elementNodes(renderTopBar()).find((item) => item.type === "details");
    expect(feedbackButtonsIn(more?.props?.children as ComponentChildren)).toHaveLength(0);
  });
});

function feedbackButtonsIn(node: ComponentChildren): VNode[] {
  return elementNodes(node).filter((item) => item.type === FeedbackButton);
}

function renderTopBar(): ComponentChildren {
  return TopBar({
    caps: { metal: 10_000, crystal: 10_000, deuterium: 10_000 },
    isWalletConnected: true,
    rates: { metal: 77, crystal: 29, deuterium: 14 },
    resources: { metal: 56, crystal: 243, deuterium: 31 },
    resourceStatus: "ready",
  });
}

function linksIn(node: ComponentChildren): VNode[] {
  return elementNodes(node).filter((item) => item.type === "a");
}

function elementNodes(node: ComponentChildren): VNode[] {
  if (node === null || node === undefined || typeof node === "boolean" || typeof node === "string" || typeof node === "number") {
    return [];
  }

  if (Array.isArray(node)) {
    return node.flatMap(elementNodes);
  }

  const vnode = node as VNode;
  if (typeof vnode.type === "function") {
    return [vnode];
  }

  return [vnode, ...elementNodes(vnode.props?.children as ComponentChildren)];
}
