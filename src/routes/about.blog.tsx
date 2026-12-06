import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { InformationPage } from "@/components/InformationPage";
import { publications, publicationTypes } from "@/features/insights/publications";
import "@/features/insights/insights.css";

const title = "GBW Insights";
const description = "Reports, analysis and brief updates on global bioenergy policy and markets.";

export const Route = createFileRoute("/about/blog")({
  head: () => ({
    meta: [
      { title: title + " — Global Bioenergy Watch" },
      { name: "description", content: description },
    ],
    links: [{ rel: "canonical", href: "https://globalbioenergywatch.org/about/blog" }],
  }),
  component: BlogPage,
});

function BlogPage() {
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const terms = search.trim().toLowerCase().split(/\s+/);
  const results = publications.filter((publication) => {
    const searchable = [
      publication.title,
      publication.type,
      publication.publisher,
      publication.summary,
    ]
      .join(" ")
      .toLowerCase();
    return (!type || publication.type === type) && terms.every((term) => searchable.includes(term));
  });
  const [featured] = publications;

  return (
    <InformationPage active="blog" title={title} subtitle={description}>
      <section className="card insights-feature" aria-labelledby="featured-publication">
        <div className="insights-feature-body">
          <span className="insights-type">Featured report</span>
          <h2 id="featured-publication">{featured.title}</h2>
          <p>{featured.summary}</p>
          <a className="insights-feature-link" href={featured.url}>
            Read at the IEA
          </a>
        </div>
        <img src={featured.cover} width={1200} height={800} alt="" />
      </section>

      <section className="insights-archive" aria-labelledby="publications">
        <h2 id="publications">Browse publications</h2>
        <p className="insights-credits">
          Selected by Global Bioenergy Watch. Links open the original publisher’s site. Cover images
          are AI-generated illustrations.
        </p>
        <div className="insights-controls">
          <label>
            Search
            <input
              type="search"
              placeholder="Search by title or keyword"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <label>
            Publication type
            <select value={type} onChange={(event) => setType(event.target.value)}>
              <option value="">All publications</option>
              {publicationTypes.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
        </div>
        <p className="insights-results" role="status">
          {results.length
            ? results.length + (results.length === 1 ? " publication" : " publications")
            : "No publications match your search."}
        </p>
        <div className="insights-grid">
          {results.map((publication) => (
            <article className="insights-card" key={publication.url}>
              <img src={publication.cover} width={960} height={640} loading="lazy" alt="" />
              <div className="insights-caption">
                <span className="insights-type" data-type={publication.type}>
                  {publication.type}
                </span>
                <h3>{publication.title}</h3>
                <a
                  href={publication.url}
                  aria-label={publication.title + " — " + publication.publisher}
                >
                  Read at {publication.publisher} <span aria-hidden="true">↗</span>
                </a>
              </div>
            </article>
          ))}
        </div>
      </section>
    </InformationPage>
  );
}
