// รันในหน้าเกม: เลือกเซิร์ฟเวอร์ → เข้าตัวละคร (ฝังโดย main.js ทุกครั้งที่หน้าเกมโหลด)
(function (cfg) {
  const W = window;
  if (W.__ncAS) clearInterval(W.__ncAS);
  let t0 = Date.now(), qSeen = 0, qStart = Date.now(), qLast = -1; const log = (...a) => { console.log('[ncdash-auto]', ...a); try { (W.__ncAutoLog = W.__ncAutoLog || []).push(new Date().toISOString().slice(11, 19) + ' ' + a.join(' ')); } catch (e) { /* ignore */ } };
  const vis = (e) => !!e && e.getClientRects().length > 0;
  let lastAct = 0, srvTries = 0, charTries = 0, chTries = 0, srvSkip = false;
  const stop = (why) => { clearInterval(W.__ncAS); W.__ncAS = 0; log(why); };
  // ด่านยืนยันว่าไม่ใช่บอท (Cloudflare Turnstile / ตัวตรวจของเกม) ขึ้นอยู่ → ผู้ใช้ต้องติ๊กเอง: ระบบแค่รอ ไม่นับเวลา ไม่รีโหลด ไม่แตะด่าน
  const humanCheck = () => {
    try {
      if ([...document.querySelectorAll('iframe')].some((f) => /challenges\.cloudflare\.com|turnstile/i.test(f.src || '') && f.getClientRects().length)) return true;
      const box = document.querySelector('.cf-turnstile, [id^="cf-chl"], [class*="captcha" i]');
      if (box && box.getClientRects().length && /บอท|ยืนยัน|verify|human/i.test(box.textContent || box.className || '')) return true;
    } catch (e) { /* ignore */ }
    return false;
  };
  let hcSaid = 0;
  // ---- reconnect: เคยเข้าเกมแล้ว (จำใน sessionStorage อยู่ข้ามการรีโหลด) แต่หลุด/ล็อกอินไม่ผ่าน → รีโหลดหน้าเกมแล้วเข้าใหม่เอง ----
  //  เกมบอกว่าจะต่อเอง แต่บางครั้งค้างหน้า "หลุดการเชื่อมต่อ" เป็นชั่วโมง · รอ 60 วิ ก่อน (ไม่นับตอนย้ายแชแนล)
  //  เข้าไม่ได้ซ้ำ ๆ (เซิร์ฟเวอร์ล่ม) → รอนานขึ้นทีละเท่า 1, 2, 4 … สูงสุด 10 นาที · โหมดวนอัตโนมัติจำไว้ในเครื่อง พาไปฟาร์มต่อเอง
  const SS = W.sessionStorage, RK = 'ncdash_reconnect';
  const rs = () => { try { return JSON.parse(SS.getItem(RK) || 'null') || {}; } catch (e) { return {}; } };
  const rsSet = (o) => { try { SS.setItem(RK, JSON.stringify(o)); } catch (e) { /* ignore */ } };
  function reloadLater(why) {
    const r = rs(); if (!r.wasIn) return false;
    const n = (r.fails | 0) + 1, wait = Math.min(600000, 60000 * Math.pow(2, n - 1));
    rsSet(Object.assign(r, { fails: n }));
    log(why, '→ รีโหลดหน้าเกมเพื่อเข้าใหม่ใน', Math.round(wait / 1000), 'วิ (ครั้งที่', n + ')');
    clearTimeout(W.__ncRL); W.__ncRL = setTimeout(() => { try { if (!(W.NC && W.NC.OnlineWorld && W.NC.OnlineWorld.ready)) W.location.reload(); } catch (e) { /* ignore */ } }, wait);
    return true;
  }
  function watchDrop() {
    if (W.__ncWD) clearInterval(W.__ncWD);
    let down = 0;
    W.__ncWD = setInterval(() => {
      try {
        const NC = W.NC, ok = NC && NC.OnlineWorld && NC.OnlineWorld.ready;
        const moving = NC && ((NC.OnlineChannels && NC.OnlineChannels.busy) || NC.Online.moving || NC.Online.status === 'channel');
        if (ok || moving) { if (down && ok) log('ต่อกลับได้แล้ว'); down = 0; if (ok) rsSet({ wasIn: true, fails: 0 }); return; }
        if (humanCheck()) { if (down) down = Date.now(); return; }   // ด่านยืนยันตัวตนขึ้นอยู่ → ไม่รีโหลด รอผู้เล่นติ๊ก
        if (!down) { down = Date.now(); const d = NC && NC.Online && NC.Online.lastDrop; log('หลุดการเชื่อมต่อ', d && d.words ? '(' + d.words + ')' : '', '· รอเกมต่อเอง 60 วิ'); }
        if (Date.now() - down > 60000) { clearInterval(W.__ncWD); W.__ncWD = 0; log('เกมไม่ต่อกลับเองใน 60 วิ → รีโหลดหน้าเกม'); W.location.reload(); }
      } catch (e) { /* ignore */ }
    }, 5000);
  }
  // เข้าเกมแล้วตรวจแชแนลจริง (NC.OnlineChannels.current) ถ้าไม่ตรงที่ตั้งไว้ (เกมพาไป CH อื่นเพราะเต็ม/เพิ่งออกจากเกม/เพิ่งย้าย) → ย้ายเองด้วยระบบย้ายแชนแนลของเกม ลองซ้ำทุก 15 วิ นานสุด 10 นาที
  function fixChannel(want) {
    if (!want || W.__ncCH) return;
    const t1 = Date.now(); let lastWhy = '', lastTry = 0;
    W.__ncCH = setInterval(async () => {
      try {
        const NC = W.NC, C = NC && NC.OnlineChannels;
        if (Date.now() - t1 > 600000) { clearInterval(W.__ncCH); return log('ย้ายแชแนลไม่สำเร็จภายใน 10 นาที'); }
        if (!C || !C.current || !NC.OnlineWorld || !NC.OnlineWorld.ready) return;
        const cur = C.current(), w = String(want);
        if (!cur) return;
        if (cur === w) { clearInterval(W.__ncCH); return log('อยู่ CH', w, 'ตรงตามที่ตั้งไว้'); }
        if (C.busy || Date.now() - lastTry < 15000) return;
        const why = C.why(w);
        if (why) { if (why !== lastWhy) { lastWhy = why; log('ยังย้ายไป CH', w, 'ไม่ได้:', why, '(อยู่ CH', cur + ')'); } return; }
        lastTry = Date.now(); log('อยู่ CH', cur, 'ไม่ตรง → ย้ายไป CH', w);
        await C.to(w);
      } catch (e) { log('ย้ายแชแนล error', e.message); }
    }, 5000);
  }
  W.__ncAS = setInterval(() => {
    try {
      const NC = W.NC;
      if (!NC || !NC.OnlineServers || !NC.OnlineLobby) return;
      if (humanCheck()) { t0 = Date.now(); lastAct = Date.now(); if (Date.now() - hcSaid > 60000) { hcSaid = Date.now(); log('รอผู้เล่นติ๊กยืนยันว่าไม่ใช่บอท (Cloudflare) — ติ๊กเสร็จแล้วจะเข้าเกมต่อเอง'); } return; }
      if (Date.now() - t0 > 150000) { stop('หมดเวลา (ล็อกอินหรือยัง? ลองเลือกเองในหน้าเกม)'); reloadLater('เข้าเกมใหม่ไม่สำเร็จ'); return; }
      if (NC.OnlineWorld && NC.OnlineWorld.ready) { stop('เข้าเกมแล้ว'); rsSet({ wasIn: true, fails: 0 }); fixChannel(+cfg.channel | 0); watchDrop(); return; }
      if (Date.now() - lastAct < 1500) return;

      // 1) เซิร์ฟเวอร์
      const want = String(cfg.server || '').trim();
      const cur = String(NC.OnlineServers.currentName() || '').trim().toLowerCase(), wl = want.toLowerCase();
      const near = (x, y) => { if (x === y) return true; if (Math.abs(x.length - y.length) > 2) return false; let i = 0; while (i < x.length && i < y.length && x[i] === y[i]) i++; let j = 0; while (j < x.length - i && j < y.length - i && x[x.length - 1 - j] === y[y.length - 1 - j]) j++; return Math.max(x.length, y.length) - i - j <= 2; };
      if (want && !srvSkip && !near(cur, wl)) {
        if (srvTries > 8) { log('เลือกเซิร์ฟเวอร์', want, 'ไม่สำเร็จ (พิมพ์ชื่อผิดหรือไม่มีเซิร์ฟเวอร์นี้) → เข้าตัวละครในเซิร์ฟเวอร์ปัจจุบัน', NC.OnlineServers.currentName()); srvSkip = true; return; }
        const cards = [...document.querySelectorAll('[data-a="card"]')].filter(vis);
        const norm = (x) => String(x || '').trim().toLowerCase();
        const dist = (a, b) => { const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; };   // ชื่อพิมพ์ผิดนิดหน่อย (เช่น Startdust → Stardust) ก็จับคู่ได้
        const card = cards.find((c) => { const n = c.querySelector('.ss-nm, b.th'); return n && norm(n.textContent) === norm(want); }) || cards.find((c) => { const n = c.querySelector('.ss-nm, b.th'); return n && dist(norm(n.textContent), norm(want)) <= 2; });
        if (card) {
          const go = document.querySelector('.ss-go');
          if (!card.__ncPicked) { card.click(); card.__ncPicked = true; lastAct = Date.now(); return; }
          if (go && vis(go)) { srvTries++; lastAct = Date.now(); log('ยืนยันเซิร์ฟเวอร์', want); go.click(); }
          return;
        }
        // เปิดหน้าต่างเลือกเซิร์ฟเวอร์ (ปุ่ม/ป้าย "เซิร์ฟเวอร์: …" หรือ "เปลี่ยนเซิร์ฟเวอร์")
        const opener = document.querySelector('[title="เปลี่ยนเซิร์ฟเวอร์"],[aria-label="เปลี่ยนเซิร์ฟเวอร์"]')
          || [...document.querySelectorAll('button,[role="button"],[data-a]')].filter(vis).find((e) => /^(เปลี่ยน)?เซิร์ฟเวอร์\s*:/.test(e.textContent.trim()) || e.textContent.trim() === 'เปลี่ยนเซิร์ฟเวอร์');
        if (opener) { srvTries++; lastAct = Date.now(); log('เปิดหน้าเลือกเซิร์ฟเวอร์'); opener.click(); }
        return;
      }

      // เซิร์ฟเวอร์เต็ม → เกมต่อคิวและลองเข้าเองทุก ~10 วินาที (ที่นั่งหายถ้าเงียบเกิน 45 วิ)
      // ห้ามกดเข้าซ้ำ/ห้ามหมดเวลา — รอจนคิวหมดแล้วค่อยเลือกตัวละคร
      const bt = (document.body && document.body.innerText) || '';
      const qm = bt.match(/คิวที่\s*(\d+)/);   // ดูเฉพาะ "คิวที่ N" (คำว่า เซิร์ฟเวอร์เต็ม อย่างเดียวอาจเป็นป้ายในรายการเซิร์ฟเวอร์)
      if (qm) {
        const qn = +qm[1];
        if (qn !== qLast) { qLast = qn; qStart = Date.now(); }        // คิวยังขยับ → รอต่อได้เรื่อยๆ
        if (Date.now() - qStart < 600000) {                            // คิวไม่ขยับเกิน 10 นาที = ค้าง → ปล่อยให้ลองเข้าใหม่
          if (Date.now() - qSeen > 30000) log('ติดคิวเข้าเซิร์ฟเวอร์ คิวที่', qn, '— รอ ไม่กดซ้ำ (กดซ้ำจะเสียคิว)');
          qSeen = Date.now(); t0 = Date.now(); charTries = 0; lastAct = Date.now(); W.__ncQueue = qn; return;
        }
        if (Date.now() - qSeen > 30000) { qSeen = Date.now(); log('คิวที่', qn, 'ไม่ขยับเกิน 10 นาที → ลองเข้าใหม่'); }
      } else W.__ncQueue = 0;

      // 2) ตัวละคร (ต้องล็อกอินไว้แล้ว)
      const S = NC.OnlineLobby.slots, list = S && S.slots;
      if (!list) return;                            // ยังไม่ล็อกอิน/ยังโหลดไม่เสร็จ
      const st = NC.Online && NC.Online.status;
      if (st && st !== 'ready') { lastAct = Date.now() - 800; return; }   // กำลังเชื่อมต่อ/เข้าเกมอยู่ ยังไม่นับครั้งที่ลอง (เดิมนับทุก 1.5 วิ ทำให้หมดครั้งก่อนหน้าล็อบบี้พร้อม)
      if (charTries > 10) { stop('เข้าตัวละครไม่สำเร็จ'); reloadLater('เข้าตัวละครไม่สำเร็จ'); return; }
      const pick = list[cfg.char] && !list[cfg.char].empty ? cfg.char : list.findIndex((x) => x && !x.empty);
      if (pick < 0) return stop('ไม่มีตัวละครในเซิร์ฟเวอร์นี้');
      // แชแนล (CH) เดียวกันทุกจอ: ตั้งค่าที่แถบเลือกแชแนลของหน้าเลือกตัวละครก่อนกดเข้า (เกมเก็บเป็น "ความต้องการ" ถ้าเต็ม/เพิ่งย้าย จะพาเข้า CH อื่นแทน)
      const wantCh = +cfg.channel | 0;
      if (wantCh > 0) {
        const O = NC.Online, key = O && O.origin !== undefined ? 'nightcamp.online.chpick2:' + O.origin : '';
        const have = () => { try { return String(O.store.get(key, '') || ''); } catch (e) { return ''; } };
        if (have() !== String(wantCh)) {
          const sel = document.querySelector('.cs-ch');
          if (sel && sel.options.length > wantCh) { sel.value = String(wantCh); sel.dispatchEvent(new Event('change', { bubbles: true })); }
          if (have() !== String(wantCh) && key) { try { O.store.set(key, String(wantCh)); } catch (e) { /* ignore */ } }
          if (sel && sel.options.length > wantCh) { sel.value = String(wantCh); }
          if (!sel && chTries++ < 4) { lastAct = Date.now(); return; }   // แถบเลือกแชแนลยังไม่ขึ้น รอสักครู่
          log('ตั้งแชแนล CH', wantCh, have() === String(wantCh) ? 'แล้ว' : '(ตั้งไม่สำเร็จ เข้าอัตโนมัติ)');
          lastAct = Date.now(); if (have() === String(wantCh)) return;
        }
      }
      try { log('สถานะ', st, '· ช่อง CH ที่เลือก', (document.querySelector('.cs-ch') || {}).value, '· slots', JSON.stringify(list.map((x) => x && !x.empty))); } catch (e) { /* ignore */ }
      charTries++; lastAct = Date.now() + 6000;   // ลองใหม่ทุก ~7.5 วิ
      log('เข้าตัวละครช่อง', pick + 1, '(ครั้งที่', charTries + ')');
      NC.OnlineLobby.pick(pick);
      NC.OnlineLobby.act(pick);
    } catch (e) { log('error', e.message); }
  }, 700);
})(__NC_CFG__);
