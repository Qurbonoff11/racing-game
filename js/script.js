"use strict";
const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);
const stage = $("#stage"),
  road = $("#road"),
  car = $("#carEl");

// ===== RASMLAR =====
const CAR_COUNT = 3,
  TRUCK_COUNT = 2;
const EXT = "svg"; // o'z rasmlaringiz png bo'lsa "png" qiling
const FACES_DOWN = false; // rasmingiz old tomoni pastga qarasa true

// ===== OVOZLAR =====
const sound = (name, loop = false) =>
  Object.assign(new Audio(`./assets/sounds/${name}.mp3`), { loop });
const sounds = {
  music: sound("music", true),
  engine: sound("engine", true),
  move: sound("move"),
  crash: sound("crash"),
};
const play = (a, restart = true) => {
  if (restart) a.currentTime = 0;
  a.play().catch(() => {}); // fayl bo'lmasa o'yin to'xtamaydi
};

const TEXT = {
  uz: {
    play: "Boshlash",
    records: "Rekordlar",
    settings: "Sozlamalar",
    back: "Orqaga",
    lang: "Til",
    level: "Qiyinchilik",
    easy: "Oson",
    medium: "O'rta",
    hard: "Qiyin",
    music: "Musiqa",
    sfx: "Effektlar",
    score: "Ochko:",
    resume: "Davom etish",
    restart: "Qayta boshlash",
    menu: "Menyu",
    paused: "Pauza",
    crash: "Avariya!",
    empty: "Hali rekord yo'q",
  },
  ru: {
    play: "Играть",
    records: "Рекорды",
    settings: "Настройки",
    back: "Назад",
    lang: "Язык",
    level: "Сложность",
    easy: "Легко",
    medium: "Средне",
    hard: "Сложно",
    music: "Музыка",
    sfx: "Эффекты",
    score: "Счёт:",
    resume: "Продолжить",
    restart: "Заново",
    menu: "Меню",
    paused: "Пауза",
    crash: "Авария!",
    empty: "Рекордов пока нет",
  },
  en: {
    play: "Play",
    records: "Records",
    settings: "Settings",
    back: "Back",
    lang: "Language",
    level: "Difficulty",
    easy: "Easy",
    medium: "Medium",
    hard: "Hard",
    music: "Music",
    sfx: "Effects",
    score: "Score:",
    resume: "Resume",
    restart: "Restart",
    menu: "Menu",
    paused: "Paused",
    crash: "Crash!",
    empty: "No records yet",
  },
};
const LEVELS = {
  easy: { start: 220, max: 420, accel: 4, gap: 1.2, truck: 0.2 },
  medium: { start: 280, max: 550, accel: 7, gap: 1, truck: 0.3 },
  hard: { start: 360, max: 700, accel: 11, gap: 0.85, truck: 0.4 },
};

const load = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};
const save = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
};
const cfg = {
  lang: "uz",
  level: "medium",
  music: 50,
  sfx: 80,
  ...load("racing-cfg", {}),
};
let top5 = load("racing-top", []);

let state = "menu"; // menu | run | pause | spin | over
let lane = 3,
  enemies = [],
  distance = 0,
  speed = 0,
  nextSpawn,
  offset = 0,
  last = 0;
let held = null,
  taps = [];

const t = (key) => TEXT[cfg.lang][key];
const random = (n) => Math.floor(Math.random() * n);
const scale = () => Math.min(1, stage.clientWidth / 6 / 80); // kichik ekran uchun
const laneX = (l, width) => ((l + 0.5) / 6) * stage.clientWidth - width / 2;

function applyCfg() {
  document.documentElement.lang = cfg.lang;
  $$("[data-t]").forEach((el) => (el.textContent = t(el.dataset.t)));
  sounds.music.volume = cfg.music / 100;
  sounds.engine.volume = (cfg.sfx / 100) * 0.4;
  sounds.move.volume = sounds.crash.volume = cfg.sfx / 100;
  save("racing-cfg", cfg);
}

