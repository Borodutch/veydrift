import type { ComponentChildren } from "preact";
import { useEffect, useMemo, useState } from "preact/hooks";
import {
  Activity,
  ArrowRight,
  Check,
  Coins,
  Copy,
  ExternalLink,
  Factory,
  Radio,
  Rocket,
  Users,
} from "lucide-preact";
import { landingImage } from "./landingImage";
import { getStillVariantSrc } from "./utils/imageSizes";
import { Skeleton, SkeletonRegion, skeletonList } from "./components/Skeleton";
import { TrailerPlayer } from "./components/TrailerPlayer";
import { TELEGRAM_SUPPORT_URL } from "./supportLinks";
import { playableApiUrl } from "./runtimeConfig";
import { backendDataStoreFor, retainBackendDataStore } from "./backendDataStore";
import { useBackendDataQuery } from "./useBackendDataQuery";

const alphaUrl = "https://test.veydrift.com";
const claimUrl = "#claim";
export const landingAgentPrompt = "Use https://veydrift.com/docs to play Veydrift for me. Grow my empire, prioritize Metal, Crystal and Deuterium production, and prepare surplus resources for the Rift. Ask before signing transactions or taking irreversible actions.";
export const landingFeedRefreshMs = 60_000;
export const landingAllianceRefreshMs = 300_000;

const ships = {
  colonyShip: "/assets/game/style-pass/generated/ships/colony-ship.webp",
  deathstar: "/assets/game/style-pass/generated/ships/deathstar.webp",
  lightFighter: "/assets/game/style-pass/generated/ships/light-fighter.webp",
};

const planets = {
  crystal: "/assets/game/style-pass/generated/planets/crystal-violet.webp",
};

const assets = {
  rift: "/assets/game/style-pass/generated/buildings/interdimensional-rift-stabilizer-mid.webp",
  plasma: "/assets/game/style-pass/generated/research/plasma.webp",
};

const screenshots = [
  {
    title: "Command an empire",
    body: "Claim worlds, grow production, queue upgrades and keep every front under control.",
    src: "/assets/landing/qa-screens/overview-desktop.jpg",
  },
  {
    title: "Build ships and logistics",
    body: "Every fleet starts with real production and inventory at the selected planet.",
    src: "/assets/landing/qa-screens/shipyard-desktop.jpg",
  },
  {
    title: "Fight over public space",
    body: "Read the galaxy, mark prey, launch attacks and punish exposed rivals.",
    src: "/assets/landing/qa-screens/missions-desktop.jpg",
  },
] as const;

const howItWorks = [
  {
    icon: Factory,
    title: "Build planets",
    body: "Settle worlds, expand mines, unlock research and turn production into conquest capacity.",
  },
  {
    icon: Rocket,
    title: "Launch fleets",
    body: "Send cargo, plant colonies, harvest debris and strike targets across a persistent universe.",
  },
  {
    icon: Coins,
    title: "Move value through the Rift",
    body: "Extract ERC20 Metal, Crystal and Deuterium, trade them, then import resources when war demands it.",
  },
] as const;

type LandingAlliance = {
  members: number;
  name: string;
  score: string;
  tag: string;
};

type LandingHighscoreEntry = {
  alliance?: {
    allianceId: string;
    name: string;
    tag: string;
  } | null;
  score: {
    total: string;
  };
  totalUserScore?: string;
  wallet?: string;
};

type LandingFeedTone = "amber" | "cyan" | "emerald" | "rose";

type LandingFeedItem = {
  label: string;
  tone: LandingFeedTone;
  value: string;
};

type LandingLoadStatus = "empty" | "loading" | "offline" | "ready";

type LandingLaunchCta = {
  eyebrow: string;
  primaryHref: string;
  primaryLabel: string;
  secondaryHref: string;
  secondaryLabel: string;
};

type LandingMissionPlanet = {
  coordinates?: string;
  galaxy?: number;
  name?: string | null;
  position?: number;
  system?: number;
};

type LandingFleetMission = {
  arrivalAt: string;
  missionId: string;
  missionType: string;
  originPlanet?: LandingMissionPlanet | null;
  originPlanetId: string;
  owner: string;
  returnAt: string;
  status: string;
  targetPlanet?: LandingMissionPlanet | null;
  targetPlanetId: string;
};

