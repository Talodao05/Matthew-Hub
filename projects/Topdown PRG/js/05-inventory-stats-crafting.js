// ---------- Инвентарь и быстрый доступ ----------
// ---------- Предметы ----------
const ICON = {
  chest: '<svg viewBox="0 0 48 48"><path d="M6 24 Q6 12 24 12 Q42 12 42 24 Z" fill="#a0703f" stroke="#4a2c14" stroke-width="1.5"/><rect x="6" y="24" width="36" height="16" rx="2" fill="#8a5d33" stroke="#4a2c14" stroke-width="1.5"/><path d="M6 24 H42" stroke="#4a2c14" stroke-width="1.5"/><rect x="21" y="23" width="6" height="8" rx="1" fill="#c9a34a" stroke="#6b4424"/></svg>',
  lost_scarf: '<svg viewBox="0 0 48 48"><path d="M8 14 L40 14 L24 42 Z" fill="#c2567a" stroke="#6a2a3e" stroke-width="1.5" stroke-linejoin="round"/><path d="M14 19 L34 19" stroke="#f2c14e" stroke-width="1.5" stroke-dasharray="2 2"/></svg>',
  log: '<svg viewBox="0 0 48 48"><rect x="6" y="14" width="36" height="18" rx="8" fill="#8a5a2b"/><circle cx="12" cy="23" r="7" fill="#c89a5c"/><circle cx="12" cy="23" r="3" fill="#8a5a2b"/></svg>',
  axe_worn: '<svg viewBox="0 0 48 48"><path d="M13 43 L28 18" stroke="#6e4424" stroke-width="4" stroke-linecap="round"/><path d="M21 14 L33 8 Q44 9 43 20 Q42 30 32 28 L26 25 L21 22 Z" fill="#a4603a" stroke="#4a2a16" stroke-width="1.6" stroke-linejoin="round"/><circle cx="34" cy="16" r="2" fill="#7a3c1c"/><circle cx="38" cy="22" r="1.6" fill="#7a3c1c"/><circle cx="29" cy="22" r="1.4" fill="#8e4e26"/><path d="M36 10 Q42 12 41 20" fill="none" stroke="#d08a58" stroke-width="1.4" stroke-linecap="round"/></svg>',
  wolf_coat: '<svg viewBox="0 0 48 48"><path d="M16 6 L22 12 L26 12 L32 6 L40 12 L42 40 L32 42 L30 20 L30 44 L18 44 L18 20 L16 42 L6 40 L8 12 Z" fill="#7d6f63" stroke="#3d3530" stroke-width="1.5" stroke-linejoin="round"/><path d="M14 16 L16 24 M34 16 L32 24 M20 30 L22 36 M28 30 L26 36" stroke="#b9ab9b" stroke-width="2" stroke-linecap="round"/></svg>',
  iron_pick: '<svg viewBox="0 0 48 48"><path d="M6 18 Q24 2 42 18 L38 22 Q24 12 10 22 Z" fill="#c9d0d8" stroke="#3d444c" stroke-width="1.4" stroke-linejoin="round"/><path d="M24 18 L27 42" stroke="#8a5a2b" stroke-width="4" stroke-linecap="round"/></svg>',
  iron_axe: '<svg viewBox="0 0 48 48"><path d="M13 43 L28 18" stroke="#8a5a2b" stroke-width="4" stroke-linecap="round"/><path d="M21 14 L36 10 Q44 14 42 22 Q40 30 30 28 L22 24 Z" fill="#c9d0d8" stroke="#3d444c" stroke-width="1.5" stroke-linejoin="round"/></svg>',
  iron_sword: '<svg viewBox="0 0 48 48"><path d="M34 6 L40 6 L40 12 L20 32 L14 32 L14 26 Z" fill="#c9d0d8" stroke="#3d444c" stroke-width="1.4" stroke-linejoin="round"/><path d="M11 25 L20 34" stroke="#3d444c" stroke-width="3.5" stroke-linecap="round"/><path d="M16 30 L8 38" stroke="#6b4423" stroke-width="4" stroke-linecap="round"/></svg>',
  coal: '<svg viewBox="0 0 48 48"><path d="M10 30 Q8 20 16 18 Q22 12 30 16 Q40 18 38 30 Q36 40 24 40 Q12 40 10 30 Z" fill="#2b2b30" stroke="#101013" stroke-width="1.5" stroke-linejoin="round"/><path d="M18 24 L22 28 M30 22 L26 30" stroke="#55555e" stroke-width="2" stroke-linecap="round"/></svg>',
  diamond_chest: '<svg viewBox="0 0 48 48"><path d="M17 5 Q20 8 24 8 Q28 8 31 5 L38 7 L44 36 L38 38 L36 22 L35 43 Q35 45 33 45 L15 45 Q13 45 13 43 L12 22 L10 38 L4 36 L10 7 Z" fill="#c9d8e6" stroke="#4a5a68" stroke-width="1.5" stroke-linejoin="round"/><path d="M10 9 L12 12 L14 9 L16 13 L18 9 M30 9 L32 13 L34 9 L36 12 L38 9" stroke="#eef5fb" stroke-width="1.3" fill="none"/><path d="M14 42 L16 39 L18 42 L20 39 L22 42 L24 39 L26 42 L28 39 L30 42 L32 39 L34 42" stroke="#eef5fb" stroke-width="1.3" fill="none"/><path d="M10 28 L12 31 M37 28 L38 31 M16 22 L15 28 M32 22 L33 28" stroke="#9fb3c6" stroke-width="1.5" stroke-linecap="round"/><path d="M24 16 L29 23 L24 31 L19 23 Z" fill="#8fe3ff" stroke="#2a6f8a" stroke-width="1.3" stroke-linejoin="round"/><path d="M24 16 L24 31 M19 23 L29 23" stroke="#e6fbff" stroke-width="0.9" opacity="0.85"/><circle cx="16" cy="34" r="1.1" fill="#8fe3ff"/><circle cx="32" cy="34" r="1.1" fill="#8fe3ff"/><circle cx="40" cy="20" r="1" fill="#8fe3ff"/></svg>',
  diamond_helmet: '<svg viewBox="0 0 48 48"><path d="M8 34 Q8 8 24 8 Q40 8 40 34 L40 40 L8 40 Z" fill="#c9d8e6" stroke="#4a5a68" stroke-width="1.5" stroke-linejoin="round"/><path d="M14 30 L34 30 L34 36 L14 36 Z" fill="#9fb3c6" stroke="#4a5a68" stroke-width="1"/><path d="M18 30 L18 36 M22 30 L22 36 M26 30 L26 36 M30 30 L30 36" stroke="#4a5a68" stroke-width="0.8"/><path d="M24 8 L24 22" stroke="#8fe3ff" stroke-width="2.5" stroke-linecap="round"/><path d="M21 22 L24 26 L27 22 Z" fill="#8fe3ff" stroke="#2a6f8a" stroke-width="1"/></svg>',
  diamond_legs: '<svg viewBox="0 0 48 48"><rect x="8" y="5" width="32" height="9" rx="2" fill="#9fb3c6" stroke="#4a5a68" stroke-width="1.5"/><path d="M9 14 H22 L21 44 H13 Q9 44 9 38 Z" fill="#c9d8e6" stroke="#4a5a68" stroke-width="1.5" stroke-linejoin="round"/><path d="M26 14 H39 V38 Q39 44 35 44 H27 Z" fill="#c9d8e6" stroke="#4a5a68" stroke-width="1.5" stroke-linejoin="round"/><path d="M9 24 H22 M26 24 H39" stroke="#9fb3c6" stroke-width="1.4"/><path d="M15.5 15 L17 19 L15.5 23 L14 19 Z M32.5 15 L34 19 L32.5 23 L31 19 Z" fill="#8fe3ff" stroke="#2a6f8a" stroke-width="0.9"/><path d="M14 30 L18 30 M30 30 L34 30" stroke="#4a5a68" stroke-width="1.2" stroke-linecap="round"/></svg>',
  diamond_boots: '<svg viewBox="0 0 48 48"><path d="M13 5 L24 5 L24 27 L40 31 Q43 39 37 42 L11 42 Q9 33 13 27 Z" fill="#c9d8e6" stroke="#4a5a68" stroke-width="1.5" stroke-linejoin="round"/><path d="M13 5 L24 5 L24 9 L13 9 Z" fill="#9fb3c6" stroke="#4a5a68" stroke-width="1"/><path d="M11 36 L38 36" stroke="#4a5a68" stroke-width="2"/><path d="M18 18 L21 21 L18 24 L15 21 Z" fill="#8fe3ff" stroke="#2a6f8a" stroke-width="0.9"/><path d="M16 30 L20 32 M30 35 L34 35" stroke="#9fb3c6" stroke-width="1.3" stroke-linecap="round"/></svg>',
  gold_chest: '<svg viewBox="0 0 48 48"><path d="M14 8 L20 6 Q24 10 28 6 L34 8 L42 14 L40 40 L8 40 L6 14 Z" fill="#f7d774" stroke="#6b4e14" stroke-width="1.5" stroke-linejoin="round"/><path d="M24 12 L24 38" stroke="#d9a93e" stroke-width="2"/><path d="M12 22 L36 22 M12 30 L36 30" stroke="#d9a93e" stroke-width="1.5"/></svg>',
  gold_helmet: '<svg viewBox="0 0 48 48"><path d="M8 32 Q8 8 24 8 Q40 8 40 32 L40 38 L8 38 Z" fill="#f7d774" stroke="#6b4e14" stroke-width="1.5" stroke-linejoin="round"/><path d="M8 28 L40 28 L40 32 L8 32 Z" fill="#c9962e"/><path d="M24 10 L24 28" stroke="#d9a93e" stroke-width="2"/><rect x="14" y="30" width="20" height="3" fill="#6b4e14"/></svg>',
  gold_legs: '<svg viewBox="0 0 48 48"><rect x="8" y="6" width="32" height="8" rx="2" fill="#d9a93e" stroke="#6b4e14" stroke-width="1.5"/><path d="M9 14 H23 V44 H14 Q9 44 9 38 Z" fill="#f7d774" stroke="#6b4e14" stroke-width="1.5" stroke-linejoin="round"/><path d="M25 14 H39 V38 Q39 44 34 44 H25 Z" fill="#f7d774" stroke="#6b4e14" stroke-width="1.5" stroke-linejoin="round"/><path d="M9 24 H23 M25 24 H39 M9 33 H23 M25 33 H39" stroke="#d9a93e" stroke-width="1.4"/><circle cx="14" cy="19" r="1.6" fill="#a57620"/><circle cx="34" cy="19" r="1.6" fill="#a57620"/><circle cx="14" cy="29" r="1.6" fill="#a57620"/><circle cx="34" cy="29" r="1.6" fill="#a57620"/></svg>',
  gold_boots: '<svg viewBox="0 0 48 48"><path d="M14 6 L24 6 L24 28 L40 32 Q42 40 36 42 L12 42 Q10 34 14 28 Z" fill="#f7d774" stroke="#6b4e14" stroke-width="1.5" stroke-linejoin="round"/><path d="M14 30 L24 30" stroke="#d9a93e" stroke-width="2"/><path d="M12 40 L38 40" stroke="#6b4e14" stroke-width="2"/></svg>',
  gold_pick: '<svg viewBox="0 0 48 48"><path d="M6 18 Q24 2 42 18 L38 22 Q24 12 10 22 Z" fill="#f7d774" stroke="#6b4e14" stroke-width="1.4" stroke-linejoin="round"/><path d="M24 18 L27 42" stroke="#8a5a2b" stroke-width="4" stroke-linecap="round"/></svg>',
  gold_axe: '<svg viewBox="0 0 48 48"><path d="M13 43 L28 18" stroke="#8a5a2b" stroke-width="4" stroke-linecap="round"/><path d="M21 14 L36 10 Q44 14 42 22 Q40 30 30 28 L22 24 Z" fill="#f7d774" stroke="#6b4e14" stroke-width="1.5" stroke-linejoin="round"/></svg>',
  war_blade: '<svg viewBox="0 0 48 48"><path d="M34 5 L41 5 L41 11 L20 33 L14 33 L14 27 Z" fill="#c9d4e3" stroke="#27303d" stroke-width="1.4" stroke-linejoin="round"/><path d="M36 8 L38 8 L38 12" stroke="#ffffff" stroke-width="1" fill="none" opacity="0.7"/><path d="M11 26 L20 35" stroke="#a3262f" stroke-width="3.8" stroke-linecap="round"/><path d="M16 31 L8 39" stroke="#3a2418" stroke-width="4" stroke-linecap="round"/></svg>',
  gold_sword: '<svg viewBox="0 0 48 48"><path d="M34 6 L40 6 L40 12 L20 32 L14 32 L14 26 Z" fill="#f7d774" stroke="#6b4e14" stroke-width="1.4" stroke-linejoin="round"/><path d="M11 25 L20 34" stroke="#6b4e14" stroke-width="3.5" stroke-linecap="round"/><path d="M16 30 L8 38" stroke="#6b4423" stroke-width="4" stroke-linecap="round"/></svg>',
  iron_ingot: '<svg viewBox="0 0 48 48"><path d="M10 20 L36 20 L40 34 L6 34 Z" fill="#8e98a3" stroke="#3d444c" stroke-width="1.5" stroke-linejoin="round"/><path d="M10 20 L16 12 L42 12 L36 20 Z" fill="#e2e8ee" stroke="#3d444c" stroke-width="1.5" stroke-linejoin="round"/><path d="M36 20 L42 12 L40 34 L36 34 Z" fill="#6a737e"/><path d="M14 27 L30 27" stroke="#c4ccd4" stroke-width="1.4" stroke-linecap="round"/></svg>',
  rusty_pick: '<svg viewBox="0 0 48 48"><path d="M6 16 Q22 4 42 16 L38 20 Q24 12 10 20 Z" fill="#8a4b2a" stroke="#4a2a18" stroke-width="1.4" stroke-linejoin="round"/><path d="M24 17 L27 42" stroke="#7a5230" stroke-width="4" stroke-linecap="round"/><path d="M18 22 L26 19 L28 24 L19 27 Z" fill="#9a5a34"/><circle cx="32" cy="30" r="2" fill="#b5563a"/><circle cx="15" cy="32" r="1.6" fill="#b5563a"/></svg>',
  gold_ore: '<svg viewBox="0 0 48 48"><path d="M8 34 L12 18 L22 10 L34 12 L41 22 L40 34 Z" fill="#5f646b" stroke="#2a2d33" stroke-width="1.5" stroke-linejoin="round"/><circle cx="18" cy="24" r="3" fill="#f2c14e"/><circle cx="30" cy="20" r="3" fill="#f2c14e"/><circle cx="27" cy="30" r="2.5" fill="#f2c14e"/></svg>',
  gold_ring: '<svg viewBox="0 0 48 48"><circle cx="24" cy="28" r="13" fill="none" stroke="#c9962e" stroke-width="5"/><circle cx="24" cy="28" r="13" fill="none" stroke="#f7d774" stroke-width="1.5"/><path d="M18 13 L24 6 L30 13 L24 18 Z" fill="#5fd4f0" stroke="#2a6e80" stroke-width="1.4" stroke-linejoin="round"/></svg>',
  gold_ingot: '<svg viewBox="0 0 48 48"><path d="M10 20 L36 20 L40 34 L6 34 Z" fill="#c9962e" stroke="#6b4e14" stroke-width="1.5" stroke-linejoin="round"/><path d="M10 20 L16 12 L42 12 L36 20 Z" fill="#f7d774" stroke="#6b4e14" stroke-width="1.5" stroke-linejoin="round"/><path d="M36 20 L42 12 L40 34 L36 34 Z" fill="#a57620"/><path d="M14 27 L30 27" stroke="#ffe9a8" stroke-width="1.4" stroke-linecap="round"/></svg>',
  diamond_hide: '<svg viewBox="0 0 48 48"><path d="M10 14 Q24 6 38 14 Q44 24 40 36 Q24 44 8 36 Q4 24 10 14 Z" fill="#7d6f63" stroke="#3d3530" stroke-width="1.5"/><path d="M16 20 L22 28 M28 18 L26 30 M34 24 L30 34" stroke="#5b4f46" stroke-width="2" stroke-linecap="round"/><path d="M24 16 L29 23 L24 31 L19 23 Z" fill="#8fe3ff" stroke="#2a6f8a" stroke-width="1.3" stroke-linejoin="round"/><path d="M24 16 L24 31 M19 23 L29 23" stroke="#e6fbff" stroke-width="0.9" opacity="0.85"/></svg>',
  diamond: '<svg viewBox="0 0 48 48"><path d="M14 14 L34 14 L42 22 L24 42 L6 22 Z" fill="#8fe3ff" stroke="#2a6f8a" stroke-width="1.5" stroke-linejoin="round"/><path d="M6 22 L42 22 M14 14 L24 22 L34 14 M24 22 L24 42" stroke="#2a6f8a" stroke-width="1" fill="none"/><path d="M14 14 L24 22 L6 22 Z" fill="#d6f5ff"/></svg>',
  ore: '<svg viewBox="0 0 48 48"><path d="M8 34 L12 18 L22 10 L34 12 L41 22 L38 36 L24 41 Z" fill="#6b6f76" stroke="#2c2f35" stroke-width="1.6" stroke-linejoin="round"/><circle cx="20" cy="24" r="3" fill="#d9783a"/><circle cx="31" cy="28" r="2.6" fill="#e8955a"/><circle cx="26" cy="18" r="2" fill="#d9783a"/></svg>',
  cotton: '<svg viewBox="0 0 48 48"><path d="M24 44 L24 22" stroke="#4e7d3a" stroke-width="3" stroke-linecap="round"/><circle cx="16" cy="18" r="8" fill="#e9e6dc" stroke="#b9b4a4" stroke-width="1.2"/><circle cx="31" cy="16" r="8" fill="#f4f2ea" stroke="#b9b4a4" stroke-width="1.2"/><circle cx="24" cy="10" r="7" fill="#ffffff" stroke="#b9b4a4" stroke-width="1.2"/></svg>',
  thread: '<svg viewBox="0 0 48 48"><path d="M10 14 Q24 2 36 14 Q44 26 30 34 Q16 42 12 30 Q8 20 22 20 Q34 22 36 36" stroke="#d9d4c4" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M10 14 Q24 2 36 14 Q44 26 30 34 Q16 42 12 30 Q8 20 22 20 Q34 22 36 36" stroke="#9c9685" stroke-width="0.8" fill="none" stroke-dasharray="2 2"/></svg>',
  fishing_rod: '<svg viewBox="0 0 48 48"><path d="M10 40 L40 8" stroke="#8a5a2b" stroke-width="3" stroke-linecap="round"/><path d="M40 8 Q42 20 38 34" stroke="#d9d4c4" stroke-width="1" fill="none"/><path d="M38 34 L34 40" stroke="#9c9685" stroke-width="1"/><circle cx="38" cy="36" r="2" fill="#d9783a"/><circle cx="10" cy="40" r="3" fill="#6b6f76"/></svg>',
  cooked_fish: '<svg viewBox="0 0 48 48"><path d="M7 24 Q17 11 30 24 Q17 37 7 24 Z" fill="#c9793a" stroke="#6b3a14" stroke-width="1.5" stroke-linejoin="round"/><path d="M30 24 L42 14 L40 24 L42 34 Z" fill="#b5692f" stroke="#6b3a14" stroke-width="1.5" stroke-linejoin="round"/><path d="M14 24 Q18 19 24 22" stroke="#f0b26a" stroke-width="2" fill="none" stroke-linecap="round"/><circle cx="13" cy="22" r="1.6" fill="#3a1d08"/></svg>',
  iron_chest: '<svg viewBox="0 0 48 48"><path d="M14 8 L20 6 Q24 10 28 6 L34 8 L42 14 L40 40 L8 40 L6 14 Z" fill="#c9d0d8" stroke="#3d444c" stroke-width="1.5" stroke-linejoin="round"/><path d="M24 12 L24 38" stroke="#8d96a0" stroke-width="2"/><path d="M12 22 L36 22 M12 30 L36 30" stroke="#8d96a0" stroke-width="1.5"/></svg>',
  iron_helmet: '<svg viewBox="0 0 48 48"><path d="M8 32 Q8 8 24 8 Q40 8 40 32 L40 38 L8 38 Z" fill="#c9d0d8" stroke="#3d444c" stroke-width="1.5" stroke-linejoin="round"/><path d="M8 28 L40 28 L40 32 L8 32 Z" fill="#7a838d"/><path d="M24 10 L24 28" stroke="#8d96a0" stroke-width="2"/><rect x="14" y="30" width="20" height="3" fill="#3d444c"/></svg>',
  iron_legs: '<svg viewBox="0 0 48 48"><rect x="8" y="6" width="32" height="8" rx="2" fill="#8d96a0" stroke="#3d444c" stroke-width="1.5"/><path d="M9 14 H23 V44 H14 Q9 44 9 38 Z" fill="#c9d0d8" stroke="#3d444c" stroke-width="1.5" stroke-linejoin="round"/><path d="M25 14 H39 V38 Q39 44 34 44 H25 Z" fill="#c9d0d8" stroke="#3d444c" stroke-width="1.5" stroke-linejoin="round"/><path d="M9 24 H23 M25 24 H39 M9 33 H23 M25 33 H39" stroke="#8d96a0" stroke-width="1.4"/><circle cx="14" cy="19" r="1.6" fill="#5a616b"/><circle cx="34" cy="19" r="1.6" fill="#5a616b"/><circle cx="14" cy="29" r="1.6" fill="#5a616b"/><circle cx="34" cy="29" r="1.6" fill="#5a616b"/></svg>',
  iron_boots: '<svg viewBox="0 0 48 48"><path d="M14 6 L24 6 L24 28 L40 32 Q42 40 36 42 L12 42 Q10 34 14 28 Z" fill="#c9d0d8" stroke="#3d444c" stroke-width="1.5" stroke-linejoin="round"/><path d="M14 30 L24 30" stroke="#8d96a0" stroke-width="2"/><path d="M12 40 L38 40" stroke="#3d444c" stroke-width="2"/></svg>',
  berry: '<svg viewBox="0 0 48 48"><path d="M22 14 Q26 8 32 10" stroke="#3f6b2f" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="18" cy="27" r="8" fill="#c8203a"/><circle cx="31" cy="25" r="8" fill="#d9304b"/><circle cx="24" cy="37" r="7" fill="#b01a33"/><circle cx="15" cy="24" r="2" fill="#ffd0d8"/><circle cx="28" cy="22" r="2" fill="#ffd0d8"/></svg>',
  stone: '<svg viewBox="0 0 48 48"><path d="M8 32 Q6 20 16 14 Q28 8 38 16 Q44 24 40 34 Q30 42 18 40 Q9 39 8 32 Z" fill="#8d9096" stroke="#3d4248" stroke-width="1.6" stroke-linejoin="round"/><path d="M16 22 Q24 18 32 22" stroke="#c4c8ce" stroke-width="2.4" fill="none" stroke-linecap="round"/></svg>',
  wolf_hide: '<svg viewBox="0 0 48 48"><path d="M10 14 Q24 6 38 14 Q44 24 40 36 Q24 44 8 36 Q4 24 10 14 Z" fill="#7d6f63" stroke="#3d3530" stroke-width="1.5"/><path d="M16 20 L22 28 M28 18 L26 30 M34 24 L30 34" stroke="#5b4f46" stroke-width="2" stroke-linecap="round"/></svg>',
  jam: '<svg viewBox="0 0 48 48"><rect x="12" y="14" width="24" height="26" rx="3" fill="#b8325a" stroke="#4a1424" stroke-width="1.5"/><rect x="10" y="9" width="28" height="7" rx="2" fill="#d9c28a" stroke="#6b5530" stroke-width="1.4"/><path d="M16 24 H32" stroke="#e9768f" stroke-width="2" stroke-linecap="round"/></svg>',
  bone: '<svg viewBox="0 0 48 48"><path d="M14 20 L34 20 L34 16 A5 5 0 1 1 42 20 A5 5 0 1 1 34 28 L34 24 L14 24 L14 28 A5 5 0 1 1 6 24 A5 5 0 1 1 14 16 Z" fill="#e6e0cf" stroke="#6b6250" stroke-width="1.5" stroke-linejoin="round"/></svg>',
  forest_essence: '<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="17" fill="#1d2e1f" stroke="#6bb07a" stroke-width="1.6"/><circle cx="24" cy="24" r="9" fill="#7fd68f" opacity="0.85"/><circle cx="21" cy="21" r="3" fill="#e6ffe9"/></svg>',
  snake_fang: '<svg viewBox="0 0 48 48"><path d="M16 10 Q24 7 32 10 Q30 24 24 40 Q18 24 16 10 Z" fill="#f1ead6" stroke="#8a7f66" stroke-width="1.5" stroke-linejoin="round"/><path d="M24 14 Q25 24 24 34" stroke="#d9cfb4" stroke-width="1.2" fill="none"/></svg>',
  sand_key: '<svg viewBox="0 0 48 48"><g fill="#a0582c"><path d="M14 14.5 A9.5 9.5 0 1 1 13.9 14.5 Z" fill="none" stroke="#a0582c" stroke-width="5"/><rect x="21" y="22" width="23" height="4"/><rect x="36" y="26" width="4" height="5"/><rect x="41" y="26" width="4" height="4"/></g><circle cx="8" cy="16" r="1.3" fill="#5a2e14"/><circle cx="10" cy="33" r="1.1" fill="#5a2e14"/><circle cx="30" cy="18" r="1" fill="#5a2e14"/></svg>',
  tower_key: '<svg viewBox="0 0 48 48"><g fill="#8a6fd0"><path d="M14 14.5 A9.5 9.5 0 1 1 13.9 14.5 Z" fill="none" stroke="#8a6fd0" stroke-width="5"/><rect x="21" y="22" width="23" height="4"/><rect x="36" y="26" width="4" height="5"/><rect x="41" y="26" width="4" height="4"/></g><circle cx="8" cy="16" r="1.3" fill="#5a2e14"/><circle cx="10" cy="33" r="1.1" fill="#5a2e14"/><circle cx="30" cy="18" r="1" fill="#5a2e14"/></svg>',
  desert_letter: '<svg viewBox="0 0 48 48"><rect x="8" y="13" width="32" height="22" rx="2" fill="#f4ead2" stroke="#6b4a1f" stroke-width="1.5"/><path d="M8 14 L24 27 L40 14" fill="none" stroke="#6b4a1f" stroke-width="1.5" stroke-linejoin="round"/><circle cx="24" cy="26" r="3" fill="#9b2c2c"/></svg>',
  desert_essence: '<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="17" fill="#6b4a1f" stroke="#d9a441" stroke-width="1.6"/><circle cx="24" cy="24" r="9" fill="#f0c15a" opacity="0.85"/><circle cx="21" cy="21" r="3" fill="#fff3cf"/></svg>',
  essence: '<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="17" fill="#2b1d3a" stroke="#8a6bb0" stroke-width="1.6"/><circle cx="24" cy="24" r="9" fill="#a57fd6" opacity="0.85"/><circle cx="21" cy="21" r="3" fill="#e9dcff"/></svg>',
  magic_rune: '<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="17" fill="#2b1d3a" stroke="#b993ff" stroke-width="2"/><path d="M24 12 L33 30 L24 36 L15 30 Z" fill="none" stroke="#e9dcff" stroke-width="2"/><circle cx="24" cy="24" r="3" fill="#b993ff"/></svg>',
  bone_key: '<svg viewBox="0 0 48 48"><circle cx="14" cy="24" r="8" fill="#e6e0cf" stroke="#6b6250" stroke-width="1.5"/><circle cx="14" cy="24" r="3" fill="#3b3d44"/><path d="M22 24 L42 24 M36 24 L36 30 M30 24 L30 29" stroke="#e6e0cf" stroke-width="4" stroke-linecap="round"/><path d="M22 24 L42 24 M36 24 L36 30 M30 24 L30 29" stroke="#6b6250" stroke-width="1" fill="none"/></svg>',
  scorpion_shell: '<svg viewBox="0 0 48 48"><ellipse cx="24" cy="27" rx="16" ry="14" fill="#8a5a2b" stroke="#2a1808" stroke-width="1.6"/><path d="M24 15 L24 40 M14 23 L34 23 M12 31 L36 31" stroke="#5a3819" stroke-width="1.6"/><circle cx="24" cy="11" r="4" fill="#c99150" stroke="#2a1808" stroke-width="1.4"/></svg>',
  scorpion_sword: '<svg viewBox="0 0 48 48"><path d="M34 5 L41 5 L41 11 L20 33 L14 33 L14 27 Z" fill="#b9c77a" stroke="#2a1808" stroke-width="1.4" stroke-linejoin="round"/><path d="M11 27 L20 36" stroke="#2a1808" stroke-width="3.5" stroke-linecap="round"/><circle cx="12" cy="39" r="3" fill="#7fbf3f" stroke="#2a1808"/></svg>',
  scorpion_chest: '<svg viewBox="0 0 48 48"><path d="M14 8 L20 6 Q24 10 28 6 L34 8 L42 14 L40 40 L8 40 L6 14 Z" fill="#a58a4a" stroke="#2a1808" stroke-width="1.5" stroke-linejoin="round"/><path d="M24 12 L24 38" stroke="#8d96a0" stroke-width="2"/><path d="M12 22 L36 22 M12 30 L36 30" stroke="#8d96a0" stroke-width="1.5"/><path d="M24 14 L24 30" stroke="#b9c77a" stroke-width="2" opacity="0.7"/></svg>',
  scorpion_helmet: '<svg viewBox="0 0 48 48"><path d="M8 32 Q8 8 24 8 Q40 8 40 32 L40 38 L8 38 Z" fill="#a58a4a" stroke="#2a1808" stroke-width="1.5" stroke-linejoin="round"/><path d="M8 28 L40 28 L40 32 L8 32 Z" fill="#7a838d"/><path d="M24 10 L24 28" stroke="#8d96a0" stroke-width="2"/><rect x="14" y="30" width="20" height="3" fill="#2a1808"/><path d="M24 14 L24 30" stroke="#b9c77a" stroke-width="2" opacity="0.7"/></svg>',
  scorpion_legs: '<svg viewBox="0 0 48 48"><rect x="8" y="6" width="32" height="8" rx="2" fill="#8d96a0" stroke="#2a1808" stroke-width="1.5"/><path d="M9 14 H23 V44 H14 Q9 44 9 38 Z" fill="#a58a4a" stroke="#2a1808" stroke-width="1.5" stroke-linejoin="round"/><path d="M25 14 H39 V38 Q39 44 34 44 H25 Z" fill="#a58a4a" stroke="#2a1808" stroke-width="1.5" stroke-linejoin="round"/><path d="M9 24 H23 M25 24 H39 M9 33 H23 M25 33 H39" stroke="#8d96a0" stroke-width="1.4"/><circle cx="14" cy="19" r="1.6" fill="#5a616b"/><circle cx="34" cy="19" r="1.6" fill="#5a616b"/><circle cx="14" cy="29" r="1.6" fill="#5a616b"/><circle cx="34" cy="29" r="1.6" fill="#5a616b"/><path d="M24 14 L24 30" stroke="#b9c77a" stroke-width="2" opacity="0.7"/></svg>',
  scorpion_boots: '<svg viewBox="0 0 48 48"><path d="M14 6 L24 6 L24 28 L40 32 Q42 40 36 42 L12 42 Q10 34 14 28 Z" fill="#a58a4a" stroke="#2a1808" stroke-width="1.5" stroke-linejoin="round"/><path d="M14 30 L24 30" stroke="#8d96a0" stroke-width="2"/><path d="M12 40 L38 40" stroke="#2a1808" stroke-width="2"/><path d="M24 14 L24 30" stroke="#b9c77a" stroke-width="2" opacity="0.7"/></svg>',
  bone_sword: '<svg viewBox="0 0 48 48"><path d="M34 8 L40 8 L40 14 L20 34 L14 34 L14 28 Z" fill="#e6e0cf" stroke="#6b6250" stroke-width="1.4" stroke-linejoin="round"/><path d="M11 27 L20 36" stroke="#3b3d44" stroke-width="3.5" stroke-linecap="round"/><path d="M17 31 L9 39" stroke="#8d7a58" stroke-width="4" stroke-linecap="round"/></svg>',
  wood_sword: '<svg viewBox="0 0 48 48"><path d="M34 8 L40 8 L40 14 L20 34 L14 34 L14 28 Z" fill="#d7a862" stroke="#5a3a1a" stroke-width="1.4" stroke-linejoin="round"/><path d="M11 27 L20 36" stroke="#5a3a1a" stroke-width="3.5" stroke-linecap="round"/><path d="M17 31 L9 39" stroke="#6b4423" stroke-width="4" stroke-linecap="round"/></svg>',
};
// цвета редкости: название и слово редкости в подсказке предмета
const RARITY_COLOR = { 'Обычный': '#8fa3b8', 'Необычный': '#4ea1ff', 'Редкий': '#4ade80' };
const rarityOf = id => (ITEMS[id] && ITEMS[id].rarity) || '';
const rStyle = id => (RARITY_COLOR[rarityOf(id)] ? ` style="color:${RARITY_COLOR[rarityOf(id)]}"` : '');
const ITEMS = {
  chest: { rarity: 'Обычный', name: 'Сундук', stack: true, furniture: true, desc: 'Деревянный сундук с 16 ячейками. Ставится и забирается клавишей R, открывается клавишей E.' },
  log:      { rarity: 'Обычный', name: 'Бревно', stack: true, desc: 'Ровный кусок дерева. Нужен для ремесла.' },
  axe_worn: { rarity: 'Обычный', name: 'Ржавый топор', tool: true, damage: 1, desc: 'Старый топор, покрытый ржавчиной. Рубит деревья.' },
  snake_fang: { rarity: 'Необычный', name: 'Клык змеи', stack: true, desc: 'Ядовитый клык пустынной змеи. Пригодится в ремесле.' },
  sand_key: { rarity: 'Редкий', name: 'Ключ от шахты', stack: false, desc: 'Ржавый ключ от заброшенной шахты в глубине пустыни. Самир сказал, что он откроет вход.' },
  magic_rune: { rarity: 'Редкий', name: 'Магическая руна', stack: true, desc: 'Руна, снятая с королевы скелетов. Пока без применения.' },
  tower_key: { rarity: 'Редкий', name: 'Ключ башни', stack: false, desc: 'Холодный ключ, выкованный магами башни. Открывает запертую дверь в комнату босса на этом визите.' },
  desert_letter: { rarity: 'Необычный', name: 'Письмо для Самира', stack: false, desc: 'Запечатанное письмо от Освальда. Его нужно передать Самиру в песчаной деревне.' },
  desert_essence: { rarity: 'Необычный', name: 'Эссенция песка', stack: true, desc: 'Тёплая сущность, оставшаяся от пустынных змей. Пригодится в ремесле.' },
  essence: { rarity: 'Необычный', name: 'Эссенция нежити', stack: true, desc: 'Тёмная сущность, оставшаяся от скелетов. Пригодится в ремесле.' },
  forest_essence: { rarity: 'Необычный', name: 'Эссенция леса', stack: true, desc: 'Зелёная сущность, оставшаяся от волков. Пригодится в ремесле.' },
  bone: { rarity: 'Обычный', name: 'Кость', stack: true, desc: 'Старая кость скелета. Пригодится в ремесле.' },
  jam: { rarity: 'Необычный', name: 'Варенье', stack: true, desc: 'Домашнее варенье из лесных ягод. Матильда будет рада.' },
  bone_key: { rarity: 'Необычный', name: 'Костяной ключ', desc: 'Ключ, выточенный из кости. Открывает дверь в новую часть шахты.' },
  bone_sword: { rarity: 'Необычный', name: 'Костяной меч', weapon: true, damage: 4, desc: 'Меч из костей Скелета-короля.' },
  scorpion_shell: { rarity: 'Редкий', name: 'Панцирь скорпиона', stack: true, desc: 'Твёрдый панцирь Песчаного скорпиона. Пригодится в ремесле.' },
  scorpion_chest: { rarity: 'Редкий', name: 'Нагрудник скорпиона', armor: true, slot: 'body', def: 6, hpBonus: 18, desc: 'Нагрудник из панциря скорпиона. +18 к макс. HP, защита 6.' },
  scorpion_helmet: { rarity: 'Редкий', name: 'Шлем скорпиона', armor: true, slot: 'head', def: 5, hpBonus: 10, desc: 'Шлем из панциря скорпиона. +10 к макс. HP, защита 5.' },
  scorpion_legs: { rarity: 'Редкий', name: 'Штаны скорпиона', armor: true, slot: 'legs', def: 5, hpBonus: 11, desc: 'Штаны из панциря скорпиона. +11 к макс. HP, защита 5.' },
  scorpion_boots: { rarity: 'Редкий', name: 'Ботинки скорпиона', armor: true, slot: 'feet', def: 4, hpBonus: 8, desc: 'Лёгкие ботинки из панциря скорпиона. +8 к макс. HP, защита 4.' },
  scorpion_sword: { rarity: 'Редкий', name: 'Меч скорпиона', weapon: true, damage: 8, poison: true, desc: 'Меч из хитинового жала скорпиона. Урон: 8. Отравляет врага при ударе.' },
  wood_sword: { rarity: 'Обычный', name: 'Деревянный меч', weapon: true, damage: 2, desc: 'Простой меч из дерева.' },
  wolf_hide:  { rarity: 'Обычный', name: 'Шкура', stack: true, desc: 'Ценный трофей. Пригодится в ремесле.' },
  wolf_coat:  { rarity: 'Обычный', name: 'Шуба из кожи волка', armor: true, slot: 'body', def: 1, hpBonus: 10, desc: 'Тёплая шуба из волчьих шкур.' },
  iron_pick:  { rarity: 'Обычный', name: 'Железная кирка', tool: true, pick: true, damage: 2, desc: 'Прочная кирка из железа.' },
  iron_axe:   { rarity: 'Обычный', name: 'Железный топор', tool: true, damage: 2, desc: 'Топор из железа.' },
  iron_sword: { rarity: 'Обычный', name: 'Железный меч', weapon: true, damage: 3, desc: 'Меч из железного слитка.' },
  gold_pick:  { rarity: 'Необычный', name: 'Золотая кирка', tool: true, pick: true, damage: 3, desc: 'Кирка для шахты из золота. Урон: 3.' },
  gold_axe:   { rarity: 'Необычный', name: 'Золотой топор', tool: true, damage: 3, desc: 'Топор для деревьев из золота. Урон: 3.' },
  gold_sword: { rarity: 'Необычный', name: 'Золотой меч', weapon: true, damage: 4, desc: 'Простое оружие из золота. Урон: 4.' },
  war_blade: { rarity: 'Редкий', name: 'Клинок войны', weapon: true, damage: 6, desc: 'Боевой клинок, сильнее золотого меча. Урон: 6.' },
  cooked_fish:{ rarity: 'Обычный', name: 'Жареная рыба', stack: true, food: { status: 'sated' }, desc: 'Сочная жареная рыба. Возьми в руку и нажми на слот — съешь: даёт сытость на 2 минуты.' },
  coal:       { rarity: 'Обычный', name: 'Уголь', stack: true, desc: 'Чёрный уголь из шахты. Топливо для печи.' },
  lost_scarf: { rarity: 'Необычный', name: 'Платок Матильды', stack: false, desc: 'Вышитый платок Матильды. Она обрадуется, если вернуть его.' },
  iron_ingot: { rarity: 'Обычный', name: 'Железный слиток', stack: true, desc: 'Слиток железа, выплавленный в печи. Пригодится в ремесле.' },
  rusty_pick: { rarity: 'Обычный', name: 'Ржавая кирка', tool: true, pick: true, damage: 1, desc: 'Старая кирка с ржавым железом.' },
  diamond:    { rarity: 'Редкий', name: 'Алмаз', stack: true, desc: 'Редкий драгоценный камень из шахты.' },
  diamond_hide: { rarity: 'Редкий', name: 'Алмазная кожа', stack: true, desc: 'Кожа, укреплённая алмазной крошкой. Пригодится в ремесле.' },
  diamond_chest: { rarity: 'Редкий', name: 'Алмазная шуба', armor: true, slot: 'body', def: 5, hpBonus: 15, desc: 'Шуба из алмазной кожи. +15 к макс. HP, защита 5.' },
  diamond_helmet: { rarity: 'Редкий', name: 'Алмазный шлем', armor: true, slot: 'head', def: 4, hpBonus: 8, desc: 'Шлем из алмазной кожи. +8 к макс. HP, защита 4.' },
  diamond_legs: { rarity: 'Редкий', name: 'Алмазные штаны', armor: true, slot: 'legs', def: 4, hpBonus: 9, desc: 'Штаны из алмазной кожи. +9 к макс. HP, защита 4.' },
  diamond_boots: { rarity: 'Редкий', name: 'Алмазные ботинки', armor: true, slot: 'feet', def: 3, hpBonus: 6, desc: 'Лёгкие ботинки из алмазной кожи. +6 к макс. HP, защита 3.' },
  gold_ore:   { rarity: 'Необычный', name: 'Золотая руда', stack: true, desc: 'Блестящая золотая руда из шахты. Её плавят в печи.' },
  gold_ingot: { rarity: 'Необычный', name: 'Золотой слиток', stack: true, desc: 'Слиток золота, выплавленный в печи.' },
  gold_ring: { rarity: 'Редкий', name: 'Золотое кольцо', armor: true, slot: 'ring', dmgBonus: 0.1, desc: 'Золотое кольцо с алмазом. +10% к урону.' },
  ore:        { rarity: 'Обычный', name: 'Железная руда', stack: true, desc: 'Бурая железная руда из шахты. Её плавят в кузнице.' },
  iron_chest: { rarity: 'Обычный', name: 'Железный нагрудник', armor: true, slot: 'body', def: 3, hpBonus: 8, desc: 'Нагрудник из железных слитков. +8 к макс. HP, защита 3: каждый удар по тебе слабее на 3.' },
  iron_helmet:{ rarity: 'Обычный', name: 'Железный шлем', armor: true, slot: 'head', def: 2, hpBonus: 4, desc: 'Шлем из железа. +4 к макс. HP, защита 2.' },
  iron_legs:  { rarity: 'Обычный', name: 'Железные штаны', armor: true, slot: 'legs', def: 2, hpBonus: 5, desc: 'Штаны из железных пластин. +5 к макс. HP, защита 2.' },
  gold_chest: { rarity: 'Необычный', name: 'Золотой нагрудник', armor: true, slot: 'body', def: 4, hpBonus: 12, desc: 'Нагрудник из золота. +12 к макс. HP, защита 4.' },
  gold_helmet:{ rarity: 'Необычный', name: 'Золотой шлем', armor: true, slot: 'head', def: 3, hpBonus: 6, desc: 'Шлем из золота. +6 к макс. HP, защита 3.' },
  gold_legs:  { rarity: 'Необычный', name: 'Золотые штаны', armor: true, slot: 'legs', def: 3, hpBonus: 7, desc: 'Штаны из золотых пластин. +7 к макс. HP, защита 3.' },
  gold_boots: { rarity: 'Обычный', name: 'Золотые ботинки', armor: true, slot: 'feet', def: 2, hpBonus: 5, desc: 'Лёгкие золотые ботинки. +5 к макс. HP, защита 2.' },
  iron_boots: { rarity: 'Обычный', name: 'Железные ботинки', armor: true, slot: 'feet', def: 1, hpBonus: 3, desc: 'Тяжёлые ботинки. +3 к макс. HP, защита 1.' },
  berry:      { rarity: 'Обычный', name: 'Ягоды', stack: true, desc: 'Лесные ягоды. Пригодится в ремесле.' },
  stone:      { rarity: 'Обычный', name: 'Камень', stack: true, desc: 'Тяжёлый камень. Может пригодиться в ремесле.' },
  cotton:     { rarity: 'Обычный', name: 'Хлопок', stack: true, desc: 'Пушистый хлопок с куста. Пригодится в ремесле.' },
  thread:     { rarity: 'Обычный', name: 'Нитки', stack: true, desc: 'Крепкие нитки из хлопка. Нужны для снастей.' },
  fishing_rod:{ rarity: 'Обычный', name: 'Удочка', rod: true, desc: 'Удочка из дерева, камня и ниток.' },
};
const backpack = Array(24).fill(null);      // { id, count }
const hotbarItems = Array(7).fill(null);    // { id, count }

