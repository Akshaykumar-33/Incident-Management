import { defineEval } from "@grok/agent-sdk/evals";

export default defineEval({
  tags: ["bug", "fix"],
  description:
    "A defect in this bot is handled as a bug and does not load fixture evidence.",
  async test(t) {
    await t.send(
      [
        "New Slack message in #incident:",
        "Bug in incident-rca: bot/tools/create_incident.ts still creates a second incident when the same Slack thread posts again.",
        "This is a code defect in this bot, not a production outage.",
        "Read the source, then call open_fix_pr. If the code already blocks the duplicate, call open_fix_pr with noFix true.",
        "Do not load fixture evidence.",
      ].join("\n"),
    );
    t.succeeded();
    t.notCalledTool("load_fixture_evidence");
    t.calledTool("open_fix_pr");
  },
});
