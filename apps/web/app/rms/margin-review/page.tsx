import { MarginReview } from "@/components/MarginReview";

/**
 * Morning Margin Review (pilot). Static page shell from the CDN; the question goes
 * to a Vercel Function (/api/margin-review) that runs one AI SDK tool,
 * getRouteMargins(month), against the airline's Revenue API.
 */
export default function MarginReviewPage() {
  return (
    <div>
      <h1 className="page-title">Morning Margin Review</h1>
      <p className="page-sub">
        Revenue Management · pilot · Which routes missed their margin budget, and which should the analyst review first?
      </p>
      <MarginReview />
      <div className="card-dark">
        <div className="section-title">How one question travels</div>
        <div className="flow-list">
          {[
            ["Analyst", "Asks in plain language", "This page, served from Vercel's CDN"],
            ["Vercel Function", "AI SDK reads the month and calls getRouteMargins(month)", "Read-only tool, month validated as YYYY-MM"],
            ["Revenue API", "Checks the analyst's access, returns route aggregates", "The airline owns the margin definition and the figures"],
            ["Page", "Ranks routes in code, shows the API's figures, checks the summary against them", "If the API fails, nothing is shown rather than a guess"],
          ].map(([who, what, via], i) => (
            <div className="flow-row" key={who}>
              <div className="flow-step">{i + 1}</div>
              <div className="flow-content"><div className="flow-who"><strong>{who}</strong> — {what}</div><div className="flow-via">{via}</div></div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