function show(id) {
  $$(".panel").forEach((p) => (p.hidden = p.id !== id));
  $("#hud").hidden = $("#pads").hidden = id !== null && id !== "pause";
  if (id === "records") {
    $("#list").innerHTML = top5.length
      ? top5.map((r) => `<li>${Number(r.score)} · ${t(r.level)}</li>`).join("")
      : t("empty");
  }
}

function placeCar() {
  const w = 50 * scale();
  car.style.width = `${w}px`;
  car.style.height = `${w * 2}px`;
  car.style.left = `${laneX(lane, w)}px`;
}

function clearRoad() {
  enemies.forEach((e) => e.el.remove());
  enemies = [];
  car.getAnimations().forEach((a) => a.cancel());
  $$(".boom").forEach((b) => b.remove());
}

function start() {
  clearRoad();
  lane = 3;
  distance = 0;
  taps = [];
  held = null;
  speed = LEVELS[cfg.level].start;
  nextSpawn = [0, 250];
  $("#score").textContent = 0;
  placeCar();
  resume();
}

function resume() {
  state = "run";
  show(null);
  play(sounds.music, false);
  play(sounds.engine, false);
}

function stopSounds() {
  sounds.music.pause();
  sounds.engine.pause();
}

function openPause(title, result, canResume) {
  $("#pauseTitle").textContent = title;
  $("#result").textContent = result;
  $("#resumeBtn").hidden = !canResume;
  show("pause");
}

function pause() {
  if (state !== "run") return;
  state = "pause";
  held = null;
  stopSounds();
  openPause(t("paused"), "", true);
}

function crash() {
  if (state === "over") return;
  state = "over";
  held = null;
  stopSounds();
  play(sounds.crash);
  const score = Math.floor(distance / 10);
  top5 = [...top5, { score, level: cfg.level }]
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
  save("racing-top", top5);

  const c = car.getBoundingClientRect(),
    s = stage.getBoundingClientRect();
  const boom = document.createElement("div");
  boom.className = "boom";
  boom.style.left = `${c.left - s.left + c.width / 2}px`;
  boom.style.top = `${c.top - s.top}px`;
  stage.appendChild(boom);
  boom.animate(
    [
      { scale: 0.5, opacity: 1 },
      { scale: 7, opacity: 0 },
    ],
    { duration: 700, fill: "forwards" },
  );
  car.animate([{ rotate: "0deg" }, { rotate: "160deg", scale: 0.85 }], {
    duration: 500,
    fill: "forwards",
  });
  stage.animate(
    [0, -14, 12, -9, 6, -3, 0].map((x) => ({ translate: `${x}px 0` })),
    { duration: 450 },
  );
  setTimeout(() => {
    if (state === "over")
      openPause(t("crash"), `${t("score")} ${score}`, false);
  }, 900);
}

// Tugma bosilib qolsa yoki juda ko'p burilsa mashina boshqaruvdan chiqadi
function spinOut(dir) {
  state = "spin";
  held = null;
  car.animate([{ rotate: "0deg" }, { rotate: `${dir * 720}deg` }], {
    duration: 800,
    fill: "forwards",
  });
  car.style.left = `${laneX(Math.max(0, Math.min(5, lane + dir * 2)), car.offsetWidth)}px`;
  setTimeout(() => {
    if (state === "spin") crash();
  }, 800);
}

function move(dir) {
  if (state !== "run") return;
  const now = performance.now();
  taps = [...taps.filter((x) => now - x < 1200), now];
  if (taps.length >= 7) return spinOut(dir);
  lane = Math.max(0, Math.min(5, lane + dir));
  placeCar();
  play(sounds.move);
  car.animate(
    [{ rotate: "0deg" }, { rotate: `${dir * 16}deg` }, { rotate: "0deg" }],
    250,
  );
}

function press(dir) {
  if (state !== "run") return;
  held = { dir, since: performance.now() };
  move(dir);
}
const release = (dir) => {
  if (held && held.dir === dir) held = null;
};