// предмет кладётся в быстрый доступ (для инструментов) или в рюкзак
// предметы, которые игрок хотя бы раз получил: по ним открываются рецепты
const discoveredItems = new Set();
function recipeKnown(r) { return r.ingredients.some(ing => discoveredItems.has(ing.id)); }
const craftUnseen = new Set();   // рецепты, которые открылись и ещё не были показаны игроку
function addItem(id, count = 1, extra) {
  const firstTime = !discoveredItems.has(id);
  const ok = addItemRaw(id, count, extra);
  if (ok) {
    if (firstTime) {
      for (const r of CRAFT_RECIPES) {
        if (r.ingredients.some(i => i.id === id) && !recipeKnown(r)) craftUnseen.add(r.id);
      }
    }
    discoveredItems.add(id);
    syncQuest();
    renderHotbar();   // подбор с земли тоже сразу обновляет хотбар
    if (inventoryOpen && invTab === 'craft') renderCraft();
  }
  return ok;
}
function addItemRaw(id, count = 1, extra = {}) {
  // сначала хотбар (броня в хотбар не кладётся), потом рюкзак
  const def = ITEMS[id];
  const canHot = !def.armor;
  if (def.stack) {
    const hs = canHot ? hotbarItems.find(s => s && s.id === id) : null;
    if (hs) { hs.count += count; return true; }
    if (canHot) {
      const hb = hotbarItems.indexOf(null);
      if (hb !== -1) { hotbarItems[hb] = { id, count }; return true; }
    }
    const same = backpack.find(s => s && s.id === id);
    if (same) { same.count += count; return true; }
    const bp = backpack.indexOf(null);
    if (bp !== -1) { backpack[bp] = { id, count }; return true; }
    return false;
  }
  const freeHot = canHot ? hotbarItems.filter(s => !s).length : 0;
  const freeBp = backpack.filter(s => !s).length;
  if (freeHot + freeBp < count) return false;
  for (let n = 0; n < count; n++) {
    if (canHot) {
      const hb = hotbarItems.indexOf(null);
      if (hb !== -1) { hotbarItems[hb] = { id, count: 1, ...extra }; continue; }
    }
    backpack[backpack.indexOf(null)] = { id, count: 1, ...extra };
  }
  return true;
}

