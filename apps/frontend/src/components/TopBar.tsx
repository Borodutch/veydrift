import type { EnergyBalance, Resources, QueueItem } from "../playableMvp";
import type * as preact from "preact";
import { Component } from "preact";
import { shouldShowTopBarEnergy, type ChainLoadStatus } from "../overviewData";
import { energyExplanationTitle } from "../topBarEnergyInfo";
import { shortAddress } from "../walletFlow";
import { CircleHelp, Info, MoreHorizontal } from "lucide-preact";
import { TELEGRAM_SUPPORT_URL } from "../supportLinks";
import { TelegramIcon } from "./TelegramIcon";
import { detailsCloseOutsideRef } from "./modalDismiss";
import { SoundToggle } from "./SoundToggle";
import { FeedbackButton } from "./FeedbackButton";
import { Skeleton, SkeletonRegion } from "./Skeleton";

const formatter = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const compactFormatter = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1, notation: "compact" });
const BPS = 10_000;

const popoverClassName = "fixed left-2 right-2 top-10 z-50 whitespace-normal rounded-lg surface p-3 text-left text-xs leading-5 text-slate-300 shadow-2xl shadow-black/60 sm:absolute sm:left-0 sm:right-auto sm:top-full sm:mt-2";
const storageBarColors: Record<string, string> = { "text-amber-300": "bg-amber-300", "text-cyan-300": "bg-cyan-300", "text-emerald-300": "bg-emerald-300" };

function PopoverSection({ children, title }: { children: preact.ComponentChildren; title: string }) {
  return (
    <section className="mt-2.5 border-t border-cyan-300/10 pt-2.5 first:mt-0 first:border-t-0 first:pt-0">
      <h3 className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-cyan-300/70">{title}</h3>
      <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 text-[11px] leading-4">{children}</dl>
    </section>
  );
}

function PopoverRow({ label, value, valueClassName = "text-slate-100" }: { label: preact.ComponentChildren; value: preact.ComponentChildren; valueClassName?: string }) {
  return (
    <>
      <dt className="text-slate-400">{label}</dt>
      <dd className={`text-right font-semibold tabular-nums ${valueClassName}`}>{value}</dd>
    </>
  );
}

// The shell layout sizes itself around the measured TopBar height via
// --topbar-h. Module-level singleton observer; the TopBar is only ever
// rendered once. Ref callback form keeps this component hook-free (tests
// invoke it as a plain function).
let topBarObserver: ResizeObserver | null = null;

function topBarHeightSyncRef(element: HTMLElement | null) {
  if (typeof ResizeObserver === "undefined") return;
  topBarObserver?.disconnect();
  topBarObserver = null;
  if (!element) return;
  const update = () => {
    document.documentElement.style.setProperty("--topbar-h", `${element.offsetHeight}px`);
  };
  update();
  topBarObserver = new ResizeObserver(update);
  topBarObserver.observe(element);
}

interface TopBarProps {
  resourceScope?: string | undefined;
  resources?: Resources | undefined;
  rates: Resources;
  caps: Resources;
  crawlerProduction?: CrawlerProductionInfo | null | undefined;
  inviteeProductionBoost?: { multiplierBps: string; expiresAt: string; active: boolean } | null | undefined;
  resourceStatus: ChainLoadStatus;
  queue?: QueueItem | undefined;
  researchQueue?: QueueItem | undefined;
  account?: string | undefined;
  isWalletConnected: boolean;
  energy?: EnergyBalance | undefined;
}

type CrawlerProductionInfo = {
  total: number;
  effective: number;
  maxEffective: number;
  boostBps: string;
  capped: boolean;
  productionIncreasePerHour: {
    metal: number | string;
    crystal: number | string;
    deuterium: number | string;
  };
};

