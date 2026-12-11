(function () {
  'use strict';
  const SERVER = 'http://127.0.0.1:8765';
  const EVERY_MS = 2000;
  const W = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
  // เปิดผ่านปุ่ม 🌐 Chrome จอ N: โปรแกรมเปิดหน้า 127.0.0.1:8765/go?n=N ก่อน → จำเลขจอไว้ในโปรไฟล์นั้น (Tampermonkey) แล้วค่อยเข้าเกม
  if (/^http:\/\/(127\.0\.0\.1|localhost):\d+\/go/.test(String(W.location.href))) {
    const n = +new URLSearchParams(W.location.search).get('n') || 0;
    if (n > 0 && n <= 12 && typeof GM_setValue === 'function') GM_setValue('ncdash_scr', n);
    return;
  }
  if (W.__ncdashRun) { console.log('[ncdash] ตัวส่งทำงานอยู่แล้วในหน้านี้ (มีสคริปต์ซ้ำ เช่น Tampermonkey + extension) → ข้าม'); return; }
  W.__ncdashRun = 1;
  if (!W.__ncScreen) { try { const v = typeof GM_getValue === 'function' ? +GM_getValue('ncdash_scr', 0) || 0 : 0; if (v > 0 && v <= 12) W.__ncScreen = v; } catch (e) { /* ignore */ } }

  // id ประจำแท็บนี้ (แต่ละแท็บ/หน้าต่างได้ id ไม่ซ้ำ แม้อยู่โปรไฟล์เดียวกัน; รีเฟรชแล้ว id เดิม)
  let id = '';
  try { id = sessionStorage.getItem('ncdash_id2') || ''; } catch (e) { /* ignore */ }
  if (!id) {
    id = 'b' + Math.random().toString(36).slice(2, 10);
    try { sessionStorage.setItem('ncdash_id2', id); } catch (e) { /* ignore */ }
  }

  const ROWC = new WeakMap();
  function read() {
    const g = W.__nc && W.__nc.game, p = g && g.player, NC = W.NC;
    if (!p || !NC || !NC.GEAR || !p.name || p.name === '…') return null;
    const nameOf = (k) => (NC.ITEMS && NC.ITEMS[k] && NC.ITEMS[k].name) || k;
    const safe = (f, d) => { try { const v = f(); return v === undefined ? d : v; } catch (e) { return d; } };

    let worn = new Set();
    worn = safe(() => new Set(Array.from(NC.GEAR.wornUids(p) || [])), worn);

    const RAR = { common: 0, rare: 1, epic: 2, legend: 3 };
    const gear = safe(() => NC.GEAR.bag(p).map((c) => {
      const it = (NC.ITEMS && NC.ITEMS[c.id]) || {};
      // ข้อความออปชันไม่เปลี่ยนจนกว่าจะสุ่มใหม่ (ได้ array ใหม่) → จำไว้ ไม่ต้องสร้างใหม่ทุก 2 วิ
      const rk = Array.isArray(c.rows) ? c.rows : null, sig = rk ? rk.map((r) => r && r.k + ':' + r.v + ':' + r.tier).join('|') : '', hit = rk && ROWC.get(rk);
      const rows = hit && hit.sig === sig ? hit.rows : (c.rows || []).map((r) => ({ t: r.tier | 0, text: safe(() => NC.rowText(r), r.k + ' ' + r.v) }));
      if (rk && !(hit && hit.sig === sig)) ROWC.set(rk, { sig, rows });
      return {
        u: c.u, id: c.id, name: nameOf(c.id), ref: c.ref | 0, worn: worn.has(c.u), slot: it.slot || '',
        rar: it.rarity in RAR ? RAR[it.rarity] : -1,                       // 0 ธรรมดา 1 หายาก 2 มหากาพย์ 3 ตำนาน (-1 อื่น ๆ/แฟชั่น)
        grade: safe(() => NC.Grade.of(c), 0),                                // เกรดขัด 0..5
        locked: safe(() => !!(NC.GEAR.kept(c) || NC.GEAR.noSale(c)), false), // ล็อก/ห้ามขาย
        best: rows.reduce((m, r) => Math.max(m, r.t), 0), rows,
        sc: typeof c.sc === 'number' ? c.sc | 0 : -1,                        // คะแนนชิ้น 0..100 (-1 ไม่มี)
        luck: safe(() => ({ low: 0, mid: 1, top: 2 })[NC.ItemRoll.luck(it, c).key] ?? -1, -1),   // โชค 0 บ๊วย 1 กลาง 2 ท็อป
      };
    }), []);

    const mats = Object.keys(p.mats || {}).filter((k) => p.mats[k] > 0)
      .map((k) => ({ name: nameOf(k), n: p.mats[k] })).sort((a, b) => b.n - a.n);

    const potions = {};
    for (const k of Object.keys(p)) if (/^(sp)?potions/i.test(k) && typeof p[k] === 'number') potions[k] = p[k];

    const equip = {};
    for (const [s, k] of Object.entries(p.equip || {})) if (k) equip[s] = nameOf(k);

    const j = NC.JOBS && NC.JOBS[p.job];
    return {
      warps: safe(warpList, null),
      name: p.name, lv: p.lv | 0, xp: p.xp || 0, xpNeed: safe(() => NC.xpNext(p.lv), 0), lvMax: NC.LV_MAX || 99,
      job: p.job, jobName: (j && j.name) || p.job, jobLv: p.jobLv | 0, jobXp: p.jobXp || 0,
      jobXpNeed: safe(() => NC.jobXpNeed.run(NC, [p.jobLv, p.job]), 0), jobMax: safe(() => NC.jobMax(p), 0),
      dead: (p.dead || 0) > 0, party: partyInfo(NC), job: job ? job.kind : '', auto: safe(() => !!NC.Auto.on, false), screen: +W.__ncScreen || 0, weight: safe(() => W.NC.Weight.of(p).pct, 0), wt: safe(() => { const o = W.NC.Weight.of(p); return { w: o.w, cap: o.cap, pct: o.pct }; }, null), spot: loadSpot(), loop: loopOn, alert: lastAlert, peer: safe(() => String(NC.Net.me() || ''), ''), squad: squadSt, logs: LOGQ.slice(-25), stats: statsOut(), ch: safe(() => NC.OnlineChannels.current(), ''), hop: hopSt, hopTo: job && job.kind === 'hop' ? job.to : '',
      pot: { potions: p.potions | 0, potionsM: p.potionsM | 0, potionsL: p.potionsL | 0, spPotions: p.spPotions | 0, spPotionsM: p.spPotionsM | 0, spPotionsL: p.spPotionsL | 0 },
      store: safe(() => ({ n: NC.GEAR.store(p).length, cap: NC.GEAR.storeCap(p) }), null),
      coco: safe(() => NC.GemShop.cocoLeftMs() > 0, false), hp: Math.round(p.hp), maxHp: Math.round(p.maxHp), coins: p.coins | 0,
      potions, equip, gear, mats, bagCap: safe(() => NC.GEAR.bagCap(p), 0), map: (g && g.zoneName) || '', mapId: (g && g.mapId) || '',
    };
  }

  function partyInfo(NC) {
    try {
      const PN = NC.PartyNet; if (!PN || !PN.inParty()) return null;
      const R = PN.roster(), me = PN.me();
      const mapOf = (id) => (id && NC.MAPS && NC.MAPS[id] && NC.MAPS[id].name) || id || '';
      const info = (m) => { const r = (PN.member && PN.member(m)) || {}; return { peer: m, name: PN.nameOf(m), mapId: r.mapId || '', map: mapOf(r.mapId) }; };
      return { lead: PN.nameOf(R.lead), isLeader: PN.isLeader(),
        members: PN.members().filter((m) => m !== me).map(info) };
    } catch (e) { return null; }
  }

  // คำสั่งจาก dashboard: พาไปหาสมาชิกปาร์ตี้ (เมนูปาร์ตี้ > พาไปหา) หรือเพื่อน (เมนูเพื่อน > พาไปหา)
  // หยุดทุกอย่าง: ยกเลิกงานที่ค้างอยู่ (รอบขาย/คราฟ/กลับฟาร์ม/ตายแล้วกลับ) + การเดิน + หน้าต่างร้าน + การเดินตาม lead · ห้ามเปิด AUTO ต่อเอง
  let stopEpoch = 0, halted = false;   // halted: กดหยุดแล้ว → ระบบอัตโนมัติทั้งหมด (ตายแล้วกดกลับเมือง/กลับฟาร์ม/เดินตาม lead) พักจนกว่าจะสั่งงานใหม่
  function stopAll(why) {
    stopEpoch++; halted = true;
    const j = job; job = null; wf = null;
    try { dth.ret = null; } catch (e) { /* ignore */ }
    try { const T = W.NC && W.NC.Travel; if (T && T.stop) T.stop('ncdash'); if (T && T.on) T.on = false; } catch (e) { /* ignore */ }   // หยุดเดินจริง
    try { const A = W.NC && W.NC.Auto; if (A && A.on) A.toggle(G_()); } catch (e) { /* ignore */ }   // หยุด = ยืนเฉยๆ (ปิด AUTO ด้วย)
    try { const d = W.document, sw = d.getElementById('shopwin'), iv = d.getElementById('inv'); if (sw && !sw.hidden) G_().paused = W.NC.HUD.panel('shop', false); if (iv && !iv.hidden) G_().paused = W.NC.HUD.panel('inv', false); } catch (e) { /* ignore */ }
    logj('หยุดทั้งหมด (' + why + ')' + (j ? ': ยกเลิกงาน ' + j.kind : '') + ' · ยืนเฉยๆ'); emit('loop', 'หยุดแล้ว' + (j ? ' · ยกเลิกงาน ' + j.kind : '') + ' · ยืนเฉยๆ');
    return j;
  }
  function runCmd(c) {
    const NC = W.NC, g = W.__nc && W.__nc.game;
    // สั่งงานใหม่ (ไม่ใช่คำสั่งหยุด) → เลิกพักระบบอัตโนมัติ
    if (halted && !((c.kind === 'loop' || c.kind === 'auto') && !c.on) && c.kind !== 'savespot' && c.kind !== 'statreset') { halted = false; logj('รับคำสั่งใหม่ (' + c.kind + ') → ระบบอัตโนมัติทำงานต่อ'); }
    try {
      if (c.kind === 'party' && NC.PartyNet.members().includes(c.peer)) {
        console.log('[ncdash] dashboard สั่ง พาไปหา', NC.PartyNet.nameOf(c.peer), NC.SQParty.goTo(c.peer));
      } else if (c.kind === 'warp') {
        // วาร์ปด้วยลูกไฟนำทาง (เหมือนปุ่มในสมุดบันทึก) — เกม/เซิร์ฟเวอร์ตรวจเงิน/เงื่อนไขเอง
        const id = String(c.mapId || '');
        if (!NC.MAPS || !NC.MAPS[id]) return console.warn('[ncdash] warp: ไม่รู้จักแมพ', id);
        if (id === g.mapId) return console.log('[ncdash] warp: อยู่แมพนี้อยู่แล้ว');
        const a = NC.Econ.warp(g, id, { auto: true });
        const coins = (g.player && g.player.coins) | 0;
        const why = g.player && g.player.dead > 0 ? 'ตายอยู่' : 'เหรียญไม่พอ (มี ' + coins + ') หรือเพิ่งวาร์ปไปไม่ถึง 1.5 วิ';
        console.log('[ncdash] dashboard สั่ง วาร์ปไป', NC.MAPS[id].name || id, a ? 'ส่งคำขอแล้ว' : 'ไม่สำเร็จ: ' + why);
        if (a && c.which === 'free') { fl.pauseUntil = Date.now() + 10 * 60 * 1000; logj('เลือกแมพเอง → พักวาร์ปตาม/เดินตามหัวหน้า 10 นาที'); }
        if (a && c.which !== 'free') wf = { map: id, t0: Date.now(), last: 0, tries: 0 };   // ถึงแมพแล้วเดินไปหา lead ต่อ (วาร์ปเลือกแมพเอง = ไม่เดินตาม lead)
        if (!a && g.toast) g.toast('วาร์ปไป ' + (NC.MAPS[id].name || id) + ' ไม่ได้ · ' + why);
      } else if (c.kind === 'auto') {
        if (!c.on) { setLoop(false); stopAll('สั่งปิด AUTO'); }   // ปิด AUTO = หยุดทุกอย่าง (ไม่งั้นรอบที่ค้างจะเปิด AUTO กลับเอง)
        // ตีอัตโนมัติ (ปุ่ม AUTO ของเกม): สลับเฉพาะเมื่อสถานะไม่ตรงกับที่สั่ง
        const want = !!c.on, cur = !!(NC.Auto && NC.Auto.on);
        if (want === cur) return console.log('[ncdash] ตีอัตโนมัติ: เป็น', cur ? 'เปิด' : 'ปิด', 'อยู่แล้ว');
        if (want && g.player && g.player.dead > 0) return console.log('[ncdash] ตีอัตโนมัติ: ตายอยู่ เปิดไม่ได้');
        NC.Auto.toggle(g);
        console.log('[ncdash] ตีอัตโนมัติ →', NC.Auto.on ? 'เปิด' : 'ปิด');
      } else if (c.kind === 'camp') {   // ปุ่มกลับค่าย: หยุดทุกอย่างแล้ววาร์ปกลับแคมป์ (ไม่ได้ → เดิน)
        stopAll('กลับค่าย');
        if (g.mapId === 'camp') return logj('อยู่แคมป์แล้ว');
        const a = NC.Econ && NC.Econ.warp ? NC.Econ.warp(g, 'camp', { auto: true }) : null;
        if (a) logj('กลับค่าย: วาร์ปไปแคมป์'); else { logj('กลับค่าย: วาร์ปไม่ได้ (เหรียญไม่พอ/เพิ่งวาร์ป) → เดินแทน'); try { NC.Travel.go(g, { map: 'camp', x: NC.Shop.npc.x, y: NC.Shop.npc.y, r: 120, name: 'ncdash' }); } catch (e) { /* ignore */ } }
      } else if (c.kind === 'statreset') {
        ST = null; statTick(); logj('เริ่มนับสถิติใหม่');
      } else if (c.kind === 'savespot') {
        saveSpot();
      } else if (c.kind === 'gospot') {
        goSpot();
      } else if (c.kind === 'round') {
        startRound('dashboard สั่ง');
      } else if (c.kind === 'loop') {
        setLoop(!!c.on);
        if (!c.on) stopAll('หยุดลูป');
      } else if (c.kind === 'smart') {
        smartRound('dashboard สั่ง');
      } else if (c.kind === 'sellmats') {
        startRound('dashboard สั่ง ขายวัสดุ', true);
      } else if (c.kind === 'refill') {
        startRefill('dashboard สั่ง', c.which);
      } else if (c.kind === 'stash') {
        startStash(c);
      } else if (c.kind === 'friend' && NC.Social && NC.Social.goTo) {
        console.log('[ncdash] dashboard สั่ง พาไปหาเพื่อน', c.name, NC.Social.goTo(g, String(c.name)));
      }
    } catch (e) { console.warn('[ncdash] cmd error', e); }
  }

  function post(path, obj, cb) {
    const body = JSON.stringify(obj);
    if (typeof GM_xmlhttpRequest === 'function') {
      GM_xmlhttpRequest({ method: 'POST', url: SERVER + path, data: body, headers: { 'Content-Type': 'application/json' },
        onload: (r) => { if (cb) { try { cb(JSON.parse(r.responseText)); } catch (e) { /* ignore */ } } } });
    } else {
      fetch(SERVER + path, { method: 'POST', body, headers: { 'Content-Type': 'application/json' } })
        .then((r) => r.json()).then((j) => { if (cb) cb(j); }).catch(() => {});
    }
  }


  // ---------- งานอัตโนมัติ: คราฟยา / เก็บของเข้าคลัง (เรียกฟังก์ชันของเกมเอง เหมือนกดเมนู) ----------
  let cfg = {};                       // ค่าตั้งค่าจาก dashboard (ได้มากับการส่งข้อมูลทุกรอบ)
  let job = null;                     // { kind, t0 }  ทำทีละงาน
  let refillPauseUntil = 0;           // วัสดุ/เหรียญไม่พอคราฟ → ไม่ไปคราฟยาอัตโนมัติจนถึงเวลานี้
  let wf = null;                      // รอเดินไปหา lead หลังวาร์ป
  const JOB_TIMEOUT_MS = 4 * 60 * 1000;
  const LOGQ = [];   // บันทึกล่าสุดของตัวส่ง (ส่งให้ dashboard/MCP อ่านย้อนหลังได้)
  const logj = (...a) => { console.log('[ncdash]', ...a); try { LOGQ.push(new Date().toLocaleTimeString('th-TH') + ' ' + a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')); if (LOGQ.length > 40) LOGQ.shift(); } catch (e) { /* ignore */ } };
  const G_ = () => W.__nc && W.__nc.game;
  const endJob = (msg) => {
    if (msg) logj(msg);
    const j = job; job = null;
    if (msg && j && j.kind === 'refill') emit('potion', msg);   // คราฟยาเสร็จ/ไม่สำเร็จ → แจ้งเตือน
    if (j && j.kind === 'refill' && j.parent && j.after) { job = j.parent; return j.after(); }   // คราฟยาในรอบขายของ → ไปขั้นถัดไป
    // คราฟยาจบ (สำเร็จหรือไม่สำเร็จ) → กลับจุดที่ฟาร์มอยู่และเปิด AUTO ต่อเหมือนเดิม
    if (j && j.kind === 'refill' && j.ret && j.ret.spot) {
      job = { kind: 'death', t0: Date.now(), timeout: 5 * 60 * 1000 };
      logj('คราฟยาจบ → กลับไปฟาร์มต่อ');
      roundBack({ resume: true, autoOn: true }, j.ret.spot, j.ret.wasAuto);
    }
  };

  function walk(g, map, x, y, r, done) {
    const NC = W.NC;
    if (!NC.Travel || !NC.Travel.go) return false;
    const j0 = job;   // งานถูกหยุด/เปลี่ยนระหว่างเดิน → ไม่ทำขั้นถัดไป
    return !!NC.Travel.go(g, { map, x, y, r, name: 'ncdash', done: () => setTimeout(() => { if (job === j0) done(); }, 400) });
  }
  // วาร์ปไปแคมป์ก่อน (ลูกไฟนำทาง) แล้วค่อยเดินในแมพ; วาร์ปไม่ได้ (เหรียญไม่พอ ฯลฯ) → เดินแทน
  function goCamp(g, next) {
    const NC = W.NC;
    if (g.mapId === 'camp') return next();
    logj('วาร์ปไปแคมป์…');
    const j0 = job;
    warpTo('camp', (ok) => {
      if (job !== j0) return;
      if (!ok) { logj('วาร์ปไปแคมป์ไม่ได้ → เดินแทน'); return next(); }
      logj('ถึงแคมป์แล้ว'); setTimeout(() => { if (job === j0) next(); }, 1500);
    });
  }

  // ปิดหน้าต่างที่เปิดค้าง (ร้าน/คลัง/คราฟ/กระเป๋า ฯลฯ) ก่อนกลับไปฟาร์ม
  function closeAllWin(why) {
    const NC = W.NC, g = G_(), doc = W.document; let n = 0;
    try { for (const el of doc.querySelectorAll('#sq .win[data-sq]')) { if (!el.hidden && el.getClientRects().length) { try { if (NC.SQ.close(el.dataset.sq)) n++; } catch (e) { /* ignore */ } } } } catch (e) { /* ignore */ }
    try { if (NC.CraftGo && NC.CraftGo.isOpen && NC.CraftGo.isOpen()) { NC.CraftGo.close(); n++; } } catch (e) { /* ignore */ }
    for (const k of ['shop', 'inv', 'journal']) { try { const el = doc.getElementById(k === 'shop' ? 'shopwin' : k); if (el && !el.hidden && NC.HUD && NC.HUD.panel) { NC.HUD.panel(k, false); n++; } } catch (e) { /* ignore */ } }
    try { if (g) g.paused = false; } catch (e) { /* ignore */ }
    if (n) logj('ปิดหน้าต่างที่เปิดค้าง ' + n + ' อัน' + (why ? ' (' + why + ')' : ''));
  }
  // วาร์ปแบบลองซ้ำ: เกมไม่ให้วาร์ปถ้าเพิ่งวาร์ป <1.5 วิ / ยังนับว่าตายอยู่ / เซิร์ฟเวอร์ไม่ตอบ → ลองใหม่ทุก 3 วิ (สูงสุด 5 ครั้ง) และรอแมพเปลี่ยนจริง
  //  ลองครบแล้วยังไม่ได้ → ok=false (ให้ผู้เรียกเดินแทน) · เหรียญไม่พอ → บอกเหตุผลแล้วเดินเลย
  function warpTo(map, cb) {
    const j0 = job; let tries = 0;
    const attempt = () => {
      if (job !== j0) return;
      const NC = W.NC, g = G_(), p = g && g.player;
      if (!g || !p) return setTimeout(attempt, 1000);
      if (g.mapId === map) return cb(true);
      let cost = null; try { const T = NC.OnlineWorld.snap.self.travel; cost = T && T.costs ? T.costs[map] : null; } catch (e) { /* ignore */ }
      if (cost != null && (p.coins | 0) < cost) { logj('วาร์ปไป ' + map + ' ไม่ได้: เหรียญไม่พอ (ต้องใช้ ' + cost + ')'); return cb(false); }
      tries++;
      const a = p.dead > 0 ? null : (NC.Econ && NC.Econ.warp ? NC.Econ.warp(g, map, { auto: true }) : null);
      if (!a) { if (tries >= 5) { logj('วาร์ปไป ' + map + ' ไม่สำเร็จ ' + tries + ' ครั้ง'); return cb(false); } return setTimeout(attempt, 3000); }
      const t0 = Date.now();
      const iv = setInterval(() => {
        if (job !== j0) return clearInterval(iv);
        const gg = G_();
        if (gg && gg.mapId === map) { clearInterval(iv); return cb(true); }
        if (Date.now() - t0 > 15000) { clearInterval(iv); if (tries >= 3) { logj('วาร์ปแล้วแมพไม่เปลี่ยน ' + tries + ' ครั้ง'); return cb(false); } logj('วาร์ปแล้วแมพไม่เปลี่ยน ลองใหม่'); attempt(); }
      }, 500);
    };
    attempt();
  }
  function followLead() {
    try {
      const NC = W.NC, PN = NC.PartyNet, R = PN.roster();
      if (cfg.returnToLead !== false && PN.inParty() && R && R.lead && !PN.isLeader()) {
        logj('กลับไปหา lead:', PN.nameOf(R.lead), NC.SQParty.goTo(R.lead));
      }
    } catch (e) { /* ignore */ }
  }

  // --- คราฟยาแดง/ยาฟ้า ---
  // ยาแดง/ยาฟ้าแยกกัน: เปิด/ปิด และเป้าหมายต่อสี
  // คราฟสีนี้ไหม: ตั้งแยกรายตัวละครได้ (potion.chars[ชื่อ].red/blue = true/false) ไม่ได้ตั้ง → ใช้ค่าหลัก redOn/blueOn
  function potOn(P, color) {
    const g = G_(), nm = g && g.player && g.player.name, C = (P.chars || {})[nm];
    if (C && typeof C[color] === 'boolean') return C[color];
    return P[color + 'On'] !== false;
  }
  function brewItems(P, which) {
    const wh = which || 'both', items = [];
    if ((wh === 'both' || wh === 'red') && potOn(P, 'red') && P.red) items.push({ id: P.red, target: +P.redTarget || +P.target || 100 });
    if ((wh === 'both' || wh === 'blue') && potOn(P, 'blue') && P.blue) items.push({ id: P.blue, target: +P.blueTarget || +P.target || 100 });
    return items;
  }
  function startRefill(why, which) {
    const NC = W.NC, g = G_(), p = g && g.player;
    if (job) { logj('ยังมีงานค้างอยู่:', job.kind); return false; }
    if (!p || p.dead > 0 || !NC || !NC.Brew || !NC.Cook || !NC.Shop) { logj('ยังเริ่มคราฟไม่ได้: ตัวละครหรือระบบคราฟยังไม่พร้อม'); return false; }
    const P = cfg.potion || {};
    const at = P.place === 'coco' ? { n: 'ลุงโกโก้', x: NC.Shop.npc.x, y: NC.Shop.npc.y + 90 } : { n: 'ป้าหมีหม้อดำ', x: NC.Cook.npc.x, y: NC.Cook.npc.y };
    const wasAuto = !!(NC.Auto && NC.Auto.on);
    const spot = loadSpot() || { map: g.mapId, x: Math.round(p.x), y: Math.round(p.y) };
    job = { kind: 'refill', t0: Date.now(), which: which || 'both', ret: { spot, wasAuto } };
    if (wasAuto) { try { NC.Auto.toggle(g); } catch (e) { /* ignore */ } }
    logj('(' + why + ') ไปคราฟยาที่', at.n);
    emit('potion', 'ยาใกล้หมด/สั่งคราฟ: ' + why + ' → กำลังไปคราฟยา');
    goCamp(g, () => { if (!job) return; if (!walk(G_(), 'camp', at.x, at.y, 150, doBrew)) endJob('เดินไปไม่ได้ตอนนี้'); });
    // กันค้าง "กำลังคราฟยา" ทั้งที่ยังอยู่แมพฟาร์ม: 2 นาทียังไม่ถึงแคมป์ → ยกเลิกแล้วกลับไปฟาร์มต่อ
    const jr = job;
    setTimeout(() => { if (job === jr && !jr.brewScheduled && (G_() || {}).mapId !== 'camp') { try { W.NC.Travel.stop('ncdash'); } catch (e) { /* ignore */ } endJob('ไปแคมป์เพื่อคราฟยาไม่สำเร็จใน 2 นาที (ยกเลิก)'); } }, 120000);
    return true;
  }
  function brewPageVisible() {
    const NC = W.NC, C = NC && NC.CraftGo, SQ = NC && NC.SQ;
    const visible = (el) => !!el && el.getClientRects().length > 0 && W.getComputedStyle(el).visibility !== 'hidden';
    if (SQ && SQ.craftNow && SQ.craftNow() === 'brew') {
      return visible(W.document.querySelector('[data-sq="craft"] [data-f="page"]'));
    }
    return !!(C && C.isOpen && C.isOpen() && C.at && C.at() === 'brew' &&
      visible(W.document.querySelector('#cg-page [data-brew]')));
  }
  // ติดการต่อสู้ (เกมห้ามคราฟจนกว่าจะไม่ตี/ไม่โดนตี 8 วิ: NC.CraftGo.state → code 'fight') → รอจนพร้อม แล้วรอเผื่ออีก 5 วิ ค่อยทำต่อ
  function craftQuiet(j0, done, fail) {
    const t0 = Date.now(); let said = 0, okAt = 0;
    const tick = () => {
      if (job !== j0) return;
      const C = W.NC && W.NC.CraftGo, g = G_();
      let s = null; try { s = C && C.state ? C.state(g) : { ok: true }; } catch (e) { s = { ok: true }; }
      if (s && s.code === 'fight') {
        okAt = 0;
        if (Date.now() - t0 > 90000) return fail('ติดการต่อสู้นานเกิน 90 วิ (มีมอนตีอยู่?) ยกเลิกการคราฟ');
        if (Date.now() - said > 5000) { said = Date.now(); logj('ติดการต่อสู้ รออีก', s.left || '?', 'วิ ก่อนคราฟ'); }
      } else {
        if (!okAt) okAt = Date.now();
        if (Date.now() - okAt >= 5000) return done();   // เกมบอกพร้อมแล้ว รอเผื่ออีก 5 วิ (เซิร์ฟเวอร์ยังนับว่าต่อสู้อยู่ได้)
      }
      setTimeout(tick, 500);
    };
    tick();
  }
  function doBrew() {
    if (!job || job.kind !== 'refill') return;
    const pendingJob = job;
    if (pendingJob.brewScheduled) return;
    pendingJob.brewScheduled = true;
    craftQuiet(pendingJob, () => doBrew2(pendingJob), (m) => endJob(m));
  }
  function doBrew2(pendingJob) {
    if (job !== pendingJob) return;
    const C = W.NC && W.NC.CraftGo;
    try {
      if (!C || typeof C.open !== 'function' || C.open('brew') === false) {
        return endJob('เปิดหน้า Brew ไม่สำเร็จ (ยกเลิก)');
      }
    } catch (e) { return endJob('เปิดหน้า Brew ไม่สำเร็จ: ' + e.message); }
    const requestedAt = Date.now();
    let openedAt = null;
    const waitForBrew = () => {
      if (job !== pendingJob) return;
      const g = G_();
      if (!g || !g.player || g.player.dead > 0) return endJob('ตัวละครไม่พร้อมคราฟยา (ยกเลิก)');
      if (!brewPageVisible()) {
        if (openedAt !== null) return endJob('ปิดหรือเปลี่ยนหน้า Brew ระหว่างรอ (ยกเลิก)');
        if (Date.now() - requestedAt >= 15000) return endJob('ไม่พบหน้า Brew ที่เปิดอยู่ (ยกเลิก)');
      } else {
        if (openedAt === null) {
          openedAt = Date.now();
          logj('หน้า Brew เปิดแล้ว รอ 10 วินาทีก่อนคราฟ');
        }
        if (Date.now() - openedAt >= 10000) return brewNow();
      }
      setTimeout(waitForBrew, 250);
    };
    // Check on the next turn so the opened page has time to render.
    setTimeout(waitForBrew, 0);
  }
  function brewNow() {
    const pendingJob = job;
    if (!pendingJob || pendingJob.kind !== 'refill') return;
    const P = cfg.potion || {}, items = brewItems(P, pendingJob.which);
    let index = 0, remaining = null, made = 0, short = false;
    const why = [];   // เหตุผลที่คราฟไม่ได้ (ไว้แจ้งเตือน Discord/มือถือ)
    const nextBrew = () => {
      if (job !== pendingJob) return;
      const NC = W.NC, g = G_(), p = g && g.player;
      if (!p || p.dead > 0) return endJob('ตัวละครไม่พร้อมคราฟยา (ยกเลิก)');
      if (!brewPageVisible()) return endJob('ปิดหรือเปลี่ยนหน้า Brew (ยกเลิก)');
      try { const st = NC.CraftGo && NC.CraftGo.state && NC.CraftGo.state(g); if (st && st.code === 'fight') return craftQuiet(pendingJob, nextBrew, (m) => endJob(m)); } catch (e) { /* ignore */ }
      try {
        while (index < items.length) {
          const id = items[index].id, target = items[index].target, R = NC.Brew.RECIPES.find((r) => r.id === id);
          if (!R) { logj('ไม่พบสูตรยาที่ตั้งค่า:', id); index++; remaining = null; continue; }
          const per = NC.Brew.batchOf ? NC.Brew.batchOf(R) : 10;
          const needed = Math.ceil(Math.max(0, target - (p[R.q.key] | 0)) / per);
          // Bound the number of requests even if the server updates inventory late.
          remaining = remaining === null ? needed : Math.min(remaining, needed);
          // Up to 100 potions per request; keep the last request within the target.
          let batches = Math.min(remaining, Math.max(1, Math.floor(100 / per)));
          let plan = batches > 0 && NC.Brew.plan(p, id, batches);
          while (batches > 1 && (!plan || !plan.ok)) {
            batches--;
            plan = NC.Brew.plan(p, id, batches);
          }
          if (!plan || !plan.ok) {
            logj('ข้าม', R.q.name, 'มี', p[R.q.key] | 0, 'เป้า', target, needed <= 0 ? '(ครบเป้าแล้ว)' : '(วัสดุ/เหรียญไม่พอ)', plan || 'ไม่มีแผนคราฟ');
            if (needed > 0) {
              short = true;
              // บอกให้ชัดว่าขาดเหรียญหรือวัสดุ: ดูจากแผนคราฟ 1 ชุด (coins = เหรียญที่ต้องใช้, short = วัสดุที่ขาด)
              let one = null; try { one = NC.Brew.plan(p, id, 1); } catch (e) { /* ignore */ }
              const have = p.coins | 0, cost = one && +one.coins || 0, miss = one && +one.short || 0, bits = [];
              if (cost > have) bits.push('เหรียญไม่พอ (ต้องใช้ ' + cost + ' มี ' + have + ')');
              if (miss > 0) bits.push('วัสดุไม่พอ (ขาด ' + miss + ' ชิ้น)');
              why.push(R.q.name + ': ' + (bits.join(', ') || 'วัสดุ/เหรียญไม่พอ'));
            }
            index++; remaining = null; continue;
          }
          const online = NC.Online && NC.Online.enabled, world = NC.OnlineWorld;
          if (online && (!world || !world.ready)) return endJob('ยังไม่เชื่อมต่อเซิร์ฟเวอร์เกม กรุณารอแล้วสั่งคราฟใหม่');
          const before = p[R.q.key] | 0, sentAt = Date.now();
          let serverError = '', confirmed = false, seq = 0;
          const events = world && world.eventHooks;
          const onResult = (ev) => {
            if (!seq || !ev || ev.seq !== seq) return;
            if (ev.type === 'error') serverError = ev.message || 'ไม่ระบุเหตุผล';
            if (ev.type === 'character' && ev.action === 'brew') confirmed = true;
          };
          const detach = () => { if (Array.isArray(events)) { const i = events.indexOf(onResult); if (i >= 0) events.splice(i, 1); } };
          if (Array.isArray(events)) events.push(onResult);
          const action = { action: 'brew', itemId: id, count: batches, items: (plan.take || []).map((t) => t[0]).slice(0, 256) };
          const previousSeq = world && world.commandSeq ? world.commandSeq(action) : 0;
          let result;
          try {
            result = NC.Brew.brew(g, id, batches);
            seq = world && world.commandSeq ? world.commandSeq(action) : 0;
          } catch (e) { detach(); throw e; }
          if (online && world.commandSeq && (!seq || seq === previousSeq)) {
            detach();
            return endJob('เกมไม่ได้ส่งคำสั่งคราฟใหม่ อาจกำลังรอผลคำสั่งก่อนหน้า · ตรวจข้อความแจ้งเตือนของเกม');
          }
          // Online Brew returns false even after sending: confirm inventory instead.
          if (result === false && !(NC.Online && NC.Online.enabled) && !NC.Brew._online) {
            detach();
            return endJob('คราฟยาไม่สำเร็จ (หยุดงาน)');
          }
          logj('รอยืนยันการคราฟ', R.q.name, 'x' + batches * per);
          const waitForResult = () => {
            if (job !== pendingJob) { detach(); return; }
            if (serverError) { detach(); return endJob('เซิร์ฟเวอร์ปฏิเสธการคราฟ: ' + serverError); }
            const current = G_(), player = current && current.player;
            if (!player || player.dead > 0) { detach(); return endJob('ตัวละครไม่พร้อมคราฟยา (ยกเลิก)'); }
            if (!brewPageVisible()) { detach(); return endJob('ปิดหรือเปลี่ยนหน้า Brew (ยกเลิก)'); }
            if ((player[R.q.key] | 0) >= before + batches * per || (confirmed && Date.now() - sentAt >= 1500)) {
              detach();
              logj('ยืนยันคราฟสำเร็จ', R.q.name, 'x' + batches * per);
              made++;
              remaining -= batches;
              if (remaining <= 0) { index++; remaining = null; }
              // Let the game's pending-result handler finish before the next request.
              setTimeout(nextBrew, 1000);
              return;
            }
            if (Date.now() - sentAt >= 15000) {
              detach();
              return endJob('ยังยืนยันผลคราฟไม่ได้ภายใน 15 วินาที หยุดเพื่อไม่ส่งซ้ำ · ตรวจข้อความแจ้งเตือนของเกม');
            }
            setTimeout(waitForResult, 250);
          };
          waitForResult();
          return;
        }
        if (!(job && (job.parent || (job.ret && job.ret.spot)))) followLead();
        // คราฟไม่ได้สักขวดเพราะวัสดุ/เหรียญไม่พอ → กลับไปฟาร์ม และพักการเช็กยา 30 นาที (กันวิ่งไปแคมป์ซ้ำทุก 5 นาที)
        if (!made && short) { refillPauseUntil = Date.now() + 30 * 60 * 1000; return endJob('⚠️ คราฟยาไม่ได้ · ' + (why.join(' · ') || 'วัสดุ/เหรียญไม่พอ') + (pendingJob.parent ? ' → ไปขายของต่อ' : ' → กลับไปฟาร์มต่อ') + ' (พักเช็กยา 30 นาที)'); }
        endJob('คราฟยาเสร็จ');
      } catch (e) { endJob('คราฟยาเกิดข้อผิดพลาด: ' + e.message); }
    };
    nextBrew();
  }
  // ยาที่ต่ำกว่าขั้นต่ำที่ตั้งไว้ (แดง/ฟ้า แยกกัน)
  function lowPotions() {
    const P = cfg.potion || {}, g = G_(), p = g && g.player;
    if (!p) return { lr: [], lb: [] };
    const lowOf = (keys) => keys.filter((k) => +(P.min || {})[k] > 0 && (p[k] | 0) < +P.min[k]);
    return { lr: potOn(P, 'red') ? lowOf(['potions', 'potionsM', 'potionsL']) : [], lb: potOn(P, 'blue') ? lowOf(['spPotions', 'spPotionsM', 'spPotionsL']) : [] };
  }
  // ปุ่มเดียว ตัดสินใจเอง: ของเต็ม → ทำครบ (คราฟยา→ซ่อม→เก็บ/ขาย→ขายวัสดุ→กลับฟาร์ม)
  //                       ยาหมด/ใกล้หมด (ของไม่เต็ม) → คราฟยาแล้วกลับฟาร์ม · ไม่เข้าเงื่อนไขอะไร → ทำครบ
  function smartRound(why) {
    const NC = W.NC, g = G_(), p = g && g.player;
    if (!p || p.dead > 0) return logj('ตอนนี้ทำไม่ได้ (ตายอยู่/ยังไม่พร้อม)');
    const R = cfg.round || {};
    let pct = 0; try { pct = NC.Weight.of(p).pct; } catch (e) { /* ignore */ }
    const full = pct >= (+R.at || 90) || !!findWeightDialog();
    const { lr, lb } = lowPotions();
    if (!full && (lr.length || lb.length)) {
      logj('ปุ่มอัตโนมัติ: ยาใกล้หมด → คราฟแล้วกลับฟาร์ม');
      return startRefill(why + ': ยาใกล้หมด', lr.length && lb.length ? 'both' : lr.length ? 'red' : 'blue');
    }
    logj('ปุ่มอัตโนมัติ:', full ? 'ของเต็ม' : 'ทำครบทุกอย่าง', '→ รอบขายของเต็มรูปแบบ');
    startRound(why);
  }
  // ---------- โหมดวนอัตโนมัติ (ห้ามหยุด): เปิดแล้วจำไว้ แม้รีโหลดหน้า ----------
  //  ของเต็ม → คราฟยา→ซ่อม→เก็บ/ขาย→ขายวัสดุ→กลับจุดฟาร์ม · ยาใกล้หมด → คราฟยาแล้วกลับจุดฟาร์ม
  //  ว่างอยู่แล้วไม่ได้ฟาร์ม (อยู่แคมป์/AUTO ปิด) → กลับจุดฟาร์มและเปิด AUTO ต่อ · ขั้นไหนพลาดก็ข้ามไปและวนใหม่รอบหน้า
  const loopKey = () => 'ncdash_loop_' + (+W.__ncScreen || 0);
  let loopOn = false; try { loopOn = W.localStorage.getItem(loopKey()) === '1'; } catch (e) { /* ignore */ }
  const loopT = { round: 0, refill: 0, idle: 0 };
  function setLoop(on) {
    loopOn = !!on; try { W.localStorage.setItem(loopKey(), loopOn ? '1' : '0'); } catch (e) { /* ignore */ }
    loopT.round = loopT.refill = loopT.idle = 0;
    emit('loop', 'วนอัตโนมัติ ' + (loopOn ? 'เปิด' : 'ปิด'));
  }
  function loopTick() {
    if (!loopOn || job || halted) return;
    const NC = W.NC, g = G_(), p = g && g.player;
    if (!p || p.dead > 0 || !NC || !NC.Weight || !NC.Auto) return;
    if (NC.Online && NC.Online.enabled && !(NC.OnlineWorld && NC.OnlineWorld.ready)) return;   // ยังไม่ได้เข้าเกม
    const R = cfg.round || {}, now = Date.now();
    let pct = 0; try { pct = NC.Weight.of(p).pct; } catch (e) { /* ignore */ }
    const dlg = findWeightDialog();
    if ((pct >= (+R.at || 90) || dlg) && now - loopT.round > 60000) {
      loopT.round = now; if (dlg && dlg.later) dlg.later.click();
      logj('วน: ของเต็ม'); return startRound('วน: ของเต็ม');
    }
    const { lr, lb } = lowPotions();
    if ((lr.length || lb.length) && now - loopT.refill > 5 * 60 * 1000 && now >= refillPauseUntil) {
      loopT.refill = now; logj('วน: ยาใกล้หมด');
      return startRefill('วน: ยาใกล้หมด', lr.length && lb.length ? 'both' : lr.length ? 'red' : 'blue');
    }
    if (now - loopT.idle < 20000) return;
    const spot = loadSpot();
    if (spot && g.mapId === 'camp' && spot.map !== 'camp') {
      loopT.idle = now; job = { kind: 'death', t0: now, timeout: 5 * 60 * 1000 };
      logj('วน: อยู่แคมป์ → กลับจุดฟาร์ม'); return roundBack({ resume: true, autoOn: true }, spot, true);
    }
    if (!NC.Auto.on && g.mapId !== 'camp') { loopT.idle = now; try { NC.Auto.toggle(g); logj('วน: เปิด AUTO ต่อ'); } catch (e) { /* ignore */ } }
  }
  setInterval(loopTick, 5000);
  let lastRefillCheck = 0;
  function autoRefill() {
    if (halted) return;
    const P = cfg.potion; if (!P || !P.enabled || job) return;
    const g = G_(), p = g && g.player; if (!p || p.dead > 0) return;
    if (Date.now() - lastRefillCheck < 5 * 60 * 1000 || Date.now() < refillPauseUntil) return;   // เช็กใหม่ทุก 5 นาที กันวนซ้ำ
    const { lr, lb } = lowPotions();
    if (lr.length || lb.length) { lastRefillCheck = Date.now(); startRefill('ยาต่ำกว่าที่ตั้ง: ' + lr.concat(lb).join(','), lr.length && lb.length ? 'both' : lr.length ? 'red' : 'blue'); }
  }

  // --- เก็บเข้าคลังที่ลุงโกโก้ + ขายอาวุธที่เหลือ (ตามรายการ uid ที่ dashboard ยืนยัน) ---
  function startStash(c) {
    const NC = W.NC, g = G_(), p = g && g.player;
    if (job) return logj('กำลังทำงานอื่นอยู่:', job.kind);
    if (!p || p.dead > 0 || !NC.Shop || !NC.GEAR) return logj('ตอนนี้ทำไม่ได้ (ตายอยู่/ยังไม่พร้อม)');
    job = { kind: 'stash', t0: Date.now() };
    logj('ไปเก็บของเข้าคลังที่ลุงโกโก้: เข้าคลัง', (c.deposit || []).length, 'ขาย', (c.sell || []).length);
    goCamp(g, () => { if (!job) return; if (!walk(G_(), 'camp', NC.Shop.npc.x, NC.Shop.npc.y + 90, 120, () => doStash(c))) endJob('เดินไปไม่ได้ตอนนี้'); });
  }
  function doStash(c) {
    if (!job || (job.kind !== 'stash' && job.kind !== 'round')) return;
    const pending = job;
    const NC = W.NC, g = G_(), p = g.player, G = NC.GEAR, OW = NC.OnlineWorld;
    const online = !!(NC.Online && NC.Online.enabled);
    const abort = (m) => { logj(m); if (pending.after) return pending.after(); endJob(); };
    if (!NC.Shop.canTrade(g)) return abort('ลุงโกโก้ไม่อยู่หรือยังอยู่ไกลเกินไป — ไม่ได้เก็บ/ขายอะไร');
    if (online && !(OW && OW.ready && OW.send)) return abort('ยังไม่เชื่อมต่อเซิร์ฟเวอร์เกม — ไม่ได้เก็บ/ขายอะไร');
    const inBag = () => new Set(G.bag(G_().player).map((x) => x.u));
    const bag0 = new Map(G.bag(p).map((x) => [x.u, x]));
    const dep = (c.deposit || []).filter((u) => bag0.has(u));
    const wantSell = (c.sell || []).slice();
    const room = () => G.storeCap(G_().player) - G.store(G_().player).length;
    let i = 0, sent = 0, why = '';
    const sendNext = () => {
      if (job !== pending) return;
      if (i >= dep.length) return setTimeout(afterDeposit, online ? 2500 : 0);
      const u = dep[i++];
      if (online) {   // ออนไลน์: เซิร์ฟเวอร์เป็นคนเก็บ ต้องส่งคำสั่งแบบเดียวกับปุ่มฝากของเกม (G.deposit แก้แค่ในเครื่อง)
        if (room() - sent <= 0) { why = 'คลังเต็ม'; i = dep.length; return sendNext(); }
        if (G.wornUids(G_().player).has(u)) return sendNext();
        OW.send({ action: 'store', kind: 'put', copyId: u }); sent++;
        return setTimeout(sendNext, 350);
      }
      const r = G.deposit(G_(), u);
      if (r === null) sent++; else if (r === 'storeFull') { why = 'คลังเต็ม'; i = dep.length; } else if (r === 'far') { why = 'อยู่ไกลร้าน'; i = dep.length; }
      sendNext();
    };
    const afterDeposit = () => {
      if (job !== pending) return;
      const nowBag = inBag();
      const stored = dep.filter((u) => !nowBag.has(u));
      logj('เก็บเข้าคลัง สั่ง', dep.length, 'ได้จริง', stored.length, why ? '(' + why + ')' : '');
      if (why === 'คลังเต็ม' || !wantSell.length) return finish(stored.length, 0, 0);
      const worn = G.wornUids(G_().player), done = new Set(stored);
      const uids = wantSell.filter((u) => {      // ตรวจซ้ำก่อนขาย: อาวุธ ไม่ได้ใส่ ไม่ล็อก ไม่ตีบวก ไม่ได้เพิ่งเก็บ
        const it = bag0.get(u), item = it && NC.ITEMS[it.id];
        return nowBag.has(u) && it && !done.has(u) && item && item.slot === 'weapon' && !(it.ref > 0) && !worn.has(u) && !G.noSale(it) && !G.kept(it);
      });
      if (!uids.length) return finish(stored.length, 0, 0);
      const coins0 = G_().player.coins || 0;
      const r = G.sellMany(G_(), uids);
      logj('ส่งขาย', uids.length, 'ชิ้น · ผลจากเกม:', JSON.stringify(r));
      setTimeout(() => {
        const left = inBag(), gone = uids.filter((u) => !left.has(u)).length;
        finish(stored.length, gone, (G_().player.coins || 0) - coins0);
      }, online ? 3000 : 0);
    };
    const finish = (stored, sold, got) => {
      if (job !== pending) return;
      logj('สรุปจริง: เก็บเข้าคลัง', stored, 'ชิ้น · ขาย', sold, 'ชิ้น เหรียญเปลี่ยน', got);
      if (G_().toast) G_().toast('Dashboard: เก็บเข้าคลัง ' + stored + ' · ขาย ' + sold + ' ชิ้น');
      if (pending.after) return pending.after();
      // กดเก็บ/ขายของเอง → ขายวัสดุทั้งหมดต่อด้วย (ถ้าไม่ได้ปิดในตั้งค่า) ตอนยังยืนอยู่ที่ลุงโกโก้
      if (job.kind === 'stash' && (cfg.round || {}).sellMats !== false) { logj('ขายวัสดุต่อจากเก็บ/ขายของ'); return sellMaterials(() => { if (job !== pending) return; followLead(); endJob(); }); }
      followLead();
      endJob();
    };
    sendNext();
  }
  // ---------- แจ้งเตือน / จุดฟาร์ม / รอบกลับไปขายของ (น้ำหนักถึงเกณฑ์) ----------
  const EVQ = [];                       // เหตุการณ์ที่รอส่งให้เซิร์ฟเวอร์ (แล้วเซิร์ฟเวอร์ส่งต่อมือถือถ้าตั้งไว้)
  let lastAlert = null;                 // { k, t, ts } แสดงเป็นป้ายบนการ์ด
  function emit(k, t, toast) {
    lastAlert = { k, t, ts: Date.now() };
    EVQ.push({ k, t, ts: Date.now() });
    if (EVQ.length > 20) EVQ.shift();
    logj('แจ้งเตือน:', t);
    const g = G_(); if (toast && g && g.toast) g.toast('Dashboard: ' + t);
  }
  const takeEvents = () => EVQ.splice(0, EVQ.length);
  // แมพที่วาร์ปได้ (กองไฟติดแล้ว = เคยไปถึง: NC.Econ.state.visited · ค่ายกลางป่าวาร์ปได้เสมอ) พร้อมเลเวลแมพและค่าวาร์ป
  let wlCache = null, wlT = 0;
  function warpList() {
    if (wlCache && Date.now() - wlT < 30000) return wlCache;   // กองไฟ/ค่าวาร์ปไม่ค่อยเปลี่ยน · คำนวณใหม่ทุก 30 วิ
    wlCache = warpList0(); wlT = Date.now(); return wlCache;
  }
  function warpList0() {
    const NC = W.NC, M = NC && NC.MAPS; if (!M) return null;
    const vis = (NC.Econ && NC.Econ.state && NC.Econ.state.visited) || {};
    let costs = {}; try { costs = (NC.OnlineWorld.snap.self.travel || {}).costs || {}; } catch (e) { /* ignore */ }
    const out = [];
    for (const id of Object.keys(M)) {
      if (id !== 'camp' && !vis[id]) continue;
      const m = M[id] || {}, lv = /Lv\s*(\d+)/.exec(m.lvText || '');
      out.push({ id, n: String(m.name || id).slice(0, 40), lv: lv ? +lv[1] : 0, c: costs[id] != null ? +costs[id] : null });
    }
    return out.sort((a, b) => (a.id === 'camp' ? -1 : b.id === 'camp' ? 1 : a.lv - b.lv || a.n.localeCompare(b.n, 'th'))).slice(0, 200);
  }
  const spotKey = () => 'ncdash_spot_' + (+W.__ncScreen || 0);
  let srvSpot = null;   // จุดฟาร์มที่โปรแกรมจำไว้ตามชื่อตัวละคร (ใช้เมื่อโปรไฟล์/จอนี้ยังไม่เคยบันทึก)
  function loadSpot() { let s = null; try { s = JSON.parse(W.localStorage.getItem(spotKey()) || 'null'); } catch (e) { /* ignore */ } return s || srvSpot; }
  function saveSpot() {
    const g = G_(), p = g && g.player;
    if (!p) return null;
    const s = { map: g.mapId, x: Math.round(p.x), y: Math.round(p.y) };
    try { W.localStorage.setItem(spotKey(), JSON.stringify(s)); } catch (e) { /* ignore */ }
    logj('บันทึกจุดฟาร์ม', s.map, s.x, s.y); return s;
  }
  const stashPlan = () => {            // กฎเดียวกับ dashboard.html decide()
    const d = read(), S = (cfg && cfg.stash) || {}, dep = [], sell = [];
    for (const x of (d && d.gear) || []) {
      if (x.worn || x.locked || x.rar < 0) continue;
      const R = (x.slot === 'weapon' ? S.weapon : S.other) || {};
      if ((R.grade >= 0 && x.grade >= R.grade) || (R.rarity >= 0 && x.rar >= R.rarity) || (R.opt >= 0 && x.best >= R.opt) || (R.score >= 0 && x.sc >= R.score) || (R.luck >= 0 && x.luck >= R.luck)) dep.push(x.u);
      else if (x.slot === 'weapon' && S.sellWeapons && !(x.ref > 0)) sell.push(x.u);
    }
    return { deposit: dep, sell };
  };
  const waitFor = (cond, ms, done) => { const t0 = Date.now(), j0 = job; const iv = setInterval(() => { if (!job || job !== j0) return clearInterval(iv); let ok = false; try { ok = cond(); } catch (e) { /* ignore */ } if (ok || Date.now() - t0 > ms) { clearInterval(iv); done(ok); } }, 500); };

  // เดินแบบมีเวลาจำกัด: ถึงแล้วหรือเกินเวลา ก็ไปขั้นถัดไป (กันงานค้างเมื่อเดินไม่ถึง)
  function walkT(g, map, x, y, r, ms, cb) {
    let fired = false; const j0 = job;
    const fin = (why) => { if (fired) return; fired = true; if (job !== j0) return; if (why === 'timeout') { logj('เดินนานเกินไป ไปขั้นถัดไป'); try { W.NC.Travel.stop('ncdash'); } catch (e) { /* ignore */ } } cb(); };
    if (!walk(g, map, x, y, r, () => fin('arrived'))) return false;
    setTimeout(() => fin('timeout'), ms);
    return true;
  }
  function startRound(why, matsOnly) {
    const NC = W.NC, g = G_(), p = g && g.player;
    if (job) return logj('กำลังทำงานอื่นอยู่:', job.kind);
    if (!p || p.dead > 0 || !NC.Shop || !NC.GEAR) return logj('เริ่มรอบขายของไม่ได้ (ตายอยู่/ยังไม่พร้อม)');
    const R = cfg.round || {};
    const spot = loadSpot() || { map: g.mapId, x: Math.round(p.x), y: Math.round(p.y) };   // ไม่ได้บันทึกไว้ → กลับตำแหน่งที่ออกมา
    const wasAuto = !!(NC.Auto && NC.Auto.on);
    job = { kind: 'round', t0: Date.now(), timeout: 8 * 60 * 1000, matsOnly: !!matsOnly };
    emit('round', 'กำลังกลับไปขายของ (' + why + ')', true);
    if (wasAuto) { try { NC.Auto.toggle(g); } catch (e) { /* ignore */ } }
    goCamp(g, () => { if (!job) return; roundPotions(R, spot, wasAuto); });
  }
  // ขั้น 1 (เงื่อนไข: คราฟยาก่อนเสมอ): ไปป้าหมีคราฟยาแดง/ฟ้าให้ถึงเป้า (ใช้วัตถุดิบก่อนค่อยขายที่เหลือ)
  function roundPotions(R, spot, wasAuto) {
    if (!job || job.kind !== 'round') return;
    const NC = W.NC, P = cfg.potion || {};
    if (R.potionsFirst === false || !NC.Brew || !NC.Cook || !brewItems(P, 'both').length) return roundRepair(R, spot, wasAuto);
    const parent = job, g = G_();
    const at = P.place === 'coco' ? { x: NC.Shop.npc.x, y: NC.Shop.npc.y + 90 } : { x: NC.Cook.npc.x, y: NC.Cook.npc.y };
    job = { kind: 'refill', t0: Date.now(), which: 'both', parent, after: () => roundRepair(R, spot, wasAuto) };
    logj('รอบขายของ: คราฟยาก่อน');
    if (!walkT(g, 'camp', at.x, at.y, 150, 60000, () => { if (job && job.kind === 'refill') doBrew(); })) endJob('เดินไปคราฟยาไม่ได้ ข้ามขั้นคราฟยา');
  }
  function roundCoco(R, spot, wasAuto) {
    if (!job || job.kind !== 'round') return;
    const NC = W.NC;
    if (!walkT(G_(), 'camp', NC.Shop.npc.x, NC.Shop.npc.y + 90, 120, 90000, () => roundStash(R, spot, wasAuto))) { logj('เดินไปหาลุงโกโก้ไม่ได้ ข้ามขั้นขาย'); roundBack(R, spot, wasAuto); }
  }
  // ขายวัสดุทั้งหมดที่ลุงโกโก้ (เฉพาะส่วนที่ไม่ผูกบัญชี ไม่แตะชิ้นส่วนมีค่า mat_vp_ และของแคชช็อป)
  // ขายวัสดุทั้งหมดแบบที่คนกดเอง: เปิดร้านลุงโกโก้ (เหมือนกดปุ่ม B) → แท็บ "ขายวัสดุ" → ปุ่ม "ขายทั้งหมด" (กด 2 ครั้ง)
  // กฎของเกมเอง: ไม่ขายของที่ล็อก/เก็บ/ของผูกบัญชี · ถ้าขั้นนี้ไม่สำเร็จ ถอยไปใช้คำสั่งขายตรง (sellMaterialsEcon)
  function sellMaterials(done) {
    const NC = W.NC, g = G_(), p = g && g.player, pending = job, doc = W.document;
    if (!p || !NC.HUD || !NC.HUD.panel || !NC.Shop || !NC.Shop.canTrade || !NC.Shop.canTrade(g)) { logj('ขายวัสดุ: ไม่ได้อยู่ใกล้ลุงโกโก้/ระบบไม่พร้อม'); return sellMaterialsEcon(done); }
    const units = () => { const q = G_().player, f = (id) => { const B = NC.Bound, fn = B && (B.npcFree || B.free); return fn ? fn(q, 'mat:' + id) | 0 : (q.mats[id] | 0); }; return Object.keys(q.mats || {}).filter((id) => id.slice(0, 4) === 'mat_').reduce((s, id) => s + f(id), 0); };
    const win = () => doc.getElementById('shopwin'), swOpen = () => { const w = win(); return !!w && !w.hidden; };
    // ใกล้ลุงโกโก้ ปุ่ม B ของเกมเปิด "กระเป๋า+ม้านั่ง" (#inv + #qu-bcoco) ไม่ใช่ #shopwin
    const bench = () => doc.getElementById('qu-bcoco'), invW = () => doc.getElementById('inv');
    const benchOpen = () => { const i = invW(), b = bench(); return !!i && !i.hidden && !!b && b.getClientRects().length > 0; };
    // หน้าต่างร้านแบบ SQ (เลย์เอาต์ปัจจุบันของเกม): #sq .win[data-sq="shop"] · แท็บ [data-tab=sell] · ปุ่ม [data-sellall] · เปิดด้วย NC.SQ.open('shop')
    const sqWin = () => doc.querySelector('#sq .win[data-sq="shop"]');
    const sqOpen = () => { try { return !!(NC.SQ && NC.SQ.isOpen && NC.SQ.isOpen('shop')) && !!sqWin() && sqWin().getClientRects().length > 0; } catch (e) { return false; } };
    const isOpen = () => swOpen() || sqOpen() || benchOpen();   // (ไม่เช็กขนาด/ตำแหน่ง: หน้าต่างเกมที่ย่อเล็กอาจวัดเป็น 0 ทั้งที่เปิดอยู่)
    const closeShop = () => { try { if (sqOpen()) { for (const k of ['shop', 'shopbag', 'store']) { try { NC.SQ.close(k); } catch (e) { /* ignore */ } } G_().paused = false; } } catch (e) { /* ignore */ } try { if (swOpen()) { const gg = G_(); gg.paused = NC.HUD.panel('shop', false); } } catch (e) { /* ignore */ } try { if (benchOpen()) { const gg = G_(); gg.paused = NC.HUD.panel('inv', false); } } catch (e) { /* ignore */ } if (isOpen()) { try { doc.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true })); } catch (e) { /* ignore */ } } };
    const before = units(), coins0 = p.coins | 0;
    const fail = (why) => { logj('ขายวัสดุผ่านหน้าร้านไม่สำเร็จ:', why, '→ ใช้คำสั่งขายตรงแทน'); closeShop(); setTimeout(() => { if (job === pending) sellMaterialsEcon(done); }, 500); };
    if (!before) { logj('ไม่มีวัสดุให้ขาย'); return done(); }
    // เปิดหน้าร้านเหมือนที่คนเล่นทำ: panel('shop', true) → ถ้าไม่เปิด ลองกดปุ่ม B ของเกม (เกมอาจเปิดบทสนทนาเควสแทน)
    const diag = () => {
      const vis = [...doc.querySelectorAll('.kw-panel,.modal,[role="dialog"],#pause')].filter((e) => !e.hidden && e.getClientRects().length > 0).map((e) => e.id || e.className).slice(0, 6);
      const mats = {}; for (const id of Object.keys(G_().player.mats || {})) mats[id] = (G_().player.mats[id] | 0) + '/' + ((NC.Bound && (NC.Bound.npcFree || NC.Bound.free)) ? (NC.Bound.npcFree || NC.Bound.free)(G_().player, 'mat:' + id) | 0 : '?');
      const big = [...doc.body.querySelectorAll('*')].filter((e) => { if (e.getClientRects().length === 0) return false; const cs = W.getComputedStyle(e); if (cs.position !== 'fixed' && cs.position !== 'absolute') return false; const r = e.getBoundingClientRect(); return r.width > 250 && r.height > 150 && e.id !== 'view'; }).map((e) => (e.id || '') + '.' + String(e.className).slice(0, 30)).slice(0, 8);
      logj('วินิจฉัยร้าน: กล่องขนาดใหญ่ที่เห็นอยู่', big);
      logj('วินิจฉัยร้าน: หน้าต่างที่เปิดอยู่', vis, '· paused', G_().paused, '· วัสดุ(มี/ขายได้)', mats);
    };
    // สอดแนมว่าใครสั่งปิด/เปิดหน้าต่างร้าน (บันทึก stack) เพื่อหาสาเหตุที่หน้าต่างขึ้นแล้วไม่ขาย
    try {
      const w0 = win();
      if (w0 && !w0.__ncSpy) { w0.__ncSpy = 1; const pd = Object.getOwnPropertyDescriptor(W.HTMLElement.prototype, 'hidden');
        Object.defineProperty(w0, 'hidden', { configurable: true, get() { return pd.get.call(this); }, set(v) {
          try { logj('shopwin.hidden =', v, '←', (new Error().stack || '').split('\n').slice(2, 6).map((x) => x.trim().replace(/\(?https?:\/\/[^ )]*\//, '(')).join(' | ')); } catch (e) { /* ignore */ }
          pd.set.call(this, v); } }); }
    } catch (e) { /* ignore */ }
    const attempts = [
      () => { if (isOpen()) return; if (NC.SQ && NC.SQ.on && NC.SQ.on() && NC.SQ.open) { const r = NC.SQ.open('shop'); logj('เปิดร้านด้วย NC.SQ.open(shop) →', r); } },
      () => { if (isOpen()) return; logj('กดปุ่ม B จริงผ่านโปรแกรม (trusted key)'); post('/api/key', { id, code: 'KeyB' }, (r) => logj('ผลส่งปุ่ม B:', JSON.stringify(r))); },
      () => { if (isOpen()) return; logj('ลองกดปุ่ม B เปิดร้าน'); W.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyB', key: 'b', keyCode: 66, bubbles: true })); W.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyB', key: 'b', keyCode: 66, bubbles: true })); },
      () => { const r0 = NC.HUD.panel('shop', true); G_().paused = r0; logj('panel(shop,true) คืนค่า', r0, '· ตัวห่อ hudPanel:', (NC.hudPanel && NC.hudPanel.list) ? JSON.stringify((typeof NC.hudPanel.list === 'function' ? NC.hudPanel.list() : NC.hudPanel.list)).slice(0, 300) : '?'); },
    ];
    const tryOpen = (i, cb) => {
      if (isOpen()) return cb(true);
      if (i >= attempts.length) return cb(false);
      try { attempts[i](); } catch (e) { logj('เปิดร้านวิธีที่', i + 1, 'ผิดพลาด:', e.message); }
      waitFor(isOpen, 3000, (ok) => { if (ok) cb(true); else tryOpen(i + 1, cb); });
    };
    tryOpen(0, (ok) => {
      if (job !== pending) return;
      if (!ok) { diag(); const w1 = win(); logj('สถานะ #shopwin:', w1 ? ('hidden=' + w1.hidden + ' rects=' + w1.getClientRects().length + ' display=' + W.getComputedStyle(w1).display) : 'ไม่มี', '· ใกล้ลุงโกโก้(canTrade)=', NC.Shop.canTrade(G_()), '· ระยะ', Math.round(NC.dist(G_().player.x, G_().player.y, NC.Shop.npc.x, NC.Shop.npc.y)), '· AUTO', !!(NC.Auto && NC.Auto.on), '· job', job && job.kind); return fail('หน้าต่างร้านไม่เปิด'); }
      const mode = sqOpen() ? 'sq' : swOpen() ? 'sw' : 'bench', viaBench = mode === 'bench';
      logj('หน้าต่างร้านที่เปิด:', mode);
      const tab = mode === 'sq' ? sqWin().querySelector('[data-tab="sell"]') : viaBench ? bench().querySelector('.qu-btabs [data-t="sell"]') : doc.querySelector('#sp-tabs [data-tab="sell"]');
      if (tab && !tab.classList.contains('on')) tab.click();
      setTimeout(() => {
        if (job !== pending) return;
        const press = () => { const b = mode === 'sq' ? (sqWin() && sqWin().querySelector('[data-sellall]')) : viaBench ? (bench() && bench().querySelector('[data-sellall]')) : doc.getElementById('sp-all'); if (!b || b.disabled) return false; b.click(); return true; };
        if (!press()) { diag(); const b0 = doc.getElementById('sp-all'); logj('ปุ่มขายทั้งหมด:', b0 ? ('ปิดใช้งาน=' + b0.disabled + ' ข้อความ=' + b0.textContent) : 'ไม่พบ', '· แท็บ', (doc.querySelector('#sp-tabs .on') || {}).textContent); return fail('ไม่พบปุ่มขายทั้งหมด/กดไม่ได้'); }
        setTimeout(() => {        // ปุ่มนี้ต้องกด 2 ครั้ง (ครั้งแรกเป็นการยืนยัน) กดซ้ำเฉพาะถ้ายังไม่มีอะไรเปลี่ยน
          if (job !== pending) return;
          if ((G_().player.coins | 0) === coins0 && units() === before) press();
          setTimeout(() => {
            if (job !== pending) return;
            const left = units(), got = (G_().player.coins | 0) - coins0;
            closeShop();
            logj('ขายวัสดุ (ปุ่มขายทั้งหมด): จาก', before, 'ชิ้น เหลือ', left, '· เหรียญเปลี่ยน', got);
            if (left >= before && got <= 0) { const b1 = doc.getElementById('sp-all'); diag(); logj('หลังกดขายทั้งหมด ปุ่ม:', b1 ? b1.textContent : 'ไม่พบ'); return fail('กดแล้วไม่มีอะไรเปลี่ยน'); }
            emit('round', '💰 รอบนี้ขายวัสดุได้ ' + (before - left) + '/' + before + ' ชิ้น รวม ' + Math.max(0, got).toLocaleString('en-US') + ' เหรียญ');
            setTimeout(done, 600);
          }, 3500);
        }, 900);
      }, 700);
    });
  }
  function sellMaterialsEcon(done) {
    const NC = W.NC, g = G_(), p = g && g.player, online = !!(NC.Online && NC.Online.enabled);
    if (!p || !NC.Econ || !NC.Econ.sell || !NC.Shop.canTrade(g)) { logj('ขายวัสดุไม่ได้ (ไกลร้าน/ระบบไม่พร้อม)'); return done(); }
    const free = (id) => { const B = NC.Bound; const f = B && (B.npcFree || B.free); return f ? f(p, 'mat:' + id) | 0 : (p.mats[id] | 0); };
    const items = [];
    for (const id of Object.keys(p.mats || {}).sort()) { if (id.slice(0, 4) !== 'mat_' || id.indexOf('mat_vp_') === 0) continue; const n = free(id); if (n > 0) items.push([id, n]); }
    if (!items.length) { logj('ไม่มีวัสดุให้ขาย'); return done(); }
    const before = items.reduce((s, x) => s + x[1], 0), coins0 = p.coins | 0, pending = job;
    let i = 0;
    const next = () => {
      if (job !== pending) return;
      if (i >= items.length) return setTimeout(fin, online ? 3000 : 0);
      const [id, n] = items[i++];
      try { NC.Econ.sell(G_(), id, n); } catch (e) { logj('ขายวัสดุ', id, 'ไม่สำเร็จ:', e.message); }
      setTimeout(next, online ? 400 : 0);
    };
    const fin = () => {
      if (job !== pending) return;
      const pp = G_().player, left = items.reduce((s, x) => s + Math.min(x[1], free(x[0])), 0);
      logj('ขายวัสดุ: สั่ง', before, 'ชิ้น ขายได้จริง', before - left, 'ชิ้น เหรียญเปลี่ยน', (pp.coins | 0) - coins0);
      if (before - left > 0) emit('round', '💰 รอบนี้ขายวัสดุได้ ' + (before - left) + '/' + before + ' ชิ้น รวม ' + Math.max(0, (pp.coins | 0) - coins0).toLocaleString('en-US') + ' เหรียญ');
      else emit('round', '⚠ ขายวัสดุไม่สำเร็จ (ดูบันทึกจอนี้)');
      done();
    };
    next();
  }
  function roundMats(R, spot, wasAuto) {
    if (!job || job.kind !== 'round') return;
    delete job.after;
    if (R.sellMats === false) return roundBack(R, spot, wasAuto);
    sellMaterials(() => roundBack(R, spot, wasAuto));
  }
  // ปุ่ม 🏕 กลับจุดฟาร์ม: วาร์ป/เดินไปจุดที่บันทึกไว้ แล้วเปิด AUTO ต่อ
  function goSpot() {
    const g = G_(), p = g && g.player, spot = loadSpot();
    if (job) return logj('กำลังทำงานอื่นอยู่:', job.kind);
    if (!p || p.dead > 0) return logj('กลับจุดฟาร์มไม่ได้ (ตายอยู่/ยังไม่พร้อม)');
    if (!spot) { emit('round', 'ยังไม่ได้บันทึกจุดฟาร์ม กด 📍 ก่อน', true); return; }
    job = { kind: 'death', t0: Date.now(), timeout: 5 * 60 * 1000 };
    emit('round', 'กำลังกลับจุดฟาร์ม (dashboard สั่ง)');
    roundBack({ resume: true, autoOn: true }, spot, true);
  }
  function roundStash(R, spot, wasAuto) {
    if (!job || job.kind !== 'round') return;
    if (job.matsOnly) return roundMats(R, spot, wasAuto);
    const plan = stashPlan();
    if (!plan.deposit.length && !plan.sell.length) { logj('ไม่มีของตรงกฎเก็บ/ขาย ข้ามขั้นขาย'); return roundMats(R, spot, wasAuto); }
    job.after = () => roundMats(R, spot, wasAuto);
    doStash(plan);
  }
  function roundRepair(R, spot, wasAuto) {
    if (!job || job.kind !== 'round') return;
    delete job.after;
    const NC = W.NC, D = NC.DurUI;
    if (job.matsOnly || R.repair === false || !D || !D.press || !D.repairAll) return roundCoco(R, spot, wasAuto);
    const g = G_();
    if (!D.near(g)) D.press(g);        // ยังไม่ถึงร้านซ่อม → เกมเดินไปให้ (CraftGo.walkForge)
    waitFor(() => D.near(G_()), 40000, (ok) => {
      if (!ok) { emit('round', 'เดินไปซ่อมของไม่ถึง ข้ามขั้นซ่อม'); return roundCoco(R, spot, wasAuto); }
      try { D.repairAll(); logj('สั่งซ่อมทั้งหมดแล้ว'); } catch (e) { logj('ซ่อมไม่สำเร็จ:', e.message); }
      setTimeout(() => roundCoco(R, spot, wasAuto), 2500);
    });
  }
  function roundBack(R, spot, wasAuto) {
    if (!job || (job.kind !== 'round' && job.kind !== 'death')) return;
    const NC = W.NC;
    if (R.resume === false || !spot) return endJob('รอบขายของเสร็จ (ไม่กลับจุดฟาร์มตามตั้งค่า)'), emit('round', 'ขายของเสร็จแล้ว');
    const g = G_(), pendB = job;
    const go = () => {
      if (job !== pendB) return;   // ถูกสั่งหยุดแล้ว ห้ามทำต่อ
      if (!walkT(G_(), spot.map, spot.x, spot.y, 60, 120000, finishBack)) { emit('round', 'เดินกลับจุดฟาร์มไม่ได้'); endJob(); }
    };
    const finishBack = () => {
      if (job !== pendB) return;   // ถูกสั่งหยุดแล้ว ห้ามเปิด AUTO/ทำต่อ
      closeAllWin();
      if (wasAuto && R.autoOn !== false && NC.Auto && !NC.Auto.on) { try { NC.Auto.toggle(G_()); } catch (e) { /* ignore */ } }
      emit('round', 'กลับจุดฟาร์มแล้ว' + (wasAuto ? ' เปิด AUTO ต่อ' : ''), true); endJob();
    };
    closeAllWin('กลับจุดฟาร์ม');
    if (g.mapId !== spot.map) {
      return warpTo(spot.map, (ok) => { if (job !== pendB) return; if (!ok) logj('วาร์ปไปจุดฟาร์มไม่ได้ → เดินแทน'); go(); });
    }
    go();
  }
  // เฝ้าน้ำหนัก: ถึงเกณฑ์ → แจ้งเตือน (และเดินไปขายเองถ้าเลือกโหมดอัตโนมัติ)
  let weightArmed = true;
  // หน้าต่าง "AUTO หยุด · ของหนัก 90%" ของเกม (ปุ่ม เดินไปขายที่ลุงโกโก้ / ไว้ก่อน) → ใช้เป็นตัวสั่งเริ่มรอบขายของ
  function findWeightDialog() {
    // ค้นจากข้อความด้วย XPath (เร็ว) แล้วเช็กว่ามองเห็นเฉพาะตัวที่เจอ · เดิมไล่ทุก div/span + getClientRects ทำให้เกมกระตุกทุก 1.5 วิ
    try { const g = G_(), pct = W.NC.Weight.of(g.player).pct; if (pct < 50) return null; } catch (e) { /* ignore: ค้นต่อ */ }   // หน้าต่างนี้ขึ้นตอนของหนักเท่านั้น
    const D = W.document;
    const byText = (t) => {
      let r; try { r = D.evaluate('//text()[normalize-space(.)="' + t + '"]', D.body, null, 7, null); } catch (e) { return null; }
      for (let i = 0; i < r.snapshotLength; i++) {
        let e = r.snapshotItem(i).parentElement;
        if (e && e.children.length > 2) continue;
        while (e && e !== D.body && e.textContent.trim() === t) { if (e.getClientRects().length > 0) { const up = e.parentElement; if (!(up && up !== D.body && up.textContent.trim() === t)) return e; } e = e.parentElement; }
      }
      return null;
    };
    const go = byText('เดินไปขายที่ลุงโกโก้');
    return go ? { go, later: byText('ไว้ก่อน') } : null;
  }
  function dialogWatch() {
    const R = cfg.round; if (!R || !R.enabled || !weightArmed) return;
    const d = findWeightDialog(); if (!d) return;
    weightArmed = false;
    if (R.mode === 'auto' && !job) { if (d.later) d.later.click(); startRound('AUTO หยุดเพราะของหนัก'); }
    else emit('weight', 'AUTO หยุดเพราะของหนัก ควรกลับไปขายของ', true);
  }
  function weightWatch() {
    const R = cfg.round; if (!R || !R.enabled || halted) return;
    const g = G_(), p = g && g.player, NC = W.NC; if (!p || p.dead > 0 || !NC.Weight) return;
    const at = +R.at || 90, pct = NC.Weight.of(p).pct;
    if (pct < at - 5 && !findWeightDialog()) { weightArmed = true; return; }
    if (pct < at || !weightArmed) return;
    weightArmed = false;
    if (R.mode === 'auto') startRound('น้ำหนักถึง ' + pct + '%'); else emit('weight', 'น้ำหนักถึง ' + pct + '% ควรกลับไปขายของ', true);
  }
  // ---------- ตายแล้วกลับไปฟาร์มจุดเดิมเอง (ตั้งค่าใน ⚙ ตายแล้ว) ----------
  const dth = { alive: true, deadAt: 0, ret: null, log: [], clicked: 0, last: { spot: null, wasAuto: false } };
  function clickText(re) {
    const vis = (e) => e.getClientRects().length > 0;
    return [...W.document.querySelectorAll('button,[role="button"]')].filter((e) => vis(e) && re.test(e.textContent.trim()) && e.textContent.trim().length < 30)[0] || null;
  }
  function deathWatch() {
    const g = G_(), p = g && g.player, NC = W.NC; if (!p || !NC) return;
    if (halted) { if ((p.dead || 0) > 0 && dth.alive) { dth.alive = false; dth.deadAt = Date.now(); dth.ret = null; } else if (!(p.dead > 0)) dth.alive = true; return; }   // หยุดอยู่: ไม่กดฟื้น/ไม่กลับฟาร์มเอง
    const D = Object.assign({}, cfg.death || {}); if (loopOn) { D.enabled = true; if (D.autoOn === undefined) D.autoOn = true; }   // Full Loop เปิด = ตายแล้วฟื้นและกลับฟาร์มเสมอ
    if ((p.dead || 0) > 0) {
      if (dth.alive) {
        dth.alive = false; dth.deadAt = Date.now(); dth.ret = { spot: loadSpot() || dth.last.spot, wasAuto: dth.last.wasAuto || (job && job.ret && job.ret.wasAuto) || false };
        if (job) { logj('ตายระหว่างงาน ' + job.kind + ' → ยกเลิกงาน'); try { W.NC.Travel.stop('ncdash'); } catch (e) { /* ignore */ } job = null; wf = null; }   // งานค้างทำให้ฟื้นแล้วไม่กลับฟาร์ม
      }
      if (D.enabled && Date.now() - dth.deadAt > 6000 && Date.now() - dth.clicked > 5000) {   // ฟื้นที่ค่ายด้วยปุ่มของเกมเอง (NC.P3Fallen.go = ปุ่ม "กลับค่าย" บนหน้าหมดแรง) · ไม่มี → หาปุ่มจากข้อความ
        dth.clicked = Date.now();
        let ok = false;
        try { if (NC.P3Fallen && NC.P3Fallen.go) { NC.P3Fallen.go(); ok = true; } } catch (e) { ok = false; }
        if (!ok) { const b = clickText(/กลับเมือง|ฟื้นที่ค่าย|กลับค่าย|ฟื้นคืน|ฟื้นที่แคมป์/); if (b) { b.click(); ok = true; } }
        logj(ok ? 'หมดแรง → กดกลับค่ายให้' : 'หมดแรง แต่ไม่พบปุ่มกลับค่าย');
      }
      return;
    }
    if (!dth.alive) {                                  // เพิ่งฟื้น
      dth.alive = true;
      const now = Date.now(), ret = dth.ret;
      dth.log = dth.log.filter((t) => now - t < 15 * 60 * 1000); dth.log.push(now);
      if (D.enabled && ret && ret.spot) {
        if (dth.log.length > 3) emit('dead', 'ตายบ่อย (' + dth.log.length + ' ครั้งใน 15 นาที) หยุดกลับจุดฟาร์มอัตโนมัติ', true);
        else { const ep = stopEpoch; setTimeout(() => {
          const gg = G_();
          if (ep !== stopEpoch) return;   // ถูกสั่งหยุดระหว่างรอ
          if (job || !gg || !gg.player || gg.player.dead > 0 || !(cfg.death || {}).enabled && !loopOn) return;
          job = { kind: 'death', t0: Date.now(), timeout: 5 * 60 * 1000 };
          emit('round', 'ตายแล้ว กำลังกลับจุดฟาร์ม', true);
          roundBack({ resume: true, autoOn: loopOn ? true : (cfg.death || {}).autoOn }, ret.spot, loopOn ? true : ret.wasAuto);
        }, 3000); }
      }
    }
    if (g.mapId !== 'camp') dth.last = { spot: { map: g.mapId, x: Math.round(p.x), y: Math.round(p.y) }, wasAuto: !!(NC.Auto && NC.Auto.on) };
  }
  setInterval(deathWatch, 1000);
  setInterval(() => { if (job && Date.now() - job.t0 > (job.timeout || JOB_TIMEOUT_MS)) endJob('งานนานเกินไป ยกเลิก'); autoRefill(); weightWatch(); }, 5000);
  setInterval(dialogWatch, 1500);

  // ---------- ตายแล้วฟื้น → เดินไปหา lead ปาร์ตี้เอง (เหมือนกดเมนูปาร์ตี้ > พาไปหา) ----------
  // ปิดได้โดยตั้งเป็น false  (เรียกฟังก์ชันของเกมเอง NC.SQParty.goTo ไม่ได้ส่งแพ็กเก็ตเอง)
  const AUTO_GO_TO_LEADER = true;
  const REVIVE_WAIT_MS = 3000, RETRY_MS = 6000, MAX_TRIES = 4;
  const auto = { wasDead: false, aliveSince: 0, tries: 0, last: 0 };
  function autoFollow() {
    if (!AUTO_GO_TO_LEADER || halted) return;
    if ((cfg.death && cfg.death.enabled) || loopOn) { auto.wasDead = false; return; }   // เปิดกลับจุดฟาร์มหลังตาย / Full Loop → ไม่เดินไปหา lead (กันชนกัน)
    const NC = W.NC, g = W.__nc && W.__nc.game, p = g && g.player;
    if (!p || !NC || !NC.PartyNet || !NC.SQParty || !NC.SQParty.goTo) return;
    if ((p.dead || 0) > 0) { auto.wasDead = true; auto.aliveSince = 0; auto.tries = 0; return; }
    if (!auto.wasDead) return;
    const now = Date.now();
    if (!auto.aliveSince) auto.aliveSince = now;
    if (now - auto.aliveSince < REVIVE_WAIT_MS || now - auto.last < RETRY_MS) return;
    try {
      const PN = NC.PartyNet, R = PN.roster();
      if (!PN.inParty() || !R || !R.lead || PN.isLeader()) { auto.wasDead = false; return; }  // ไม่มีปาร์ตี้ / ตัวเองเป็น lead
      auto.last = now;
      const ok = NC.SQParty.goTo(R.lead);   // true = เริ่มเดินไปหาแล้ว
      console.log('[ncdash] ฟื้นแล้ว → พาไปหา lead:', PN.nameOf(R.lead), ok ? 'เริ่มเดิน' : 'ไม่สำเร็จ (ดูข้อความในเกม)');
      if (ok || ++auto.tries >= MAX_TRIES) auto.wasDead = false;
    } catch (e) { console.warn('[ncdash] autoFollow error', e); auto.wasDead = false; }
  }
  // ---------- วาร์ปมาแมพเดียวกับ lead แล้ว → เดินไปหา lead ต่อ ----------
  function warpFollow() {
    if (!wf || halted) return;
    const NC = W.NC, g = G_(), p = g && g.player, now = Date.now();
    if (now - wf.t0 > 60000 || wf.tries >= 4) { wf = null; return; }
    if (!p || !NC || !NC.PartyNet || !NC.SQParty || !NC.SQParty.goTo) return;
    if (g.mapId !== wf.map || (p.dead || 0) > 0) return;
    if (now - wf.last < 4000) return;
    try {
      const PN = NC.PartyNet, R = PN.roster();
      if (!PN.inParty() || !R || !R.lead || PN.isLeader()) { wf = null; return; }
      const lm = PN.member && PN.member(R.lead);
      if (lm && lm.mapId && lm.mapId !== g.mapId) return;   // lead ยังอยู่คนละแมพ
      if (!wf.arrived) { wf.arrived = now; return; }          // รอให้โหลดแมพนิ่งก่อน
      if (now - wf.arrived < 2000) return;
      wf.last = now; wf.tries++;
      const ok = NC.SQParty.goTo(R.lead);
      logj('ถึงแมพแล้ว → เดินไปหา lead:', PN.nameOf(R.lead), ok ? 'เริ่มเดิน' : 'ไม่สำเร็จ');
      if (ok) wf = null;
    } catch (e) { wf = null; }
  }
  // ---------- ตามหัวหน้าทีม: หัวหน้าวาร์ปไปแมพอื่น → วาร์ปตาม · อยู่แมพเดียวกันแต่ไกลเกิน → เดินกลับไปใกล้หัวหน้า ----------
  // ตั้งที่ ⚙ > 👑 ตามหัวหน้าทีม (cfg.follow: warp / leash / dist) · ไม่ตามตอนมีงานค้าง (ขาย/คราฟ/กลับฟาร์ม/ย้าย CH) หรือกดหยุดอยู่
  // หัวหน้ากลับแคมป์ (ไปขายของ) = ไม่วาร์ปตาม · ใช้ฟังก์ชันของเกมเอง (NC.Econ.warp / NC.SQParty.goTo)
  const fl = { pauseUntil: 0, lmap: '', lmapSince: 0, tried: '', warpT: 0, warnFor: '', leashT: 0, autoBack: false };
  function followTick() {
    const F = (cfg && cfg.follow) || {};
    if (halted || job || wf || Date.now() < fl.pauseUntil) return;
    const NC = W.NC, g = G_(), p = g && g.player, now = Date.now();
    if (!p || p.dead > 0 || !NC || !NC.PartyNet || !NC.SQParty || !NC.SQParty.goTo || !NC.Econ) return;
    if (dth.ret) return;
    if (NC.Online && NC.Online.enabled && !(NC.OnlineWorld && NC.OnlineWorld.ready)) return;
    const T = NC.Travel;
    // เดินไปหาหัวหน้าเสร็จแล้ว → เปิด AUTO ต่อ (การเดินของเกมปิด AUTO ระหว่างทาง)
    if (fl.autoBack && !(T && T.on)) { fl.autoBack = false; if (!NC.Auto.on && g.mapId !== 'camp') { try { NC.Auto.toggle(g); logj('ถึงหัวหน้าแล้ว → เปิด AUTO ต่อ'); } catch (e) { /* ignore */ } } }
    let PN, R, w;
    try { PN = NC.PartyNet; R = PN.roster(); if (!PN.inParty() || !R || !R.lead || PN.isLeader()) return; w = PN.where && PN.where(R.lead); } catch (e) { return; }
    const lm = (w && w.map) || ((PN.member && PN.member(R.lead)) || {}).mapId || '';
    if (!lm) return;
    if (lm !== fl.lmap) { fl.lmap = lm; fl.lmapSince = now; fl.tried = ''; }
    // --- วาร์ปตาม ---
    if (lm !== g.mapId) {
      if (F.warp === false || lm === 'camp' || (w && w.dead)) return;
      if (now - fl.lmapSince < 5000 || fl.tried === lm || now - fl.warpT < 20000) return;   // รอให้หัวหน้าอยู่แมพนั้นนิ่ง 5 วิก่อน
      fl.tried = lm; fl.warpT = now;
      const name = (NC.MAPS[lm] && NC.MAPS[lm].name) || lm, list = (() => { try { return warpList() || []; } catch (e) { return []; } })(), it = list.find((x) => x.id === lm);
      const warn = (t) => { logj('ตามหัวหน้า: ' + t); if (fl.warnFor !== lm) { fl.warnFor = lm; emit('round', 'วาร์ปตามหัวหน้าไม่ได้ · ' + t); } };
      if (!it) return warn(name + ' ยังไม่เคยจุดกองไฟ (วาร์ปไม่ได้) · ' + p.name + ' ต้องเดินไปเอง');
      if (it.c != null && (p.coins | 0) < it.c) { fl.tried = ''; return warn(p.name + ' เหรียญไม่พอวาร์ปไป ' + name + ' (ต้องใช้ ' + it.c + ' มี ' + (p.coins | 0) + ')'); }   // เหรียญพอเมื่อไรวาร์ปตามเอง (แจ้งเตือนครั้งเดียว)
      const a = NC.Econ.warp(g, lm, { auto: true });
      logj('หัวหน้าไป ' + name + ' → วาร์ปตาม', a ? 'ส่งคำขอแล้ว' : 'ไม่สำเร็จ');
      if (!a) fl.tried = '';   // ส่งไม่ได้ (เพิ่งวาร์ป/โหลดอยู่) → ลองใหม่รอบถัดไป (เว้น 20 วิ)
      if (a) { fl.warnFor = ''; fl.autoBack = !!NC.Auto.on || fl.autoBack; wf = { map: lm, t0: now, last: 0, tries: 0 }; }   // ถึงแมพแล้ว warpFollow เดินไปหาหัวหน้าต่อ
      return;
    }
    // --- อยู่แมพเดียวกัน: ไกลเกิน → เดินกลับไปใกล้หัวหน้า ---
    fl.tried = ''; fl.warnFor = '';
    if (F.leash === false || g.mapId === 'camp' || !w || w.x == null || w.dead) return;
    if (T && T.on) return;
    const lim = Math.max(200, +F.dist || 600), d = Math.hypot(w.x - p.x, w.y - p.y);
    if (d <= lim || now - fl.leashT < 8000) return;
    fl.leashT = now;
    const wasAuto = !!NC.Auto.on, ok = NC.SQParty.goTo(R.lead);
    logj('ห่างหัวหน้า ' + Math.round(d) + ' (เกิน ' + lim + ') → เดินกลับไปหา ' + PN.nameOf(R.lead), ok ? 'เริ่มเดิน' : 'ไม่สำเร็จ');
    if (ok && wasAuto) fl.autoBack = true;
  }
  setInterval(followTick, 3000);
  // ---- Squad: ชวนเข้าปาร์ตี้ / รับคำชวนอัตโนมัติ (ตั้งที่ ⚙ > Squad) ----
  // รับเฉพาะคำชวนจากหัวตี้ที่อยู่ squad เดียวกันใน dashboard เท่านั้น (ไม่รับของผู้เล่นอื่น)
  // ชวนใช้ NC.PartyNet.invite(peer) ของเกมเอง ต้องอยู่ห้อง/แชนแนลเดียวกันถึงจะเห็นกัน
  let squadInfo = null, squadSt = '', squadLast = new Map(), oursList = [];   // oursList = peer ของตัวละครเราทุกจอ
  function squadTick() {
    try {
      const NC = W.NC, PN = NC && NC.PartyNet, sq = squadInfo;
      if (!sq || !PN || !PN.inParty) { squadSt = ''; return; }
      const now = Date.now();
      const inc = PN.incoming && PN.incoming();
      if (inc && inc.from) {
        const ok = sq.mates.some((m) => m.peer && m.peer === inc.from);
        if (ok) { PN.answer(true); logj('Squad ' + sq.squad + ': รับคำชวนของ', inc.name || ''); squadSt = 'รับคำชวนแล้ว'; return; }
      }
      if (sq.leader) {
        const mem = new Set(PN.members ? PN.members() : []);
        const want = sq.mates.filter((m) => m.peer);
        const miss = want.filter((m) => !mem.has(m.peer));
        const noPeer = sq.mates.length - want.length;
        if (!miss.length) { squadSt = noPeer ? 'รอจออื่นเชื่อมต่อ (' + noPeer + ')' : 'ครบทีม ✓ (' + (mem.size || 1) + ')'; return; }
        const why = [];
        for (const m of miss) {
          if (PN.invited && PN.invited(m.peer)) { why.push(m.name + ': รอตอบรับ'); continue; }
          if (now - (squadLast.get(m.peer) || 0) < 6000) continue;
          squadLast.set(m.peer, now);
          const r = PN.invite(m.peer);
          const T = { ok: 'ส่งคำชวนแล้ว', off: 'ยังไม่เห็นกัน (คนละแมพ/แชนแนล)', busy: 'อยู่ปาร์ตี้อื่น', dup: 'ชวนอยู่', full: 'ปาร์ตี้เต็ม', lead: 'ไม่ใช่หัวตี้' };
          why.push((m.name || m.screen) + ': ' + (T[r] || r));
          if (r === 'ok') logj('Squad ' + sq.squad + ': ชวน', m.name);
        }
        squadSt = why.join(' · ') || 'กำลังชวน…';
      } else {
        const inP = PN.inParty() && sq.leadPeer && (PN.members() || []).includes(sq.leadPeer);
        squadSt = inP ? 'อยู่ในทีมแล้ว ✓' : (sq.leadPeer ? 'รอหัวตี้ชวน' : 'รอหัวตี้เชื่อมต่อ');
      }
    } catch (e) { /* ignore */ }
  }
  setInterval(squadTick, 2000);

  // ---------- ย้ายแชแนลเมื่อคนแย่งฟาร์ม (ตั้งที่ ⚙ > ย้ายแชแนล) ----------
  //  เกณฑ์เดียวกับ AUTO Premium ของเกม: นับผู้เล่นอื่นในแมพเดียวกัน (ไม่ตาย) ในรัศมี 700 รอบจุดฟาร์มหรือรอบตัว ไม่นับตัวละครของเราเอง
  //  แย่งต่อเนื่องครบเวลาที่ตั้ง (คนหายเกิน 10 วิ เริ่มนับใหม่) → เลือก CH ที่คนน้อยสุด ไม่เต็ม และน้อยกว่า CH นี้อย่างน้อย 2 คน
  //  วาร์ปแคมป์ → รอหลุดการต่อสู้ → ย้าย CH → กลับจุดฟาร์ม เปิด AUTO ต่อ · ย้ายแล้วพัก 10 นาทีก่อนเช็กใหม่
  //  ทีม: หัวตี้ตัดสินใจคนเดียว ลูกทีมเห็นหัวตี้อยู่คนละ CH (นิ่งเกิน 20 วิ) → ย้ายตามไป CH เดียวกัน
  const HOP_REACH = 700, HOP_CALM = 10000, HOP_REST = 600000;
  let hopSt = '';
  const hop = { since: 0, seen: 0, rest: 0, lastLoad: 0, leadOff: 0, lastTry: 0 };
  const hopCh = () => { try { return W.NC.OnlineChannels.current() || ''; } catch (e) { return ''; } };
  function crowdNow(g) {
    const NC = W.NC, p = g.player, R = NC.Net && NC.Net.remotes, sp = loadSpot();
    if (!R) return 0;
    const home = sp && sp.map === g.mapId ? [sp.x, sp.y] : [p.x, p.y];
    const ours = new Set(oursList.map(String));
    const d = (x1, y1, x2, y2) => Math.hypot(x1 - x2, y1 - y2);
    let n = 0;
    for (const [, r] of R) {
      if (!r || r.map !== g.mapId || r.gwHide || r.dd || r.dead > 0 || ours.has(String(r.peer || ''))) continue;
      if (d(r.x, r.y, home[0], home[1]) < HOP_REACH || d(r.x, r.y, p.x, p.y) < HOP_REACH) n++;
    }
    return n;
  }
  function startHop(to, why) {
    const NC = W.NC, g = G_(), p = g && g.player;
    if (job || !p) return false;
    const wasAuto = !!(NC.Auto && NC.Auto.on);
    const spot = loadSpot() || { map: g.mapId, x: Math.round(p.x), y: Math.round(p.y) };
    job = { kind: 'hop', t0: Date.now(), timeout: 3 * 60 * 1000, to: String(to) };
    const j0 = job;
    if (wasAuto) { try { NC.Auto.toggle(g); } catch (e) { /* ignore */ } }
    logj('ย้ายแชแนล: ' + why + ' → ไป CH ' + to); emit('hop', why + ' → ย้ายไป CH ' + to);
    const back = (msg) => {
      if (job !== j0) return;
      if (msg) logj(msg);
      hop.rest = Date.now(); hop.since = 0;
      job = { kind: 'death', t0: Date.now(), timeout: 5 * 60 * 1000 };
      roundBack({ resume: true, autoOn: true }, spot, wasAuto);
    };
    goCamp(g, () => {
      if (job !== j0) return;
      const t1 = Date.now();
      const tryMove = async () => {   // ย้ายแชแนลได้เมื่อไม่ได้ต่อสู้ (เกมรอ 9 วิ หลังวาร์ปแคมป์) · ถ้าเกมยังไม่ให้ย้าย รอแล้วลองใหม่ นานสุด 60 วิ
        if (job !== j0) return;
        const C = W.NC.OnlineChannels, why2 = C.why(String(to));
        if (why2 === 'อยู่ช่องนี้แล้ว') return back('อยู่ CH ' + to + ' แล้ว → กลับจุดฟาร์ม');
        if (why2 || Date.now() - t1 < 9000) {
          if (Date.now() - t1 > 60000) return back('ย้ายไป CH ' + to + ' ไม่ได้: ' + why2 + ' → กลับจุดฟาร์ม');
          return setTimeout(tryMove, 2000);
        }
        let ok = false; try { ok = await C.to(String(to)); } catch (e) { /* ignore */ }
        if (job !== j0) return;
        const now = hopCh();
        if (now === String(to)) { emit('hop', 'ย้ายมา CH ' + to + ' แล้ว', true); return back('ย้ายมา CH ' + to + ' แล้ว → กลับจุดฟาร์ม'); }
        back('ย้ายไป CH ' + to + ' ไม่สำเร็จ' + (ok === false ? ' (เกมปฏิเสธ/เต็ม)' : '') + ' · อยู่ CH ' + (now || '?') + ' → กลับจุดฟาร์ม');
      };
      tryMove();
    });
    return true;
  }
  async function hopTick() {
    try {
      const H = cfg.hop || {}, NC = W.NC, g = G_(), p = g && g.player, now = Date.now();
      if (!H.enabled) { hopSt = ''; hop.since = 0; return; }
      if (halted || job || !p || p.dead > 0 || !NC || !NC.OnlineChannels || !(NC.OnlineWorld && NC.OnlineWorld.ready) || NC.OnlineChannels.busy) return;
      const sq = squadInfo, cur = hopCh();
      if (!cur) return;
      // ลูกทีม: ตามหัวตี้ไป CH เดียวกัน (ไม่ตัดสินใจเอง)
      if (sq && !sq.leader && sq.leadPeer) {
        const lc = String(sq.leadCh || '');
        if (!lc || sq.leadHop || lc === cur) { hop.leadOff = 0; hopSt = lc ? 'ตามหัวตี้ (CH ' + lc + ')' : 'รอหัวตี้'; return; }
        if (!hop.leadOff) hop.leadOff = now;
        hopSt = 'หัวตี้อยู่ CH ' + lc + ' · จะย้ายตาม';
        if (now - hop.leadOff < 20000 || now - hop.lastTry < 60000) return;
        hop.lastTry = now; hop.leadOff = 0;
        return void startHop(lc, 'หัวตี้อยู่ CH ' + lc);
      }
      if (g.mapId === 'camp') { hop.since = 0; hopSt = 'อยู่แคมป์'; return; }
      if (now - hop.rest < HOP_REST) { hopSt = 'เพิ่งย้าย · พักอีก ' + Math.ceil((HOP_REST - (now - hop.rest)) / 60000) + ' นาที'; return; }
      const need = Math.max(1, +H.people || 2), secs = Math.max(20, +H.secs || 60), n = crowdNow(g);
      if (n >= need) { hop.seen = now; if (!hop.since) hop.since = now; }
      else if (hop.since && now - hop.seen > HOP_CALM) hop.since = 0;
      if (!hop.since) { hopSt = 'คนแถวจุดฟาร์ม ' + n + ' (เกณฑ์ ' + need + ')'; return; }
      const held = Math.round((now - hop.since) / 1000);
      hopSt = 'มีคนแย่ง ' + n + ' คน · ' + held + '/' + secs + ' วิ';
      if (held < secs || now - hop.lastLoad < 30000) return;
      hop.lastLoad = now;
      let L = null; try { L = await NC.OnlineChannels.loads(); } catch (e) { hopSt = 'โหลดจำนวนคนแต่ละ CH ไม่ได้'; return; }
      const list = (L && L.channels) || [], here = list.find((x) => x.here);
      // ตัวเราเอง + ลูกทีมที่อยู่ CH นี้ ไม่นับเป็นคนแย่ง · CH ปลายทางต้องกลุ่มเลเวลเดียวกัน และมีที่พอทั้งทีม
      const k = 1 + ((sq && sq.mates) || []).filter((m) => String(m.ch || '') === cur).length;
      const others = here ? Math.max(0, here.heroes - k) : 0;
      const best = list.filter((x) => !x.here && !x.full && (!here || x.group === here.group) && (!x.cap || x.heroes + k <= x.cap)).sort((a, b) => a.heroes - b.heroes || a.ch - b.ch)[0];
      if (!here || !best || best.heroes > others - 2) { hopSt = 'มีคนแย่ง แต่ไม่มี CH ที่ว่างกว่า (รอดูใหม่)'; logj('คนแย่งฟาร์ม แต่ไม่มี CH ที่คนน้อยกว่าชัดเจน'); return; }
      if (job || halted) return;
      startHop(best.ch, 'คนแย่งฟาร์ม ' + n + ' คนนาน ' + held + ' วิ (CH ' + cur + ' มีคนอื่น ' + others + ' คน, CH ' + best.ch + ' มี ' + best.heroes + ')');
    } catch (e) { /* ignore */ }
  }
  setInterval(hopTick, 2000);

  // ---------- สถิติการฟาร์ม (นับตั้งแต่เริ่มนับ · เก็บในเครื่อง อยู่ข้ามการรีโหลดหน้า) ----------
  //  เงินได้/จ่ายแยกกัน (วาร์ป/ซ่อมไม่ไปหักยอดที่ได้) · EXP/Job EXP คิดข้ามเลเวลด้วยตารางของเกม · มอนจากตัวนับของเกม · รูนที่ได้เพิ่ม
  const statKey = () => 'ncdash_stats_' + (+W.__ncScreen || 0);
  let ST = null; try { ST = JSON.parse(W.localStorage.getItem(statKey()) || 'null'); } catch (e) { ST = null; }
  const statSave = () => { try { W.localStorage.setItem(statKey(), JSON.stringify(ST)); } catch (e) { /* ignore */ } };
  const runesOf = (p) => { const r = {}; for (const k of Object.keys(p.mats || {})) if (/^bl_rune_/.test(k)) r[k] = p.mats[k] | 0; return r; };
  function statTick() {
    try {
      const NC = W.NC, g = G_(), p = g && g.player; if (!p || !NC) return;
      if (NC.Online && NC.Online.enabled && !(NC.OnlineWorld && NC.OnlineWorld.ready)) return;
      const kill = (((NC.Lessons && NC.Lessons.state) || {}).ev || {}).kill | 0, name = p.name || '';
      const now = { lv: p.lv | 0, xp: Math.floor(p.xp || 0), jl: p.jobLv | 0, jx: Math.floor(p.jobXp || 0), job: p.job || '', c: Math.floor(p.coins || 0), r: runesOf(p), k: kill, map: g.mapId || '' };
      if (!ST || ST.name !== name || !ST.prev) { ST = { name, t0: Date.now(), kills: 0, xp: 0, jxp: 0, cin: 0, cout: 0, spend: {}, pend: [], runes: {}, prev: now }; return statSave(); }
      const P = ST.prev;
      let dx = 0;
      if (now.lv === P.lv) dx = now.xp - P.xp;
      else if (now.lv > P.lv && NC.xpNext) { dx = NC.xpNext(P.lv) - P.xp; for (let l = P.lv + 1; l < now.lv; l++) dx += NC.xpNext(l); dx += now.xp; }
      if (dx > 0) ST.xp += dx;
      let dj = 0;
      if (now.job === P.job) {
        if (now.jl === P.jl) dj = now.jx - P.jx;
        else if (now.jl > P.jl && NC.jobNext) { dj = NC.jobNext(P.jl, now.job) - P.jx; for (let l = P.jl + 1; l < now.jl; l++) dj += NC.jobNext(l, now.job); dj += now.jx; }
      }
      if (dj > 0) ST.jxp += dj;
      // เงินที่จ่าย แยกประเภท: แมพเปลี่ยนภายใน 8 วิ หลังเงินลด = วาร์ป · ระหว่างคราฟยา = คราฟยา · ระหว่างรอบขาย = ซ่อม/ซื้อ · นอกนั้น = อื่นๆ
      ST.spend = ST.spend || {}; ST.pend = ST.pend || [];
      const dc = now.c - P.c, tnow = Date.now();
      if (dc > 0) ST.cin += dc;
      else if (dc < 0) { ST.cout += -dc; ST.pend.push({ a: -dc, t: tnow, map: P.map, kind: job ? job.kind : '' }); }
      const moved = now.map !== P.map;
      ST.pend = ST.pend.filter((x) => {
        let cat = '';
        if (moved && tnow - x.t <= 8000) cat = 'warp';
        else if (tnow - x.t > 8000) cat = x.kind === 'refill' ? 'craft' : (x.kind === 'round' || x.kind === 'stash') ? 'repair' : 'other';
        if (!cat) return true;
        ST.spend[cat] = (ST.spend[cat] | 0) + x.a; return false;
      });
      if (now.k >= P.k) ST.kills += now.k - P.k;
      for (const k of Object.keys(now.r)) { const inc = now.r[k] - (P.r[k] | 0); if (inc > 0) ST.runes[k] = (ST.runes[k] | 0) + inc; }
      ST.prev = now; statSave();
    } catch (e) { /* ignore */ }
  }
  function statsOut() {
    if (!ST) return null;
    const M = (W.NC && W.NC.MATERIALS) || {};
    return { t0: ST.t0, kills: ST.kills, xp: ST.xp, jxp: ST.jxp, cin: ST.cin, cout: ST.cout, spend: Object.assign({}, ST.spend || {}, (ST.pend || []).length ? { wait: ST.pend.reduce((s, x) => s + x.a, 0) } : {}),
      runes: Object.keys(ST.runes).map((k) => ({ id: k, name: (M[k] && M[k].name) || k, n: ST.runes[k] })) };
  }
  setInterval(statTick, 2000);
  setInterval(warpFollow, 1000);

  if (W.__ncdashAuto) clearInterval(W.__ncdashAuto);
  W.__ncdashAuto = setInterval(autoFollow, 1000);

  if (W.__ncdashTimer) clearInterval(W.__ncdashTimer);  // วางซ้ำใน Console ได้ ไม่ซ้อนกัน
  // เลเวลอัพ / จ็อบเลเวลอัพ / เปลี่ยนอาชีพ → แจ้งเตือน (ส่งเป็น event ไปให้โปรแกรมส่งต่อ Discord/มือถือ)
  //  โปรแกรมรุ่นใหม่รับหัวข้อ 'level' (srvFeat) · รุ่นเก่ารับแค่ weight/round/potion → ส่งเป็น 'round' แทน และขึ้นต้นข้อความด้วยเลขเลเวลกันโดนตัวกันซ้ำ
  let lvPrev = null, srvFeat = [];
  function lvWatch(d) {
    if (!d || !d.name || !(d.lv > 0)) return;
    const now = { name: d.name, lv: d.lv | 0, jl: d.jobLv | 0, jn: String(d.jobName || '') }, was = lvPrev; lvPrev = now;
    if (!was || was.name !== now.name) return;   // เห็นครั้งแรก/เปลี่ยนตัวละคร = จำไว้เฉย ๆ
    const k = srvFeat.includes('level') ? 'level' : 'round';
    if (now.lv > was.lv && now.lv - was.lv <= 20) emit(k, 'Lv ' + now.lv + ' 🎉 เลเวลอัพ (จาก ' + was.lv + ')');
    if (now.jn && was.jn && now.jn !== was.jn) emit(k, 'อาชีพ ' + now.jn + ' 🧭 เปลี่ยนอาชีพ (จาก ' + was.jn + (now.jl ? ' · Job Lv ' + now.jl : '') + ')');
    else if (now.jl > was.jl && now.jl - was.jl <= 20) emit(k, 'Job Lv ' + now.jl + ' ⭐ จ็อบเลเวลอัพ ' + now.jn + ' (จาก ' + was.jl + ')');
  }
  W.__ncdashTimer = setInterval(() => { const d = read(); lvWatch(d); if (d) post('/api/report', { id, data: d, ev: takeEvents() }, (res) => { if (res && Array.isArray(res.feat)) srvFeat = res.feat; if (res && res.settings) cfg = res.settings; squadInfo = (res && res.squad) || null; oursList = (res && res.ours) || oursList; if (res && res.spot && typeof res.spot.map === 'string') srvSpot = res.spot; for (const c of (res && res.cmds) || []) runCmd(c); }); }, EVERY_MS);
})();