let inventoryOpen = false;
let selectedSlot = 0;

const SKILL_ICON = {
  sprint: '<svg viewBox="0 0 48 48"><circle cx="28" cy="12" r="4" fill="#bfe3ff"/><path d="M26 20 L30 30 L24 38 M30 30 L38 34 M26 20 L16 26 M26 22 L20 26" stroke="#bfe3ff" stroke-width="3.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  heal: '<svg viewBox="0 0 48 48"><path d="M20 8 L28 8 L28 20 L40 20 L40 28 L28 28 L28 40 L20 40 L20 28 L8 28 L8 20 L20 20 Z" fill="#4ade80" stroke="#c8f7d6" stroke-width="1.5" stroke-linejoin="round"/></svg>',
  spin: '<svg viewBox="0 0 48 48"><path d="M10 38 A20 20 0 0 1 38 10" fill="none" stroke="#7fd0ff" stroke-width="3" stroke-linecap="round"/><path d="M24 24 L40 8" stroke="#e6eef5" stroke-width="4" stroke-linecap="round"/><circle cx="24" cy="24" r="3" fill="#7fd0ff"/></svg>',
  shield: '<svg viewBox="0 0 48 48"><path d="M24 8 L38 13 L38 24 Q38 36 24 42 Q10 36 10 24 L10 13 Z" fill="#6fa8e0" stroke="#cfe6ff" stroke-width="2"/></svg>',
  dash: '<svg viewBox="0 0 48 48"><path d="M8 18 L30 18 M12 26 L36 26 M10 34 L28 34" stroke="#e8f2ff" stroke-width="3" stroke-linecap="round"/><path d="M34 10 L42 24 L34 38" stroke="#fff" stroke-width="2" fill="none"/></svg>',
};
const BACKPACK_ICON = '<svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg"><path d="M16 16 Q16 6 24 6 Q32 6 32 16" stroke="#8a5a2b" stroke-width="3" fill="none"/><rect x="10" y="16" width="28" height="26" rx="6" fill="#c08a52"/><rect x="14" y="26" width="20" height="10" rx="2" fill="#8a5a2b"/></svg>';
const SILHOUETTE = '<svg viewBox="0 0 160 320" xmlns="http://www.w3.org/2000/svg"><circle cx="80" cy="42" r="30" fill="#0d0d0f"/><path d="M48 84 Q80 70 112 84 L128 120 L132 200 L118 200 L112 150 L108 200 L112 300 L92 304 L84 236 L76 236 L68 304 L48 300 L52 200 L48 150 L42 200 L28 200 L32 120 Z" fill="#0d0d0f"/></svg>';

