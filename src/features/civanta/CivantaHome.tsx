import { Link } from "@tanstack/react-router";
import { ArrowRight, Calculator, FileSearch } from "lucide-react";
import "@/features/inspector/inspector.css";

const CHOICES = [
  {
    to: "/civanta/calculator",
    icon: Calculator,
    title: "CIVanta Calculator",
    text: "Quantify lifecycle carbon intensity at facility level and evaluate emission reduction scenarios.",
    action: "Launch Calculator",
  },
  {
    to: "/civanta/inspector",
    icon: FileSearch,
    title: "CIVanta Inspector",
    text: "Reconcile source documents with reported data and compile an Excel evidence package for third-party verification.",
    action: "Launch Inspector",
  },
] as const;

/** The one way into CIVanta: find out a CI, or prove the numbers behind it. */
export function CivantaHome() {
  return (
    <main className="inspector flex-1">
      <div className="inspector-hero">
        <div className="civanta-home">
          <div className="inspector-intro">
            <p className="inspector-wordmark">
              CIVanta<i aria-hidden="true">.</i>
            </p>
            <h1>Calculate your carbon intensity, then back it up with evidence</h1>
          </div>
          <ul>
            {CHOICES.map(({ to, icon: Icon, title, text, action }) => (
              <li key={to}>
                <Link to={to} className="civanta-choice">
                  <span className="civanta-choice-icon" aria-hidden="true">
                    <Icon size={26} />
                  </span>
                  <strong>{title}</strong>
                  <span className="civanta-choice-text">{text}</span>
                  <span className="inspector-button">
                    {action} <ArrowRight size={17} aria-hidden="true" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </main>
  );
}
