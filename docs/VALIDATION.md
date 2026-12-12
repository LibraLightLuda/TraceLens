# 판별 성능과 실행 검증

2026-12-12에 Windows 환경에서 실행했다. 품질 보증이나 실사용자 모집 실험이 아니다. 결과 원자료는 [metrics.json](metrics.json)이다. 운영 임계값은 보수적인 표시 규칙으로 선택했다. 확률 보정이나 제3자 성능 인증은 하지 않았다.

## 이미지

[GPTTrace 이미지 자료](https://huggingface.co/datasets/nakas/gpttrace-img-v2)에서 아래 6개 샤드의 앞 16장씩을 읽었다. 순서 편향이 있고 실제 생성 과정과 라벨은 제공자에 의존한다. Smaug가 이 자료와 독립적으로 학습됐는지는 확인하지 못했다. Python ONNX Runtime 1.31.1 CPU에서 중앙 528px 크롭을 사용했다. 모델 점수 0.9 이상을 강함, 0.1 이하를 약함으로 구분했고 중간은 유보했다.

| 원본 라벨 | 수 | 강함 | 중간 | 약함 |
|---|---:|---:|---:|---:|
| DailyBench 사진 dbreal | 16 | 1 | 1 | 14 |
| 공개 원본 alieditreal | 16 | 0 | 0 | 16 |
| Stable Diffusion 1.x ddb | 16 | 16 | 0 | 0 |
| Wan, Z-Image, Qwen 계열 alit2i | 16 | 11 | 2 | 3 |
| 원본 일부 편집 aliedit | 16 | 1 | 1 | 14 |
| FLUX.2-klein 편집 dailyedit | 16 | 0 | 2 | 14 |

원본 32장 중 1장에 강한 신호가 나왔다. 완전 생성은 27/32, 편집은 1/32였다. 부분 편집 판별에는 심각한 누락이 있다. 약한 신호는 사람이 만들었다는 결론으로 연결하지 않는다. 여기서 측정한 것은 시각 모델이다. 서명 및 외부 엔진과 결합한 전체 판정 정확도가 아니다.

Chrome의 WebAssembly 경로에서도 ddb 첫 이미지를 실제로 추론했다. 원본 점수 0.999878, 화면의 해당 요소 캡처 PNG 0.999784, 브라우저 Canvas에서 320×480으로 리사이즈하고 JPEG 품질 0.65로 인코딩한 결과 0.063865였다. 단일 사례이며 브라우저, 보간법 및 캡처 크기에 따라 달라진다. 96장 전부를 브라우저에서 추론한 것은 아니다.

## 텍스트

영어는 nakas/gpttrace-text-train의 permissive 구획에서 9개 출처를 골라 공백 기준 85단어 이상을 최대 3,600자로 제한했다. 출처별 두 라벨을 균형 표집하고 중복 문자열을 제거했다. 19,938개로 GradientBoostingClassifier 100개 트리, 깊이 3을 학습하고 4,986개를 분리했다. 학습용과 평가용 저자·주제·원문과 재작성 쌍의 중복 가능성은 남아 있다. 학습과 같은 출처의 분리 표본에서 얻은 모델 단독 ROC AUC는 0.9835였다. 이 수치는 실제 서비스 정확도가 아니다.

| 서비스 입력 경로 | 문서 | 강한 신호 | 한 문장 이상 강조 |
|---|---:|---:|---:|
| 영어 사람 | 2,493 | 6 | 36 |
| 영어 AI 라벨 | 2,493 | 1,577 | 915 |
| HAT-Bench 인간 원문 v0 | 45 | 0 | 3 |
| Qwen3-8B 누적 편집 v4 | 45 | 0 | 3 |
| Qwen3-8B 누적 편집 v8 | 45 | 7 | 9 |

분리 자료에서 사람 글 강한 신호는 0.24%, AI 라벨 강한 신호는 63.26%였다. 모델만 평가하면 각각 6건, 1,579건이다. 앱의 언어·문장 수 검사가 추가되면 사람 101건과 AI 10건이 영어 모델을 통과하지 못한다. AI 라벨의 강한 신호는 Qwen3-14B 238/517, Qwen3-8B 56/132, Qwen2.5-7B 203/377, gpt-oss-20b 689/765, Phi-4-mini 391/702였다. 모델명은 평가 정답에서 가져왔으며 앱이 글에서 모델명을 역추적한 것이 아니다.

HAT-Bench는 essays_qwen3-8b의 test 부분에서 동일한 45개 글의 버전 3개를 비교했다. 편집 단계는 일정한 AI 비율을 뜻하지 않는다. 문장 강조 수치는 글당 한 구간 이상이 있는지의 집계로 문장 단위 정답률을 의미하지 않는다. 영어도 혼합 편집의 상당 부분을 놓쳤다.

한국어 ko-human-ai의 text_human, text_ai 쌍은 분류기 학습에 사용하지 않았다. 초기 350쌍과 겹치지 않게 추가 1,000쌍을 뽑았다. 규칙상 문체 유사 표시가 나온 것은 추가 표본에서 사람 0/1,000, AI 34/1,000이었다. 검토용 문장 강조는 사람 24/1,000, AI 217/1,000이었다. **한국어 규칙은 단독 판별용으로 부족하다.** 0건은 오탐 가능성이 없다는 뜻이 아니다. 미상 생성기, 제한된 장르, 유사 주제, 언어 추정 오류를 고려한다. 한국어에서는 AI 문체 유사성만 제시하고 기계 작성으로 확정하지 않는다.

metrics.json의 summary 배열은 전체, 적용 건너뜀 항목 보유, 강한 신호 또는 한국어 유사 규칙, 강조 보유, 첫 엔진 약함 순이다. 한국어의 건너뜀에는 영어 엔진 생략이 포함된다. counts는 전체, 강함, 약함 순이다. test, ko, hold, hat 접두어는 각각 영어 분리, 한국어 초기, 한국어 추가, HAT 버전이다. 마지막 숫자 0은 사람, 1은 생성·편집 라벨이다.

## 기능 검증

- TypeScript 검사와 Vite 운영 빌드, Node 테스트 16개를 통과했다. 입력 위조와 크기, 근거 충돌, 작성자 단정 방지, 공유 원문 제외, 외부 네 곳의 응답 매핑, 서버 접근 코드, 동의, 사용량 제한과 중복 병합을 검증했다. 외부 응답과 비용 한도 테스트는 모의 데이터다.
- 설치된 Windows Chrome을 Playwright로 실행했다. 데스크톱과 390×844 모바일 뷰포트에서 화면과 가로 넘침을 검사했다. 가이드, 테마, 텍스트 파일, 브라우저 클립보드, 이미지 선택, 합성 paste/drop 이벤트, 실제 공개 HTTPS 주소의 CORS 읽기, 잘못된 파일 및 HTTP 거절, 보고서 다운로드, 공유 버튼, 새 분석을 확인했다. 외부 전송 없는 경로에서 POST가 발생하지 않았다.
- [CAI 서명 시험 파일](https://github.com/contentauth/c2pa-rs/blob/main/sdk/tests/fixtures/C.jpg)의 유효하지만 신뢰되지 않은 서명과 바이트 변경본의 검증 실패를 확인했다. 신뢰된 사업자 서명과 실서비스 워터마크 양성 표본은 별도 검증이 필요하다.
- 물리 스마트폰, Safari·Firefox, 모바일 메모리 부족 상황, 공유 수신자 전달, OS 인쇄, 각 업체의 실제 유료 응답, Docker 실행과 공개 트래픽 부하 시험은 미검증이다. OpenAI 상용 ChatGPT, Gemini, Claude, Grok, Llama, DeepSeek, Midjourney, Firefly 등 목록 전체에 대한 표본 검증이나 지원 보장은 없다.

## 재현

Node 24와 Python 3.13에서 프로젝트 루트 기준으로 실행한다. 데이터 재현은 선택 사항이며 외부 자료 약 수백 MB를 받는다. 해당 자료의 이용 조건을 먼저 확인한다. 서비스 실행에는 Python과 .lab 폴더가 필요하지 않다.

```powershell
python -m venv .lab/venv
.lab/venv/Scripts/python -m pip install pyarrow==26.0.1 scikit-learn==1.10.0 onnxruntime==1.31.1 numpy pillow
.lab/venv/Scripts/python scripts/data.py
.lab/venv/Scripts/python scripts/prepare.py
.lab/venv/Scripts/python scripts/vision.py
npx tsx scripts/metrics.ts
npm test
# 다른 터미널의 npm start 실행 후
$env:CORS='1'
npm run e2e
```

재학습 시 npx tsx scripts/features.ts 다음에 .lab/venv/Scripts/python scripts/train.py를 실행한다. src/english.json이 갱신되므로 학습과 평가는 별도 복사본에서 반복하는 편이 좋다. 자료 버전은 scripts/data.py에 고정했다. C.jpg만 upstream main을 참조한다. 브라우저 테스트에서 .lab/C.jpg가 없으면 실제 자료 단계는 생략한다. FAST=1은 무거운 ONNX 세 번을 생략한다.

