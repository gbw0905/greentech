import { createFileRoute } from "@tanstack/react-router";
import { Download } from "lucide-react";
import { InformationPage } from "@/components/InformationPage";
import { reportTitle, reportUrl } from "@/features/insights/gbw-08001";
import { DocumentViewer } from "@/features/documents/components/DocumentViewer";
import "@/components/IntelligencePage.css";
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
      <section className="publication-reader" aria-labelledby="report-title">
        <header className="publication-reader-head">
          <div>
            <p className="k">Report · GBW 08001</p>
            <h2 id="report-title">{reportTitle}</h2>
          </div>
          <a className="publication-download" href={reportUrl} download>
            <Download size={17} aria-hidden="true" /> Download PDF
          </a>
        </header>
        <DocumentViewer source={reportUrl} fileType="pdf" activeReference={null} fitWidth />
      </section>
    </InformationPage>
  );
}