function slotHTML(st, isHotbar, key) {
  let h = isHotbar ? `<span class="hk">${key}</span>` : '';
  if (st) {
    h += ICON[st.id];
    if (ITEMS[st.id].stack) h += `<span class="cnt">${st.count}</span>`;
  }
  return h;
}

function renderHotbar() {
  document.querySelectorAll('[data-bp]').forEach(el => {
    el.innerHTML = slotHTML(backpack[+el.dataset.bp], false);
  });
  document.querySelectorAll('[data-eq]').forEach(el => {
    const id = player.gear[el.dataset.eq];
    el.innerHTML = id ? slotHTML({ id, count: 1 }, false) : '';
  });
  document.querySelectorAll('[data-hb]').forEach(el => {
    const i = +el.dataset.hb;
    el.innerHTML = slotHTML(hotbarItems[i], true, i + 1);
    el.classList.toggle('sel', i === selectedSlot);
  });
}

function buildHotbar() {
  document.getElementById('hotbar').innerHTML =
    Array.from({ length: 7 }, (_, i) =>
      `<div class="slot panel" data-hb="${i}"><span class="hk">${i + 1}</span></div>`
    ).join('');
  renderHotbar();
}

function buildInventoryUI() {
  const skill = (key, icon) =>
    `<div class="skill"><div class="skill-key">${key}</div><div class="skill-btn">${icon}</div></div>`;
  const empty = (cls) => `<div class="slot ${cls || ''}"></div>`;
  document.getElementById('inv').innerHTML = `
    <div class="inv-head">
      ${BACKPACK_ICON}
      <div class="inv-tabs">
        <button class="inv-tab active" id="invTabInv">Инвентарь</button>
        <button class="inv-tab" id="invTabStats">Прокачка<span class="tab-badge hidden" id="statBadge"></span></button>
        <button class="inv-tab" id="invTabInfo">Статы</button>
        <button class="inv-tab" id="craftTab">Крафт</button>
      </div>
      <button class="inv-close" id="invClose">✕</button>
    </div>
    <div class="inv-grid" id="invGrid">
      <div class="col-left">
        <div class="equip-area">
          <div class="equip-col">
            <div class="slot" data-eq="head"></div><div class="slot" data-eq="body"></div><div class="slot" data-eq="legs"></div><div class="slot" data-eq="feet"></div>
          </div>
          <div class="silhouette">${SILHOUETTE}</div>
          <div class="rings-col">
            <div class="slot ring" data-eq="ring"></div>
            <div class="slot ring"></div>
          </div>
        </div>
        <div class="sec-title">Скиллы</div>
        <div class="skill-row" id="skillRow">
        </div>
      </div>
      <div class="col-right">
        <div class="sec-title">Рюкзак</div>
        <div class="grid6">${Array.from({ length: 24 }, (_, i) => `<div class="slot" data-bp="${i}"></div>`).join('')}</div>
        <div class="sec-title">Быстрый доступ</div>
        <div class="grid7">${Array.from({ length: 7 }, (_, i) =>
          `<div class="slot" data-hb="${i}"><span class="hk">${i + 1}</span></div>`).join('')}</div>
      </div>
    </div>`;
  document.getElementById('invClose').addEventListener('click', closeInventory);
  document.getElementById('craftTab').addEventListener('click', () => setInvTab('craft'));
  document.getElementById('invTabInv').addEventListener('click', () => setInvTab('inv'));
  document.getElementById('invTabStats').addEventListener('click', () => setInvTab('stats'));
  document.getElementById('invTabInfo').addEventListener('click', () => setInvTab('info'));
  document.getElementById('inv').insertAdjacentHTML('beforeend', '<div class="stats-view hidden" id="statsView"></div>');
  document.getElementById('inv').insertAdjacentHTML('beforeend', '<div class="stats-view hidden" id="infoView"></div>');
  renderHotbar();
}

