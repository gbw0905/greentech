import { createFileRoute, Link } from "@tanstack/react-router";
import { BookOpen, Download } from "lucide-react";
import { InformationPage } from "@/components/InformationPage";
import { reportTitle, reportUrl } from "@/features/insights/gbw-08001";
import "@/features/insights/insights.css";

const title = "Publications";
const description = "Reports and analysis from Global Bioenergy Watch.";

export const Route = createFileRoute("/about/publications")({
  head: () => ({
    meta: [
      { title: title + " — Global Bioenergy Watch" },
      { name: "description", content: description },
    ],
    links: [{ rel: "canonical", href: "https://globalbioenergywatch.org/about/publications" }],
  }),
  component: PublicationsPage,
});

function PublicationsPage() {
  return (
    <InformationPage active="publications" title={title} subtitle={description}>
      <article className="insights-card" aria-labelledby="report-title">
        <div className="insights-cover">
          <img src="/publications/Report_GBW_08001-cover.jpg" width={646} height={913} alt="" />
        </div>
        <div className="insights-caption">
          <div className="insights-meta">
            <span className="insights-type">Report</span>
            <span>GBW 08001</span>
          </div>
          <h2 id="report-title">{reportTitle}</h2>
          <div className="insights-actions">
            <Link to="/about/publications/gbw-08001">
              Read report <BookOpen size={15} aria-hidden="true" />
            </Link>
            <a href={reportUrl} download>
              Download PDF <Download size={15} aria-hidden="true" />
            </a>
          </div>
        </div>
      </article>
    </InformationPage>
  );
}
