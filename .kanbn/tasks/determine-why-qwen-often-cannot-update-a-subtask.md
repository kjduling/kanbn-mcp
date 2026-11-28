---
created: 2026-11-28T18:19:23.110Z
updated: 2026-11-28T18:19:48.994Z
assigned: 'Kevin J. Duling'
tags:
  - spike
  - medium
---

# Determine why Qwen often cannot update a subtask

Often, Qwen will try to update the state of subtasks by only sending in the completed flag but not include the text, which is required.  Is this a hint we need to add to the skill or can we change the API to accept updates without the text field for the subtask?

## History

- type: created
  date: 2026-11-28T18:19:23.110Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
