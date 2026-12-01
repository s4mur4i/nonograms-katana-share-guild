(async function () {
  "use strict";

  const STORAGE_KEY = "nk_guild_share_state_v1";
  const CRAFTSMAN_HINTS = {
    DCT: "Reduces dungeon cooldown / time",
    INX: "Increases Outpost passive Dinar income",
    BXP: "Bonus Experience %",
    BMP: "Bonus Mental Power",
    MHP: "Max Hero HP (Lvl 21+)",
    MMP: "Max Hero MP (Lvl 21+)",
    RFD: "Reduces Field/Farm production time",
    RCC: "Reduces Chicken Coop time",
    RGC: "Reduces Garden/Coffee time",
    RRO: "Reduces Rock Garden/Onsen time",
    RWS: "Reduces Workshop/Smithy time",
    RAH: "Reduces Alchemist/Furnace time",
    RSH: "Reduces Ship travel time",
    RCV: "Reduces Caravan travel time",
    RZP: "Reduces Airship travel time",
    UWH: "Increases Warehouse capacity (+10/lvl)",
    CPU: "Solver-1 Prototype max puzzle size",
    RSL: "Reduces Lab/Train production time",
  };

  let DB = null;
  let state = GuildCodec.emptySnapshot();
  let localInventory = null; // From imported guild.dat ONLY (never put into share URL)
  let readOnly = false;
  let selectedBldId = 1;
  let activeTab = "map";
  let bldCategory = "all";
  let questView = "list";

  const $ = (id) => document.getElementById(id);

  function showToast(msg) {
    const el = $("toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.remove("show"), 2600);
  }

  function itemName(id) {
    const it = DB.items[String(id)];
    return it ? it.name : `Item #${id}`;
  }

  function bldById(id) {
    return DB.buildings.find((b) => b.id === Number(id));
  }

  function questById(id) {
    return DB.quests.find((q) => q.id === Number(id));
  }

  function getBld(id) {
    const pair = state.b[String(id)];
    return pair ? [pair[0] || 0, pair[1] || 0] : [0, 0];
  }

  function setBldLevel(id, lvl) {
    if (readOnly) return;
    const b = bldById(id);
    if (!b) return;
    const clamped = Math.max(0, Math.min(b.max_level, lvl));
    const [, mask] = getBld(id);
    if (clamped === 0 && mask === 0) delete state.b[String(id)];
    else state.b[String(id)] = [clamped, mask];
    // Clear stale building-upgrade partial investment if level changed manually
    if (state.p && state.p[String(id)] && state.p[String(id)][0] === 0) {
      delete state.p[String(id)];
    }
    onStateChanged();
  }

  function getBldProgress(id) {
    if (!state.p) return null;
    const entry = state.p[String(id)];
    return entry && Array.isArray(entry[1]) ? { g0: entry[0] || 0, d0: entry[1] } : null;
  }

  function toggleBldTech(bldId, techId) {
    if (readOnly) return;
    const bit = 1 << (techId - 1);
    const [lvl, mask] = getBld(bldId);
    const nextMask = (mask ^ bit) >>> 0;
    const nextLvl = nextMask > 0 && lvl === 0 ? 1 : lvl;
    if (nextLvl === 0 && nextMask === 0) delete state.b[String(bldId)];
    else state.b[String(bldId)] = [nextLvl, nextMask];
    onStateChanged();
  }

  function setSkillLevel(treeIdx, slot, val, maxLvl) {
    if (readOnly) return;
    state.s[treeIdx][slot] = Math.max(0, Math.min(maxLvl, val));
    onStateChanged();
  }

  function cycleQuest(qid) {
    if (readOnly) return;
    const cur = state.q[String(qid)] || 0;
    const next = (cur + 1) % 3; // 0 -> 1 (Active) -> 2 (Done) -> 0
    if (next === 0) delete state.q[String(qid)];
    else state.q[String(qid)] = next;
    onStateChanged();
  }

  function saveLocal() {
    if (readOnly) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  function computeSummary() {
    const mainBlds = DB.buildings.filter((b) => b.max_level > 0);
    let bldBuilt = 0, bldMaxed = 0, bldLvls = 0, bldMaxLvls = 0;
    let techDone = 0, techTotal = 0;
    for (const b of mainBlds) {
      const [lv, mask] = getBld(b.id);
      if (lv > 0) bldBuilt++;
      if (lv >= b.max_level) bldMaxed++;
      bldLvls += Math.min(lv, b.max_level);
      bldMaxLvls += b.max_level;
      for (const t of b.techs) {
        techTotal++;
        if ((mask & (1 << (t.id - 1))) !== 0) techDone++;
      }
    }

    let skillLvls = 0, skillMax = 0;
    const trees = [DB.skills.character, DB.skills.guild, DB.skills.craftsman];
    trees.forEach((arr, ti) => {
      arr.forEach((sk, si) => {
        skillLvls += Math.min(state.s[ti][si] || 0, sk.max_level);
        skillMax += sk.max_level;
      });
    });

    const storyQuests = DB.quests.filter((q) => q.type === 0 || q.type === 3);
    let qDone = 0, qActive = 0;
    for (const q of storyQuests) {
      const st = state.q[String(q.id)] || 0;
      if (st === 2) qDone++;
      else if (st === 1) qActive++;
    }

    const dngCleared = state.d.filter((c) => c > 0).length;
    const heroesRecruited = state.h.filter((lv) => lv > 0).length;

    const totalPts = bldMaxLvls + techTotal + skillMax + storyQuests.length + DB.dungeons.length;
    const curPts = bldLvls + techDone + skillLvls + qDone + dngCleared;
    const pct = totalPts > 0 ? Math.round((100 * curPts) / totalPts) : 0;

    return {
      bldBuilt, bldMaxed, bldCount: mainBlds.length, bldLvls, bldMaxLvls,
      techDone, techTotal, skillLvls, skillMax,
      qDone, qActive, qTotal: storyQuests.length,
      dngCleared, dngTotal: DB.dungeons.length,
      heroesRecruited, pct,
    };
  }

  function renderHeader() {
    const sum = computeSummary();
    $("topCompletion").textContent = `${sum.pct}%`;
    $("topBldStat").textContent = `${sum.bldMaxed}/${sum.bldCount} max`;
    $("topQuestStat").textContent = `${sum.qDone}/${sum.qTotal}`;
    $("nickInput").value = state.n || "";
    $("nickInput").disabled = readOnly;
    $("btnReset").classList.toggle("hidden", readOnly);
    $("invBadge").classList.toggle("hidden", !localInventory);

    $("sharedBanner").classList.toggle("hidden", !readOnly);
    $("modeBanner").classList.toggle("hidden", readOnly);
    if (readOnly) {
      $("sharedBannerTitle").textContent = state.n
        ? `Viewing shared Guild: "${state.n}"`
        : "Viewing a shared Guild snapshot";
      $("sharedBannerMeta").textContent = state.t ? ` (snapshot ${state.t} · ${sum.pct}% complete)` : ` (${sum.pct}% complete)`;
    }
  }

  // -------------------------------------------------------------------------
  // TAB 1: Interactive Settlement Map (Exact in-game coordinates!)
  // -------------------------------------------------------------------------
  function renderTownMap() {
    const svg = $("townSvg");
    const mainBlds = DB.buildings.filter((b) => b.max_level > 0 && (b.x > 0 || b.y > 0));

    // Scenic parchment village background: hills, winding river, paths, subtle compass
    const bg = `
      <defs>
        <linearGradient id="grassGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#ded4b3"/>
          <stop offset="55%" stop-color="#d2c79f"/>
          <stop offset="100%" stop-color="#c4b98d"/>
        </linearGradient>
        <linearGradient id="riverGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#7fb3d5"/>
          <stop offset="100%" stop-color="#4e8cb8"/>
        </linearGradient>
        <filter id="softShadow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="4" stdDeviation="4" flood-color="#2c1b12" flood-opacity="0.28"/>
        </filter>
      </defs>
      <rect width="1920" height="1180" fill="url(#grassGrad)"/>
      <!-- Soft distant hills -->
      <path d="M0 160 Q320 60 660 150 T1360 130 T1920 170 L1920 0 L0 0 Z" fill="#c5b88f" opacity="0.65"/>
      <!-- Winding river & bay near Bridge (678,996) and Pier (1204,998) -->
      <path d="M0 1050 Q380 940 680 1005 T1220 1015 Q1550 1040 1920 970 L1920 1180 L0 1180 Z" fill="url(#riverGrad)" opacity="0.72"/>
      <path d="M0 1050 Q380 940 680 1005 T1220 1015 Q1550 1040 1920 970" stroke="#9acae6" stroke-width="6" fill="none" opacity="0.7"/>
      <!-- Cobblestone village roads -->
      <path d="M253 342 L687 334 L971 334 L1367 324 L1525 200" stroke="#c2ac82" stroke-width="24" stroke-linecap="round" fill="none" opacity="0.6"/>
      <path d="M253 342 L412 614 L666 724 L907 585 L1264 572 L1565 713 L1802 860" stroke="#c2ac82" stroke-width="22" stroke-linecap="round" fill="none" opacity="0.6"/>
      <path d="M412 614 L430 892 L678 996 L956 900 L1204 998" stroke="#c2ac82" stroke-width="18" stroke-linecap="round" fill="none" opacity="0.55"/>
      <path d="M102 165 L253 342 L108 526 L192 647 L117 770 L160 1078" stroke="#c2ac82" stroke-width="16" stroke-linecap="round" fill="none" opacity="0.5"/>
    `;

    // Render non-selected buildings first, selected building last (on top)
    const orderedBlds = [...mainBlds].sort((a, b) => (a.id === selectedBldId ? 1 : b.id === selectedBldId ? -1 : 0));

    // Draw each building crest at its exact in-game (x, y)
    const nodes = orderedBlds
      .map((b) => {
        const [lv, mask] = getBld(b.id);
        const isMax = lv >= b.max_level;
        const isUnbuilt = lv === 0;
        const isSel = b.id === selectedBldId;
        const ringColor = isMax ? "#2a724d" : lv > 0 ? "#c9962c" : "#8b7960";
        const pillBg = isSel ? "#b83227" : isMax ? "#2a724d" : lv > 0 ? "#472c1c" : "#7c6b58";
        let techUnlocked = 0;
        for (const t of b.techs) if (mask & (1 << (t.id - 1))) techUnlocked++;
        const techBadge =
          b.techs.length > 0
            ? `<text x="0" y="75" text-anchor="middle" font-size="17" font-weight="700" fill="${
                techUnlocked === b.techs.length ? "#1d5d3c" : "#5c4028"
              }">★ ${techUnlocked}/${b.techs.length}</text>`
            : "";
        const selHalo = isSel
          ? `<circle class="sel-halo" cx="0" cy="0" r="56" fill="rgba(184, 50, 39, 0.16)" stroke="#b83227" stroke-width="5.5" stroke-dasharray="11 6"/>`
          : "";

        return `
          <g class="bld-node ${isUnbuilt ? "unbuilt" : ""} ${isSel ? "selected" : ""}"
             data-bid="${b.id}" transform="translate(${b.x}, ${b.y})" filter="url(#softShadow)">
            ${selHalo}
            <circle class="bld-ring" cx="0" cy="0" r="44" fill="#fbf5e7" stroke="${ringColor}" stroke-width="4.5"/>
            <g transform="translate(-27,-33) scale(1.12)">${GUILD_ICONS.building(b.id)}</g>
            <rect x="-34" y="27" width="68" height="24" rx="12" fill="${pillBg}" stroke="#f5ebd6" stroke-width="2"/>
            <text x="0" y="44" text-anchor="middle" font-size="16" font-weight="800" fill="#fff8e8">${lv}/${b.max_level}</text>
            <text x="0" y="-54" text-anchor="middle" font-size="19" font-weight="800" fill="${isSel ? "#8c2219" : "#2b1d12"}" stroke="#f5ebd6" stroke-width="4" paint-order="stroke">${b.name}</text>
            ${techBadge}
          </g>
        `;
      })
      .join("");

    svg.innerHTML = bg + nodes;
    svg.querySelectorAll(".bld-node").forEach((g) => {
      g.addEventListener("click", () => {
        selectedBldId = Number(g.getAttribute("data-bid"));
        renderTownMap();
        renderMapInspector();
      });
    });
  }

  function renderCostChips(costs, investedArr) {
    if (!costs || !costs.length) return `<span style="font-size:11px;color:var(--ink-muted);">Free / Special</span>`;
    const hasInvested = Array.isArray(investedArr) && investedArr.some((x) => x > 0);
    const chips = costs
      .map(([iid, qty], idx) => {
        const name = itemName(iid);
        const inv = hasInvested ? Math.min(qty, Math.max(0, investedArr[idx] || 0)) : 0;
        const rem = Math.max(0, qty - inv);

        if (rem === 0) {
          return `<span class="cost-chip invested-done" title="Already 100% invested (${inv.toLocaleString()}/${qty.toLocaleString()})">✓ ${name} ${qty.toLocaleString()}/${qty.toLocaleString()}</span>`;
        }

        const wh = localInventory ? localInventory[iid] || 0 : null;
        let cls = inv > 0 ? "invested-part" : "";
        let whTag = "";
        if (wh !== null) {
          const canFinish = wh >= rem;
          whTag = ` <span class="wh-tag ${canFinish ? "wh-ok" : "wh-low"}">WH:${wh.toLocaleString()}</span>`;
          if (inv === 0) cls = canFinish ? "can-afford" : "short";
        }
        const qtyTxt = inv > 0 ? `${inv.toLocaleString()}/${qty.toLocaleString()} (−${rem.toLocaleString()})` : `0/${qty.toLocaleString()}`;
        const tip = inv > 0
          ? `Invested: ${inv.toLocaleString()} of ${qty.toLocaleString()} (Remaining: ${rem.toLocaleString()}${wh !== null ? `, Warehouse: ${wh.toLocaleString()}` : ""})`
          : `Invested: 0 of ${qty.toLocaleString()}${wh !== null ? ` (Warehouse: ${wh.toLocaleString()})` : ""}`;
        return `<span class="cost-chip ${cls}" title="${tip}">${name}: ${qtyTxt}${whTag}</span>`;
      })
      .join("");
    return `<div class="cost-row">${chips}</div>`;
  }

  function renderMapInspector() {
    const box = $("mapInspector");
    const b = bldById(selectedBldId);
    if (!b) return;
    const [lv, mask] = getBld(b.id);
    const isMax = lv >= b.max_level;
    const nextLvlDef = !isMax && b.levels[lv] ? b.levels[lv] : null;
    const prog = getBldProgress(b.id);
    const lvlInvested = prog && prog.g0 === 0 ? prog.d0 : null;
    const activeTech = prog && prog.g0 > 0 ? b.techs.find((t) => t.id === prog.g0) : null;

    // Prereqs check
    const prereqHtml = b.prereqs.length
      ? b.prereqs
          .map((p) => {
            if (p.type === "building") {
              const pb = bldById(p.id);
              const [plv] = getBld(p.id);
              const met = plv >= p.level;
              return `<span class="badge ${met ? "badge-done" : "badge-locked"}">${pb ? pb.name : "Bld #" + p.id} Lvl ${p.level} ${met ? "✓" : ""}</span>`;
            }
            const pq = questById(p.id);
            const met = (state.q[String(p.id)] || 0) === 2;
            return `<span class="badge ${met ? "badge-done" : "badge-locked"}">Quest: ${pq ? pq.title : "#" + p.id} ${met ? "✓" : ""}</span>`;
          })
          .join(" ")
      : `<span style="font-size:12px;color:var(--ink-muted);">None</span>`;

    let nextCostSection = "";
    if (nextLvlDef) {
      const doneSlots = lvlInvested
        ? nextLvlDef.costs.filter(([, q], i) => (lvlInvested[i] || 0) >= q).length
        : 0;
      const progNote = lvlInvested
        ? ` <span class="badge badge-active">${doneSlots}/${nextLvlDef.costs.length} invested</span>`
        : "";
      nextCostSection = `
        <div style="margin-top:12px;">
          <div style="font-weight:700;font-size:12px;color:var(--ink-muted);text-transform:uppercase;margin-bottom:4px;">
            Next Level (Lvl ${lv + 1}) Invested / Needed${progNote}
          </div>
          ${renderCostChips(nextLvlDef.costs, lvlInvested)}
        </div>`;
    } else {
      nextCostSection = `<div style="margin-top:12px;"><span class="badge badge-done">Maximum Level Reached ✓</span></div>`;
    }

    const activeTechSection = activeTech
      ? `<div style="margin-top:12px;">
           <div style="font-weight:700;font-size:12px;color:var(--ink-muted);text-transform:uppercase;margin-bottom:4px;">
             Researching Tech: ${activeTech.name}
           </div>
           ${renderCostChips(activeTech.costs, prog.d0)}
         </div>`
      : "";

    const techHtml = b.techs.length
      ? `<div style="margin-top:12px;">
           <div style="font-weight:700;font-size:12px;margin-bottom:6px;text-transform:uppercase;color:var(--ink-muted);">
             Building Technologies (${b.techs.filter((t) => mask & (1 << (t.id - 1))).length}/${b.techs.length})
           </div>
           <div class="tech-list" style="border-top:none;padding-top:0;">
             ${b.techs
               .map((t) => {
                 const on = (mask & (1 << (t.id - 1))) !== 0;
                 const isResearching = activeTech && activeTech.id === t.id;
                 return `<span class="tech-chip ${on ? "on" : ""} ${readOnly ? "readonly" : ""}" data-tid="${t.id}" title="${
                   t.req_lvl > 1 ? "Requires Lvl " + t.req_lvl : ""
                 }">${on ? "✓" : isResearching ? "⚒" : "○"} ${t.name}</span>`;
               })
               .join("")}
           </div>
         </div>`
      : "";

    box.innerHTML = `
      <h2>
        <span class="inspector-icon">${GUILD_ICONS.building(b.id)}</span>
        <span>${b.name}</span>
      </h2>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin:10px 0;">
        <div class="lvl-stepper">
          <button id="inspDec" ${readOnly || lv <= 0 ? "disabled" : ""}>&minus;</button>
          <span class="lvl-val">Lvl ${lv} / ${b.max_level}</span>
          <button id="inspInc" ${readOnly || isMax ? "disabled" : ""}>+</button>
        </div>
        ${
          !readOnly
            ? `<button class="btn btn-sm" id="inspMax">${isMax ? "Set 0" : "Max"}</button>`
            : `<span class="badge ${isMax ? "badge-done" : "badge-active"}">${isMax ? "Maxed" : "Lvl " + lv}</span>`
        }
      </div>
      <div class="pbar"><span style="width:${Math.round((100 * lv) / Math.max(1, b.max_level))}%"></span></div>

      <div style="margin-top:12px;">
        <div style="font-weight:700;font-size:12px;color:var(--ink-muted);text-transform:uppercase;margin-bottom:4px;">Prerequisites</div>
        <div>${prereqHtml}</div>
      </div>

      ${nextCostSection}
      ${activeTechSection}
      ${techHtml}
    `;

    if (!readOnly) {
      $("inspDec")?.addEventListener("click", () => setBldLevel(b.id, lv - 1));
      $("inspInc")?.addEventListener("click", () => setBldLevel(b.id, lv + 1));
      $("inspMax")?.addEventListener("click", () => setBldLevel(b.id, isMax ? 0 : b.max_level));
      box.querySelectorAll(".tech-chip").forEach((el) => {
        el.addEventListener("click", () => toggleBldTech(b.id, Number(el.dataset.tid)));
      });
    }
  }

  // -------------------------------------------------------------------------
  // TAB 2: Buildings & Tech Checklist
  // -------------------------------------------------------------------------
  function renderBuildingsTab() {
    const hideMax = $("chkHideMaxed").checked;
    const list = DB.buildings.filter((b) => {
      if (b.max_level <= 0) return false;
      if (bldCategory !== "all" && b.category !== bldCategory) return false;
      const [lv, mask] = getBld(b.id);
      const allTechs = b.techs.every((t) => (mask & (1 << (t.id - 1))) !== 0);
      if (hideMax && lv >= b.max_level && allTechs) return false;
      return true;
    });

    $("buildingsGrid").innerHTML = list
      .map((b) => {
        const [lv, mask] = getBld(b.id);
        const isMax = lv >= b.max_level;
        const nextLvl = !isMax && b.levels[lv] ? b.levels[lv] : null;
        const prog = getBldProgress(b.id);
        const lvlInv = prog && prog.g0 === 0 ? prog.d0 : null;
        const activeTech = prog && prog.g0 > 0 ? b.techs.find((t) => t.id === prog.g0) : null;
        return `
          <div class="bld-card ${isMax ? "maxed" : lv === 0 ? "unbuilt" : ""}">
            <div class="bld-head">
              <div class="bld-title">
                ${GUILD_ICONS.building(b.id)}
                <div>
                  <div class="bld-name">${b.name}${lvlInv ? ' <span class="badge badge-active">In Progress</span>' : ""}</div>
                  <div class="bld-meta">${b.techs.length ? b.techs.length + " techs" : "No building techs"}</div>
                </div>
              </div>
              <div class="lvl-stepper">
                <button class="b-dec" data-bid="${b.id}" ${readOnly || lv <= 0 ? "disabled" : ""}>&minus;</button>
                <span class="lvl-val">${lv}/${b.max_level}</span>
                <button class="b-inc" data-bid="${b.id}" ${readOnly || isMax ? "disabled" : ""}>+</button>
              </div>
            </div>
            <div class="pbar"><span style="width:${Math.round((100 * lv) / Math.max(1, b.max_level))}%"></span></div>
            ${nextLvl ? renderCostChips(nextLvl.costs, lvlInv) : ""}
            ${activeTech ? `<div class="bld-meta" style="margin-top:2px;"><strong>Researching ${activeTech.name}:</strong></div>${renderCostChips(activeTech.costs, prog.d0)}` : ""}
            ${
              b.techs.length
                ? `<div class="tech-list">${b.techs
                    .map((t) => {
                      const on = (mask & (1 << (t.id - 1))) !== 0;
                      const isRes = activeTech && activeTech.id === t.id;
                      return `<span class="tech-chip ${on ? "on" : ""} ${readOnly ? "readonly" : ""}" data-bid="${b.id}" data-tid="${t.id}">${on ? "✓" : isRes ? "⚒" : "○"} ${t.name}</span>`;
                    })
                    .join("")}</div>`
                : ""
            }
          </div>
        `;
      })
      .join("");

    if (!readOnly) {
      $("buildingsGrid").querySelectorAll(".b-dec").forEach((btn) => {
        btn.addEventListener("click", () => {
          const id = Number(btn.dataset.bid);
          setBldLevel(id, getBld(id)[0] - 1);
        });
      });
      $("buildingsGrid").querySelectorAll(".b-inc").forEach((btn) => {
        btn.addEventListener("click", () => {
          const id = Number(btn.dataset.bid);
          setBldLevel(id, getBld(id)[0] + 1);
        });
      });
      $("buildingsGrid").querySelectorAll(".tech-chip").forEach((chip) => {
        chip.addEventListener("click", () => toggleBldTech(Number(chip.dataset.bid), Number(chip.dataset.tid)));
      });
    }
  }

  // -------------------------------------------------------------------------
  // TAB 3: Skills (Character 16, Guild 5, Craftsman 18)
  // -------------------------------------------------------------------------
  function renderSkillsTab() {
    const sections = [
      { title: "Character Skills (16)", idx: 0, list: DB.skills.character },
      { title: "Guild Skills (5)", idx: 1, list: DB.skills.guild },
      { title: "Craftsman & Laboratory Skills (18)", idx: 2, list: DB.skills.craftsman },
    ];

    $("skillsContainer").innerHTML = sections
      .map((sec) => {
        const curSum = sec.list.reduce((acc, sk, i) => acc + Math.min(state.s[sec.idx][i] || 0, sk.max_level), 0);
        const maxSum = sec.list.reduce((acc, sk) => acc + sk.max_level, 0);
        return `
          <div style="margin-bottom:20px;">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
              <h2 style="margin:0;font-size:16px;">${sec.title}</h2>
              <span class="badge ${curSum === maxSum ? "badge-done" : "badge-active"}">${curSum} / ${maxSum}</span>
            </div>
            <div class="card-grid">
              ${sec.list
                .map((sk, si) => {
                  const lv = state.s[sec.idx][si] || 0;
                  const isMax = lv >= sk.max_level;
                  const hint = CRAFTSMAN_HINTS[sk.name] || "";
                  return `
                    <div class="bld-card ${isMax ? "maxed" : ""}" style="padding:9px 11px;">
                      <div class="bld-head">
                        <div>
                          <div class="bld-name">${sk.name}</div>
                          ${hint ? `<div class="bld-meta">${hint}</div>` : ""}
                        </div>
                        <div class="lvl-stepper">
                          <button class="sk-dec" data-ti="${sec.idx}" data-si="${si}" data-max="${sk.max_level}" ${readOnly || lv <= 0 ? "disabled" : ""}>&minus;</button>
                          <span class="lvl-val">${lv}/${sk.max_level}</span>
                          <button class="sk-inc" data-ti="${sec.idx}" data-si="${si}" data-max="${sk.max_level}" ${readOnly || isMax ? "disabled" : ""}>+</button>
                        </div>
                      </div>
                      <div class="pbar"><span style="width:${Math.round((100 * lv) / Math.max(1, sk.max_level))}%"></span></div>
                    </div>
                  `;
                })
                .join("")}
            </div>
          </div>
        `;
      })
      .join("");

    if (!readOnly) {
      $("skillsContainer").querySelectorAll(".sk-dec").forEach((btn) => {
        btn.addEventListener("click", () => {
          const ti = Number(btn.dataset.ti), si = Number(btn.dataset.si), mx = Number(btn.dataset.max);
          setSkillLevel(ti, si, (state.s[ti][si] || 0) - 1, mx);
        });
      });
      $("skillsContainer").querySelectorAll(".sk-inc").forEach((btn) => {
        btn.addEventListener("click", () => {
          const ti = Number(btn.dataset.ti), si = Number(btn.dataset.si), mx = Number(btn.dataset.max);
          setSkillLevel(ti, si, (state.s[ti][si] || 0) + 1, mx);
        });
      });
    }
  }

  // -------------------------------------------------------------------------
  // TAB 4: Quests & Interactive Dependency Graph
  // -------------------------------------------------------------------------
  function questReadiness(q) {
    const st = state.q[String(q.id)] || 0;
    if (st === 2) return { code: "done", label: "Completed", blockers: [] };
    if (st === 1) return { code: "active", label: "Active", blockers: [] };
    const blockers = [];
    for (const pqid of q.prereq_quests || []) {
      if ((state.q[String(pqid)] || 0) !== 2) {
        const pq = questById(pqid);
        blockers.push(`Quest: ${pq ? pq.title : "#" + pqid}`);
      }
    }
    for (const pqid of q.prereq_quests_started || []) {
      if ((state.q[String(pqid)] || 0) < 1) {
        const pq = questById(pqid);
        blockers.push(`Start Quest: ${pq ? pq.title : "#" + pqid}`);
      }
    }
    for (const rb of q.req_buildings || []) {
      const [blv] = getBld(rb.id);
      if (blv < rb.level) {
        const b = bldById(rb.id);
        blockers.push(`${b ? b.name : "Bld #" + rb.id} Lvl ${rb.level}`);
      }
    }
    for (const rt of q.req_techs || []) {
      const [, mask] = getBld(rt.bid);
      if ((mask & (1 << (rt.tid - 1))) === 0) {
        const b = bldById(rt.bid);
        const t = b && b.techs ? b.techs.find((x) => x.id === rt.tid) : null;
        blockers.push(`Tech: ${t ? t.name : `#${rt.tid}`} (${b ? b.name : "#" + rt.bid})`);
      }
    }
    for (const did of q.req_dungeons || []) {
      if ((state.d[did] || 0) <= 0) {
        const df = DB.dungeons[did];
        blockers.push(`Clear Dungeon ${df ? df.code : "#" + did}`);
      }
    }
    for (const rs of q.req_skills || []) {
      const cur = (state.s[rs.tree] && state.s[rs.tree][rs.slot]) || 0;
      if (cur < rs.level) {
        const treeArr = rs.tree === 1 ? DB.skills.guild : rs.tree === 0 ? DB.skills.character : DB.skills.craftsman;
        const sk = treeArr[rs.slot];
        blockers.push(`Skill: ${sk ? sk.name : "#" + rs.slot} Lvl ${rs.level}`);
      }
    }
    if (blockers.length) return { code: "locked", label: "Locked", blockers };
    return { code: "ready", label: "Available", blockers: [] };
  }

  function populateSeriesFilter() {
    const sel = $("questSeriesFilter");
    const cur = sel.value;
    const seriesList = [...new Set(DB.quests.filter((q) => q.type === 0 || q.type === 3).map((q) => q.series))];
    sel.innerHTML = `<option value="all">All Questlines (${seriesList.length})</option>` +
      seriesList.map((s) => `<option value="${s}">${s}</option>`).join("");
    if (seriesList.includes(cur)) sel.value = cur;
  }

  function renderQuestsTab() {
    const seriesFilter = $("questSeriesFilter").value;
    const hideDone = $("chkHideDoneQuests").checked;
    const story = DB.quests.filter((q) => (q.type === 0 || q.type === 3) && (seriesFilter === "all" || q.series === seriesFilter));

    $("questsListView").classList.toggle("hidden", questView !== "list");
    $("questsGraphView").classList.toggle("hidden", questView !== "graph");

    if (questView === "list") {
      // Group by series
      const groups = new Map();
      for (const q of story) {
        if (!groups.has(q.series)) groups.set(q.series, []);
        groups.get(q.series).push(q);
      }

      const html = [];
      for (const [series, qlist] of groups.entries()) {
        const doneCnt = qlist.filter((q) => (state.q[String(q.id)] || 0) === 2).length;
        const visible = hideDone ? qlist.filter((q) => (state.q[String(q.id)] || 0) !== 2) : qlist;
        if (!visible.length) continue;

        html.push(`
          <div class="quest-series">
            <div class="quest-series-head">
              <span>${series}</span>
              <span class="badge ${doneCnt === qlist.length ? "badge-done" : "badge-active"}">${doneCnt} / ${qlist.length}</span>
            </div>
            ${visible
              .map((q) => {
                const rd = questReadiness(q);
                const ch = q.chapter > 0 ? `Ch.${q.chapter}: ` : "";
                const reqs = [];
                if (rd.blockers.length) reqs.push(`Needs: ${rd.blockers.join(", ")}`);
                if (q.req_items.length) reqs.push("Items: " + q.req_items.map(([id, qty]) => `${itemName(id)} ×${qty}`).join(", "));
                return `
                  <div class="quest-row ${rd.code === "done" ? "done" : ""}">
                    <div>
                      <strong>${ch}${q.title}</strong> <span style="font-size:11px;color:var(--ink-muted);">(#${q.id})</span>
                      ${reqs.length ? `<div style="font-size:12px;color:var(--ink-muted);margin-top:2px;">${reqs.join(" · ")}</div>` : ""}
                    </div>
                    <div style="display:flex;align-items:center;gap:8px;">
                      <span class="badge badge-${rd.code}">${rd.label}</span>
                      ${
                        !readOnly
                          ? `<button class="btn btn-sm q-toggle" data-qid="${q.id}" title="Click to cycle: Not Started → Active → Completed">Toggle</button>`
                          : ""
                      }
                    </div>
                  </div>
                `;
              })
              .join("")}
          </div>
        `);
      }
      $("questsListView").innerHTML = html.join("") || `<div style="color:var(--ink-muted);">No matching quests.</div>`;
      if (!readOnly) {
        $("questsListView").querySelectorAll(".q-toggle").forEach((btn) => {
          btn.addEventListener("click", () => cycleQuest(Number(btn.dataset.qid)));
        });
      }
    } else {
      renderQuestDependencyGraph(story);
    }
  }

  function renderQuestDependencyGraph(qlist) {
    // Topological layering by prerequisite depth
    const byId = new Map(qlist.map((q) => [q.id, q]));
    const depthMemo = new Map();
    function getDepth(qid, visiting = new Set()) {
      if (depthMemo.has(qid)) return depthMemo.get(qid);
      if (visiting.has(qid)) return 0;
      visiting.add(qid);
      const q = byId.get(qid);
      let d = 0;
      if (q) {
        const allParents = [...(q.prereq_quests || []), ...(q.prereq_quests_started || [])];
        for (const p of allParents) {
          if (byId.has(p)) d = Math.max(d, getDepth(p, visiting) + 1);
        }
      }
      depthMemo.set(qid, d);
      return d;
    }

    const layers = new Map();
    for (const q of qlist) {
      const d = getDepth(q.id);
      if (!layers.has(d)) layers.set(d, []);
      layers.get(d).push(q);
    }

    const nodeW = 195, nodeH = 54, colGap = 58, rowGap = 16, pad = 20;
    const maxCol = Math.max(0, ...layers.keys());
    const maxRows = Math.max(1, ...Array.from(layers.values()).map((a) => a.length));
    const svgW = pad * 2 + (maxCol + 1) * nodeW + maxCol * colGap;
    const svgH = pad * 2 + maxRows * nodeH + (maxRows - 1) * rowGap;

    const pos = new Map();
    for (const [col, arr] of layers.entries()) {
      arr.forEach((q, row) => {
        pos.set(q.id, {
          x: pad + col * (nodeW + colGap),
          y: pad + row * (nodeH + rowGap),
        });
      });
    }

    const edges = [];
    for (const q of qlist) {
      const to = pos.get(q.id);
      const parents = [
        ...(q.prereq_quests || []).map((pid) => ({ pid, needDone: true })),
        ...(q.prereq_quests_started || []).map((pid) => ({ pid, needDone: false })),
      ];
      for (const { pid, needDone } of parents) {
        const fr = pos.get(pid);
        if (!fr || !to) continue;
        const x1 = fr.x + nodeW, y1 = fr.y + nodeH / 2;
        const x2 = to.x, y2 = to.y + nodeH / 2;
        const mx = (x1 + x2) / 2;
        const st = state.q[String(pid)] || 0;
        const met = needDone ? st === 2 : st >= 1;
        edges.push(`<path d="M${x1} ${y1} C${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}" fill="none" stroke="${met ? "#2a724d" : "#b8a382"}" stroke-width="${met ? 2.4 : 1.6}" ${needDone ? "" : 'stroke-dasharray="5 4"'} marker-end="url(#arr)"/>`);
      }
    }

    const palette = {
      done: { bg: "#dff2e7", stroke: "#2a724d", ink: "#14472c" },
      active: { bg: "#fef3c7", stroke: "#d97706", ink: "#78350f" },
      ready: { bg: "#dbeafe", stroke: "#2563a6", ink: "#1e3a8a" },
      locked: { bg: "#efe8d8", stroke: "#b8a382", ink: "#6e5742" },
    };

    const nodes = qlist
      .map((q) => {
        const p = pos.get(q.id);
        const rd = questReadiness(q);
        const c = palette[rd.code];
        const title = (q.chapter ? `Ch.${q.chapter} ` : "") + q.title;
        const shortTitle = title.length > 23 ? title.slice(0, 22) + "…" : title;
        const sub = q.req_buildings.length
          ? "Req: " + q.req_buildings.map((rb) => `${bldById(rb.id)?.name || "#" + rb.id} L${rb.level}`).join(", ")
          : q.series;
        const shortSub = sub.length > 27 ? sub.slice(0, 26) + "…" : sub;
        return `
          <g class="dep-q-node" data-qid="${q.id}" transform="translate(${p.x},${p.y})" style="cursor:${readOnly ? "default" : "pointer"}">
            <rect width="${nodeW}" height="${nodeH}" rx="8" fill="${c.bg}" stroke="${c.stroke}" stroke-width="2"/>
            <text x="10" y="22" font-size="12" font-weight="700" fill="${c.ink}">${shortTitle}</text>
            <text x="10" y="40" font-size="10.5" fill="#6e5742">${shortSub}</text>
          </g>
        `;
      })
      .join("");

    $("questsGraphView").innerHTML = `
      <div style="font-size:12px;color:var(--ink-muted);margin-bottom:8px;">
        <span class="badge badge-done">Done</span>
        <span class="badge badge-active">Active</span>
        <span class="badge badge-ready">Available</span>
        <span class="badge badge-locked">Locked</span>
        ${!readOnly ? "&nbsp;&bull;&nbsp;Click any quest box to toggle its status." : ""}
      </div>
      <svg width="${svgW}" height="${svgH}" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <marker id="arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#8b7960"/>
          </marker>
        </defs>
        ${edges.join("")}
        ${nodes}
      </svg>
    `;
    if (!readOnly) {
      $("questsGraphView").querySelectorAll(".dep-q-node").forEach((g) => {
        g.addEventListener("click", () => cycleQuest(Number(g.dataset.qid)));
      });
    }
  }

  // -------------------------------------------------------------------------
  // TAB 5: Dungeons (27 Floors) & Heroes (20 Slots)
  // -------------------------------------------------------------------------
  function renderDungeonsTab() {
    const wings = ["Dungeon 1", "Dungeon 2", "Dungeon 3", "Dungeon 4", "Dungeon 5", "Forest", "Catacombs", "Egypt"];
    const dngHtml = wings
      .map((wing) => {
        const floors = DB.dungeons.filter((d) => d.wing === wing);
        return `
          <div style="margin-bottom:14px;">
            <div style="font-weight:700;font-size:13px;color:var(--ink-muted);margin-bottom:6px;">${wing}</div>
            <div class="dng-grid">
              ${floors
                .map((f) => {
                  const clears = state.d[f.id] || 0;
                  return `
                    <div class="dng-cell ${clears > 0 ? "cleared" : ""}">
                      <div class="dng-code">${f.code}</div>
                      <div class="dng-wing">${clears > 0 ? "Cleared ✓" : "Not cleared"}</div>
                      <input type="number" min="0" max="99999" class="dng-input" data-did="${f.id}" value="${clears}" ${readOnly ? "disabled" : ""} />
                    </div>
                  `;
                })
                .join("")}
            </div>
          </div>
        `;
      })
      .join("");

    const heroHtml = `
      <div style="margin-top:20px;border-top:1.5px solid var(--border);padding-top:16px;">
        <h2 style="margin:0 0 10px;font-size:16px;">Heroes (20 Slots — Level 0 = Not Recruited)</h2>
        <div class="dng-grid">
          ${Array.from({ length: 20 }, (_, i) => {
            const lv = state.h[i] || 0;
            return `
              <div class="dng-cell ${lv > 0 ? "cleared" : ""}">
                <div class="dng-code">Hero #${i + 1}</div>
                <div class="dng-wing">${lv > 0 ? "Lvl " + lv : "Empty"}</div>
                <input type="number" min="0" max="26" class="dng-input hero-input" data-hid="${i}" value="${lv}" ${readOnly ? "disabled" : ""} />
              </div>
            `;
          }).join("")}
        </div>
      </div>
    `;

    $("dungeonsContainer").innerHTML = `<h2 style="margin:0 0 10px;font-size:16px;">Dungeon Floor Clears (27 Floors)</h2>` + dngHtml + heroHtml;

    if (!readOnly) {
      $("dungeonsContainer").querySelectorAll(".dng-input:not(.hero-input)").forEach((inp) => {
        inp.addEventListener("change", () => {
          state.d[Number(inp.dataset.did)] = Math.max(0, parseInt(inp.value, 10) || 0);
          onStateChanged();
        });
      });
      $("dungeonsContainer").querySelectorAll(".hero-input").forEach((inp) => {
        inp.addEventListener("change", () => {
          state.h[Number(inp.dataset.hid)] = Math.max(0, Math.min(26, parseInt(inp.value, 10) || 0));
          onStateChanged();
        });
      });
    }
  }

  // -------------------------------------------------------------------------
  // TAB 6: Import guild.dat & Share URL
  // -------------------------------------------------------------------------
  async function updateSharePanel() {
    const hash = await GuildCodec.encodeShareHash(state);
    const base = location.origin + location.pathname;
    const url = (location.protocol === "file:" ? location.href.split("#")[0] : base) + hash;
    $("shareUrlBox").value = url;
    $("shareUrlMeta").textContent = `${url.length} chars · Zero credentials/inventory`;

    const sum = computeSummary();
    const clearedCodes = DB.dungeons.filter((d) => (state.d[d.id] || 0) > 0).map((d) => d.code);
    const highestDng = clearedCodes.length ? clearedCodes[clearedCodes.length - 1] : "None";
    const md = [
      `**Nonograms Katana Guild${state.n ? " — " + state.n : ""}** (${sum.pct}% complete)`,
      `• Buildings: ${sum.bldBuilt}/${sum.bldCount} built (${sum.bldMaxed} maxed) · Techs: ${sum.techDone}/${sum.techTotal}`,
      `• Skills: ${sum.skillLvls}/${sum.skillMax} · Quests: ${sum.qDone}/${sum.qTotal} done`,
      `• Dungeons: ${sum.dngCleared}/${sum.dngTotal} floors cleared (highest: ${highestDng}) · Heroes: ${sum.heroesRecruited}`,
      `• Interactive Base Link: ${url}`,
    ].join("\n");
    $("markdownBox").value = md;
    return url;
  }

  async function handleGuildFile(file) {
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const { snapshot, inventory, guildVersion } = await GuildCodec.decodeGuildDat(buf);
      if (state.n && !snapshot.n) snapshot.n = state.n;
      state = GuildCodec.normalizeSnapshot(snapshot);
      localInventory = inventory;
      readOnly = false;
      if (location.hash.startsWith("#v1.")) history.replaceState(null, "", location.pathname + location.search);
      saveLocal();
      renderAll();
      $("importStatus").innerHTML = `<span class="badge badge-done">Imported guild.dat (v${guildVersion}) — ${Object.keys(state.b).length} buildings, ${
        Object.keys(inventory).length
      } warehouse items loaded locally!</span>`;
      showToast("Imported guild.dat successfully!");
      switchTab("map");
    } catch (err) {
      $("importStatus").innerHTML = `<span class="badge" style="background:#fee2e2;color:#991b1b;border:1px solid #f87171;">Import failed: ${err.message}</span>`;
      showToast("Failed to decode guild.dat");
    }
  }

  function switchTab(tab) {
    activeTab = tab;
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
    document.querySelectorAll(".tab-pane").forEach((p) => p.classList.toggle("hidden", p.id !== "tab-" + tab));
    if (tab === "map") { renderTownMap(); renderMapInspector(); }
    else if (tab === "buildings") renderBuildingsTab();
    else if (tab === "skills") renderSkillsTab();
    else if (tab === "quests") renderQuestsTab();
    else if (tab === "dungeons") renderDungeonsTab();
    else if (tab === "share") updateSharePanel();
  }

  function renderAll() {
    renderHeader();
    if (activeTab === "map") { renderTownMap(); renderMapInspector(); }
    else if (activeTab === "buildings") renderBuildingsTab();
    else if (activeTab === "skills") renderSkillsTab();
    else if (activeTab === "quests") renderQuestsTab();
    else if (activeTab === "dungeons") renderDungeonsTab();
    else if (activeTab === "share") updateSharePanel();
  }

  function onStateChanged() {
    saveLocal();
    renderAll();
  }

  // -------------------------------------------------------------------------
  // Boot & Event Wiring
  // -------------------------------------------------------------------------
  $("brandCrest").innerHTML = GUILD_ICONS.building(1);

  try {
    const resp = await fetch("data/guild_data.json");
    if (!resp.ok) throw new Error("HTTP " + resp.status);
    DB = await resp.json();
  } catch (err) {
    document.querySelector("main.container").innerHTML =
      `<div class="panel"><h2>Could not load <code>data/guild_data.json</code></h2><p>If opening locally, run <code>python -m http.server 8000</code> in the repo root and open <code>http://localhost:8000/</code>.</p><pre>${err.message}</pre></div>`;
    return;
  }

  populateSeriesFilter();

  // Check URL #v1 hash first
  if (location.hash && location.hash.startsWith("#v1.")) {
    try {
      state = await GuildCodec.decodeShareHash(location.hash);
      readOnly = true;
    } catch (err) {
      showToast("Invalid share link — starting local mode.");
      state = GuildCodec.emptySnapshot();
    }
  } else {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) state = GuildCodec.normalizeSnapshot(JSON.parse(saved));
    } catch (_) {}
  }

  // Tabs
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  // Top mode bar
  $("chipManual").addEventListener("click", () => {
    $("chipManual").classList.add("active");
    $("chipImport").classList.remove("active");
    switchTab("map");
  });
  $("chipImport").addEventListener("click", () => $("quickFileInput").click());
  $("quickFileInput").addEventListener("change", (e) => handleGuildFile(e.target.files[0]));

  $("nickInput").addEventListener("input", (e) => {
    state.n = e.target.value;
    saveLocal();
  });

  $("btnReset").addEventListener("click", () => {
    if (!confirm("Reset all manual Guild progress back to Level 1?")) return;
    state = GuildCodec.emptySnapshot();
    localInventory = null;
    onStateChanged();
    showToast("Reset to empty Guild");
  });

  // Shared banner actions
  $("btnCloneShared").addEventListener("click", () => {
    readOnly = false;
    history.replaceState(null, "", location.pathname + location.search);
    saveLocal();
    renderAll();
    showToast("Copied into your local editor!");
  });
  $("btnStartOwn").addEventListener("click", () => {
    readOnly = false;
    localInventory = null;
    history.replaceState(null, "", location.pathname + location.search);
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      state = saved ? GuildCodec.normalizeSnapshot(JSON.parse(saved)) : GuildCodec.emptySnapshot();
    } catch (_) {
      state = GuildCodec.emptySnapshot();
    }
    renderAll();
    switchTab("share");
  });

  // Quick Share button
  $("btnQuickShare").addEventListener("click", async () => {
    const url = await updateSharePanel();
    try {
      await navigator.clipboard.writeText(url);
      showToast("Share URL copied to clipboard!");
    } catch (_) {
      switchTab("share");
      $("shareUrlBox").select();
      showToast("Share URL ready — press Ctrl+C to copy");
    }
  });

  // Building filters
  document.querySelectorAll(".bld-filter").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".bld-filter").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      bldCategory = btn.dataset.cat;
      renderBuildingsTab();
    });
  });
  $("chkHideMaxed").addEventListener("change", renderBuildingsTab);

  // Quest filters & view toggle
  document.querySelectorAll(".q-view-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".q-view-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      questView = btn.dataset.qview;
      renderQuestsTab();
    });
  });
  $("questSeriesFilter").addEventListener("change", renderQuestsTab);
  $("chkHideDoneQuests").addEventListener("change", renderQuestsTab);

  // Dropzone & Share buttons
  const dz = $("dropzone");
  dz.addEventListener("click", () => $("dropFileInput").click());
  $("dropFileInput").addEventListener("change", (e) => handleGuildFile(e.target.files[0]));
  dz.addEventListener("dragover", (e) => { e.preventDefault(); dz.classList.add("dragover"); });
  dz.addEventListener("dragleave", () => dz.classList.remove("dragover"));
  dz.addEventListener("drop", (e) => {
    e.preventDefault();
    dz.classList.remove("dragover");
    if (e.dataTransfer.files && e.dataTransfer.files[0]) handleGuildFile(e.dataTransfer.files[0]);
  });

  $("btnCopyUrl").addEventListener("click", async () => {
    const url = await updateSharePanel();
    await navigator.clipboard.writeText(url).catch(() => {});
    showToast("Share URL copied!");
  });
  $("btnCopyMarkdown").addEventListener("click", async () => {
    await updateSharePanel();
    await navigator.clipboard.writeText($("markdownBox").value).catch(() => {});
    showToast("Summary copied!");
  });
  $("btnExportJson").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `nk_guild_${state.t || "snapshot"}.json`;
    a.click();
  });

  // How To tab command copy buttons & internal jump link
  document.querySelectorAll(".copy-cmd").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const target = $(btn.dataset.copy);
      if (!target) return;
      try {
        await navigator.clipboard.writeText(target.textContent.trim());
        showToast("Command copied to clipboard!");
      } catch (_) {
        showToast("Select and press Ctrl+C to copy");
      }
    });
  });
  $("linkGoShare")?.addEventListener("click", (e) => {
    e.preventDefault();
    switchTab("share");
  });
  $("linkGoHowTo")?.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    switchTab("howto");
  });

  window.addEventListener("hashchange", async () => {
    if (location.hash && location.hash.startsWith("#v1.")) {
      try {
        state = await GuildCodec.decodeShareHash(location.hash);
        readOnly = true;
        localInventory = null;
        renderAll();
      } catch (_) {}
    }
  });

  renderAll();
})();
