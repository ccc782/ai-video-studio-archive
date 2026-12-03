function isCodexAcpAgent(agentId) {
  return agentId === "codex-acp" || agentId === "magpie-acp";
}
const ACP_MODEL_IMAGE_INPUT = "chatcut/imageInput";
function acpSkillDelivery(agentId, workspace) {
  if (agentId === "claude-acp")
    return { mechanism: "skill-tool", skillsDirectory: ".claude/skills" };
  if (isCodexAcpAgent(agentId))
    return {
      mechanism: "skill-mention",
      skillsDirectory: `${workspace.replace(/[\\/]+$/, "")}/.agents/skills`
    };
  if (agentId === "antigravity-acp")
    return {
      mechanism: "skill-file",
      skillsDirectory: absoluteWorkspaceSkillDirectory(
        workspace,
        ".agents/skills"
      )
    };
  return {
    mechanism: "skill-file",
    skillsDirectory: acpSkillSurface(agentId) === "codex-acp" ? ".agents/skills" : ".claude/skills"
  };
}
function absoluteWorkspaceSkillDirectory(workspace, relativeDirectory) {
  const root = workspace.replace(/[\\/]+$/, "");
  const separator = root.includes("\\") && !root.includes("/") ? "\\" : "/";
  return `${root}${separator}${relativeDirectory.replaceAll("/", separator)}`;
}
function acpSkillSurface(agentId) {
  return isCodexAcpAgent(agentId) || agentId === "antigravity-acp" || agentId === "pi-acp" ? "codex-acp" : "claude-acp";
}
const ACP_PROTOCOL_LINE_LIMIT_ERROR_CLASS = "acp_protocol_line_limit";
const ACP_HOME_SCOPE = "chatcut-home";
const ACP_AGENT_IDS = [
  "antigravity-acp",
  "claude-acp",
  "codex-acp",
  "magpie-acp",
  "dsh-acp",
  "hermes-acp",
  "pi-acp",
  "kimi-acp",
  "minimax-acp"
];
function acpAgentDisplayName(agentId) {
  if (agentId === "claude-acp") return "Claude Code";
  if (agentId === "magpie-acp") return "Magpie";
  if (isCodexAcpAgent(agentId)) return "Codex CLI";
  if (agentId === "dsh-acp") return "DeepSeek Harness";
  if (agentId === "hermes-acp") return "Hermes Agent";
  if (agentId === "pi-acp") return "Pi";
  if (agentId === "antigravity-acp") return "Antigravity";
  return "Agent";
}
export {
  ACP_MODEL_IMAGE_INPUT as A,
  acpSkillSurface as a,
  acpAgentDisplayName as b,
  ACP_HOME_SCOPE as c,
  acpSkillDelivery as d,
  ACP_AGENT_IDS as e,
  ACP_PROTOCOL_LINE_LIMIT_ERROR_CLASS as f,
  isCodexAcpAgent as i
};
