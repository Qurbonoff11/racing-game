"use strict";

const $ = (s) => document.querySelector(s);
const screenEl = $("#screen"),
  road = $("#road"),
  car = $("#carEl"),
  overlay = $("#overlay");
const startBtn = $("#startBtn"),
  scoreEl = $("#score"),
  bestEl = $("#best");

const LANES = 6;
const CAR_H = 100;
// Chap tomon: qarama-qarshi (tez keladi). O'ng tomon: siz bilan bir tomonga (sekin yaqinlashadi)
const SIDES = [
  { first: 0, rate: 1.35, gap: 420, down: true },
  { first: 3, rate: 0.5, gap: 500, down: false },
];
const COLORS = [
  "#e63946",
  "#2a9d8f",
  "#f4a261",
  "#3a86ff",
  "#d6d6d6",
  "#ffbe0b",
];

let state = "ready"; // ready | run | pause | over
let lane,
  enemies = [],
  distance,
  speed,
  nextSpawn,
  roadOffset = 0,
  last = 0;
let best = 0;
try {
  best = Number(localStorage.getItem("racing-best-v2")) || 0;
} catch {}
bestEl.textContent = best;

const laneX = (i) => `${((i + 0.5) / LANES) * 100}%`;
const random = (n) => Math.floor(Math.random() * n);

function reset() {
  enemies.forEach((e) => e.el.remove());
  enemies = [];
  lane = 3;
  distance = 0;
  speed = 280;
  nextSpawn = [0, 250];
  scoreEl.textContent = 0;
  car.style.left = laneX(lane);
}

// Avval surish, keyin burish: aks holda burilgan mashina teskari yuradi
const place = (y, down) => `translateY(${y}px)${down ? " rotate(180deg)" : ""}`;

// Har tomonda bittadan chiqadi: doim bo'sh qator qoladi
function spawn(side) {
  const l = side.first + random(3);
  const el = document.createElement("div");
  el.className = "car enemy";
  el.style.left = laneX(l);
  el.style.setProperty("--color", COLORS[random(COLORS.length)]);
  el.style.transform = place(-CAR_H, side.down);
  screenEl.appendChild(el);
  enemies.push({ el, rate: side.rate, down: side.down, y: -CAR_H });
}

function setState(next) {
  state = next;
  startBtn.classList.toggle("start__button--active", state === "run");
  overlay.hidden = state === "run";
}

function toggle() {
  if (state === "run") {
    overlay.textContent = "Pauza\nDavom etish uchun Enter";
    setState("pause");
    return;
  }
  if (state !== "pause") reset();
  setState("run");
}

function gameOver() {
  const score = Math.floor(distance / 10);
  if (score > best) {
    best = score;
    bestEl.textContent = best;
    try {
      localStorage.setItem("racing-best-v2", best);
    } catch {}
  }
  overlay.textContent = `Avariya!\nOchko: ${score}\nQayta o'ynash uchun Enter`;
  setState("over");
}

function move(dir) {
  if (state !== "run") return;
  lane = Math.max(0, Math.min(LANES - 1, lane + dir));
  car.style.left = laneX(lane);
}

function loop(time) {
  const dt = Math.min((time - last) / 1000, 0.05);
  last = time;

  if (state === "run") {
    speed = Math.min(550, speed + 7 * dt);
    distance += speed * dt;
    scoreEl.textContent = Math.floor(distance / 10);
    roadOffset = (roadOffset + speed * dt) % 80;
    road.style.transform = `translateY(${roadOffset}px)`;

    SIDES.forEach((side, i) => {
      if (distance >= nextSpawn[i]) {
        spawn(side);
        nextSpawn[i] = distance + side.gap;
      }
    });

    // To'qnashuv ekrandagi haqiqiy joylashuv bo'yicha tekshiriladi
    const me = car.getBoundingClientRect();
    enemies = enemies.filter((e) => {
      e.y += speed * e.rate * dt;
      e.el.style.transform = place(e.y, e.down);
      const r = e.el.getBoundingClientRect();
      const hit =
        r.left < me.right - 8 &&
        r.right > me.left + 8 &&
        r.top < me.bottom - 8 &&
        r.bottom > me.top + 8;
      if (hit) gameOver();
      if (e.y > screenEl.clientHeight) {
        e.el.remove();
        return false;
      }
      return true;
    });
  }
  requestAnimationFrame(loop);
}

startBtn.addEventListener("click", () => {
  toggle();
  startBtn.blur();
});

document.addEventListener("keydown", (e) => {
  const key = e.key.toLowerCase();
  if (key === "enter") {
    e.preventDefault(); // tugma ikki marta ishlab ketmasligi uchun
    if (!e.repeat) toggle();
  } else if (key === "arrowleft" || key === "a") {
    e.preventDefault();
    move(-1);
  } else if (key === "arrowright" || key === "d") {
    e.preventDefault();
    move(1);
  }
});

// Telefon: ekranning chap yoki o'ng yarmini bosish
screenEl.addEventListener("pointerdown", (e) => {
  if (state !== "run") return toggle();
  const r = screenEl.getBoundingClientRect();
  move(e.clientX < r.left + r.width / 2 ? -1 : 1);
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden && state === "run") toggle();
});

reset();
requestAnimationFrame((t) => {
  last = t;
  requestAnimationFrame(loop);
});
