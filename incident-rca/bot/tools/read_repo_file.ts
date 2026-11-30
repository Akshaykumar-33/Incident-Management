import { promises as fs } from "node:fs";
import path from "node:path";
import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { REPO_ROOT, repoPath } from "../lib/repo-paths.js";

const MAX_CHARS = 20_000;

export default defineTool({
  description: prompt`
    Read one source file from this incident-rca checkout.
    Use this for bug reports. Do not use it to invent production evidence.
  `,
  effect: "read",
  inputSchema: z.object({
    path: z.string().min(1),
  }),
  async execute(input) {
    const rel = repoPath(input.path);
    if (!rel) {
      return { ok: false, reason: "path_not_allowed", path: input.path };
    }
    try {
      const raw = await fs.readFile(path.join(REPO_ROOT, rel), "utf8");
      return {
        ok: true,
        path: rel,
        truncated: raw.length > MAX_CHARS,
        content: raw.slice(0, MAX_CHARS),
      };
    } catch {
      return { ok: false, reason: "not_found", path: rel };
    }
  },
});
