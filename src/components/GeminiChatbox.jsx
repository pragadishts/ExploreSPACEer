import React, { useState, useEffect, useRef } from "react";

export default function GeminiChatbot({ context }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([
    {
      id: 1,
      sender: "ai",
      text: "Greetings explorer. I am SpaceBot, your cosmic narrator. Ask something brief.",
    },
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

  // ------------------------------
  // 🎙️ Speech + Lifecycle Cleanup
  // ------------------------------
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      try {
        window.speechSynthesis.cancel();
      } catch {}
      if (recognitionRef.current?.stop) {
        try {
          recognitionRef.current.stop();
        } catch {}
      }
    };
  }, []);

  // ------------------------------
  // 🎤 Voice Input Setup
  // ------------------------------
  useEffect(() => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return;

    const r = new SR();
    r.lang = "en-US";
    r.interimResults = false;
    r.maxAlternatives = 1;

    r.onstart = () => setListening(true);
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    r.onresult = (e) => {
      const txt = e.results?.[0]?.[0]?.transcript || "";
      setInput((prev) => (prev ? prev + " " + txt : txt));
    };

    recognitionRef.current = r;
    try {
      window.speechSynthesis.getVoices();
    } catch {}
  }, []);

  // ------------------------------
  // 🧠 SYSTEM PROMPT
  // ------------------------------
  const SYSTEM_PROMPT =
    "You are SpaceBot, an AI agent embedded inside a 3D solar system. " +
    "You automatically understand which planet is being viewed, any meteor simulations, and tour state. " +
    "Answer in 2–3 short sentences, cinematic documentary tone. No lists, no markdown.";

  // ------------------------------
  // 🌌 CONTEXT BUILDER
  // ------------------------------
  function buildContextPrompt() {
    let ctx = "";

    if (context?.focusedPlanetName) {
      ctx += `The user is currently viewing the planet ${context.focusedPlanetName}. `;
    }

    if (context?.neoInfo) {
      ctx += `A near-earth object named ${context.neoInfo.name} is being analyzed. `;
      ctx += `Its relative velocity is ${Number(
        context.neoInfo.relVelKps
      ).toFixed(2)} kilometers per second. `;
    }

    if (context?.guideRunning) {
      ctx += `A guided solar system tour is currently active. `;
    }

    return ctx.trim();
  }

  // ------------------------------
  // 🔊 SPEECH OUTPUT
  // ------------------------------
  function stopSpeaking() {
    if (window.speechSynthesis?.speaking) {
      window.speechSynthesis.cancel();
      setPlayingMessageId(null);
    }
  }

  function playTextForMessage(message) {
    if (!message?.text) return;

    if (window.speechSynthesis.speaking) {
      stopSpeaking();
      return;
    }

    const utter = new SpeechSynthesisUtterance(message.text);
    const voices = window.speechSynthesis.getVoices() || [];
    utter.voice =
      voices.find((v) =>
        /samantha|alex|daniel|serena|paul/i.test(v.name)
      ) || voices[0];

    utter.rate = 1;
    utter.pitch = 1;

    utter.onstart = () => setPlayingMessageId(message.id);
    utter.onend = () => setPlayingMessageId(null);
    utter.onerror = () => setPlayingMessageId(null);

    window.speechSynthesis.speak(utter);
  }

  // ------------------------------
  // 🤖 GEMINI CALL
  // ------------------------------
  async function callGemini(text) {
    if (!text) return "";
    if (!import.meta.env.VITE_GEMINI_API_KEY)
      return "Gemini API key not found.";

    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${import.meta.env.VITE_GEMINI_API_KEY}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  { text: SYSTEM_PROMPT + " " + buildContextPrompt() },
                ],
              },
              {
                parts: [{ text }],
              },
            ],
          }),
        }
      );

      const data = await res.json();
      return (
        data?.candidates?.[0]?.content?.parts?.[0]?.text ||
        "I couldn't find an answer."
      );
    } catch {
      return "Unable to reach the cosmic network right now.";
    }
  }

  // ------------------------------
  // 📤 SEND MESSAGE
  // ------------------------------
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

    let idx = 0;
    const speed = 20;
    const full = aiText;

    const ticker = setInterval(() => {
      idx++;
      setMessages((prev) => {
        const clean = prev.filter((m) => m.id !== tempId);
        return [
          ...clean,
          { id: tempId, sender: "ai-temp", text: full.slice(0, idx) },
        ];
      });

      if (idx >= full.length) {
        clearInterval(ticker);
        setIsTyping(false);
        setMessages((prev) => {
          const clean = prev.filter((m) => m.id !== tempId);
          return [...clean, { id: msgCounter.current++, sender: "ai", text: full }];
        });
      }
    }, speed);
  }

  // ------------------------------
  // 🎧 VOICE INPUT TOGGLE
  // ------------------------------
  function toggleListen() {
    const r = recognitionRef.current;
    if (!r) return alert("Voice input not supported in this browser.");
    listening ? r.stop() : r.start();
  }

  // ------------------------------
  // 🖥️ UI
  // ------------------------------
  return (
    <>
      {/* Floating Toggle */}
      <button
        onClick={() => setOpen((s) => !s)}
        style={{
          position: "fixed",
          bottom: 30,
          right: 20,
          padding: "14px 26px",
          borderRadius: 16,
          background: "rgba(0,255,120,0.15)",
          border: "1px solid rgba(0,255,120,0.5)",
          color: "#00ff9c",
          cursor: "pointer",
          zIndex: 999,
          display: "flex",
          alignItems: "center",
          gap: 10,
        }}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
          <path
            d="M12 2L14.5 9.5L22 12L14.5 14.5L12 22L9.5 14.5L2 12L9.5 9.5Z"
            stroke="#00ff9c"
            strokeWidth="1.5"
          />
        </svg>
        SpaceBot AI
      </button>

      {open && (
        <div
          style={{
            position: "fixed",
            bottom: 100,
            right: 20,
            width: 380,
            height: 560,
            background: "rgba(0,15,5,0.95)",
            border: "1px solid rgba(0,255,120,0.35)",
            borderRadius: 22,
            padding: 16,
            display: "flex",
            flexDirection: "column",
            zIndex: 999,
          }}
        >

          {/* ✅ Example Prompts — NOW ABOVE GREETING */}
          <div
            style={{
              marginBottom: 12,
              padding: "14px 16px",
              borderRadius: 18,
              background:
                "linear-gradient(180deg, rgba(0,255,140,0.16), rgba(0,120,60,0.1))",
              border: "1px solid rgba(0,255,140,0.4)",
              boxShadow: "inset 0 0 18px rgba(0,255,140,0.12)",
              color: "#caffea",
              fontSize: 13,
            }}
          >
            <div style={{ marginBottom: 8, opacity: 0.85 }}>
              Try asking:
            </div>

            {[
              "Describe Saturn like a documentary",
              "Is Earth safe from asteroids?",
              "What makes Mars unique?",
            ].map((p) => (
              <div
                key={p}
                onClick={() => setInput(p)}
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 8,
                  padding: "6px 0",
                  cursor: "pointer",
                }}
              >
                <span style={{ color: "#00ff9c" }}>•</span>
                <span>{p}</span>
              </div>
            ))}
          </div>

          {/* 📨 Messages */}
          <div style={{ flex: 1, overflowY: "auto" }}>
            {messages.map((m) => (
              <div key={m.id} style={{ marginBottom: 12 }}>
                <div
                  style={{
                    padding: 14,
                    borderRadius: 14,
                    background:
                      m.sender === "user"
                        ? "rgba(0,255,120,0.18)"
                        : "rgba(255,255,255,0.08)",
                    color: m.sender === "user" ? "#00ff9c" : "#eafff3",
                  }}
                >
                  {m.text}
                  {m.sender === "ai" && (
                    <span
                      onClick={() =>
                        playingMessageId === m.id
                          ? stopSpeaking()
                          : playTextForMessage(m)
                      }
                      style={{ cursor: "pointer", marginLeft: 10 }}
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                        <path
                          d="M3 10V14H7L12 18V6L7 10H3Z"
                          stroke="#9affd2"
                          strokeWidth="1.5"
                        />
                      </svg>
                    </span>
                  )}
                </div>
              </div>
            ))}
            {isTyping && (
              <div style={{ color: "#00ff9c", fontSize: 13 }}>
                SpaceBot is typing…
              </div>
            )}
          </div>

          {/* ⌨️ Input */}
          <div style={{ display: "flex", gap: 10 }}>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && sendMessage()}
              placeholder="Ask the universe..."
              style={{
                flex: 1,
                padding: 12,
                borderRadius: 14,
                background: "black",
                color: "white",
                border: "1px solid rgba(0,255,120,0.35)",
              }}
            />

            <button onClick={toggleListen}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                <rect
                  x="9"
                  y="2"
                  width="6"
                  height="12"
                  rx="3"
                  stroke="#00ff9c"
                  strokeWidth="1.5"
                />
                <path
                  d="M5 10V12C5 16 9 18 12 18C15 18 19 16 19 12V10"
                  stroke="#00ff9c"
                  strokeWidth="1.5"
                />
              </svg>
            </button>

            <button onClick={sendMessage} disabled={simLoading}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                <path
                  d="M3 12H21M21 12L14 5M21 12L14 19"
                  stroke="#00ff9c"
                  strokeWidth="1.5"
                />
              </svg>
            </button>
          </div>
        </div>
      )}
    </>
  );
}
