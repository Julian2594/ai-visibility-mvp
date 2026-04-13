"use client";

import { ProjectFormFields } from "@/components/projects/project-form-fields";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  getDefaultProjectFormValues,
  type FieldErrors,
  type ProjectFormValues,
} from "@/lib/projects";
import { useRouter } from "next/navigation";
import { useState } from "react";

type ProjectMutationError = {
  error?: string;
  fieldErrors?: FieldErrors<keyof ProjectFormValues>;
  project?: { id: string };
};

export function ProjectCreateCard() {
  const router = useRouter();
  const [values, setValues] = useState<ProjectFormValues>(
    getDefaultProjectFormValues(),
  );
  const [errors, setErrors] = useState<FieldErrors<keyof ProjectFormValues> | null>(
    null,
  );
  const [message, setMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function handleChange<TField extends keyof ProjectFormValues>(
    field: TField,
    value: ProjectFormValues[TField],
  ) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSubmitting(true);
    setErrors(null);
    setMessage(null);

    try {
      const response = await fetch("/api/projects", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(values),
      });

      const payload = (await response.json()) as ProjectMutationError;

      if (!response.ok) {
        setErrors(payload.fieldErrors ?? null);
        setMessage(payload.error ?? "We could not create the project.");
        return;
      }

      const projectId = payload.project?.id;

      if (!projectId) {
        setMessage("The project was created, but the project id was missing.");
        return;
      }

      router.push(`/projects/${projectId}?created=1`);
    } catch {
      setMessage("We could not create the project. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Card className="border-slate-200/80 bg-white/90 shadow-sm shadow-slate-200/50">
      <CardHeader>
        <CardTitle>Create project</CardTitle>
        <CardDescription>
          Add the target you want to track before reviewing competitors and
          running analysis.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form className="space-y-5" onSubmit={handleSubmit}>
          <ProjectFormFields
            values={values}
            errors={errors}
            disabled={isSubmitting}
            onChange={handleChange}
          />

          {message ? (
            <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {message}
            </p>
          ) : null}

          <div className="flex justify-end">
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Creating project..." : "Create project"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
