import transportCover from "@/assets/insights/saf-cost.jpg";
import euCover from "@/assets/insights/mandate.jpg";
import exportsCover from "@/assets/insights/saf-rule.jpg";
import feedstockCover from "@/assets/insights/uco.jpg";
import lifecycleCover from "@/assets/insights/carbon-intensity.jpg";
import capacityCover from "@/assets/insights/blend.jpg";

export const publicationTypes = ["Report", "Insight", "GBW Flash"] as const;

type Publication = {
  type: (typeof publicationTypes)[number];
  title: string;
  summary: string;
  publisher: string;
  url: string;
  cover: string;
};

// GBW-written headlines and descriptions. Covers are generated illustrations.
export const publications: readonly [Publication, ...Publication[]] = [
  {
    type: "Report",
    title: "Where transport biofuel demand could grow through 2031",
    summary:
      "The IEA outlook covers road, marine and aviation fuels. Its projections show how blending policies and competition for feedstocks could shape the pace of growth.",
    publisher: "International Energy Agency",
    url: "https://www.iea.org/reports/renewables-2026/renewable-transport",
    cover: transportCover,
  },
  {
    type: "Insight",
    title: "Who is responsible for meeting EU aviation fuel requirements?",
    summary:
      "The Commission’s FAQ walks through the responsibilities of fuel suppliers, airlines and airports under ReFuelEU Aviation.",
    publisher: "European Commission",
    url: "https://transport.ec.europa.eu/transport-modes/air/environment/refueleu-aviation/faq-refueleu-aviation_en",
    cover: euCover,
  },
  {
    type: "GBW Flash",
    title: "Where U.S. renewable diesel and other biofuel exports went",
    summary:
      "The EIA tracks shipments in the second half of 2025. The reported export category groups renewable diesel with other biofuels, including sustainable aviation fuel.",
    publisher: "U.S. Energy Information Administration",
    url: "https://www.eia.gov/TodayinEnergy/detail.php?id=67665",
    cover: exportsCover,
  },
  {
    type: "Insight",
    title: "How wet waste could become a source of aviation fuel",
    summary:
      "The Department of Energy profiles a research pathway that converts compounds from wet waste into hydrocarbons for aviation fuel.",
    publisher: "U.S. Department of Energy",
    url: "https://www.energy.gov/cmei/fuels/articles/saf-action-carbon-negative-jet-fuel-made-manure-and-more",
    cover: feedstockCover,
  },
  {
    type: "Insight",
    title: "What goes into a CORSIA aviation fuel emissions score?",
    summary:
      "ICAO’s guide explains the emissions counted across a fuel’s life cycle and when producers can use a default score or calculate one from their own data.",
    publisher: "International Civil Aviation Organization",
    url: "https://www.icao.int/CORSIA/fuels-lifecycle",
    cover: lifecycleCover,
  },
  {
    type: "Report",
    title: "Where U.S. biofuel production capacity is concentrated",
    summary:
      "The EIA’s annual survey shows how installed capacity for ethanol, biodiesel and other biofuels is distributed across U.S. regions.",
    publisher: "U.S. Energy Information Administration",
    url: "https://www.eia.gov/biofuels/capacity/",
    cover: capacityCover,
  },
];