export function ComingSoonApp({
  hero,
  heroSupport,
}: {
  hero: ComponentChildren;
  heroSupport?: ComponentChildren;
}) {
  useLandingScrollParallax();
  useLandingReveals();
  useLandingCardTilt();
  const backendData = useMemo(() => backendDataStoreFor(playableApiUrl), []);

  // The public landing surface is a full application root too. Retain its
  // store so a remount/config transition releases listeners, pollers and
  // cached resources through the same lifecycle as the playable client.
  useEffect(() => retainBackendDataStore(playableApiUrl), []);

  useEffect(() => backendData.connectChainEvents("public"), [backendData]);

  return (
    <main className="landing-page min-h-dvh overflow-hidden text-white">
      <HeroSection hero={hero} heroSupport={heroSupport} />
      <LandingTrailer />
      <ScreenshotsSection />
      <HowItWorksSection />
      <AgentSection />
      <RiftSection />
      <FeedSection />
      <AlliancesSection />
      <AlphaSection />
      <footer className="relative z-10 mx-auto max-w-7xl px-5 pb-10 text-sm leading-6 text-slate-300 sm:px-8 lg:px-10">
        Also from Borodutch Labs:{" "}
        <a
          className="underline"
          href="https://getplaintext.org/"
          onClick={() => (window as { lumen?: (event: string, detail: string) => void }).lumen?.("sister", "plaintext")}
        >
          Plaintext
        </a>{" "}
        is our open-source, post-quantum password manager where the server only stores ciphertext, free to self-host or $3.49 a year on Plaintext Cloud.
      </footer>
    </main>
  );
}

function useLandingReveals() {
  useEffect(() => {
    const items = Array.from(document.querySelectorAll(".landing-reveal"));
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!("IntersectionObserver" in window) || reducedMotion.matches) {
      items.forEach((item) => item.classList.add("is-inview"));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-inview");
            observer.unobserve(entry.target);
          }
        }
      },
      { rootMargin: "0px 0px -10% 0px", threshold: 0.1 },
    );
    items.forEach((item) => observer.observe(item));
    return () => observer.disconnect();
  }, []);
}

function useLandingCardTilt() {
  useEffect(() => {
    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!finePointer.matches || reducedMotion.matches) return;

    const cards = Array.from(document.querySelectorAll<HTMLElement>("[data-tilt]"));
    const cleanups = cards.map((card) => {
      let rafId = 0;

      const apply = (px: number, py: number) => {
        card.style.setProperty("--lt-x", `${(px * 3.2).toFixed(3)}deg`);
        card.style.setProperty("--lt-y", `${(py * -3).toFixed(3)}deg`);
        card.style.setProperty("--lt-gx", `${((px + 1) * 50).toFixed(1)}%`);
        card.style.setProperty("--lt-gy", `${((py + 1) * 50).toFixed(1)}%`);
      };

      const onPointerMove = (event: PointerEvent) => {
        const rect = card.getBoundingClientRect();
        const px = Math.min(1, Math.max(-1, ((event.clientX - rect.left) / rect.width) * 2 - 1));
        const py = Math.min(1, Math.max(-1, ((event.clientY - rect.top) / rect.height) * 2 - 1));
        if (rafId !== 0) window.cancelAnimationFrame(rafId);
        rafId = window.requestAnimationFrame(() => {
          apply(px, py);
          rafId = 0;
        });
      };

      const onPointerLeave = () => {
        if (rafId !== 0) window.cancelAnimationFrame(rafId);
        rafId = 0;
        apply(0, 0);
      };

      card.addEventListener("pointermove", onPointerMove, { passive: true });
      card.addEventListener("pointerleave", onPointerLeave);
      return () => {
        card.removeEventListener("pointermove", onPointerMove);
        card.removeEventListener("pointerleave", onPointerLeave);
        if (rafId !== 0) window.cancelAnimationFrame(rafId);
      };
    });

    return () => cleanups.forEach((cleanup) => cleanup());
  }, []);
}

function useLandingScrollParallax() {
  useEffect(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reducedMotion.matches) return;

    let ticking = false;
    const update = () => {
      document.documentElement.style.setProperty("--landing-scroll", String(window.scrollY));
      ticking = false;
    };
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
}

