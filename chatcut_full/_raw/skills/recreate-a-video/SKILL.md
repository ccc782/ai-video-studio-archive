---
name: recreate-a-video
description: |
  Recreate reference style and pacing with your content in ChatCut (视频复刻).
user-invocable: true
---

# Recreate a Video

Use the existing **Recreate a Video** account Workflow Skill to study a reference and apply its visual language to the user’s content. The reference and the user’s footage have distinct roles; preserve the requested scope.
This entry exposes the catalog workflow under the same name; the account package
owns its instructions and references.

With working ChatCut tools, load the current workflow through `manage_skill`:

1. Reuse an explicitly attached or already loaded version. Otherwise list with
   `source: "preset"` and `query: "Recreate a Video"`.
2. Get the returned ID for **Recreate a Video**. Choose the exact catalog name,
   not a similarly named workflow or Beta variant unless the user chose it.
3. Read the returned `SKILL.md` and the references needed for this task, then
   carry out the original request. Catalog display names identify the workflow;
   a package’s internal frontmatter name may differ or be shared by another
   workflow. Do not select by that internal name.

Use the catalog package for this turn without forking, creating an account copy
or installing another native Skill. Reuse supplied assets and settled project,
style and output choices. Honor the user’s final tool choice and existing
account, upload and quote/approval requirements. If the workflow or a required
tool is unavailable, report that specific gap and follow the supported recovery
route; do not substitute an unrelated workflow or claim a completed video.
