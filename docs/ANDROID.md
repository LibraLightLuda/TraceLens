# TraceLens Android 1.0.0

## 설치와 사용

Android 9(API 28) 이상인 64비트 ARM 또는 x86 기기가 대상이다. Chrome 또는 Android System WebView를 최신 상태로 유지한다. artifacts/TraceLens-Android-v1.0.0.apk를 휴대폰에 복사하고 파일 앱에서 열어 설치한다. 일반 사용자용으로 새로 생성한 릴리스 서명으로 서명했다. 앱 ID는 io.github.libralightluda.tracelens, 버전 코드는 1이다. 실제 휴대폰 설치 여부는 검증하지 않았다.

1. 이미지 분석에서 이미지 선택을 누르거나 갤러리에서 공유할 앱으로 TraceLens를 선택한다. 클립보드에서 붙여넣기는 사용자 터치 시에만 읽는다. 복사한 HTTPS 주소는 입력창에서 확인한 뒤 분석한다. 원본 사이트의 CORS 정책이나 리디렉션 때문에 주소 검사가 실패하면 내려받은 파일을 선택한다.
2. 시각 모델 추가를 켜면 기기에서 Smaug를 실행한다. 결과 화면에서도 선택할 수 있다. 추가 모델 다운로드가 없고 PC의 웹서버에 접속하지 않는다. 고해상도 이미지 또는 메모리 부족 시 검사 시간이 길어지거나 모델 실행이 실패할 수 있다.
3. 텍스트 분석에는 직접 입력, 붙여넣기, UTF-8 텍스트 파일 열기, 다른 앱에서 텍스트 공유를 사용할 수 있다. 전달받은 글은 확인한 후 분석 시작을 누른다.
4. 저장은 Android 문서 만들기, 공유는 Android 공유 시트, 인쇄는 시스템 인쇄를 사용한다. 저장과 공유에 원본 사진 및 본문은 포함하지 않지만 파일 해시와 발견된 메타데이터는 포함한다. 뒤로 가면 분석 결과에서 입력 화면으로 돌아간다.

## 구조

앱은 서명된 APK 내부의 React 화면, 한국어 문체 규칙, 영어 분류기와 CAI 서명 검사 코드를 Android System WebView로 실행한다. WebViewClient가 전용 HTTPS 출처에서 APK의 파일을 직접 제공한다. 이 주소는 외부 웹사이트가 아니다. 네이티브 메시지는 해당 출처의 최상위 문서로 제한한다. 외부 페이지 이동, file URL 및 WebView의 content URI 접근을 막았다.

시스템 파일 선택기와 공유 URI에서 필요한 바이트만 읽고 임의 경로를 통해 한 번만 전달한다. 기본 이미지와 텍스트 검사에 필요한 파일은 디스크에 보관하지 않는다. 클립보드는 사용자가 붙여넣기 버튼을 눌렀을 때만 조회한다. 전체 저장소, 사진 보관함, 카메라, 마이크, 위치 권한을 요청하지 않는다. 이미지 URL 및 선택형 서버 연결에 인터넷 권한이 필요하다.

시각 모델은 APK 내의 압축되지 않은 181,210,404바이트 ONNX 파일이다. WebView가 공유한 528×528 RGB 중앙 크롭을 Java에서 float32 NCHW로 변환하고 Android ONNX Runtime 1.31.1로 추론한다. ArrayBuffer 메시지가 지원되지 않거나 네이티브 추론 중 처리 가능한 오류가 발생하면 기존 WebAssembly 방식으로 재시도한다. 모델의 약한 신호가 사람이 만들었다는 증거가 될 수는 없다. 한국어 규칙과 부분 편집 탐지에는 웹판에서 측정한 한계가 동일하게 적용된다. [웹판 성능 평가](VALIDATION.md)를 참고한다.

## 빌드 및 업데이트

