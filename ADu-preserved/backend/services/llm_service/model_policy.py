"""Desktop-owned roles; changing catalog order never changes task routing."""

GUIDANCE_MODEL = "gpt-6-luna"
EXECUTION_MODEL = "gpt-6.1-sol"


def model_for_role(role: str) -> str:
    if role == "guidance":
        return GUIDANCE_MODEL
    if role == "execution":
        return EXECUTION_MODEL
    raise ValueError("unknown model role")
