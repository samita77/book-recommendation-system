export function parseSeriesString(series: string | undefined): {
  name: string | null;
  index: number | null;
} {
  if (!series || typeof series !== 'string') {
    return { name: null, index: null };
  }

  // Regex to match "Name #Number", "Name (#Number)", "Name [#Number]" patterns
  // Captures the name (group 1) and the index (group 2)
  const regex = /^(.*?)\s*[\(\[]?#\s*(\d+)\s*[\)\]]?$/;
  const match = series.trim().match(regex);

  if (match) {
    return {
      name: match[1].trim(),
      index: parseInt(match[2], 10),
    };
  }

  // If no match but string exists, treat whole string as name
  return { name: series.trim(), index: null };
}

/**
 * Splits a series string that might contain multiple series separated by commas
 * Example: "Series A (#1), Series B (#2)" -> ["Series A (#1)", "Series B (#2)"]
 */
export function splitSeries(series: string | undefined): string[] {
  if (!series) return [];
  // Split by comma followed by optional whitespace
  // Basic split, might need more complexity if a series name contains a comma
  return series.split(/,\s*/).filter(Boolean);
}

export function getSeriesLink(series: string): string {
  const { name } = parseSeriesString(series);
  if (!name) {
    return '#';
  }
  // We use encodeURIComponent to handle spaces and special characters in URL
  return `/series/${encodeURIComponent(name)}`;
}
