import { useEffect, useRef, useState } from "react";
import { ArrowRight, Globe2, X } from "lucide-react";
import type { HomeStats } from "../home-stats";
import type { BioenergyMarketValue } from "../bioenergy-market-value";
import { DottedPolicyGlobe } from "./DottedPolicyGlobe";
import fieldImage from "@/assets/topic-ethanol.jpg";
import refineryImage from "@/assets/topic-biodiesel.jpg";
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
          <div>
            <h1 id="home-hero-title" className={styles.title}>
              Global bioenergy policy and markets, in one place.
            </h1>
          </div>
          <div>
            <p className={styles.description}>
              Track fuel mandates by country, follow energy prices, and read the latest policy and
              market news from around the world.
            </p>
            <div className={styles.actions}>
              <a href="#updates" className={styles.primary}>
                Read the latest updates <ArrowRight size={18} aria-hidden="true" />
              </a>
              <a href="#map" className={styles.secondary}>
                Explore the policy map
              </a>
            </div>
          </div>
        </div>
        <div className={styles.visual}>
          <img
            className={styles.field}
            src={fieldImage}
            width={768}
            height={512}
            alt="An agricultural field with a fuel production facility on the horizon"
            fetchPriority="high"
          />
          <img
            className={styles.refinery}
            src={refineryImage}
            width={768}
            height={512}
            alt="Storage tanks and processing equipment at dusk"
          />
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
