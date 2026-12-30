# 🏢 AI 직원 팀 (디스코드 · 텔레그램)

디스코드 서버나 텔레그램 봇에 **나만의 AI 직원들**을 출근시키는 봇입니다.
직원마다 이름·직함·프로필 사진·전용 채널이 있고, 서로의 말을 보면서 함께 일합니다. (Claude API 사용)

| 직원 | 직함 | 자리 |
|---|---|---|
| 🧭 김기획 | 기획팀장 (PM) · 리더 | #기획팀 |
| 📣 이마케터 | 마케팅 매니저 | #마케팅팀 |
| ✍️ 박카피 | 콘텐츠 에디터 / 카피라이터 | #콘텐츠팀 |
| 📊 최분석 | 데이터·리서치 분석가 | #분석팀 |
| 🛠️ 정개발 | 개발·자동화 담당 | #개발팀 |

직원 구성은 `employees.yaml`에서 마음대로 바꿀 수 있습니다.

## 이렇게 일을 시켜요

- **직원 자리에서 말하기** — `#마케팅팀`에 글을 쓰면 이마케터가 답합니다.
- **이름 부르기** — 아무 채널에서나 `이마케터, 박카피 신상품 홍보 아이디어 줘` → 두 사람이 차례로 답합니다 (뒷사람은 앞사람 답을 보고 이어 말함).
- **봇 @멘션** — 리더(김기획)가 답합니다.
- `/회의 주제:… 라운드:1~3 참석자:…` — 직원들이 차례로 의견을 내고, 리더가 **결정 사항 / 할 일 / 확인 질문**으로 정리합니다.
- `/업무지시 직원:… 내용:…` — 한 사람에게 일을 맡기면 결과물로 보고합니다.
- `/팀셋업` — `🏢 AI 팀` 카테고리와 `#전체회의` + 직원별 채널을 자동으로 만들고 직원들이 인사합니다.
- `/직원목록`, `/기억삭제`

## 설치 (약 10분)

### 1. 디스코드 봇 만들기
1. <https://discord.com/developers/applications> → **New Application**
2. 왼쪽 **Bot** 메뉴 → **Reset Token** → 토큰 복사 (남에게 보여주지 마세요)
3. 같은 화면에서 **MESSAGE CONTENT INTENT** 켜기 ✅
4. **OAuth2 → URL Generator**
   - Scopes: `bot`, `applications.commands`
   - Bot Permissions: `Send Messages`, `Read Message History`, `Manage Webhooks`, `Manage Channels`, `View Channels`
5. 생성된 URL을 열어 내 서버에 봇 초대

> `Manage Webhooks` 권한이 있어야 직원마다 다른 이름·사진으로 말합니다. 없으면 봇 이름으로 말하고 앞에 직원 이름을 붙입니다.

### 2. Claude API 키
<https://platform.claude.com> → API Keys 에서 키 발급 (사용량만큼 과금됩니다).

### 3. 실행
```bash
git clone <이 저장소>
cd 2026.09.11-
python3 -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env      # .env 를 열어 DISCORD_TOKEN, ANTHROPIC_API_KEY 입력
python bot.py
```
`직원 5명 출근 완료`가 보이면 성공입니다. 디스코드에서 `/팀셋업`을 실행해 보세요.

> 슬래시 명령이 안 보이면 `.env`에 `DISCORD_GUILD_ID`(서버 우클릭 → 서버 ID 복사, 개발자 모드 필요)를 넣고 재시작하세요.

## 📱 텔레그램 봇으로 쓰기 (@ssonatural_action_bot)

같은 직원들(`employees.yaml`)을 텔레그램에서도 부릴 수 있습니다.

### 실행
1. 텔레그램에서 **@BotFather** → `/mybots` → `ssonatural_action_bot` → **API Token** 복사
2. `.env`에 넣기
   ```
   TELEGRAM_TOKEN=123456:ABC...
   ANTHROPIC_API_KEY=...
   ```
3. `python telegram_bot.py` 실행 → 봇에게 `/myid` 를 보내 내 ID 확인
4. `.env`에 `TELEGRAM_ALLOWED_USERS=내ID` 를 넣고 재시작 (**다른 사람이 내 API 요금으로 봇을 쓰지 못하게 막기**)

### 사용법
| 이렇게 하면 | 이렇게 돼요 |
|---|---|
| 그냥 말하기 | 지금 담당 직원(기본: 김기획)이 답함 |
| `이마케터, 박카피 홍보 아이디어 줘` | 이름 부른 직원들이 차례로 답함 |
| `/talk` | 버튼으로 담당 직원 바꾸기 |
| `/meeting 1월 클래스 홍보 전략` | 전원 회의 → 팀장이 결정사항·할 일 정리 |
| `/task 박카피 신상품 소개글 3개` | 한 직원에게 업무 지시 |
| `/team`, `/forget`, `/help` | 명단 / 기억 지우기 / 도움말 |

- 텔레그램은 메시지마다 보내는 사람 이름을 바꿀 수 없어서, 답장 맨 위에 `📣 이마케터 · 마케팅 매니저`처럼 직원 이름이 붙습니다.
- **단체방**에 초대하면 직원 이름을 부르거나, 봇을 @멘션하거나, 봇 메시지에 답장할 때만 답합니다. 이름 부르기를 단체방에서 쓰려면 @BotFather → `/setprivacy` → **Disable** 로 바꿔 주세요.
- 디스코드 봇과 텔레그램 봇은 따로 실행되며, 원하는 것만 켜도 됩니다.

## 직원 바꾸기 / 추가하기 (`employees.yaml`)

```yaml
  - id: cs
    name: 한상담
    title: 고객 상담 매니저
    emoji: "💬"
    avatar: "https://…/profile.png"   # 프로필 사진 URL
    channel: 고객지원팀                # 전용 채널 이름
    aliases: [상담, CS]               # 이 단어가 들어가면 이 직원이 답함
    effort: medium                    # low(빠름) / medium / high(깊게 생각)
    prompt: |
      당신은 고객 상담 매니저입니다. 환불·문의 답변 초안을 친절하게 씁니다.
```

- 맨 위 `company:` 에 **내 사업 소개**를 꼭 적어 주세요. 모든 직원이 이 내용을 알고 일합니다.
- `aliases`가 너무 흔한 단어(예: "분석")면 일상 대화에서도 직원이 불려 나옵니다. 거슬리면 빼세요.
- 수정 후 봇을 재시작하면 반영됩니다. 새 채널은 `/팀셋업`으로 만들 수 있어요.

## 알아 둘 점
- 대화 기억은 채널별 최근 30개 메시지이며, 봇을 재시작하면 사라집니다 (`HISTORY_LIMIT`로 조절).
- 직원 한 명이 답할 때마다 Claude API를 한 번 호출합니다. `/회의`는 (참석자 수 × 라운드 + 1)번 호출합니다.
- 기본 모델은 `claude-opus-5-5`입니다. 비용을 줄이려면 `.env`에서 `CLAUDE_MODEL`을 바꾸거나 직원의 `effort`를 `low`로 낮추세요.
- 봇을 24시간 켜 두려면 PC 대신 Railway, Fly.io, 클라우드 VM 같은 서버에서 `python bot.py`를 실행하세요.
