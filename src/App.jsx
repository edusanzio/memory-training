import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import confetti from "canvas-confetti";

// Modo Dominic com FALA NORMAL (1→N) e VALIDAÇÃO Dominic:
// - 30 dígitos: 1..18 + 30..19
// - 50 dígitos: 1..30 + 50..31

export default function MemorizadorPAO() {
  // Configurações básicas
  const [qtd, setQtd] = useState(30);
  const [rawDigits, setRawDigits] = useState(""); // sequência original gerada
  const [group6, setGroup6] = useState(true);
  const [hidden, setHidden] = useState(false);

  // Entrada/voz
  const [inputValue, setInputValue] = useState("");
  const [speakCursor, setSpeakCursor] = useState(0); // cursor da fala
  const [speaking, setSpeaking] = useState(false);
  const [voiceReady, setVoiceReady] = useState(false);
  const voicesRef = useRef(null);

  // Feedback visual
  const [showSuccess, setShowSuccess] = useState(false);
  const [showError, setShowError] = useState(false);

  // Timer
  const [timerMs, setTimerMs] = useState(0);
  const [isTiming, setIsTiming] = useState(false);

  // Modo prática
  const [practiceMode, setPracticeMode] = useState(false);
  const [difficulty, setDifficulty] = useState("easy"); // easy | medium | hard

  // Auto-fala
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [digitsPerSec, setDigitsPerSec] = useState(2);
  const autoSpeakId = useRef(null);

  // Modo Dominic
  const [dominicMode, setDominicMode] = useState(true);
  const [dominicSize, setDominicSize] = useState(30); // 30 | 50

  // Verificações aleatórias
  const [probePositions, setProbePositions] = useState([]); // ex.: [13, 25, 7]
  const [probeInputs, setProbeInputs] = useState({});       // { [pos]: "dígito" }
  const [probeResults, setProbeResults] = useState({});     // { [pos]: true/false/null }

  const [tripletSeq, setTripletSeq] = useState("");         // "XYZ"
  const [tripletStart, setTripletStart] = useState(null);   // posição 1-based correta
  const [tripletInput, setTripletInput] = useState("");     // resposta do usuário
  const [tripletCorrect, setTripletCorrect] = useState(null);

  // ===== Utilitários =====
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const formatTime = (ms) => {
    const total = Math.floor(ms / 10); // centésimos
    const cs = total % 100;
    const s = Math.floor(total / 100) % 60;
    const m = Math.floor(total / 6000);
    const pad = (n, len = 2) => n.toString().padStart(len, "0");
    return `${pad(m)}:${pad(s)}.${pad(cs)}`;
  };
  const ordinal = (n) => `${n}°`;

  // Monta a sequência de validação no padrão Dominic, baseada no tamanho real gerado
  const dominicSequenceFrom = (raw) => {
    const n = raw.length;
    if (n === 30) {
      const first = raw.slice(0, 18);
      const tail = raw.slice(18, 30).split("").reverse().join("");
      return first + tail; // 1..18 + 30..19
    }
    if (n === 50) {
      const first = raw.slice(0, 30);
      const tail = raw.slice(30, 50).split("").reverse().join("");
      return first + tail; // 1..30 + 50..31
    }
    // fallback (se por algum motivo gerar outro tamanho)
    return raw;
  };

  // ===== Voz =====
  useEffect(() => {
    if (typeof window === "undefined") return;
    const loadVoices = () => {
      voicesRef.current =
        window.speechSynthesis && window.speechSynthesis.getVoices
          ? window.speechSynthesis.getVoices()
          : null;
      setVoiceReady(true);
    };
    loadVoices();
    if (window.speechSynthesis) window.speechSynthesis.onvoiceschanged = loadVoices;
    return () => {
      if (window && window.speechSynthesis) window.speechSynthesis.onvoiceschanged = null;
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
      const savedQtd = localStorage.getItem("memorizador-qtd");
      const savedGroup6 = localStorage.getItem("memorizador-group6");
      const savedPractice = localStorage.getItem("memorizador-practice");
      const savedDiff = localStorage.getItem("memorizador-difficulty");
      const savedAuto = localStorage.getItem("memorizador-autospeak");
      const savedRate = localStorage.getItem("memorizador-dps");
      const savedDominic = localStorage.getItem("memorizador-dominic");
      const savedDominicSize = localStorage.getItem("memorizador-dominic-size");
      if (savedQtd) setQtd(Number(savedQtd));
      if (savedGroup6) setGroup6(savedGroup6 === "true");
      if (savedPractice) setPracticeMode(savedPractice === "true");
      if (savedDiff && ["easy", "medium", "hard"].includes(savedDiff)) setDifficulty(savedDiff);
      if (savedAuto) setAutoSpeak(savedAuto === "true");
      if (savedRate) setDigitsPerSec(clamp(Number(savedRate) || 2, 1, 10));
      if (savedDominic) setDominicMode(savedDominic === "true");
      if (savedDominicSize) {
        const v = Number(savedDominicSize);
        setDominicSize(v === 50 ? 50 : 30);
      }
    } catch {}
  }, []);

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
    } catch {}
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
    const correct = val !== "" && rawDigits[pos - 1] === val;   // sempre na sequência ORIGINAL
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
  const resolveQtd = () => {
    if (dominicMode) return dominicSize; // 30 ou 50 para Dominic
    if (!practiceMode) return clamp(Number(qtd) || 0, 1, 10000);
    if (difficulty === "easy") return 10;
    if (difficulty === "medium") return 30;
    return 60; // hard
  };

  const generateDigits = () => {
    const n = resolveQtd();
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
    setShowSuccess(false);
    setShowError(false);
    setIsTiming(true);
    setTimerMs(0);

    // Verificações aleatórias com base na nova sequência
    buildProbesFromDigits(out);
  };

  const resetSequence = () => {
    setSpeakCursor(0);
  };

  const clearAll = () => {
    setRawDigits("");
    setInputValue("");
    setSpeakCursor(0);
    setIsTiming(false);
    setTimerMs(0);
    setShowSuccess(false);
    setShowError(false);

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
      const isTyping = tag === "INPUT" || tag === "TEXTAREA";
      if (isTyping) return;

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
  }, [speakNextDigit]);

  // ===== Entrada do usuário (validação usa ordem Dominic se ativado) =====
  const handleInputChange = (e) => {
    const val = e.target.value;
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
      setShowSuccess(true);
      try {
        confetti({ particleCount: 200, spread: 100 });
      } catch {}
      setTimeout(() => setShowSuccess(false), 2000);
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
          if (ch === " ")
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

  const dominicHint =
    rawDigits.length === 50
      ? "Modo Dominic 50 (lembrar: 1–30, depois 50→31)"
      : "Modo Dominic 30 (lembrar: 1–18, depois 30→19)";

  return (
    <div className="min-h-screen w-full bg-gradient-to-br from-blue-500 via-black to-orange-400 text-white flex items-center justify-center p-6">
      <div
        className={`w-full max-w-3xl bg-black/80 rounded-2xl shadow-xl p-6 md:p-8 space-y-6 ring-4 ring-white/20 ring-inset ${
          showError ? "animate-shake" : ""
        }`}
      >
        {/* Header */}
        <header className="flex items-center justify-between gap-4">
          <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-orange-300">
            Memorizador de Dígitos (PAO)
          </h1>
          <div className="flex flex-col items-end text-xs md:text-sm text-blue-200">
            <span>Espaço: falar próximo dígito ({speakRangeLabel})</span>
            <span>Enter: gerar dígitos</span>
          </div>
        </header>

        {/* Controles principais */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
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
              <label className="text-sm text-orange-200">Dificuldade (modo prática)</label>
              <select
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

          <div className="flex items-end gap-3">
            <button
              onClick={generateDigits}
              className="bg-blue-600 text-white rounded-xl px-4 py-3 font-medium hover:bg-blue-500 flex-1"
            >
              Gerar dígitos aleatórios
            </button>
            <button
              onClick={clearAll}
              className="border border-white/40 text-white rounded-xl px-4 py-3 font-medium hover:bg-white/10"
            >
              Limpar
            </button>
          </div>
        </section>

        {/* Opções */}
        <section className="flex flex-wrap items-center gap-6">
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
              checked={hidden}
              onChange={(e) => setHidden(e.target.checked)}
            />
            {hidden ? "Número original escondido" : "Mostrar número original"}
          </label>
          <label className="flex items-center gap-2 text-blue-200">
            <input
              type="checkbox"
              checked={autoSpeak}
              onChange={(e) => setAutoSpeak(e.target.checked)}
              disabled={!speakSource && !dominicMode && !practiceMode}
            />
            Auto-falar sequência ({speakRangeLabel})
          </label>
          <div className="flex items-center gap-2 text-blue-200">
            <span className="text-xs">{digitsPerSec} díg/s</span>
            <input
              type="range"
              min={1}
              max={10}
              value={digitsPerSec}
              onChange={(e) => setDigitsPerSec(clamp(Number(e.target.value), 1, 10))}
              className="accent-blue-500"
            />
          </div>

          {/* Modo Dominic e seletor de tamanho */}
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2 text-emerald-200">
              <input
                type="checkbox"
                checked={dominicMode}
                onChange={(e) => setDominicMode(e.target.checked)}
              />
              {dominicHint}
            </label>

            {dominicMode && (
              <div className="flex items-center gap-2 text-emerald-200">
                <span className="text-sm">Tamanho:</span>
                <select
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
          <div className="rounded-2xl border border-orange-400 bg-black/40 p-4 font-mono text-lg tracking-wide">
            {digitsDisplay || (
              <span className="text-neutral-400">Gere os dígitos para começar…</span>
            )}
          </div>
        )}

        {/* Entrada do usuário — digitação em cima, comparação embaixo */}
        <section className="space-y-3">
          <label className="text-orange-200" htmlFor="digit-input">
            Digite o número memorizado{dominicMode ? " (ordem Dominic)" : ""}:
          </label>

          {/* CAMPO DE DIGITAÇÃO (MAIS DESTAQUE) */}
          <input
            id="digit-input"
            type="text"
            value={inputValue}
            onChange={handleInputChange}
            spellCheck={false}
            className="w-full rounded-xl px-4 py-3 text-white bg-black/60 font-mono text-xl tracking-widest border-2 border-orange-400 focus:outline-none focus:ring-2 focus:ring-orange-300"
            placeholder={group6 ? "Você pode usar espaços entre blocos" : "Digite sem espaços"}
          />

          {/* COMPARAÇÃO (MENOS DESTAQUE) */}
          <div className="space-y-1">
            <div className="text-xs text-blue-200">Comparação (tempo real)</div>
            <div
              className={`w-full rounded-xl px-3 py-2 bg-black/30 border ${
                showError ? "border-red-400" : "border-white/20"
              } min-h-[3rem] font-mono text-base`}
            >
              <ColoredInput />
            </div>
          </div>

          <div className="flex gap-3">
            <button
              onClick={() =>
                navigator.clipboard &&
                navigator.clipboard.writeText &&
                navigator.clipboard.writeText(rawDigits).catch(() => {})
              }
              disabled={!rawDigits}
              className="border border-white/40 text-white rounded-xl px-4 py-2 font-medium disabled:opacity-40 hover:bg-white/10"
            >
              Copiar número original
            </button>
          </div>
        </section>

        {/* Verificações rápidas */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-emerald-300">Verificações rápidas</h2>
            <button
              onClick={regenerateProbes}
              disabled={!rawDigits}
              className="px-3 py-2 rounded-lg border border-emerald-400 text-emerald-300 hover:bg-emerald-400/10 disabled:opacity-40"
              title="Sortear novas perguntas sem gerar novos dígitos"
            >
              Recriar perguntas
            </button>
          </div>

          {/* 3 perguntas de posição aleatória */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {probePositions.length === 0 ? (
              <div className="text-sm text-blue-200 md:col-span-3">
                Gere uma sequência para aparecerem as perguntas.
              </div>
            ) : (
              probePositions.map((pos) => {
                const value = probeInputs[pos] || "";
                const res = probeResults[pos];
                const border =
                  res == null
                    ? "border-white/30"
                    : res
                    ? "border-green-400"
                    : "border-red-400";
                return (
                  <div key={pos} className="flex flex-col gap-1">
                    <label className="text-xs text-orange-200">
                      Qual o {ordinal(pos)} dígito?
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={1}
                      value={value}
                      onChange={handleProbeChange(pos)}
                      className={`w-full rounded-lg px-2 py-2 bg-black/40 font-mono text-center border ${border}`}
                    />
                  </div>
                );
              })
            )}
          </div>

          {/* Desafio de subsequência (3 dígitos) */}
          <div className="rounded-xl bg-black/30 border border-white/10 p-3">
            {tripletSeq ? (
              <div className="flex flex-col md:flex-row md:items-center gap-3">
                <div className="text-sm text-blue-100">
                  Sequência de 3 dígitos:&nbsp;
                  <span className="font-mono font-semibold text-white">{tripletSeq}</span>
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-xs text-orange-200">Em que posição começa?</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    value={tripletInput}
                    onChange={handleTripletGuess}
                    className={`rounded-lg px-2 py-2 bg-black/40 font-mono w-28 border ${
                      tripletCorrect == null
                        ? "border-white/30"
                        : tripletCorrect
                        ? "border-green-400"
                        : "border-red-400"
                    }`}
                  />
                  <span className="text-xs text-blue-300">1–{rawDigits.length}</span>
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
        <section className="grid grid-cols-1 gap-3 text-sm text-blue-100">
          <div className="rounded-xl bg-black/40 p-3 border border-white/10">
            <div className="text-xs text-blue-300">Tempo</div>
            <div className="text-2xl font-mono">{formatTime(timerMs)}</div>
            <div className="mt-2 flex gap-2">
              <button
                onClick={() => setIsTiming(true)}
                className="px-3 py-1 rounded-lg bg-white/10 hover:bg-white/20"
              >
                Iniciar
              </button>
              <button
                onClick={() => setIsTiming(false)}
                className="px-3 py-1 rounded-lg bg-white/10 hover:bg-white/20"
              >
                Pausar
              </button>
              <button
                onClick={() => setTimerMs(0)}
                className="px-3 py-1 rounded-lg bg-white/10 hover:bg-white/20"
              >
                Zerar
              </button>
            </div>
          </div>
        </section>

        {/* Sucesso */}
        {showSuccess && (
          <div className="rounded-xl border border-green-400 bg-green-500/10 text-green-300 p-3">
            Perfeito! Você digitou todos os dígitos corretamente. 🎉
          </div>
        )}
      </div>

      {/* Pequena animação de shake */}
      <style>{`
        .animate-shake { animation: shake 0.15s linear 1; }
        @keyframes shake {
          0% { transform: translateX(0); }
          25% { transform: translateX(-4px); }
          50% { transform: translateX(4px); }
          75% { transform: translateX(-2px); }
          100% { transform: translateX(0); }
        }
      `}</style>
    </div>
  );
}
