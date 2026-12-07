import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Download } from "lucide-react";
import { DocumentViewer } from "@/features/documents/components/DocumentViewer";
import { reportTitle, reportUrl } from "@/features/insights/gbw-08001";
import "@/components/PageDesign.css";
import "@/components/IntelligencePage.css";
import "@/features/insights/insights.css";

export const Route = createFileRoute("/about/publications_/gbw-08001")({
  head: () => ({ meta: [{ title: reportTitle + " — Global Bioenergy Watch" }] }),
  component: ReportPage,
});

function ReportPage() {
  return (
    <main className="desk-design about-page">
      <div className="wrap content">
        <div className="publication-reader">
          <Link className="publication-back" to="/about/publications">
            <ArrowLeft size={16} aria-hidden="true" /> Publications
          </Link>
          <header className="publication-reader-head">
            <div>
              <p className="k">Report · GBW 08001</p>
              <h1>{reportTitle}</h1>
            </div>
            <a className="publication-download" href={reportUrl} download>
              <Download size={17} aria-hidden="true" /> Download PDF
            </a>
          </header>
          <DocumentViewer source={reportUrl} fileType="pdf" activeReference={null} fitWidth />
        </div>
      </div>
    </main>
  );
}
