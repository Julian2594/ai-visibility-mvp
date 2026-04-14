"use client";

import { ProjectFormFields } from "@/components/projects/project-form-fields";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatDateTime } from "@/lib/format";
import {
  getDefaultProjectFormValues,
  normalizeCompetitorKey,
  type CompetitorRecord,
  type CompetitorSuggestion,
  type CompetitorSuggestionResponse,
  type FieldErrors,
  type ProjectFormValues,
  type ProjectRecord,
} from "@/lib/projects";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

type EditableSuggestion = CompetitorSuggestion & {
  id: string;
  selected: boolean;
};

type CompetitorErrors = FieldErrors<"name" | "website_url">;

function confidenceClasses(confidence: CompetitorSuggestion["confidence"]) {
  switch (confidence) {
    case "high":
      return "border-emerald-200 bg-emerald-50 text-emerald-900";
    case "medium":
      return "border-amber-200 bg-amber-50 text-amber-900";
    default:
      return "border-slate-200 bg-slate-100 text-slate-700";
  }
}

function emptyCompetitorForm() {
  return {
    name: "",
    website_url: "",
  };
}

export function ProjectDetailClient({
  project,
  competitors,
  created = false,
}: {
  project: ProjectRecord;
  competitors: CompetitorRecord[];
  created?: boolean;
}) {
  const router = useRouter();
  const [projectValues, setProjectValues] = useState<ProjectFormValues>(
    getDefaultProjectFormValues(project),
  );
  const [projectErrors, setProjectErrors] = useState<
    FieldErrors<keyof ProjectFormValues> | null
  >(null);
  const [projectMessage, setProjectMessage] = useState<string | null>(
    created ? "Project created. Suggest competitors next." : null,
  );
  const [isSavingProject, setIsSavingProject] = useState(false);
  const [isDeletingProject, setIsDeletingProject] = useState(false);
  const [isRunningAnalysis, setIsRunningAnalysis] = useState(false);
  const [runMessage, setRunMessage] = useState<string | null>(null);
  const [runError, setRunError] = useState<string | null>(null);

  const [manualCompetitor, setManualCompetitor] = useState(emptyCompetitorForm);
  const [manualErrors, setManualErrors] = useState<CompetitorErrors | null>(null);
  const [manualMessage, setManualMessage] = useState<string | null>(null);
  const [isAddingCompetitor, setIsAddingCompetitor] = useState(false);

  const [suggestions, setSuggestions] = useState<EditableSuggestion[]>([]);
  const [suggestionMessage, setSuggestionMessage] = useState<string | null>(null);
  const [suggestionError, setSuggestionError] = useState<string | null>(null);
  const [isLoadingSuggestions, setIsLoadingSuggestions] = useState(false);
  const [isSavingSuggestions, setIsSavingSuggestions] = useState(false);

  useEffect(() => {
    setProjectValues(getDefaultProjectFormValues(project));
  }, [project]);

  function handleProjectChange<TField extends keyof ProjectFormValues>(
    field: TField,
    value: ProjectFormValues[TField],
  ) {
    setProjectValues((current) => ({ ...current, [field]: value }));
  }

  async function handleProjectSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSavingProject(true);
    setProjectErrors(null);
    setProjectMessage(null);

    try {
      const response = await fetch(`/api/projects/${project.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(projectValues),
      });

      const payload = (await response.json()) as {
        error?: string;
        fieldErrors?: FieldErrors<keyof ProjectFormValues>;
      };

      if (!response.ok) {
        setProjectErrors(payload.fieldErrors ?? null);
        setProjectMessage(payload.error ?? "We could not save the project.");
        return;
      }

      setProjectMessage("Project saved. You can suggest competitors now.");
      router.refresh();
    } catch {
      setProjectMessage("We could not save the project. Please try again.");
    } finally {
      setIsSavingProject(false);
    }
  }

  async function handleDeleteProject() {
    const confirmed = window.confirm(
      "Delete this project and its saved competitors? This cannot be undone.",
    );

    if (!confirmed) {
      return;
    }

    setIsDeletingProject(true);
    setProjectMessage(null);

    try {
      const response = await fetch(`/api/projects/${project.id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        const payload = (await response.json()) as { error?: string };
        setProjectMessage(payload.error ?? "We could not delete the project.");
        return;
      }

      router.push("/projects");
      router.refresh();
    } catch {
      setProjectMessage("We could not delete the project. Please try again.");
    } finally {
      setIsDeletingProject(false);
    }
  }

  async function handleRunAnalysis() {
    if (!competitors.length) {
      setRunError(
        "Add at least one saved competitor before running analysis.",
      );
      setRunMessage(null);
      return;
    }

    setIsRunningAnalysis(true);
    setRunError(null);
    setRunMessage(
      "Starting analysis with the saved project and competitor snapshot.",
    );

    try {
      const response = await fetch(`/api/projects/${project.id}/runs`, {
        method: "POST",
      });

      const payload = (await response.json()) as {
        error?: string;
        run?: {
          id?: string;
        };
      };

      if (!response.ok || !payload.run?.id) {
        setRunMessage(null);
        setRunError(payload.error ?? "We could not run analysis.");
        return;
      }

      setRunMessage("Analysis finished. Opening the stored run now.");
      router.push(`/runs/${payload.run.id}`);
    } catch {
      setRunMessage(null);
      setRunError("We could not run analysis. Please try again.");
    } finally {
      setIsRunningAnalysis(false);
    }
  }

  async function handleSuggestCompetitors() {
    setIsLoadingSuggestions(true);
    setSuggestionError(null);
    setSuggestionMessage(null);

    try {
      const response = await fetch(
        `/api/projects/${project.id}/competitor-suggestions`,
        {
          method: "POST",
        },
      );

      const payload = (await response.json()) as Partial<
        CompetitorSuggestionResponse
      > & {
        error?: string;
      };

      if (!response.ok || !Array.isArray(payload.suggestions)) {
        setSuggestionError(
          payload.error ?? "We could not generate competitor suggestions.",
        );
        return;
      }

      setSuggestions(
        payload.suggestions.map((suggestion, index) => ({
          ...suggestion,
          id: `${suggestion.name}-${index}`,
          selected: true,
        })),
      );
      setSuggestionMessage(
        "Suggestions are ready. Review, edit, and save the competitors you want.",
      );
    } catch {
      setSuggestionError(
        "We could not generate competitor suggestions. Please try again.",
      );
    } finally {
      setIsLoadingSuggestions(false);
    }
  }

  function handleSuggestionChange(
    id: string,
    field: keyof EditableSuggestion,
    value: string | boolean | null,
  ) {
    setSuggestions((current) =>
      current.map((suggestion) =>
        suggestion.id === id ? { ...suggestion, [field]: value } : suggestion,
      ),
    );
  }

  function dismissSuggestion(id: string) {
    setSuggestions((current) =>
      current.filter((suggestion) => suggestion.id !== id),
    );
  }

  async function handleSaveSuggestions() {
    const selectedSuggestions = suggestions.filter((suggestion) => suggestion.selected);

    if (!selectedSuggestions.length) {
      setSuggestionError("Select at least one suggestion to save.");
      return;
    }

    setIsSavingSuggestions(true);
    setSuggestionError(null);
    setSuggestionMessage(null);

    try {
      const response = await fetch(`/api/projects/${project.id}/competitors`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          competitors: selectedSuggestions.map(
            ({ name, website_url }) => ({ name, website_url }),
          ),
        }),
      });

      const payload = (await response.json()) as {
        error?: string;
        message?: string;
      };

      if (!response.ok) {
        setSuggestionError(payload.error ?? "We could not save competitors.");
        return;
      }

      const savedKeys = new Set(
        selectedSuggestions.map((suggestion) =>
          normalizeCompetitorKey(suggestion),
        ),
      );

      setSuggestions((current) =>
        current.filter(
          (suggestion) => !savedKeys.has(normalizeCompetitorKey(suggestion)),
        ),
      );
      setSuggestionMessage(
        payload.message ?? "Competitors saved to the project.",
      );
      router.refresh();
    } catch {
      setSuggestionError("We could not save competitors. Please try again.");
    } finally {
      setIsSavingSuggestions(false);
    }
  }

  async function handleManualCompetitorSubmit(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();
    setIsAddingCompetitor(true);
    setManualErrors(null);
    setManualMessage(null);

    try {
      const response = await fetch(`/api/projects/${project.id}/competitors`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          competitors: [
            {
              name: manualCompetitor.name,
              website_url: manualCompetitor.website_url,
            },
          ],
        }),
      });

      const payload = (await response.json()) as {
        error?: string;
        fieldErrors?: CompetitorErrors;
        message?: string;
      };

      if (!response.ok) {
        setManualErrors(payload.fieldErrors ?? null);
        setManualMessage(payload.error ?? "We could not save the competitor.");
        return;
      }

      setManualCompetitor(emptyCompetitorForm());
      setManualMessage(payload.message ?? "Competitor saved.");
      router.refresh();
    } catch {
      setManualMessage("We could not save the competitor. Please try again.");
    } finally {
      setIsAddingCompetitor(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-3">
          <Badge
            variant="outline"
            className="border-emerald-200 bg-emerald-50 text-emerald-900"
          >
            Project detail
          </Badge>
          <div className="space-y-2">
            <h1 className="text-3xl font-semibold tracking-tight text-slate-950">
              {project.name}
            </h1>
            <p className="max-w-3xl text-base leading-7 text-slate-600">
              Update the target details, suggest competitors, and save the
              competitor set that should follow this project into analysis.
            </p>
          </div>
        </div>

        <Button asChild variant="outline">
          <Link href="/projects">Back to projects</Link>
        </Button>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(320px,0.8fr)]">
        <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50">
          <CardHeader>
            <CardTitle>Edit project</CardTitle>
            <CardDescription>
              Changes save to the `projects` table for the signed-in user only.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form className="space-y-5" onSubmit={handleProjectSubmit}>
              <ProjectFormFields
                values={projectValues}
                errors={projectErrors}
                disabled={isSavingProject}
                onChange={handleProjectChange}
              />

              {projectMessage ? (
                <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
                  {projectMessage}
                </p>
              ) : null}

              <div className="flex flex-col gap-3 sm:flex-row sm:justify-between">
                <Button
                  type="button"
                  variant="destructive"
                  disabled={isDeletingProject}
                  onClick={handleDeleteProject}
                >
                  {isDeletingProject ? "Deleting..." : "Delete project"}
                </Button>
                <Button type="submit" disabled={isSavingProject}>
                  {isSavingProject ? "Saving..." : "Save changes"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50">
            <CardHeader>
              <CardTitle>Run analysis</CardTitle>
              <CardDescription>
                Generate eight hidden prompts from the saved project snapshot,
                analyze them server-side, and store the results without
                exposing prompt text in the normal UI.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-sm text-slate-600">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                    Saved competitors
                  </p>
                  <p className="mt-1 text-base font-medium text-slate-950">
                    {competitors.length}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                    Prompt visibility
                  </p>
                  <p className="mt-1 text-base font-medium text-slate-950">
                    Hidden by default
                  </p>
                </div>
              </div>

              <p>
                Analysis uses the latest saved project details and competitor
                list. Save any project edits first if you want them included in
                the run snapshot.
              </p>

              {runError ? (
                <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                  {runError}
                </p>
              ) : null}

              {runMessage ? (
                <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
                  {runMessage}
                </p>
              ) : null}

              <div className="flex flex-col gap-3 sm:flex-row">
                <Button
                  type="button"
                  onClick={handleRunAnalysis}
                  disabled={isRunningAnalysis || competitors.length === 0}
                >
                  {isRunningAnalysis ? "Running analysis..." : "Run analysis"}
                </Button>
                <Button asChild variant="outline">
                  <Link href="/runs">View run history</Link>
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50">
            <CardHeader>
              <CardTitle>Project summary</CardTitle>
              <CardDescription>
                Quick context for competitor review.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 text-sm text-slate-600">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                  Type
                </p>
                <p className="mt-1 capitalize text-slate-950">
                  {project.target_type}
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                  Website
                </p>
                <p className="mt-1 break-all text-slate-950">
                  {project.website_url ?? "Not added"}
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                    Saved competitors
                  </p>
                  <p className="mt-1 text-slate-950">{competitors.length}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                    Last updated
                  </p>
                  <p className="mt-1 text-slate-950">
                    {formatDateTime(project.updated_at)}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50">
            <CardHeader>
              <CardTitle>Saved competitors</CardTitle>
              <CardDescription>
                Accepted suggestions and manual competitors persist here and
                reappear on reload.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {competitors.length ? (
                competitors.map((competitor) => (
                  <div
                    key={competitor.id}
                    className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-medium text-slate-950">
                          {competitor.name}
                        </p>
                        <p className="mt-1 break-all text-sm text-slate-600">
                          {competitor.website_url ?? "Website not added"}
                        </p>
                      </div>
                      <span className="text-xs text-slate-500">
                        {formatDateTime(competitor.created_at)}
                      </span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-sm leading-6 text-slate-600">
                  No competitors saved yet. Use suggestions or add one manually
                  below.
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50">
          <CardHeader className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle>Suggest competitors</CardTitle>
                <CardDescription>
                  Run a server-side search-backed suggestion pass for this
                  project.
                </CardDescription>
              </div>
              <Button
                type="button"
                onClick={handleSuggestCompetitors}
                disabled={isLoadingSuggestions}
              >
                {isLoadingSuggestions ? "Finding competitors..." : "Suggest competitors"}
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {suggestionError ? (
              <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                {suggestionError}
              </p>
            ) : null}

            {suggestionMessage ? (
              <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
                {suggestionMessage}
              </p>
            ) : null}

            {isLoadingSuggestions ? (
              <div className="space-y-3">
                {Array.from({ length: 3 }).map((_, index) => (
                  <div
                    key={index}
                    className="h-28 animate-pulse rounded-xl border border-slate-200 bg-slate-50"
                  />
                ))}
              </div>
            ) : suggestions.length ? (
              <div className="space-y-4">
                {suggestions.map((suggestion) => (
                  <div
                    key={suggestion.id}
                    className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <label className="flex items-start gap-3">
                        <Checkbox
                          checked={suggestion.selected}
                          onCheckedChange={(checked) =>
                            handleSuggestionChange(
                              suggestion.id,
                              "selected",
                              Boolean(checked),
                            )
                          }
                        />
                        <div>
                          <p className="text-sm font-medium text-slate-950">
                            Include this competitor
                          </p>
                          <p className="text-sm text-slate-500">
                            Review the details before saving.
                          </p>
                        </div>
                      </label>
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full border px-3 py-1 text-xs font-medium capitalize ${confidenceClasses(
                            suggestion.confidence,
                          )}`}
                        >
                          {suggestion.confidence} confidence
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => dismissSuggestion(suggestion.id)}
                        >
                          Dismiss
                        </Button>
                      </div>
                    </div>

                    <div className="mt-4 grid gap-4">
                      <div className="grid gap-2">
                        <Label>Name</Label>
                        <Input
                          value={suggestion.name}
                          onChange={(event) =>
                            handleSuggestionChange(
                              suggestion.id,
                              "name",
                              event.target.value,
                            )
                          }
                        />
                      </div>
                      <div className="grid gap-2">
                        <Label>Website URL</Label>
                        <Input
                          value={suggestion.website_url ?? ""}
                          placeholder="https://example.com"
                          onChange={(event) =>
                            handleSuggestionChange(
                              suggestion.id,
                              "website_url",
                              event.target.value || null,
                            )
                          }
                        />
                      </div>
                      <div className="grid gap-2">
                        <Label>Reason</Label>
                        <Textarea
                          value={suggestion.reason}
                          onChange={(event) =>
                            handleSuggestionChange(
                              suggestion.id,
                              "reason",
                              event.target.value,
                            )
                          }
                        />
                      </div>
                    </div>
                  </div>
                ))}

                <div className="flex justify-end">
                  <Button
                    type="button"
                    onClick={handleSaveSuggestions}
                    disabled={isSavingSuggestions}
                  >
                    {isSavingSuggestions ? "Saving competitors..." : "Save selected competitors"}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-sm leading-6 text-slate-600">
                No suggestions loaded yet. Run the suggestion action after
                creating or editing the project.
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50">
          <CardHeader>
            <CardTitle>Add competitor manually</CardTitle>
            <CardDescription>
              Save a competitor directly when you already know who should be
              tracked.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form className="space-y-5" onSubmit={handleManualCompetitorSubmit}>
              <div className="grid gap-2">
                <Label htmlFor="manual-name">Competitor name</Label>
                <Input
                  id="manual-name"
                  value={manualCompetitor.name}
                  disabled={isAddingCompetitor}
                  onChange={(event) =>
                    setManualCompetitor((current) => ({
                      ...current,
                      name: event.target.value,
                    }))
                  }
                  placeholder="Example competitor"
                />
                {manualErrors?.name ? (
                  <p className="text-sm text-red-700">{manualErrors.name}</p>
                ) : null}
              </div>

              <div className="grid gap-2">
                <Label htmlFor="manual-website">Website URL</Label>
                <Input
                  id="manual-website"
                  type="url"
                  value={manualCompetitor.website_url}
                  disabled={isAddingCompetitor}
                  onChange={(event) =>
                    setManualCompetitor((current) => ({
                      ...current,
                      website_url: event.target.value,
                    }))
                  }
                  placeholder="https://example.com"
                />
                {manualErrors?.website_url ? (
                  <p className="text-sm text-red-700">
                    {manualErrors.website_url}
                  </p>
                ) : null}
              </div>

              {manualMessage ? (
                <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
                  {manualMessage}
                </p>
              ) : null}

              <div className="flex justify-end">
                <Button type="submit" disabled={isAddingCompetitor}>
                  {isAddingCompetitor ? "Saving competitor..." : "Add competitor"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
