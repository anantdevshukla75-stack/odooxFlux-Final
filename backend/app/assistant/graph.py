"""Real LangGraph StateGraph ReAct agent using native tool calls and ToolNode.

Graph flow:
START -> agent -> [tools_condition]
                    |-- "tools" -> ToolNode(role_scoped_tools) -> agent (loop, bounded)
                    |-- END     -> finalize -> END

Security & reliability guarantees:
- Only tools authorized for current_user.role are bound to the LLM.
- Zero JWTs, API keys, or passwords ever enter graph state or ToolMessages.
- Bounded to MAX_TOOL_ITERATIONS steps so the loop always terminates cleanly.
- Write proposals (`propose_*` tools) NEVER mutate the database directly.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

from langchain_core.messages import BaseMessage
from langgraph.graph import END, START, StateGraph
from langgraph.prebuilt import ToolNode, tools_condition
from sqlmodel import Session

from app.assistant.llm import build_chat_model, invoke_agent_llm
from app.assistant.schemas import AgentState
from app.assistant.tools import ToolExecutionContext, build_assistant_tools
from app.models.user import User

IST = timezone(timedelta(hours=5, minutes=30))
MAX_TOOL_ITERATIONS = 5


def _extract_text(message: BaseMessage | None) -> str:
    if message is None:
        return ""
    content = getattr(message, "content", "")
    if isinstance(content, str):
        return content.strip()
    if isinstance(content, list):
        parts: list[str] = []
        for item in content:
            if isinstance(item, str):
                parts.append(item)
            elif isinstance(item, dict) and item.get("type") == "text":
                parts.append(str(item.get("text", "")))
        return "\n".join(p.strip() for p in parts if p and p.strip()).strip()
    return str(content).strip()


def _route_after_agent(state: AgentState) -> str:
    """Use LangGraph's built-in tools_condition, routing terminal replies to finalize."""
    result = tools_condition(state)
    if result == "tools" and int(state.get("iteration") or 0) <= MAX_TOOL_ITERATIONS:
        return "tools"
    return "finalize"


def build_assistant_graph(
    *,
    session: Session,
    current_user: User,
    language_hint: str = "auto",
    llm_model: Any | None = None,
):
    """Build and compile the role-scoped tool-calling LangGraph agent.

    Returns (compiled_graph, tool_execution_context).
    """
    ctx = ToolExecutionContext(session=session, current_user=current_user)
    tools = build_assistant_tools(ctx)
    model = llm_model if llm_model is not None else build_chat_model()
    today_ist = datetime.now(IST).date().isoformat()

    def agent_node(state: AgentState) -> AgentState:
        iteration = int(state.get("iteration") or 0)
        allow_tools = iteration < MAX_TOOL_ITERATIONS
        reply = invoke_agent_llm(
            model=model,
            tools=tools,
            messages=list(state.get("messages") or []),
            user_role=current_user.role,
            today_ist=today_ist,
            language_hint=language_hint,
            allow_tools=allow_tools,
        )
        return {
            "messages": [reply],
            "iteration": iteration + 1,
        }

    def finalize_node(state: AgentState) -> AgentState:
        messages = state.get("messages") or []
        last_msg = messages[-1] if messages else None
        text = _extract_text(last_msg)
        if not text:
            if ctx.action_proposal:
                text = str(ctx.action_proposal.get("summary") or "Please confirm the action below.")
            elif ctx.navigate_to:
                text = f"Opening {ctx.navigate_to}."
            else:
                text = "I completed the check. Let me know if you need anything else."
        return {"final_response": text}

    tool_node = ToolNode(tools)

    graph = StateGraph(AgentState)
    graph.add_node("agent", agent_node)
    graph.add_node("tools", tool_node)
    graph.add_node("finalize", finalize_node)

    graph.add_edge(START, "agent")
    graph.add_conditional_edges(
        "agent",
        _route_after_agent,
        {
            "tools": "tools",
            "finalize": "finalize",
        },
    )
    graph.add_edge("tools", "agent")
    graph.add_edge("finalize", END)

    return graph.compile(), ctx
