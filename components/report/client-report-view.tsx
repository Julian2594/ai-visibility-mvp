import type { ClientReport } from "@/lib/analysis-results";
import { formatNumber, formatPercent } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
} from "@/components/ui/card";
import type { ReactNode } from "react";

function formatRate(value: number | null | undefined) {
  if (value == null) {
    return "Not available yet";
  }

  return formatPercent(value);
}

function formatValueScore(value: number | null | undefined) {
  if (value == null) {
    return "Not available yet";
  }

  return formatNumber(value);
}

function MetricTile({
  label,
  value,
  helper,
}: {
  label: string;
  value: string;
  helper?: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
        {label}
      </p>
      <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">
        {value}
      </p>
      {helper ? (
        <p className="mt-2 text-sm leading-6 text-slate-600">{helper}</p>
      ) : null}
    </div>
  );
}

function SectionHeader({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="space-y-2">
      <h2 className="text-2xl font-semibold tracking-tight text-slate-950">
        {title}
      </h2>
      <p className="max-w-3xl text-sm leading-6 text-slate-600">{description}</p>
    </div>
  );
}

export function ClientReportView({
  report,
  badge,
  heading,
  description,
  headerMeta,
  actions,
}: {
  report: ClientReport;
  badge?: string;
  heading: string;
  description?: string;
  headerMeta?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-3">
          {badge ? (
            <Badge
              variant="outline"
              className="border-emerald-200 bg-emerald-50 text-emerald-900"
            >
              {badge}
            </Badge>
          ) : null}
          <div className="space-y-2">
            {headerMeta}
            <h1 className="text-3xl font-semibold tracking-tight text-slate-950">
              {heading}
            </h1>
            {description ? (
              <p className="max-w-3xl text-base leading-7 text-slate-600">
                {description}
              </p>
            ) : null}
          </div>
        </div>

        {actions ? <div className="flex flex-wrap gap-3">{actions}</div> : null}
      </div>

      <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50">
        <CardHeader className="gap-4">
          <SectionHeader
            title={report.aiVisibilityScore.title}
            description={report.aiVisibilityScore.description}
          />
          <div className="flex flex-wrap items-center gap-3">
            <span className="rounded-full bg-slate-950 px-5 py-2 text-3xl font-semibold tracking-tight text-white">
              {report.aiVisibilityScore.score}
            </span>
            <p className="text-sm leading-6 text-slate-600">
              One main score, tracked consistently over time.
            </p>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <MetricTile
              label="Mentioned in AI answers"
              value={formatRate(report.aiVisibilityScore.mentionRate)}
            />
            <MetricTile
              label="Average rank"
              value={formatValueScore(report.aiVisibilityScore.averageRank)}
            />
            <MetricTile
              label="Citation rate"
              value={formatRate(report.aiVisibilityScore.citationRate)}
            />
            <MetricTile
              label="Competitor mentions"
              value={formatValueScore(report.aiVisibilityScore.competitorShare)}
            />
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-slate-50/80 p-4">
            <p className="text-sm leading-6 text-slate-700">
              {report.methodology.note}
            </p>
            {report.methodology.details.length ? (
              <div className="mt-4 flex flex-wrap gap-2">
                {report.methodology.details.map((detail) => (
                  <span
                    key={detail.label}
                    className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700"
                  >
                    {detail.label}: {detail.value}
                  </span>
                ))}
              </div>
            ) : null}
          </div>
        </CardContent>
      </Card>

      <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50">
        <CardHeader>
          <SectionHeader
            title="Search Intent Breakdown"
            description="Visibility by realistic customer search type."
          />
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {report.searchIntentBreakdown.map((intent) => (
              <div
                key={intent.key}
                className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4"
              >
                <p className="text-sm font-medium text-slate-950">{intent.label}</p>
                <p className="mt-3 text-2xl font-semibold tracking-tight text-slate-950">
                  {intent.visibilityScore == null
                    ? "No data yet"
                    : formatValueScore(intent.visibilityScore)}
                </p>
                <p className="mt-2 text-sm text-slate-600">
                  {intent.promptCount > 0
                    ? `${intent.promptCount} realistic search${intent.promptCount === 1 ? "" : "es"}`
                    : "Waiting for a completed report."}
                </p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50">
        <CardHeader className="space-y-4">
          <SectionHeader
            title="Competitor Comparison"
            description="Where competitors show up more often, rank higher, or feel stronger in AI recommendations."
          />
          {report.competitorComparison.areasWhereCompetitorsWin.length ? (
            <div className="flex flex-wrap gap-2">
              {report.competitorComparison.areasWhereCompetitorsWin.map((area) => (
                <span
                  key={area}
                  className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700"
                >
                  Competitor pressure: {area}
                </span>
              ))}
            </div>
          ) : null}
        </CardHeader>
        <CardContent className="space-y-3">
          {report.competitorComparison.competitors.length ? (
            report.competitorComparison.competitors.map((competitor) => (
              <div
                key={competitor.name}
                className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-base font-semibold text-slate-950">
                      {competitor.name}
                    </p>
                    <p className="mt-1 text-sm text-slate-600">
                      {competitor.appearsMoreOften
                        ? "Appears more often than the client in current AI answers."
                        : "Visibility gap is smaller, but still worth watching."}
                    </p>
                  </div>
                  {competitor.recommendationStrength ? (
                    <span className="rounded-full bg-slate-950 px-3 py-1 text-xs font-medium text-white">
                      Recommendation strength: {competitor.recommendationStrength}
                    </span>
                  ) : null}
                </div>

                <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                  <MetricTile
                    label="Appears more often"
                    value={competitor.appearsMoreOften ? "Yes" : "No"}
                  />
                  <MetricTile
                    label="Ranks higher"
                    value={competitor.ranksHigher ? "Yes" : "No"}
                  />
                  <MetricTile
                    label="Mention rate"
                    value={
                      competitor.mentionRate == null
                        ? "Not available yet"
                        : formatRate(competitor.mentionRate)
                    }
                  />
                  <MetricTile
                    label="Average rank"
                    value={formatValueScore(competitor.averageRank)}
                  />
                </div>
              </div>
            ))
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-sm leading-6 text-slate-600">
              Competitor comparisons will appear after completed analyses capture
              enough recommendation detail.
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50">
        <CardHeader>
          <SectionHeader
            title="Recommendation Quality"
            description="How often AI answers mention, recommend, and rank the client strongly."
          />
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
            <MetricTile
              label="Mentioned in AI answers"
              value={formatRate(report.recommendationQuality.mentionedInAiAnswers)}
            />
            <MetricTile
              label="Recommended as an option"
              value={formatRate(report.recommendationQuality.recommendedAsOption)}
            />
            <MetricTile
              label="Top 3 recommendation"
              value={formatRate(report.recommendationQuality.top3Recommendation)}
            />
            <MetricTile
              label="Top recommendation"
              value={formatRate(report.recommendationQuality.topRecommendation)}
            />
            <MetricTile
              label="Mentioned only in passing"
              value={formatRate(report.recommendationQuality.mentionedOnlyInPassing)}
            />
          </div>
        </CardContent>
      </Card>

      <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50">
        <CardHeader>
          <SectionHeader
            title="Citation & Evidence Strength"
            description="How often AI answers cite the client, trusted third parties, and richer supporting evidence."
          />
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <MetricTile
              label="Client website citation rate"
              value={formatRate(
                report.citationEvidenceStrength.clientWebsiteCitationRate,
              )}
            />
            <MetricTile
              label="Third-party citation rate"
              value={formatRate(
                report.citationEvidenceStrength.thirdPartyCitationRate,
              )}
            />
            <MetricTile
              label="Competitor citation rate"
              value={formatRate(
                report.citationEvidenceStrength.competitorCitationRate,
              )}
              helper="Shown when competitor citation data is available."
            />
            <MetricTile
              label="Evidence richness"
              value={formatRate(report.citationEvidenceStrength.evidenceRichness)}
            />
          </div>
        </CardContent>
      </Card>

      <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50">
        <CardHeader>
          <SectionHeader
            title="Growth Opportunities"
            description="Plain-English actions that can improve visibility, recommendation quality, and proof."
          />
        </CardHeader>
        <CardContent className="space-y-3">
          {report.growthOpportunities.map((opportunity) => (
            <div
              key={opportunity.title}
              className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4"
            >
              <div className="flex flex-wrap items-center gap-3">
                <p className="text-base font-semibold text-slate-950">
                  {opportunity.title}
                </p>
                <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium uppercase tracking-[0.18em] text-slate-700">
                  {opportunity.priority}
                </span>
              </div>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                {opportunity.summary}
              </p>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
