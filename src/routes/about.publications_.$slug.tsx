import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ArrowLeft, Download } from "lucide-react";
import { DocumentViewer } from "@/features/documents/components/DocumentViewer";
import { publications } from "@/features/insights/publications";
import "@/components/PageDesign.css";
import "@/components/IntelligencePage.css";
import "@/features/insights/insights.css";

export const Route = createFileRoute("/about/publications_/$slug")({
  loader: ({ params }) => {
    const report = publications.find((item) => item.slug === params.slug);
    if (!report) throw notFound();
    return report;
  },
  head: ({ loaderData }) => ({
    meta: [{ title: (loaderData?.title ?? "Publications") + " — Global Bioenergy Watch" }],
  }),
  component: ReportPage,
});

function ReportPage() {
  const report = Route.useLoaderData();

  return (
    <main className="desk-design about-page">
      <div className="wrap content">
        <section className="publication-reader" aria-labelledby="report-title">
          <Link className="publication-reader-back" to="/about/publications">
            <ArrowLeft size={16} aria-hidden="true" /> Publications
          </Link>
          <header className="publication-reader-head">
            <div>
              <h1 id="report-title">{report.title}</h1>
            </div>
            <a className="publication-download" href={report.pdf} download>
              <Download size={17} aria-hidden="true" /> Download PDF
            </a>
          </header>
          <DocumentViewer source={report.pdf} fileType="pdf" activeReference={null} fitWidth />
        </section>
      </div>
    </main>
  );
}
