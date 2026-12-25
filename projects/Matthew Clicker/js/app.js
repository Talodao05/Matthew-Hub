import { state, format, saveState, loadState, resetState, clickPower, ramonesCost } from "./state.js";
import { achievements } from "./achievements.js";

const $ = id => document.getElementById(id);
const tabs = [...document.querySelectorAll(".tab")];
const pages = [...document.querySelectorAll(".tab-page")];

function showTab(name) {
  tabs.forEach(tab => {
    const active = tab.dataset.tab === name;
    tab.classList.toggle("active", active);
    tab.setAttribute("aria-selected", String(active));
  });
  pages.forEach(page => {
    const active = page.id === `page-${name}`;
    page.hidden = !active;
    page.classList.toggle("active", active);
  });
}
tabs.forEach(tab => tab.addEventListener("click", () => showTab(tab.dataset.tab)));

function renderAchievements() {
  const unlocked = achievements.filter(item => item.check(state));
  $("achievementCount").textContent = `${unlocked.length}/${achievements.length}`;
  $("achievementProgress").textContent = `${unlocked.length} / ${achievements.length}`;
  $("achievementBar").style.width = `${unlocked.length / achievements.length * 100}%`;
  $("statsAchievements").textContent = unlocked.length;
  $("achievementList").innerHTML = achievements.map(item => {
    const done = item.check(state);
    return `<article class="achievement-card ${done ? "unlocked" : ""}">
      <div class="achievement-icon">${item.icon}</div>
      <div class="achievement-copy"><b>${item.title}</b><p>${item.description}</p></div>
      <span class="achievement-state">${done ? "ОТКРЫТО" : "ЗАКРЫТО"}</span>
    </article>`;
  }).join("");
}

function render() {
  const power = clickPower();
  const cost = ramonesCost();
  $("coins").textContent = format(state.coins);
  $("total").textContent = format(state.total);
  $("balance").textContent = format(state.coins);
  $("clicks").textContent = format(state.clicks);
  $("power").textContent = `+${power}`;
  $("clickPowerStats").textContent = `+${power}`;
  $("ramonesLevel").textContent = state.ramonesLevel;
  $("ramonesStats").textContent = state.ramonesLevel;
  $("buyRamones").textContent = `${format(cost)} 🪙`;
  $("buyRamones").disabled = state.coins < cost;

  const goal = 100;
  const progress = Math.min(100, state.total / goal * 100);
  $("goalBar").style.width = `${progress}%`;
  $("goalText").textContent = state.total >= goal ? "Цель достигнута" : `${format(goal - state.total)} 🪙`;
  $("goalHint").textContent = state.total >= goal ? "Первая сотня! Дальше — больше." : "Заработай первые 100 монет.";
  renderAchievements();
}

function addCoin() {
  const amount = clickPower();
  state.coins += amount;
  state.total += amount;
  state.clicks += 1;
  render();
  saveState();
}

$("coin").addEventListener("click", event => {
  addCoin();
  const floater = document.createElement("div");
  floater.className = "float";
  floater.textContent = `+${clickPower()}`;
  const bounds = $("zone").getBoundingClientRect();
  floater.style.left = `${event.clientX - bounds.left}px`;
  floater.style.top = `${event.clientY - bounds.top}px`;
  $("zone").append(floater);
  setTimeout(() => floater.remove(), 750);
});

$("buyRamones").addEventListener("click", () => {
  const cost = ramonesCost();
  if (state.coins < cost) return;
  state.coins -= cost;
  state.ramonesLevel += 1;
  render();
  saveState();
});

$("reset").addEventListener("click", () => {
  if (!confirm("Точно сбросить весь прогресс и достижения?")) return;
  resetState();
  render();
  showTab("game");
});

loadState();
render();
