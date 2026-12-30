"""텔레그램 AI 직원 봇.

employees.yaml 의 직원들을 텔레그램 봇 하나로 부립니다.
- 1:1 채팅: 그냥 말하면 '지금 담당 직원'이 답합니다 (/talk 로 바꾸기, 기본은 리더).
- 메시지에 직원 이름(예: "이마케터", "마케터")을 넣으면 그 직원이 답합니다. 여러 명이면 차례로.
- /meeting 주제 → 직원들이 차례로 의견, 리더가 결론 정리.
- /task 이름 내용 → 한 직원에게 업무 지시.
"""

from __future__ import annotations

import asyncio
import logging
import os

from telegram import BotCommand, InlineKeyboardButton, InlineKeyboardMarkup, Update
from telegram.constants import ChatAction, ChatType
from telegram.ext import (
    Application, CallbackQueryHandler, CommandHandler, ContextTypes, MessageHandler, filters,
)

from team import (
    LEADER_ID, REPLY_INSTRUCTION, TASK_INSTRUCTION, TEAM, Employee,
    ask, find_employee, forget, meeting_turn, meeting_wrapup, remember,
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logging.getLogger("httpx").setLevel(logging.WARNING)
log = logging.getLogger("ai-team.telegram")

TELEGRAM_LIMIT = 4096
# 이 봇을 쓸 수 있는 텔레그램 사용자 id (쉼표 구분). 비우면 누구나 쓸 수 있어 API 요금이 나갈 수 있습니다.
ALLOWED = {int(x) for x in os.getenv("TELEGRAM_ALLOWED_USERS", "").replace(" ", "").split(",") if x}

# 채팅방 id → 지금 담당 직원 id
current: dict[int, str] = {}


# ───────────────────────── 도우미 ─────────────────────────


def allowed(update: Update) -> bool:
    user = update.effective_user
    return not ALLOWED or (user is not None and user.id in ALLOWED)


def boss_name(update: Update) -> str:
    user = update.effective_user
    return f"대표 {user.first_name}" if user else "대표"


def split_message(text: str, limit: int = TELEGRAM_LIMIT) -> list[str]:
    chunks: list[str] = []
    while len(text) > limit:
        cut = text.rfind("\n", 0, limit)
        if cut <= 0:
            cut = limit
        chunks.append(text[:cut])
        text = text[cut:].lstrip("\n")
    chunks.append(text)
    return chunks


async def keep_typing(context: ContextTypes.DEFAULT_TYPE, chat_id: int) -> None:
    """답을 만드는 동안 '입력 중...' 표시를 계속 띄운다 (텔레그램은 5초마다 꺼짐)."""
    while True:
        await context.bot.send_chat_action(chat_id, ChatAction.TYPING)
        await asyncio.sleep(4)


async def reply_as(update: Update, context: ContextTypes.DEFAULT_TYPE, emp: Employee, instruction: str) -> str:
    chat_id = update.effective_chat.id
    typing = asyncio.create_task(keep_typing(context, chat_id))
    try:
        text = await ask(emp, chat_id, instruction, "텔레그램")
    finally:
        typing.cancel()
    header = f"{emp.emoji} {emp.name} · {emp.title}\n\n"
    for chunk in split_message(header + text):
        await context.bot.send_message(chat_id, chunk)
    remember(chat_id, emp.name, text)
    return text


def employee_keyboard(action: str) -> InlineKeyboardMarkup:
    buttons = [InlineKeyboardButton(f"{e.emoji} {e.name}", callback_data=f"{action}:{e.id}") for e in TEAM.values()]
    return InlineKeyboardMarkup([buttons[i:i + 2] for i in range(0, len(buttons), 2)])


def roster_text(chat_id: int) -> str:
    now = current.get(chat_id, LEADER_ID)
    lines = [
        f"{e.emoji} {e.name} — {e.title}" + ("  ◀ 지금 담당" if e.id == now else "")
        for e in TEAM.values()
    ]
    return "🏢 우리 팀\n\n" + "\n".join(lines)


HELP = (
    "🏢 AI 직원 팀 사용법\n\n"
    "• 그냥 말하기 → 지금 담당 직원이 답해요\n"
    "• 이름 부르기 → \"이마케터, 박카피 홍보 아이디어 줘\" 처럼 여러 명도 OK\n"
    "• /talk → 담당 직원 바꾸기\n"
    "• /meeting 주제 → 전원 회의 + 팀장이 결론 정리\n"
    "• /task 이름 내용 → 업무 지시 (예: /task 박카피 신상품 소개글 3개)\n"
    "• /team → 직원 명단\n"
    "• /forget → 대화 기억 지우기\n"
    "• /myid → 내 텔레그램 ID 확인"
)


# ───────────────────────── 명령어 ─────────────────────────


async def cmd_start(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    if not allowed(update):
        await update.message.reply_text(f"⛔ 등록된 사용자만 쓸 수 있어요. 내 ID: {update.effective_user.id}")
        return
    await update.message.reply_text("안녕하세요, 대표님! AI 직원들이 출근했습니다 🙌\n\n" + roster_text(update.effective_chat.id))
    await update.message.reply_text(HELP)


async def cmd_help(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    await update.message.reply_text(HELP)


async def cmd_myid(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    await update.message.reply_text(f"내 텔레그램 ID: {update.effective_user.id}")


async def cmd_team(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    await update.message.reply_text(roster_text(update.effective_chat.id))


async def cmd_talk(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    if not allowed(update):
        return
    if context.args and (emp := find_employee(" ".join(context.args))):
        current[update.effective_chat.id] = emp.id
        await update.message.reply_text(f"이제 {emp.emoji} {emp.name}({emp.title})이(가) 담당합니다.")
        return
    await update.message.reply_text("누구와 이야기할까요?", reply_markup=employee_keyboard("talk"))


async def on_button(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    query = update.callback_query
    await query.answer()
    if not allowed(update):
        return
    action, _, emp_id = (query.data or "").partition(":")
    if action == "talk" and emp_id in TEAM:
        emp = TEAM[emp_id]
        current[update.effective_chat.id] = emp.id
        await query.edit_message_text(f"이제 {emp.emoji} {emp.name}({emp.title})이(가) 담당합니다. 말씀하세요!")


async def cmd_task(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    if not allowed(update):
        return
    text = " ".join(context.args)
    emp = find_employee(text)
    if not emp or len(context.args) < 2:
        await update.message.reply_text("사용법: /task 이름 할일\n예) /task 박카피 신상품 소개글 3개 써줘")
        return
    remember(update.effective_chat.id, boss_name(update), f"[{emp.name}에게 업무 지시] {text}")
    await update.message.reply_text(f"📋 {emp.name}에게 업무를 맡겼어요.")
    await reply_as(update, context, emp, TASK_INSTRUCTION)


async def cmd_meeting(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    if not allowed(update):
        return
    topic = " ".join(context.args).strip()
    if not topic:
        await update.message.reply_text("사용법: /meeting 회의 주제\n예) /meeting 1월 신규 클래스 홍보 전략")
        return
    chat_id = update.effective_chat.id
    leader = TEAM[LEADER_ID]
    await update.message.reply_text(f"🗣️ 회의 시작\n안건: {topic}\n참석: " + ", ".join(e.name for e in TEAM.values()))
    remember(chat_id, boss_name(update), f"[회의 안건] {topic}")
    for emp in TEAM.values():
        if emp.id != LEADER_ID:
            await reply_as(update, context, emp, meeting_turn(topic, 1))
    await reply_as(update, context, leader, meeting_wrapup(topic))


async def cmd_forget(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    forget(update.effective_chat.id)
    await update.message.reply_text("🧹 이 대화방의 기억을 지웠어요. 새로 시작합니다!")


# ───────────────────────── 일반 메시지 ─────────────────────────


async def on_text(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    message = update.effective_message
    if not message or not message.text or not allowed(update):
        return
    chat = update.effective_chat
    text = message.text.strip()

    called = [e for e in TEAM.values() if e.called_in(text)]
    if chat.type != ChatType.PRIVATE:
        # 단체방에서는 이름을 부르거나, 봇을 @멘션하거나, 봇 메시지에 답장할 때만 반응
        mentioned = f"@{context.bot.username}" in text
        replied = message.reply_to_message and message.reply_to_message.from_user.id == context.bot.id
        if not (called or mentioned or replied):
            remember(chat.id, boss_name(update), text)  # 맥락으로만 기억
            return

    remember(chat.id, boss_name(update), text)
    if not called:
        called = [TEAM[current.get(chat.id, LEADER_ID)]]
    for emp in called:  # 여러 명이면 차례로, 뒷사람은 앞사람 답을 보고 이어 말함
        await reply_as(update, context, emp, REPLY_INSTRUCTION)


async def post_init(app: Application) -> None:
    await app.bot.set_my_commands([
        BotCommand("talk", "담당 직원 바꾸기"),
        BotCommand("meeting", "전원 회의 열기"),
        BotCommand("task", "직원에게 업무 지시"),
        BotCommand("team", "직원 명단"),
        BotCommand("forget", "대화 기억 지우기"),
        BotCommand("help", "사용법"),
        BotCommand("myid", "내 텔레그램 ID"),
    ])
    me = await app.bot.get_me()
    log.info("로그인: @%s — 직원 %d명 출근 완료", me.username, len(TEAM))
    if not ALLOWED:
        log.warning("TELEGRAM_ALLOWED_USERS 가 비어 있어 누구나 봇을 쓸 수 있습니다 (API 요금 주의).")


def main() -> None:
    token = os.getenv("TELEGRAM_TOKEN")
    if not token:
        raise SystemExit("TELEGRAM_TOKEN 이 없습니다. .env 파일을 확인하세요 (README 참고).")
    app = Application.builder().token(token).post_init(post_init).concurrent_updates(True).build()
    app.add_handler(CommandHandler("start", cmd_start))
    app.add_handler(CommandHandler("help", cmd_help))
    app.add_handler(CommandHandler("myid", cmd_myid))
    app.add_handler(CommandHandler("team", cmd_team))
    app.add_handler(CommandHandler("talk", cmd_talk))
    app.add_handler(CommandHandler("task", cmd_task))
    app.add_handler(CommandHandler("meeting", cmd_meeting))
    app.add_handler(CommandHandler("forget", cmd_forget))
    app.add_handler(CallbackQueryHandler(on_button))
    app.add_handler(MessageHandler(filters.TEXT & ~filters.COMMAND, on_text))
    app.run_polling(allowed_updates=Update.ALL_TYPES)


if __name__ == "__main__":
    main()
