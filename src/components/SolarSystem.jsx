import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { getAPOD } from "../utils/nasaApi";
import GeminiChatbot from "./GeminiChatbox";
import { speakLine } from "../utils/tourNarrator";

function computeMeteorEnergy(neo, relativeVelocityKps) {
  const diamMin = neo?.estimated_diameter?.meters?.estimated_diameter_min || 0;
  const diamMax = neo?.estimated_diameter?.meters?.estimated_diameter_max || diamMin || 0.1;
  const diam = (diamMin + diamMax) / 2;
  const radius = diam / 2;
  const volume = (4 / 3) * Math.PI * Math.pow(radius, 3);
  const density = 3000;
  const mass = volume * density;
  const v = (Number(relativeVelocityKps) || 0) * 1000;
  const energyJ = 0.5 * mass * v * v;
  const megatons = energyJ / 4.184e15;
  return { massKg: mass, energyJ, megatons, diameterMeters: diam };
}

export default function SolarSystem({ onPlanetClick }) {
  const mountRef = useRef(null);
  const [orbitEnabled, setOrbitEnabled] = useState(true);
  const orbitEnabledRef = useRef(orbitEnabled);
  const [focusedPlanetName, setFocusedPlanetName] = useState(null);
  const planetRefs = useRef({});
  const [neoInfo, setNeoInfo] = useState(null);
  const [simLoading, setSimLoading] = useState(false);
  const [simulationMessage, setSimulationMessage] = useState(null);
  const [guideRunning, setGuideRunning] = useState(false);
  const guideStopFlag = useRef(false);

  useEffect(() => {
    orbitEnabledRef.current = orbitEnabled;
  }, [orbitEnabled]);

  const planetFacts = {
    mercury: { name: "Mercury", description: "Smallest planet and closest to the Sun.", moons: "0", diameter: "4,879 km", orbitalPeriod: "88 days", temperature: "167°C", distanceFromSun: "57.9 million km", axialTilt: "0.03°" },
    venus: { name: "Venus", description: "Hottest planet with a dense CO₂ atmosphere.", moons: "0", diameter: "12,104 km", orbitalPeriod: "225 days", temperature: "464°C", distanceFromSun: "108.2 million km", axialTilt: "177.3°" },
    earth: { name: "Earth", description: "Our home planet and the only known world with life.", moons: "1 (Moon)", diameter: "12,742 km", orbitalPeriod: "365 days", temperature: "15°C", distanceFromSun: "149.6 million km", axialTilt: "23.5°" },
    mars: { name: "Mars", description: "Known as the Red Planet.", moons: "2 (Phobos, Deimos)", diameter: "6,779 km", orbitalPeriod: "687 days", temperature: "-65°C", distanceFromSun: "227.9 million km", axialTilt: "25°" },
    jupiter: { name: "Jupiter", description: "Largest planet in the solar system.", moons: "95 confirmed", diameter: "139,820 km", orbitalPeriod: "12 years", temperature: "-110°C", distanceFromSun: "778.3 million km", axialTilt: "3.1°" },
    saturn: { name: "Saturn", description: "Famous for its bright and icy rings.", moons: "146 confirmed", diameter: "116,460 km", orbitalPeriod: "29 years", temperature: "-140°C", distanceFromSun: "1.43 billion km", axialTilt: "26.7°" },
    uranus: { name: "Uranus", description: "An ice giant that rotates on its side.", moons: "28", diameter: "50,724 km", orbitalPeriod: "84 years", temperature: "-195°C", distanceFromSun: "2.87 billion km", axialTilt: "97.8°" },
    neptune: { name: "Neptune", description: "Farthest known planet, deep blue in color.", moons: "16", diameter: "49,244 km", orbitalPeriod: "165 years", temperature: "-200°C", distanceFromSun: "4.5 billion km", axialTilt: "28.3°" },
    sun: { name: "Sun", description: "A G-type main-sequence star powering the solar system.", moons: "N/A", diameter: "1,392,700 km", orbitalPeriod: "—", temperature: "5505°C", distanceFromSun: "—", axialTilt: "7.25°" }
  };
  useEffect(() => {
    const mount = mountRef.current;
    const width = mount?.clientWidth || window.innerWidth;
    const height = mount?.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 5000);
    camera.position.set(0, 55, 220);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(window.devicePixelRatio || 1);
    mount.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.04;
    controls.minDistance = 10;
    controls.maxDistance = 2000;
    planetRefs.current.controls = controls;

    scene.add(new THREE.AmbientLight(0xffffff, 0.45));
    const sunLight = new THREE.PointLight(0x99ffcc, 6.5, 5000);
    sunLight.position.set(0, 0, 0);
    scene.add(sunLight);

    const loader = new THREE.TextureLoader();
    const textures = {
      sun: loader.load("/assets/textures/2k_sun.jpg"),
      mercury: loader.load("/assets/textures/2k_mercury.jpg"),
      venus: loader.load("/assets/textures/2k_venus_surface.jpg"),
      earth: loader.load("/assets/textures/2k_earth_daymap.jpg"),
      mars: loader.load("/assets/textures/2k_mars.jpg"),
      jupiter: loader.load("/assets/textures/2k_jupiter.jpg"),
      saturn: loader.load("/assets/textures/2k_saturn.jpg"),
      saturnRings: loader.load("/assets/textures/2k_saturn_ring_alpha.png"),
      uranus: loader.load("/assets/textures/2k_uranus.jpg"),
      neptune: loader.load("/assets/textures/2k_neptune.jpg")
    };

    const sun = new THREE.Mesh(
      new THREE.SphereGeometry(12, 64, 64),
      new THREE.MeshBasicMaterial({
        map: textures.sun,
        emissive: 0x00ff88,
        emissiveIntensity: 4.2
      })
    );
    sun.name = "sun";
    scene.add(sun);
    planetRefs.current.sun = sun;

    const starGeometry = new THREE.BufferGeometry();
    const starCount = 4000;
    const positions = new Float32Array(starCount * 3);
    for (let i = 0; i < positions.length; i++) positions[i] = (Math.random() - 0.5) * 4000;
    starGeometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const stars = new THREE.Points(starGeometry, new THREE.PointsMaterial({ color: 0xffffff, size: 1.3 }));
    scene.add(stars);

    (async () => {
      try {
        const apod = await getAPOD();
        if (apod?.media_type === "image") {
          loader.load(apod.url, (tex) => {
            const sky = new THREE.Mesh(
              new THREE.SphereGeometry(2000, 64, 64),
              new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide })
            );
            scene.add(sky);
          });
        }
      } catch (e) {}
    })();

    const orbits = { mercury: 18, venus: 30, earth: 42, mars: 55, jupiter: 75, saturn: 100, uranus: 130, neptune: 160 };

    const orbitSpeeds = { mercury: 0.007, venus: 0.005, earth: 0.004, mars: 0.003, jupiter: 0.002, saturn: 0.0016, uranus: 0.0012, neptune: 0.001 };

    const orbitAngles = {};
    Object.keys(orbits).forEach((k) => (orbitAngles[k] = 0));

    function makePlanet(size, texture, name) {
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(size, 64, 64),
        new THREE.MeshStandardMaterial({
          map: texture,
          emissive: 0x002222,
          emissiveIntensity: 0.25,
          metalness: 0.15,
          roughness: 0.65
        })
      );
      mesh.name = name;
      scene.add(mesh);
      planetRefs.current[name] = mesh;
      return mesh;
    }

    const mercury = makePlanet(1.4, textures.mercury, "mercury");
    const venus = makePlanet(2.3, textures.venus, "venus");
    const earth = makePlanet(2.6, textures.earth, "earth");
    const mars = makePlanet(2.1, textures.mars, "mars");
    const jupiter = makePlanet(7, textures.jupiter, "jupiter");
    const saturn = makePlanet(6.2, textures.saturn, "saturn");
    const uranus = makePlanet(4.7, textures.uranus, "uranus");
    const neptune = makePlanet(4.5, textures.neptune, "neptune");

    const planets = [mercury, venus, earth, mars, jupiter, saturn, uranus, neptune];
    const saturnOuter = new THREE.Mesh(
      new THREE.RingGeometry(9, 13.8, 256),
      new THREE.MeshBasicMaterial({
        map: textures.saturnRings,
        transparent: true,
        opacity: 0.97,
        side: THREE.DoubleSide
      })
    );
    saturnOuter.rotation.x = Math.PI / 2.1;

    const saturnInner = new THREE.Mesh(
      new THREE.RingGeometry(8, 9, 256),
      new THREE.MeshBasicMaterial({
        color: 0x002222,
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide
      })
    );
    saturnInner.rotation.x = Math.PI / 2.1;

    scene.add(saturnOuter, saturnInner);

    const originalState = { cameraPos: camera.position.clone(), controlsTarget: controls.target.clone(), planetPositions: {}, orbitAngles: {} };

    planets.forEach((p) => {
      originalState.planetPositions[p.name] = new THREE.Vector3(Math.cos(orbitAngles[p.name]) * orbits[p.name], 0, Math.sin(orbitAngles[p.name]) * orbits[p.name]);
      originalState.orbitAngles[p.name] = orbitAngles[p.name];
      p.position.copy(originalState.planetPositions[p.name]);
    });

    saturnOuter.position.copy(originalState.planetPositions.saturn);
    saturnInner.position.copy(originalState.planetPositions.saturn);

    const focusRef = { active: false, planet: null, saved: { planetPositions: {}, orbitAngles: {}, cameraPos: null, controlsTarget: null }, anim: null };

    let fly = null;
    function flyTo(mesh) {
      if (focusRef.active) return;
      const r = orbits[mesh.name] || 0;
      const dist = mesh.geometry.parameters.radius * 8 + r * 0.4;
      const direction = new THREE.Vector3().subVectors(camera.position, mesh.position).normalize();
      const targetPos = mesh.position.clone().add(direction.multiplyScalar(dist));
      fly = { start: performance.now(), from: camera.position.clone(), to: targetPos, mesh, controlFrom: controls.target.clone(), controlTo: mesh.position.clone() };
    }
    planetRefs.current.flyTo = flyTo;

    function enterPlanetFocus(mesh) {
      return new Promise((resolve) => {
        if (!mesh) return resolve();
        if (focusRef.active && focusRef.planet === mesh) return resolve();
        if (focusRef.anim && focusRef.anim.resolve) { focusRef.anim.resolve(); focusRef.anim = null; }
        focusRef.saved.cameraPos = camera.position.clone();
        focusRef.saved.controlsTarget = controls.target.clone();
        planets.forEach((p) => { focusRef.saved.planetPositions[p.name] = p.position.clone(); focusRef.saved.orbitAngles[p.name] = orbitAngles[p.name]; });
        focusRef.active = true;
        focusRef.planet = mesh;
        setFocusedPlanetName(mesh.name);
        planets.forEach((p) => { p.visible = p === mesh; });
        sun.visible = mesh.name === "sun";
        if (mesh.name === "saturn") { saturnOuter.visible = true; saturnInner.visible = true; saturnOuter.position.set(0, 0, 0); saturnInner.position.set(0, 0, 0); } else { saturnOuter.visible = false; saturnInner.visible = false; }
        const fromPlanetPos = mesh.position.clone();
        const toPlanetPos = new THREE.Vector3(0, 0, 0);
        const camDir = new THREE.Vector3().subVectors(camera.position, mesh.position).normalize();
        const radius = mesh.geometry.parameters.radius || 1;
        const closeDistance = radius * 4;
        const toCameraPos = toPlanetPos.clone().add(camDir.multiplyScalar(closeDistance));
        const anim = { start: performance.now(), duration: 1200, planetFrom: fromPlanetPos, planetTo: toPlanetPos, cameraFrom: camera.position.clone(), cameraTo: toCameraPos, controlsFrom: controls.target.clone(), controlsTo: toPlanetPos.clone(), resolve: () => { mesh.position.copy(anim.planetTo); camera.position.copy(anim.cameraTo); controls.target.copy(anim.controlsTo); camera.lookAt(controls.target); if (focusRef.anim === anim) focusRef.anim = null; resolve(); } };
        focusRef.anim = anim;
      });
    }
    planetRefs.current.enterPlanetFocus = enterPlanetFocus;
    function exitPlanetFocus() {
      return new Promise((resolve) => {
        if (!focusRef.active) return resolve();
        const mesh = focusRef.planet;
        if (!mesh) return resolve();
        if (focusRef.anim && focusRef.anim.resolve) { focusRef.anim.resolve(); focusRef.anim = null; }
        const savedPlanetPos = focusRef.saved.planetPositions[mesh.name] || new THREE.Vector3(0, 0, 0);
        const savedCameraPos = focusRef.saved.cameraPos || camera.position.clone();
        const savedControlsTarget = focusRef.saved.controlsTarget || new THREE.Vector3(0, 0, 0);
        const anim = {
          start: performance.now(),
          duration: 1200,
          planetFrom: mesh.position.clone(),
          planetTo: savedPlanetPos.clone(),
          cameraFrom: camera.position.clone(),
          cameraTo: savedCameraPos.clone(),
          controlsFrom: controls.target.clone(),
          controlsTo: savedControlsTarget.clone(),
          onComplete: () => {
            planets.forEach((p) => {
              p.visible = true;
              if (typeof focusRef.saved.orbitAngles?.[p.name] !== "undefined") {
                orbitAngles[p.name] = focusRef.saved.orbitAngles[p.name];
              }
            });
            saturnOuter.visible = true;
            saturnInner.visible = true;
            sun.visible = true;
            focusRef.active = false;
            focusRef.planet = null;
            focusRef.anim = null;
            setFocusedPlanetName(null);
            resolve();
          }
        };
        anim.resolve = () => { anim.onComplete && anim.onComplete(); resolve(); };
        focusRef.anim = anim;
      });
    }
    planetRefs.current.exitPlanetFocus = exitPlanetFocus;

    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();
    function onClick(e) {
      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(mouse, camera);
      const hit = raycaster.intersectObjects(planets)[0];
      if (hit) {
        enterPlanetFocus(hit.object);
        onPlanetClick?.(hit.object.name);
      }
    }
    window.addEventListener("click", onClick);

    function onResize() {
      const w = mount.clientWidth || window.innerWidth;
      const h = mount.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    }
    window.addEventListener("resize", onResize);

    function animate() {
      requestAnimationFrame(animate);
      planets.forEach((p) => {
        const name = p.name;
        if (!focusRef.active && orbitEnabledRef.current) {
          orbitAngles[name] += orbitSpeeds[name];
        }
        if (!focusRef.active) {
          const r = orbits[name];
          p.position.x = Math.cos(orbitAngles[name]) * r;
          p.position.z = Math.sin(orbitAngles[name]) * r;
        }
        if (name === "saturn") {
          saturnOuter.position.copy(p.position);
          saturnInner.position.copy(p.position);
        }
        p.rotation.y += 0.012;
      });

      if (focusRef.anim) {
        const anim = focusRef.anim;
        const tRaw = (performance.now() - anim.start) / anim.duration;
        const t = Math.min(Math.max(tRaw, 0), 1);
        const ease = 1 - Math.pow(1 - t, 3);
        if (focusRef.planet) {
          focusRef.planet.position.lerpVectors(anim.planetFrom, anim.planetTo, ease);
        }
        camera.position.lerpVectors(anim.cameraFrom, anim.cameraTo, ease);
        controls.target.lerpVectors(anim.controlsFrom, anim.controlsTo, ease);
        camera.lookAt(controls.target);
        if (t >= 1) {
          if (anim.onComplete) anim.onComplete();
          else if (anim.resolve) anim.resolve();
          focusRef.anim = null;
        }
      }

      if (fly) {
        const t = Math.min((performance.now() - fly.start) / 1500, 1);
        const ease = 1 - Math.pow(1 - t, 3);
        camera.position.lerpVectors(fly.from, fly.to, ease);
        controls.target.lerpVectors(fly.controlFrom, fly.controlTo, ease);
        camera.lookAt(controls.target);
        if (t >= 1) fly = null;
      }

      controls.update();
      renderer.render(scene, camera);
    }
    animate();

    return () => {
      window.removeEventListener("click", onClick);
      window.removeEventListener("resize", onResize);
      try { mount.removeChild(renderer.domElement); } catch (e) {}
      scene.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose && m.dispose());
          else obj.material.dispose && obj.material.dispose();
        }
      });
      Object.values(textures).forEach((t) => t && t.dispose && t.dispose());
      renderer.dispose();
      planetRefs.current = {};
    };
  }, []);
  async function startTour() {
    if (guideRunning) {
      guideStopFlag.current = true;
      setGuideRunning(false);
      speakLine("Tour stopped.");
      return;
    }
    guideStopFlag.current = false;
    setGuideRunning(true);

    const refs = planetRefs.current || {};
    if (!refs.sun || !refs.mercury) {
      await speakLine("Solar system still loading — please try again in a moment.");
      setGuideRunning(false);
      return;
    }

    const { sun, mercury, venus, earth, mars, jupiter, saturn, uranus, neptune, enterPlanetFocus, exitPlanetFocus } = refs;

    async function step(planet, line) {
      if (guideStopFlag.current) return;
      await exitPlanetFocus?.();
      await new Promise((r) => setTimeout(r, 300));
      if (guideStopFlag.current) return;
      await enterPlanetFocus?.(planet);
      await new Promise((r) => setTimeout(r, 200));
      if (guideStopFlag.current) return;
      await speakLine(line);
      await new Promise((r) => setTimeout(r, 700));
    }

    await speakLine("Starting guided tour.");
    await step(sun, "We begin at the Sun, the heart of our solar system.");
    await step(mercury, "Mercury — the smallest and fastest planet.");
    await step(venus, "Venus: a scorching world with thick clouds.");
    await step(earth, "Earth — our home planet, full of life.");
    await step(mars, "Mars — the red planet.");
    await step(jupiter, "Jupiter — the giant of the solar system.");
    await step(saturn, "Saturn — known for its beautiful rings.");
    await step(uranus, "Uranus — rotating on its side.");
    await step(neptune, "Neptune — distant and deep blue.");
    if (!guideStopFlag.current) await speakLine("This concludes the guided tour. Returning to the solar system view.");
    await exitPlanetFocus?.();
    setGuideRunning(false);
  }

  function handleExitPlanetView() {
    planetRefs.current.exitPlanetFocus?.();
  }

  async function handlePrepareNeo() {
    setSimLoading(true);
    setNeoInfo(null);
    setSimulationMessage(null);
    try {
      const key = import.meta.env.VITE_NASA_API_KEY;
      if (!key) {
        setSimulationMessage("No NASA API key found. Set VITE_NASA_API_KEY in .env");
        setSimLoading(false);
        return;
      }
      const now = new Date();
      const start = now.toISOString().slice(0, 10);
      const end = new Date(now.getTime() + 7 * 24 * 3600 * 1000).toISOString().slice(0, 10);
      const url = `https://api.nasa.gov/neo/rest/v1/feed?start_date=${start}&end_date=${end}&api_key=${key}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(await res.text());
      const data = await res.json();
      let closest = null;
      Object.values(data.near_earth_objects).forEach((arr) => {
        arr.forEach((neo) => {
          if (!neo.close_approach_data || neo.close_approach_data.length === 0) return;
          const approach = neo.close_approach_data.find((a) => a.orbiting_body && a.orbiting_body.toLowerCase() === "earth") || neo.close_approach_data[0];
          const missKm = parseFloat(approach.miss_distance?.kilometers || Infinity);
          const relVel = parseFloat(approach.relative_velocity?.kilometers_per_second || 0);
          const when = approach.close_approach_date_full || approach.close_approach_date;
          if (!closest || missKm < closest.missKm) {
            closest = { neo, approach, missKm, relVel, when };
          }
        });
      });
      if (!closest) {
        setSimulationMessage("No near-earth objects found in the next 7 days.");
        setSimLoading(false);
        return;
      }
      const computed = computeMeteorEnergy(closest.neo, closest.relVel);
      const isHit = closest.missKm <= 6371;
      setNeoInfo({ name: closest.neo.name, missKm: closest.missKm, relVelKps: closest.relVel, when: closest.when, neo: closest.neo, isLikelyHit: isHit, computed });
      setSimLoading(false);
    } catch (err) {
      console.error(err);
      setSimulationMessage("Failed to fetch NEO data: " + (err.message || ""));
      setSimLoading(false);
    }
  }

  function handleStartNarration() {
    if (!neoInfo) {
      setSimulationMessage("No NEO selected. Press 'Load Next Close Approach' first.");
      return;
    }
    const { name, missKm, relVelKps, computed, isLikelyHit } = neoInfo;
    let text = `${name} approaching Earth at ${Number(relVelKps).toFixed(2)} kilometers per second. Estimated diameter ${Math.round(computed.diameterMeters)} meters with energy around ${computed.megatons.toFixed(2)} megatons of TNT. `;
    if (isLikelyHit) {
      text += "Trajectory indicates a possible impact with significant regional effects.";
    } else {
      text += `This object will pass at approximately ${Math.round(missKm).toLocaleString()} kilometers. No impact expected.`;
    }
    speakLine(text);
    setSimulationMessage("Narration played.");
  }
  return (
    <>
      <div ref={mountRef} style={{ width: "100vw", height: "100vh", background: "black" }} />

      <div style={{ position: "absolute", top: "20px", left: "20px", right: "120px", display: "flex", alignItems: "center", justifyContent: "flex-start", gap: "16px", padding: "12px 18px", background: "rgba(0,20,10,0.45)", borderRadius: "16px", backdropFilter: "blur(12px)", border: "1px solid rgba(0,255,100,0.28)", boxShadow: "0 0 18px rgba(0,255,100,0.35), inset 0 0 12px rgba(0,255,100,0.15)", zIndex: 200 }}>
        <div style={{ padding: "10px 20px", fontSize: "26px", fontWeight: 700, color: "#00ff88", borderRadius: "12px", background: "rgba(0,255,100,0.12)", border: "1px solid rgba(0,255,100,0.35)", boxShadow: "0 0 10px rgba(0,255,100,0.5)", backdropFilter: "blur(8px)" }}>ExploreSPACEer</div>

        <button onClick={startTour} style={{ padding: "10px 18px", fontSize: "16px", fontWeight: 500, background: "rgba(0,255,100,0.12)", color: "#00ff88", borderRadius: "10px", border: "1px solid rgba(0,255,100,0.4)", cursor: "pointer", backdropFilter: "blur(6px)", boxShadow: "0 0 10px rgba(0,255,100,0.45)", transition: "0.18s ease" }} onMouseOver={(e) => (e.target.style.boxShadow = "0 0 15px #00ff88")} onMouseOut={(e) => (e.target.style.boxShadow = "0 0 10px rgba(0,255,100,0.45)")}>{guideRunning ? "Stop Guide" : "Guide"}</button>

        {focusedPlanetName && <button onClick={handleExitPlanetView} style={{ padding: "10px 18px", fontSize: "16px", fontWeight: 500, background: "rgba(0,255,100,0.12)", color: "#00ff88", borderRadius: "10px", border: "1px solid rgba(0,255,100,0.4)", cursor: "pointer", backdropFilter: "blur(6px)", boxShadow: "0 0 10px rgba(0,255,100,0.45)", transition: "0.18s ease" }} onMouseOver={(e) => (e.target.style.boxShadow = "0 0 15px #00ff88")} onMouseOut={(e) => (e.target.style.boxShadow = "0 0 10px rgba(0,255,100,0.45)")}>Exit Planet</button>}

      </div>

      {focusedPlanetName && planetFacts[focusedPlanetName] && <div style={{ position: "absolute", top: "160px", left: "20px", padding: "18px 22px", width: "340px", background: "rgba(0,255,100,0.12)", border: "1px solid rgba(0,255,100,0.45)", borderRadius: "14px", backdropFilter: "blur(6px)", boxShadow: "0 0 12px rgba(0,255,100,0.6)", color: "#00ff88", zIndex: 80, fontSize: 15, lineHeight: 1.55 }}>
        <div style={{ fontSize: 22, fontWeight: 600, marginBottom: 6 }}>{planetFacts[focusedPlanetName].name}</div>
        <div style={{ marginBottom: 10 }}>{planetFacts[focusedPlanetName].description}</div>
        <div>Moons: {planetFacts[focusedPlanetName].moons}</div>
        <div>Diameter: {planetFacts[focusedPlanetName].diameter}</div>
        <div>Orbital Period: {planetFacts[focusedPlanetName].orbitalPeriod}</div>
        <div style={{ marginTop: 10, fontWeight: 500 }}>Additional Data:</div>
        <div>Temperature: {planetFacts[focusedPlanetName].temperature}</div>
        <div>Distance from Sun: {planetFacts[focusedPlanetName].distanceFromSun}</div>
        <div>Axial Tilt: {planetFacts[focusedPlanetName].axialTilt}</div>
      </div>}

      {focusedPlanetName === "earth" && <div style={{ position: "absolute", top: "calc(50vh + 60px)", left: "20px", width: "360px", maxHeight: "40vh", overflowY: "auto", padding: "14px", background: "rgba(0,10,5,0.7)", borderRadius: "12px", border: "1px solid rgba(0,255,100,0.25)", color: "#00ff88", backdropFilter: "blur(6px)", zIndex: 85 }}>
        <div style={{ fontSize: 16, fontWeight: 600, color: "#00ff88", marginBottom: 8 }}>Meteor Analyzer</div>
        <div style={{ marginBottom: 8 }}>Click the next close approach and listen to a narrated analysis.</div>
        <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
          <button onClick={handlePrepareNeo} style={{ padding: "8px 12px", borderRadius: 10, background: "rgba(0,255,100,0.12)", border: "1px solid rgba(0,255,100,0.25)", color: "#00ff88", cursor: "pointer" }}>{simLoading ? "Loading..." : "Next Close Approach"}</button>
          <button onClick={handleStartNarration} style={{ padding: "8px 12px", borderRadius: 10, background: neoInfo ? "rgba(0,255,100,0.25)" : "rgba(30,30,30,0.12)", border: "1px solid rgba(0,255,100,0.35)", color: "#00ff88", cursor: "pointer" }}>Analysis</button>
        </div>
        {neoInfo && <div style={{ marginBottom: 8 }}>
          <div><strong>{neoInfo.name}</strong> — {neoInfo.when}</div>
          <div>Miss distance: {Math.round(neoInfo.missKm).toLocaleString()} km</div>
          <div>Relative speed: {Number(neoInfo.relVelKps).toFixed(2)} km/s</div>
          <div>Estimated diameter: {Math.round(neoInfo.computed.diameterMeters)} m</div>
          <div>Estimated energy: {neoInfo.computed.megatons.toFixed(2)} megatons</div>
          <div style={{ marginTop: 6, color: "#a8ffd6", fontSize: 13 }}>{neoInfo.isLikelyHit ? "Potential impact predicted — narration will explain consequences." : "Near miss — narration will describe the flyby."}</div>
        </div>}
        {simulationMessage && <div style={{ marginTop: 8, color: "#a8ffd6", fontSize: 13 }}>{simulationMessage}</div>}
      </div>}

      <button onClick={() => setOrbitEnabled((s) => !s)} style={{ position: "absolute", top: "20px", right: "20px", width: "70px", height: "70px", display: "flex", justifyContent: "center", alignItems: "center", borderRadius: "50%", background: "rgba(0,255,100,0.12)", border: "1px solid rgba(0,255,100,0.45)", cursor: "pointer", backdropFilter: "blur(6px)", boxShadow: "0 0 12px rgba(0,255,100,0.7)", zIndex: 95 }}>{orbitEnabled ? <svg width="48" height="48" viewBox="0 0 24 24" fill="#00ff88"><rect x="5" y="4" width="6" height="16" rx="1.4" /><rect x="13" y="4" width="6" height="16" rx="1.4" /></svg> : <svg width="48" height="48" viewBox="0 0 24 24" fill="#00ff88"><polygon points="7,4 20,12 7,20" /></svg>}</button>

      <GeminiChatbot
  context={{
    focusedPlanetName,
    neoInfo,
    guideRunning
  }}
/>

    </>
  );
}
