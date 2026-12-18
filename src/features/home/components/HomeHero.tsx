import { useEffect, useRef, useState } from "react";
import type { HomeStats } from "../home-stats";
import type { BioenergyMarketValue } from "../bioenergy-market-value";
import styles from "./HomeHero.module.css";

const SCENES = [
  "/hero/ethanol-production.webp",
  "/hero/renewable-diesel-saf.webp",
  "/hero/biodiesel-production.webp",
] as const;

export const HERO_SLIDE_INTERVAL_MS = 6500;

export function HomeHero({
  stats,
  marketValue,
}: {
  stats: HomeStats | null;
  marketValue: BioenergyMarketValue | null;
}) {
  const heroRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loaded, setLoaded] = useState<number[]>([]);
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    setPlaying(!media.matches);
    const onMotionChange = (event: MediaQueryListEvent) => {
      setPlaying(!event.matches);
    };
    media.addEventListener("change", onMotionChange);
    return () => media.removeEventListener("change", onMotionChange);
  }, []);
  useEffect(() => {
    if (!playing || loaded.length < 2) return;
    const interval = window.setInterval(() => {
      if (document.hidden || heroRef.current?.matches(":hover, :focus-within")) return;
      setActive((previous) => {
        for (let i = 1; i <= SCENES.length; i++) {
          const next = (previous + i) % SCENES.length;
          if (loaded.includes(next)) return next;
        }
        return previous;
      });
    }, HERO_SLIDE_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [playing, loaded]);

  return (
    <section
      className={`${styles["hero"]} home-hero`}
      aria-labelledby="home-hero-title"
      data-motion-owned="true"
    >
      <div ref={heroRef} className={`${styles["layout"]} home-container`}>
        <div className={styles["visual"]} aria-hidden="true">
          {SCENES.map((imagePath, index) => (
            <img
              key={imagePath}
              src={imagePath}
              alt=""
              width={1672}
              height={941}
              loading="eager"
              fetchPriority={index === 0 ? "high" : "low"}
              className={`${styles["scene"]} ${index === active ? styles["active"] : ""}`}
              onLoad={() =>
                setLoaded((previous) =>
                  previous.includes(index) ? previous : [...previous, index],
                )
              }
              ref={(image) => {
                if (image?.complete && image.naturalWidth > 0) {
                  setLoaded((previous) =>
                    previous.includes(index) ? previous : [...previous, index],
                  );
                }
              }}
            />
          ))}
        </div>
        <div className={styles["copy"]}>
          <div className={styles["live"]}>Global bioenergy intelligence</div>
          <h1 id="home-hero-title" className={styles["title"]}>
            Bioenergy intelligence.
            <br />
            Better decisions.
          </h1>
          <p className={styles["description"]}>
            Track global bioenergy policy, follow fuel markets, and understand the lifecycle carbon
            impact of tomorrow’s energy systems.
          </p>
          <div className={styles["actions"]}>
            <a href="#map" className={styles["primary"]}>
              Explore the policy map <span aria-hidden="true">→</span>
            </a>
            <a href="#updates" className={styles["secondary"]}>
              Latest updates <span aria-hidden="true">→</span>
            </a>
          </div>
        </div>
      </div>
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
