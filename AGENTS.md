# RepOrbis workspace conventions

Apply these instructions to every change in this project, including documentation, research and implementation work.

- Keep the root easy to navigate. Place project-wide plans, product direction and UI preferences in `docs/overview/`.
- Use matching stage names such as `mark-3` under `docs/`, `research/` and `validation/`. Create a folder when its first file is needed.
- Put specifications, decisions and research conclusions in `docs/mark-N/`. Keep experiments, benchmark scripts and reproduction instructions together in `research/mark-N/`.
- Put protocols, test evidence, measurement files and validation reports in `validation/mark-N/`. Keep cross-stage validation resources directly under `validation/`. Give later measurements a distinct run ID or date so earlier evidence remains reproducible.
- Keep production code and automated tests in their implementation modules using the chosen framework's layout. Keep scratch files, third-party checkouts, generated databases, dependency caches and private data out of the tracked project tree.
- Preserve earlier stage records. Record superseding decisions in the new stage and link back to the evidence.

## Before finishing each change

1. Inspect new and modified files for correct placement. Clean up only temporary artifacts created by the current task.
2. Update the root README when a stage, deliverable, entry point or project status changes. Update relative links and reproduction commands whenever a file moves.
3. Verify local links and headings, check relevant data files, and run the affected tests or documentation checks. Clearly distinguish proposed checks from measured results.