function LandingTrailer() {
  return (
    <section aria-label="Veydrift trailer" className="relative px-3 py-8 sm:px-6 sm:py-10 lg:px-10">
      <TrailerPlayer />
    </section>
  );
}

// A still render of the Veydrift CD box: nothing on the first screen animates, so the page settles at first paint.
function HeroSection({ hero, heroSupport }: { hero: ComponentChildren; heroSupport?: ComponentChildren }) {
  return (
    <section className="retro-cd-stage" id="claim">
      {heroSupport}
      <div className="retro-cd-hero">
        <div className="retro-cd-copy-panel">{hero}</div>
        <img
          alt="The Veydrift game box: a violet crystal planet under the Veydrift logo, marked Open Beta on Base Mainnet"
          className="retro-cd-cover-art"
          decoding="async"
          fetchpriority="high"
          height={1232}
          sizes="(min-width: 1021px) 540px, (min-width: 601px) 400px, 340px"
          src="/assets/landing/cd-cover-600.webp"
          srcSet="/assets/landing/cd-cover-480.webp 480w, /assets/landing/cd-cover-600.webp 600w, /assets/landing/cd-cover-720.webp 720w, /assets/landing/cd-cover-1080.webp 1080w"
          width={1080}
        />
      </div>
    </section>
  );
}

