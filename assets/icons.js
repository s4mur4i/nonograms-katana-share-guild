/**
 * Original custom SVG icons inspired by traditional Japanese architecture and
 * guild themes. 100% original vector art (no extracted game assets).
 */
window.GUILD_ICONS = (function () {
  const S = (body, vb = "0 0 48 48") =>
    `<svg width="48" height="48" viewBox="${vb}" xmlns="http://www.w3.org/2000/svg" fill="none" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

  const BY_BUILDING = {
    // 1: Guild Hall (main Japanese tenshu castle)
    1: S(`
      <path d="M6 21L24 9l18 12" stroke="#8b261d" stroke-width="3" fill="#c0392b"/>
      <path d="M10 31L24 22l14 9" stroke="#8b261d" stroke-width="2.5" fill="#d35443"/>
      <rect x="13" y="31" width="22" height="12" fill="#f5e6c8" stroke="#5c4028" stroke-width="2"/>
      <rect x="20" y="35" width="8" height="8" fill="#6b4423" stroke="#3e2715" stroke-width="1.5"/>
      <path d="M24 5v4" stroke="#d4af37" stroke-width="2.5"/>
      <circle cx="24" cy="5" r="2" fill="#f1c40f"/>
    `),
    // 2: Pagoda
    2: S(`
      <path d="M24 4v5" stroke="#d4af37" stroke-width="2.5"/>
      <path d="M15 14l9-5 9 5H15z" fill="#b83227" stroke="#6b1d16" stroke-width="1.8"/>
      <rect x="18" y="14" width="12" height="5" fill="#f5e6c8" stroke="#5c4028" stroke-width="1.5"/>
      <path d="M12 24l12-6 12 6H12z" fill="#b83227" stroke="#6b1d16" stroke-width="1.8"/>
      <rect x="16" y="24" width="16" height="6" fill="#f5e6c8" stroke="#5c4028" stroke-width="1.5"/>
      <path d="M9 35l15-7 15 7H9z" fill="#b83227" stroke="#6b1d16" stroke-width="1.8"/>
      <rect x="14" y="35" width="20" height="8" fill="#f5e6c8" stroke="#5c4028" stroke-width="1.8"/>
    `),
    // 3: Warehouse (kura storehouse)
    3: S(`
      <path d="M6 21L24 10l18 11H6z" fill="#4a5568" stroke="#2d3748" stroke-width="2"/>
      <rect x="10" y="21" width="28" height="21" fill="#efe3cc" stroke="#5c4028" stroke-width="2"/>
      <rect x="17" y="27" width="14" height="15" fill="#8b5a2b" stroke="#4a2e14" stroke-width="1.8"/>
      <path d="M24 27v15M17 34h14" stroke="#4a2e14" stroke-width="1.5"/>
    `),
    // 4: Shop (noren curtains)
    4: S(`
      <path d="M6 19L24 10l18 9H6z" fill="#9b4d1b" stroke="#5c2d0f" stroke-width="2"/>
      <rect x="9" y="19" width="30" height="23" fill="#f5e6c8" stroke="#5c4028" stroke-width="2"/>
      <rect x="11" y="20" width="8" height="10" fill="#2c5f8a"/>
      <rect x="20" y="20" width="8" height="10" fill="#2c5f8a"/>
      <rect x="29" y="20" width="8" height="10" fill="#2c5f8a"/>
      <circle cx="24" cy="36" r="3.5" fill="#f1c40f" stroke="#8a6d0b" stroke-width="1.5"/>
    `),
    // 5: Smithy (anvil & sparks)
    5: S(`
      <path d="M10 26h28l-4 7H14l-4-7z" fill="#4a5568" stroke="#1a202c" stroke-width="2"/>
      <rect x="17" y="33" width="14" height="5" fill="#2d3748"/>
      <path d="M12 41h24" stroke="#1a202c" stroke-width="3"/>
      <path d="M22 10l9 9-4 4-9-9 4-4z" fill="#718096" stroke="#1a202c" stroke-width="1.8"/>
      <path d="M15 21l7-7" stroke="#8b5a2b" stroke-width="3"/>
      <circle cx="35" cy="14" r="2" fill="#f39c12"/>
      <circle cx="39" cy="19" r="1.5" fill="#e74c3c"/>
    `),
    // 6: Alchemist's Hut (potion flask)
    6: S(`
      <path d="M19 8h10M21 8v8l-9 17a5 5 0 0 0 4.4 7.5h15.2A5 5 0 0 0 36 33l-9-17V8" fill="#d8f3dc" stroke="#2d6a4f" stroke-width="2.2"/>
      <path d="M14 31c4-2 8 2 12 0s7-1 8 1l2 3a3 3 0 0 1-2.6 4.5H14.6A3 3 0 0 1 12 35l2-4z" fill="#40916c"/>
      <circle cx="21" cy="34" r="1.5" fill="#fff"/>
      <circle cx="27" cy="36" r="1.2" fill="#fff"/>
    `),
    // 7: Workshop (gear & tools)
    7: S(`
      <circle cx="24" cy="24" r="11" fill="#d4a359" stroke="#6b4423" stroke-width="2.5"/>
      <circle cx="24" cy="24" r="4.5" fill="#f5e6c8" stroke="#6b4423" stroke-width="2"/>
      <path d="M24 7v5M24 36v5M7 24h5M36 24h5M12 12l3.5 3.5M32.5 32.5L36 36M36 12l-3.5 3.5M15.5 32.5L12 36" stroke="#6b4423" stroke-width="3.2"/>
    `),
    // 8: Garden (cherry blossom tree)
    8: S(`
      <path d="M24 42V24M24 30l-7-5M24 28l7-4" stroke="#6b4423" stroke-width="3.2"/>
      <circle cx="24" cy="16" r="8" fill="#f497b6" stroke="#c0577c" stroke-width="1.6"/>
      <circle cx="15" cy="21" r="6.5" fill="#f7b2c8" stroke="#c0577c" stroke-width="1.5"/>
      <circle cx="33" cy="21" r="6.5" fill="#f7b2c8" stroke="#c0577c" stroke-width="1.5"/>
    `),
    // 9: Rock Garden (zen stones & sand ripples)
    9: S(`
      <rect x="6" y="14" width="36" height="24" rx="4" fill="#e9dfc8" stroke="#8b7d6b" stroke-width="2"/>
      <path d="M10 33c5-2 10 2 15 0s9-2 13 0M10 28c4-1.5 8 1.5 12 0" stroke="#b5a68f" stroke-width="1.6"/>
      <path d="M14 27l5-9 7 2 2 7H14z" fill="#718096" stroke="#4a5568" stroke-width="1.8"/>
      <path d="M29 29l4-6 5 2 1 4H29z" fill="#8c99ab" stroke="#4a5568" stroke-width="1.5"/>
    `),
    // 10: Furnace (kiln & fire)
    10: S(`
      <path d="M11 41V24c0-7 6-13 13-13s13 6 13 13v17H11z" fill="#7c5240" stroke="#4a2c20" stroke-width="2"/>
      <path d="M18 41v-9a6 6 0 0 1 12 0v9H18z" fill="#2b1810"/>
      <path d="M24 27c3 4 4 6 4 9a4 4 0 0 1-8 0c0-3 1.5-5 4-9z" fill="#f97316"/>
      <path d="M24 32c1.5 2 2 3 2 5a2 2 0 0 1-4 0c0-2 1-3 2-5z" fill="#facc15"/>
    `),
    // 11: Lumber Mill (logs & saw)
    11: S(`
      <circle cx="16" cy="34" r="6" fill="#a47148" stroke="#5c3a1e" stroke-width="2"/>
      <circle cx="28" cy="34" r="6" fill="#a47148" stroke="#5c3a1e" stroke-width="2"/>
      <circle cx="22" cy="24" r="6" fill="#c08b5c" stroke="#5c3a1e" stroke-width="2"/>
      <path d="M10 15l28-4-2 6-26 3v-5z" fill="#cbd5e1" stroke="#475569" stroke-width="1.8"/>
    `),
    // 12: Onsen (hot spring steam)
    12: S(`
      <ellipse cx="24" cy="34" rx="16" ry="7" fill="#38bdf8" stroke="#0369a1" stroke-width="2"/>
      <path d="M16 24c-2-3 2-6 0-9M24 22c-2-3 2-6 0-9M32 24c-2-3 2-6 0-9" stroke="#94a3b8" stroke-width="2.4"/>
    `),
    // 13: Coffee Bonsai
    13: S(`
      <rect x="14" y="34" width="20" height="7" rx="2" fill="#8b4513" stroke="#4a2308" stroke-width="2"/>
      <path d="M24 34c0-7-5-10-4-16 1-3 4-4 7-3" stroke="#5c3a1e" stroke-width="3"/>
      <ellipse cx="20" cy="18" rx="9" ry="5" fill="#2d6a4f"/>
      <ellipse cx="30" cy="14" rx="7" ry="4" fill="#40916c"/>
      <circle cx="22" cy="19" r="1.8" fill="#b91c1c"/>
      <circle cx="29" cy="14" r="1.8" fill="#b91c1c"/>
    `),
    // 14: Pier
    14: S(`
      <path d="M6 25h36v5H6z" fill="#a47148" stroke="#5c3a1e" stroke-width="2"/>
      <path d="M12 30v10M24 30v10M36 30v10" stroke="#5c3a1e" stroke-width="3"/>
      <path d="M6 38c4-2 8 2 12 0s8-2 12 0 8 2 12 0" stroke="#2563eb" stroke-width="2.2"/>
    `),
    // 15: Ship
    15: S(`
      <path d="M23 9v20" stroke="#5c3a1e" stroke-width="2.5"/>
      <path d="M24 10c9 3 12 10 12 16H24V10z" fill="#f8fafc" stroke="#64748b" stroke-width="1.8"/>
      <path d="M9 30h30l-4 8H13l-4-8z" fill="#8b5a2b" stroke="#4a2e14" stroke-width="2"/>
      <path d="M7 40c5-2 10 2 17 0s12-2 17 0" stroke="#0284c7" stroke-width="2.2"/>
    `),
    // 16: Food Stall (ramen bowl)
    16: S(`
      <path d="M10 26h28c0 9-6 14-14 14s-14-5-14-14z" fill="#c0392b" stroke="#6b1d16" stroke-width="2"/>
      <path d="M12 26h24" stroke="#facc15" stroke-width="2"/>
      <path d="M26 11l10 13M31 11l7 13" stroke="#6b4423" stroke-width="2"/>
      <path d="M17 22c-1-3 2-5 0-8M23 22c-1-3 2-5 0-8" stroke="#cbd5e1" stroke-width="2"/>
    `),
    // 17: Gong
    17: S(`
      <path d="M10 11h28M13 11v30M35 11v30" stroke="#6b4423" stroke-width="3"/>
      <circle cx="24" cy="26" r="9.5" fill="#eab308" stroke="#854d0e" stroke-width="2"/>
      <circle cx="24" cy="26" r="3" fill="#ca8a04"/>
    `),
    // 18: Caravan (camel / wagon)
    18: S(`
      <rect x="10" y="18" width="28" height="14" rx="5" fill="#e8d5b7" stroke="#7c5a38" stroke-width="2"/>
      <path d="M10 26h28" stroke="#8b5a2b" stroke-width="2"/>
      <circle cx="16" cy="35" r="5" fill="#a47148" stroke="#4a2e14" stroke-width="2"/>
      <circle cx="32" cy="35" r="5" fill="#a47148" stroke="#4a2e14" stroke-width="2"/>
    `),
    // 19: Outpost (watchtower)
    19: S(`
      <path d="M13 16l11-7 11 7H13z" fill="#8b261d" stroke="#521610" stroke-width="2"/>
      <rect x="17" y="16" width="14" height="8" fill="#d4a359" stroke="#5c3a1e" stroke-width="1.8"/>
      <path d="M18 24l-4 17M30 24l4 17M16 33h16" stroke="#5c3a1e" stroke-width="2.5"/>
    `),
    // 20: Tailor (kimono)
    20: S(`
      <path d="M14 11l10 6 10-6 7 9-6 5-3-3v18H16V22l-3 3-6-5 7-9z" fill="#7c3aed" stroke="#4c1d95" stroke-width="2"/>
      <rect x="16" y="27" width="16" height="5" fill="#f59e0b"/>
    `),
    // 21: Bridge (arch bridge)
    21: S(`
      <path d="M6 34c8-12 28-12 36 0" stroke="#b91c1c" stroke-width="4"/>
      <path d="M6 27c8-12 28-12 36 0" stroke="#dc2626" stroke-width="2.5"/>
      <path d="M12 24v7M24 19v8M36 24v7" stroke="#991b1b" stroke-width="2"/>
      <path d="M6 40c6-2 12 2 18 0s12-2 18 0" stroke="#0284c7" stroke-width="2"/>
    `),
    // 22: Dungeon (torii / dark cave gate)
    22: S(`
      <path d="M10 41V22a14 14 0 0 1 28 0v19H10z" fill="#334155" stroke="#0f172a" stroke-width="2"/>
      <path d="M16 41V24a8 8 0 0 1 16 0v17H16z" fill="#0f172a"/>
      <path d="M21 27l6 6M27 27l-6 6" stroke="#ef4444" stroke-width="2.2"/>
    `),
    // 23: Airship
    23: S(`
      <ellipse cx="24" cy="19" rx="16" ry="9" fill="#d97706" stroke="#78350f" stroke-width="2"/>
      <path d="M8 19h32" stroke="#fef3c7" stroke-width="1.5"/>
      <rect x="18" y="32" width="12" height="6" rx="2" fill="#6b4423" stroke="#3e2715" stroke-width="1.8"/>
      <path d="M20 28v4M28 28v4" stroke="#5c3a1e" stroke-width="1.6"/>
    `),
    // 24: Field (rice stalks)
    24: S(`
      <rect x="6" y="32" width="36" height="9" rx="2" fill="#8b6914" stroke="#5c450d" stroke-width="1.8"/>
      <path d="M14 32c0-10-4-14-4-19M24 32c0-11 2-15 4-21M34 32c0-10 4-14 4-19" stroke="#eab308" stroke-width="2.8"/>
      <circle cx="10" cy="13" r="2.2" fill="#facc15"/>
      <circle cx="28" cy="11" r="2.2" fill="#facc15"/>
      <circle cx="38" cy="13" r="2.2" fill="#facc15"/>
    `),
    // 25: Windmill
    25: S(`
      <path d="M17 41l4-20h6l4 20H17z" fill="#efe3cc" stroke="#5c4028" stroke-width="2"/>
      <path d="M24 21L11 9M24 21l13-12M24 21l13 12M24 21L11 33" stroke="#8b5a2b" stroke-width="3"/>
      <circle cx="24" cy="21" r="3" fill="#4a2e14"/>
    `),
    // 26: Chicken Coop
    26: S(`
      <path d="M9 24L24 12l15 12H9z" fill="#b45309" stroke="#78350f" stroke-width="2"/>
      <rect x="13" y="24" width="22" height="16" fill="#fde68a" stroke="#78350f" stroke-width="2"/>
      <circle cx="24" cy="33" r="4.5" fill="#fff" stroke="#92400e" stroke-width="1.6"/>
    `),
    // 27: Train Station
    27: S(`
      <path d="M7 20L24 11l17 9H7z" fill="#334155" stroke="#1e293b" stroke-width="2"/>
      <rect x="10" y="20" width="28" height="19" fill="#e2e8f0" stroke="#334155" stroke-width="2"/>
      <circle cx="24" cy="27" r="4" fill="#fff" stroke="#1e293b" stroke-width="1.5"/>
      <path d="M24 25v2.5l1.8 1" stroke="#1e293b" stroke-width="1.4"/>
      <path d="M6 42h36" stroke="#475569" stroke-width="2.5"/>
    `),
    // 28: Train
    28: S(`
      <rect x="9" y="18" width="28" height="15" rx="3" fill="#1e293b" stroke="#0f172a" stroke-width="2"/>
      <rect x="12" y="11" width="6" height="7" fill="#475569"/>
      <rect x="25" y="13" width="10" height="7" fill="#991b1b" stroke="#450a0a" stroke-width="1.5"/>
      <circle cx="15" cy="36" r="4" fill="#94a3b8" stroke="#1e293b" stroke-width="2"/>
      <circle cx="25" cy="36" r="4" fill="#94a3b8" stroke="#1e293b" stroke-width="2"/>
      <circle cx="34" cy="36" r="3" fill="#94a3b8" stroke="#1e293b" stroke-width="2"/>
    `),
    // 29: Dairy Farm (barn)
    29: S(`
      <path d="M8 23L24 10l16 13H8z" fill="#b91c1c" stroke="#7f1d1d" stroke-width="2"/>
      <rect x="11" y="23" width="26" height="18" fill="#dc2626" stroke="#7f1d1d" stroke-width="2"/>
      <rect x="18" y="28" width="12" height="13" fill="#f8fafc" stroke="#7f1d1d" stroke-width="1.6"/>
      <path d="M18 28l12 13M30 28L18 41" stroke="#7f1d1d" stroke-width="1.3"/>
    `),
    // 30: Laboratory (beaker & gear)
    30: S(`
      <rect x="10" y="11" width="28" height="28" rx="5" fill="#1e3a5f" stroke="#0f172a" stroke-width="2"/>
      <circle cx="24" cy="25" r="8" stroke="#38bdf8" stroke-width="2"/>
      <circle cx="24" cy="25" r="2.5" fill="#38bdf8"/>
      <path d="M24 14v3M24 33v3M13 25h3M32 25h3" stroke="#7dd3fc" stroke-width="2"/>
    `),
    // 31: Fermentory (wooden barrel)
    31: S(`
      <ellipse cx="24" cy="13" rx="11" ry="4" fill="#c08b5c" stroke="#5c3a1e" stroke-width="2"/>
      <path d="M13 13c-3 8-3 16 0 24 4 3 18 3 22 0 3-8 3-16 0-24" fill="#a47148" stroke="#5c3a1e" stroke-width="2"/>
      <path d="M11 21c6 2 20 2 26 0M11 29c6 2 20 2 26 0" stroke="#475569" stroke-width="2.4"/>
    `),
  };

  const DEFAULT_BLD = S(`
    <path d="M8 22L24 10l16 12H8z" fill="#8b261d" stroke="#5c1a12" stroke-width="2"/>
    <rect x="12" y="22" width="24" height="18" fill="#f5e6c8" stroke="#5c4028" stroke-width="2"/>
  `);

  return {
    building(id) {
      return BY_BUILDING[id] || DEFAULT_BLD;
    },
  };
})();