export function TopBar({ resources, resourceScope, rates, caps, crawlerProduction, inviteeProductionBoost, resourceStatus, queue, researchQueue, account, energy, isWalletConnected }: TopBarProps) {
  const showResourceDetails = Boolean(resources);

  return (
    <div className="sticky top-0 z-30" data-resource-status={resourceStatus} ref={topBarHeightSyncRef}>
      <div className="border-b border-cyan-300/10 bg-[#091120]/95 backdrop-blur">
        <div className="mx-auto flex min-h-8 max-w-[96rem] flex-wrap items-center justify-center gap-x-3 gap-y-1 px-1.5 py-0.5 sm:min-h-11 sm:justify-between sm:px-4 sm:py-1.5 lg:px-6">
          <div className="flex w-full min-w-0 flex-col gap-1 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center sm:justify-start sm:gap-x-2.5 sm:gap-y-1.5">
            {/* Mobile: resources own a full-width row so values never truncate;
              icons + wallet live on the row below. sm:contents flattens both
              rows back into the single desktop flex line. */}
            <div className="grid min-w-0 grid-cols-[repeat(3,minmax(0,1fr))_auto_auto] items-center gap-x-1 sm:contents">
              {!isWalletConnected ? (
                <span className="col-span-4 text-xs text-slate-400">Connect wallet for resources</span>
              ) : resourceStatus === "loading" && !resources ? (
                <SkeletonRegion className="col-span-4 flex min-w-0 items-center gap-1 sm:flex-none sm:gap-2.5" label="Loading resources">
                  {[["Metal", "M", "text-amber-300"], ["Crystal", "C", "text-cyan-300"], ["Deuterium", "D", "text-emerald-300"], ["Energy", "E", "text-lime-300"]].map(([label, abbr, color]) => (
                    <div key={abbr} className="flex h-7 min-w-0 flex-1 items-center justify-center gap-1 rounded px-1 sm:h-6 sm:flex-none sm:gap-1.5 sm:border-0 sm:bg-transparent sm:px-0">
                      <span className={`text-[11px] font-semibold sm:text-xs ${color}`}><span className="sm:hidden">{abbr}</span><span className="hidden sm:inline">{label}</span></span>
                      <Skeleton className="h-3 w-10 sm:w-14" />
                      <Skeleton className="hidden h-2 w-8 sm:block" />
                    </div>
                  ))}
                </SkeletonRegion>
              ) : !resources ? (
                <span className="col-span-4 text-xs text-amber-200">Resources unavailable</span>
              ) : (
                <>
                  <ResourcePip
                    key="metal"
                    scope={resourceScope}
                    abbr="M"
                    cap={showResourceDetails ? caps.metal : undefined}
                    color="text-amber-300"
                    label="Metal"
                    rate={showResourceDetails ? rates.metal : undefined}
                    value={resources.metal}
                  />
                  <ResourcePip
                    key="crystal"
                    scope={resourceScope}
                    abbr="C"
                    cap={showResourceDetails ? caps.crystal : undefined}
                    color="text-cyan-300"
                    label="Crystal"
                    rate={showResourceDetails ? rates.crystal : undefined}
                    value={resources.crystal}
                  />
                  <ResourcePip
                    key="deuterium"
                    scope={resourceScope}
                    abbr="D"
                    cap={showResourceDetails ? caps.deuterium : undefined}
                    color="text-emerald-300"
                    label="Deuterium"
                    rate={showResourceDetails ? rates.deuterium : undefined}
                    value={resources.deuterium}
                  />
                  {shouldShowTopBarEnergy(energy) && (
                    <EnergyPip
                      context="Selected player planet"
                      produced={energy.produced}
                      rates={rates}
                      required={energy.required}
                      scaleBps={energy.scaleBps}
                      crawlerProduction={crawlerProduction}
                      sources={energy.sources}
                    />
                  )}
                  {inviteeProductionBoost?.active && (
                    <span
                      className="inline-flex items-center whitespace-nowrap rounded border border-fuchsia-300/40 bg-fuchsia-300/10 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-fuchsia-100"
                      title="Invitee production boost: resource production is doubled for your first seven days."
                    >
                      2× production
                    </span>
                  )}
                </>
              )}
              {/* Feedback stays one tap away on phones; support, docs and sound tuck into one popover so the resource row stays balanced. */}
              <div className="flex items-center sm:hidden">
                <FeedbackButton className="grid h-7 w-7 place-items-center rounded-full text-slate-400 transition hover:bg-white/[0.06] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300/60" />
                <details className="group relative sm:hidden" data-close-outside ref={detailsCloseOutsideRef}>
                  <summary
                    aria-label="More: support, docs and sound"
                    className="grid h-7 w-7 cursor-pointer list-none place-items-center rounded-full text-slate-400 transition hover:bg-white/[0.06] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300/60 group-open:text-cyan-200 [&::-webkit-details-marker]:hidden"
                    title="More"
                  >
                    <MoreHorizontal aria-hidden="true" size={16} />
                  </summary>
                  <div className="surface absolute right-0 top-full z-50 mt-2 flex items-center gap-0.5 rounded-lg p-1 shadow-2xl shadow-black/60">
                    <a
                      aria-label="Telegram support"
                      className="grid h-9 w-9 shrink-0 place-items-center rounded-md text-signal transition hover:bg-white/[0.06] sm:hidden"
                      href={TELEGRAM_SUPPORT_URL}
                      rel="noopener noreferrer"
                      target="_blank"
                      title="Telegram support"
                    >
                      <TelegramIcon className="h-4 w-4" />
                    </a>
                    <a
                      aria-label="Veydrift documentation"
                      className="grid h-9 w-9 shrink-0 place-items-center rounded-md text-slate-300 transition hover:bg-white/[0.06] hover:text-white sm:hidden"
                      href="/docs"
                      title="Veydrift documentation"
                    >
                      <CircleHelp className="h-4 w-4" size={16} strokeWidth={2} />
                    </a>
                    <SoundToggle className="grid h-9 w-9 shrink-0 place-items-center rounded-md text-slate-300 transition hover:bg-white/[0.06] hover:text-white sm:hidden" />
                  </div>
                </details>
              </div>
            </div>
            {queue && <span className="inline-flex h-6 max-w-40 items-center truncate rounded bg-white/10 px-2 text-xs leading-none text-slate-300">{queue.label}</span>}
            {researchQueue && <span className="inline-flex h-6 max-w-40 items-center truncate rounded bg-cyan-300/10 px-2 text-xs leading-none text-cyan-200">{researchQueue.label}</span>}
          </div>

          <div className="hidden min-w-0 max-w-full items-center gap-2 sm:flex sm:justify-end sm:gap-3">
            <a
              aria-label="Telegram support"
              className="hidden h-7 w-7 shrink-0 items-center justify-center rounded border border-signal/35 bg-signal/10 text-[11px] font-semibold leading-none text-signal transition hover:bg-signal/20 sm:inline-flex lg:w-auto lg:gap-1.5 lg:px-2"
              href={TELEGRAM_SUPPORT_URL}
              rel="noopener noreferrer"
              target="_blank"
              title="Telegram support"
            >
              <TelegramIcon className="h-3.5 w-3.5" />
              <span className="sr-only lg:not-sr-only">Telegram</span>
            </a>
            <FeedbackButton
              className="hidden h-7 w-7 shrink-0 items-center justify-center rounded border border-white/15 bg-white/[0.06] text-[11px] font-semibold leading-none text-slate-200 transition hover:bg-white/10 hover:text-white sm:inline-flex lg:w-auto lg:gap-1.5 lg:px-2"
              label={<span className="sr-only lg:not-sr-only">Feedback</span>}
            />
            <a
              aria-label="Veydrift documentation"
              className="hidden h-7 w-7 shrink-0 items-center justify-center rounded border border-cyan-300/35 bg-cyan-300/10 text-cyan-100 transition hover:bg-cyan-300/20 sm:inline-flex"
              href="/docs"
              title="Veydrift documentation"
            >
              <CircleHelp className="h-3.5 w-3.5" size={14} strokeWidth={2} />
            </a>
            <SoundToggle className="hidden h-7 w-7 shrink-0 items-center justify-center rounded border border-white/15 bg-white/[0.06] text-slate-300 transition hover:bg-white/10 sm:inline-flex" />
            {isWalletConnected && account && <span className="inline-flex h-6 max-w-[7.25rem] items-center truncate font-mono text-xs leading-none text-slate-400">{shortAddress(account)}</span>}
          </div>
        </div>
      </div>
    </div>
  );
}

