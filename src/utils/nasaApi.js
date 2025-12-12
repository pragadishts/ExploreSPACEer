// src/utils/nasaApi.js
// Simple NASA helpers: APOD + (existing) planet position stub
// NOTE: create a .env (or Vite env) with VITE_NASA_API_KEY for production use.
// For quick testing you may use "DEMO_KEY" but it's rate-limited.

const NASA_API_KEY = import.meta.env.VITE_NASA_API_KEY || "6ZwRbUUIiQOmlliUEV2SfYujPSHVS9AuU2AujSYS";

/**
 * Fetch Astronomy Picture of the Day (APOD)
 * Returns: { url, media_type, title, explanation, hdurl? }
 */
export async function getAPOD() {
  try {
    const res = await fetch(
      `https://api.nasa.gov/planetary/apod?api_key=${NASA_API_KEY}`
    );
    if (!res.ok) throw new Error(`APOD fetch error: ${res.status}`);
    const data = await res.json();
    // prefer hdurl when available (usually larger)
    return {
      url: data.hdurl || data.url,
      media_type: data.media_type,
      title: data.title,
      explanation: data.explanation,
      raw: data,
    };
  } catch (err) {
    console.error("getAPOD error:", err);
    // fallback to a static image packaged with app (optional)
    return {
      url: "/assets/textures/default_space.jpg",
      media_type: "image",
      title: "Fallback space",
      explanation: "Falling back to bundled space texture.",
      raw: null,
    };
  }
}

/**
 * Existing stub for planet positions (keeps your current behavior).
 * You might already have a getPlanetPosition function; keep or replace this.
 */
export const PLANET_IDS = {
  mercury: "199",
  venus: "299",
  earth: "399",
  mars: "499",
  jupiter: "599",
  saturn: "699",
  uranus: "799",
  neptune: "899",
};

export async function getPlanetPosition(planetName) {
  // lightweight simulated motion (fast demo-friendly)
  try {
    const t = Date.now() / 100000000;
    const radiusMap = {
      mercury: 8,
      venus: 12,
      earth: 16,
      mars: 22,
      jupiter: 30,
      saturn: 40,
      uranus: 50,
      neptune: 60,
    };
    const r = radiusMap[planetName.toLowerCase()] || 20;
    return {
      x: Math.cos(t * (0.8 / (r * 0.1))) * r,
      y: Math.sin(t * (0.5 / (r * 0.15))) * (r * 0.05), // slight tilt/motion in y
      z: Math.sin(t * (0.8 / (r * 0.1))) * r,
    };
  } catch (err) {
    console.error("getPlanetPosition error:", err);
    return { x: 0, y: 0, z: 0 };
  }
}
