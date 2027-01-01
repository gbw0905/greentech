import { Link } from "@tanstack/react-router";
import { useState, type CSSProperties } from "react";
import {
  ArrowRight,
  Check,
  Droplet,
  Factory,
  File,
  FileSpreadsheet,
  Leaf,
  Pause,
  Play,
} from "lucide-react";
import styles from "./CivantaHome.module.css";

const CHOICES = [
  {
    to: "/civanta/calculator",
    kind: "calculator",
    badge: "Uses your plant’s data",
    title: "CIvanta Calculator",
    text: "Quantify lifecycle carbon intensity at facility level and evaluate emission reduction scenarios.",
    features: ["84 fuel pathways", "Build, run, optimize", "LCFS, RINs and 45Z", "Saved to your account"],
    action: "Launch Calculator",
  },
  {
    to: "/civanta/inspector",
    kind: "inspector",
    badge: "Uses your records and bills",
    title: "CIvanta Inspector",
    text: "Reconcile source documents with reported data and compile an Excel evidence package for third-party verification.",
    features: ["PDF, Excel, CSV or photos", "Figures beside documents", "Missing-month checks", "Excel for your verifier"],
    action: "Launch Inspector",
  },
] as const;

function CalculatorDiagram() {
  return (
    <div className={styles.calculatorDiagram} aria-hidden="true">
      {[
        { Icon: Leaf, label: "Feedstock" },
        { Icon: Factory, label: "Process" },
        { Icon: Droplet, label: "Fuel" },
      ].map(({ Icon, label }) => (
        <div className={styles.diagramNode} key={label}>
          <span className={styles.circle}>
            <Icon size={34} strokeWidth={1.65} />
          </span>
          <span>{label}</span>
        </div>
      ))}
      <div className={styles.diagramNode}>
        <span className={styles.gauge}>
          <svg viewBox="0 0 100 62" aria-hidden="true">
            <path d="M10 48a40 40 0 0 1 80 0" className={styles.gaugeTrack} />
            <path d="M10 48a40 40 0 0 1 80 0" pathLength="100" className={styles.gaugeFill} />
            <path d="M50 48V17" className={styles.gaugeNeedle} />
            <circle cx="50" cy="48" r="4.5" className={styles.gaugeHub} />
          </svg>
        </span>
        <span>gCO₂e/MJ</span>
      </div>
    </div>
  );
}

function InspectorDiagram() {
  return (
    <div className={styles.inspectorDiagram} aria-hidden="true">
      <div className={styles.documentStack}>
        {["Gas bill", "Power", "Invoice"].map((label) => (
          <span className={styles.document} key={label}>
            <File size={17} strokeWidth={1.8} />
            {label}
          </span>
        ))}
      </div>
      <span className={styles.diagramConnector} />
      <div className={styles.diagramNode}>
        <div className={styles.monthGrid}>
          {Array.from({ length: 12 }, (_, index) => (
            <span key={index} style={{ "--check-delay": `${(index * 0.22).toFixed(2)}s` } as CSSProperties}>
              <Check size={15} strokeWidth={2.5} />
            </span>
          ))}
        </div>
        <span>12 months checked</span>
      </div>
      <span className={styles.diagramConnector} />
      <div className={styles.diagramNode}>
        <span className={styles.verifierFile}>
          <FileSpreadsheet size={62} strokeWidth={1.35} />
          <span className={styles.xlsx}>XLSX</span>
        </span>
        <span>Verifier file</span>
      </div>
    </div>
  );
}

/** Entry point for CI calculation and supporting verification evidence. */
export function CivantaHome() {
  const [motionPaused, setMotionPaused] = useState(false);

  return (
    <main className={styles.hero} data-motion-paused={motionPaused ? "true" : undefined}>
      <div className={styles.content}>
        <header className={styles.intro}>
          <div className={styles.introTop}>
            <p className={styles.wordmark}>
              CIVanta<span aria-hidden="true">.</span>
            </p>
            <button
              type="button"
              className={styles.motionControl}
              onClick={() => setMotionPaused((paused) => !paused)}
              aria-label={motionPaused ? "Resume workflow animations" : "Pause workflow animations"}
              title={motionPaused ? "Resume workflow animations" : "Pause workflow animations"}
            >
              {motionPaused ? <Play size={17} aria-hidden="true" /> : <Pause size={17} aria-hidden="true" />}
            </button>
          </div>
          <h1>Calculate your carbon intensity, then back it up with evidence</h1>
        </header>
        <div className={styles.choices}>
          {CHOICES.map(({ to, kind, badge, title, text, features, action }) => (
            <article className={styles.card} data-kind={kind} key={to}>
              <div className={styles.visual}>
                <span className={styles.badge}>{badge}</span>
                {kind === "calculator" ? <CalculatorDiagram /> : <InspectorDiagram />}
              </div>
              <div className={styles.cardBody}>
                <h2>{title}</h2>
                <p>{text}</p>
                <ul className={styles.features}>
                  {features.map((feature) => (
                    <li key={feature}>
                      <Check size={16} strokeWidth={2.5} aria-hidden="true" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
                <Link to={to} className={styles.action}>
                  {action}
                  <ArrowRight size={17} aria-hidden="true" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      </div>
    </main>
  );
}
