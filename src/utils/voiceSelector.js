// utils/voiceSelector.js
export function getBestUSVoice() {
  return new Promise((resolve) => {
    let voices = speechSynthesis.getVoices();

    // If voices not loaded yet, wait for them
    if (!voices.length) {
      speechSynthesis.onvoiceschanged = () => {
        voices = speechSynthesis.getVoices();
        resolve(selectVoice(voices));
      };
    } else {
      resolve(selectVoice(voices));
    }
  });
}

function selectVoice(voices) {
  const preferred = [
    "Google US English",
    "Google US English Female",
    "Samantha",
    "Alex",
    "Microsoft Aria Online (Natural)",
    "Microsoft Guy Online (Natural)",
  ];

  // Pick the first matching high-quality voice
  for (const name of preferred) {
    const match = voices.find(v => v.name.includes(name));
    if (match) return match;
  }

  // Fallback: any American English voice
  return voices.find(v => v.lang === "en-US") || voices[0];
}
