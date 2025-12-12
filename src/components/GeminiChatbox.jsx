import React, { useState, useEffect, useRef } from "react";

export default function GeminiChatbot() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([
    { id: 1, sender: "ai", text: "Greetings explorer. I am SpaceBot, your cosmic narrator. Ask something brief." },
  ]);
  const [input, setInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [listening, setListening] = useState(false);
  const [playingMessageId, setPlayingMessageId] = useState(null);
  const [simLoading, setSimLoading] = useState(false);
  const msgCounter = useRef(2);
  const tempTypingRef = useRef(null);
  const recognitionRef = useRef(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      try { window.speechSynthesis.cancel(); } catch (e) {}
      if (recognitionRef.current && recognitionRef.current.stop) {
        try { recognitionRef.current.stop(); } catch (e) {}
      }
    };
  }, []);

  useEffect(() => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition || null;
    if (SR) {
      const r = new SR();
      r.lang = "en-US";
      r.interimResults = false;
      r.maxAlternatives = 1;
      r.onstart = () => setListening(true);
      r.onend = () => setListening(false);
      r.onerror = () => setListening(false);
      r.onresult = (ev) => {
        const txt = ev.results?.[0]?.[0]?.transcript || "";
        setInput((prev) => (prev ? prev + " " + txt : txt));
      };
      recognitionRef.current = r;
    }
    try { window.speechSynthesis.getVoices(); } catch (e) {}
  }, []);

  const SYSTEM_PROMPT =
    "You are SpaceBot — an expert astrophysics assistant. Reply in at most three short sentences, clear and factual, documentary tone. No lists, no markdown, no long paragraphs.";

  function stopSpeaking() {
    try {
      if (window.speechSynthesis && window.speechSynthesis.speaking) {
        window.speechSynthesis.cancel();
        setPlayingMessageId(null);
      }
    } catch (e) {}
  }

  function playTextForMessage(message) {
    if (!message?.text) return;
    if (window.speechSynthesis && window.speechSynthesis.speaking) {
      stopSpeaking();
      return;
    }
    const utter = new SpeechSynthesisUtterance(message.text);
    const voices = window.speechSynthesis.getVoices() || [];
    const narrator =
      voices.find((v) => /samantha|paul|daniel|alex|serena/i.test(v.name)) || voices[0] || null;
    if (narrator) utter.voice = narrator;
    utter.rate = 1.0;
    utter.pitch = 1.0;
    utter.onstart = () => setPlayingMessageId(message.id);
    utter.onend = () => setPlayingMessageId(null);
    utter.onerror = () => setPlayingMessageId(null);
    window.speechSynthesis.speak(utter);
  }

  async function callGemini(text) {
    if (!text) return "";
    if (!import.meta.env.VITE_GEMINI_API_KEY) return "API key not found. Set VITE_GEMINI_API_KEY in .env";
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${import.meta.env.VITE_GEMINI_API_KEY}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: SYSTEM_PROMPT }] }, { parts: [{ text }] }],
          }),
        }
      );
      const data = await res.json();
      const candidate = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
      return String(candidate).replace(/\*\*/g, "").trim();
    } catch (e) {
      return "Unable to reach the knowledge core right now.";
    }
  }

  async function sendMessage() {
    const trimmed = input.trim();
    if (!trimmed) return;
    const userId = msgCounter.current++;
    setMessages((p) => [...p, { id: userId, sender: "user", text: trimmed }]);
    setInput("");
    setIsTyping(true);
    setSimLoading(true);
    const aiText = await callGemini(trimmed);
    if (!mountedRef.current) return;
    setSimLoading(false);
    const tempId = "temp-" + msgCounter.current++;
    setMessages((p) => [...p, { id: tempId, sender: "ai-temp", text: "" }]);
    tempTypingRef.current = { cancelled: false };
    const full = aiText || "No answer received.";
    let idx = 0;
    const speed = Math.max(6, Math.floor(26 / Math.min(1, Math.max(full.length / 120, 0.5))));
    const ticker = setInterval(() => {
      idx++;
      const part = full.slice(0, idx);
      setMessages((prev) => {
        const withoutTemp = prev.filter((m) => m.id !== tempId);
        return [...withoutTemp, { id: tempId, sender: "ai-temp", text: part }];
      });
      if (idx >= full.length || tempTypingRef.current.cancelled) {
        clearInterval(ticker);
        setIsTyping(false);
        setMessages((prev) => {
          const withoutTemp = prev.filter((m) => m.id !== tempId);
          return [...withoutTemp, { id: msgCounter.current++, sender: "ai", text: full }];
        });
      }
    }, speed);
  }

  function toggleListen() {
    const r = recognitionRef.current;
    if (!r) {
      alert("Voice input not supported in this browser. Use Chrome/Edge for voice input, or configure a backend STT.");
      return;
    }
    if (listening) {
      try { r.stop(); } catch (e) {}
      setListening(false);
    } else {
      try { r.start(); } catch (e) {}
    }
  }

  useEffect(() => {
    const handler = (e) => {
      if (e.key === "Escape") {
        stopSpeaking();
        if (recognitionRef.current && listening) {
          try { recognitionRef.current.stop(); } catch (e) {}
          setListening(false);
        }
        if (tempTypingRef.current) tempTypingRef.current.cancelled = true;
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [listening]);

  return (
    <>
      <style>{`
        .spacebot-scroll { scrollbar-width: thin; scrollbar-color: rgba(0,255,100,0.45) rgba(0,0,0,0.08); }
        .spacebot-scroll::-webkit-scrollbar { width: 6px; }
        .spacebot-scroll::-webkit-scrollbar-track { background: rgba(0,0,0,0.12); border-radius: 6px; }
        .spacebot-scroll::-webkit-scrollbar-thumb { background: linear-gradient(180deg, rgba(0,255,100,0.45), rgba(0,255,100,0.18)); border-radius: 6px; }
      `}</style>

      <button
        onClick={() => setOpen((s) => !s)}
        style={{ position: "fixed", bottom: 30, right: 20, padding: "14px 28px", fontSize: 18, color: "#00ff88", background: "rgba(0,255,100,0.12)", border: "1px solid rgba(0,255,100,0.45)", borderRadius: 14, cursor: "pointer", backdropFilter: "blur(8px)", boxShadow: "0 0 14px rgba(0,255,100,0.8)", display: "flex", alignItems: "center", gap: 10, zIndex: 999 }}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="#00ff88"><path d="M15.5 14h-.79l-.28-.27A6.471 6.471 0 0016 9.5 6.5 6.5 0 109.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"/></svg>
        SpaceBot AI
      </button>

      {open && (
        <div style={{ position: "fixed", bottom: 110, right: 20, width: 380, height: 540, background: "linear-gradient(145deg, rgba(0,20,10,0.92), rgba(0,15,5,0.7))", border: "1px solid rgba(0,255,100,0.35)", borderRadius: 18, backdropFilter: "blur(14px)", boxShadow: "0 0 30px rgba(0,255,100,0.55)", padding: 16, display: "flex", flexDirection: "column", zIndex: 999 }}>
          <div style={{ marginBottom: 12, background: "rgba(0,255,100,0.06)", padding: 12, borderRadius: 12, border: "1px solid rgba(0,255,100,0.18)", color: "#00ff88", fontSize: 14 }}>
            Try asking:
            <ul style={{ marginTop: 8, paddingLeft: 18 }}>
              <li>Why does Mars appear red?</li>
              <li>How did Saturn's rings form?</li>
              <li>Which planet has the fastest winds?</li>
              <li>Tell me a fact about black holes.</li>
            </ul>
          </div>

          <div className="spacebot-scroll" style={{ flex: 1, overflowY: "auto", paddingRight: 8 }}>
            {messages.map((m) => (
              <div key={m.id} style={{ marginBottom: 14, textAlign: m.sender === "user" ? "right" : "left" }}>
                <div style={{ position: "relative", display: "inline-block", maxWidth: "82%", padding: "12px 16px", borderRadius: 14, background: m.sender === "user" ? "rgba(0,255,100,0.18)" : "rgba(255,255,255,0.06)", boxShadow: m.sender === "user" ? "0 0 10px rgba(0,255,100,0.28)" : "0 0 8px rgba(255,255,255,0.06)", color: m.sender === "user" ? "#00ff88" : "#d9ffe7", fontSize: 14, lineHeight: 1.45 }}>
                  {m.text}
                  {m.sender === "ai" && (
                    <svg onClick={() => { if (playingMessageId === m.id) stopSpeaking(); else playTextForMessage(m); }} width="20" height="20" viewBox="0 0 24 24" fill="#00ff88" style={{ position: "absolute", top: 8, right: 8, cursor: "pointer", filter: playingMessageId === m.id ? "drop-shadow(0 0 8px #00ff88)" : "none" }}>
                      <path d="M3 10v4h4l5 5V5l-5 5H3zm13.5 2c0-1.77-.77-3.29-2-4.29v8.58c1.23-1 2-2.52 2-4.29zm2.5 0c0 3.04-1.23 5.64-3.17 7.54l1.41 1.41C19.07 18.9 21 15.65 21 12s-1.93-6.9-4.76-9.95l-1.41 1.41C17.77 6.36 19 8.96 19 12z"/></svg>
                  )}
                </div>
              </div>
            ))}

            {isTyping && <div style={{ color: "#00ff88", fontSize: 13, opacity: 0.95, marginTop: 6 }}>SpaceBot is typing…</div>}
          </div>

          <div style={{ display: "flex", gap: 8, marginTop: 12, alignItems: "center" }}>
            <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask SpaceBot..." onKeyDown={(e) => e.key === "Enter" && sendMessage()} style={{ flex: 1, padding: 12, borderRadius: 12, border: "1px solid rgba(0,255,100,0.28)", background: "rgba(0,0,0,0.5)", color: "white", fontSize: 14, outline: "none" }} />

            <button onClick={toggleListen} style={{ padding: "10px 12px", borderRadius: 10, border: listening ? "1px solid rgba(0,255,100,0.9)" : "1px solid rgba(0,255,100,0.28)", background: listening ? "rgba(0,255,100,0.18)" : "rgba(0,0,0,0.45)", color: listening ? "#00110a" : "#00ff88", cursor: "pointer", boxShadow: listening ? "0 0 10px rgba(0,255,100,0.7)" : "none" }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill={listening ? "#00110a" : "#00ff88"}><path d="M12 14a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3zM19 11a1 1 0 1 0-2 0 5 5 0 0 1-10 0 1 1 0 0 0-2 0 7 7 0 0 0 6 6.92V21h-3a1 1 0 1 0 0 2h8a1 1 0 1 0 0-2h-3v-3.08A7 7 0 0 0 19 11z"/></svg>
            </button>

            <button onClick={sendMessage} disabled={simLoading} style={{ padding: "10px 16px", borderRadius: 12, background: "linear-gradient(180deg, rgba(0,255,100,0.22), rgba(0,255,100,0.14))", border: "1px solid rgba(0,255,100,0.45)", color: "#00ff88", cursor: "pointer", fontSize: 15, boxShadow: "0 0 8px rgba(0,255,100,0.36)" }}>
              Send
            </button>
          </div>
        </div>
      )}
    </>
  );
}