function ResourcePip({ abbr, label, value, rate, cap, color, scope }: { abbr: string; label: string; value: number; rate?: number | undefined; cap?: number | undefined; color: string; scope?: string | undefined }) {
  const pct = cap && cap > 0 ? Math.min(100, Math.round((value / cap) * 100)) : 0;
  return (
    <details
      className="group relative block min-w-0 rounded whitespace-nowrap sm:rounded-none"
      data-close-outside
      data-resource={abbr}
      ref={detailsCloseOutsideRef}
    >
      <summary
        className="flex h-7 w-full cursor-pointer list-none items-center justify-center rounded px-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300/60 sm:h-6 sm:justify-start sm:px-0 [&::-webkit-details-marker]:hidden"
        title={resourceTitle(label, value, rate, cap)}
      >
        <span className="inline-flex min-w-0 items-center gap-0.5 sm:gap-1.5">
          <span className={`text-[11px] font-semibold leading-none sm:text-xs ${color}`}>
            <span className="sm:hidden">{abbr}</span>
            <span className="hidden sm:inline">{label}</span>
          </span>
          <span className={`min-w-0 truncate text-[11px] leading-none sm:text-xs ${pct >= 90 ? "resource-cap-warning text-amber-100" : "text-white"}`}>
            <ResourceAmount key={`${scope}:${abbr}`} value={value} />
          </span>
          {rate !== undefined && <span className="hidden text-[10px] leading-none text-slate-500 sm:inline">{formatRate(rate)}</span>}
          {pct >= 90 && <span className="resource-cap-warning hidden text-[10px] leading-none text-amber-400 sm:inline">{pct}%</span>}
        </span>
      </summary>
      <div className={`${popoverClassName} sm:w-60`}>
        <div className="flex items-baseline justify-between gap-3">
          <span className={`text-sm font-semibold ${color}`}>{label}</span>
          <span className="text-sm font-semibold tabular-nums text-white">{format(value)}</span>
        </div>
        {cap !== undefined && cap > 0 ? (
          <div className="mt-2">
            <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
              <div className={`h-full rounded-full ${pct >= 90 ? "bg-amber-400" : storageBarColors[color] ?? "bg-cyan-300"}`} style={{ width: `${pct}%` }} />
            </div>
            <div className="mt-1 flex justify-between gap-3 text-[11px] leading-4 text-slate-400">
              <span>{pct}% of storage</span>
              <span className="tabular-nums">{format(cap)}</span>
            </div>
          </div>
        ) : null}
        {rate !== undefined && (
          <div className="mt-2 flex justify-between gap-3 border-t border-cyan-300/10 pt-2 text-[11px] leading-4">
            <span className="text-slate-400">Production</span>
            <span className="font-semibold tabular-nums text-slate-100">{formatRate(rate)}</span>
          </div>
        )}
      </div>
    </details>
  );
}

