"""AI 직원 팀 공통 모듈 — 디스코드 봇(bot.py)과 텔레그램 봇(telegram_bot.py)이 함께 씁니다.

직원 명부(employees.yaml), 대화 기록, Claude 호출을 담당합니다.
"""

from __future__ import annotations

import logging
import os
from collections import defaultdict, deque
from dataclasses import dataclass, field
from pathlib import Path

import anthropic
import yaml
from dotenv import load_dotenv

load_dotenv()
log = logging.getLogger("ai-team")

MODEL = os.getenv("CLAUDE_MODEL", "claude-opus-5-5")
HISTORY_LIMIT = int(os.getenv("HISTORY_LIMIT", "30"))  # 대화방별로 기억할 최근 메시지 수


# ───────────────────────── 직원 명부 ─────────────────────────


@dataclass
class Employee:
    id: str
    name: str
    title: str
    prompt: str
    emoji: str = ""
    avatar: str = ""
    channel: str = ""
    aliases: list[str] = field(default_factory=list)
    effort: str = "medium"

    @property
    def display(self) -> str:
        return f"{self.emoji} {self.name} | {self.title}".strip()

    def called_in(self, text: str) -> bool:
        return any(word and word in text for word in [self.name, *self.aliases])


def load_team(path: str = "employees.yaml") -> tuple[str, str, dict[str, Employee]]:
    data = yaml.safe_load(Path(path).read_text(encoding="utf-8"))
    team = {e["id"]: Employee(**e) for e in data["employees"]}
    leader = data.get("leader") or next(iter(team))
    return data.get("company", ""), leader, team


COMPANY, LEADER_ID, TEAM = load_team(os.getenv("EMPLOYEES_FILE", "employees.yaml"))


def find_employee(text: str) -> Employee | None:
    return next((e for e in TEAM.values() if e.called_in(text)), None)


def system_prompt(emp: Employee, platform: str = "디스코드") -> str:
    roster = "\n".join(f"- {e.name} ({e.title})" for e in TEAM.values())
    return (
        f"당신은 '{emp.name}', 직함은 '{emp.title}'입니다. {platform}에서 대표와 동료 AI 직원들과 함께 일합니다.\n\n"
        f"## 회사 정보\n{COMPANY}\n\n"
        f"## 팀원\n{roster}\n\n"
        f"## 나의 역할\n{emp.prompt}\n\n"
        "## 대화 규칙\n"
        "- 한국어로, 동료에게 말하듯 자연스럽고 간결하게 답합니다.\n"
        "- 이름표('[이름]:')를 붙이지 말고 본문만 씁니다.\n"
        "- 내 전문 분야가 아닌 일은 맞는 동료 이름을 언급해 넘깁니다.\n"
        "- 다른 직원의 말을 반복하지 말고, 내 관점에서 새로 보탤 것만 말합니다.\n"
        "- 확인하지 않은 사실이나 수치를 지어내지 않습니다."
    )


# ───────────────────────── 대화 기록 ─────────────────────────

# 대화방(채널·채팅) id → 최근 메시지 [(말한 사람, 내용)]
history: dict[int, deque[tuple[str, str]]] = defaultdict(lambda: deque(maxlen=HISTORY_LIMIT))


def remember(chat_id: int, who: str, text: str) -> None:
    history[chat_id].append((who, text))


def forget(chat_id: int) -> None:
    history.pop(chat_id, None)


def transcript(chat_id: int) -> str:
    lines = [f"[{who}] {text}" for who, text in history[chat_id]]
    return "\n".join(lines) if lines else "(아직 대화 없음)"


# ───────────────────────── Claude 호출 ─────────────────────────

_claude: anthropic.AsyncAnthropic | None = None


def claude() -> anthropic.AsyncAnthropic:
    global _claude
    if _claude is None:
        _claude = anthropic.AsyncAnthropic()
    return _claude


async def ask(emp: Employee, chat_id: int, instruction: str, platform: str = "디스코드") -> str:
    """직원 한 명에게 지금까지의 대화를 보여 주고 다음 발언을 받아 온다."""
    content = f"## 최근 대화\n{transcript(chat_id)}\n\n## 지금 할 일\n{instruction}"
    try:
        resp = await claude().beta.messages.create(
            model=MODEL,
            max_tokens=16000,
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",  # 안전 필터로 거절되면 서버가 다른 모델로 자동 재시도
            output_config={"effort": emp.effort},
            system=[{"type": "text", "text": system_prompt(emp, platform), "cache_control": {"type": "ephemeral"}}],
            messages=[{"role": "user", "content": content}],
        )
    except anthropic.RateLimitError:
        return "⏳ 지금 요청이 너무 많아요. 잠시 후 다시 불러 주세요."
    except anthropic.AuthenticationError:
        return "🔑 Claude API 키가 올바르지 않습니다. `.env`의 ANTHROPIC_API_KEY를 확인해 주세요."
    except anthropic.APIStatusError as e:
        log.exception("Claude API error")
        return f"⚠️ Claude API 오류 ({e.status_code})"
    except anthropic.APIConnectionError:
        return "🌐 Claude API에 연결하지 못했습니다."

    if resp.stop_reason == "refusal":
        return "🙅 이 요청은 도와드리기 어렵습니다."
    text = "".join(b.text for b in resp.content if b.type == "text").strip()
    return text or "(할 말이 없습니다)"


def meeting_turn(topic: str, round_no: int) -> str:
    return (
        f"회의 {round_no}라운드입니다. 안건 '{topic}'에 대해 당신의 전문 분야 관점에서 의견을 3~6문장으로 말하세요. "
        "앞사람 의견에 동의·반박·보완할 점이 있으면 이름을 불러 짚어 주세요."
    )


def meeting_wrapup(topic: str) -> str:
    return (
        f"회의 진행자로서 안건 '{topic}'의 회의를 마무리하세요. 다음 형식으로 정리합니다:\n"
        "**결정 사항** / **할 일(담당자·기한)** / **대표에게 확인할 질문**"
    )


TASK_INSTRUCTION = "대표가 맡긴 업무를 지금 수행하고, 바로 쓸 수 있는 결과물로 보고하세요."
REPLY_INSTRUCTION = "대표의 마지막 메시지에 답하세요."