let invTab = 'inv';
function setInvTab(tab) {
  invTab = tab;
  document.getElementById('invGrid').classList.toggle('hidden', tab !== 'inv');
  document.getElementById('statsView').classList.toggle('hidden', tab !== 'stats');
  document.getElementById('craftView').classList.toggle('hidden', tab !== 'craft');
  document.getElementById('infoView').classList.toggle('hidden', tab !== 'info');
  document.getElementById('invTabInfo').classList.toggle('active', tab === 'info');
  document.getElementById('invTabInv').classList.toggle('active', tab === 'inv');
  document.getElementById('invTabStats').classList.toggle('active', tab === 'stats');
  document.getElementById('craftTab').classList.toggle('active', tab === 'craft');
  if (tab === 'stats') renderStats();
  document.getElementById('inv').classList.toggle('craft-active', tab === 'craft');
  if (tab === 'craft') renderCraft();
  if (tab === 'info') renderInfo();
}
function spendPoint(k) {
  const d = STAT_DEFS.find(x => x.key === k);
  if (!d || freePoints() <= 0 || player.stats[k] >= d.max) return;
  player.stats[k]++;
  recalcMaxHp();
  if (k === 'vit') player.hp += 10;
  player.stamina = Math.min(player.stamina, maxStamina());
  renderStats();
  updateStatusBars();
  saveGame();
}
function renderStats() {
  const view = document.getElementById('statsView');
  if (!view) return;
  const free = freePoints();
  const max = player.level >= MAX_LEVEL;
  const need = max ? 0 : xpToNext(player.level);
  view.innerHTML = `
    <div class="st-head">
      <div class="st-lvl">Уровень <b>${player.level}</b><span> / ${MAX_LEVEL}</span></div>
      <div class="st-xp">
        <div class="st-xp-txt">${max ? 'Максимальный уровень' : `${player.xp} / ${need} XP`}</div>
        <div class="st-xp-bar"><div style="width:${max ? 100 : Math.min(100, player.xp / need * 100)}%"></div></div>
      </div>
    </div>
    <div class="st-points">Очки характеристик: <b>${free}</b></div>
    <div class="st-list">
      ${STAT_DEFS.map(d => `
        <div class="st-row">
          <div class="st-info">
            <div class="st-name">${d.name}</div>
            <div class="st-desc">${d.desc}</div>
          </div>
          <div class="st-val">${statText(d.key)}</div>
          <div class="st-pts">${player.stats[d.key]}/${d.max}</div>
          <button class="st-plus" data-stat="${d.key}" ${free <= 0 || player.stats[d.key] >= d.max ? 'disabled' : ''}>+</button>
        </div>`).join('')}
    </div>`;
  view.querySelectorAll('.st-plus').forEach(b => b.addEventListener('click', () => spendPoint(b.dataset.stat)));
}

// ---------- Статы (сводка всех бонусов) ----------
let infoHtmlCache = '';
function renderInfo() {
  const el = document.getElementById('infoView');
  if (!el) return;
  const html = buildInfoHtml();
  if (html !== infoHtmlCache) { infoHtmlCache = html; el.innerHTML = html; }
}
function buildInfoHtml() {
  const fmt = x => String(Math.round(x * 10) / 10);
  const pctOf = m => Math.round((m - 1) * 100);
  const held = heldWeapon();
  const w = held && !held.tool ? held : null;     // топор и кирка показываются в своих строках
  const hst = hotbarItems[selectedSlot];
  const tool = hst && ITEMS[hst.id].tool ? ITEMS[hst.id] : null;   // любой инструмент в руке, без привязки к локации
  const axe = tool && !tool.pick ? tool : null;
  const pick = tool && tool.pick ? tool : null;
  const sated = statuses.sated > 0;
  const dm = dmgMult() * satiatedMul();
  const wParts = [];
  if (statVal('str')) wParts.push(`сила +${statVal('str') * 10}%`);
  if (player.gear.ring) wParts.push(`кольцо +${Math.round(ringDmgBonus() * 100)}%`);
  if (sated) wParts.push('сытость ×1.2');
  const row = (name, val, desc) => `<div class="info-row"><div class="st-info"><div class="st-name">${name}</div>${desc ? `<div class="st-desc">${desc}</div>` : ''}</div><div class="info-val">${val}</div></div>`;
  const title = t => `<div class="sec-title">${t}</div>`;
  const toolRow = (name, t, prof, pid, where) => t
    ? row(name, `${fmt(t.damage * profMult(pid) * satiatedMul())} (+${pctOf(profMult(pid) * satiatedMul())}%)`,
        `база ${t.damage}; ${prof} ур. ${prey(pid)}${sated ? '; сытость ×1.2' : ''}${loc === where ? '' : `; работает ${where === 'mine' ? 'в шахте' : 'на поверхности'}`}`)
    : row(name, '—', 'нет в руке');
  const prey = pid => prof[pid].lvl;
  return [
    title('Бой'),
    row('Урон оружия', w ? `${fmt(w.damage * dm)}${pctOf(dm) ? ` (+${pctOf(dm)}%)` : ''}` : '—',
        w ? (wParts.join(', ') || 'без бонусов') : 'оружие не в руке'),
    toolRow('Урон топора', axe, 'дровосек', 'lumber', 'surface'),
    toolRow('Урон кирки', pick, 'шахтёр', 'miner', 'mine'),
    row('Шанс крита', `${Math.round(critChance() * 100)}%`, `урон ×2 при крите; ловкость ${statVal('dex')}`),
    row('Шанс уклона', `${Math.round(dodgeChance() * 100)}%`, `ловкость ${statVal('dex')}, максимум 25%`),
    row('Защита', `${armorDef()}`, 'снижает каждый удар, минимум 1 урон'),
    title('Здоровье и выносливость'),
    row('Макс. HP', `${player.maxHp}`, `100 база + ${statVal('vit') * 10} живучесть + ${armorHpBonus()} броня`),
    row('Регенерация HP', `${hpRegen().toFixed(2)}/с`, `0.5 база + ${(statVal('vit') * 0.08).toFixed(2)} живучесть${sated ? ' + 0.5 сытость' : ''}`),
    row('Макс. стамина', `${maxStamina()}`, `100 база + ${statVal('sta') * 5} стамина`),
    row('Регенерация стамины', `${stRegen()}/с`, `14 база + ${statVal('sta')} стамина${sated ? ' + 4 сытость' : ''}`),
    title('Добыча'),
    row('Шанс двойного сбора', `${Math.round(gatherBonusChance() * 100)}%`, `собиратель ур. ${prof.gather.lvl}`),
  ].join('');
}

// ---------- Крафт ----------
const CRAFT_CATS = ['Инструменты', 'Броня', 'Предметы', 'Ресурсы'];
let craftCat = 'Инструменты', craftSel = 0;
const CRAFT_RECIPES = [
  {
    id: 'wood_sword', cat: 'Инструменты', name: 'Деревянный меч',
    desc: 'Простое оружие из дерева. Урон: 2.',
    ingredients: [{ id: 'log', name: 'Бревно', need: 15 }],
  },
  {
    id: 'iron_pick', cat: 'Инструменты', name: 'Железная кирка',
    desc: 'Кирка для шахты. Урон: 2.',
    ingredients: [{ id: 'iron_ingot', name: 'Железный слиток', need: 3 }, { id: 'log', name: 'Бревно', need: 2 }],
  },
  {
    id: 'iron_axe', cat: 'Инструменты', name: 'Железный топор',
    desc: 'Топор для деревьев на поверхности. Урон: 2.',
    ingredients: [{ id: 'iron_ingot', name: 'Железный слиток', need: 3 }, { id: 'log', name: 'Бревно', need: 2 }],
  },
  {
    id: 'iron_sword', cat: 'Инструменты', name: 'Железный меч',
    desc: 'Простое оружие из железа. Урон: 3.',
    ingredients: [{ id: 'iron_ingot', name: 'Железный слиток', need: 4 }, { id: 'log', name: 'Бревно', need: 1 }],
  },
  {
    id: 'gold_pick', cat: 'Инструменты', name: 'Золотая кирка',
    desc: 'Кирка для шахты из золота. Урон: 3.',
    ingredients: [{ id: 'gold_ingot', name: 'Золотой слиток', need: 4 }, { id: 'log', name: 'Бревно', need: 2 }],
  },
  {
    id: 'gold_axe', cat: 'Инструменты', name: 'Золотой топор',
    desc: 'Топор для деревьев из золота. Урон: 3.',
    ingredients: [{ id: 'gold_ingot', name: 'Золотой слиток', need: 4 }, { id: 'log', name: 'Бревно', need: 2 }],
  },
  {
    id: 'gold_sword', cat: 'Инструменты', name: 'Золотой меч',
    desc: 'Простое оружие из золота. Урон: 4.',
    ingredients: [{ id: 'gold_ingot', name: 'Золотой слиток', need: 5 }, { id: 'log', name: 'Бревно', need: 1 }],
  },
  {
    id: 'bone_sword', cat: 'Инструменты', name: 'Костяной меч',
    desc: 'Меч из костей. Урон: 4.',
    ingredients: [{ id: 'bone', name: 'Кость', need: 20 }, { id: 'iron_ingot', name: 'Железный слиток', need: 5 }],
  },
  {
    id: 'thread', cat: 'Ресурсы', name: 'Нитки',
    desc: 'Нитки из хлопка.',
    ingredients: [{ id: 'cotton', name: 'Хлопок', need: 3 }],
  },
  {
    id: 'diamond_hide', cat: 'Ресурсы', name: 'Алмазная кожа X15', yield: 15,
    desc: 'Крафт за раз выдаёт 15 алмазной кожи: нужны 30 шкур и 1 алмаз.',
    ingredients: [{ id: 'wolf_hide', name: 'Шкура', need: 30 }, { id: 'diamond', name: 'Алмаз', need: 1 }],
  },
  {
    id: 'fishing_rod', cat: 'Инструменты', name: 'Удочка',
    desc: 'Удочка из дерева, камня и ниток.',
    ingredients: [{ id: 'log', name: 'Бревно', need: 3 }, { id: 'stone', name: 'Камень', need: 2 }, { id: 'thread', name: 'Нитки', need: 3 }],
  },
  {
    id: 'iron_chest', cat: 'Броня', name: 'Железный нагрудник',
    desc: 'Нагрудник из железа: +8 к макс. HP, защита 3.',
    ingredients: [{ id: 'iron_ingot', name: 'Железный слиток', need: 8 }],
  },
  {
    id: 'iron_helmet', cat: 'Броня', name: 'Железный шлем',
    desc: 'Шлем из железа: +4 к макс. HP, защита 2.',
    ingredients: [{ id: 'iron_ingot', name: 'Железный слиток', need: 5 }],
  },
  {
    id: 'iron_legs', cat: 'Броня', name: 'Железные штаны',
    desc: 'Штаны из железных пластин: +5 к макс. HP, защита 2.',
    ingredients: [{ id: 'iron_ingot', name: 'Железный слиток', need: 6 }],
  },
  {
    id: 'iron_boots', cat: 'Броня', name: 'Железные ботинки',
    desc: 'Тяжёлые ботинки: +3 к макс. HP, защита 1.',
    ingredients: [{ id: 'iron_ingot', name: 'Железный слиток', need: 4 }],
  },
  {
    id: 'gold_chest', cat: 'Броня', name: 'Золотой нагрудник',
    desc: 'Нагрудник из золота: +12 к макс. HP, защита 4.',
    ingredients: [{ id: 'gold_ingot', name: 'Золотой слиток', need: 12 }],
  },
  {
    id: 'gold_helmet', cat: 'Броня', name: 'Золотой шлем',
    desc: 'Шлем из золота: +6 к макс. HP, защита 3.',
    ingredients: [{ id: 'gold_ingot', name: 'Золотой слиток', need: 7 }],
  },
  {
    id: 'gold_legs', cat: 'Броня', name: 'Золотые штаны',
    desc: 'Штаны из золотых пластин: +7 к макс. HP, защита 3.',
    ingredients: [{ id: 'gold_ingot', name: 'Золотой слиток', need: 8 }],
  },
  {
    id: 'diamond_chest', cat: 'Броня', name: 'Алмазная шуба',
    desc: 'Шуба из алмазной кожи: +15 к макс. HP, защита 5.',
    ingredients: [{ id: 'diamond_hide', name: 'Алмазная кожа', need: 12 }, { id: 'iron_ingot', name: 'Железный слиток', need: 6 }],
  },
  {
    id: 'diamond_helmet', cat: 'Броня', name: 'Алмазный шлем',
    desc: 'Шлем из алмазной кожи: +8 к макс. HP, защита 4.',
    ingredients: [{ id: 'diamond_hide', name: 'Алмазная кожа', need: 6 }, { id: 'iron_ingot', name: 'Железный слиток', need: 3 }],
  },
  {
    id: 'diamond_legs', cat: 'Броня', name: 'Алмазные штаны',
    desc: 'Штаны из алмазной кожи: +9 к макс. HP, защита 4.',
    ingredients: [{ id: 'diamond_hide', name: 'Алмазная кожа', need: 8 }, { id: 'iron_ingot', name: 'Железный слиток', need: 4 }],
  },
  {
    id: 'diamond_boots', cat: 'Броня', name: 'Алмазные ботинки',
    desc: 'Лёгкие ботинки из алмазной кожи: +6 к макс. HP, защита 3.',
    ingredients: [{ id: 'diamond_hide', name: 'Алмазная кожа', need: 4 }, { id: 'iron_ingot', name: 'Железный слиток', need: 2 }],
  },
  {
    id: 'gold_boots', cat: 'Броня', name: 'Золотые ботинки',
    desc: 'Лёгкие золотые ботинки: +5 к макс. HP, защита 2.',
    ingredients: [{ id: 'gold_ingot', name: 'Золотой слиток', need: 5 }],
  },
  {
    id: 'bone_key', cat: 'Предметы', name: 'Костяной ключ',
    desc: 'Ключ из костей. Открывает дверь в новую часть шахты.',
    ingredients: [{ id: 'essence', name: 'Эссенция нежити', need: 15 }, { id: 'bone', name: 'Кость', need: 10 }],
  },
  {
    id: 'wolf_coat', cat: 'Броня', name: 'Шуба из кожи волка',
    desc: 'Тёплая шуба из волчьих шкур.',
    ingredients: [{ id: 'wolf_hide', name: 'Шкура', need: 4 }],
  },
  {
    id: 'scorpion_chest', cat: 'Броня', name: 'Нагрудник скорпиона',
    desc: 'Нагрудник из панциря скорпиона: +18 к макс. HP, защита 6.',
    ingredients: [{ id: 'scorpion_shell', name: 'Панцирь скорпиона', need: 3 }, { id: 'iron_ingot', name: 'Железный слиток', need: 8 }, { id: 'desert_essence', name: 'Эссенция песка', need: 5 }],
  },
  {
    id: 'scorpion_helmet', cat: 'Броня', name: 'Шлем скорпиона',
    desc: 'Шлем из панциря скорпиона: +10 к макс. HP, защита 5.',
    ingredients: [{ id: 'scorpion_shell', name: 'Панцирь скорпиона', need: 2 }, { id: 'iron_ingot', name: 'Железный слиток', need: 4 }, { id: 'desert_essence', name: 'Эссенция песка', need: 3 }],
  },
  {
    id: 'scorpion_legs', cat: 'Броня', name: 'Штаны скорпиона',
    desc: 'Штаны из панциря скорпиона: +11 к макс. HP, защита 5.',
    ingredients: [{ id: 'scorpion_shell', name: 'Панцирь скорпиона', need: 2 }, { id: 'iron_ingot', name: 'Железный слиток', need: 5 }, { id: 'desert_essence', name: 'Эссенция песка', need: 4 }],
  },
  {
    id: 'scorpion_boots', cat: 'Броня', name: 'Ботинки скорпиона',
    desc: 'Ботинки из панциря скорпиона: +8 к макс. HP, защита 4.',
    ingredients: [{ id: 'scorpion_shell', name: 'Панцирь скорпиона', need: 1 }, { id: 'iron_ingot', name: 'Железный слиток', need: 3 }, { id: 'desert_essence', name: 'Эссенция песка', need: 2 }],
  },
  {
    id: 'chest', cat: 'Мебель', station: 'bench', name: 'Сундук',
    desc: 'Деревянный сундук для дома. Ставится в доме клавишей R.',
    ingredients: [{ id: 'log', name: 'Бревно', need: 50 }],
  },
  {
    id: 'gold_ring', cat: 'Броня', name: 'Золотое кольцо',
    desc: 'Кольцо с алмазом. +10% к урону.',
    ingredients: [{ id: 'gold_ingot', name: 'Золотой слиток', need: 20 }, { id: 'diamond', name: 'Алмаз', need: 1 }],
  },
];
function craftList() { return CRAFT_RECIPES.filter(r => r.cat === craftCat && !r.station && recipeKnown(r)); }
function curRecipe() { return craftList()[craftSel] || null; }
function countOf(id) {
  if (id === 'fish_any') return [...FISH_IDS].reduce((n, fid) => n + countOf(fid), 0);
  let n = 0;
  for (const s of backpack.concat(hotbarItems)) if (s && s.id === id) n += s.count;
  return n;
}
function canMake(r) { return r.ingredients.every(ing => countOf(ing.id) >= ing.need); }
function renderCraft() {
  craftList().forEach(r => craftUnseen.delete(r.id));   // открытая категория просмотрена
  document.querySelectorAll('.craft-cats .cat').forEach(b => {
    b.classList.toggle('active', b.dataset.cat === craftCat);
    b.classList.toggle('has-new', CRAFT_RECIPES.some(r => r.cat === b.dataset.cat && !r.station && craftUnseen.has(r.id)));
  });
  document.getElementById('craftList').innerHTML = craftList().map((r, i) =>
    `<button class="craft-item ${i === craftSel ? 'active' : ''}" data-sel="${i}"><span class="ci-ico">${ICON[r.id]}</span><span${rStyle(r.id)}>${r.name}</span></button>`
  ).join('');
  const detail = document.getElementById('craftDetail');
  const r = curRecipe();
  if (!r) { detail.innerHTML = '<div class="cd-desc">Здесь пока пусто.</div>'; return; }
  detail.innerHTML = `
    <div class="cd-name"${rStyle(r.id)}>${r.name}</div>
    ${rarityOf(r.id) ? `<div class="cd-rarity"${rStyle(r.id)}>${rarityOf(r.id)}</div>` : ''}
    <div class="cd-desc">${r.desc}</div>
    <div class="cd-preview">${ICON[r.id]}</div>
    <div class="cd-sec">Рецепт:</div>
    <div id="craftIng">${r.ingredients.map(ing => {
      const have = countOf(ing.id);
      const ok = have >= ing.need;
      return `<div class="ing"><span class="ing-ico">${ICON[ing.id]}</span>
        <span class="ing-name">${ing.name}</span>
        <span class="ing-cnt ${ok ? 'ok' : ''}">${have} / ${ing.need}</span></div>`;
    }).join('')}</div>
    <button class="cd-make" id="craftMake" ${canMake(r) ? '' : 'disabled'}>Создать</button>`;
  document.getElementById('craftMake').addEventListener('click', () => doCraft());
}
function buildCraftUI() {
  document.getElementById('inv').insertAdjacentHTML('beforeend', `
    <div class="craft-view hidden" id="craftView">
      <div class="craft-body">
        <div class="craft-cats">
          ${CRAFT_CATS.map(c => `<button class="cat" data-cat="${c}" ${CRAFT_RECIPES.some(r => r.cat === c && !r.station) ? '' : 'disabled'}>${c}</button>`).join('')}
        </div>
        <div class="craft-list" id="craftList"></div>
        <div class="craft-detail" id="craftDetail"></div>
      </div>
    </div>`);
  document.querySelector('.craft-cats').addEventListener('click', e => {
    const b = e.target.closest('.cat');
    if (!b || b.disabled) return;
    craftCat = b.dataset.cat; craftSel = 0; renderCraft();
  });
  document.getElementById('craftList').addEventListener('click', e => {
    const b = e.target.closest('[data-sel]');
    if (!b) return;
    craftSel = +b.dataset.sel; renderCraft();
  });
}
function doCraft(recipe) {
  const r = recipe || curRecipe();
  if (!r || !canMake(r)) return;
  for (const ing of r.ingredients) removeItem(ing.id, ing.need);
  if (addItem(r.id, r.yield || 1)) {
    toast(`Создано: ${ITEMS[r.id].name}${r.yield ? ` ×${r.yield}` : ''}`);
  } else {
    for (const ing of r.ingredients) addItem(ing.id, ing.need);   // нет места — возвращаем материалы
    toast('Нет места в инвентаре');
  }
  renderCraft();
  renderBench();
  renderHotbar();
  saveGame();
}