function spawn(side, i) {
  const truck = Math.random() < LEVELS[cfg.level].truck;
  const w = (truck ? 70 : 50) * scale();
  const h = (truck ? 200 : 100) * scale();
  const el = document.createElement("img");
  el.className = "enemy";
  el.src = `./assets/img/${truck ? "yuk" : "car"}-${1 + random(truck ? TRUCK_COUNT : CAR_COUNT)}.${EXT}`;
  el.alt = "";
  const l = i * 3 + random(3);
  Object.assign(el.style, {
    width: `${w}px`,
    height: `${h}px`,
    left: `${laneX(l, w)}px`,
  });
  // chap tomon (i = 0) qarshidan keladi
  const turn = (i === 0) !== FACES_DOWN ? " rotate(180deg)" : "";
  el.style.transform = `translateY(${-h}px)${turn}`;
  stage.insertBefore(el, car);
  enemies.push({ el, turn, y: -h, rate: side });
}

function loop(time) {
  const dt = Math.min((time - last) / 1000, 0.05);
  last = time;
  if (state === "run") {
    const level = LEVELS[cfg.level];
    speed = Math.min(level.max, speed + level.accel * dt);
    distance += speed * dt;
    offset = (offset + speed * dt) % 80;
    road.style.transform = `translateY(${offset}px)`;
    $("#score").textContent = Math.floor(distance / 10);

    [
      [1.35, 420],
      [0.5, 500],
    ].forEach(([rate, gap], i) => {
      if (distance >= nextSpawn[i]) {
        spawn(rate, i);
        nextSpawn[i] = distance + gap * level.gap;
      }
    });

    if (held && time - held.since > 600) spinOut(held.dir);

    const me = car.getBoundingClientRect();
    enemies = enemies.filter((e) => {
      e.y += speed * e.rate * dt;
      e.el.style.transform = `translateY(${e.y}px)${e.turn}`;
      const r = e.el.getBoundingClientRect();
      if (
        r.left < me.right - 8 &&
        r.right > me.left + 8 &&
        r.top < me.bottom - 8 &&
        r.bottom > me.top + 8
      )
        crash();
      if (e.y < stage.clientHeight) return true;
      e.el.remove();
      return false;
    });
  }
  requestAnimationFrame(loop);
}

const actions = {
  play: start,
  resume,
  menu: () => {
    state = "menu";
    clearRoad();
    show("menu");
  },
};
$$("[data-act]").forEach((b) =>
  b.addEventListener("click", () => {
    b.blur();
    actions[b.dataset.act]();
  }),
);
$$("[data-go]").forEach((b) =>
  b.addEventListener("click", () => show(b.dataset.go)),
);
$("#pauseBtn").addEventListener("click", pause);

$$("#pads button").forEach((b) => {
  const dir = Number(b.dataset.dir);
  b.addEventListener("pointerdown", () => press(dir));
  ["pointerup", "pointerleave", "pointercancel"].forEach((n) =>
    b.addEventListener(n, () => release(dir)),
  );
});

const KEYS = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };
document.addEventListener("keydown", (e) => {
  if (e.code === "Escape") return state === "pause" ? resume() : pause();
  if (state === "run" && KEYS[e.code]) {
    e.preventDefault();
    if (!e.repeat) press(KEYS[e.code]);
  }
});
document.addEventListener("keyup", (e) => release(KEYS[e.code]));
document.addEventListener("visibilitychange", () => {
  if (document.hidden) pause();
});
window.addEventListener("blur", () => (held = null));
window.addEventListener("resize", placeCar);

["lang", "level", "music", "sfx"].forEach((key) => {
  const input = $(`#${key}`);
  input.value = cfg[key];
  input.addEventListener("input", () => {
    cfg[key] = input.type === "range" ? Number(input.value) : input.value;
    applyCfg();
  });
});

applyCfg();
show("menu");
placeCar();
requestAnimationFrame((time) => {
  last = time;
  requestAnimationFrame(loop);
});
