"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  type FieldErrors,
  type ProjectFormValues,
  TARGET_TYPE_OPTIONS,
} from "@/lib/projects";

type ProjectFormFieldsProps = {
  values: ProjectFormValues;
  errors?: FieldErrors<keyof ProjectFormValues> | null;
  disabled?: boolean;
  onChange: <TField extends keyof ProjectFormValues>(
    field: TField,
    value: ProjectFormValues[TField],
  ) => void;
};

function FieldError({ message }: { message?: string }) {
  if (!message) {
    return null;
  }

  return <p className="text-sm text-red-700">{message}</p>;
}

export function ProjectFormFields({
  values,
  errors,
  disabled = false,
  onChange,
}: ProjectFormFieldsProps) {
  return (
    <div className="grid gap-5">
      <div className="grid gap-2">
        <Label htmlFor="target_type">Target type</Label>
        <select
          id="target_type"
          value={values.target_type}
          disabled={disabled}
          onChange={(event) =>
            onChange(
              "target_type",
              event.target.value as ProjectFormValues["target_type"],
            )
          }
          className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
        >
          {TARGET_TYPE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <FieldError message={errors?.target_type} />
      </div>

      <div className="grid gap-2">
        <Label htmlFor="name">Project name</Label>
        <Input
          id="name"
          value={values.name}
          disabled={disabled}
          onChange={(event) => onChange("name", event.target.value)}
          placeholder="Acme Analytics"
        />
        <FieldError message={errors?.name} />
      </div>

      <div className="grid gap-2">
        <Label htmlFor="website_url">Website URL</Label>
        <Input
          id="website_url"
          type="url"
          value={values.website_url}
          disabled={disabled}
          onChange={(event) => onChange("website_url", event.target.value)}
          placeholder="https://example.com"
        />
        <FieldError message={errors?.website_url} />
      </div>

      <div className="grid gap-5 md:grid-cols-3">
        <div className="grid gap-2">
          <Label htmlFor="category">Category</Label>
          <Input
            id="category"
            value={values.category}
            disabled={disabled}
            onChange={(event) => onChange("category", event.target.value)}
            placeholder="SEO platform"
          />
          <FieldError message={errors?.category} />
        </div>

        <div className="grid gap-2">
          <Label htmlFor="market">Market</Label>
          <Input
            id="market"
            value={values.market}
            disabled={disabled}
            onChange={(event) => onChange("market", event.target.value)}
            placeholder="Mid-market SaaS"
          />
          <FieldError message={errors?.market} />
        </div>

        <div className="grid gap-2">
          <Label htmlFor="country">Country</Label>
          <Input
            id="country"
            value={values.country}
            disabled={disabled}
            onChange={(event) => onChange("country", event.target.value)}
            placeholder="United States"
          />
          <FieldError message={errors?.country} />
        </div>
      </div>

      <div className="grid gap-2">
        <Label htmlFor="description">Description</Label>
        <Textarea
          id="description"
          value={values.description}
          disabled={disabled}
          onChange={(event) => onChange("description", event.target.value)}
          placeholder="Describe what the target offers and who it serves."
        />
        <FieldError message={errors?.description} />
      </div>

      <div className="grid gap-2">
        <Label htmlFor="aliases">Aliases</Label>
        <Textarea
          id="aliases"
          value={values.aliases}
          disabled={disabled}
          onChange={(event) => onChange("aliases", event.target.value)}
          placeholder={"One alias per line\nAcme AI\nAcme Analytics"}
        />
        <p className="text-sm text-slate-500">
          Use one alias per line. These stay server-side and help matching later.
        </p>
        <FieldError message={errors?.aliases} />
      </div>
    </div>
  );
}
