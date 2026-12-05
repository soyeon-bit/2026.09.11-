# 영상 편집 스킬 학습 워크플로

이 저장소는 "레퍼런스 영상의 편집 스킬을 전부 뜯어 학습 → 내 영상을 내 색깔로 편집"하기 위한 작업 공간이다.

## 폴더
- `references/` 레퍼런스 영상 (잘 된 남의 영상)
- `my_videos/` 사용자 원본 영상
- `analysis/` 분석 결과 (tools/analyze.py 생성)
- `output/` 편집 완성본
- `skillpack/` 모델 공통 스킬팩 (GPT, Gemini에서도 똑같이 씀). `00_SYSTEM.md`의 원칙과 01~03 절차 파일의 출력 형식을 그대로 따른다
- `skillpack/my_style_profile.md` 유일한 기준 파일: 학습한 스킬 + 사용자 색깔 + 최종 레시피 (항상 최신 유지)

## 레퍼런스가 들어오면
1. 영상마다 `python3 tools/analyze.py references/<파일>` 실행
2. `analysis/<이름>/contact_sheet.jpg`와 `frames/*.jpg`를 Read로 직접 보고 자막 스타일, 줌, 전환, B롤, 레이아웃을 파악
3. 수치(컷 리듬, 색, 라우드니스) + 시각 관찰을 my_style_profile.md 1번 표에 기록. 여러 영상의 공통점 = 핵심 스킬
4. 2번 "내 색깔"이 비어 있으면 사용자에게 물어본다

## 도구 (README 참고)
- whisperX `tools/transcribe.py` → `analysis/<이름>/words.json` (단어 시간). 대본이 있으면 반드시 `--script`
- FFmpeg `tools/autocut.py`(무음·군더더기 컷 계획) → `tools/render.py`(컷·줌·자막·음량)
- HyperFrames `tools/motion.py` (대본 → 자막+모션, `skillpack/04_script_to_motion.md` 형식). 생성 후 `output/motion_<이름>/`에서 `npx hyperframes lint .`로 오류 0 확인하고, 렌더 결과 프레임을 직접 보고 확인
- 한 번에: `bash tools/pipeline.sh 영상 [대본] [강조색]`. 색·자막 설정은 my_style_profile.md 레시피 값을 쓴다
- 이 클라우드 환경에서는 huggingface.co가 막혀 있으면 whisperX 모델을 못 받는다. 그 경우 사용자에게 네트워크 허용을 요청한다

## 사용자 영상 편집 시
- my_style_profile.md 3번 레시피를 따르되 레퍼런스를 그대로 복제하지 않는다 (같은 폰트·같은 멘트·같은 구성 X). 리듬과 원리만 가져오고, 표현은 사용자 색깔로.
- `skillpack/03_edit_plan.md` 형식으로 edit_plan.csv + subtitles.srt를 만든 뒤 `python3 tools/render.py`로 렌더링 → `output/`
- 다른 AI가 만든 edit_plan.csv / srt를 받아도 같은 방식으로 렌더링한다
- 스킬팩을 다른 AI로 옮길 때는 `tools/make_bundle.sh`로 zip을 만든다
- 남의 영상 장면·음악을 결과물에 넣지 않는다.
