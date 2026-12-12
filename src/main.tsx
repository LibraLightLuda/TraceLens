import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Moon,
  Sun,
  BookOpen,
  Image as Picture,
  FileText,
  Link2,
  Upload,
  LockKeyhole,
  ScanLine,
  ShieldCheck,
  ScanSearch,
  Clipboard,
  ArrowRight,
  X,
  RotateCcw,
  Download,
  Share2,
  Info,
  Check,
  AlertCircle,
  ChevronDown,
  LoaderCircle,
  Printer,
  Layers,
  Trash2,
  HardDrive,
  Globe,
  ChevronRight,
} from "lucide-react";
import {
  type Kind,
  type Report,
  type Evidence,
  verdict,
  summary,
  caution,
  annotate,
} from "./core";
import { inspect, limit } from "./format";
import { digest } from "./hash";
import "@fontsource-variable/noto-sans-kr";
import "./ui.css";
import { mobile, apiBase, send, receive } from "./android";
type Provider = { id: string; kind: Kind; label: string };
type Config = { providers: Provider[]; model: boolean };
const MAX = 30000;
const label = { image: "이미지", text: "텍스트" };
async function remoteImage(address: string) {
  let u: URL;
  try {
    u = new URL(address);
  } catch {
    throw Error("올바른 이미지 주소를 입력해 주세요.");
  }
  if (u.protocol !== "https:" || u.username || u.password)
    throw Error("공개 HTTPS 이미지 주소만 허용합니다.");
  const err =
    "주소에서 이미지를 가져오지 못했습니다. 사이트가 외부 접근을 막는 경우 파일을 직접 올려 주세요.";
  const res = await fetch(u, {
    credentials: "omit",
    mode: "cors",
    redirect: "error",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(16000),
  }).catch(() => {
    throw Error(err);
  });
  if (!res.ok || !res.body) throw Error(err);
  const reader = res.body.getReader();
  const arr = new Uint8Array(limit);
  let i = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (i + value.length > limit) {
      await reader.cancel();
      throw Error("12MB 이하의 이미지만 지원합니다.");
    }
    arr.set(value, i);
    i += value.length;
  }
  return new Blob([arr.slice(0, i)]);
}
function App() {
  const [dark, setDark] = useState(() => {
    try {
      return localStorage.getItem("theme") === "dark";
    } catch {
      return false;
    }
  });
  const [mode, modeSet] = useState<Kind>("image");
  const [txt, txtSet] = useState(""),
    [url, urlSet] = useState(""),
    [urls, urlShow] = useState(false);
  const [preview, show] = useState(""),
    [busy, stage] = useState(""),
    [error, fail] = useState(""),
    [drag, hover] = useState(false);
  const [report, setReport] = useState<Report>(),
    [cfg, config] = useState<Config>({ model: false, providers: [] });
  const [deep, toggle] = useState(false),
    [note, notice] = useState("");
  const [provider, choose] = useState<Provider>();
  const picker = useRef<HTMLInputElement>(null),
    guide = useRef<HTMLDialogElement>(null),
    consent = useRef<HTMLDialogElement>(null);
  const input = useRef<Blob | null>(null),
    cache = useRef<Report | undefined>(undefined),
    lock = useRef(false);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    send("theme", dark ? "dark" : "light");
    try {
      localStorage.setItem("theme", dark ? "dark" : "light");
    } catch {}
  }, [dark]);
  useEffect(() => {
    if (import.meta.env.MODE === "static") {
      config({ model: true, providers: [] });
      return;
    }
    if (mobile) config({ model: true, providers: [] });
    if (mobile && !apiBase) return;
    fetch(apiBase + "/api/config", { redirect: "error" })
      .then((r) => r.json())
      .then((d) =>
        config({
          model: mobile || d.model,
          providers: Array.isArray(d.providers) ? d.providers : [],
        }),
      )
      .catch(() =>
        fetch("/models/smaug.onnx", { method: "HEAD" })
          .then((r) =>
            config({
              providers: [],
              model: r.ok && r.headers.get("content-length") === "181210404",
            }),
          )
          .catch(() => {}),
      );
  }, []);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  useEffect(() => {
    function paste(e: ClipboardEvent) {
      const file = e.clipboardData?.files[0];
      if (!report && mode === "image" && file && !guide.current?.open) {
        e.preventDefault();
        void read(file);
      }
    }
    window.addEventListener("paste", paste);
    return () => window.removeEventListener("paste", paste);
  });
  useEffect(() => {
    if (note) {
      const timer = setTimeout(() => notice(""), 4000);
      return () => clearTimeout(timer);
    }
  }, [note]);
  async function task(fn: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    fail("");
    stage("입력 확인 중");
    try {
      await fn();
    } catch (e) {
      fail(e instanceof Error ? e.message : "검사 중 오류가 발생했습니다.");
    } finally {
      stage("");
      lock.current = false;
    }
  }
  function reset(k: Kind = mode) {
    if (lock.current) return;
    modeSet(k);
    setReport(undefined);
    show("");
    fail("");
    urlSet("");
    urlShow(false);
    txtSet("");
    input.current = null;
    cache.current = undefined;
    notice("");
    window.scrollTo(0, 0);
  }
  function update(r: Report) {
    cache.current = r;
    setReport(r);
    window.scrollTo(0, 0);
  }
  async function runModel(r: Report) {
    stage("시각 모델 준비 중");
    const e = await (await import("./image")).visual(input.current!, stage);
    update({
      ...r,
      evidence: r.evidence.map((x) => (x.name.startsWith("Smaug") ? e : x)),
    });
  }
  async function analyze(source: Blob | string) {
    if (!window.isSecureContext)
      throw Error("HTTPS 또는 localhost에서 이용해 주세요.");
    const blob =
      typeof source === "string" ? await remoteImage(source) : source;
    if (blob.size > limit) throw Error("12MB 이하의 이미지만 지원합니다.");
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const { mime } = inspect(bytes);
    const file = new Blob([bytes], { type: mime });
    const key = await digest(bytes);
    input.current = file;
    stage("이미지 구조 분석 중");
    const r =
      cache.current?.key === key
        ? cache.current
        : await (await import("./image")).analyzeImage(bytes, key, stage);
    show(URL.createObjectURL(file));
    update(r);
    if (
      deep &&
      cfg.model &&
      !r.evidence.some((x) => x.signal === "confirmed" || x.raw !== undefined)
    )
      await runModel(r);
  }
  function read(file: Blob, asImage = mode === "image") {
    return task(async () => {
      if (asImage) return analyze(file);
      if (file.size > 120000)
        throw Error("120KB 이하의 텍스트 파일을 선택해 주세요.");
      let text = "";
      try {
        text = new TextDecoder("utf-8", { fatal: true }).decode(
          await file.arrayBuffer(),
        );
      } catch {
        throw Error("UTF-8로 저장한 텍스트 파일만 읽을 수 있습니다.");
      }
      if (text.includes("\0") || text.length > MAX)
        throw Error("UTF-8 텍스트 30,000자까지 지원합니다.");
      txtSet(text);
    });
  }
  function scanText() {
    return task(async () => {
      if (txt.length > MAX)
        throw Error("30,000자까지 분석할 수 있습니다. 글을 나눠 주세요.");
      if (!window.isSecureContext)
        throw Error("HTTPS 또는 localhost에서 이용해 주세요.");
      input.current = new Blob([txt], { type: "text/plain" });
      const key = await digest(new TextEncoder().encode(txt));
      stage("문장과 문단 비교 중");
      update(
        cache.current?.key === key
          ? cache.current
          : (await import("./text")).analyzeText(txt, key),
      );
    });
  }
  function extra(code: string) {
    const p = provider!,
      r = report!;
    return task(async () => {
      stage(p.label + " 검사 중");
      const resp = await fetch(apiBase + "/api/check/" + p.id, {
        redirect: "error",
        method: "POST",
        headers: {
          "X-Consent": "send",
          "X-Access": code,
          "Content-Type": "application/octet-stream",
        },
        body: input.current,
        signal: AbortSignal.timeout(35000),
      });
      if (!resp.ok)
        throw Error(
          resp.status === 403
            ? "접근 코드를 확인해 주세요."
            : resp.status === 429
              ? "호출 한도에 도달했습니다."
              : "외부 검사가 실패했습니다. 기본 검사 결과를 유지합니다.",
        );
      const list: Evidence[] = await resp.json();
      update({
        ...r,
        segments: annotate(r, txt, list),
        evidence: [
          ...list,
          ...r.evidence.filter(
            (x) =>
              x.name !== "비가시 워터마크" ||
              !list.some((y) => y.name.includes("SynthID")),
          ),
        ],
      });
    });
  }
  useEffect(() => {
    if (!mobile) return;
    window.TraceLensReceive = (type, value) => {
      receive(type, value);
      if (lock.current) return;
      if (type === "url") {
        reset("image");
        urlSet(value);
        urlShow(true);
      }
      if (type === "text") {
        reset("text");
        txtSet(value);
      }
      if (
        (type === "image" || type === "file") &&
        value.startsWith("/incoming/")
      ) {
        const image = type === "image";
        reset(image ? "image" : "text");
        void fetch(value, { cache: "no-store" })
          .then((res) => {
            if (!res.ok) throw Error();
            return res.blob();
          })
          .then((blob) => read(blob, image))
          .catch(() => fail("파일을 열지 못했습니다. 다시 선택해 주세요."));
      }
    };
    send("ready");
    return () => {
      delete window.TraceLensReceive;
    };
  }, []);
  useEffect(() => {
    if (!mobile) return;
    window.TraceLensBack = () => {
      for (const dialog of [consent.current, guide.current])
        if (dialog?.open) {
          dialog.close();
          return true;
        }
      if (lock.current) return true;
      if (report) {
        reset();
        return true;
      }
      if (urls) {
        urlShow(false);
        return true;
      }
      if (error) {
        fail("");
        return true;
      }
      return false;
    };
    return () => {
      delete window.TraceLensBack;
    };
  });
  const image = mode === "image";
  const modelButton = cfg.model ? (
    <button
      className={"switch " + (deep ? "on" : "")}
      role="switch"
      aria-checked={deep}
      disabled={!!busy}
      onClick={() => toggle(!deep)}
    >
      <span />
      시각 모델 추가 <small>{mobile ? "기기 내장" : "첫 실행 181MB"}</small>
    </button>
  ) : null;
  return (
    <>
      <header>
        <div className="bar">
          <button className="brand" onClick={() => reset("image")}>
            <img src={import.meta.env.BASE_URL + "mark.svg"} alt="" />
            TraceLens
          </button>
          <nav>
            <button onClick={() => guide.current?.showModal()}>
              <BookOpen />
              분석 가이드
            </button>
            <i />
            <button
              className="icon"
              aria-label={dark ? "라이트 모드" : "다크 모드"}
              onClick={() => setDark(!dark)}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
          </nav>
        </div>
      </header>
      <main className={report ? "result" : ""}>
        {!report ? (
          <>
            <section className="intro">
              <h1>
                <span>AI</span> 콘텐츠 판별기
              </h1>
              <p>이미지와 텍스트에서 AI 생성·편집 흔적을 찾아보세요.</p>
            </section>
            <div className="panel input">
              <div className="tabs">
                {(["image", "text"] as Kind[]).map((k) => (
                  <button
                    disabled={!!busy}
                    aria-pressed={mode === k}
                    key={k}
                    onClick={() => {
                      if (k !== mode) {
                        modeSet(k);
                        fail("");
                        urlShow(false);
                      }
                    }}
                  >
                    {k === "image" ? <Picture /> : <FileText />}
                    {label[k]} 분석
                  </button>
                ))}
              </div>
              <input
                type="file"
                hidden
                ref={picker}
                aria-label="파일 선택"
                accept={
                  image
                    ? "image/png,image/webp,image/jpeg"
                    : ".txt,.md,text/plain"
                }
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void read(file);
                  e.target.value = "";
                }}
              />
              <div
                className={
                  "zone " + (drag ? "drag " : "") + (image ? "" : "writing")
                }
                onDragOver={(e) => {
                  e.preventDefault();
                  hover(true);
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node))
                    hover(false);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  hover(false);
                  const file = e.dataTransfer.files[0];
                  if (file) void read(file);
                }}
              >
                {image ? (
                  <>
                    <img
                      className="scene"
                      src={import.meta.env.BASE_URL + "scene.svg"}
                      alt=""
                      draggable="false"
                    />
                    <h2>
                      {drag
                        ? "여기에 놓으면 분석을 시작합니다"
                        : urls
                          ? "이미지 주소로 분석하기"
                          : mobile
                            ? "분석할 이미지를 선택하세요"
                            : "이미지를 끌어다 놓으세요"}
                    </h2>
                    {urls ? (
                      <form
                        className="url"
                        onSubmit={(e) => {
                          e.preventDefault();
                          void task(() => analyze(url));
                        }}
                      >
                        <input
                          aria-label="이미지 URL"
                          autoFocus
                          type="url"
                          placeholder="https://example.com/image.jpg"
                          value={url}
                          required
                          onChange={(e) => urlSet(e.target.value)}
                        />
                        <button disabled={!!busy} className="primary">
                          분석
                          <ArrowRight />
                        </button>
                      </form>
                    ) : (
                      <>
                        <p className="hint">
                          {mobile ? (
                            <button
                              className="android-paste"
                              onClick={() => send("pasteImage")}
                            >
                              <Clipboard />
                              클립보드에서 붙여넣기
                            </button>
                          ) : (
                            <>
                              또는 클립보드에서 붙여넣기 <kbd>Ctrl</kbd>{" "}
                              <kbd>V</kbd>
                            </>
                          )}
                        </p>
                        <div className="buttons">
                          <button
                            className="primary"
                            disabled={!!busy}
                            onClick={() =>
                              mobile
                                ? send(image ? "pickImage" : "pickText")
                                : picker.current?.click()
                            }
                          >
                            <Upload />
                            이미지 선택
                          </button>
                          <button
                            className="secondary"
                            disabled={!!busy}
                            onClick={() => urlShow(true)}
                          >
                            <Link2 />
                            URL 입력
                          </button>
                        </div>
                      </>
                    )}
                    {urls ? (
                      <>
                        <small>
                          공개 HTTPS 주소만 지원하며 원본 사이트에 직접
                          접속합니다.
                        </small>
                        <button className="back" onClick={() => urlShow(false)}>
                          파일로 돌아가기
                        </button>
                      </>
                    ) : (
                      <small>
                        JPG, PNG, WebP <b>·</b> 최대 12MB
                      </small>
                    )}
                  </>
                ) : (
                  <>
                    <div className="actions">
                      <button
                        onClick={() =>
                          mobile
                            ? send(image ? "pickImage" : "pickText")
                            : picker.current?.click()
                        }
                      >
                        <Upload />
                        파일 열기
                      </button>
                      <button
                        onClick={async () => {
                          try {
                            if (mobile) {
                              send("pasteText");
                              return;
                            }
                            const t = await navigator.clipboard.readText();
                            if (t.length > MAX)
                              return fail("30,000자까지 지원합니다.");
                            txtSet(t);
                          } catch {
                            fail(
                              "붙여넣기 권한이 없습니다. 입력창에 직접 붙여넣으세요.",
                            );
                          }
                        }}
                      >
                        <Clipboard />
                        붙여넣기
                      </button>
                      <button aria-label="지우기" onClick={() => txtSet("")}>
                        <Trash2 />
                      </button>
                    </div>
                    <textarea
                      aria-label="분석할 텍스트"
                      placeholder="분석할 글을 입력하거나 붙여넣으세요.&#10;TXT, MD 파일을 끌어다 놓을 수도 있어요."
                      value={txt}
                      onChange={(e) => txtSet(e.target.value)}
                    />
                    <div className="counter">
                      <small>{txt.length.toLocaleString()} / 30,000자</small>
                      <button
                        className="primary"
                        disabled={!txt.trim() || !!busy || txt.length > MAX}
                        onClick={scanText}
                      >
                        <ScanLine />
                        분석 시작
                      </button>
                    </div>
                  </>
                )}
              </div>
              <div className="safe">
                <span>
                  <LockKeyhole />
                  기본 분석은 이 기기에서만 처리됩니다.
                </span>
                {image ? modelButton : <small>한국어 · 영어 우선 지원</small>}
              </div>
            </div>
          </>
        ) : (
          <Results
            r={report}
            preview={preview}
            reset={() => reset()}
            edit={() => {
              setReport(undefined);
              fail("");
            }}
            notice={notice}
            busy={!!busy}
            run={cfg.model ? () => task(() => runModel(report)) : undefined}
            providers={cfg.providers.filter(
              (p) =>
                p.kind === mode &&
                (p.id !== "copyleaks" || txt.length >= 255) &&
                !report.evidence.some((x) =>
                  x.name.toLowerCase().startsWith(p.id),
                ),
            )}
            go={(p) => {
              choose(p);
              consent.current?.showModal();
            }}
          />
        )}
        {error && (
          <p className="error" role="alert">
            <AlertCircle />
            {error}
            <button aria-label="닫기" onClick={() => fail("")}>
              <X />
            </button>
          </p>
        )}
        {!report && (
          <div className="features">
            {(image
              ? [
                  [ShieldCheck, "출처 검증", "C2PA 서명과 생성 이력"],
                  [Layers, "메타데이터", "기기와 편집 도구 정보"],
                  [ScanSearch, "픽셀 분석", "질감과 시각적 특징"],
                ]
              : [
                  [FileText, "문체 분석", "어휘와 문장 길이"],
                  [Layers, "문단 비교", "어조와 반복 패턴"],
                  [ScanSearch, "의심 구간", "문장별 검토 단서"],
                ]
            ).map(([Icon, title, desc]: any) => (
              <div key={title}>
                <i>
                  <Icon />
                </i>
                <div>
                  <strong>{title}</strong>
                  <small>{desc}</small>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
      <footer>
        TraceLens <span>·</span>{" "}
        <button onClick={() => guide.current?.showModal()}>
          검사 범위 및 개인정보
        </button>
        {import.meta.env.MODE === "static" && (
          <>
            <span>·</span>
            <a
              href="https://github.com/LibraLightLuda/TraceLens/releases/latest"
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: "inherit" }}
            >
              Android 앱 다운로드
            </a>
          </>
        )}
      </footer>
      {busy && (
        <div className="veil" role="status">
          <div>
            <LoaderCircle className="spin" />
            <strong>{busy}</strong>
            <progress />
          </div>
        </div>
      )}
      {note && (
        <div className="toast" role="status">
          <Check />
          {note}
        </div>
      )}
      <dialog ref={guide}>
        <form method="dialog">
          <h2>분석 가이드</h2>
          <button aria-label="닫기">
            <X />
          </button>
        </form>
        <h3>
          <ShieldCheck />
          출처와 통계는 어떻게 다른가요?
        </h3>
        <p>
          C2PA 내장 서명과 파일 무결성을 검사하고 2026년 12월 12일에 저장한 신뢰
          목록을 사용합니다. 원격 기록과 실시간 인증서 폐기 정보는 조회하지
          않습니다. 검증된 서명도 모든 편집 과정을 보증하지 않습니다.
        </p>
        <h3>
          <ScanSearch />
          시각 모델은 언제 쓰나요?
        </h3>
        <p>
          메타데이터가 사라진 이미지에는 Smaug 모델을 추가할 수 있습니다. 중앙
          영역만 검사해 작은 편집이나 캡처를 놓칠 수 있습니다. 공식 워터마크
          검사에는 별도 연결이 필요합니다.
        </p>
        <h3>
          <FileText />
          어떤 언어를 분석하나요?
        </h3>
        <p>
          한국어는 어미, 연결어와 문체 변화를 분석하고 영어는 분량이 충분할 때
          별도 분류기를 적용합니다. 한국어 규칙은 AI 글을 많이 놓치므로 표시가
          없어도 작성 방식을 판단할 수 없습니다. 다른 언어는 반복 등 기초 통계만
          지원합니다. {caution}
        </p>
        <h3>
          <HardDrive />
          어떤 정보가 저장되나요?
        </h3>
        <p>
          기본 검사는 브라우저 메모리에서 진행됩니다. 테마만 기기에 저장합니다.
          URL은 해당 사이트에 직접 요청합니다. 외부 검사를 선택하면 원본을 해당
          업체로 전송하며 결과는 서버 메모리에 최대 5분간 재사용됩니다. 내려받은
          보고서에는 원문 대신 해시와 검사 결과, 발견한 도구·기기 정보가
          포함됩니다.
        </p>
      </dialog>
      <dialog ref={consent}>
        <form method="dialog">
          <h2>외부 검사</h2>
          <button aria-label="닫기">
            <X />
          </button>
        </form>
        <p>
          {apiBase ? apiBase + " 서버를 통해 " : ""}
          {provider?.label}에 {label[mode]} 원본 전체를 전송합니다. 서비스
          제공자의 보관 정책이 적용되고 운영자에게 비용이 발생할 수 있습니다.
          민감한 정보는 보내지 마세요.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = e.currentTarget;
            consent.current?.close();
            void extra(String(new FormData(f).get("code")));
            f.reset();
          }}
        >
          <input
            type="password"
            required
            autoComplete="off"
            placeholder="운영자에게 받은 접근 코드"
            name="code"
          />
          <button className="primary">전송에 동의하고 검사</button>
        </form>
      </dialog>
    </>
  );
}
function Results({
  r,
  preview,
  reset,
  edit,
  notice,
  busy,
  run,
  providers,
  go,
}: {
  r: Report;
  preview: string;
  reset: () => void;
  edit: () => void;
  notice: (t: string) => void;
  busy: boolean;
  run?: () => void;
  providers: Provider[];
  go: (p: Provider) => void;
}) {
  const v = verdict(r);
  const [map, toggle] = useState(false);
  const image = r.kind === "image";
  function save() {
    if (mobile) {
      send("save", summary(r));
      return;
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(["\ufeff", summary(r)], { type: "text/plain;charset=utf-8" }),
    );
    a.download = "TraceLens-" + r.key.slice(0, 10) + ".txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  async function share() {
    if (mobile) {
      send("share", summary(r));
      return;
    }
    try {
      if (navigator.share)
        await navigator.share({ title: "TraceLens", text: summary(r) });
      else {
        await navigator.clipboard.writeText(summary(r));
        notice("리포트를 복사했습니다.");
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") save();
    }
  }
  const paragraphs = new Map<number, NonNullable<Report["segments"]>>();
  for (const s of r.segments || []) {
    if (!paragraphs.has(s.paragraph)) paragraphs.set(s.paragraph, []);
    paragraphs.get(s.paragraph)!.push(s);
  }
  return (
    <>
      <div className="toolbar">
        <button onClick={reset}>
          <RotateCcw />새 분석
        </button>
        <div>
          <button onClick={save}>
            <Download />
            저장
          </button>
          <button onClick={() => (mobile ? send("print") : window.print())}>
            <Printer />
            인쇄
          </button>
          <button onClick={share}>
            <Share2 />
            공유
          </button>
        </div>
      </div>
      <section className="panel overview">
        <div>
          <div className="eyebrow">
            <ScanLine />
            {label[r.kind]} 분석 결과
          </div>
          <h1>{v.title}</h1>
          <p>{v.why}</p>
        </div>
        <dl>
          <dt>신뢰 수준</dt>
          <dd>{v.confidence}</dd>
          <dt>생성 모델</dt>
          <dd>{v.models}</dd>
        </dl>
      </section>
      <div className="cols">
        <section className="panel review">
          <h2>
            {image ? "이미지 검토" : "문장별 검토"}
            <button onClick={() => (image ? toggle(!map) : edit())}>
              {image ? (map ? "원본 보기" : "질감 보기") : "수정하기"}
            </button>
          </h2>
          <p>{r.info}</p>
          {image ? (
            <>
              <div className="photo">
                <img src={preview} alt="분석 이미지" />
                {map && (
                  <div>
                    {r.heat!.map((h, i) => (
                      <i
                        key={i}
                        style={{
                          opacity: (h / Math.max(0.1, ...r.heat!)) * 0.83,
                        }}
                      />
                    ))}
                  </div>
                )}
              </div>
              <p>
                {map
                  ? "주황색이 진할수록 윤곽과 질감 변화가 큽니다. AI 편집 위치를 뜻하지 않습니다."
                  : "질감 보기에서 영역별 픽셀 변화를 비교할 수 있습니다."}
              </p>
            </>
          ) : (
            <>
              <div className="passage">
                {Array.from(paragraphs, ([num, items]) => (
                  <div key={num}>
                    <small>문단 {num}</small>
                    <p>
                      {items.map((s, i) =>
                        s.reasons.length ? (
                          <mark key={i} title={s.reasons.join(" · ")}>
                            {s.text}
                          </mark>
                        ) : (
                          s.text
                        ),
                      )}
                    </p>
                    {[...new Set(items.flatMap((x) => x.reasons))].map((x) => (
                      <em key={x}>{x}</em>
                    ))}
                  </div>
                ))}
              </div>
              <p>
                <mark>강조</mark>는 검토할 구간입니다. 표시가 없어도 작성자를
                특정할 수 없습니다.
              </p>
            </>
          )}
          <details>
            <summary>파일 식별값 · SHA-256</summary>
            <code>{r.key}</code>
          </details>
        </section>
        <section className="panel engines">
          <h2>엔진별 분석</h2>
          {r.evidence.map((e) => (
            <div key={e.name} className={"engine " + e.signal}>
              <small>{e.name}</small>
              <strong>{e.title}</strong>
              {e.raw !== undefined && (
                <meter min="0" max="1" value={e.raw} aria-label="모델 점수" />
              )}
              <p>{e.detail}</p>
              {e.name.startsWith("Smaug") &&
                e.signal === "skipped" &&
                (run ? (
                  <button disabled={busy} onClick={run}>
                    {mobile
                      ? "내장 시각 모델로 검사"
                      : "기기에서 추가 검사 · 181MB"}
                    <ChevronRight />
                  </button>
                ) : (
                  <small>현재 서버에 모델이 설치되지 않았습니다.</small>
                ))}
            </div>
          ))}
        </section>
      </div>
      {providers.length > 0 &&
        !r.evidence.some((x) => x.signal === "confirmed") && (
          <section className="panel remote">
            <h2>
              <Globe />
              외부 검사
            </h2>
            {providers
              .filter(
                (p) =>
                  !r.evidence.some((e) =>
                    e.name.toLowerCase().startsWith(p.id),
                  ),
              )
              .map((p) => (
                <button key={p.id} className="secondary" onClick={() => go(p)}>
                  {p.label}
                  <ChevronRight />
                </button>
              ))}
          </section>
        )}
      <p className="warning">
        <Info />
        {caution}
      </p>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
