"""디스코드 AI 직원 봇.

employees.yaml 에 적힌 직원들이 각자 이름·프로필로 디스코드에서 대화합니다.
- 직원 전용 채널(#마케팅팀 등)에서 말하면 그 직원이 답합니다.
- 어느 채널에서든 이름(예: "이마케터", "@마케터")을 부르면 그 직원이 답합니다.
- /회의 로 여러 직원이 차례로 의견을 내고, 리더가 결론을 정리합니다.
"""

from __future__ import annotations

import logging
import os

import discord
from discord import app_commands

from team import (
    LEADER_ID, REPLY_INSTRUCTION, TASK_INSTRUCTION, TEAM, Employee,
    ask, forget, meeting_turn, meeting_wrapup, remember,
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
log = logging.getLogger("ai-team.discord")

CATEGORY_NAME = os.getenv("TEAM_CATEGORY", "🏢 AI 팀")
MEETING_CHANNEL = os.getenv("MEETING_CHANNEL", "전체회의")
WEBHOOK_NAME = "AI 직원"
DISCORD_LIMIT = 2000


# ───────────────────────── 디스코드 ─────────────────────────

intents = discord.Intents.default()
intents.message_content = True  # 개발자 포털에서 MESSAGE CONTENT INTENT 를 켜야 합니다


class TeamBot(discord.Client):
    def __init__(self) -> None:
        super().__init__(intents=intents)
        self.tree = app_commands.CommandTree(self)
        self.webhooks: dict[int, discord.Webhook] = {}

    async def setup_hook(self) -> None:
        guild_id = os.getenv("DISCORD_GUILD_ID")
        if guild_id:  # 특정 서버에만 등록하면 슬래시 명령이 즉시 보입니다
            guild = discord.Object(id=int(guild_id))
            self.tree.copy_global_to(guild=guild)
            await self.tree.sync(guild=guild)
        else:
            await self.tree.sync()


bot = TeamBot()


def split_message(text: str) -> list[str]:
    chunks: list[str] = []
    while len(text) > DISCORD_LIMIT:
        cut = text.rfind("\n", 0, DISCORD_LIMIT)
        if cut <= 0:
            cut = DISCORD_LIMIT
        chunks.append(text[:cut])
        text = text[cut:].lstrip("\n")
    chunks.append(text)
    return chunks


async def get_webhook(channel: discord.TextChannel) -> discord.Webhook | None:
    if channel.id in bot.webhooks:
        return bot.webhooks[channel.id]
    try:
        hook = discord.utils.get(await channel.webhooks(), name=WEBHOOK_NAME)
        hook = hook or await channel.create_webhook(name=WEBHOOK_NAME)
    except (discord.Forbidden, discord.HTTPException):
        return None  # 웹후크 관리 권한이 없으면 봇 이름으로 대신 보냄
    bot.webhooks[channel.id] = hook
    return hook


async def speak(channel: discord.abc.Messageable, emp: Employee, text: str) -> None:
    """직원의 이름·프로필 사진으로 채널에 메시지를 보낸다."""
    target = channel.parent if isinstance(channel, discord.Thread) else channel
    hook = await get_webhook(target) if isinstance(target, discord.TextChannel) else None
    for chunk in split_message(text):
        if hook:
            kwargs = {"thread": channel} if isinstance(channel, discord.Thread) else {}
            await hook.send(chunk, username=emp.display, avatar_url=emp.avatar or None, **kwargs)
        else:
            await channel.send(f"**{emp.display}**\n{chunk}"[:DISCORD_LIMIT])
    remember(channel.id, emp.name, text)


async def reply_as(channel: discord.abc.Messageable, emp: Employee, instruction: str) -> str:
    async with channel.typing():
        text = await ask(emp, channel.id, instruction, "디스코드")
    await speak(channel, emp, text)
    return text


def channel_owner(channel: discord.abc.Messageable) -> Employee | None:
    name = getattr(channel, "name", "")
    return next((e for e in TEAM.values() if e.channel and e.channel == name), None)


@bot.event
async def on_ready() -> None:
    log.info("로그인: %s — 직원 %d명 출근 완료", bot.user, len(TEAM))


@bot.event
async def on_message(message: discord.Message) -> None:
    if message.author.bot or message.webhook_id:
        return
    text = message.content.strip()
    if not text:
        return

    remember(message.channel.id, f"대표 {message.author.display_name}", text)

    called = [e for e in TEAM.values() if e.called_in(text)]
    if not called and bot.user in message.mentions:
        called = [TEAM[LEADER_ID]]
    if not called and (owner := channel_owner(message.channel)):
        called = [owner]

    for emp in called:  # 여러 명을 부르면 순서대로 답하며, 앞사람 답을 보고 이어 말함
        await reply_as(message.channel, emp, REPLY_INSTRUCTION)


# ───────────────────────── 슬래시 명령 ─────────────────────────


def employee_choices() -> list[app_commands.Choice[str]]:
    return [app_commands.Choice(name=f"{e.name} ({e.title})", value=e.id) for e in TEAM.values()][:25]


@bot.tree.command(name="직원목록", description="AI 직원 명단을 보여 줍니다")
async def cmd_roster(interaction: discord.Interaction) -> None:
    lines = []
    for e in TEAM.values():
        ch = discord.utils.get(interaction.guild.text_channels, name=e.channel) if interaction.guild else None
        where = f" · {ch.mention}" if ch else (f" · #{e.channel}" if e.channel else "")
        lines.append(f"{e.emoji} **{e.name}** — {e.title}{where}")
    await interaction.response.send_message("## 🏢 우리 팀\n" + "\n".join(lines))


@bot.tree.command(name="팀셋업", description="AI 팀 카테고리와 직원별 채널을 만듭니다")
@app_commands.default_permissions(manage_channels=True)
@app_commands.guild_only()
async def cmd_setup(interaction: discord.Interaction) -> None:
    guild = interaction.guild
    await interaction.response.defer(thinking=True)
    category = discord.utils.get(guild.categories, name=CATEGORY_NAME) or await guild.create_category(CATEGORY_NAME)
    made = []
    wanted = [(MEETING_CHANNEL, "모든 AI 직원이 모이는 회의실 — /회의 로 회의를 여세요")]
    wanted += [(e.channel, f"{e.emoji} {e.name} ({e.title})의 자리") for e in TEAM.values() if e.channel]
    for name, topic in wanted:
        if not discord.utils.get(guild.text_channels, name=name):
            await guild.create_text_channel(name, category=category, topic=topic)
            made.append(f"#{name}")
    await interaction.followup.send(
        f"✅ 설정 완료! 새로 만든 채널: {', '.join(made) if made else '없음 (이미 다 있어요)'}"
    )
    for emp in TEAM.values():
        if ch := discord.utils.get(guild.text_channels, name=emp.channel):
            await speak(ch, emp, f"안녕하세요, {emp.title} {emp.name}입니다. 오늘부터 이 자리에서 일할게요! 🙌")


@bot.tree.command(name="업무지시", description="특정 직원에게 업무를 맡깁니다")
@app_commands.describe(직원="일을 맡을 직원", 내용="해야 할 일")
@app_commands.choices(직원=employee_choices())
async def cmd_task(interaction: discord.Interaction, 직원: app_commands.Choice[str], 내용: str) -> None:
    emp = TEAM[직원.value]
    await interaction.response.send_message(f"📋 **{emp.name}**에게 업무 지시: {내용}")
    remember(interaction.channel.id, f"대표 {interaction.user.display_name}", f"[{emp.name}에게 업무 지시] {내용}")
    await reply_as(interaction.channel, emp, TASK_INSTRUCTION)


@bot.tree.command(name="회의", description="AI 직원들이 주제를 놓고 회의합니다")
@app_commands.describe(주제="회의 안건", 라운드="한 사람당 발언 횟수 (1~3)", 참석자="쉼표로 구분한 이름 (비우면 전원)")
async def cmd_meeting(
    interaction: discord.Interaction,
    주제: str,
    라운드: app_commands.Range[int, 1, 3] = 1,
    참석자: str | None = None,
) -> None:
    leader = TEAM[LEADER_ID]
    members = [e for e in TEAM.values() if not 참석자 or e.called_in(참석자)] or list(TEAM.values())
    names = ", ".join(e.name for e in members)
    await interaction.response.send_message(f"## 🗣️ 회의 시작\n**안건:** {주제}\n**참석:** {names}")
    channel = interaction.channel
    remember(channel.id, f"대표 {interaction.user.display_name}", f"[회의 안건] {주제}")

    speakers = [e for e in members if e.id != LEADER_ID]
    for r in range(1, 라운드 + 1):
        for emp in speakers:
            await reply_as(channel, emp, meeting_turn(주제, r))
    await reply_as(channel, leader, meeting_wrapup(주제))


@bot.tree.command(name="기억삭제", description="이 채널의 대화 기억을 지웁니다")
async def cmd_forget(interaction: discord.Interaction) -> None:
    forget(interaction.channel.id)
    await interaction.response.send_message("🧹 이 채널의 대화 기억을 지웠어요. 새로 시작합니다!")


if __name__ == "__main__":
    token = os.getenv("DISCORD_TOKEN")
    if not token:
        raise SystemExit("DISCORD_TOKEN 이 없습니다. .env 파일을 확인하세요 (README 참고).")
    bot.run(token, log_handler=None)
