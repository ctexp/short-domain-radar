/* Short-domain radar — shared front-end logic (no build step).
   Reads data/snapshot.json and renders the overview or a provider page.
   Page config comes from window.RADAR (set inline before this script). */
(function () {
  'use strict';

  var FEATURED2 = ['go', 'tv', 'me', 'my', 'hi', 'yo', 'dj', 'mc'];
  var FEATURED3 = ['vip', 'pro', 'max', 'top', 'fun', 'hub', 'lab', 'sky', 'sun', 'neo', 'ace', 'zen', 'art', 'fox', 'lux', 'one', 'ray', 'rex'];
  var FEATURED4 = ['aura', 'byte', 'cafe', 'code', 'cool', 'cube', 'dawn', 'echo', 'edge', 'film', 'flow', 'flux', 'fork', 'game', 'glow', 'halo', 'hero', 'icon', 'idea', 'jade', 'jazz', 'kiwi', 'leaf', 'life', 'link', 'lofi', 'luna', 'mint', 'mode', 'moon', 'muse', 'neon', 'nest', 'nova', 'peak', 'play', 'pure', 'rain', 'rise', 'ruby', 'sage', 'salt', 'sand', 'seed', 'snow', 'solo', 'soul', 'star', 'sync', 'tech', 'tide', 'time', 'tone', 'tree', 'tune', 'vibe', 'view', 'void', 'wave', 'wind', 'wish', 'work', 'zero', 'zone'];
  var LEN_NAMES = { 2: '二字母', 3: '三字母', 4: '四字母' };
  var LEN_DESC = { 2: '可注册二字母', 3: '可注册流行三字母', 4: '可注册流行四字母' };

  var PROVIDERS = {
    freedns: { name: 'freedns.my', page: 'providers/freedns.html', zones: ['kz.ci', 'pvf.cc', 'xyz.ci', 'nl0.net'] },
    dnshe: { name: 'DNSHE', page: 'providers/dnshe.html', zones: ['bbroot.com', 'l.cd', 'bot.cd'] },
    pfs: { name: 'PublicFreeSuffix（s.eus）', page: 'providers/pfs.html', zones: ['fs.kg', 'bg5.net', 'is-a.si'] },
    fjkg: { name: 'nic.fj.kg（Zerexa）', page: 'providers/fjkg.html', zones: ['fj.kg'] },
    furrydns: { name: 'FurryDNS（TransFur.io）', page: 'providers/furrydns.html', zones: ['xwx.me', 'furry.biz'] },
    yunamo: { name: 'Yunamo（NodeLoc）', page: 'providers/yunamo.html', zones: ['loc.cc', 'gv.uy'] },
    wwxx: { name: 'DNS WWXX', page: 'providers/wwxx.html', zones: ['wwxx.uk', 'kk5.uk'] },
  };
  var PROVIDER_ORDER = ['freedns', 'dnshe', 'pfs', 'fjkg', 'furrydns', 'yunamo', 'wwxx'];
  var EVIDENCE = {
    freedns: { label: '公开名单筛选', cls: 'evidence-list', text: '使用 freedns.my 公开注册名单交叉筛选；可能不覆盖 DNSHE 的隐藏注册名。' },
    dnshe: { label: 'DNS 候选，需人工核验', cls: 'evidence-dns', text: '定时扫描未批量调用 WHOIS；请在 DNSHE 页面主动查询。' },
    pfs: { label: 'DNS 候选，需人工核验', cls: 'evidence-dns', text: '使用 DNS 与保留词表筛选，未做全量注册库核验。' },
    fjkg: { label: 'WHOIS/API 已核验', cls: 'evidence-api', text: 'DNS 候选已通过 Zerexa availability API 二次核验。' },
    furrydns: { label: 'DNS 候选，需人工核验', cls: 'evidence-dns', text: '定时扫描主要依据 DNS；注册前请使用 FurryDNS WHOIS。' },
    yunamo: { label: 'WHOIS/API 已核验', cls: 'evidence-api', text: 'DNS 候选已通过 Yunamo 公开 WHOIS 二次核验。' },
    wwxx: { label: 'WHOIS/API 已核验', cls: 'evidence-api', text: 'wwxx.uk、kk5.uk 均使用 WWXX 公开 availability API 核验。' },
  };

  var cfg = window.RADAR || {};
  var snapshot = null;
  var overrides = {};
  var currentZone = null;
  var query = '';

  function el(id) { return document.getElementById(id); }
  function fmtTime(iso) {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false }) + '（北京时间）';
    } catch (e) { return iso; }
  }
  function toast(msg, whoisDomain) {
    var t = el('toast');
    if (!t) return;
    t.textContent = '';
    var span = document.createElement('span');
    span.textContent = msg;
    t.appendChild(span);
    if (whoisDomain && cfg.whoisUrl) {
      var a = document.createElement('a');
      a.href = cfg.whoisUrl + encodeURIComponent(whoisDomain);
      a.target = '_blank';
      a.rel = 'noopener';
      a.className = 'toast-link';
      a.textContent = '官方核验 ↗';
      t.appendChild(a);
    }
    t.classList.add('show');
    clearTimeout(t._timer);
    t._timer = setTimeout(function () { t.classList.remove('show'); }, whoisDomain && cfg.whoisUrl ? 3800 : 1600);
  }
  function copyDomain(domain) {
    function done() { toast('已复制 ' + domain, domain); }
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

  function isSuppressed(label, zone) {
    var item = overrides[label + '.' + zone];
    return item && item.status === 'registered';
  }

  function availableLabels(labels, zone) {
    return (labels || []).filter(function (label) { return !isSuppressed(label, zone); });
  }

  function zoneStats(zone) {
    var z = (snapshot.zones || {})[zone];
    if (!z) return null;
    return {
      lengths: z.lengths || [2, 3],
      free2: availableLabels(z.free2, zone),
      free3: availableLabels(z.free3, zone),
      free4: availableLabels(z.free4, zone),
      taken2: z.taken2Count || 0, taken3: z.taken3Count || 0, taken4: z.taken4Count || 0,
      total2: z.total2 || 676, total3: z.total3 || 741, total4: z.total4 || 0,
      unknowns: availableLabels(z.unknowns, zone),
      verification: z.verification || null,
    };
  }

  /* ---------- overview (index.html) ---------- */
  function renderOverview() {
    var wrap = el('providerCards');
    if (!wrap) return;
    wrap.textContent = '';
    PROVIDER_ORDER.forEach(function (id) {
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
        ct.textContent = st
          ? st.lengths.map(function (len) { return LEN_NAMES[len] + ' ' + st['free' + len].length; }).join(' · ')
          : '暂无数据';
        row.appendChild(zn); row.appendChild(ct);
        zones.appendChild(row);
      });
      a.appendChild(zones);
      var go = document.createElement('div');
      go.className = 'card-go';
      go.textContent = '查看详情 →';
      a.appendChild(go);
      wrap.appendChild(a);
    });
    var scanned = el('scannedAt');
    if (scanned) scanned.textContent = fmtTime(snapshot.scannedAt);
    renderOverviewFeatured();
  }

  function renderFeaturedPage() {
    var scanned = el('scannedAt');
    if (scanned) scanned.textContent = fmtTime(snapshot.scannedAt);
    renderChangePanels();
    renderOverviewFeatured();
  }

  function renderChangePanels() {
    var freedList = el('freed-list');
    var takenList = el('taken-list');
    if (!freedList || !takenList) return;
    var freedCount = el('freed-count');
    var takenCount = el('taken-count');
    var freedNext = el('freed-next');
    var takenNext = el('taken-next');
    var grouped = { freed: [], taken: [] };
    var providerForZone = {};
    PROVIDER_ORDER.forEach(function (id) { PROVIDERS[id].zones.forEach(function (zone) { providerForZone[zone] = PROVIDERS[id].name; }); });
    Object.entries(snapshot.changes || {}).forEach(function (entry) {
      var zone = entry[0], change = entry[1] || {};
      [2, 3, 4].forEach(function (len) {
        var taken = change['newlyTaken' + len] || [];
        var freed = change['newlyFreed' + len] || [];
        taken.forEach(function (label) { grouped.taken.push({ label: label, zone: zone, provider: providerForZone[zone] }); });
        freed.forEach(function (label) { grouped.freed.push({ label: label, zone: zone, provider: providerForZone[zone] }); });
      });
    });
    function sortChanges(items) {
      return items.sort(function (a, b) { return a.label.length - b.label.length || a.label.localeCompare(b.label); });
    }
    function setupPanel(items, listEl, countEl, nextBtn, type, emptyText) {
      var batchSize = 10;
      var page = 0;
      items = sortChanges(items);
      countEl.textContent = items.length ? '共 ' + items.length + ' 个' : '暂无变化';
      function renderBatch() {
        listEl.textContent = '';
        if (!items.length) {
          listEl.textContent = emptyText;
          listEl.className = 'change-chips empty';
          nextBtn.hidden = true;
          return;
        }
        listEl.className = 'change-chips';
        items.slice(page * batchSize, page * batchSize + batchSize).forEach(function (item) {
          listEl.appendChild(chip(item.label, item.zone, type === 'taken' ? 'taken' : 'freed'));
        });
        nextBtn.hidden = items.length <= batchSize;
        nextBtn.textContent = page * batchSize + batchSize < items.length ? '换一批 →' : '回到第一批 ↺';
      }
      nextBtn.onclick = function () {
        page = page * batchSize + batchSize < items.length ? page + 1 : 0;
        renderBatch();
      };
      renderBatch();
    }
    setupPanel(grouped.freed, freedList, freedCount, freedNext, 'freed', '最近一次扫描没有释放的域名。');
    setupPanel(grouped.taken, takenList, takenCount, takenNext, 'taken', '最近一次扫描没有新注册的域名。');
  }

  function renderOverviewFeatured() {
    var box = el('overviewFeatured');
    if (!box) return;
    box.textContent = '';
    var zones = Object.keys(snapshot.zones || {});
    if (!zones.length) {
      box.textContent = window.location.protocol === 'file:'
        ? '请通过本地 HTTP 服务或已部署站点访问（file:// 协议无法加载 snapshot.json）。'
        : '暂无数据。';
      box.className = 'empty';
      return;
    }
    box.className = '';
    var groups = {
      'evidence-api': { title: 'WHOIS/API 已核验', description: '这些推荐经过服务商注册接口二次确认，可信度相对更高。' },
      'evidence-dns': { title: 'DNS 候选，需人工核验', description: '这些名称只通过 DNS 和排除词筛选，没有全量注册库核验；注册前请进入对应 provider 页面查询。' },
      'evidence-list': { title: '公开名单筛选', description: '这些名称经过服务商公开注册名单交叉筛选，但公开名单可能存在覆盖范围限制，仍建议注册前复核。' },
    };
    var buckets = { 'evidence-api': {}, 'evidence-dns': {}, 'evidence-list': {} };
    // Keep all seven providers / seventeen zones in the overview, grouped by evidence level.
    PROVIDER_ORDER.forEach(function (id) {
      var p = PROVIDERS[id];
      p.zones.forEach(function (zone) {
        var st = zoneStats(zone);
        if (!st) return;
        var hits = [];
        if (st.lengths.indexOf(2) !== -1) {
          var s2 = new Set(st.free2);
          FEATURED2.forEach(function (w) { if (s2.has(w)) hits.push(w); });
        }
        if (st.lengths.indexOf(3) !== -1) {
          var s3 = new Set(st.free3);
          FEATURED3.forEach(function (w) { if (s3.has(w)) hits.push(w); });
        }
        if (st.lengths.indexOf(4) !== -1) {
          var s4 = new Set(st.free4);
          FEATURED4.forEach(function (w) { if (s4.has(w)) hits.push(w); });
        }
        var evidence = EVIDENCE[id];
        if (!hits.length || !evidence || !buckets[evidence.cls]) return;
        buckets[evidence.cls][zone] = { provider: p.name, hits: hits };
      });
    });
    var totalHits = 0;
    Object.keys(groups).forEach(function (key) {
      var section = document.createElement('section');
      section.className = 'evidence-group ' + key;
      var heading = document.createElement('h2');
      heading.textContent = groups[key].title;
      section.appendChild(heading);
      var desc = document.createElement('p');
      desc.className = 'small evidence-group-description';
      desc.textContent = groups[key].description;
      section.appendChild(desc);
      var zones = Object.keys(buckets[key]);
      if (!zones.length) {
        var empty = document.createElement('p');
        empty.className = 'empty evidence-group-empty';
        empty.textContent = '当前没有符合条件的推荐。';
        section.appendChild(empty);
      } else {
        zones.forEach(function (zone) {
          var item = buckets[key][zone];
          var h = document.createElement('h3');
          h.textContent = zone + '（' + item.provider + '）';
          section.appendChild(h);
          var chips = document.createElement('div');
          chips.className = 'chips';
          item.hits.forEach(function (w) { chips.appendChild(chip(w, zone)); });
          section.appendChild(chips);
          totalHits += item.hits.length;
        });
      }
      box.appendChild(section);
    });
    if (!totalHits) {
      box.textContent = '精选名单在所有区均已被注册。';
      box.className = 'empty';
    }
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
      var primary = st ? st.lengths[0] : 2;
      var big = document.createElement('span');
      big.textContent = st ? st['free' + primary].length : '—';
      var small = document.createElement('small');
      small.textContent = st ? (' / ' + st['total' + primary] + ' ' + LEN_DESC[primary]) : '';
      num.appendChild(big); num.appendChild(small);
      b.appendChild(num);
      var line = document.createElement('div');
      line.className = 'countline';
      if (!st) {
        line.textContent = '暂无数据';
      } else if (st.lengths.length > 1) {
        line.textContent = st.lengths.slice(1).map(function (len) {
          return LEN_DESC[len] + ' ' + st['free' + len].length + ' / ' + st['total' + len];
        }).join(' · ');
      } else {
        line.textContent = '仅支持' + LEN_NAMES[primary];
      }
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
    var hasAny = c && [2, 3, 4].some(function (len) {
      return (c['newlyTaken' + len] && c['newlyTaken' + len].length) ||
             (c['newlyFreed' + len] && c['newlyFreed' + len].length);
    });
    if (!hasAny) {
      box.textContent = '本次无变化。';
      box.className = 'empty';
      return;
    }
    box.className = '';
    function group(title, labels, cls) {
      if (!labels || !labels.length) return;
      var h = document.createElement('h3');
      h.textContent = title + '（' + labels.length + '）';
      box.appendChild(h);
      var chips = document.createElement('div');
      chips.className = 'chips';
      labels.forEach(function (w) { chips.appendChild(chip(w, currentZone, cls)); });
      box.appendChild(chips);
    }
    group('新变为不可用的二字母（已注册或被保留）', c.newlyTaken2, 'taken');
    group('新释放的二字母', c.newlyFreed2, 'freed');
    group('新变为不可用的三字母（已注册或被保留）', c.newlyTaken3, 'taken');
    group('新释放的三字母', c.newlyFreed3, 'freed');
    group('新变为不可用的四字母（已注册或被保留）', c.newlyTaken4, 'taken');
    group('新释放的四字母', c.newlyFreed4, 'freed');
  }

  function renderFeatured() {
    var box = el('featuredBody');
    if (!box) return;
    box.textContent = '';
    var st = zoneStats(currentZone);
    if (!st) { box.textContent = '暂无数据。'; box.className = 'empty'; return; }
    box.className = '';
    function group(title, list, freeArr) {
      var set = new Set(freeArr);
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
    if (st.lengths.indexOf(2) !== -1) group('精选二字母', FEATURED2, st.free2);
    if (st.lengths.indexOf(3) !== -1) group('精选三字母', FEATURED3, st.free3);
    if (st.lengths.indexOf(4) !== -1) group('精选四字母', FEATURED4, st.free4);
    if (!box.children.length) {
      box.textContent = query ? '没有匹配 "' + query + '" 的精选域名。' : '精选名单在当前区均已被注册。';
      box.className = 'empty';
    }
  }

  function renderLists() {
    var st = zoneStats(currentZone);
    function fill(len, id, labels) {
      var card = el('card' + len);
      var enabled = !st || st.lengths.indexOf(len) !== -1;
      if (card) card.style.display = enabled ? '' : 'none';
      if (!enabled) return;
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
    fill(2, 'list2', st ? st.free2 : []);
    fill(3, 'list3', st ? st.free3 : []);
    fill(4, 'list4', st ? st.free4 : []);
    var c2 = el('count2'), c3 = el('count3'), c4 = el('count4');
    if (c2) c2.textContent = st ? '（' + st.free2.length + ' 个）' : '';
    if (c3) c3.textContent = st ? '（' + st.free3.length + ' 个）' : '';
    if (c4) c4.textContent = st ? '（' + st.free4.length + ' 个）' : '';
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

  function renderVerification() {
    var box = el('verificationBody');
    if (!box) return;
    var v = cfg.verification || {};
    var st = zoneStats(currentZone);
    box.textContent = '';
    box.className = '';
    var p = document.createElement('p');
    p.className = 'muted';
    if (v.mode === 'provider-api') {
      if (!st || !st.verification) {
        p.textContent = '当前页面已配置 ' + (v.method || '服务商接口') + ' 二次核验，但当前快照尚未包含该校验结果；请等待下一次扫描或重新扫描。';
      } else {
        var checked = st.verification.checked;
        var registered = st.verification.registered;
        var unknown = st.verification.unknown;
        p.textContent = '当前区采用 ' + (v.method || '服务商接口') + ' 对 DNS 候选进行二次核验；通过核验的名单才显示为空闲。' +
          '本次核验 ' + checked + ' 个候选，过滤已注册 ' + registered + ' 个，未核实 ' + unknown + ' 个。';
      }
    } else if (v.mode === 'public-list') {
      p.textContent = '当前区采用 DNS + 服务商公开名单交叉核对；公开名单之外的注册但无 DNS 记录域名仍可能漏检，注册前建议使用官方 WHOIS 再确认。';
    } else {
      p.textContent = '当前区目前采用 DNS + 排除表判断，尚未接入可供定时任务使用的服务商注册库接口；页面上的空闲名单属于 DNS 候选，不等同于注册页面最终确认。';
    }
    box.appendChild(p);
    if (v.url) {
      var a = document.createElement('a');
      a.href = v.url;
      a.target = '_blank';
      a.rel = 'noopener';
      a.textContent = v.label || '打开官方核验入口 ↗';
      box.appendChild(a);
    }
  }

  function loadOverrides() {
    var zones = (cfg.zones || []).join(',');
    return fetch('/api/overrides?zones=' + encodeURIComponent(zones))
      .then(function (response) { if (!response.ok) throw new Error('HTTP ' + response.status); return response.json(); })
      .then(function (data) { overrides = data.overrides || {}; })
      .catch(function () { overrides = {}; });
  }

  function initDomainQuery() {
    var form = el('queryForm');
    var input = el('queryInput');
    var zoneSelect = el('queryZone');
    var resultBox = el('queryResult');
    if (!form || !input || !zoneSelect || !resultBox || !cfg.query) return;

    zoneSelect.textContent = '';
    (cfg.query.zones || []).forEach(function (zone) {
      var option = document.createElement('option');
      option.value = zone;
      option.textContent = '.' + zone;
      zoneSelect.appendChild(option);
    });

    function showResult(message, cls) {
      resultBox.textContent = message;
      resultBox.className = 'query-result ' + (cls || '');
    }

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var button = form.querySelector('button[type="submit"]');
      var raw = input.value.trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0];
      var zone = zoneSelect.value;
      if (!raw) { showResult('请输入想查询的域名。', 'error'); return; }
      var domain = raw.indexOf('.') === -1 ? raw + '.' + zone : raw;
      if (!/^[a-z0-9-]+\.[a-z0-9.-]+$/.test(domain)) {
        showResult('请输入合法域名，例如 hello.' + zone + '。', 'error');
        return;
      }
      if (button) { button.disabled = true; button.textContent = '查询中…'; }
      showResult('正在查询服务商注册库…', 'loading');
      fetch('/api/check', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ domain: domain }),
      })
        .then(function (response) {
          return response.json().then(function (data) { return { ok: response.ok, status: response.status, data: data }; });
        })
        .then(function (reply) {
          if (!reply.ok) {
            resultBox.textContent = reply.data.error || '查询失败，请稍后重试。';
            resultBox.className = 'query-result ' + (reply.status === 429 ? 'limit' : 'error');
            if (reply.data.officialUrl) {
              var officialLink = document.createElement('a');
              officialLink.href = reply.data.officialUrl;
              officialLink.target = '_blank';
              officialLink.rel = 'noopener';
              officialLink.textContent = '打开官方页面复核 ↗';
              resultBox.appendChild(document.createTextNode(' '));
              resultBox.appendChild(officialLink);
            }
            return;
          }
          var data = reply.data;
          var text = data.status === 'available'
            ? '✓ ' + data.domain + '：服务商当前返回可注册'
            : data.status === 'unavailable'
              ? '⚠ ' + data.domain + '：服务商当前返回不可申请'
              : data.status === 'unknown'
                ? '？ ' + data.domain + '：' + (data.message || '当前无法确认是否可注册')
                : '✕ ' + data.domain + '：服务商当前返回已注册';
          if (data.remaining !== null && data.remaining !== undefined) text += '（今日剩余 ' + data.remaining + ' 次）';
          resultBox.textContent = text;
          resultBox.className = 'query-result ' + (data.status === 'available' ? 'available' : data.status === 'registered' ? 'taken' : 'error');
          if (data.officialUrl) {
            var link = document.createElement('a');
            link.href = data.officialUrl;
            link.target = '_blank';
            link.rel = 'noopener';
            link.textContent = '打开官方页面复核 ↗';
            resultBox.appendChild(document.createTextNode(' '));
            resultBox.appendChild(link);
          }
          loadOverrides().then(function () {
            if (cfg.mode === 'overview') renderOverview();
            else renderProvider();
          });
        })
        .catch(function () { showResult('查询服务暂时不可用，请稍后重试。', 'error'); })
        .finally(function () { if (button) { button.disabled = false; button.textContent = '查询状态'; } });
    });
  }

  function initOfficialQuery() {
    var form = el('officialQueryForm');
    var input = el('officialQueryInput');
    var zoneSelect = el('officialQueryZone');
    var resultBox = el('officialQueryResult');
    if (!form || !input || !zoneSelect || !resultBox || !cfg.officialQuery) return;

    zoneSelect.textContent = '';
    (cfg.officialQuery.zones || []).forEach(function (zone) {
      var option = document.createElement('option');
      option.value = zone;
      option.textContent = '.' + zone;
      zoneSelect.appendChild(option);
    });

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var raw = input.value.trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0];
      var zone = zoneSelect.value;
      if (!raw) {
        resultBox.textContent = '请输入想查询的域名。';
        resultBox.className = 'query-result error';
        return;
      }
      var domain = raw.indexOf('.') === -1 ? raw + '.' + zone : raw;
      if (!/^[a-z0-9-]+\.[a-z0-9.-]+$/.test(domain)) {
        resultBox.textContent = '请输入合法域名，例如 hello.' + zone + '。';
        resultBox.className = 'query-result error';
        return;
      }
      copyDomain(domain);
      window.open(cfg.officialQuery.url, '_blank', 'noopener');
      resultBox.textContent = '已复制 ' + domain + '，官方查询页已打开，请粘贴后提交查询。';
      resultBox.className = 'query-result loading';
    });
  }

  function initNameSearch() {
    var form = el('nameSearchForm');
    var input = el('nameSearchInput');
    var resultBox = el('nameSearchResult');
    if (!form || !input || !resultBox) return;

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var name = input.value.trim().toLowerCase();
      if (!name) return;
      resultBox.textContent = '正在查询所有支持的后缀…';
      resultBox.className = 'name-search-results loading';
      fetch('/api/search-name', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: name }),
      })
        .then(function (response) {
          return response.json().then(function (data) { return { ok: response.ok, status: response.status, data: data }; });
        })
        .then(function (reply) {
          if (!reply.ok) {
            resultBox.textContent = reply.data.error || '跨后缀查询失败，请稍后重试。';
            resultBox.className = 'name-search-results error';
            return;
          }
          resultBox.textContent = '';
          resultBox.className = 'name-search-results';
          var header = document.createElement('div');
          header.className = 'name-search-summary';
          header.textContent = reply.data.name + ' 的跨后缀查询结果';
          if (reply.data.remaining !== null && reply.data.remaining !== undefined) header.textContent += '（今日剩余 ' + reply.data.remaining + ' 次）';
          resultBox.appendChild(header);
          (reply.data.results || []).forEach(function (item) {
            var row = document.createElement('div');
            row.className = 'name-search-row ' + item.status;
            var main = document.createElement('div');
            main.className = 'name-search-domain';
            main.textContent = item.domain;
            var meta = document.createElement('div');
            meta.className = 'name-search-meta';
            meta.textContent = item.providerName + ' · ' + (item.message || '');
            row.appendChild(main);
            row.appendChild(meta);
            var actions = document.createElement('div');
            actions.className = 'name-search-actions';
            if (item.status === 'available' && item.registerUrl) {
              var register = document.createElement('a');
              register.href = item.registerUrl;
              register.target = '_blank';
              register.rel = 'noopener';
              register.textContent = '立即注册 ↗';
              actions.appendChild(register);
            } else if (item.officialUrl) {
              var verify = document.createElement('a');
              verify.href = item.officialUrl;
              verify.target = '_blank';
              verify.rel = 'noopener';
              verify.textContent = item.status === 'manual' ? '打开官方查询 ↗' : '官方复核 ↗';
              actions.appendChild(verify);
            }
            if (actions.children.length) row.appendChild(actions);
            resultBox.appendChild(row);
          });
        })
        .catch(function () {
          resultBox.textContent = '跨后缀查询服务暂时不可用，请稍后重试。';
          resultBox.className = 'name-search-results error';
        });
    });
  }

  function renderProvider() {
    var scanned = el('scannedAt');
    if (scanned) scanned.textContent = fmtTime(snapshot.scannedAt);
    renderZoneCards();
    renderChanges();
    renderFeatured();
    renderLists();
    renderUnknowns();
    renderVerification();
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
        if (cfg.mode === 'provider') currentZone = (cfg.zones || [])[0];
        function repaint() { if (cfg.mode === 'overview') renderOverview(); else if (cfg.mode === 'featured') renderFeaturedPage(); else renderProvider(); }
        repaint();
        initDomainQuery();
        initOfficialQuery();
        initNameSearch();
        loadOverrides().then(repaint);
      })
      .catch(function () {
        snapshot = { scannedAt: null, zones: {}, changes: null };
        var scanned = el('scannedAt');
        if (scanned) {
          scanned.textContent = window.location.protocol === 'file:'
            ? '请通过 HTTP 服务访问（file:// 无法读取 JSON）'
            : '等待首次扫描同步';
        }
        if (cfg.mode === 'provider') currentZone = (cfg.zones || [])[0];
        function repaint() { if (cfg.mode === 'overview') renderOverview(); else if (cfg.mode === 'featured') renderFeaturedPage(); else renderProvider(); }
        repaint();
        initDomainQuery();
        initOfficialQuery();
        initNameSearch();
        loadOverrides().then(repaint);
      });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else { init(); }
})();
