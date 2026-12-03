"""ADuDir MCP server —— 把整个 app 暴露给外部 agent(Claude Code / Cursor / Codex)。

同一套能力层(HTTP 端点 + 时间线
op 信箱)同时喂内置 copilot 与外部 coding agent,零重复实现。本模块只是
cli transport 之上的薄壳 —— MCP 工具 ≈ CLI 动词的 stdio 化。

启动(注册进 Claude Code):
    # 令牌通过 ADUDIR_AUTH_TOKEN 环境变量传入，不写入命令参数或仓库配置。
    python -m cli --server "$ADUDIR_BACKEND_URL" mcp
    # 或测试用内嵌 app(fake 服务):python -m cli --embedded mcp

依赖官方 `mcp` SDK(可选 extra,默认安装不含):
    cd backend && uv pip install mcp        # 本机试用
    uv sync --extra mcp                     # 或声明式安装

工具面(刻意做少做粗,universal escape hatch 是 call):
    adudir_status     app 概览(health)
    adudir_endpoints  embedded 进程内端点目录；server 模式提供已知入口提示
    adudir_call       打后端端点(方法/路径/JSON 体)
    adudir_timeline   剪辑时间线 describe/lint/dispatch(经 project-bridge 信箱,
                      执行端 = FinishingStudio dispatchOp 管道,undo/白名单/演播全生效)
    adudir_workspace 桌面工程导航、归档和实际预览就绪状态
"""

from __future__ import annotations

import sys
import inspect
from functools import wraps
import re
from typing import Literal
from typing import TYPE_CHECKING, Any

if TYPE_CHECKING:
    import httpx

_MAX_TEXT = 20_000  # 单响应文本上限:防超长 HTML/日志撑爆 agent 上下文


def _shape_response(resp: "httpx.Response") -> dict[str, Any]:
    """统一响应形状:JSON 直传,非 JSON 截断为文本。"""
    try:
        return {"status_code": resp.status_code, "json": resp.json()}
    except ValueError:
        text = resp.text
        return {
            "status_code": resp.status_code,
            "text": text[:_MAX_TEXT],
            **({"truncated": len(text) - _MAX_TEXT} if len(text) > _MAX_TEXT else {}),
        }