Windows에서 Node 24, JDK 17, Android SDK 36, Build Tools 36.0.0을 사용했다. ANDROID_HOME과 JAVA_HOME을 설정하고 프로젝트 루트에서 실행한다.

```powershell
./android/build-apk.ps1
```

이 스크립트가 의존성 및 모델을 준비하고 웹 빌드, APK 서명 빌드, Robolectric 테스트, Android Lint, apksigner와 zipalign 검증을 실행한다. 새 빌드의 모델 SHA-256을 검사한다. 출력은 artifacts 폴더에 있다. 최초 실행 시 사용자 프로필의 .android/TraceLens에 release.p12와 해당 Windows 계정 DPAPI로 보호한 password.dpapi가 생성된다. 서명키와 비밀번호 파일은 소스와 배포 ZIP에 넣지 않는다. 같은 앱으로 업데이트할 때 이 키를 유지하고 versionCode를 올려야 한다. 다른 PC에서 새로 키를 만들면 기존 설치본 위에 업데이트할 수 없다.

## 선택 외부 검사

제공 APK에는 서버 주소와 공급자 키를 넣지 않았다. 기본 앱은 로컬 분석만 사용한다. 서비스 운영자가 외부 검사를 연결할 경우 TraceLens의 Node 서버를 HTTPS로 배포하고 서버 환경에 ALLOW_ANDROID=1, ANALYSIS_ACCESS, 사용할 공급자 키를 설정한다. 앱을 빌드할 때만 다음과 같이 HTTPS 원점을 지정한다.

```powershell
$env:VITE_TRACELENS_ANDROID_API='https://your-server.example'
./android/build-apk.ps1
```

사용자가 외부 분석에 동의하고 접근 코드를 입력하면 해당 서버를 통해 호출한다. 외부 검사가 켜진 경우에는 설정 조회도 서버에 요청한다. 공급자 키나 접근 코드를 VITE_ 변수에 두지 않는다. 앱 출처 문자열은 인증 수단이 아니므로 신뢰할 수 있는 계정 인증 및 호출 제한을 별도로 적용한다. [기술·요금 보고서](RESEARCH.md)에 제공자별 범위를 정리했다.

## 검증 범위

- 릴리스 APK에 대해 v2 서명, 16KB ZIP 정렬, 패키지명과 버전, ABI 두 종류, 모델 무결성과 압축 방식, C2PA WASM과 라이브러리 포함 여부를 검사했다.
- Robolectric 7건에서 앱 리소스와 HTML 응답, 출처 제한, 일회용 전달, 크기 제한, 파일 유형, RGB 채널 순서, 공유 필터 및 권한을 확인했다. Lint 오류는 0건이며 Gradle 버전과 이전 Android 백업 설정 관련 경고 2건이 남아 있다. 매니페스트에서 백업을 비활성화했다.
- tests/android-bridge.mjs는 APK에서 직접 추출한 화면과 자산을 데스크톱 Chrome으로 실행한다. Android 메시지와 시스템 UI는 모의 처리하고, tests/CheckVision.java로 동일한 Java 모델 실행 메서드를 PC용 ONNX JNI에서 실제 실행했다. 테스트 이미지 1장의 결과는 0.9998781118이었고 기존 WebAssembly 결과 0.9998781110과 가까웠다. 이 값은 정확도가 아니다.
- 실물 기기가 연결되어 있지 않았고, 하드웨어 가속이 없는 Windows 환경에서 API 36 에뮬레이터를 두 설정으로 시도했으나 부팅이 완료되지 않았다. 실기기 설치와 기기별 WebView, Android용 JNI 추론, 메모리·발열, 갤러리 공유, 실제 저장·인쇄, 외부 업체의 인증 호출은 미검증이다. 이 버전은 APK 설치용이며 [GitHub 릴리스](https://github.com/LibraLightLuda/TraceLens/releases)에서 배포한다. Play 스토어에는 게시하지 않았다.

