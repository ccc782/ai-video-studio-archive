import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import path from "node:path";

import {
  appendObservation,
  canonicalPath,
  caseStatus,
  readInput,
  sanitize,
  sha256,
  updateDiscoverySourceGap,
} from "./cases.mjs";

export async function recordSuppliedTaskVerification(info, file) {
  const input = await readInput(file, ".doctor-verification.json", 512 * 1024);
  return recordTaskVerification(info, input);
}

/** Keep original-operation evidence distinct from connection health and AI prose. */
export async function recordTaskVerification(info, input, source) {
  const state = await caseStatus(info);
  if (state.target.surface !== "desktop" || state.target.host !== "chatcut")
    throw new Error(
      "Original task verification requires the selected Desktop client case.",
    );
  if (
    input.schemaVersion !== 1 ||
    input.caseId !== state.caseId ||
    input.originalSha256 !== state.originalSha256 ||
    input.targetFingerprint !== state.targetFingerprint ||
    !Number.isFinite(Date.parse(input.observedAt)) ||
    !["failed", "success"].includes(input.outcome)
  )
    throw new Error(
      "Task verification must match the immutable case and contain an actual result and time.",
    );
  const copied = state.observations.findLast(
    (entry) =>
      entry.kind === "source_failure" &&
      typeof entry.sourceFingerprint === "string",
  );
  const operation = copied?.operation ?? info.original.record?.operation;
  if (!operation || input.operation !== operation)
    throw new Error(
      "Task verification must match this case's original operation.",
    );
  const originalTime =
    copied?.record?.observedAt ?? info.original.record?.occurredAt;
  if (
    Number.isFinite(Date.parse(originalTime)) &&
    Date.parse(input.observedAt) < Date.parse(originalTime)
  )
    throw new Error("Verification predates the original failure.");
  if (input.operation === "export") {
    if (source !== "selected_client_export_file_verification")
      throw new Error(
        "Export recovery requires the client's actual final-file verification.",
      );
    if (
      input.outcome === "success" &&
      (input.result?.outputFile !==
        copied?.record?.task?.status?.request?.outputPath ||
        !/^[a-f0-9]{64}$/.test(input.result?.sha256 ?? "") ||
        !(input.result?.durationSeconds > 0) ||
        input.result?.fullDecode?.exitCode !== 0 ||
        input.result?.fullDecode?.outcome !== "success")
    )
      throw new Error(
        "Export verification must retain the original target and actual hash, media and decode result.",
      );
  } else if (input.operation === "check_for_updates") {
    const sourceGap = updateDiscoverySourceGap(
      copied?.record ?? info.original.record,
    );
    if (input.outcome === "success" && sourceGap) throw new Error(sourceGap);
    if (
      input.outcome === "success" &&
      (!["available", "not-available"].includes(input.result?.event?.kind) ||
        input.result?.runtime?.profile !== state.target.profile ||
        typeof input.result?.runtime?.userData !== "string" ||
        canonicalPath(input.result.runtime.userData, state.target.platform) !==
          state.target.userData ||
        typeof input.result?.runtime?.appVersion !== "string" ||
        !input.result.runtime.appVersion.trim())
    )
      throw new Error(
        "Update verification needs the selected installation's actual updater result; HTTP success or an install claim is insufficient.",
      );
  } else
    throw new Error(
      "This original operation has no supported task verification recorder.",
    );
  if (input.outcome === "failed" && typeof input.error?.message !== "string")
    throw new Error("Failed task verification must preserve its source error.");
  const bytes = JSON.stringify(sanitize(input), null, 2) + "\n";
  if (Buffer.byteLength(bytes) > 512 * 1024)
    throw new Error(
      "Task verification exceeds its material budget; original evidence retained.",
    );
  const artifact = path.join(
    info.dir,
    `task-verification-${randomUUID()}.json`,
  );
  await writeFile(artifact, bytes, { flag: "wx", mode: 0o600 });
  return appendObservation(info, {
    kind: "task_verification",
    observedAt: input.observedAt,
    operation: input.operation,
    outcome: input.outcome,
    recoveryScope:
      input.operation === "export"
        ? "final_export_file"
        : "update_discovery_only; not_download_install_or_restart",
    repairPerformed: false,
    resultArtifact: artifact,
    resultSha256: sha256(bytes),
    source:
      source ??
      "agent_supplied_original_operation_result; not_independently_attested",
    ...(input.error ? { error: input.error } : {}),
  });
}
