import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, BookOpen, Download, LockKeyhole } from "lucide-react";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useAuthSession } from "@/features/auth/hooks/useAuthSession";
import { DocumentViewer } from "@/features/documents/components/DocumentViewer";
import { previewLine } from "@/features/insights/publications";
import { getPublicationFn } from "@/features/insights/publications-functions";
import "@/components/PageDesign.css";
import "@/components/IntelligencePage.css";
import "@/features/insights/insights.css";

export const Route = createFileRoute("/about/publications_/$slug")({
  loader: async ({ params }) => {
    const report = await getPublicationFn({ data: { slug: params.slug } });
    if (!report) throw notFound();
    return report;
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: (loaderData?.title ?? "Publications") + " — Global Bioenergy Watch" },
      ...(loaderData?.summary ? [{ name: "description", content: loaderData.summary }] : []),
      ...(loaderData ? [{ property: "og:image", content: loaderData.cover }] : []),
    ],
  }),
  component: ReportPage,
});

function ReportPage() {
  const report = Route.useLoaderData();
  const { signedIn, loading } = useAuthSession();
  const reportUrl = "/api/publications/" + report.slug;

  return (
    <main className="desk-design about-page">
      <div className="wrap content">
        <section className="publication-reader" aria-labelledby="report-title">
          <Link className="publication-reader-back" to="/about/publications">
            <ArrowLeft size={16} aria-hidden="true" /> Publications
          </Link>
          <Dialog>
            <header className="publication-reader-head">
              <div>
                <h1 id="report-title">{report.title}</h1>
              </div>
              {signedIn ? (
                <a className="publication-download" href={reportUrl + "?download"} download>
                  <Download size={17} aria-hidden="true" /> Download PDF
                </a>
              ) : (
                <DialogTrigger asChild>
                  <button type="button" className="publication-download" disabled={loading}>
                    <Download size={17} aria-hidden="true" /> Download PDF
                  </button>
                </DialogTrigger>
              )}
            </header>
            <DocumentViewer
              source={signedIn ? reportUrl : report.previewPdf}
              fileType="pdf"
              activeReference={null}
              fitWidth
              endMatter={
                !signedIn ? (
                  <aside className="publication-preview-end" aria-labelledby="preview-end-title">
                    <BookOpen size={24} aria-hidden="true" />
                    <div>
                      <h2 id="preview-end-title">Continue reading the full report</h2>
                      <p>{previewLine(report.previewPages)} Sign in to read the rest.</p>
                    </div>
                    <DialogTrigger asChild>
                      <button type="button" className="publication-signin" disabled={loading}>
                        Sign in to continue <ArrowRight size={17} aria-hidden="true" />
                      </button>
                    </DialogTrigger>
                  </aside>
                ) : null
              }
            />
            <DialogContent
              className="publication-signin-dialog w-11/12 max-w-md rounded-2xl"
              overlayClassName="bg-[#0a2238]/65 backdrop-blur-[2px]"
            >
              <span className="publication-lock" aria-hidden="true">
                <LockKeyhole size={23} />
              </span>
              <DialogTitle>Sign in to access the full report</DialogTitle>
              <DialogDescription>
                Sign in to your GBW account to keep reading and download the PDF.
              </DialogDescription>
              <div className="publication-signin-actions">
                <DialogClose asChild>
                  <button type="button" className="publication-download">
                    Back to preview
                  </button>
                </DialogClose>
                <Link to="/auth" className="publication-signin">
                  Sign in <ArrowRight size={17} aria-hidden="true" />
                </Link>
              </div>
            </DialogContent>
          </Dialog>
        </section>
      </div>
    </main>
  );
}
