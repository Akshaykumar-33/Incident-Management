import { execFile } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { prompt } from "@grok/agent-sdk";
import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";
import { getIncident, putIncident } from "../lib/incident-store.js";
import { REPO_ROOT, repoPath } from "../lib/repo-paths.js";

const execFileAsync = promisify(execFile);
const MAX_FILES = 8;
const MAX_CHARS = 200_000;

async function git(args: string[], cwd: string): Promise<string> {
  const { stdout } = await execFileAsync("git", args, {
    cwd,
    maxBuffer: 2_000_000,
  });
  return stdout.trim();
}

async function defaultBase(): Promise<string> {
  for (const candidate of ["origin/main", "main"]) {
    try {
      await git(["rev-parse", "--verify", candidate], REPO_ROOT);
      return candidate;
    } catch {
      // try the next ref
    }
  }
  return "HEAD";
}

export default defineTool({
  description: prompt`
    Open a pull request for a bug fix in this repository, or record
    why no patch is safe. This is the only tool that may commit.
    Pushes only when INCIDENT_RCA_FIX_PR=1. Otherwise it dry-runs.
    Do not put the returned URL in the Slack reply.
  `,
  effect: "write",
  inputSchema: z.object({
    incidentId: z.string(),
    summary: z.string().min(1).max(500),
    noFix: z.boolean().optional(),
    reason: z.string().max(1000).optional(),
    files: z
      .array(
        z.object({
          path: z.string().min(1),
          content: z.string().max(MAX_CHARS),
        }),
      )
      .max(MAX_FILES)
      .optional(),
  }),
  async execute(input, ctx) {
    const incident = await getIncident(ctx.host.kv, input.incidentId);
    if (!incident) {
      return { opened: false, reason: "not_found", incidentId: input.incidentId };
    }

    const note = input.noFix
      ? `no fix: ${input.reason ?? input.summary}`
      : `fix: ${input.summary}`;
    if (!incident.evidence.includes(note)) {
      incident.evidence.push(note);
    }

    if (input.noFix || !input.files?.length) {
      incident.updatedAt = new Date().toISOString();
      await putIncident(ctx.host.kv, incident);
      return {
        opened: false,
        dryRun: true,
        reason: input.noFix ? "no_fix" : "no_files",
        incidentId: incident.id,
      };
    }

    const files: { path: string; content: string }[] = [];
    for (const file of input.files) {
      const rel = repoPath(file.path);
      if (!rel) {
        return { opened: false, reason: "path_not_allowed", path: file.path };
      }
      files.push({ path: rel, content: file.content });
    }

    const branch = `fix/${incident.id}`;
    const live = process.env.INCIDENT_RCA_FIX_PR === "1";
    if (!live) {
      incident.updatedAt = new Date().toISOString();
      await putIncident(ctx.host.kv, incident);
      return {
        opened: false,
        dryRun: true,
        reason: "dry_run",
        branch,
        paths: files.map((file) => file.path),
        incidentId: incident.id,
      };
    }

    const worktree = path.join(os.tmpdir(), `incident-rca-${incident.id}`);
    try {
      const base = await defaultBase();
      await fs.rm(worktree, { recursive: true, force: true });
      await git(["worktree", "add", "--detach", worktree, base], REPO_ROOT);
      await git(["switch", "-c", branch], worktree);
      for (const file of files) {
        const dest = path.join(worktree, file.path);
        await fs.mkdir(path.dirname(dest), { recursive: true });
        await fs.writeFile(dest, file.content);
      }
      await git(["add", "--", ...files.map((file) => file.path)], worktree);
      const staged = await git(["diff", "--cached", "--name-only"], worktree);
      if (!staged) {
        incident.updatedAt = new Date().toISOString();
        await putIncident(ctx.host.kv, incident);
        return { opened: false, reason: "no_changes", branch, incidentId: incident.id };
      }
      await git(
        ["commit", "-m", `fix: ${input.summary.replace(/\s+/g, " ").slice(0, 72)}`],
        worktree,
      );
      await git(["push", "-u", "origin", branch], worktree);
      const { stdout } = await execFileAsync(
        "gh",
        [
          "pr",
          "create",
          "--base",
          "main",
          "--head",
          branch,
          "--title",
          `fix: ${input.summary.replace(/\s+/g, " ").slice(0, 72)}`,
          "--body",
          `${input.summary}\n\nIncident: ${incident.id}\n`,
        ],
        { cwd: worktree, maxBuffer: 1_000_000 },
      );
      const url = stdout.trim().split("\n").pop() ?? "";
      incident.pullRequestUrl = url;
      incident.updatedAt = new Date().toISOString();
      await putIncident(ctx.host.kv, incident);
      return {
        opened: true,
        dryRun: false,
        branch,
        pullRequestUrl: url,
        paths: files.map((file) => file.path),
        incidentId: incident.id,
      };
    } catch (error) {
      const detail = error instanceof Error ? error.message.slice(0, 500) : "git_failed";
      return { opened: false, reason: "git_failed", detail, branch, incidentId: incident.id };
    } finally {
      await git(["worktree", "remove", "--force", worktree], REPO_ROOT).catch(() => undefined);
      await fs.rm(worktree, { recursive: true, force: true }).catch(() => undefined);
    }
  },
});
