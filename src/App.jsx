import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import confetti from "canvas-confetti";
import "./App.css";

const DOMINIC_TAIL = 22;
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const dominicSequenceFrom = (raw) => {
  if (raw.length < DOMINIC_TAIL) return raw;
  return raw.slice(0, -DOMINIC_TAIL) + raw.slice(-DOMINIC_TAIL).split("").reverse().join("");
};

const readSetting = (key, fallback) => {
  try {
    const saved = localStorage.getItem(`memorizador-${key}`);
    if (saved === null) return fallback;
    if (typeof fallback === "boolean") return saved === "true";
    if (typeof fallback === "number") return Number.isFinite(Number(saved)) ? Number(saved) : fallback;
    return saved;
  } catch {
    return fallback; // Storage may be disabled by the browser.
  }
};

// Speech follows the original order; validation reverses the final DOMINIC_TAIL digits.

export default function MemorizadorPAO() {
  // Configurações básicas
  const [qtd, setQtd] = useState(() => clamp(readSetting("qtd", 30), 1, 10000));
  const [rawDigits, setRawDigits] = useState(""); // sequência original gerada
  const [group6, setGroup6] = useState(() => readSetting("group6", true));
  const [hidden, setHidden] = useState(false);

  // Entrada/voz
  const [inputValue, setInputValue] = useState("");
  const [speakCursor, setSpeakCursor] = useState(0); // cursor da fala
  const [speaking, setSpeaking] = useState(false);
  const [voiceReady, setVoiceReady] = useState(false);
  const voicesRef = useRef(null);

  // Feedback visual
  const [showError, setShowError] = useState(false);
  const [copyStatus, setCopyStatus] = useState("");

  // Timer
  const [timerMs, setTimerMs] = useState(0);
  const [isTiming, setIsTiming] = useState(false);

  // Modo prática
  const [practiceMode, setPracticeMode] = useState(() => readSetting("practice", false));
  const [difficulty, setDifficulty] = useState(() => {
    const saved = readSetting("difficulty", "easy");
    return ["easy", "medium", "hard"].includes(saved) ? saved : "easy";
  });

  // Auto-fala
  const [autoSpeak, setAutoSpeak] = useState(() => readSetting("autospeak", false));
  const [digitsPerSec, setDigitsPerSec] = useState(() => clamp(readSetting("dps", 2), 1, 10));
  const autoSpeakId = useRef(null);

  // Modo Dominic
  const [dominicMode, setDominicMode] = useState(() => readSetting("dominic", true));
  const [dominicSize, setDominicSize] = useState(() => readSetting("dominic-size", 30) === 50 ? 50 : 30);

  // Verificações aleatórias
  const [probePositions, setProbePositions] = useState([]); // ex.: [13, 25, 7]
  const [probeInputs, setProbeInputs] = useState({});       // { [pos]: "dígito" }
  const [probeResults, setProbeResults] = useState({});     // { [pos]: true/false/null }

  const [tripletSeq, setTripletSeq] = useState("");         // "XYZ"
  const [tripletStart, setTripletStart] = useState(null);   // posição 1-based correta
  const [tripletInput, setTripletInput] = useState("");     // resposta do usuário
  const [tripletCorrect, setTripletCorrect] = useState(null);

  // ===== Utilitários =====
  const formatTime = (ms) => {
    const total = Math.floor(ms / 10); // centésimos
    const cs = total % 100;
    const s = Math.floor(total / 100) % 60;
    const m = Math.floor(total / 6000);
    const pad = (n, len = 2) => n.toString().padStart(len, "0");
    return `${pad(m)}:${pad(s)}.${pad(cs)}`;
  };
  const ordinal = (n) => `${n}°`;

  // ===== Voz =====
  useEffect(() => {
    if (typeof window === "undefined") return;
    const loadVoices = () => {
      voicesRef.current =
        window.speechSynthesis && window.speechSynthesis.getVoices
          ? window.speechSynthesis.getVoices()
          : null;
      setVoiceReady(Boolean(window.speechSynthesis));
    };
    loadVoices();
    if (window.speechSynthesis) window.speechSynthesis.onvoiceschanged = loadVoices;
    return () => {
      if (window.speechSynthesis) {
        window.speechSynthesis.onvoiceschanged = null;
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const pickVoice = () => {
    const list = voicesRef.current || [];
    const ptbr = list.find((v) => v.lang && v.lang.toLowerCase().startsWith("pt-br"));
    const pt = list.find((v) => v.lang && v.lang.toLowerCase().startsWith("pt"));
    return ptbr || pt || list[0] || null;
  };

  const speak = useCallback((text) => {
    if (typeof window === "undefined" || !text) return;
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const v = pickVoice();
    if (v) u.voice = v;
    u.rate = 1.0;
    u.pitch = 1.0;
    u.onstart = () => setSpeaking(true);
    u.onend = () => setSpeaking(false);
    window.speechSynthesis.speak(u);
  }, []);

  // ===== Alvos (fala vs validação) =====
  // Fala: SEMPRE 1→N (sequência bruta)
  const speakSource = rawDigits;

  // Validação: depende do modo (Dominic usa padrão específico)
  const validationDigits = useMemo(() => {
    if (!rawDigits) return "";
    if (!dominicMode) return rawDigits;
    return dominicSequenceFrom(rawDigits);
  }, [rawDigits, dominicMode]);

  const speakNextDigit = useCallback(() => {
    if (!speakSource) return;
    if (speakCursor >= speakSource.length) {
      speak("Fim da lista");
      return;
    }
    const d = speakSource[speakCursor];
    speak(d);
    setSpeakCursor((c) => Math.min(c + 1, speakSource.length));
  }, [speakSource, speakCursor, speak]);

  // ===== Persistência =====
  useEffect(() => {
    try {
      localStorage.setItem("memorizador-qtd", String(qtd));
      localStorage.setItem("memorizador-group6", String(group6));
      localStorage.setItem("memorizador-practice", String(practiceMode));
      localStorage.setItem("memorizador-difficulty", difficulty);
      localStorage.setItem("memorizador-autospeak", String(autoSpeak));
      localStorage.setItem("memorizador-dps", String(digitsPerSec));
      localStorage.setItem("memorizador-dominic", String(dominicMode));
      localStorage.setItem("memorizador-dominic-size", String(dominicSize));
    } catch {
      // Training remains available when settings cannot be persisted.
    }
  }, [qtd, group6, practiceMode, difficulty, autoSpeak, digitsPerSec, dominicMode, dominicSize]);

  // ===== Exibição (sempre mostra o original) =====
  const digitsDisplay = useMemo(() => {
    if (!rawDigits) return "";
    if (!group6) return rawDigits;
    return rawDigits.replace(/(.{6})/g, "$1 ").trim();
  }, [rawDigits, group6]);

  // ===== Verificações aleatórias - helpers =====
  const buildProbesFromDigits = (digits) => {
    const len = digits?.length || 0;

    // 3 posições distintas 1..len
    const posSet = new Set();
    while (posSet.size < Math.min(3, len)) {
      posSet.add(1 + Math.floor(Math.random() * len));
    }
    const posArr = Array.from(posSet);
    setProbePositions(posArr);
    setProbeInputs({});
    setProbeResults({});

    // subsequência de 3 dígitos dentro da sequência ORIGINAL
    if (len >= 3) {
      const start0 = Math.floor(Math.random() * (len - 2)); // 0-based
      setTripletStart(start0 + 1);                           // 1-based
      setTripletSeq(digits.slice(start0, start0 + 3));
    } else {
      setTripletStart(null);
      setTripletSeq("");
    }
    setTripletInput("");
    setTripletCorrect(null);
  };

  const regenerateProbes = () => {
    if (!rawDigits) {
      setProbePositions([]);
      setProbeInputs({});
      setProbeResults({});
      setTripletStart(null);
      setTripletSeq("");
      setTripletInput("");
      setTripletCorrect(null);
      return;
    }
    buildProbesFromDigits(rawDigits);
  };

  const handleProbeChange = (pos) => (e) => {
    const val = e.target.value.replace(/\D/g, "").slice(0, 1); // só 1 dígito
    setProbeInputs((prev) => ({ ...prev, [pos]: val }));
    if (!rawDigits) return;
    const correct = val === "" ? null : rawDigits[pos - 1] === val;
    setProbeResults((prev) => ({ ...prev, [pos]: correct }));
  };

  const handleTripletGuess = (e) => {
    const len = rawDigits.length || 0;
    const val = e.target.value.replace(/\D/g, "").slice(0, String(len).length);
    setTripletInput(val);
    const num = Number(val);
    if (tripletStart != null && val !== "") {
      setTripletCorrect(num === tripletStart); // posição 1..N correta?
    } else {
      setTripletCorrect(null);
    }
  };

  // ===== Geração =====
  const generateDigits = useCallback(() => {
    const n = dominicMode ? dominicSize : practiceMode
      ? { easy: 10, medium: 30, hard: 60 }[difficulty]
      : clamp(Number(qtd) || 0, 1, 10000);
    const cryptoOK =
      typeof window !== "undefined" && window.crypto && window.crypto.getRandomValues;
    let out = "";
    if (cryptoOK) {
      const arr = new Uint32Array(n);
      window.crypto.getRandomValues(arr);
      const buf = new Array(n);
      for (let i = 0; i < n; i++) buf[i] = String(arr[i] % 10);
      out = buf.join("");
    } else {
      const buf = new Array(n);
      for (let i = 0; i < n; i++) buf[i] = Math.floor(Math.random() * 10).toString();
      out = buf.join("");
    }
    setRawDigits(out);
    setSpeakCursor(0);
    setInputValue("");
    setHidden(false);
    setShowError(false);
    setCopyStatus("");
    setIsTiming(true);
    setTimerMs(0);

    // Verificações aleatórias com base na nova sequência
    buildProbesFromDigits(out);
  }, [dominicMode, dominicSize, practiceMode, difficulty, qtd]);

  const clearAll = () => {
    setRawDigits("");
    setInputValue("");
    setSpeakCursor(0);
    setIsTiming(false);
    setTimerMs(0);
    setShowError(false);
    setCopyStatus("");
    setAutoSpeak(false);
    window.speechSynthesis?.cancel();
    setSpeaking(false);

    // limpar verificações
    setProbePositions([]);
    setProbeInputs({});
    setProbeResults({});
    setTripletStart(null);
    setTripletSeq("");
    setTripletInput("");
    setTripletCorrect(null);
  };

  // ===== Timer effect =====
  useEffect(() => {
    if (!isTiming) return;
    const id = setInterval(() => setTimerMs((t) => t + 10), 10);
    return () => clearInterval(id);
  }, [isTiming]);

  // ===== Auto-fala (sempre fala na ordem 1→N) =====
  useEffect(() => {
    if (!autoSpeak || !speakSource) return;
    const interval = clamp(Math.floor(1000 / digitsPerSec), 100, 2000);
    if (autoSpeakId.current) clearInterval(autoSpeakId.current);
    autoSpeakId.current = setInterval(() => {
      if (speakCursor >= speakSource.length) {
        setAutoSpeak(false);
        if (autoSpeakId.current) clearInterval(autoSpeakId.current);
        speak("Fim da lista");
        return;
      }
      speakNextDigit();
    }, interval);
    return () => {
      if (autoSpeakId.current) clearInterval(autoSpeakId.current);
    };
  }, [autoSpeak, digitsPerSec, speakSource, speakCursor, speakNextDigit, speak]);

  // ===== Teclado global =====
  useEffect(() => {
    const onKeyDown = (e) => {
      const target = e.target || null;
      const tag = target && target.tagName ? target.tagName.toUpperCase() : "";
      const isInteractive = ["INPUT", "TEXTAREA", "SELECT", "BUTTON", "A"].includes(tag);
      if (isInteractive || target?.isContentEditable || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.code === "Space") {
        e.preventDefault();
        speakNextDigit();
      }
      if (e.code === "Enter") {
        e.preventDefault();
        generateDigits();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [speakNextDigit, generateDigits]);

  // ===== Entrada do usuário (validação usa ordem Dominic se ativado) =====
  const handleInputChange = (e) => {
    const val = e.target.value.replace(/[^\d\s]/g, "");
    const cleanTarget = validationDigits;
    const cleanVal = val.replace(/\s/g, "");
    setInputValue(val);

    if (!cleanTarget) return;

    if (cleanVal.length > 0) {
      const i = cleanVal.length - 1;
      const lastTyped = cleanVal[i];
      const shouldBe = cleanTarget[i];
      if (lastTyped !== shouldBe) {
        setShowError(true);
        setTimeout(() => setShowError(false), 400);
      }
    }

    if (cleanVal === cleanTarget && cleanTarget.length > 0) {
      try {
        if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
          confetti({ particleCount: 200, spread: 100 });
        }
      } catch {
        // Success feedback remains visible when canvas effects are unavailable.
      }
      setIsTiming(false);
    }
  };

  // ===== Input colorido (comparando com validationDigits) =====
  const ColoredInput = () => {
    const cleanTarget = validationDigits;
    let rawIdx = 0;
    const chars = inputValue.split("");
    return (
      <span>
        {chars.map((ch, idx) => {
          if (/\s/.test(ch))
            return (
              <span key={idx} className="text-white">
                {" "}
              </span>
            );
          const correct = cleanTarget[rawIdx] === ch;
          rawIdx += 1; // só avança índice do alvo quando é dígito
          return (
            <span key={idx} className={correct ? "text-green-400" : "text-red-400"}>
              {ch}
            </span>
          );
        })}
      </span>
    );
  };

  const speakRangeLabel = speakSource
    ? `1→${speakSource.length}`
    : dominicMode
    ? `1→${dominicSize}`
    : practiceMode
    ? difficulty === "easy"
      ? "1→10"
      : difficulty === "medium"
      ? "1→30"
      : "1→60"
    : `1→${qtd}`;

  const n = rawDigits.length || dominicSize;
  const firstCount = Math.max(0, n - DOMINIC_TAIL);
  const dominicHint =
    `Modo Dominic ${n} (lembrar: 1–${firstCount}, depois ${n}→${firstCount + 1})`;

  const copyDigits = async () => {
    try {
      await navigator.clipboard.writeText(rawDigits);
      setCopyStatus("Número copiado.");
    } catch {
      setCopyStatus("Não foi possível copiar. Selecione o número original e copie manualmente.");
    }
  };
  const cleanInput = inputValue.replace(/\s/g, "");
  const hasMismatch = Boolean(rawDigits) && [...cleanInput].some((digit, i) => digit !== validationDigits[i]);
  const isComplete = Boolean(rawDigits) && cleanInput === validationDigits;

  return (
    <main className="app-shell">
      <div className="training-panel">
        {/* Header */}
        <header className="app-header">
          <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-orange-300">
            Memorizador de Dígitos (PAO)
          </h1>
          <div className="shortcuts" aria-label="Atalhos de teclado">
            <span><kbd>Espaço</kbd> falar próximo dígito ({speakRangeLabel})</span>
            <span><kbd>Enter</kbd> gerar dígitos</span>
          </div>
        </header>

        {/* Controles principais */}
        <section className="generate-section" aria-label="Configurações do treino">
          {!practiceMode && !dominicMode && (
            <div className="flex flex-col gap-2">
              <label htmlFor="qtd" className="text-sm text-orange-200">
                Quantos dígitos?
              </label>
              <input
                id="qtd"
                type="number"
                min={1}
                max={10000}
                value={qtd}
                onChange={(e) => setQtd(clamp(Number(e.target.value) || 0, 1, 10000))}
                className="border rounded-xl px-3 py-2 outline-none text-white bg-black/40"
              />
            </div>
          )}

          {practiceMode && !dominicMode && (
            <div className="flex flex-col gap-2">
              <label htmlFor="difficulty" className="text-sm text-orange-200">Dificuldade (modo prática)</label>
              <select
                id="difficulty"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
                className="border rounded-xl px-3 py-2 outline-none text-white bg-black/40"
              >
                <option value="easy">Easy — 10 dígitos</option>
                <option value="medium">Medium — 30 dígitos</option>
                <option value="hard">Hard — 60 dígitos</option>
              </select>
            </div>
          )}

          <div className="generate-actions">
            <button
              onClick={generateDigits}
              className="button button-primary"
            >
              Gerar dígitos aleatórios
            </button>
            <button
              onClick={clearAll}
              className="button"
            >
              Limpar
            </button>
          </div>
        </section>

        {/* Opções */}
        <section className="options-section" aria-label="Opções de exibição e voz">
          <label className="flex items-center gap-2 text-orange-200">
            <input
              type="checkbox"
              checked={group6}
              onChange={(e) => setGroup6(e.target.checked)}
            />
            {group6 ? "Exibir em blocos de 6" : "Sem espaçamento"}
          </label>
          <label className="flex items-center gap-2 text-orange-200">
            <input
              type="checkbox"
              checked={!hidden}
              onChange={(e) => setHidden(!e.target.checked)}
            />
            Mostrar número original
          </label>
          <label className="flex items-center gap-2 text-blue-200">
            <input
              type="checkbox"
              checked={autoSpeak}
              onChange={(e) => setAutoSpeak(e.target.checked)}
              disabled={!voiceReady || (!speakSource && !dominicMode && !practiceMode)}
            />
            Auto-falar sequência ({speakRangeLabel})
          </label>
          <div className="flex items-center gap-2 text-blue-200">
            <label htmlFor="speech-rate" className="text-xs">{digitsPerSec} díg/s</label>
            <input
              id="speech-rate"
              aria-label="Velocidade da fala em dígitos por segundo"
              type="range"
              min={1}
              max={10}
              value={digitsPerSec}
              onChange={(e) => setDigitsPerSec(clamp(Number(e.target.value), 1, 10))}
              className="accent-blue-500"
            />
          </div>

          <div className="voice-actions">
            <button onClick={speakNextDigit} disabled={!speakSource || !voiceReady} className="button button-small">Falar próximo dígito</button>
            <span role="status" className="voice-status">{!voiceReady ? "Voz indisponível neste navegador" : speaking ? "Falando…" : ""}</span>
          </div>

          {/* Modo Dominic e seletor de tamanho */}
          <div className="dominic-settings">
            <label className="flex items-center gap-2 text-emerald-200">
              <input
                type="checkbox"
                checked={dominicMode}
                onChange={(e) => setDominicMode(e.target.checked)}
              />
              <span>{dominicHint}</span>
            </label>

            {dominicMode && (
              <div className="flex items-center gap-2 text-emerald-200">
                <label htmlFor="dominic-size" className="text-sm">Tamanho:</label>
                <select
                  id="dominic-size"
                  value={dominicSize}
                  onChange={(e) => setDominicSize(Number(e.target.value))}
                  className="border rounded-xl px-3 py-2 outline-none text-white bg-black/40"
                >
                  <option value={30}>Dominic 30</option>
                  <option value={50}>Dominic 50</option>
                </select>
              </div>
            )}
          </div>

          {!dominicMode && (
            <label className="flex items-center gap-2 text-orange-200">
              <input
                type="checkbox"
                checked={practiceMode}
                onChange={(e) => setPracticeMode(e.target.checked)}
              />
              Modo prática
            </label>
          )}
        </section>

        {/* Mostrador de dígitos (original sempre) */}
        {!hidden && (
          <div className={`sequence-display ${rawDigits ? "" : "is-empty"}`} aria-label="Número original">
            {digitsDisplay || (
              <span>Gere os dígitos para começar…</span>
            )}
          </div>
        )}

        {/* Entrada do usuário — digitação em cima, comparação embaixo */}
        <section className="answer-section" aria-labelledby="answer-label">
          <label id="answer-label" className="answer-label" htmlFor="digit-input">
            Digite o número memorizado{dominicMode ? " (ordem Dominic)" : ""}:
          </label>

          {/* CAMPO DE DIGITAÇÃO (MAIS DESTAQUE) */}
          <input
            id="digit-input"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            disabled={!rawDigits}
            aria-invalid={hasMismatch}
            aria-describedby="answer-help answer-status"
            value={inputValue}
            onChange={handleInputChange}
            spellCheck={false}
            className={`answer-input ${showError ? "has-error" : ""}`}
            placeholder={group6 ? "Você pode usar espaços entre blocos" : "Digite sem espaços"}
          />

          {/* COMPARAÇÃO (MENOS DESTAQUE) */}
          <div className="space-y-1">
            <div className="comparison-heading"><span id="answer-help">Comparação (tempo real)</span><span>{cleanInput.length} / {rawDigits.length || "—"} dígitos</span></div>
            <div
              className={`comparison ${hasMismatch ? "has-error" : isComplete ? "is-correct" : ""}`}
            >
              {inputValue ? <ColoredInput /> : <span className="comparison-placeholder">{rawDigits ? "Sua resposta aparece aqui enquanto você digita." : "A comparação aparece aqui quando o treino começar."}</span>}
            </div>
          </div>

          <p id="answer-status" className={`answer-status ${hasMismatch ? "status-error" : "status-success"}`} role="status">{hasMismatch ? "Há dígitos diferentes. Confira os trechos em vermelho e tente novamente." : isComplete ? "Perfeito! Você digitou todos os dígitos corretamente." : ""}</p>
          <div className="copy-row">
            <button
              onClick={copyDigits}
              disabled={!rawDigits}
              className="button button-small"
            >
              Copiar número original
            </button>
            <span role="status" className="copy-status">{copyStatus}</span>
          </div>
        </section>

        {/* Verificações rápidas */}
        <section className="probes-section" aria-labelledby="probes-title">
          <div className="section-heading">
            <h2 id="probes-title" className="text-lg font-semibold text-emerald-300">Verificações rápidas</h2>
            <button
              onClick={regenerateProbes}
              disabled={!rawDigits}
              className="button button-small button-emerald"
              title="Sortear novas perguntas sem gerar novos dígitos"
            >
              Recriar perguntas
            </button>
          </div>

          {/* 3 perguntas de posição aleatória */}
          <div className="probe-grid">
            {probePositions.length === 0 ? (
              <div className="text-sm text-blue-200 md:col-span-3">
                Gere uma sequência para aparecerem as perguntas.
              </div>
            ) : (
              probePositions.map((pos) => {
                const value = probeInputs[pos] || "";
                const res = probeResults[pos];
                const feedbackClass = res == null ? "" : res ? "is-correct" : "has-error";
                return (
                  <div key={pos} className="flex flex-col gap-1">
                    <label htmlFor={`probe-${pos}`} className="text-xs text-orange-200">
                      Qual o {ordinal(pos)} dígito?
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={1}
                      id={`probe-${pos}`}
                      aria-invalid={res === false}
                      aria-describedby={`probe-result-${pos}`}
                      value={value}
                      onChange={handleProbeChange(pos)}
                      className={`probe-input ${feedbackClass}`}
                    />
                    <span id={`probe-result-${pos}`} className={`probe-result ${res === false ? "status-error" : "status-success"}`} role="status">{res == null ? "" : res ? "Correto" : "Tente novamente"}</span>
                  </div>
                );
              })
            )}
          </div>

          {/* Desafio de subsequência (3 dígitos) */}
          <div className="triplet-section">
            {tripletSeq ? (
              <div className="triplet-content">
                <div className="text-sm text-blue-100">
                  Sequência de 3 dígitos:&nbsp;
                  <span className="font-mono font-semibold text-white">{tripletSeq}</span>
                </div>
                <div className="triplet-question">
                  <label htmlFor="triplet-input" className="text-xs text-orange-200">Em que posição começa?</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    id="triplet-input"
                    aria-invalid={tripletCorrect === false}
                    aria-describedby="triplet-result"
                    value={tripletInput}
                    onChange={handleTripletGuess}
                    className={`triplet-input ${
                      tripletCorrect == null
                        ? ""
                        : tripletCorrect
                        ? "is-correct"
                        : "has-error"
                    }`}
                  />
                  <span className="text-xs text-blue-300">1–{rawDigits.length}</span>
                  <span id="triplet-result" className={`text-xs ${tripletCorrect === false ? "status-error" : "status-success"}`} role="status">{tripletCorrect == null ? "" : tripletCorrect ? "Correto" : "Tente novamente"}</span>
                </div>
              </div>
            ) : (
              <div className="text-sm text-blue-200">
                Gere uma sequência para testar uma subsequência.
              </div>
            )}
          </div>
        </section>

        {/* Timer (sem tentativas e sem acertos/média) */}
        <section className="timer-section" aria-label="Cronômetro">
          <div className="timer-readout">
            <div className="text-xs text-blue-300">Tempo</div>
            <div className="timer-digits">{formatTime(timerMs)}</div>
          </div>
          <div className="timer-actions">
            <button
              onClick={() => setIsTiming(true)}
              disabled={isTiming}
              className="button button-small"
            >
              Iniciar
            </button>
            <button
              onClick={() => setIsTiming(false)}
              disabled={!isTiming}
              className="button button-small"
            >
              Pausar
            </button>
            <button
              onClick={() => setTimerMs(0)}
              disabled={timerMs === 0}
              className="button button-small"
            >
              Zerar
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}
