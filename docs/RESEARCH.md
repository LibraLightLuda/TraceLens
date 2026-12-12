# 판별 기술 선정 및 이용 조건

조사 기준일은 2026-12-12이다. 금액은 USD이고, 공개 문서에 명시된 범위만 기재했다. 라이선스, 처리 지역, 요금, 사용자 수, 재판매 및 결과 표시 권한은 계약과 계정에 따라 달라질 수 있다. API 호출 권한이 해당 API를 그대로 재판매할 권한을 의미하지 않는다. 아래의 미확인은 무료나 무제한을 의미하지 않는다.

## 구현한 검사 경로

| 기술과 근거 | 검사 대상과 신뢰 해석 | 접근 방식, 과금·한도와 이용 조건 |
|---|---|---|
| [CAI c2pa-js](https://github.com/contentauth/c2pa-js) · [Web SDK](https://contentauth.github.io/c2pa-js/web/) · [C2PA 목록](https://github.com/c2pa-org/conformance-public/tree/main/trust-list) | 이미지의 내장 활성 명세, 전자서명, 파일 바인딩, 서명자 신뢰와 [IPTC 생성 유형](https://cv.iptc.org/newscodes/digitalsourcetype)을 검사한다. 서명은 선언의 출처를 확인하며 장면의 진실성을 보증하지 않는다. | 설치된 c2pa-web 0.17.3은 MIT. 오픈소스 고지 유지. 자체 호스팅으로 요청 과금 없음. C2PA 인증 서비스로 등록되었다는 뜻은 아니다. 외부 명세, 온라인 폐기 확인, 전체 이력 재구성은 제외했다. |
| [OpenAI Content Provenance](https://developers.openai.com/api/docs/guides/content-provenance) · [서비스 계약](https://openai.com/policies/services-agreement/) | OpenAI가 지원하는 C2PA와 SynthID. 이미지 외에 오디오와 PDF도 지원하나 여기서는 이미지만 전송한다. 텍스트는 승인 기관 대상 별도 신청이다. 검출 시 모델 정보가 있으면 표시한다. 다른 기업의 생성 여부를 일괄 판별하지 않는다. | Bearer 키와 multipart file, 파일당 50MiB. 기본 속도 제한이 엄격하고 증량은 신청한다. 404 접근 불가, 429 제한. 공개 고정 단가와 RPM은 확인하지 못했다. 기본 이미지·오디오 요청은 ZDR 대상 자격이 있으나 실제 적용은 조직 설정에 따르며 증량 시 제외된다. |
| [Google Verify AI REST](https://docs.cloud.google.com/gemini/platform/models/safety/verify-ai?hl=en) · [출시 공지](https://blog.google/innovation-and-ai/technology/ai/new-updates-to-synthid-detector/) · [약관](https://cloud.google.com/terms/service-terms/) | JPEG, PNG, WebP에 대한 광범위한 통계 등급 5단계와 C2PA를 반환한다. HIGH와 VERY_HIGH를 추정 신호로 취급한다. 등급을 특정 회사의 워터마크나 모델명으로 해석하지 않는다. | Google Cloud 프로젝트와 OAuth, global 엔드포인트, 인라인 원본 20MiB, 기본 분당 600회/프로젝트. 공식 안내는 메모리 처리 및 미보관을 명시한다. 단가는 Cloud Billing SKU 확인이 필요하다. 상용 클라우드 계약 및 사용 정책이 적용된다. |
| [GPTZero API](https://docs.gptzero.me/api-reference/) · [해석](https://docs.gptzero.me/quickstart/) · [요금](https://gptzero.me/pricing) | 문서·문단·문장 단위 텍스트 분류. 현재 어댑터는 문서의 human, ai, mixed와 신뢰 등급만 사용한다. 일부 언어 성능을 한국어에 대입하지 않는다. | API 플랜의 x-api-key로 호출한다. 요청당 150,000자, 시간 및 단어 한도는 플랜별로 다르다. API용 계약과 초과 요금은 계정별 확인이 필요하다. 개인 웹 요금과 구분한다. |
| [Copyleaks 인증](https://docs.copyleaks.com/using-the-apis/authentication/) · [검사](https://docs.copyleaks.com/reference/actions/writer-detector/check/) · [응답](https://docs.copyleaks.com/reference/data-types/ai-detector/ai-text-detector-response/) · [언어](https://docs.copyleaks.com/reference/actions/miscellaneous/ai-detection-supported-languages/) | 한국어·영어 포함 다국어 문서의 구간별 1/2 분류와 위치를 사용한다. 사라질 수 있는 probability 필드에 의존하지 않는다. 별도 AI 이미지 검사 상품은 미연결이다. | 이메일과 키를 48시간 토큰으로 교환한다. 255~100,000자, [기본 한도](https://docs.copyleaks.com/using-the-apis/rate-limits) 계정 전체 분당 600회 및 별도 엔드포인트 제한. 이미지 15분당 900회. [웹 요금](https://copyleaks.com/pricing)의 1크레딧은 250단어 또는 이미지 1장이고 API는 별도 견적. [약관](https://copyleaks.com/termsofuse)에 따라 시스템 통합 및 재허용 범위를 확인해야 한다. |

외부 4종은 실제 HTTP 요청 코드와 방어적 응답 변환을 구현했다. 인증된 실서비스의 가용성, 청구, 판별 성능을 검증하지 않았다. 공통 비교용 정답 데이터와 동일 임계값에서 측정한 업체별 정확도가 없어 업체 광고 수치를 섞어 가중치를 정하지 않았다.

## 비교 및 보류한 기술

| 기술 | 지원 범위와 선택 이유 | 비용·접근·상업 이용 검토 |
|---|---|---|
| [Google SynthID Detector](https://blog.google/innovation-and-ai/technology/ai/new-updates-to-synthid-detector/) · [Gemini 검증](https://support.google.com/gemini/answer/16722517?hl=en) | 참여 사업자의 비가시 표시와 C2PA를 확인하는 사용자 도구다. 이미지·영상·오디오가 대상이다. 범용 분류기 결과로 동일한 표식을 검출했다고 말할 수 없다. | 포털 자동화나 웹 화면 수집은 하지 않는다. 일반 플랫폼용 동일 기능의 독립 범용 워터마크 API 단가와 한도는 확인하지 못했다. 공개된 Verify AI와 OpenAI 공식 경로를 분리했다. |
| [DeepMind SynthID Text](https://github.com/google-deepmind/synthid-text) | 생성할 때 설정한 키와 방식에 대응하는 텍스트 워터마크 연구 구현이다. 임의의 서비스가 만든 문장을 판정할 공용 검증 키는 제공되지 않는다. | Apache-2.0 코드이며 자체 연산 비용이 든다. 오픈소스 코드만으로 상용 제공자의 키에 접근할 수 없다. |
| [Hive AI](https://thehive.ai/models/hive/ai-generated-and-deepfake-content-detection) · [텍스트](https://docs.thehive.ai/reference/ai-generated-text-detection-1) | 생성 이미지, 딥페이크, 도구 추정과 별도 텍스트 API를 제공한다. 텍스트는 2,048자 단위 결과와 전체 결과를 제공한다. | [가격표](https://thehive.ai/pricing)의 AI 이미지 검사 1,000건당 $6. 텍스트 단가와 실제 한도는 프로젝트별 확인. [FAQ](https://docs.thehive.ai/docs/frequently-asked-questions-faq)의 다른 검열 모델 체험 한도를 대입하지 않았다. 상업용 API 계약 후보이며 키가 필요하다. |
| [Reality Defender RealAPI](https://www.realitydefender.com/product/realapi) · [SDK](https://github.com/Reality-Defender) | 이미지 조작과 딥페이크, 유료 음성·영상. 비동기 결과와 판정 불가 상태가 있다. 문서 작성자 판별 경로는 확인하지 못했다. | 무료 월 50장, Business 가격표에 $399 및 월 1,000회 표시. 연간 결제 여부, 실제 단가와 초당 한도 확인 필요. 상업 배포 시 계약과 원본 저장 정책 확인 후 비동기 경로 추가 후보. |
| [Synthesia Detector](https://www.synthesia.io/post/synthesia-free-ai-video-detector) · [영상 검증 API](https://developers.synthesia.io/docs/video-verification-api) | 자사 동영상의 C2PA 및 TrustMark 신호를 확인한다. 다른 회사의 영상 전체에 적용되지 않는다. 이번 구현 범위에서 제외했다. | 무료 검사 웹 및 API를 발표했다. 일일 보호 한도가 있으며 API 절차와 이용 조건은 공식 문서를 따른다. 무제한 상용 재판매 권한은 미확인이다. |
| [Originality.ai](https://docs.originality.ai/api-v1-0-reference/scan) · [요금](https://originality.ai/pricing) | AI 텍스트 및 혼합 구간 분석. [5.0 계열](https://originality.ai/blog/introducing-originality-5-0-and-max)과 기존 모델 종료 전환을 고려해 보류했다. | API는 Enterprise, 분당 500건. 공개 요금표의 월 $179 또는 연 결제 월 환산 $136.58, 월 15,000크레딧, 기본 100단어당 1크레딧이다. 모델·옵션별 차감 및 상용 재판매 조건 재확인 필요. |
| [다국어 ONNX](https://huggingface.co/mujian2026/multilingual-ai-text-detector) · [Munche](https://huggingface.co/Baragi-AI/Munche-768-AI-Detector) · [KatFishNet](https://aclanthology.org/2025.acl-long.1030/) | 첫 후보는 변환 프로젝트 MIT이나 공개 근거가 영어·중국어·베트남어 중심이다. Munche는 한국어 장르소설용 Gemma 계열이다. KatFishNet은 한국어 띄어쓰기와 어휘·문체 연구로 참고했다. | 원 가중치와 데이터 권리, 도메인, 기기 부담을 고려해 배포물에 포함하지 않았다. 공개된 연구 자료의 상용 재배포 권한을 추정하지 않았다. |

## 사용한 모델과 자료

- [Abacus.AI Smaug](https://huggingface.co/abacusai/Smaug-AI-Image-Detector) 및 [21amd21의 웹 변환](https://huggingface.co/21amd21/smaug-ai-image-detector-web)은 모델 카드상 Apache-2.0이다. 해당 변환본을 변경 없이 사용하며 배포물에 라이선스와 출처를 둔다. 게시자가 공개한 OpenFake 300장 AUC 0.937은 별도 평가다. 이 앱의 정확도로 표시하지 않는다.
- [GPTTrace 학습 자료](https://huggingface.co/datasets/nakas/gpttrace-text-train)의 permissive 구획만 사용했다. 제작자는 nakas이다. 구획에는 CC0, 퍼블릭 도메인, CC BY 4.0, Apache-2.0, PSF, Europarl 등 서로 다른 조건이 있다. 원문·어휘 사전은 배포하지 않으며 집계 특성의 분기 트리만 포함한다. 원자료 재사용 시 행별 licence, attribution, from_dataset을 검토한다. 모델 및 소스의 상업적 이용에 대한 개별 법률 검토는 수행하지 않았다.
- [HAT-Bench](https://huggingface.co/datasets/HAT-Baselines/HAT-Bench), [ko-human-ai](https://huggingface.co/datasets/ko-human-ai/ko-human-ai), [GPTTrace 이미지 자료](https://huggingface.co/datasets/nakas/gpttrace-img-v2)는 로컬 평가에만 사용했다. 한국어 자료의 명시적 상업 라이선스는 확인하지 못했다. 평가 원문과 사진은 정적 파일, 모델 학습 및 배포 패키지에 넣지 않았다.
- 브라우저와 서버 라이브러리는 package-lock.json으로 버전을 고정한다. 사용자에게 전송되는 코드와 폰트의 주요 고지는 public/NOTICE.txt, 모델 라이선스는 public/models/LICENSE.txt에 있다. 외부 API 계약, 인증키, 타사 모델 가중치에는 각 제공자 조건이 적용된다.

