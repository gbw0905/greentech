import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { InformationPage } from "@/components/InformationPage";
import { listPublicationsFn } from "@/features/insights/publications-functions";
import "@/features/insights/insights.css";

const title = "Publications";
const description = "Reports and analysis from Global Bioenergy Watch.";

export const Route = createFileRoute("/about/publications")({
  loader: () => listPublicationsFn(),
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
  const publications = Route.useLoaderData();
  return (
    <InformationPage active="publications" title={title} subtitle={description}>
      {publications.length === 0 ? <p className="publication-empty">No reports yet.</p> : null}
      <ul className="publication-list" aria-label="Reports">
        {publications.map((report) => (
          <li key={report.slug}>
            <article className="publication-card">
              <img src={report.cover} width={646} height={913} alt="" />
              <div className="publication-card-caption">
                <span className="publication-card-type">{report.kind}</span>
                <h2>{report.title}</h2>
                <Link
                  to="/about/publications/$slug"
                  params={{ slug: report.slug }}
                  aria-label={"Read report: " + report.title}
                >
                  Read report <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </div>
            </article>
          </li>
        ))}
      </ul>
    </InformationPage>
  );
}
