# 🎬 나만의 영상 편집 스킬팩

레퍼런스 영상에서 편집 기술을 뜯어 배우고, 내 영상을 **내 색깔로** 편집하기 위한 파일 모음입니다.
**Claude, ChatGPT, Gemini 어디서든** 같은 파일로 같은 결과를 냅니다.

## 구조: "두뇌"는 아무 AI나, "기준"은 파일 하나
```
skillpack/                 ← 이 폴더만 있으면 어떤 AI든 사용 가능
  00_SYSTEM.md             AI에게 줄 역할과 원칙 (지침 칸에 붙여넣기)
  01_analyze_reference.md  레퍼런스 분석 절차 + 복붙 프롬프트
  02_my_color_interview.md 내 색깔 찾기 인터뷰
  03_edit_plan.md          편집 계획 출력 형식 (CSV + SRT)
  04_script_to_motion.md   대본 → 모션그래픽 대본 형식
  my_style_profile.md      ★ 유일한 기준 파일. 계속 업데이트됨
tools/
  pipeline.sh              ★ 원본 영상 한 번에 자동 편집 (아래 3개 도구 연결)
  transcribe.py            [whisperX] 목소리를 단어 단위로 받아써서 정확한 자막
  autocut.py               [FFmpeg] 무음·"음/어" 자동 컷 + 펀치인 줌 계획
  render.py                [FFmpeg] CSV + SRT로 컷 편집·자막·음량 맞춤
  motion.py                [HyperFrames] 대본 → 자막 + 모션그래픽
  analyze.py               레퍼런스를 숫자로 분석 (컷 리듬, 색, 음량) + 캡처
  setup.sh                 처음 한 번 설치
  make_bundle.sh           스킬팩 + 분석 결과를 zip 하나로 묶기
```

## AI별 설정 (한 번만)
| AI | 어디에 넣나 | 영상 분석 |
|---|---|---|
| **ChatGPT** | 맞춤형 GPT 만들기 → 지침에 `00_SYSTEM.md`, 지식에 나머지 파일 | 짧은 영상 업로드 가능. 길면 `report.md` + 캡처 이미지 |
| **Gemini** | Gem 만들기 → 안내에 `00_SYSTEM.md`, 파일에 나머지 | **영상을 직접 보고 소리까지 이해. 레퍼런스 분석에 가장 강함** |
| **Claude** | 프로젝트 지침 + 파일, 또는 이 저장소에서 Claude Code | `analyze.py` 결과 + 캡처를 직접 봄. 렌더링까지 직접 실행 |

추천 조합: **분석은 Gemini**(영상을 통째로 봄), **편집 계획과 렌더링은 Claude Code나 아무 AI**.
어느 쪽이든 결과를 `my_style_profile.md`에 저장하면 다음 AI가 이어받습니다.

## 사용 순서
1. 레퍼런스 분석: `01_analyze_reference.md`의 프롬프트를 복붙하고 영상 첨부 → 나온 표를 `my_style_profile.md` 1번에 붙이기
2. 내 색깔: `02_my_color_interview.md` 프롬프트로 인터뷰 → 2번 칸 저장
3. 레시피: "1번과 2번을 합쳐서 3번 레시피 표를 채워줘" → 저장
4. 편집: `03_edit_plan.md` 프롬프트 + 내 원본 영상 → `edit_plan.csv`, `subtitles.srt` 받기
5. 완성:
   - 편집 앱(CapCut, Vrew, Premiere)에서 표 보고 컷 + SRT 자막 불러오기, 또는
   - `python3 tools/render.py 내영상.mp4 edit_plan.csv --srt subtitles.srt --color FFE14D`

## 영상 자동 편집 3종 세트
처음 한 번: `bash tools/setup.sh` (FFmpeg, Node.js 22 이상, Python 3 필요)

| 도구 | 하는 일 | 명령 |
|---|---|---|
| **whisperX** | 목소리를 0.01초 단위 단어로 받아씀. 대본이 있으면 대본 글자를 목소리에 정렬해서 오타 0 | `python3 tools/transcribe.py 영상.mp4 --script 대본.txt` |
| **FFmpeg** | 무음·군더더기 말 자동 컷, 펀치인 줌, 자막 입히기, 음량 -14 LUFS | `python3 tools/autocut.py 영상.mp4 --words words.json` → `python3 tools/render.py ...` |
| **HyperFrames** | 대본을 읽고 단어별 등장 자막, 제목 카드, 숫자 강조, 목록 모션 | `python3 tools/motion.py 대본.txt --render` |

한 번에: `bash tools/pipeline.sh my_videos/영상.mp4 대본.txt FFE14D`
→ `output/영상_motion.mp4` (대본 없으면 `output/영상_final.mp4`)

자막 정확도 올리는 요령
1. 대본이 있으면 꼭 `--script`로 주기 (받아쓰기 대신 대본 글자를 그대로 씀)
2. 대본이 없으면 `--hint "브랜드명, 사람 이름"`으로 자주 틀리는 단어 알려주기
3. 결과 `words.json`이나 `.srt`를 AI에게 보여주고 오타만 고치게 한 뒤 `--import`로 다시 읽기

## 꼭 지킬 것
- **기준 파일은 하나**: 여러 AI에서 따로 업데이트하면 내용이 갈라집니다. 항상 최신 `my_style_profile.md`를 올리고, 받은 결과로 덮어쓰세요.
- 레퍼런스의 원리와 리듬만 가져오고, 남의 장면·음악·멘트는 결과물에 넣지 않습니다.
- 필요한 프로그램(직접 렌더링할 때만): Python 3, FFmpeg, Node.js 22 이상
- 기본 폰트 Pretendard는 무료(OFL)로 상업용 사용 가능. 내 폰트는 `--font-file`