// Animation owns display values only; balances and affordability stay in the store.
class ResourceAmount extends Component<{ value: number }, { value: number; direction?: "up" | "down" | undefined }> {
  override state = { value: this.props.value, direction: undefined as "up" | "down" | undefined };
  private frame = 0;

  override componentDidUpdate(previous: { value: number }) {
    if (previous.value === this.props.value) return;
    cancelAnimationFrame(this.frame);
    const target = this.props.value;
    const from = this.state.value;
    if (document.hidden || matchMedia("(prefers-reduced-motion: reduce)").matches || from === target) {
      this.setState({ value: target, direction: undefined });
      return;
    }
    this.setState({ direction: target > from ? "up" : "down" });
    const started = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - started) / 450);
      this.setState({ value: from + (target - from) * (1 - (1 - progress) ** 3) });
      if (progress < 1) this.frame = requestAnimationFrame(tick);
    };
    this.frame = requestAnimationFrame(tick);
  }

  override componentWillUnmount() {
    cancelAnimationFrame(this.frame);
  }

  override render() {
    return (
      <span aria-label={format(this.props.value)} className={`inline-block tabular-nums ${this.state.direction ? `resource-flash-${this.state.direction}` : ""}`} data-resource-amount data-direction={this.state.direction} key={this.props.value}>
        <span aria-hidden="true" className="sm:hidden">{formatCompact(this.state.value)}</span>
        <span aria-hidden="true" className="hidden sm:inline">{format(this.state.value)}</span>
      </span>
    );
  }
}

