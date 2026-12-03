/** Interpret existing Doctor evidence without changing how cases execute. */
export const doctorCaseStatuses = [
  "recovered",
  "verified_failure",
  "cannot_handle",
  "waiting",
  "diagnosed_unverified",
  "interrupted",
  "missing_evidence",
];

export function doctorCaseOutcome({
  caseStatus,
  lifecycle,
  observations = [],
  originalBound,
  recordGap,
  verification,
}) {
  if (recordGap) return { reason: recordGap, status: "missing_evidence" };
  if (originalBound && verification === "success")
    return { reason: "original_operation_passed", status: "recovered" };
  if (originalBound && verification === "failed")
    return { reason: "original_operation_failed", status: "verified_failure" };

  const originalGap = originalBound
    ? {}
    : { evidenceGap: "original_binding_missing" };
  if (verification === "unavailable")
    return {
      reason: "doctor_operation_error",
      status: "interrupted",
      ...originalGap,
    };
  if (lifecycle?.outcome === "cancelled" || lifecycle?.outcome === "canceled")
    return { reason: "cancelled", status: "interrupted", ...originalGap };
  if (lifecycle?.outcome === "error")
    return {
      reason:
        lifecycle.source === "actual_agent_lifecycle"
          ? "doctor_agent_error"
          : "doctor_operation_error",
      status: "interrupted",
      ...originalGap,
    };
  const lastAction = observations.findLast((entry) =>
    ["check", "native_recheck", "repair"].includes(entry.kind),
  );
  if (
    lastAction?.kind === "repair" &&
    lastAction.outcome === "repair_not_supported"
  )
    return {
      reason: "repair_not_supported",
      status: "cannot_handle",
      ...originalGap,
    };
  if (caseStatus === "needs_user" || lastAction?.needsUser === true)
    return { reason: "condition_required", status: "waiting", ...originalGap };
  if (
    lastAction?.outcome === "failed" &&
    ["independent_local_program", "native_capture_or_save_failure"].includes(
      lastAction.source,
    )
  )
    return {
      reason: "doctor_operation_error",
      status: "interrupted",
      ...originalGap,
    };
  if (!originalBound)
    return { reason: "original_binding_missing", status: "missing_evidence" };
  if (
    lastAction ||
    observations.some((entry) => entry.kind === "task_verification")
  )
    return {
      reason: "original_operation_not_verified",
      status: "diagnosed_unverified",
    };
  return { reason: "diagnosis_result_missing", status: "missing_evidence" };
}

/** Only original operations with a qualified machine readback can decide recovery. */
export function doctorVerificationOutcome({
  caseStatus,
  check,
  copiedSource,
  operation,
  timelineId,
}) {
  if (
    !check ||
    check.operation !== operation ||
    !/^[a-f0-9]{64}$/i.test(check.resultSha256 ?? "")
  )
    return;
  const exportFile =
    operation === "export" &&
    check.kind === "task_verification" &&
    check.source === "selected_client_export_file_verification" &&
    check.recoveryScope === "final_export_file";
  const projectRead =
    operation === "read_project" &&
    !copiedSource &&
    check.kind === "native_recheck" &&
    check.source === "selected_client_runtime_actual_read" &&
    typeof check.nativeCallId === "string" &&
    /^[A-Za-z0-9_-]{1,128}$/.test(check.nativeCallId) &&
    Boolean(timelineId) &&
    check.originalReadTimelineId === timelineId;
  if (
    check.outcome === "failed" &&
    typeof check.error?.message === "string" &&
    (exportFile || projectRead)
  )
    return check.error.source === "doctor_export_verifier"
      ? "unavailable"
      : "failed";
  if (
    check.outcome === "success" &&
    caseStatus === "recovered" &&
    (exportFile || projectRead)
  )
    return "success";
}
