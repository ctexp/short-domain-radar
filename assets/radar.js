/* Short-domain radar — shared front-end logic (no build step).
   Reads data/snapshot.json and renders the overview or a provider page.
   Page config comes from window.RADAR (set inline before this script). */
(function () {
  'use strict';

  var FEATURED2 = ['ai', 'go', 'tv', 'ok', 'me', 'my', 'hi', 'yo', 'dj', 'mc', 'io'];
  var FEATURED3 = ['app', 'web', 'dev', 'vip', 'pro', 'max', 'top', 'fun', 'hub', 'lab', 'sky', 'sun', 'neo', 'ace', 'zen'];

  var PROVIDERS = {
    freedns: { name: 'freedns.my', page: 'providers/freedns.html', zones: ['kz.ci', 'pvf.cc', 'xyz.ci'] },
    pfs: { name: 'PublicFreeSuffix（s.eus）', page: 'providers/pfs.html', zones: ['fs.kg', 'bg5.net', 'is-a.si'] },
    fjkg: { name: 'nic.fj.kg（Zerexa）', page: 'providers/fjkg.html', zones: ['fj.kg'] },
    furrydns: { name: 'FurryDNS（TransFur.io）', page: 'providers/furrydns.html', zones: ['xwx.me'] },
  };

  var cfg = window.RADAR || {};
  var snapshot = null;
  var currentZone = null;
  var query = '';

  function el(id) { return document.getElementById(id); }
  function fmtTime(iso) {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false }) + '（北京时间）';
    } catch (e) { return iso; }
  }
  function toast(msg) {
    var t = el('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t._timer);
    t._timer = setTimeout(function () { t.classList.remove('show'); }, 1600);
  }
  function copyDomain(domain) {
    function done() { toast('已复制 ' + domain); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(domain).then(done, function () { fallbackCopy(domain, done); });
    } else { fallbackCopy(domain, done); }
  }
  function fallbackCopy(text, done) {
    var ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(ta); done();
  }
  function chip(label, zone, extraClass) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip' + (extraClass ? ' ' + extraClass : '');
    b.textContent = label + '.' + zone;
    b.addEventListener('click', function () { copyDomain(label + '.' + zone); });
    return b;
  }
  function matchQuery(label) {
    return !query || label.indexOf(query) === 0;
  }

  function zoneStats(zone) {
    var z = (snapshot.zones || {})[zone];
    if (!z) return null;
    return {
      free2: z.free2 || [], free3: z.free3 || [],
      taken2: z.taken2Count || 0, taken3: z.taken3Count || 0,
      unknowns: z.unknowns || [],
    };
  }

  /* ---------- overview (index.html) ---------- */
  function renderOverview() {
    var wrap = el('providerCards');
    if (!wrap) return;
    wrap.textContent = '';
    Object.keys(PROVIDERS).forEach(function (id) {
      var p = PROVIDERS[id];
      var a = document.createElement('a');
      a.className = 'providercard';
      a.href = p.page;
      var title = document.createElement('div');
      title.className = 'pname';
      title.textContent = p.name;
      a.appendChild(title);
      var zones = document.createElement('div');
      zones.className = 'zones';
      p.zones.forEach(function (zone) {
        var row = document.createElement('div');
        var zn = document.createElement('span');
        zn.textContent = zone;
        var ct = document.createElement('b');
        var st = zoneStats(zone);
        ct.textContent = st ? ('二字母 ' + st.free2.length + ' · 三字母 ' + st.free3.length) : '暂无数据';
        row.appendChild(zn); row.appendChild(ct);
        zones.appendChild(row);
      });
      a.appendChild(zones);
      var go = document.createElement('div');
      go.className = 'small';
      go.textContent = '查看详情 →';
      a.appendChild(go);
      wrap.appendChild(a);
    });
    var scanned = el('scannedAt');
    if (scanned) scanned.textContent = fmtTime(snapshot.scannedAt);
  }

  /* ---------- provider page ---------- */
  function renderZoneCards() {
    var wrap = el('zoneCards');
    if (!wrap) return;
    wrap.textContent = '';
    cfg.zones.forEach(function (zone) {
      var st = zoneStats(zone);
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'zonecard' + (zone === currentZone ? ' active' : '');
      var name = document.createElement('div');
      name.className = 'zname';
      name.textContent = zone;
      b.appendChild(name);
      var num = document.createElement('div');
      num.className = 'bignum';
      num.innerHTML = '';
      var big = document.createElement('span');
      big.textContent = st ? st.free2.length : '—';
      var small = document.createElement('small');
      small.textContent = ' / 676 可注册二字母';
      num.appendChild(big); num.appendChild(small);
      b.appendChild(num);
      var line = document.createElement('div');
      line.className = 'countline';
      line.textContent = st ? ('可注册流行三字母 ' + st.free3.length + ' / 741') : '暂无数据';
      b.appendChild(line);
      b.addEventListener('click', function () { setZone(zone); });
      wrap.appendChild(b);
    });
  }

  function renderChanges() {
    var box = el('changesBody');
    if (!box) return;
    box.textContent = '';
    var changes = snapshot.changes;
    if (!changes) {
      box.textContent = '首次扫描，暂无对比数据。';
      box.className = 'empty';
      return;
    }
    var c = changes[currentZone];
    if (!c || (!c.newlyTaken2.length && !c.newlyFreed2.length && !c.newlyTaken3.length && !c.newlyFreed3.length)) {
      box.textContent = '本周无变化。';
      box.className = 'empty';
      return;
    }
    box.className = '';
    function group(title, labels, cls) {
      if (!labels.length) return;
      var h = document.createElement('h3');
      h.textContent = title + '（' + labels.length + '）';
      box.appendChild(h);
      var chips = document.createElement('div');
      chips.className = 'chips';
      labels.forEach(function (w) { chips.appendChild(chip(w, currentZone, cls)); });
      box.appendChild(chips);
    }
    group('新被注册的二字母', c.newlyTaken2, 'taken');
    group('新释放的二字母', c.newlyFreed2, 'freed');
    group('新被注册的三字母', c.newlyTaken3, 'taken');
    group('新释放的三字母', c.newlyFreed3, 'freed');
  }

  function renderFeatured() {
    var box = el('featuredBody');
    if (!box) return;
    box.textContent = '';
    var st = zoneStats(currentZone);
    if (!st) { box.textContent = '暂无数据。'; box.className = 'empty'; return; }
    box.className = '';
    var set2 = new Set(st.free2), set3 = new Set(st.free3);
    function group(title, list, set) {
      var hits = list.filter(function (w) { return set.has(w) && matchQuery(w); });
      if (!hits.length) return;
      var h = document.createElement('h3');
      h.textContent = title;
      box.appendChild(h);
      var chips = document.createElement('div');
      chips.className = 'chips';
      hits.forEach(function (w) { chips.appendChild(chip(w, currentZone)); });
      box.appendChild(chips);
    }
    group('精选二字母', FEATURED2, set2);
    group('精选三字母', FEATURED3, set3);
    if (!box.children.length) {
      box.textContent = query ? '没有匹配 "' + query + '" 的精选域名。' : '精选名单在当前区均已被注册。';
      box.className = 'empty';
    }
  }

  function renderLists() {
    var st = zoneStats(currentZone);
    function fill(id, labels) {
      var box = el(id);
      if (!box) return;
      box.textContent = '';
      var hits = (labels || []).filter(matchQuery);
      if (!hits.length) {
        box.textContent = query ? '没有匹配 "' + query + '" 的结果。' : '暂无数据。';
        box.className = 'empty';
        return;
      }
      box.className = 'chips';
      hits.forEach(function (w) { box.appendChild(chip(w, currentZone)); });
    }
    fill('list2', st ? st.free2 : []);
    fill('list3', st ? st.free3 : []);
    var c2 = el('count2'), c3 = el('count3');
    if (c2) c2.textContent = st ? '（' + st.free2.length + ' 个）' : '';
    if (c3) c3.textContent = st ? '（' + st.free3.length + ' 个）' : '';
  }

  function renderUnknowns() {
    var box = el('unknownsBody');
    if (!box) return;
    box.textContent = '';
    var st = zoneStats(currentZone);
    var unk = st ? st.unknowns.filter(matchQuery) : [];
    if (!unk.length) {
      box.textContent = query ? '没有匹配 "' + query + '" 的未核实域名。' : '无未核实域名。';
      box.className = 'empty';
      return;
    }
    box.className = 'chips';
    unk.forEach(function (w) { box.appendChild(chip(w, currentZone)); });
  }

  function renderProvider() {
    var scanned = el('scannedAt');
    if (scanned) scanned.textContent = fmtTime(snapshot.scannedAt);
    renderZoneCards();
    renderChanges();
    renderFeatured();
    renderLists();
    renderUnknowns();
  }

  function setZone(zone) {
    currentZone = zone;
    renderProvider();
  }

  function init() {
    var search = el('search');
    if (search) {
      search.addEventListener('input', function () {
        query = search.value.trim().toLowerCase().replace(/[^a-z]/g, '');
        renderFeatured(); renderLists(); renderUnknowns();
      });
    }
    fetch(cfg.snapshotPath || 'data/snapshot.json')
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (data) {
        snapshot = data;
        if (cfg.mode === 'overview') {
          renderOverview();
        } else {
          currentZone = (cfg.zones || [])[0];
          renderProvider();
        }
      })
      .catch(function () {
        snapshot = { scannedAt: null, zones: {}, changes: null };
        var scanned = el('scannedAt');
        if (scanned) scanned.textContent = '等待首次扫描同步';
        if (cfg.mode === 'overview') renderOverview();
        else { currentZone = (cfg.zones || [])[0]; renderProvider(); }
      });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else { init(); }
})();
