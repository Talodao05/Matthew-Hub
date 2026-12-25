import { state, costs, clickPower, coinsPerSecond, upgradeCount, format, saveState, loadState, resetState } from "./state.js";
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
  $("coins").textContent = format(state.coins);
  $("power").textContent = `+${clickPower()}`;
  $("cps").textContent = format(coinsPerSecond());
  $("clicksMini").textContent = format(state.clicks);

  for (const key of ["finger", "auto", "boost"]) {
    $(`${key}Lvl`).textContent = state[key];
    $(`${key}Buy`).textContent = `${format(costs[key]())} 🪙`;
    $(`${key}Buy`).disabled = state.coins < costs[key]();
  }

  $("total").textContent = format(state.total);
  $("balance").textContent = format(state.coins);
  $("clicks").textContent = format(state.clicks);
  $("upgrades").textContent = format(upgradeCount());
  $("statPower").textContent = `+${clickPower()}`;
  $("statCps").textContent = format(coinsPerSecond());

  const goal = 100;
  const progress = Math.min(100, state.total / goal * 100);
  $("goalBar").style.width = `${progress}%`;
  $("goalText").textContent = state.total >= goal ? "Цель достигнута" : `${format(goal - state.total)} 🪙`;
  $("goalHint").textContent = state.total >= goal ? "Первая сотня! Дальше — больше." : "Заработай первые 100 монет.";
  renderAchievements();
}

function addCoins(amount) {
  state.coins += amount;
  state.total += amount;
  render();
  saveState();
}

$("coin").addEventListener("click", event => {
  const earned = clickPower();
  state.clicks += 1;
  addCoins(earned);

  const floater = document.createElement("div");
  floater.className = "float";
  floater.textContent = `+${format(earned)}`;
  const bounds = $("zone").getBoundingClientRect();
  floater.style.left = `${event.clientX - bounds.left}px`;
  floater.style.top = `${event.clientY - bounds.top}px`;
  $("zone").append(floater);
  setTimeout(() => floater.remove(), 750);
});

for (const key of ["finger", "auto", "boost"]) {
  $(`${key}Buy`).addEventListener("click", () => {
    const price = costs[key]();
    if (state.coins < price) return;
    state.coins -= price;
    state[key] += 1;
    render();
    saveState();
  });
}

$("reset").addEventListener("click", () => {
  if (!confirm("Точно сбросить весь прогресс и достижения?")) return;
  resetState();
  render();
  showTab("game");
});

loadState();
render();
window.setInterval(() => {
  const income = coinsPerSecond();
  if (!income) return;
  state.coins += income;
  state.total += income;
  render();
  saveState();
}, 1000);
