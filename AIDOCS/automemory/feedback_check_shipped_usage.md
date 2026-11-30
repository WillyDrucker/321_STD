---
name: feedback-check-shipped-usage
description: Before applying a design token's tier, a style step, or a doc's rule, grep how the shipped code actually uses it. When the label and the practice disagree, the practice is the standard.
metadata:
  type: feedback
---

Read the code's practice, not just a token's name or a doc line, before picking a tier. A width token's top step was named for "the thing that is live right now", so it went onto three live surfaces, while no shipped surface had ever worn it. The user's answer: the middle step "has been our standard".

**Why:** the user had to correct it twice, and the token's comment and the doc had both drifted from what the code does. A name describes intent at the time it was written, and the shipped usage is what the user has been looking at since.

**How to apply:** grep the token's or the rule's usages across the source first. When the doc or the comment disagrees with what ships, follow the practice and fix the doc in the same pass. A doc line that reads as a deliberate new direction is raised with the user, not applied silently either way. Related: [[feedback-docs-code-independent]], [[feedback-verify-agent-claims]].
