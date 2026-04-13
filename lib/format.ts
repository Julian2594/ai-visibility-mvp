const dateTimeFormatter = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeStyle: "short",
});

const percentFormatter = new Intl.NumberFormat("en", {
  style: "percent",
  maximumFractionDigits: 0,
});

const numberFormatter = new Intl.NumberFormat("en", {
  maximumFractionDigits: 1,
});

export function formatDateTime(value: string | null | undefined) {
  if (!value) {
    return "Not available";
  }

  return dateTimeFormatter.format(new Date(value));
}

export function formatPercent(value: number | null | undefined) {
  return percentFormatter.format(value ?? 0);
}

export function formatNumber(value: number | null | undefined) {
  if (value == null) {
    return "Not available";
  }

  return numberFormatter.format(value);
}