// ---------- Броня: четыре слота — голова, тело, ноги, ступни ----------
player.gear = { head: null, body: null, legs: null, feet: null, ring: null };
function armorHpBonus() {
  return Object.values(player.gear).reduce((n, id) => n + (id ? (ITEMS[id].hpBonus || 0) : 0), 0);
}
function armorDef() {
  return Object.values(player.gear).reduce((n, id) => n + (id ? (ITEMS[id].def || 0) : 0), 0);
}
function equipArmor(i) {
  const st = backpack[i];
  if (!st || !ITEMS[st.id].armor) return;
  const slot = ITEMS[st.id].slot;
  const old = player.gear[slot];
  player.gear[slot] = st.id;
  backpack[i] = old ? { id: old, count: 1 } : null;   // старая вещь занимает освободившийся слот
  recalcMaxHp(); player.hp = Math.min(player.hp, player.maxHp);
  toast(`Надето: ${ITEMS[st.id].name}`);
  renderHotbar();
  saveGame();
}
function unequipArmor(slot) {
  const id = player.gear[slot];
  if (!id) return;
  if (!addItem(id)) { toast('Нет места в инвентаре'); return; }
  toast(`Снято: ${ITEMS[id].name}`);
  player.gear[slot] = null;
  recalcMaxHp(); player.hp = Math.min(player.hp, player.maxHp);
  renderHotbar();
  saveGame();
}
function eatFood(arr, i) {
  const st = arr[i];
  if (!st) return false;
  const def = ITEMS[st.id];
  if (!def.food) return false;
  if (--st.count <= 0) arr[i] = null;
  applyStatus(def.food.status);
  toast(`Ты съел: ${def.name}`);
  renderHotbar();
  saveGame();
  return true;
}
// рыба в руке (выбранный слот хотбара) съедается одним нажатием; рыба в хотбаре при открытом костре жарится
document.addEventListener('click', e => {
  const hb = e.target.closest ? e.target.closest('[data-hb]') : null;
  if (!hb) return;
  const i = +hb.dataset.hb;
  if (cookOpen && CAMPFIRE && hotbarItems[i] && FISH_IDS.has(hotbarItems[i].id)) { cookFromBag(i, hotbarItems); return; }
  if (i === selectedSlot && hotbarItems[i] && ITEMS[hotbarItems[i].id].food) eatFood(hotbarItems, i);
});
document.addEventListener('dblclick', e => {
  const bp = e.target.closest ? e.target.closest('[data-bp]') : null;
  if (bp) { if (eatFood(backpack, +bp.dataset.bp)) return; equipArmor(+bp.dataset.bp); return; }
  const eq = e.target.closest ? e.target.closest('[data-eq]') : null;
  if (eq) unequipArmor(eq.dataset.eq);
});

// панель скиллов над хотбаром: иконка экипированного скилла и оставшаяся перезарядка
let sbSig = '';
function renderSkillBar() {
  const bar = document.getElementById('skillBar');
  if (!bar) return;
  bar.innerHTML = ['Z', 'X', 'C'].map(k => {
    const id = skillEquipped[k];
    return `<div class="sb-slot${id ? '' : ' empty'}" data-sbk="${k}"><div class="sb-ico">${id ? SKILL_ICON[RITUAL_SKILLS[id].icon] : ''}</div><div class="sb-cd"></div><div class="sb-num"></div><div class="sb-key">${k}</div></div>`;
  }).join('');
  sbSig = JSON.stringify(skillEquipped);
}
function updateSkillBar() {
  if (JSON.stringify(skillEquipped) !== sbSig) renderSkillBar();
  for (const k of ['Z', 'X', 'C']) {
    const id = skillEquipped[k];
    const el = document.querySelector(`[data-sbk="${k}"]`);
    if (!id || !el) continue;
    const rem = id === 'spin' ? spinFx.cd : id === 'heal' ? healFx.cd : 0;
    const cdEl = el.querySelector('.sb-cd');
    const num = el.querySelector('.sb-num');
    const txt = rem > 0 ? String(Math.ceil(rem)) : '';
    if (num.textContent !== txt) num.textContent = txt;
    cdEl.style.height = rem > 0 ? (rem / RITUAL_SKILLS[id].cd * 100).toFixed(1) + '%' : '0';
  }
}
// строка скиллов в инвентаре: экипированные скиллы Z, X, C
function renderSkillRow() {
  const row = document.getElementById('skillRow');
  if (!row) return;
  row.innerHTML = ['Z', 'X', 'C'].map(k => {
    const id = skillEquipped[k];
    return `<div class="skill"><div class="skill-key">${k}</div><div class="skill-btn${id ? '' : ' empty'}" data-skk="${k}">${id ? SKILL_ICON[RITUAL_SKILLS[id].icon] : ''}</div></div>`;
  }).join('');
}
function showSkillTip(e, key) {
  const id = skillEquipped[key];
  if (!id) { hideTip(); return; }
  const def = RITUAL_SKILLS[id];
  tipEl.innerHTML =
    `<div class="tip-name">${def.name}</div>` +
    `<div class="tip-stat">Клавиша ${key}</div>` +
    `<div class="tip-desc">${def.desc}</div>`;
  tipEl.classList.remove('hidden');
  const w = tipEl.offsetWidth;
  let left = e.clientX + 16;
  if (left + w > window.innerWidth - 8) left = e.clientX - w - 16;
  tipEl.style.left = left + 'px';
  tipEl.style.top = Math.min(e.clientY + 16, window.innerHeight - tipEl.offsetHeight - 8) + 'px';
}
function openInventory() {
  if (dialogOpen) return;
  inventoryOpen = true;
  keys.clear();
  renderHotbar();
  renderSkillRow();
  setInvTab(invTab);
  document.getElementById('inv').classList.remove('hidden');
}
function closeInventory() {
  inventoryOpen = false;
  document.getElementById('inv').classList.add('hidden');
}
function toggleInventory() {
  if (inventoryOpen) closeInventory();
  else openInventory();
}

