import { useEffect, useRef, useState } from "react";
import { ArrowRight, Globe2, X } from "lucide-react";
import type { HomeStats } from "../home-stats";
import type { BioenergyMarketValue } from "../bioenergy-market-value";
import { DottedPolicyGlobe } from "./DottedPolicyGlobe";
import styles from "./HomeHero.module.css";

export function HomeHero({
  stats,
  marketValue,
}: {
  stats: HomeStats | null;
  marketValue: BioenergyMarketValue | null;
}) {
  const globeDialog = useRef<HTMLDialogElement>(null);
  const [globeOpen, setGlobeOpen] = useState(false);

  return (
    <section
      className={`${styles.hero} home-hero`}
      aria-labelledby="home-hero-title"
      data-motion-owned="true"
    >
      <div className={styles.scene}>
        <div className={`${styles.layout} home-container`}>
          <div className={styles.copy}>
            <h1 id="home-hero-title" className={styles.title}>
              Global bioenergy policy and markets, in one place.
            </h1>
            <p className={styles.description}>
              Explore fuel mandates by country, follow prices across bioenergy markets, and estimate
              the carbon intensity of a fuel pathway with CIvanta.
            </p>
            <div className={styles.actions}>
              <a href="#map" className={styles.primary}>
                Open the policy map <ArrowRight size={18} aria-hidden="true" />
              </a>
              <a href="#updates" className={styles.secondary}>
                Read today&apos;s updates
              </a>
            </div>
          </div>
          <div className={styles.visual}>
            <img
              className={styles.landscape}
              src="/civanta-workspace/assets/civanta-landscape.jpg"
              width={1536}
              height={1024}
              alt=""
              fetchPriority="high"
            />
            <a href="/civanta" className={styles.featureLink}>
              <span>
                <small>CIvanta</small>Model a fuel pathway
              </span>
              <ArrowRight size={23} aria-hidden="true" />
            </a>
            <button
              type="button"
              className={styles.globeButton}
              aria-haspopup="dialog"
              onClick={() => {
                globeDialog.current?.showModal();
                setGlobeOpen(true);
              }}
            >
              <Globe2 size={17} aria-hidden="true" /> Explore the globe
            </button>
          </div>
        </div>
      </div>
      <dialog
        ref={globeDialog}
        className={styles.dialog}
        aria-labelledby="home-globe-title"
        onClose={() => setGlobeOpen(false)}
      >
        <div className={styles.dialogHeader}>
          <h2 id="home-globe-title">Explore the globe</h2>
          <button
            type="button"
            aria-label="Close globe"
            onClick={() => globeDialog.current?.close()}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        {globeOpen && <DottedPolicyGlobe />}
      </dialog>
      <dl className={`${styles["stats"]} home-container`}>
        {[
          {
            value: stats?.total ?? null,
            label: "Updates in archive",
            note: "Rolling 180 days · refreshed as sources are reviewed.",
          },
          {
            value: stats?.countries ?? null,
            label: "Jurisdictions",
            note: "Countries and regions with a policy profile.",
          },
          {
            value: stats?.policy ?? null,
            label: "Policy updates",
            note: "Classified policy updates in the archive.",
          },
        ].map((stat) => (
          <div key={stat.label} className={styles["stat"]}>
            <dd>
              <HeroStat value={stat.value} />
            </dd>
            <dt>{stat.label}</dt>
            <p>{stat.note}</p>
          </div>
        ))}
        <div className={styles["stat"]}>
          <dd>
            {marketValue
              ? `$${(marketValue.usd / 1_000_000_000).toLocaleString("en-US", { maximumFractionDigits: 1 })}B`
              : "—"}
          </dd>
          <dt>Global bioenergy market</dt>
          <p>
            {marketValue
              ? `${marketValue.year} annual market estimate`
              : "Data temporarily unavailable"}
          </p>
        </div>
      </dl>
    </section>
  );
}

function HeroStat({ value }: { value: number | null }) {
  const numberRef = useRef<HTMLSpanElement>(null);
  const animated = useRef(false);
  const formatted = value === null ? "—" : value.toLocaleString("en-US");
  useEffect(() => {
    const element = numberRef.current;
    if (!element) return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (value === null || animated.current || value <= 0 || media.matches) {
      element.textContent = formatted;
      return;
    }
    let frame = 0;
    let started: number | null = null;
    const draw = (now: number) => {
      started ??= now;
      const progress = Math.min(1, (now - started) / 1800);
      const count = value * (1 - (1 - progress) ** 3);
      element.textContent = Math.round(count).toLocaleString("en-US");
      if (progress < 1) frame = requestAnimationFrame(draw);
      else {
        element.textContent = formatted;
        animated.current = true;
      }
    };
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        observer.disconnect();
        frame = requestAnimationFrame(draw);
      },
      { threshold: 0.5 },
    );
    const finish = () => {
      if (!media.matches) return;
      observer.disconnect();
      cancelAnimationFrame(frame);
      element.textContent = formatted;
      animated.current = true;
    };
    observer.observe(element);
    media.addEventListener("change", finish);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      media.removeEventListener("change", finish);
    };
  }, [value, formatted]);
  return (
    <>
      <span aria-hidden="true" ref={numberRef}>
        {formatted}
      </span>
      <span className="sr-only">{formatted}</span>
    </>
  );
}
