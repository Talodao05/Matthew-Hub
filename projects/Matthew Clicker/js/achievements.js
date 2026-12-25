export const achievements = [
  { id: "first-click", icon: "👆", title: "Первый контакт", description: "Сделай свой первый клик.", check: s => s.clicks >= 1 },
  { id: "clicks-100", icon: "🖱️", title: "Разминка", description: "Сделай 100 кликов.", check: s => s.clicks >= 100 },
  { id: "clicks-1000", icon: "⚡", title: "Машина кликов", description: "Сделай 1 000 кликов.", check: s => s.clicks >= 1000 },
  { id: "coins-100", icon: "🪙", title: "Первая сотня", description: "Заработай 100 монет за всё время.", check: s => s.total >= 100 },
  { id: "coins-1000", icon: "💰", title: "Тысячник", description: "Заработай 1 000 монет за всё время.", check: s => s.total >= 1000 },
  { id: "coins-10000", icon: "💎", title: "Капиталист", description: "Заработай 10 000 монет за всё время.", check: s => s.total >= 10000 },
  { id: "finger", icon: "💪", title: "Сильный палец", description: "Купи первое улучшение силы клика.", check: s => s.finger >= 1 },
  { id: "auto", icon: "🤖", title: "Пусть работает", description: "Купи первый автокликер.", check: s => s.auto >= 1 },
  { id: "boost", icon: "🌩️", title: "На максималках", description: "Купи первую перегрузку.", check: s => s.boost >= 1 },
  { id: "upgrades-10", icon: "🛠️", title: "Механик", description: "Купи 10 улучшений суммарно.", check: s => s.finger + s.auto + s.boost >= 10 }
];