// ---------- Рубка деревьев ----------
const SWING_INTERVAL = 0.55;   // секунд между ударами
const SWING_COST = 12;         // выносливость за удар
// ---------- Характеристики и прокачка ----------
const MAX_LEVEL = 80;
const POINTS_PER_LEVEL = 3;
const STAT_DEFS = [
  { key: 'str', name: 'Сила',      desc: '+10% к урону мечей и другого оружия за очко (топор не учитывается)', max: 40 },
  { key: 'dex', name: 'Ловкость',  desc: '+1% шанса крита (×2 урон) и +0.5% шанса уклона за очко, максимум 25% при 50 очках', max: 50 },
  { key: 'vit', name: 'Живучесть', desc: '+10 макс. HP и +0.08 HP/с регенерации за очко', max: 40 },
  { key: 'sta', name: 'Стамина',   desc: '+5 макс. стамины и +1 восстановления в секунду за очко', max: 40 },
];
const statVal = k => player.stats[k];
const ringDmgBonus = () => (player.gear.ring ? (ITEMS[player.gear.ring].dmgBonus || 0) : 0);
const dmgMult = () => 1 + 0.1 * statVal('str') + ringDmgBonus();
const critChance = () => 0.02 + 0.01 * statVal('dex');
const dodgeChance = () => Math.min(0.5, 0.005 * statVal('dex'));
const maxStamina = () => 100 + 5 * statVal('sta');
// ---------- Состояния персонажа (сытость и т.п.) ----------
const STATUS_DEFS = {
  sated: { name: 'Сытость', icon: 'cooked_fish', dur: 120, desc: 'После жареной рыбы: регенерация здоровья +0.5/с, выносливости +4/с, урон +20%.' },
  poisoned: { name: 'Отравление', icon: 'snake_fang', dur: 20, desc: 'Яд змеи: здоровье уходит по 1.5/с, регенерация остановлена. Яд не убивает, оставляет 1 HP.' },
};
const POISON_DPS = 1.5;
const statuses = {};   // id -> оставшиеся секунды
const satiatedMul = () => (statuses.sated > 0 ? 1.2 : 1);
function applyStatus(id) { statuses[id] = STATUS_DEFS[id].dur; }
function updateStatuses(dt) {
  for (const id in statuses) {
    statuses[id] -= dt;
    if (statuses[id] <= 0) { delete statuses[id]; toast(`${STATUS_DEFS[id].name}: прошло`); }
  }
  if (statuses.poisoned > 0 && player.hp > 1) player.hp = Math.max(1, player.hp - POISON_DPS * dt);
}
let statusKey = '';
let statusTipId = null;
function statusTipText(id) {
  const def = STATUS_DEFS[id];
  const left = Math.ceil(statuses[id] || 0);
  return `<div class="st-name">${def.name}</div><div>${def.desc}</div><div class="st-time">Осталось: ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}</div>`;
}
function renderStatusBar() {
  const bar = document.getElementById('statusBar');
  if (!bar) return;
  const ids = Object.keys(statuses).filter(id => statuses[id] > 0);
  const key = ids.join(',');
  if (key !== statusKey) {
    statusKey = key;
    bar.innerHTML = ids.map(id => `<div class="st-icon" data-st="${id}"><div class="st-in">${ICON[STATUS_DEFS[id].icon]}</div></div>`).join('');
    if (statusTipId && !ids.includes(statusTipId)) hideStatusTip();
  }
  for (const id of ids) {
    const el = bar.querySelector(`[data-st="${id}"]`);
    if (el) el.style.background = `conic-gradient(#ffb347 ${(statuses[id] / STATUS_DEFS[id].dur * 100).toFixed(1)}%, #2a3038 0)`;
  }
  if (statusTipId) document.getElementById('statusTip').innerHTML = statusTipText(statusTipId);
}
function hideStatusTip() { statusTipId = null; document.getElementById('statusTip').classList.add('hidden'); }
document.getElementById('statusBar').addEventListener('mouseover', e => {
  const el = e.target.closest ? e.target.closest('[data-st]') : null;
  if (!el) return;
  statusTipId = el.dataset.st;
  const tip = document.getElementById('statusTip');
  tip.innerHTML = statusTipText(statusTipId);
  tip.classList.remove('hidden');
});
document.getElementById('statusBar').addEventListener('mouseleave', hideStatusTip);
document.addEventListener('mousemove', e => {
  if (!statusTipId) return;
  const tip = document.getElementById('statusTip');
  const w = tip.offsetWidth;
  let left = e.clientX + 14;
  if (left + w > window.innerWidth - 8) left = e.clientX - w - 14;
  tip.style.left = left + 'px';
  tip.style.top = (e.clientY + 16) + 'px';
});

const hpRegen = () => (statuses.poisoned > 0 ? 0 : 0.5 + 0.08 * statVal('vit') + (statuses.sated > 0 ? 0.5 : 0));
const stRegen = () => 14 + statVal('sta') + (statuses.sated > 0 ? 4 : 0);
function recalcMaxHp() { player.maxHp = 100 + 10 * statVal('vit') + armorHpBonus(); }
function spentPoints() { return STAT_DEFS.reduce((a, d) => a + player.stats[d.key], 0); }
function freePoints() { return POINTS_PER_LEVEL * (player.level - 1) - spentPoints(); }
function statText(k) {
  switch (k) {
    case 'str': return `×${dmgMult().toFixed(1)}`;
    case 'dex': return `${Math.round(critChance() * 100)}% / ${Math.round(dodgeChance() * 100)}%`;
    case 'vit': return `${player.maxHp} · ${hpRegen().toFixed(1)}/с`;
    case 'sta': return `${maxStamina()} · ${stRegen()}/с`;
  }
}
const REGROW_TIME = 40;        // через сколько секунд дерево вырастет заново
const TREE_KINDS = {
  birch: { hp: 4,  logs: 2, scale: 0.8,  palette: ['#9bb571', '#86a060', '#b0c886', '#73904f'] },
  pine:  { hp: 7,  logs: 3, scale: 1.0,  palette: ['#1a2f0e', '#294418', '#3a5a22', '#4e7030'] },
  oak:   { hp: 12, logs: 4, scale: 1.25, palette: ['#22380f', '#33501a', '#456b28', '#5a8238'] },
};
const trees = [];
const logs = [];         // брёвна на земле
const particles = [];    // щепки
const floaters = [];     // всплывающие числа урона и подписи в мире
let gameTime = 0;
let mouseHeld = false;
const chop = { swingCD: 0, swingT: 1, attacking: false, aimAng: 0, trails: [] };
player.stamina = maxStamina();
player.chopping = false;
player.maxHp = 100;
player.hp = 100;
player.level = 1;
player.xp = 0;
player.coins = 0;
player.deadT = 0;

// призрачная полоска: после потери HP/выносливости держится пару десятых секунды и плавно догоняет
const ghostBars = { hp: { v: 1, last: 1, hold: 0 }, stam: { v: 1, last: 1, hold: 0 }, boss: { v: 1, last: 1, hold: 0 }, t: 0, bt: 0 };
// один шаг призрачной полоски: держится 0.45 с после потери, потом плавно догоняет
function ghostStep(g, ratio, dt) {
  if (ratio > g.v) g.v = ratio;               // лечение догоняется сразу
  else if (ratio < g.v) {
    if (ratio < g.last) g.hold = 0.45;        // только что потеряли
    if (g.hold > 0) g.hold -= dt;
    else g.v = Math.max(ratio, g.v - dt * 0.7);
  }
  g.last = ratio;
  return g.v;
}
function updateGhost(key, ratio, dt, el) {
  el.style.width = (ghostStep(ghostBars[key], ratio, dt) * 100) + '%';
}
// призрачная полоска врага: состояние хранится у самого врага
function entGhost(e, ratio) {
  const now = performance.now();
  if (e.gT === undefined) { e.gT = now; e.gV = 1; e.gLast = 1; e.gHold = 0; }   // призрак начинается от полной полоски
  const dt = Math.min(0.1, (now - e.gT) / 1000);
  e.gT = now;
  const g = { v: e.gV, last: e.gLast, hold: e.gHold };
  const v = ghostStep(g, ratio, dt);
  e.gV = g.v; e.gLast = g.last; e.gHold = g.hold;
  return v;
}
function updateStatusBars() {
  updateStatBadge();
  const max = player.level >= MAX_LEVEL;
  const need = max ? 0 : xpToNext(player.level);
  const now = performance.now();
  const gdt = Math.min(0.1, (now - (ghostBars.t || now)) / 1000);
  ghostBars.t = now;
  const hpRatio = Math.max(0, player.hp / player.maxHp);
  const stRatio = Math.max(0, player.stamina / maxStamina());
  document.getElementById('hpFill').style.width = (hpRatio * 100) + '%';
  document.getElementById('stFill').style.width = (stRatio * 100) + '%';
  updateGhost('hp', hpRatio, gdt, document.getElementById('hpGhost'));
  updateGhost('stam', stRatio, gdt, document.getElementById('stGhost'));
  document.getElementById('xpFill').style.width = (max ? 100 : player.xp / need * 100) + '%';
  document.getElementById('hpTxt').textContent = `${Math.round(player.hp)}/${player.maxHp}`;
  document.getElementById('stTxt').textContent = `${Math.round(player.stamina)}/${maxStamina()}`;
  document.getElementById('xpTxt').textContent = max ? 'MAX' : `${player.xp}/${need}`;
  document.getElementById('lvlTxt').textContent = player.level;
  document.getElementById('coinVal').textContent = player.coins;
}

canvas.addEventListener('mousedown', e => {
  if (e.button !== 0 || dialogOpen || inventoryOpen) return;
  mouseHeld = true;
  getAudio();
});
window.addEventListener('mouseup', e => { if (e.button === 0) mouseHeld = false; });

function makeTree(x, y, kind, baseR, seed) {
  const k = TREE_KINDS[kind];
  const r = baseR * k.scale;
  const t = {
    kind, x, y, r,
    hp: k.hp, maxHp: k.hp, logs: k.logs,
    state: 'standing',           // standing | falling | stump | growing
    fallT: 0, fallSign: 1,
    regrowAt: 0, growStart: 0,
    lastHit: -99, flash: 0, cracks: []
  };
  t.obs = { t: 'c', x, y, r: r * 0.55, tree: t };
  t.sprite = makeTreeSprite(t, seed);
  return t;
}

// крона дерева рисуется один раз в отдельный холст
function makeTreeSprite(t, seed) {
  const rnd = mulberry32(seed);
  const r = t.r;
  const size = Math.ceil(r * 3.6 + 24);
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const g = c.getContext('2d');
  const cx = size / 2, cy = size / 2;

  const sg = g.createRadialGradient(cx + 7, cy + 7, r * 0.2, cx + 7, cy + 7, r * 1.6);
  sg.addColorStop(0, 'rgba(45, 55, 30, 0.25)');
  sg.addColorStop(1, 'rgba(45, 55, 30, 0)');
  g.fillStyle = sg;
  g.fillRect(0, 0, size, size);

  const pal = TREE_KINDS[t.kind].palette;
  [1, 0.82, 0.6, 0.35].forEach((s, i) => {
    g.fillStyle = pal[i];
    g.beginPath(); g.arc(cx, cy, r * s, 0, Math.PI * 2); g.fill();
  });
  for (let i = 0; i < 30; i++) {
    const a = rnd() * Math.PI * 2, d = rnd() * r * 0.9;
    g.fillStyle = rnd() < 0.5 ? 'rgba(41,68,24,0.8)' : 'rgba(78,112,48,0.8)';
    g.beginPath();
    g.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 1.5 + rnd() * 2.5, 0, Math.PI * 2);
    g.fill();
  }
  const hl = g.createRadialGradient(cx - r * 0.35, cy - r * 0.35, 0, cx - r * 0.35, cy - r * 0.35, r * 0.75);
  hl.addColorStop(0, 'rgba(210, 240, 160, 0.45)');
  hl.addColorStop(1, 'rgba(210, 240, 160, 0)');
  g.fillStyle = hl;
  g.beginPath(); g.arc(cx - r * 0.35, cy - r * 0.35, r * 0.75, 0, Math.PI * 2); g.fill();
  return { canvas: c, cx, cy };
}

function heldTool() {
  const st = hotbarItems[selectedSlot];
  const d = st && ITEMS[st.id].tool ? ITEMS[st.id] : null;
  if (!d) return null;
  return (loc === 'mine') === !!d.pick ? d : null;   // кирка работает в шахте, топор — на поверхности
}

function findChopTarget() {
  let best = null, bestD = Infinity;
  const list = loc === 'mine' ? MINE.nodes.filter(n => n.left > 0) : trees;
  for (const t of list) {
    if (loc !== 'mine' && t.state !== 'standing') continue;
    const d = Math.hypot(player.x - t.x, player.y - t.y);
    if (d < t.r + 30 && d < bestD) { best = t; bestD = d; }
  }
  return best;
}

function updateChopping(dt) {
  gameTime += dt;
  if (spinFx.cd > 0) spinFx.cd = Math.max(0, spinFx.cd - dt);
  if (healFx.cd > 0) healFx.cd = Math.max(0, healFx.cd - dt);
  if (spinFx.t >= 0) {
    spinFx.t += dt;
    // 4 удара за каст: в начале и затем каждую четверть вращения
    while (spinFx.hits < 4 && spinFx.t >= spinFx.hits * SPIN_SKILL.dur / 4) { spinFx.hits++; spinHit(); }
    if (spinFx.t >= SPIN_SKILL.dur) spinFx.t = -1;
  }
  chop.swingCD = Math.max(0, chop.swingCD - dt);
  chop.swingT = Math.min(1, chop.swingT + dt / 0.45);
  for (const tr of chop.trails) tr.life -= dt;
  chop.trails = chop.trails.filter(tr => tr.life > 0);

  for (const n of MINE.nodes) if (n.flash > 0) n.flash -= dt;
  if (loc === 'mine') {
    for (const n of MINE.nodes) {
      if (n.left === 0 && gameTime >= n.regrowAt) {
        // жила вырастает заново с новым случайным типом (алмаз не появляется на том же месте)
        const k = rollOreKind(n.x, Math.random());
        n.kind = k.kind; n.hp = n.maxHp = k.hp;
        n.left = 1; n.cracks = []; obstacles.push(n.obs);
      }
    }
  }
  const busy = mouseHeld && !dialogOpen && !inventoryOpen && !furnaceOpen && !cookOpen && !settingsOpen && !profOpen && !chestOpen;
  const tool = heldTool();
  const weapon = heldWeapon();
  const target = (busy && tool) ? findChopTarget() : null;
  const attacking = busy && !target && !!weapon;   // оружие бьёт в сторону курсора в любой момент
  chop.attacking = attacking;
  if (attacking) chop.aimAng = Math.atan2(mouse.y + camera.y - player.y, mouse.x + camera.x - player.x);
  const swinging = (!!target || attacking) && player.stamina >= SWING_COST;
  player.chopping = !!target && swinging;          // при рубке дерева стоим на месте

  if (swinging) {
    if (chop.swingCD <= 0) {
      if (target) swing(target, tool);
      else strikeArc(weapon);
    }
  } else if (!player.sprinting) {
    player.stamina = Math.min(maxStamina(), player.stamina + stRegen() * dt);
  }
  updateStatusBars();
}

