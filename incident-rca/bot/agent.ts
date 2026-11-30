import { defineAgent } from "@grok/agent-sdk";

// Session workspaces stay isolated. Bug-fix edits are written into a
// git worktree by open_fix_pr. Pointing local.workspaceDir at this
// checkout would copy sandbox seeds into the repository.
export default defineAgent({
  model: {
    id: "grok-4.7",
    params: [
      { id: "reasoning_effort", value: "high" },
      { id: "fast", value: "true" },
    ],
  },
});