function EnergyPip({
  context,
  produced,
  rates,
  required,
  scaleBps,
  crawlerProduction,
  sources,
}: {
  context: string;
  produced: number;
  rates: Resources;
  required: number;
  scaleBps: number;
  crawlerProduction?: CrawlerProductionInfo | null | undefined;
  sources?: EnergyBalance["sources"] | undefined;
}) {
  const current = produced - required;
  const tone = current < 0 ? "text-red-300" : "text-lime-300";
  const showShortageFactor = current < 0 && required > 0 && scaleBps < BPS;
  const productionPercent = Math.floor((scaleBps * 100) / BPS);
  const energyExplanation = energyExplanationTitle({ context, produced, required, scaleBps, sources });
  const popupExplanation = `${energyExplanation} ${crawlerExplanationTitle(crawlerProduction)}`;

  return (
    <div
      className="flex h-7 min-w-0 items-center justify-center whitespace-nowrap px-0.5 sm:h-6 sm:justify-start sm:px-0"
      title={
        showShortageFactor ? `${format(produced)} produced / ${format(required)} required; production reduced to ${productionPercent}%` : `${format(produced)} produced / ${format(required)} required`
      }
    >
      <span className="inline-flex min-w-0 items-center gap-0.5 sm:gap-1.5">
        <span className={`text-[11px] font-semibold leading-none sm:text-xs ${tone}`}>
          <span className="sm:hidden">E</span>
          <span className="hidden sm:inline">Energy</span>
        </span>
        <span className={`min-w-0 truncate text-[11px] leading-none sm:text-xs ${current < 0 ? "text-red-200" : "text-white"}`}>
          <span className="sm:hidden">{formatCompact(current)}</span>
          <span className="hidden sm:inline">{format(current)}</span>
        </span>
        {required > 0 && (
          <span className="hidden text-[10px] leading-none text-slate-500 sm:inline">
            {format(produced)}/{format(required)}
          </span>
        )}
        {showShortageFactor && (
          <span className="text-[9px] font-semibold leading-none text-red-200 sm:text-[10px]">
            <span className="sm:hidden">{productionPercent}%</span>
            <span className="hidden sm:inline">{productionPercent}% output</span>
          </span>
        )}
        <details className="group relative ml-0.5 inline-flex shrink-0 sm:ml-1" data-close-outside ref={detailsCloseOutsideRef}>
          <summary
            aria-label={popupExplanation}
            className="inline-grid h-7 w-7 cursor-pointer list-none place-items-center rounded-full text-slate-400 transition hover:bg-white/[0.06] hover:text-cyan-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300/60 group-open:text-cyan-200 sm:h-5 sm:w-5 [&::-webkit-details-marker]:hidden"
            title="Resources explanation"
          >
            <Info aria-hidden="true" size={12} strokeWidth={2.25} />
          </summary>
          <div className={`${popoverClassName} sm:w-72`}>
            <PopoverSection title="Production">
              <PopoverRow label={<span className="text-amber-300">Metal</span>} value={formatRate(rates.metal)} />
              <PopoverRow label={<span className="text-cyan-300">Crystal</span>} value={formatRate(rates.crystal)} />
              <PopoverRow label={<span className="text-emerald-300">Deuterium</span>} value={formatRate(rates.deuterium)} />
            </PopoverSection>
            <PopoverSection title="Energy">
              <PopoverRow label="Produced" value={format(produced)} />
              <PopoverRow label="Consumed" value={format(required)} />
              <PopoverRow label="Balance" value={format(current)} valueClassName={current < 0 ? "text-red-200" : "text-lime-200"} />
            </PopoverSection>
            {sources && (
              <PopoverSection title="Energy sources">
                <PopoverRow label="Solar Plant" value={format(sources.solarPlant)} />
                <PopoverRow
                  label="Fusion Reactor"
                  value={<>{format(sources.fusionReactor)}<span className="ml-1 font-normal text-slate-400">· {format(sources.fusionReactorDeuteriumConsumed)} D/h</span></>}
                />
                <PopoverRow
                  label="Solar Satellites"
                  value={<>{format(sources.solarSatellites)}<span className="ml-1 font-normal text-slate-400">· {format(sources.solarSatelliteCount)} × {format(sources.solarSatelliteEnergy)}</span></>}
                />
              </PopoverSection>
            )}
            <CrawlerProductionDetails crawlerProduction={crawlerProduction} />
            <p className={`mt-2.5 border-t border-cyan-300/10 pt-2.5 text-[11px] leading-4 ${showShortageFactor ? "text-red-200" : "text-slate-400"}`}>
              {showShortageFactor ? `Insufficient energy reduces mine output to ${productionPercent}% until you add more energy production or reduce consumption.` : "Mine output is fully powered."}
            </p>
          </div>
        </details>
      </span>
    </div>
  );
}

