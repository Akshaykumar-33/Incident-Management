import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { PROJECT_ROOT } from "../lib/repo-paths.js";

const execFileAsync = promisify(execFile);

export default defineTool({
  description: prompt`
    Search the incident-rca source tree for a bug report.
    Does not search other repositories or secret files.
  `,
  effect: "read",
  inputSchema: z.object({
    pattern: z.string().min(1).max(200),
    glob: z.string().max(80).optional(),
  }),
  async execute(input) {
    const args = [
      "-n",
      "--heading",
      "-g",
      "!node_modules/**",
      "-g",
      "!.env*",
      "-g",
      "!*.pem",
      "--max-count",
      "40",
    ];
    if (input.glob) {
      args.push("-g", input.glob);
    }
    args.push(input.pattern, PROJECT_ROOT);
    try {
      const { stdout } = await execFileAsync("rg", args, {
        cwd: PROJECT_ROOT,
        maxBuffer: 200_000,
      });
      return { ok: true, matches: stdout.slice(0, 12_000) };
    } catch (error) {
      const code =
        error && typeof error === "object" && "code" in error
          ? Number(error.code)
          : undefined;
      if (code === 1) {
        return { ok: true, matches: "" };
      }
      const stderr =
        error && typeof error === "object" && "stderr" in error
          ? String(error.stderr).slice(0, 500)
          : "search_failed";
      return { ok: false, reason: "search_failed", detail: stderr };
    }
  },
});
