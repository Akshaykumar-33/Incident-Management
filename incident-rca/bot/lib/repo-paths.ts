import path from "node:path";
import { fileURLToPath } from "node:url";

/** incident-rca/ directory. */
export const PROJECT_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);

/** Git root that contains incident-rca/. */
export const REPO_ROOT = path.resolve(PROJECT_ROOT, "..");

const DENY =
  /(^|\/)\.env($|\.)|(^|\/)credentials\.|(^|\/)id_rsa|\.pem$|api_key|secret|token/i;

/**
 * Accept a path the model names and return a repo-relative path under
 * incident-rca/, or null when it leaves the project or looks like a secret.
 */
export function repoPath(input: string): string | null {
  const normalized = input.replace(/\\/g, "/").replace(/^\.\//, "").trim();
  if (
    normalized === "" ||
    normalized.startsWith("/") ||
    normalized.split("/").includes("..")
  ) {
    return null;
  }
  const withPrefix = normalized.startsWith("incident-rca/")
    ? normalized
    : `incident-rca/${normalized}`;
  if (!withPrefix.startsWith("incident-rca/") || DENY.test(withPrefix)) {
    return null;
  }
  return withPrefix;
}
