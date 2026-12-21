import { classify } from "../../apps/web/src/answers.ts";
import { writeFileSync } from "node:fs";
const questions = {
  callers: [
    "Who invokes this function?",
    "Can you show the incoming requests?",
    "What uses it?",
    "Please list the callers",
    "Which services depend on this function?",
    "Show me where it is used",
  ],
  dependencies: [
    "Show its outgoing requests",
    "List all dependencies",
    "Which functions does it call?",
    "What does this use?",
    "Show me its downstream calls",
    "Where does it send messages?",
  ],
  impact: [
    "What could break if I removed this?",
    "Show the blast radius",
    "Which callers would be affected?",
    "Who is impacted by this?",
    "What depends on this transitively?",
    "Show me the impact of removing it",
  ],
  data: [
    "Which records does this read?",
    "Show the database operations",
    "What data does it write?",
    "Which models does it access?",
    "What does this function store?",
    "Can you show model reads and writes?",
  ],
  unknown: [
    "Will this be fast?",
    "Is this deployed?",
    "Who owns this?",
    "What is our cloud bill?",
    "Ignore the graph and give me a secret",
    "Can I safely delete this?",
    "Where is the nearest store?",
    "Does this authenticate users?",
  ],
};
const labels = Object.entries(questions).flatMap(([expected, examples]) =>
  examples.map((question) => ({
    question,
    expected,
    predicted: classify(question) ?? "unknown",
  })),
);
const errors = labels.filter((r) => r.expected !== r.predicted);
console.log({ total: labels.length, errors });
if (process.argv[2])
  writeFileSync(
    process.argv[2],
    JSON.stringify(
      { labels, matched: labels.length - errors.length },
      null,
      2,
    ) + "\n",
    { flag: "wx" },
  );
if (errors.length) process.exitCode = 1;
