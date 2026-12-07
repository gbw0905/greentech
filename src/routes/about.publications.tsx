import { createFileRoute } from "@tanstack/react-router";
import { Download, ExternalLink } from "lucide-react";
import { InformationPage } from "@/components/InformationPage";
import "@/features/insights/insights.css";

const title = "Publications";
const description = "Reports and analysis from Global Bioenergy Watch.";
const reportTitle = "Biofuel for Climate Mitigation and Energy Diversification in Bangladesh";
const reportUrl = "/publications/Report_GBW_08001.pdf";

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
            <a href={reportUrl} target="_blank" rel="noopener">
              Read report <ExternalLink size={15} aria-hidden="true" />
            </a>
            <a href={reportUrl} download>
              Download PDF <Download size={15} aria-hidden="true" />
            </a>
          </div>
        </div>
      </article>
    </InformationPage>
  );
}
