import { createInterface } from "node:readline";

const [operation, inputFlag, inputPath, ...extra] = process.argv.slice(2);
const write = value => process.stdout.write(JSON.stringify(value) + "\n");

async function main() {
  if (!["prepare", "render", "check", "check-text"].includes(operation) || inputFlag !== "--input" || inputPath !== "-" || extra.length) {
    throw new Error("Use studio-code-video prepare|render|check|check-text --input <JSON file> in Studio Bash/PowerShell.");
  }
  const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
  const messages = lines[Symbol.asyncIterator]();
  try {
    const first = await messages.next();
    if (first.done) throw new Error("Studio Host input is missing.");
    const request = JSON.parse(first.value);
    if (request.kind !== "input" || !request.value || typeof request.value !== "object" || Array.isArray(request.value)) {
      throw new Error("Invalid Studio Host input.");
    }
    write({ kind: "invoke", operation, input: request.value });
    const next = await messages.next();
    if (next.done) throw new Error("Studio Host disconnected before completing the operation.");
    const response = JSON.parse(next.value);
    if (response.kind !== "response" || response.ok !== true) throw new Error(response.error || "Studio code video operation failed.");
    const receipt = response.value;
    const expectedStatus = {prepare: 'prepared', render: 'asset_ready', check: 'checked', 'check-text': 'text_checked'}[operation];
    if (receipt?.status !== expectedStatus) {
      throw new Error("Studio Host did not return a completed operation.");
    }
    write({ kind: "complete" });
  } finally {
    lines.close();
  }
}

try { await main(); }
catch (error) {
  write({ kind: "error", error: error instanceof Error ? error.message : String(error) });
  process.exitCode = 1;
}