function ScreenshotsSection() {
  return (
    <section className="relative overflow-hidden px-5 py-12 sm:px-8 sm:py-16 lg:px-10">
      <img
        alt=""
        className="landing-layer landing-layer-ship right-[-2rem] top-14 hidden w-52 opacity-40 md:block"
        loading="lazy"
        {...landingImage(ships.lightFighter, "208px")}
      />
      <div className="relative z-10 mx-auto max-w-7xl">
        <div className="grid gap-5 lg:grid-cols-[0.78fr_1.22fr] lg:items-end">
          <div className="landing-reveal">
            <h2 className="text-2xl font-semibold leading-tight text-white sm:text-4xl">
              Command planets, build fleets, scan galaxies and conquer with your alliance.
            </h2>
          </div>
        </div>

        <div className="landing-reveal-group mt-8 grid gap-4 lg:grid-cols-3">
          {screenshots.map((shot, index) => (
            <article
              className={`landing-screenshot-frame landing-reveal ${index === 1 ? "lg:mt-10" : index === 2 ? "lg:mt-20" : ""}`}
              data-tilt
              key={shot.title}
            >
              <img alt={`${shot.title} screenshot`} loading="lazy" {...landingImage(shot.src, "(min-width: 1024px) 430px, 92vw")} />
              <div>
                <h3>{shot.title}</h3>
                <p>{shot.body}</p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function HowItWorksSection() {
  return (
    <section id="how-it-works" className="relative overflow-hidden px-5 py-12 sm:px-8 sm:py-16 lg:px-10">
      <img
        alt=""
        className="landing-layer landing-layer-research right-[-3rem] top-12 hidden w-72 opacity-35 md:block"
        loading="lazy"
        {...landingImage(assets.plasma, "288px")}
      />
      <div className="mx-auto max-w-7xl">
        <div className="landing-reveal max-w-3xl">
          <h2 className="text-2xl font-semibold leading-tight text-white sm:text-4xl">
            Classic space empire pressure, rebuilt for commanders who want ownership.
          </h2>
        </div>
        <div className="landing-reveal-group mt-8 grid gap-4 md:grid-cols-3">
          {howItWorks.map((item) => {
            const Icon = item.icon;
            return (
              <article className="landing-feature landing-reveal" data-tilt key={item.title}>
                <Icon className="h-5 w-5 text-signal" />
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function AgentSection() {
  const [copied, setCopied] = useState(false);

  const copyPrompt = async () => {
    if (typeof navigator === "undefined" || !navigator.clipboard) return;
    await navigator.clipboard.writeText(landingAgentPrompt);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2_000);
  };

  return (
    <section className="landing-agent-section relative overflow-hidden px-5 py-12 sm:px-8 sm:py-16 lg:px-10">
      <div className="landing-agent-glow landing-agent-glow-cyan" />
      <div className="landing-agent-glow landing-agent-glow-amber" />
      <div className="relative z-10 mx-auto grid max-w-7xl gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:items-center lg:gap-16">
        <div className="landing-reveal">
          <h2 className="max-w-3xl text-3xl font-semibold leading-[1.1] text-white sm:text-4xl">
            Let an AI commander grow your empire.
          </h2>
          <p className="mt-4 max-w-2xl text-base leading-7 text-slate-300">
            Point an agent at the public Veydrift manual. It can plan production, manage timers,
            build fleets and turn persistent attention into Metal, Crystal and Deuterium.
          </p>

          <div className="mt-8 grid gap-3 sm:grid-cols-3">
            <AgentStep index="01" title="Read the manual" body="Your agent learns the rules from the live public docs." />
            <AgentStep index="02" title="Grow production" body="It keeps your empire growing while you do something else." />
            <AgentStep index="03" title="Enter the Rift" body="It moves surplus resources into the wider economy for you." />
          </div>
        </div>

        <div className="landing-agent-console landing-reveal" data-tilt>
          <div className="landing-agent-console-bar">
            <div className="flex items-center gap-2">
              <span className="landing-agent-status-dot" />
              <span>Agent mission brief</span>
            </div>
            <span className="text-slate-500">veydrift.com/docs</span>
          </div>

          <div className="p-5 sm:p-7">
            <blockquote className="text-base leading-7 text-slate-100">
              “{landingAgentPrompt}”
            </blockquote>

            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <button
                aria-live="polite"
                className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-lg bg-signal px-5 py-3 text-sm font-bold text-[#031014] transition hover:bg-cyan-100"
                onClick={copyPrompt}
                type="button"
              >
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copied ? "Prompt copied" : "Copy agent prompt"}
              </button>
              <a
                className="surface-inset inline-flex min-h-12 items-center justify-center gap-2 rounded-lg px-5 py-3 text-sm font-semibold text-slate-100 transition hover:text-cyan-100"
                href="/docs"
              >
                Read the docs
                <ArrowRight className="h-4 w-4" />
              </a>
            </div>

            <p className="mt-5 text-xs leading-5 text-slate-500">
              You keep control of wallet approvals and irreversible actions.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

function AgentStep({ index, title, body }: { index: string; title: string; body: string }) {
  return (
    <div className="landing-agent-step">
      <span>{index}</span>
      <strong>{title}</strong>
      <p>{body}</p>
    </div>
  );
}

function RiftSection() {
  return (
    <section className="relative overflow-hidden px-5 py-12 sm:px-8 sm:py-16 lg:px-10">
      <div className="mx-auto grid max-w-7xl gap-14 lg:grid-cols-[1.02fr_0.98fr] lg:items-center lg:gap-16">
        <div
          className="landing-reveal relative min-h-[22rem] overflow-hidden rounded-xl border border-amber-300/15 bg-[#0d1829]"
          data-tilt
        >
          <img
            alt=""
            className="absolute inset-0 h-full w-full object-cover opacity-88"
            loading="lazy"
            decoding="async"
            height={512}
            src={getStillVariantSrc(assets.rift, 512)}
            width={512}
          />
          <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(13,24,41,0.94)_0%,rgba(13,24,41,0.5)_56%,rgba(13,24,41,0.18)_100%)]" />
          <div className="relative z-10 flex h-full min-h-[22rem] flex-col justify-end p-6 sm:p-9">
            <h2 className="max-w-xl text-2xl font-semibold leading-tight text-white sm:text-4xl">
              Extract resources out of the universe and bring them back whenever your strategy demands it.
            </h2>
          </div>
        </div>

        <div className="lg:py-8">
          <p className="landing-reveal max-w-2xl text-lg leading-8 text-slate-300">
            Veydrift resources are ERC20 tokens: Metal, Crystal and Deuterium. The Rift is the bridge
            between in-game production and your wallet, and every extraction spends 28 days locked on its
            planet where any raider can fight for it.
          </p>
          <div className="landing-reveal-group mt-10 grid gap-5">
            <RiftPoint title="Extract your surplus" body="Move spare production out of your planets as tradeable resource tokens." />
            <RiftPoint title="Trade in the open" body="Resources are priced on open markets instead of being locked inside a closed game server." />
            <RiftPoint title="Import when it matters" body="Bring resources back onchain to rebuild your fleets, speed up a plan or recover after a battle." />
          </div>
        </div>
      </div>
    </section>
  );
}

function RiftPoint({ title, body }: { title: string; body: string }) {
  return (
    <div
      className="landing-reveal rounded-xl border border-amber-300/15 bg-amber-300/[0.04] p-5"
      data-tilt
    >
      <h3 className="text-sm font-semibold text-amber-200">{title}</h3>
      <p className="mt-2 text-sm leading-6 text-slate-300">{body}</p>
    </div>
  );
}

function FeedSection() {
  const feed = useLandingFeed();

  return (
    <section className="relative overflow-hidden px-5 py-12 sm:px-8 sm:py-16 lg:px-10">
      <img
        alt=""
        className="landing-layer landing-layer-ship left-[-1rem] top-12 w-44 rotate-[12deg] opacity-45 md:w-64"
        loading="lazy"
        {...landingImage(ships.colonyShip, "(min-width: 768px) 256px, 176px")}
      />
      <div className="relative z-10 mx-auto max-w-4xl">
        <div className="landing-reveal mx-auto max-w-2xl text-center">
          <h2 className="text-2xl font-semibold leading-tight text-white sm:text-4xl">
            The universe is always alive with movement, pressure and opportunity.
          </h2>
        </div>

        <div
          className="landing-panel landing-reveal mt-8"
          data-tilt
        >
          <div className="flex items-center justify-between border-b border-cyan-300/10 px-4 py-3">
            <div className="flex items-center gap-2">
              <Radio className="h-4 w-4 text-signal" />
              <h3 className="text-sm font-semibold text-white">Live beta feed</h3>
            </div>
            <LandingStatusPill status={feed.status} />
          </div>
          <div className="grid px-3 pb-1">
            {feed.items.length > 0
              ? feed.items.map((item) => <LandingFeedRow item={item} key={item.value} />)
              : feed.status === "loading" ? (
                <SkeletonRegion className="grid gap-3 py-3" label="Loading universe activity">
                  {skeletonList(3, (index) => <Skeleton key={index} className="h-14 w-full" />)}
                </SkeletonRegion>
              ) : (
                <LandingFeedRow
                  item={{
                    label: "No active fleet movement",
                    tone: feed.status === "offline" ? "amber" : "cyan",
                    value: landingFeedEmptyCopy(feed.status),
                  }}
                />
              )}
          </div>
        </div>
      </div>
    </section>
  );
}

function AlphaSection() {
  const launch = landingLaunchCtaForLocation();

  return (
    <section className="relative overflow-hidden px-5 py-12 sm:px-8 sm:py-16 lg:px-10">
      <img
        alt=""
        className="landing-layer landing-layer-planet left-[62%] top-8 w-72 opacity-38 md:w-96"
        loading="lazy"
        {...landingImage(planets.crystal, "(min-width: 768px) 384px, 288px")}
      />
      <div className="relative z-10 mx-auto max-w-7xl">
        <div
          className="landing-panel landing-reveal relative bg-[linear-gradient(135deg,rgba(34,211,238,0.12),rgba(13,24,41,0.96)_55%)] p-6 sm:p-9 lg:p-12"
          data-tilt
        >
        <div className="max-w-4xl">
          <h2 className="text-3xl font-semibold leading-tight text-white sm:text-4xl">
            Claim your first planet and start building today.
          </h2>
        </div>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <a
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border border-signal/30 bg-signal px-5 py-3 text-sm font-semibold text-[#031014] shadow-[0_0_32px_rgba(128,241,255,0.2)] transition hover:bg-cyan-100"
            href={launch.primaryHref}
          >
            {launch.primaryLabel}
            <ArrowRight className="h-4 w-4" />
          </a>
          <a
            className="surface-inset inline-flex min-h-12 items-center justify-center gap-2 rounded-lg px-5 py-3 text-sm font-semibold text-slate-100 transition hover:text-cyan-100"
            href={TELEGRAM_SUPPORT_URL}
            rel="noopener noreferrer"
            target="_blank"
          >
            Telegram testers
            <ExternalLink className="h-4 w-4" />
          </a>
        </div>
        </div>
      </div>
    </section>
  );
}

export function landingLaunchCtaForLocation(
  location: Pick<Location, "hostname"> | undefined = typeof window === "undefined" ? undefined : window.location,
): LandingLaunchCta {
  const productionHost = location?.hostname === "veydrift.com" || location?.hostname === "www.veydrift.com";

  if (productionHost) {
    return {
      eyebrow: "Open beta live on Base",
      primaryHref: claimUrl,
      primaryLabel: "Play",
      secondaryHref: alphaUrl,
      secondaryLabel: "Testnet",
    };
  }

  return {
    eyebrow: "Open beta live on Base",
    primaryHref: claimUrl,
    primaryLabel: "Play the open beta",
    secondaryHref: "#how-it-works",
    secondaryLabel: "How it works",
  };
}

function AlliancesSection() {
  const alliances = useTopAlliances();

  return (
    <section className="relative overflow-hidden px-5 py-12 sm:px-8 sm:py-16 lg:px-10">
      <img
        alt=""
        className="landing-layer landing-layer-ship-slow right-[4%] top-16 hidden w-44 opacity-32 md:block"
        loading="lazy"
        {...landingImage(ships.deathstar, "176px")}
      />
      <div className="mx-auto grid max-w-7xl gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:items-center lg:gap-16">
        <div className="landing-reveal">
          <h2 className="text-2xl font-semibold leading-tight text-white sm:text-4xl">
            Conquer faster with a war room behind you.
          </h2>
          <p className="mt-5 max-w-2xl text-base leading-7 text-slate-300">
            Veydrift is not a solo idle clicker. Alliances coordinate defense, pick targets,
            share pressure across systems and turn resource control into political power.
          </p>
        </div>
        <div className="landing-alliance-board landing-reveal" data-tilt>
          <div className="flex items-center justify-between border-b border-cyan-300/10 px-4 py-3">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-amber-300" />
              <h3 className="text-sm font-semibold text-white">Top alliances</h3>
            </div>
            {alliances.status === "loading"
              ? <SkeletonRegion label="Loading alliance scores"><Skeleton className="h-4 w-12" /></SkeletonRegion>
              : <span className="text-xs font-semibold text-slate-500">{landingAllianceBoardLabel(alliances.status)}</span>}
          </div>
          <div className="grid px-3 pb-1">
            {alliances.items.length > 0
              ? alliances.items.map((alliance, index) => (
                <div className="landing-alliance-row" key={`${alliance.tag}-${index}`} style={{ "--row-index": index } as Record<string, number>}>
                  <span className="landing-alliance-rank">{index + 1}</span>
                  <div className="min-w-0">
                    <p>{alliance.name}</p>
                    <span>{landingCommanderCount(alliance.members)}</span>
                  </div>
                  <strong>{formatLandingScore(alliance.score)}</strong>
                </div>
              ))
              : <LandingAllianceEmpty status={alliances.status} />}
          </div>
        </div>
      </div>
    </section>
  );
}

function LandingFeedRow({ item }: { item: LandingFeedItem }) {
  return (
    <div className="landing-feed-row feed-row-flash" data-tone={item.tone}>
      <Activity className="h-4 w-4" />
      <div>
        <p>{item.label}</p>
        <span>{item.value}</span>
      </div>
    </div>
  );
}

function LandingAllianceEmpty({ status }: { status: LandingLoadStatus }) {
  if (status === "loading") return (
    <SkeletonRegion className="grid gap-3 p-3" label="Loading alliances">
      {skeletonList(3, (index) => <Skeleton key={index} className="h-14 w-full" />)}
    </SkeletonRegion>
  );
  return (
    <div className="landing-alliance-empty">
      <p>No ranked alliances</p>
      <span>{landingAllianceEmptyCopy(status)}</span>
    </div>
  );
}

function LandingStatusPill({ status }: { status: LandingLoadStatus }) {
  if (status === "loading") return <SkeletonRegion label="Loading status"><Skeleton className="h-6 w-14" /></SkeletonRegion>;
  const ready = status === "ready";
  const offline = status === "offline";
  return (
    <span
      className={`rounded border px-2 py-1 text-xs ${
        ready
          ? "border-emerald-300/[0.1] bg-emerald-300/10 text-emerald-100"
          : offline
            ? "border-amber-300/[0.12] bg-amber-300/10 text-amber-100"
            : "border-cyan-300/[0.12] bg-cyan-300/10 text-cyan-100"
      }`}
    >
      {ready ? "Live" : offline ? "Offline" : "Quiet"}
    </span>
  );
}

function useLandingFeed(): { items: LandingFeedItem[]; status: LandingLoadStatus } {
  const backendData = useMemo(() => backendDataStoreFor(playableApiUrl), []);
  const query = useBackendDataQuery<LandingFleetMission[]>(
    backendData.queries.landingActiveMissions<LandingFleetMission>(),
  );
  useEffect(() => backendData.startLandingFeedPolling(), [backendData]);
  const missions = query.snapshot?.data ?? [];
  const items = landingFeedFromMissions(missions);
  const status: LandingLoadStatus = query.snapshot?.freshness === "failed"
    ? "offline"
    : query.snapshot?.data === undefined
      ? "loading"
      : items.length > 0 ? "ready" : "empty";
  return { items, status };
}

function useTopAlliances(): { items: LandingAlliance[]; status: LandingLoadStatus } {
  const backendData = useMemo(() => backendDataStoreFor(playableApiUrl), []);
  const query = useBackendDataQuery<LandingHighscoreEntry[]>(
    backendData.queries.landingHighscores<LandingHighscoreEntry>(),
  );
  useEffect(() => backendData.startLandingAlliancePolling(), [backendData]);
  const items = topAlliancesFromHighscores(query.snapshot?.data ?? []);
  const status: LandingLoadStatus = query.snapshot?.freshness === "failed"
    ? "offline"
    : query.snapshot?.data === undefined
      ? "loading"
      : items.length > 0 ? "ready" : "empty";
  return { items, status };
}

export function landingFeedFromMissions(missions: readonly LandingFleetMission[], now = Date.now()): LandingFeedItem[] {
  return [...missions]
    .sort((left, right) => landingMissionSortTime(left, now) - landingMissionSortTime(right, now))
    .slice(0, 4)
    .map((mission) => landingFeedItemFromMission(mission, now));
}

function landingFeedItemFromMission(mission: LandingFleetMission, now: number): LandingFeedItem {
  const label = landingMissionTypeLabel(mission.missionType);
  const origin = landingPlanetLabel(mission.originPlanet, mission.originPlanetId);
  const target = landingPlanetLabel(mission.targetPlanet, mission.targetPlanetId);
  const commander = shortLandingWallet(mission.owner);
  const timeCopy = landingMissionTimeCopy(mission, now);

  return {
    label,
    tone: landingMissionTone(mission.missionType),
    value: `${commander}: ${landingMissionMovementCopy(mission.missionType, origin, target)}${timeCopy ? `, ${timeCopy}` : ""}`,
  };
}

function landingMissionMovementCopy(missionType: string, origin: string, target: string): string {
  if (missionType === "MissileAttack") return `missile strike inbound to ${target}`;
  if (["Attack", "AcsAttack"].includes(missionType)) return `strike fleet inbound to ${target}`;
  if (missionType === "Harvest") return `recyclers moving toward ${target}`;
  if (missionType === "Transport") return `transport convoy crossing from ${origin} to ${target}`;
  if (missionType === "Deploy") return `deployment moving from ${origin} to ${target}`;
  if (missionType === "Colonize") return `colony fleet moving from ${origin} to ${target}`;
  if (["AcsDefend", "DefenseHold", "Intercept"].includes(missionType)) return `defense fleet stationing at ${target}`;
  return `${landingMissionTypeLabel(missionType).toLowerCase()} mission moving from ${origin} to ${target}`;
}

function landingMissionTone(missionType: string): LandingFeedTone {
  if (["Attack", "AcsAttack", "MissileAttack"].includes(missionType)) return "rose";
  if (missionType === "Harvest") return "amber";
  if (["Deploy", "Colonize", "AcsDefend", "DefenseHold", "Intercept"].includes(missionType)) return "emerald";
  return "cyan";
}

function landingMissionTypeLabel(missionType: string): string {
  if (missionType === "AcsAttack") return "Group attack";
  if (missionType === "AcsDefend") return "Group defense";
  if (missionType === "DefenseHold") return "Stationed defense";
  return missionType.replace(/([A-Z])/g, " $1").trim() || "Fleet mission";
}

function landingMissionTimeCopy(mission: LandingFleetMission, now: number): string {
  const returning = mission.status === "Returning" || mission.status === "Recalled";
  const timestamp = landingTimestampMs(returning ? mission.returnAt : mission.arrivalAt);
  const countdown = formatLandingCountdown(timestamp, now);
  if (!countdown) return "";
  if (countdown === "now") return returning ? "landing now" : "arriving now";
  return returning ? `lands in ${countdown}` : `arrives in ${countdown}`;
}

function landingMissionSortTime(mission: LandingFleetMission, now: number): number {
  const returning = mission.status === "Returning" || mission.status === "Recalled";
  const timestamp = landingTimestampMs(returning ? mission.returnAt : mission.arrivalAt);
  if (timestamp === undefined) return Number.MAX_SAFE_INTEGER;
  return Math.max(timestamp, now);
}

function landingPlanetLabel(planet: LandingMissionPlanet | null | undefined, fallbackId: string): string {
  if (planet?.name) return planet.name;
  if (planet?.coordinates) return planet.coordinates;
  if (
    Number.isFinite(planet?.galaxy)
    && Number.isFinite(planet?.system)
    && Number.isFinite(planet?.position)
  ) {
    return `${planet!.galaxy}:${planet!.system}:${planet!.position}`;
  }
  return `planet #${fallbackId}`;
}

function landingTimestampMs(value: string): number | undefined {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return undefined;
  return parsed > 10_000_000_000 ? parsed : parsed * 1_000;
}

function formatLandingCountdown(timestamp: number | undefined, now: number): string {
  if (timestamp === undefined) return "";
  const seconds = Math.max(0, Math.round((timestamp - now) / 1_000));
  if (seconds < 60) return "now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  if (hours < 24) return remainingMinutes > 0 ? `${hours}h ${remainingMinutes}m` : `${hours}h`;
  const days = Math.floor(hours / 24);
  const remainingHours = hours % 24;
  return remainingHours > 0 ? `${days}d ${remainingHours}h` : `${days}d`;
}

function shortLandingWallet(wallet: string): string {
  return /^0x[a-fA-F0-9]{40}$/.test(wallet)
    ? `${wallet.slice(0, 6)}...${wallet.slice(-4)}`
    : wallet || "Commander";
}

export function topAlliancesFromHighscores(entries: readonly LandingHighscoreEntry[]): LandingAlliance[] {
  const byId = new Map<string, LandingAlliance & { wallets: Set<string> }>();

  for (const entry of entries) {
    if (!entry.alliance) continue;
    const existing = byId.get(entry.alliance.allianceId);
    const score = safeLandingBigInt(entry.totalUserScore ?? entry.score.total);
    if (!existing) {
      byId.set(entry.alliance.allianceId, {
        members: 0,
        name: entry.alliance.name || entry.alliance.tag || `Alliance #${entry.alliance.allianceId}`,
        score: String(score),
        tag: entry.alliance.tag,
        wallets: new Set(entry.wallet ? [entry.wallet.toLowerCase()] : []),
      });
      continue;
    }

    if (entry.wallet) existing.wallets.add(entry.wallet.toLowerCase());
    existing.score = String(safeLandingBigInt(existing.score) + score);
  }

  return [...byId.values()]
    .map(({ wallets, ...alliance }) => ({
      ...alliance,
      members: Math.max(alliance.members, wallets.size || 1),
    }))
    .sort((left, right) => {
      const leftScore = safeLandingBigInt(left.score);
      const rightScore = safeLandingBigInt(right.score);
      if (leftScore === rightScore) return left.name.localeCompare(right.name);
      return leftScore < rightScore ? 1 : -1;
    })
    .slice(0, 5);
}

function formatLandingScore(score: string): string {
  const value = Number(score);
  if (!Number.isFinite(value) || value <= 0) return "Forming";
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(value);
}

function safeLandingBigInt(value: string | undefined): bigint {
  try {
    return BigInt(value ?? 0);
  } catch {
    return 0n;
  }
}

function landingFeedEmptyCopy(status: LandingLoadStatus): string {
  if (status === "offline") return "Veydrift is temporarily unavailable. Please try again shortly.";
  return "No fleets are currently in flight.";
}

function landingAllianceEmptyCopy(status: LandingLoadStatus): string {
  if (status === "offline") return "Veydrift is temporarily unavailable. Please try again shortly.";
  return "No alliances have ranked commanders yet.";
}

function landingAllianceBoardLabel(status: LandingLoadStatus): string {
  if (status === "offline") return "Offline";
  return "Score";
}

function landingCommanderCount(count: number): string {
  return `${count} commander${count === 1 ? "" : "s"}`;
}
