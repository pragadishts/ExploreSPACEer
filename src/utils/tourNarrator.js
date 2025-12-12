import { getBestUSVoice } from "./voiceSelector";

export async function speakLine(text, rate = 1.02) {
  const voice = await getBestUSVoice();
  const utter = new SpeechSynthesisUtterance(text);

  utter.voice = voice;
  utter.rate = rate;           // Slightly slower for cinematic feel
  utter.pitch = 1;             // Neutral
  utter.volume = 1;            // Full volume

  return new Promise((resolve) => {
    utter.onend = resolve;
    speechSynthesis.speak(utter);
  });
}