def build_mcp(client: "httpx.Client", *, tools: list[str] | None = None,
              instructions: str | None = None, renderer_targeting: bool = True) -> Any:
    """构建注册好全部工具的 FastMCP 实例(与 run 分离 → 测试可直取 call_tool)。

    instructions 供阿杜接活入口(cli/assistant_mcp.py)换成外部助手的合同摘要；工具本体不变。"""
    from mcp.server.fastmcp import FastMCP

    known = set(build_tool_names())
    allowed = known if tools is None else set(tools)
    if not allowed or not allowed <= known:
        raise ValueError("MCP tools 必须是非空的已注册工具名列表")
    scoped_instructions = ("当前连接仅暴露这些 MCP 工具：" + ", ".join(sorted(allowed))
                           + "。未列出的工具不可调用；按各工具的工程身份、版本与授权要求操作。") if tools is not None else None

    mcp = FastMCP(
        "adudir",
        instructions=instructions or scoped_instructions or (
            "阿杜导演(ADuDir)视频创作 app 的完整能力面。惯用流程:"
            "adudir_status 仅确认后端健康，不证明桌面在线或预览就绪。"
            + ("当前为 embedded 测试模式，可用 adudir_endpoints 按关键词查询进程内路由；默认 fake 服务不代表真实制作。"
               if getattr(client, "app", None) is not None else
               "当前为 server 模式，不能远程发现端点；按已知路由契约使用 adudir_call。")
            + "所有业务复用本服务；通用 HTTP 能力用 adudir_call，不需另建业务 MCP。"
            "桌面状态使用 adudir_workspace status；open 可传 tab=video-editor，仍遵守草稿离开检查；wait 不自动导航。"
            "若同一后端连接多个 renderer，未指定目标会返回 ambiguous_renderer；"
            "从错误中的候选身份选择后，同时传 target_desktop_instance_id 与 target_renderer_instance_id。"
            "剪辑时间线操作走 adudir_timeline(先 describe 拿 clip/字幕坐标,再 dispatch op 批次;"
            "dispatch 后坐标可能已变,须重新 describe)。"
        ),
    )

    def register_tool(fn: Any) -> Any:
        # The restricted assistant gateway owns the current window. Do not advertise public bridge selectors there.
        targets = {"target_desktop_instance_id", "target_renderer_instance_id"}
        signature = inspect.signature(fn, eval_str=True)
        if renderer_targeting or not targets.intersection(signature.parameters):
            return mcp.tool()(fn)

        @wraps(fn)
        def current_window(**kwargs: Any) -> Any:
            return fn(**kwargs)

        setattr(current_window, "__signature__", signature.replace(parameters=[
            parameter for name, parameter in signature.parameters.items() if name not in targets
        ]))
        description = re.sub(r"多 renderer 时必须同时指定[^。]*。", "", inspect.getdoc(fn) or "")
        return mcp.tool(description="只操作接活入口已授权的当前桌面窗口。\n" + description)(current_window)

    @register_tool
    def adudir_status() -> dict[str, Any]:
        """app 概览:后端是否在线 + 健康信息。任何会话开始先调它。"""
        return _shape_response(client.get("/health"))

    @register_tool
    def adudir_endpoints(keyword: str = "", limit: int = 60) -> dict[str, Any]:
        """端点目录。keyword 过滤路径(如 'motion'、'subtitle'、'timeline');
        默认截前 limit 条 —— 先带关键词缩小再看；数量以当前运行代码为准。
        (后端出于防护关闭了 /openapi.json;embedded 模式走进程内枚举,
        连远端后端时按 docs/AGENT_CLI_PLAYBOOK.md 的已知端点直接 adudir_call。)"""
        app = getattr(client, "app", None)
        if app is None:
            return {
                "total": 0, "endpoints": [],
                "note": "端点自发现仅内嵌模式可用(后端已关 /openapi.json 防 API 面 dump)。"
                        "常用前缀:/api/popcut /api/motion /api/timeline /api/vlog "
                        "/api/subtitle /api/project-bridge /api/bgm-library;"
                        "详见仓库 docs/AGENT_CLI_PLAYBOOK.md。",
            }
        from fastapi.routing import APIRoute

        rows: list[dict[str, str]] = []
        kw = keyword.lower()
        for route in app.routes:
            if not isinstance(route, APIRoute):
                continue
            if kw and kw not in route.path.lower():
                continue
            methods = ",".join(sorted(m for m in route.methods if m not in ("HEAD", "OPTIONS")))
            rows.append({"method": methods, "path": route.path})
        rows.sort(key=lambda r: r["path"])
        return {
            "total": len(rows),
            "endpoints": rows[: max(1, limit)],
            **({"truncated": len(rows) - limit} if len(rows) > limit else {}),
        }

    @register_tool
    def adudir_call(method: str, path: str, body: dict[str, Any] | None = None) -> dict[str, Any]:
        """打任意后端端点(universal escape hatch):method=GET/POST/…,path 如
        /api/popcut/chat,body 为 JSON 请求体。慢端点(生成/渲染)多为异步——
        发起后按返回提示轮询对应 status 端点。"""
        # This client carries the local backend bearer token. Absolute URLs must
        # never turn the backend escape hatch into an authenticated external fetch.
        if (not path.startswith('/') or path.startswith('//') or '\\' in path
                or any(ord(char) < 32 or ord(char) == 127 for char in path)):
            return {"status": "error", "error": "path 必须是当前后端的绝对路径（如 /health），不能使用外部 URL"}
        resp = client.request(method.upper(), path, json=body)
        return _shape_response(resp)

    @register_tool
    def adudir_timeline(
        action: str,
        ops: list[dict[str, Any]] | None = None,
        note: str = "",
        poll_timeout: float = 30.0,
        project_id: str = "",
        target_desktop_instance_id: str = "",
        target_renderer_instance_id: str = "",
        clip_id: str = "",
        offset: int = 0,
        limit: int = 40,
    ) -> dict[str, Any]:
        """剪辑时间线(需 app 运行且打开成片工坊):action=describe(结构摘要:轨/clip/
        字幕全文/空隙,先调它拿坐标)| lint(体检,带可应用 suggestedOp)| dispatch(应用
        ops=[{name,params},…] 批次;单次 undo,用户可 Cmd+Z;带操作演播动画)。
        原生模板内部文字/数值/颜色：先 action=source, clip_id=describe 给出的页面片段 ID，
        offset/limit 分页读取真实字段（含完整文字、节目时间、filmRevision/sourceBase）。
        模板内字幕由 source 字段的 role=caption 标识，不计入普通媒体配套字幕的 subtitleCount；
        不能因 describe.subtitleCount=0 断言源模板没有字幕。
        再 dispatch 独立源修改批次：name=setSourceText|setSourceNumber|setSourceColor，
        params={clipId,src,field:字段id,filmRevision,sourceBase,before:读取的value,text:新文字}，
        数值/颜色使用 value 替代 text。不可混入其它时间线操作，不得猜字段或改脚本。
        修改后重新 source；版本冲突先读新值，不重复覆盖。未声明的保护模板不开放内部对象。
        页面声明的可调参数在 source 返回的 params（name/type/label/value/default/changed/范围）；
        用独立批次 name=setPageParam, params={clipId,name,value,filmRevision} 改，value=null 恢复默认。
        原生元素动画：action=animation, clip_id=页面片段ID，offset/limit（1–40）读取真实图层、
        当前显示值、已有通道点与时钟。只用返回的 setElementKeyframes，独立批次每项 params=
        {clipId,src,sessionId,filmRevision,filesRevision,target,channel,before,points}。
        target 原样使用返回的 at/n/loc；before 原样使用该通道数组或 null；points 为原生点
        [{id,t,value,ease?},…] 或 null（清除此通道）。t 是页面源秒，按 clock 换算节目时间，
        新点必须在保留源区间内；保留范围外旧点和其它通道。修改后重新 animation，不猜内部对象。
        普通音视频逐词字幕：action=captions, clip_id=音视频片段ID，offset/limit（1–40）分页读取
        全源 cue 与真实词边界。词 startMs/endMs 是源毫秒，programStartSec 是节目秒，不能混用。
        独立 dispatch name=setCaptionWordTime，params={clipId,src,sessionId,filmRevision,filesRevision,
        mediaRevision,sourceFiles,cueId,index,before,value}；版本字段原样取自 captions，index 原样取自
        editable=true 的词，before=该词 startMs，value=新源毫秒整数。只调整已有词边界，不改整句
        时段、文字、分词或译文；共享此字幕的片段会同步。相邻边界可在一批整体调整，禁止重复改同一边界。
        没有真实词标或出现 issue 时不能猜词时间；修改后重新 captions 核验。模板内字幕仍走 source。
        改一句的文字：独立 dispatch name=setCaptionText，params=同上版本字段+{cueId,before,value}，
        before=该句 text 原样，value=新文字(1–200 字、最多两行)；这一句的逐词时间去掉，译文不变。
        dispatch 会改坐标/id —— 之后必须重新 describe。note 显示在 app toast。
        project_id 指定工程；省略时等待并使用当前已打开的成片工坊工程。
        describe 只在真实时间线完成加载后返回，并带 timelineIdentity；不会把初始化空 reducer 当成工程内容。
        切换沿用桌面离开检查。
        多 renderer 时必须同时指定 target_desktop_instance_id/target_renderer_instance_id。
        超时保留 op_id，查询原操作状态，不要重复提交。"""
        if action not in ("describe", "lint", "dispatch", "source", "animation", "captions"):
            return {"status": "error", "error": "action 必须是 describe|lint|dispatch|source|animation|captions"}
        plan: dict[str, Any] | None = None
        if action in ("source", "animation", "captions"):
            maximum = 100 if action == "source" else 40
            if not clip_id.strip() or offset < 0 or not 1 <= limit <= maximum:
                return {"status": "error", "error": f"{action} 需要 clip_id，offset≥0，limit 为 1–{maximum}"}
            plan = {"clipId": clip_id, "offset": offset, "limit": limit}
        if action == "dispatch":
            if not ops:
                return {"status": "error", "error": "dispatch 需要 ops=[{name, params}, …]"}
            plan = {"ops": ops}
            from cli.motion_edit_origin import native_edit_origin

            try:
                origin = native_edit_origin(ops, project_id)
            except ValueError as exc:
                return {"status": "error", "error": str(exc)}
            if origin is not None:
                plan["agentOrigin"] = origin
        from cli.timeline_bridge import bridge_roundtrip

        return bridge_roundtrip(client, f"timeline.{action}", plan,
                                note=note, poll_timeout=poll_timeout, project=project_id,
                                target_desktop_instance_id=target_desktop_instance_id,
                                target_renderer_instance_id=target_renderer_instance_id)

    @register_tool
    def adudir_rough_cut(
        action: str = "read",
        clip_id: str = "",
        decision: dict[str, Any] | None = None,
        rev: str = "",
        offset: int = 0,
        limit: int = 12000,
        note: str = "",
        poll_timeout: float = 60.0,
        project_id: str = "",
        target_desktop_instance_id: str = "",
        target_renderer_instance_id: str = "",
    ) -> dict[str, Any]:
        """口播粗剪（需 app 运行并打开 Motion 工程）：你读整篇逐字稿、决定删哪些话，阿杜按词边界落刀。
        action=read：返回口播片段 clipId、rev、剪辑规则 guide 和逐字稿 transcript（每行 L 编号 + 源时间 + 文字，
        行间标出停顿；长稿按 next 用 offset 续读）。clip_id 可省略（工程只有一段口播时自动找到）。
        action=preview：decision={"cuts":[…],"note":"…"}，不改时间线，返回删后每行剩下的文字 kept 和摘要——通读 kept，
        读不通就撤回那一刀再 preview。action=apply：同一份 decision 和 rev，一步可撤销；删得多时用户要在阿杜里确认。
        cuts 每项：整行 {"line":"L12","kind":"retake","reason":"…"}；连续几行加 "toLine":"L15"；
        行内一段 {"line":"L12","quote":"原样抄这行里的字","kind":"false_start","reason":"…"}（多次出现加 occurrence）。
        kind：retake 重录（留最后说对的一遍）| false_start 半句改口 | misspeak 说错重说 | stutter 卡壳 | filler 语气词 | aside 旁人/闲聊。
        只指文字不写时间；停顿由阿杜按实测静音收紧，用户要接缝停顿更短时 decision 加 "pace":"tight"（cuts 可为空）。
        口播还没字幕时阿杜会请用户确认后先识别。
        rev 不一致说明口播或字幕变了：重新 read。超时保留 op_id 查询原操作，不要重复提交 apply。"""
        if action not in ("read", "preview", "apply"):
            return {"status": "error", "error": "action 必须是 read|preview|apply"}
        plan: dict[str, Any] = {"action": action}
        if clip_id.strip():
            plan["clipId"] = clip_id.strip()
        if action == "read":
            if offset < 0 or not 1000 <= limit <= 12000:
                return {"status": "error", "error": "read 需要 offset≥0，limit 为 1000–12000"}
            plan.update({"offset": offset, "limit": limit})
        else:
            if not isinstance(decision, dict) or not isinstance(decision.get("cuts"), list):
                return {"status": "error", "error": f"{action} 需要 decision={{\"cuts\":[…]}}（先 read）"}
            if not rev.strip():
                return {"status": "error", "error": f"{action} 需要 read 返回的 rev"}
            plan.update({"decision": decision, "rev": rev})
        from cli.timeline_bridge import bridge_roundtrip

        return bridge_roundtrip(client, "timeline.roughcut.apply" if action == "apply" else "timeline.roughcut", plan,
                                note=note, poll_timeout=poll_timeout, project=project_id,
                                target_desktop_instance_id=target_desktop_instance_id,
                                target_renderer_instance_id=target_renderer_instance_id)

    @register_tool
    def adudir_motion_template(
        action: str, project_id: str = "", session_id: str = "",
        proposal: dict[str, Any] | None = None, part: str = "", offset: int = 0,
        limit: int = 12000, workflow: str = "", poll_timeout: float = 30.0,
        target_desktop_instance_id: str = "", target_renderer_instance_id: str = "",
        input: dict[str, Any] | None = None, request_id: str = "", op_id: str = "",
    ) -> dict[str, Any]:
        """用当前工程的模板做视频：先 read，再按路线写方案，最后请用户在阿杜界面确认方案、预览、出片。
        read：读合同、材料和状态；细则用 part="rules"，schema/guide/materials/plan/objective/missing/components/details 按需分页。
        brief：支持分镜路线时读同一份导演简报；part="brief"|"cues"|"rules" 分页读完简报、全部字幕和分镜规则。
        direct：proposal={objective?,plan,requestId?,expectedRevision?}，你写分镜，阿杜免费补全校验，停在方案阶段。
        propose：不走分镜路线时按合同写 proposal.parameters；objective/summary 至少一个，bindings、scenes、字幕数组可省略。
        propose/direct 的 requestId 和版本号可省略，阿杜用当前读取值补齐；显式传入的仍会核对，被拒按原文修改再交。
        compose：花积分请模板专家编排；用 input 和稳定 request_id，仅作用于已授权当前工程。
        revise/review：专家修改/检查也可能花积分；每次付费都须用户在阿杜界面确认，dry_run=true 只报价。
        status：用原 op_id 查原操作；超时也查原 op_id，不重复制作。
        每页最多12000字符，按 page.next 续读；project_id/session_id 须匹配当前工程（接活入口可省略）。
        本工具不能替用户确认、预览、渲染或采纳，也不能用 shell 私自运行 helper。
        """
        if action in {"compose", "revise", "review", "status"}:
            if project_id or target_desktop_instance_id or target_renderer_instance_id:
                return {"status": "error", "error": "专家操作只允许当前已授权工程，不能指定其它工程或窗口。"}
            from cli.timeline_bridge import bridge_submit, bridge_status
            if action == "status":
                if not re.fullmatch(r"op-[0-9a-f]{6,40}", op_id):
                    return {"status": "error", "error": "status 需要原 op_id。"}
                return bridge_status(client, op_id)
            if not re.fullmatch(r"[A-Za-z0-9_.:-]{1,120}", request_id) or not isinstance(input, dict):
                return {"status": "error", "error": "专家操作需要稳定 request_id 和 input 对象；重查请用原 op_id。"}
            return bridge_submit(client, "motion.template", {
                "request": {"operation": action, "requestId": request_id, "input": input},
                **({"sessionId": session_id} if session_id else {}),
            }, note=f"模板专家：{action}")
        if action not in {"read", "brief", "direct", "propose"}:
            return {"status": "error", "error": "模板助手只允许 read|brief|direct|propose，确认由用户在界面完成。"}
        if renderer_targeting and (not project_id or not session_id):
            return {"status": "error", "error": "需要准确的 project_id 和 session_id。"}
        request: dict[str, Any] = {"operation": action, **({"includeContract": True} if action == "read" else {})}
        if part:
            parts = {"read": {"schema", "guide", "materials", "plan", "objective", "missing", "components", "details", "rules"},
                     "brief": {"brief", "cues", "rules"}}
            if part not in parts.get(action, set()) or offset < 0 or not 1 <= limit <= 12000:
                return {"status": "error", "error": "分页仅允许 read 的公开资料或 brief 的 brief/cues/rules，limit<=12000。"}
            request.update(part=part, offset=offset, limit=limit)
        elif action == "brief":
            if offset < 0 or not 1 <= limit <= 12000:
                return {"status": "error", "error": "模板分页范围无效，limit<=12000。"}
            request.update(offset=offset, limit=limit)
        if workflow:
            if action != "read":
                return {"status": "error", "error": "workflow 参数只用于 read 读取替代合同；propose 时请去掉工具的 workflow 参数；只按所选 schema 填写方案字段。"}
            if workflow not in {"native", "motion-kit"}:
                return {"status": "error", "error": "workflow 只能是 native 或 motion-kit(见 read 返回的 contract.alternatives)。"}
            request["workflow"] = workflow
        if action in {"propose", "direct"}:
            if not proposal or proposal.get("operation", action) != action:
                return {"status": "error", "error": "需要模板方案 proposal。"}
            if "expectedRevision" in proposal and (type(proposal["expectedRevision"]) is not int or not 0 <= proposal["expectedRevision"] <= 2**53 - 1):
                return {"status": "error", "error": "expectedRevision 要原样写读取到的 revision（非负整数），或者不写。"}
            if "requestId" in proposal and (not isinstance(proposal["requestId"], str) or not re.fullmatch(r"[A-Za-z0-9_.:-]{1,120}", proposal["requestId"])):
                return {"status": "error", "error": "requestId 只用字母、数字和 . _ : -（最多120个字符），或者不写。"}
            for field in ("contractRevision", "timelineRevision"):
                if field in proposal and (not isinstance(proposal[field], str) or not proposal[field]):
                    return {"status": "error", "error": f"{field} 要原样写读取到的版本，或者不写。"}
            if action == "direct":
                if not isinstance(proposal.get("plan"), dict):
                    return {"status": "error", "error": "分镜方案要有 plan 对象；先 brief 读简报和规则。"}
                extra = set(proposal) - {"operation", "objective", "plan", "requestId", "expectedRevision", "contractRevision", "timelineRevision"}
                if extra:
                    return {"status": "error", "error": f"分镜方案里没有 {sorted(extra)[0]} 这个字段；镜头都写在 plan 里。"}
                if "objective" in proposal and (not isinstance(proposal["objective"], str) or len(proposal["objective"]) > 16000):
                    return {"status": "error", "error": "objective 写用户要做什么（最多16000字），或者不写。"}
            request = {**proposal, "operation": action}
        from cli.timeline_bridge import bridge_roundtrip
        return bridge_roundtrip(client, "motion.template", {**({"sessionId": session_id} if session_id else {}), "request": request},
                                poll_timeout=poll_timeout, project=project_id,
                                target_desktop_instance_id=target_desktop_instance_id,
                                target_renderer_instance_id=target_renderer_instance_id)

    @register_tool
    def adudir_workspace(
        action: Literal["list", "status", "open", "close", "import", "export", "wait", "create", "import_media", "trash"], project_id: str = "",
        archive_path: str = "", poll_timeout: float = 30.0,
        expected_source_revision: str = "",
        request_id: str = "", objective: str = "", project_type: Literal["screenplay", "motion", "motion-film", "translation", "vlog"] | None = None,
        media_path: str = "", role: Literal["reference", "identity", "footage", "audio", "image"] | None = None,
        expected_assets_revision: str = "",
        authorize_with_picker: bool = False,
        tab: Literal[
            "script", "assets", "storyboard", "video-gen", "video-editor",
            "dubbing", "subtitle", "vlog-materials",
            "vlog-triage", "vlog-transcribe", "vlog-analysis", "vlog-plan",
            "vlog-editing",
        ] | None = None,
        target_desktop_instance_id: str = "",
        target_renderer_instance_id: str = "",
    ) -> dict[str, Any]:
        """查询真实桌面当前工程，或按准确工程ID打开已登记工程。
        list只读列出桌面已登记的非删除工程id/name/projectType；不导航、不读原生文件或返回媒体路径。
        status.persistence仅报告已提交Project列表快照的会话内写盘版本，不包含页面草稿或导演原生文件。
        phase=saved且revision=persistedRevision才表示当前列表快照获得磁盘成功回执；sessionId变化后版本不可跨会话比较。
        open沿用桌面离开检查，不绕过草稿提示；需要运行中的App。
        open可选tab显式进入目标工程支持的页面；省略保持原有导航行为。
        close需要准确匹配当前project_id，通过同一离开检查后回首页；不关闭App、不删除工程、不自动提交草稿，不承诺保存完成。
        navigationReady只代表导航完成，不代表媒体或预览加载完成。
        超时保留op_id，使用adudir_call GET /api/project-bridge/ops/{op_id}查询，勿重复提交。
        import从已允许路径导入独立副本并返回projectId，不自动打开或信任。
        export复用桌面归档器保存到新的临时目录并返回path，不覆盖现有文件。
        wait需要project_id，等待实际播放器帧确认与媒体加载；错误/空工程/待制作返回not_ready。
        编辑后传 expected_source_revision（read author 的 sourceRevision），旧版本预览不算就绪。
        不确认归档信任、不启动制作。
        create需要稳定request_id、objective和显式project_type；创建该类型的空工程并落盘，不自动打开或启动产品制作流程。
        import_media需要project_id、稳定request_id、明确role与status.project.assetsRevision。
        默认提供media_path即可直接导入，Electron核对已认证且归属当前桌面的操作，不需要先经文件选择器。
        authorize_with_picker=true时由App原生选择器授权一个文件，media_path可省略；
        若同时提供media_path，所选路径必须逐字相同。取消不导航、不复制、不登记；同请求不能改变素材内容或用途。
        选择器仅授权所选文件，不扩大默认可读目录；导入不等于创建作品。
        trash须先close当前工程，并提供准确project_id与最新status.project.assetsRevision；只移入回收站，等待工程列表磁盘快照保存，不清除制作文件。
        多 renderer 时，ambiguous_renderer 错误会列出候选；选定后同时传两个 target_* identity。
        """
        from cli.timeline_bridge import bridge_roundtrip
        if tab is not None and action != "open":
            return {"status": "error", "error": "tab仅适用于open"}
        if action in ("create", "import_media"):
            if not re.fullmatch(r"[A-Za-z0-9_-]{1,64}", request_id):
                return {"status": "error", "error": "需要稳定 request_id（1–64 位字母、数字、下划线或连字符）"}
            if action == "create":
                if project_type is None or not objective.strip() or len(objective) > 10000:
                    return {"status": "error", "error": "create 需要明确 project_type 与有效 objective"}
                plan = {"request_id": request_id, "objective": objective, "project_type": project_type}
            else:
                if (not project_id or (not media_path and not authorize_with_picker) or role is None
                        or not re.fullmatch(r"[a-f0-9]{64}", expected_assets_revision)):
                    return {"status": "error", "error": "import_media 需要 project_id、role、expected_assets_revision，以及 media_path 或 authorize_with_picker=true"}
                plan = {"request_id": request_id, "path": media_path, "role": role,
                        "expected_assets_revision": expected_assets_revision,
                        "authorize_with_picker": authorize_with_picker}
            return bridge_roundtrip(client, f"workspace.{action}", plan, project=project_id,
                                    poll_timeout=max(1.0, min(poll_timeout, 300.0 if authorize_with_picker else 60.0)),
                                    target_desktop_instance_id=target_desktop_instance_id,
                                    target_renderer_instance_id=target_renderer_instance_id)
        if action == "trash":
            if not project_id or not re.fullmatch(r"[a-f0-9]{64}", expected_assets_revision):
                return {"status": "error", "error": "trash 需要准确 project_id 与最新 status.project.assetsRevision"}
            return bridge_roundtrip(client, "workspace.trash",
                                    {"expected_assets_revision": expected_assets_revision},
                                    project=project_id, poll_timeout=max(1.0, min(poll_timeout, 60.0)),
                                    target_desktop_instance_id=target_desktop_instance_id,
                                    target_renderer_instance_id=target_renderer_instance_id)
        if action == "wait":
            import time
            if not project_id:
                return {"status": "error", "error": "wait需要project_id"}
            deadline = time.monotonic() + max(1.0, min(poll_timeout, 60.0))
            last: dict[str, Any] = {}
            previous_non_editor: str | None = None
            while time.monotonic() < deadline:
                result = bridge_roundtrip(client, "workspace.status", None,
                                          poll_timeout=max(0.1, deadline - time.monotonic()),
                                          target_desktop_instance_id=target_desktop_instance_id,
                                          target_renderer_instance_id=target_renderer_instance_id)
                if result.get("status") != "done":
                    return result
                last = result.get("data") or {}
                if last.get("projectId") != project_id or last.get("currentView") != "project":
                    return {"status": "not_ready", "error": "当前桌面已切换工程", "data": last}
                current_tab = last.get("currentTab")
                if current_tab and current_tab != "video-editor":
                    if previous_non_editor == current_tab:
                        return {"status": "not_ready", "reason": "not_in_editor",
                                "error": '当前页不是编辑器；请显式open并传tab="video-editor"（仍需通过草稿离开检查）',
                                "data": last}
                    previous_non_editor = current_tab
                    continue
                previous_non_editor = None
                editor = last.get("editor") or {}
                revision_matches = not expected_source_revision or editor.get("sourceRevision") == expected_source_revision
                if editor.get("mediaReady") is True and revision_matches:
                    return {"status": "done", "data": last}
                if editor.get("error") or (revision_matches and editor.get("phase") in ("empty", "awaiting-composition", "awaiting-media", "unsaved", "load-error", "refresh-error")):
                    return {"status": "not_ready", "data": last}
            return {"status": "timeout", "data": last, "error": "预览尚未确认就绪；未修改工程或启动制作"}
        if action in ("open", "close", "export") and not project_id:
            return {"status": "error", "error": "open/close/export需要准确project_id"}
        if action == "import" and not archive_path:
            return {"status": "error", "error": "import需要archive_path"}
        plan = {"path": archive_path} if action == "import" else ({"tab": tab} if action == "open" and tab else None)
        return bridge_roundtrip(client, f"workspace.{action}", plan,
                                poll_timeout=max(1.0, min(poll_timeout, 60.0)), project=project_id,
                                target_desktop_instance_id=target_desktop_instance_id,
                                target_renderer_instance_id=target_renderer_instance_id)

    # 装饰器注册即引用;此行仅让 pyright strict 认可闭包被使用(与 build_tool_names 同步)
    _registered = (adudir_workspace, adudir_status, adudir_endpoints, adudir_call, adudir_timeline, adudir_rough_cut, adudir_motion_template)
    assert len(_registered) == len(build_tool_names())
    for name in known - allowed:
        mcp.remove_tool(name)
    return mcp


def run_mcp_server(client: "httpx.Client", *, tools: list[str] | None = None) -> int:
    """在给定 transport client 上起 stdio MCP server(阻塞直到 stdin 关闭)。"""
    try:
        mcp = build_mcp(client, tools=tools)
    except ImportError:
        print(
            "✗ 缺少 mcp SDK —— 运行:cd backend && uv pip install mcp"
            "(或 uv sync --extra mcp)",
            file=sys.stderr,
        )
        return 1
    mcp.run(transport="stdio")
    return 0


def build_tool_names() -> list[str]:
    """返回本 server 暴露的工具名(契约锚点,测试/文档用)。"""
    return ["adudir_workspace", "adudir_status", "adudir_endpoints", "adudir_call", "adudir_timeline", "adudir_rough_cut", "adudir_motion_template"]