function CrawlerProductionDetails({ crawlerProduction }: { crawlerProduction?: CrawlerProductionInfo | null | undefined }) {
  if (!crawlerProduction) {
    return (
      <SkeletonRegion label="Loading crawler production">
        <dl className="mt-2.5 grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 border-t border-cyan-300/10 pt-2.5 text-[11px] leading-4">
          <dt className="text-slate-400">Crawler boost</dt>
          <dd><Skeleton className="h-4 w-16" /></dd>
          <dt className="text-slate-400">Crawlers</dt>
          <dd><Skeleton className="h-4 w-16" /></dd>
          <dt className="text-slate-400">Metal impact</dt>
          <dd><Skeleton className="h-4 w-16" /></dd>
          <dt className="text-slate-400">Crystal impact</dt>
          <dd><Skeleton className="h-4 w-16" /></dd>
          <dt className="text-slate-400">Deuterium impact</dt>
          <dd><Skeleton className="h-4 w-16" /></dd>
        </dl>
      </SkeletonRegion>
    );
  }

  return (
    <>
      <dl className="mt-2.5 grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 border-t border-cyan-300/10 pt-2.5 text-[11px] leading-4">
        <dt className="text-slate-400">Crawler boost</dt>
        <dd className="text-right font-semibold text-slate-100">{formatCrawlerBoost(crawlerProduction.boostBps)}</dd>
        <dt className="text-slate-400">Crawlers</dt>
        <dd className="text-right font-semibold text-slate-100">
          {format(crawlerProduction.effective)} / {format(crawlerProduction.total)} effective
        </dd>
        <dt className="text-slate-400">Effective cap</dt>
        <dd className={crawlerProduction.capped ? "text-right font-semibold text-amber-200" : "text-right font-semibold text-slate-100"}>{format(crawlerProduction.maxEffective)}</dd>
        <dt className="text-slate-400">Metal impact</dt>
        <dd className="text-right font-semibold text-slate-100">{formatCrawlerImpact(crawlerProduction.productionIncreasePerHour.metal)}</dd>
        <dt className="text-slate-400">Crystal impact</dt>
        <dd className="text-right font-semibold text-slate-100">{formatCrawlerImpact(crawlerProduction.productionIncreasePerHour.crystal)}</dd>
        <dt className="text-slate-400">Deuterium impact</dt>
        <dd className="text-right font-semibold text-slate-100">{formatCrawlerImpact(crawlerProduction.productionIncreasePerHour.deuterium)}</dd>
      </dl>
      <p className={`mt-2 text-[11px] leading-4 ${crawlerProduction.capped ? "text-amber-200" : "text-slate-400"}`}>
        {crawlerProduction.total <= 0
          ? "No crawlers are boosting this planet yet."
          : crawlerProduction.capped
            ? "Extra crawlers above the effective cap are idle until mine levels increase."
            : "Only effective crawlers contribute to mine production."}
      </p>
    </>
  );
}

function format(value: number): string {
  return formatter.format(Math.floor(value));
}

function formatCompact(value: number): string {
  const rounded = Math.floor(value);
  if (Math.abs(rounded) < 10_000) return format(rounded);
  return compactFormatter.format(rounded);
}

function formatCrawlerBoost(boostBps: string): string {
  const bps = Number(boostBps);
  if (!Number.isFinite(bps) || bps <= 0) return "+0%";
  return `+${(bps / 100).toLocaleString("en-US", { maximumFractionDigits: 2 })}%`;
}

function formatCrawlerImpact(value: number | string): string {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric <= 0) return "0/h";
  return formatRate(numeric);
}

// A negative rate is a Fusion Reactor draw burning the store.
function formatRate(value: number): string {
  return `${value < 0 ? "" : "+"}${format(value)}/h`;
}

function crawlerExplanationTitle(crawler: CrawlerProductionInfo | null | undefined): string {
  if (!crawler) {
    return "Crawler production details are loading.";
  }

  const details = [
    `Crawler boost ${formatCrawlerBoost(crawler.boostBps)}.`,
    `${format(crawler.effective)} of ${format(crawler.total)} crawlers effective.`,
    `Effective cap ${format(crawler.maxEffective)}.`,
    `Impact: ${formatCrawlerImpact(crawler.productionIncreasePerHour.metal)} metal, ${formatCrawlerImpact(crawler.productionIncreasePerHour.crystal)} crystal, ${formatCrawlerImpact(crawler.productionIncreasePerHour.deuterium)} deuterium.`,
  ];
  if (crawler.total <= 0) {
    details.push("No crawlers are boosting this planet yet.");
  } else if (crawler.capped) {
    details.push("Extra crawlers above the effective cap are idle until mine levels increase.");
  } else {
    details.push("Only effective crawlers contribute to mine production.");
  }
  return details.join(" ");
}

function resourceTitle(label: string, value: number, rate: number | undefined, cap: number | undefined): string {
  const details = [`${label}: ${format(value)}`];
  if (rate !== undefined) details.push(formatRate(rate));
  if (cap !== undefined) details.push(`Cap ${format(cap)}`);
  return details.join(" / ");
}
