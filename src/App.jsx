import React, { useEffect, useMemo, useRef, useState, useCallback } from "react";
import confetti from "canvas-confetti";

export default function MemorizadorPAO() {
  const [qtd, setQtd] = useState(30);
  const [rawDigits, setRawDigits] = useState("");
  const [group6, setGroup6] = useState(true);
  const [cursor, setCursor] = useState(0);
  const [speaking, setSpeaking] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [inputValue, setInputValue] = useState("");
  const [voiceReady, setVoiceReady] = useState(false);
  const voicesRef = useRef(null);
  const [showSuccess, setShowSuccess] = useState(false);
  const [showError, setShowError] = useState(false);

  // Adicionar estatísticas
  const [stats, setStats] = useState({
    totalAttempts: 0,
    successfulAttempts: 0,
    averageTime: 0
  });

  // Adicionar timer
  const [timer, setTimer] = useState(0);
  const [isTiming, setIsTiming] = useState(false);

  // Adicionar modo de prática
  const [practiceMode, setPracticeMode] = useState(false);
  const [difficulty, setDifficulty] = useState('easy'); // easy, medium, hard

  useEffect(() => {
    const loadVoices = () => {
      voicesRef.current = window.speechSynthesis.getVoices();
      setVoiceReady(true);
    };
    loadVoices();
    if (typeof window !== "undefined") {
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }
  }, []);

  // Salvar configurações no localStorage
  useEffect(() => {
    const savedQtd = localStorage.getItem('memorizador-qtd');
    const savedGroup6 = localStorage.getItem('memorizador-group6');
    if (savedQtd) setQtd(Number(savedQtd));
    if (savedGroup6) setGroup6(savedGroup6 === 'true');
  }, []);

  useEffect(() => {
    localStorage.setItem('memorizador-qtd', qtd.toString());
    localStorage.setItem('memorizador-group6', group6.toString());
  }, [qtd, group6]);

  const digitsDisplay = useMemo(() => {
    if (!rawDigits) return "";
    if (!group6) return rawDigits;
    return rawDigits.replace(/(.{6})/g, "$1 ").trim();
  }, [rawDigits, group6]);

  const generateDigits = () => {
    const n = Math.max(1, Math.min(10000, Number(qtd) || 0));
    let out = "";
    const cryptoOK = typeof window !== "undefined" && !!window.crypto?.getRandomValues;
    if (cryptoOK) {
      const chunk = 1024;
      let remaining = n;
      while (remaining > 0) {
        const size = Math.min(remaining, chunk);
        const arr = new Uint32Array(size);
        window.crypto.getRandomValues(arr);
        for (let i = 0; i < size; i++) {
          out += String(arr[i] % 10);
        }
        remaining -= size;
      }
    } else {
      for (let i = 0; i < n; i++) out += Math.floor(Math.random() * 10).toString();
    }
    setRawDigits(out);
    setCursor(0);
    setInputValue("");
  };

  const pickVoice = () => {
    const list = voicesRef.current || [];
    const ptbr = list.find(v => v.lang?.toLowerCase().startsWith("pt-br"));
    const pt = list.find(v => v.lang?.toLowerCase().startsWith("pt"));
    return ptbr || pt || list[0] || null;
  };

  const speak = (text) => {
    if (!text) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const v = pickVoice();
    if (v) u.voice = v;
    u.rate = 1.0;
    u.pitch = 1.0;
    u.onstart = () => setSpeaking(true);
    u.onend = () => setSpeaking(false);
    window.speechSynthesis.speak(u);
  };

  const speakNextDigit = useCallback(() => {
    if (!rawDigits) return;
    if (cursor >= rawDigits.length) {
      speak("Fim da lista");
      return;
    }
    const d = rawDigits[cursor];
    speak(d);
    setCursor(c => Math.min(c + 1, rawDigits.length));
  }, [rawDigits, cursor, speak]);

  const resetSequence = () => setCursor(0);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.code === "Space") {
        e.preventDefault();
        speakNextDigit();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [rawDigits, cursor, speakNextDigit]);

  const handleInputChange = (e) => {
    const val = e.target.value;
    const cleanRaw = rawDigits;
    const cleanVal = val.replace(/\s/g, "");
    setInputValue(val);
    
    if (cleanVal === cleanRaw) {
      setShowSuccess(true);
      confetti({ particleCount: 200, spread: 100 });
      setTimeout(() => setShowSuccess(false), 3000);
    }
  };

  const getColoredInput = () => {
    const cleanRaw = rawDigits;
    const chars = inputValue.split("");
    return chars.map((ch, idx) => {
      const cleanIdx = inputValue.slice(0, idx + 1).replace(/\s/g, "").length - 1;
      const correct = ch === " " || cleanRaw[cleanIdx] === ch;
      return (
        <span key={idx} style={{ color: ch === " " ? "white" : correct ? "#4ade80" : "#f87171" }}>{ch}</span>
      );
    });
  };

  return (
    <div className="min-h-screen w-full bg-linear-to-br from-blue-500 via-black to-orange-400 text-white flex items-center justify-center p-6">
      <div className="w-full max-w-3xl bg-black/80 rounded-2xl shadow-xl p-6 md:p-8 space-y-6 ring-4 ring-white/20 ring-inset">
        <header className="flex items-center justify-between gap-4">
          <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-orange-300">Memorizador de Dígitos (PAO)</h1>
          <span className="text-xs md:text-sm text-blue-200">Barra de espaço: fala próximo dígito</span>
        </header>

        <section className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
          <div className="flex flex-col gap-2">
            <label htmlFor="qtd" className="text-sm text-orange-200">Quantos dígitos??</label>
            <input
              id="qtd"
              type="number"
              min={1}
              max={10000}
              value={qtd}
              onChange={e => setQtd(Number(e.target.value))}
              className="border rounded-xl px-3 py-2 outline-none text-white bg-black/40"
            />
          </div>

          <button
            onClick={generateDigits}
            className="bg-blue-600 text-white rounded-xl px-4 py-3 font-medium hover:bg-blue-500"
          >
            Gerar dígitos aleatórios
          </button>
        </section>

        <section className="flex items-center gap-6">
          <label className="flex items-center gap-2 text-orange-200">
            <input type="checkbox" checked={group6} onChange={e => setGroup6(e.target.checked)} />
            {group6 ? "Juntar" : "Separar"}
          </label>
          <label className="flex items-center gap-2 text-orange-200">
            <input type="checkbox" id="hide" checked={hidden} onChange={e => setHidden(e.target.checked)} />
            Esconder número original
          </label>
        </section>

        {!hidden && (
          <div className="rounded-2xl border border-orange-400 bg-black/40 p-4 font-mono text-lg tracking-wide">
            {digitsDisplay || <span className="text-neutral-400">Gere os dígitos para começar…</span>}
          </div>
        )}

        <section className="space-y-3">
          <label className="text-orange-200">Digite o número memorizado:</label>
          <div className="w-full rounded-xl px-3 py-2 bg-black/40 border border-white min-h-[3rem]">
            {getColoredInput()}
          </div>
          <input
            type="text"
            value={inputValue}
            onChange={handleInputChange}
            className="w-full rounded-xl px-3 py-2 text-white bg-black/40 mt-2"
          />
        </section>

        <section className="flex flex-wrap items-center gap-3">
          <button
            onClick={speakNextDigit}
            disabled={!rawDigits}
            aria-label="Falar próximo dígito"
            className="bg-blue-600 text-white rounded-xl px-4 py-3 font-medium disabled:opacity-40 hover:bg-blue-500"
          >
            Falar próximo dígito
          </button>
          <button
            onClick={resetSequence}
            disabled={!rawDigits}
            className="border border-orange-400 text-orange-300 rounded-xl px-4 py-3 font-medium disabled:opacity-40 hover:bg-orange-400 hover:text-black"
          >
            Reiniciar sequência
          </button>
          <span className="text-sm text-orange-200">{voiceReady ? "Voz carregada" : "Carregando voz…"}</span>
          {speaking && <span className="text-sm text-blue-200">Falando…</span>}
        </section>
      </div>
    </div>
  );
}
