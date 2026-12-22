import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import "../inspector.css";

/** Leads from the calculator and Inspector back to the page where the member chose between them. */
export function CivantaBack() {
  return (
    <Link to="/civanta" className="civanta-back">
      <ArrowLeft size={17} aria-hidden="true" /> CIVanta
    </Link>
  );
}
