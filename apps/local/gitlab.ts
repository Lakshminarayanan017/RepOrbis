import { gitlabInventory } from "../api/gitlab.ts";
const args = process.argv.slice(2);
const [url, pin] = args.filter((a) => a !== "--files");
if (
  !url ||
  args.includes("--help") ||
  args.filter((a) => a !== "--files").length > 2
) {
  console.log(
    "npm run inventory:gitlab -- https://gitlab.com/group/project [full-commit-id] [--files]",
  );
  process.exitCode = args.includes("--help") ? 0 : 1;
} else {
  try {
    const { files, ...result } = await gitlabInventory(url, pin);
    console.log(
      JSON.stringify({
        ...result,
        count: files.length,
        ...(args.includes("--files") ? { files } : {}),
      }),
    );
  } catch (e) {
    console.error(
      "GitLab inventory withheld",
      e instanceof Error
        ? ((e.cause as NodeJS.ErrnoException)?.code ?? e.message)
        : "unavailable",
    );
    process.exitCode = 1;
  }
}
