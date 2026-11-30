import { defineAgent } from "@grok/agent-sdk";

export default defineAgent({
  description:
    "Investigate a bug in this incident-rca repo, apply a minimal fix, and open a pull request. Does not handle production outages.",
});