function swing(t, tool) {
  chop.swingCD = SWING_INTERVAL;
  chop.swingT = 0;
  player.stamina -= SWING_COST;

  const dx = t.x - player.x, dy = t.y - player.y;
  const d = Math.hypot(dx, dy) || 1;
  const ux = dx / d, uy = dy / d;          // от игрока к дереву
  player.dirX = ux; player.dirY = uy;
  chop.trails.push({ ang: Math.atan2(uy, ux), life: 0.16, max: 0.16 });

  const tCrit = Math.random() < critChance();
  const tDmg = tool.damage * (tCrit ? 2 : 1) * profMult(tool.pick ? 'miner' : 'lumber') * satiatedMul();   // урон растёт от профессии
  t.hp -= tDmg;
  t.flash = 0.12;
  t.lastHit = gameTime;
  t.cracks.push({
    a: Math.random() * Math.PI * 2,
    len: t.r * (0.25 + Math.random() * 0.2),
    ox: (Math.random() - 0.5) * t.r * 0.5,
    oy: (Math.random() - 0.5) * t.r * 0.5
  });
  if (t.cracks.length > 6) t.cracks.shift();

  // щепки летят со стороны игрока
  const ix = t.x - ux * t.r * 0.6, iy = t.y - uy * t.r * 0.6;
  const back = Math.atan2(-uy, -ux);
  for (let i = 0; i < 7; i++) {
    const a = back + (Math.random() - 0.5) * 1.6;
    const sp = 60 + Math.random() * 120;
    particles.push({
      x: ix, y: iy,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60,
      life: 0.5 + Math.random() * 0.3, max: 0.8,
      size: 2 + Math.random() * 2.5,
      color: ['#c8a46a', '#8a5a2b', '#e6c48a'][i % 3]
    });
  }
  floaters.push({ x: ix, y: iy - 18, text: (tCrit ? 'КРИТ -' : '-') + Math.max(1, Math.round(tDmg)), color: tCrit ? '#ffd166' : '#ff9b8a', t: 0, life: 0.9 });
  playChop();
  if (t.hp <= 0) { if (t.isOre) breakOre(t); else fellTree(t, ux); }
}

function fellTree(t, ux) {
  const xp = TREE_KINDS[t.kind].hp;   // опыт равен прочности дерева (сколько ударов)
  gainXp(xp);
  profGain('lumber', xp);
  t.state = 'falling';
  t.fallT = 0;
  t.fallSign = ux >= 0 ? 1 : -1;   // падает от игрока
}

function spawnLogs(t) {
  for (let i = 0; i < t.logs; i++) {
    logs.push({
      x: t.x + t.fallSign * (t.r * 0.9 + Math.random() * t.r * 0.6),
      y: t.y + (Math.random() - 0.5) * t.r * 1.2,
      bob: Math.random() * 6,
      t: 0
    });
  }
}

function updateTrees(dt) {
  for (const t of trees) {
    if (t.flash > 0) t.flash -= dt;
    if (t.state === 'falling') {
      t.fallT += dt / 0.6;
      if (t.fallT >= 1) {
        t.fallT = 1;
        t.state = 'stump';
        t.regrowAt = gameTime + REGROW_TIME;
        spawnLogs(t);
        playFall();
      }
    } else if (t.state === 'stump' && gameTime >= t.regrowAt) {
      t.state = 'growing';
      t.growStart = gameTime;
      t.hp = t.maxHp;
      t.cracks = [];
    } else if (t.state === 'growing' && gameTime - t.growStart >= 2) {
      t.state = 'standing';
    }
    // коллизия: крона — стоячее дерево, пень — маленький круг, падающее/растущее — проходимо
    if (t.state === 'standing') t.obs.r = t.r * 0.55;
    else if (t.state === 'stump') t.obs.r = 9;
    else t.obs.r = 0;
  }
}

function updatePickups(dt) {
  for (let i = logs.length - 1; i >= 0; i--) {
    const l = logs[i];
    l.t += dt;
    if (Math.hypot(player.x - l.x, player.y - l.y) < 28 && addItem('log')) {
      logs.splice(i, 1);
      floaters.push({ x: l.x, y: l.y - 8, text: '+1 ' + ITEMS.log.name, color: '#f3dfb8', t: 0, life: 1.1 });
    }
  }
}

function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    p.vy += 700 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
}

function drawTreeEntity(t) {
  if (t.state === 'stump') { drawStump(t.x, t.y); return; }
  const sp = t.sprite;
  ctx.save();
  ctx.translate(t.x, t.y);
  if (t.state === 'falling') {
    const k = t.fallT * t.fallT * (3 - 2 * t.fallT);
    ctx.rotate(t.fallSign * k * 1.45);
    ctx.drawImage(sp.canvas, -sp.cx, -sp.cy);
  } else if (t.state === 'growing') {
    const k = Math.min(1, (gameTime - t.growStart) / 2);
    ctx.globalAlpha = 0.4 + 0.6 * k;
    ctx.scale(0.3 + 0.7 * k, 0.3 + 0.7 * k);
    ctx.drawImage(sp.canvas, -sp.cx, -sp.cy);
  } else {
    ctx.drawImage(sp.canvas, -sp.cx, -sp.cy);
    // трещины от ударов
    ctx.strokeStyle = 'rgba(20, 12, 4, 0.75)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (const c of t.cracks) {
      ctx.moveTo(c.ox, c.oy);
      ctx.lineTo(c.ox + Math.cos(c.a) * c.len, c.oy + Math.sin(c.a) * c.len);
    }
    ctx.stroke();
    if (t.flash > 0) {
      ctx.fillStyle = `rgba(255, 240, 200, ${t.flash * 2})`;
      ctx.beginPath(); ctx.arc(0, 0, t.r * 0.9, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();

  // полоска прочности, пока дерево рубят
  if (t.state === 'standing' && t.hp < t.maxHp && gameTime - t.lastHit < 2.5) {
    const w = 40, x = t.x - w / 2, y = t.y - t.r - 16;
    ctx.fillStyle = 'rgba(38, 38, 40, 0.94)';
    ctx.fillRect(x, y, w, 5);
    ctx.fillStyle = '#9fd0ff';
    ctx.fillRect(x, y, w * t.hp / t.maxHp, 5);
  }
}

function drawStump(x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath(); ctx.arc(2, 3, 10, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(30, 40, 20, 0.35)'; ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2);
  ctx.fillStyle = '#7a5530'; ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, 6, 0, Math.PI * 2);
  ctx.fillStyle = '#c49a62'; ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, 3, 0, Math.PI * 2);
  ctx.strokeStyle = '#8a6038'; ctx.lineWidth = 1; ctx.stroke();
  ctx.restore();
}

function drawGroundItems() {
  for (const l of logs) {
    const bob = Math.sin(l.t * 3 + l.bob) * 1.2;
    ctx.beginPath();
    ctx.ellipse(l.x + 2, l.y + 5, 10, 4, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(30, 40, 20, 0.35)';
    ctx.fill();
    ctx.fillStyle = '#8a5a2b';
    ctx.fillRect(l.x - 8, l.y - 4 + bob, 16, 8);
    ctx.beginPath(); ctx.arc(l.x + 8, l.y + bob, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#c89a5c'; ctx.fill();
  }
}

function drawParticles() {
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.max);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x, p.y, p.size, p.size);
  }
  ctx.globalAlpha = 1;
}

// объекты сортируются по y, чтобы перекрытия выглядели правильно
function drawEntities() {
  const list = [];
  for (const t of trees) {
    if (t.x < camera.x - 140 || t.x > camera.x + VW + 140 || t.y < camera.y - 180 || t.y > camera.y + VH + 180) continue;
    list.push({ y: t.y, fn: () => drawTreeEntity(t) });
  }
  if (loc === 'surface') {
    list.push({ y: furnace.y, fn: drawFurnace });
    list.push({ y: lumberjack.y, fn: drawLumberjack });
    if (CAMPFIRE) list.push({ y: CAMPFIRE.y, fn: () => drawCampfire(CAMPFIRE) });
    list.push({ y: blacksmith.y, fn: drawBlacksmith });
  }
  for (const st of TELE_STATUES) if (st.zone === loc) list.push({ y: st.y, fn: () => drawTeleStatue(st) });
  if (loc === 'east' && MAGE_TOWER_E) {
    list.push({ y: MAGE_TOWER_E.y, fn: () => drawMageTower(MAGE_TOWER_E) });
    list.push({ y: MAGE_TOWER_E.y + 1, fn: drawMageTowerHint });
    list.push({ y: MAGE_TOWER_E.y + 2, fn: drawTowerTimer });
  }
  for (const d of decor) list.push({ y: d.y, fn: () => drawDecor(d) });
  if (loc === 'surface') for (const w of wolves) list.push({ y: w.y, fn: () => drawWolf(w) });
  if (loc === 'surface') for (const b of bears) list.push({ y: b.y, fn: () => drawBear(b) });
  if (loc === 'surface' || loc === 'mine') for (const sk of skeletons) if (sk.alive) list.push({ y: sk.y, fn: () => drawSkeleton(sk) });
  for (const m of towerMages()) if (m.alive) list.push({ y: m.y, fn: () => drawSkeleton(m) });
  if (loc === 'tower' && TOWER_INT.room) for (const b of TOWER_INT.bolts) list.push({ y: b.y, fn: () => drawMageBolt(b) });
  if (towerQueen()) list.push({ y: towerQueen().y, fn: () => drawQueen(towerQueen()) });
  if (loc === 'tower' && TOWER_INT.room && TOWER_INT.room.rain) for (const z of TOWER_INT.room.rain) list.push({ y: -1e8, fn: () => drawRainZone(z) });
  for (const sm of towerSummons()) if (sm.alive) list.push({ y: sm.y, fn: () => drawSkeleton(sm) });
  if (loc === 'tower' && TOWER_INT.room && TOWER_INT.room.gate) list.push({ y: TOWER_INT.room.gate.y + TOWER_INT.room.gate.h, fn: () => drawTowerGate(ctx, TOWER_INT.room.gate) });
  if (loc === 'tower' && TOWER_INT.room && TOWER_INT.nodes[TOWER_INT.cur] && TOWER_INT.nodes[TOWER_INT.cur].type === 5) list.push({ y: -1e9, fn: drawBossArenaPulse });
  if (loc === 'east' || loc === 'sandmine') for (const sn of curSnakes()) if (sn.alive) list.push({ y: sn.y, fn: () => drawSnake(sn) });
  if (loc === 'east' && ABANDONED_MINE.x && !SANDMINE.open) list.push({ y: ABANDONED_MINE.mouthY + 2, fn: drawSandMineGate });
  if (loc === 'surface' && BOSS && !BOSS.defeated && BOSS.state !== 'dormant') list.push({ y: BOSS.y, fn: drawBoss });
  if (loc === 'surface' && BOSS && BOSS.defeated) list.push({ y: 1e9, fn: drawBossTimer });
  if (loc === 'sandmine' && !SCORP.defeated && SCORP.state !== 'dormant') list.push({ y: SCORP.y, fn: drawScorpion });
  if (loc === 'sandmine' && SCORP.defeated) list.push({ y: 1e9, fn: drawScorpTimer });
  if (loc === 'surface') for (const v of villagers) list.push({ y: v.y, fn: () => drawVillager(v) });
  if (loc === 'east') for (const v of sandVillagers) list.push({ y: v.y, fn: () => drawVillager(v) });
  if (scarfVisible()) list.push({ y: LOST_SCARF.y, fn: drawScarf });
  for (const b of bushes) list.push({ y: b.y, fn: () => drawBush(b) });
  for (const c of cacti) list.push({ y: c.y, fn: () => drawCactus(c) });
  for (const c of cottons) list.push({ y: c.y, fn: () => drawCotton(c) });
  if (loc === 'mine') for (const n of MINE.nodes) if (n.left > 0) list.push({ y: n.y, fn: () => drawOre(n) });
  list.push({ y: player.y, fn: drawPlayer });
  list.sort((a, b) => a.y - b.y);
  for (const e of list) e.fn();
}

// звуки, сгенерированные процедурно
let audioCtx = null;
function masterOut(ac) {
  if (!masterGain) { masterGain = ac.createGain(); masterGain.gain.value = volume; masterGain.connect(ac.destination); }
  return masterGain;
}
function getAudio() {
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) audioCtx = new AC();
  }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}
function noiseBurst(ac, dur, freq, q, gainVal) {
  const len = Math.floor(ac.sampleRate * dur);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const f = ac.createBiquadFilter();
  f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  const g = ac.createGain();
  g.gain.value = gainVal;
  src.connect(f); f.connect(g); g.connect(masterOut(ac));
  src.start();
}
function thud(ac, f0, f1, dur, gainVal) {
  const o = ac.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(f0, ac.currentTime);
  o.frequency.exponentialRampToValueAtTime(f1, ac.currentTime + dur);
  const g = ac.createGain();
  g.gain.setValueAtTime(gainVal, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
  o.connect(g); g.connect(masterOut(ac));
  o.start();
  o.stop(ac.currentTime + dur + 0.02);
}
function playChop() {
  const ac = getAudio(); if (!ac) return;
  noiseBurst(ac, 0.1, 900 + Math.random() * 500, 1.2, 0.5);
  thud(ac, 200, 80, 0.12, 0.25);
}
function playFall() {
  const ac = getAudio(); if (!ac) return;
  noiseBurst(ac, 0.5, 300, 0.8, 0.35);
  thud(ac, 120, 45, 0.4, 0.4);
}

// всплывающее сообщение
let toastTimer = 0;
function toast(text) {
  const el = document.getElementById('toast');
  el.textContent = text;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2200);
}

