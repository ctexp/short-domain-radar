# 短域名雷达（Cloudflare Pages 版）

每天扫描一次，找出 17 个免费后缀下还没被注册的短域名（按各区规则扫描二至四字母），做成可直接部署到 Cloudflare Pages 的静态站。

## 覆盖的区

| 服务商 | 区 | 排除表 |
| --- | --- | --- |
| freedns.my | kz.ci、pvf.cc、xyz.ci、nl0.net | 注册局公开名单（`data/freedns-domains.json`）+ 标准保留词 |
| DNSHE | bbroot.com、l.cd、bot.cd | 标准保留词（无公开名单）；按需使用公开 WHOIS |
| PublicFreeSuffix（s.eus） | fs.kg、bg5.net、is-a.si | 官方保留词表（`data/pfs-reserved-words.txt`，529 词，2026-12-07 抓取）+ 标准保留词 |
| nic.fj.kg（Zerexa） | fj.kg | 标准保留词（无公开名单） |
| FurryDNS（TransFur.io） | xwx.me、furry.biz | 标准保留词（无公开名单） |
| Yunamo（NodeLoc） | loc.cc、gv.uy | 标准保留词 + Yunamo 公开 WHOIS 二次核验（无公开完整名单） |
| DNS WWXX | wwxx.uk、kk5.uk | 标准保留词 + 公开 availability API（扫描与用户查询均使用） |

17 个区都在 Public Suffix List 里。服务商事实来源见 `research/providers.md`；页面上标「未核实」的说法表示官方来源未能确认，不要当作事实。

## 判断方法

DNS 查询（DoH，Cloudflare 与 Google 交叉验证）：只有两个解析器对 A 查询都返回 NXDOMAIN，并且对 NS 查询也都返回 NXDOMAIN，才标为空闲；NOERROR = 已注册，SERVFAIL/出错或解析器结果不一致 = 未核实（既不算空闲也不算已注册）。DNS 说空闲但在排除表里的名字（已注册但不发 DNS 记录，如 `club.kz.ci`）也会被排除。

注意：freedns.my 的 `domains.php` 仅包含 FreeDNS 本身已注册名单，不包含共用同一后缀的第三方平台 DNSHE（`dnshe.com`）上未发布 DNS 记录的域名（如 `ok.kz.ci`），也不包含未公开的内部保留词（如 `ai`）；官方核验入口有访问频率限制，不能用于批量逐名核对。PFS 和 FurryDNS 的定时扫描仍主要是 DNS / 排除表候选；Yunamo 会对 DNS 空闲候选调用公开 WHOIS 二次核验，DNS WWXX 使用公开 availability API；DNSHE 采用 DNS 候选 + 用户主动 WHOIS；注册前仍请以各服务商官方核验页面为准。

## 服务商状态核验

DNS 只说明当前解析系统没有发现记录，不能证明服务商注册库中没有这个名字。当前 Zerexa 使用 availability API，Yunamo 使用公开 WHOIS 对 DNS 空闲候选做二次核验，DNS WWXX 使用 availability API；其他服务商不在定时扫描中自动调用注册查询接口，页面提供官方入口供人工确认：

| 服务商 | 当前实现 | 页面人工核验入口 |
| --- | --- | --- |
| freedns.my | 定时扫描使用 DNS + `domains.php`；用户查询时调用官方 WHOIS，公开名单可能不覆盖 DNSHE 注册名 | freedns.my 官方核验入口 |
| Zerexa | DNS + 官方 availability API；API 确认可用后才进入空闲名单 | nic.fj.kg 注册查询 |
| FurryDNS | DNS + 标准保留词；不接入自动注册库查询 | FurryDNS 官方核验入口 |
| DNSHE | 定时扫描使用 DNS + 标准保留词；用户查询时调用公开 WHOIS | DNSHE WHOIS / 官方入口 |
| PublicFreeSuffix | DNS + 官方保留词表；不接入登录型注册查询 | SEUS 控制台 |
| Yunamo | `loc.cc`、`gv.uy` 使用 DNS + 标准保留词筛选，再调用公开 WHOIS 过滤已注册候选；用户查询同一 WHOIS API | Yunamo 注册查询 |
| DNS WWXX | `wwxx.uk`、`kk5.uk` 定时扫描调用公开 availability API，扫描三位和四位；用户查询同样调用公开接口 | DNS WWXX 官方入口 |

Zerexa 和 DNS WWXX 的定时扫描会调用各自公开 availability API，Yunamo 会用公开 WHOIS 复核 DNS 候选；DNSHE 保持 DNS 候选并在用户主动查询时调用 WHOIS。只有明确可用的候选才进入推荐，超时、限流或未知结果不会当作可用。注册前请使用页面提供的官方入口再次确认。

精选推荐页按证据等级分成三个区域：`WHOIS/API 已核验`、`公开名单筛选` 和 `DNS 候选，需人工核验`。DNS 候选区的域名没有经过全量注册库核验，用户应进入对应 provider 页面主动查询后再注册。

## 直接查询注册库

首页提供跨后缀搜索，精选推荐已拆分为独立的 `featured.html` 页面；精选页顶部会轮播展示最近一次扫描中“已被注册”和“已释放、可注册”的变化；各 provider 详情页提供统一查询表单或官方查询入口：

- Yunamo：通过公开 `/api/public/whois/{domain}` 查询 `loc.cc` 和 `gv.uy`。
- freedns.my：通过官方 `whois.php?domain=...` 查询，并统一支持 `kz.ci`、`xyz.ci`、`pvf.cc`、`nl0.net`。
- PublicFreeSuffix：通过公开 `https://s.eus/api/whois?domain=...` 查询 `fs.kg`、`bg5.net`、`is-a.si`。
- Zerexa：通过公开 `https://nic.fj.kg/api/whois?domain=...&format=json` 查询 `fj.kg`。
- FurryDNS：通过其 WHOIS 页面使用的公开 Supabase 查询函数查询 `xwx.me`、`furry.biz`。
- DNS WWXX：通过公开 `https://dns.wwxx.uk/api/check?name=...&suffix=...` 查询 `wwxx.uk` 和 `kk5.uk`，支持三位和四位，不接入需要登录的 `/api/apply`。
- 匿名用户默认每天 3 次；短时间内的相同域名结果会缓存 60 秒。
- WHOIS 明确返回“已注册”时，会写入永久 `DOMAIN_OVERRIDES` 排除层并从推荐列表隐藏；只有再次明确返回“可注册”时才清除；未知或错误不会改动列表。
- `functions/api/check.js` 使用 Pages Function 作为服务端适配层；若未来需要凭据，凭据不会暴露到前端。
- 如果配置 Cloudflare KV 绑定 `QUERY_LIMITS`，每日配额会持久化；配置 `DOMAIN_OVERRIDES` 后，WHOIS 覆盖状态会在多个 Worker 实例和用户之间共享。未配置时两者使用 Worker 实例内存回退，适合 MVP，不适合高流量长期运行。
- DNSHE 详情页只保留服务端公开 WHOIS 查询；PublicFreeSuffix、Zerexa 和 FurryDNS 详情页提供官方查询入口：输入前缀后会复制完整域名并打开对应官方页面，由用户在官方页面提交查询。

## 跨后缀与服务商搜索

首页提供“跨后缀与服务商搜索”：输入一个单标签名称后，后端会受控查询当前支持的 17 个区，比较该名称在不同后缀和服务商下的注册状态，并按可注册、需官方查询、未知/限流和已注册状态返回结果。可注册结果带对应服务商注册入口；一次搜索只消耗一次匿名查询额度，某个服务商失败不会阻断其他后缀结果。

DNSHE 使用服务端配置的 API Key + Secret 调用公开 WHOIS；未配置凭据或接口异常时，跨后缀结果会标记为未知/需官方查询，不会伪造自动状态。可注册结果带服务商注册入口，最终注册资格仍以官方页面为准。

## 管理员入口

管理员入口为 `/admin.html`，账号固定为 `admin`，密码不写入仓库：

- 本地 Wrangler：复制 `.dev.vars.example` 为 `.dev.vars`，设置自己的 `ADMIN_PASSWORD`，然后重启 `wrangler pages dev`。
- Cloudflare Pages：在项目 Settings → Environment variables 中设置 `ADMIN_PASSWORD`，并重新部署。
- 登录后可对 `loc.cc`、`gv.uy`、`kz.ci`、`xyz.ci`、`pvf.cc`、`nl0.net`、`bbroot.com`、`l.cd`、`bot.cd`、`fs.kg`、`bg5.net`、`is-a.si`、`fj.kg`、`xwx.me`、`furry.biz`、`wwxx.uk`、`kk5.uk` 无限查询（DNSHE 三区需要服务端配置 API 凭据）；当前还没有用户注册、用户配额和管理员用户管理。

查询结果只表示服务商当前返回的注册库状态，最终注册资格、价格和注册成功与否仍以服务商页面为准。

关于位数：各服务商详情页是公开规则复核的准确信息；PFS 的三个区没有官方固定的位数限制，本站仍按当前词表范围扫描，并不代表只能注册这些长度。Yunamo 的公开资料显示 `loc.cc`、`gv.uy` 可使用 3–63 个字符，本站推荐并扫描流行三字母 + 流行四字母。DNS WWXX 的 `wwxx.uk`、`kk5.uk` 均按三位和四位扫描，二位暂不纳入本站范围，但其完整开放范围仍标记为“未核实”。DNSHE、freedns.my、fj.kg 和 FurryDNS（`xwx.me`、`furry.biz`）的官方最短 / 最长位数也没有完整公开，本站扫描范围同样只是雷达策略。

配额、有效期、邀请 / 准入、Cloudflare 委派和保留词等信息集中记录在 `research/providers.md` 的 2026-12-15 复核附录，并同步展示在各 provider 详情页；标记“未核实”的字段不要当作服务商承诺。

## 目录

```
index.html                  总览：7 家服务商卡片 + 各区空闲数
providers/freedns.html      freedns.my 四区
providers/dnshe.html        DNSHE 三区
providers/pfs.html          PublicFreeSuffix 三区
providers/fjkg.html         fj.kg
providers/furrydns.html     xwx.me、furry.biz
providers/yunamo.html       loc.cc、gv.uy
providers/wwxx.html         wwxx.uk、kk5.uk
featured.html               跨 17 个区的精选推荐
assets/style.css            样式（仿 FreeDNS 雷达 Space：浅绿底、白卡、绿大数字、绿描边芯片）
assets/radar.js             前端逻辑（读 data/snapshot.json 渲染）
functions/api/check.js      Pages Function：单域名查询适配器
functions/api/search-name.js Pages Function：跨后缀与服务商名称搜索
data/snapshot.json           当前快照（扫描生成）
data/freedns-domains.json    freedns.my 公开名单（抓取生成）
data/pfs-reserved-words.txt  PFS 官方保留词表（抓取）
scanner/scan.mjs            扫描器（Node，无依赖）
scanner/zones.json          区配置 + 标准保留词
scanner/words3.txt          流行三字母词表（741 词）
scanner/words4.txt          流行四字母词表（fs.kg 专用）
scanner/out/results-wwxx.uk.json  wwxx.uk API 扫描原始结果
scanner/fetch_freedns.py    重抓 freedns.my 公开名单
scanner/update.sh           一键重扫
wrangler.toml               Cloudflare Pages 项目配置
.github/workflows/weekly-scan.yml  每天 16:05 UTC（北京时间 00:05）自动扫描 + 部署
```

如果 freedns.my 公开名单暂时返回区域限制、限流或网络错误，扫描任务会保留上一份有效的 `data/freedns-domains.json` 并继续扫描；只有首次运行且没有历史名单时才会失败。

## 本地重扫

```bash
bash scanner/update.sh        # 全量 17 区；启用 A+NS 交叉验证后耗时更长（本机出口限速约 10 次/秒）
node scanner/scan.mjs fj.kg   # 只扫一个区
```

重抓排除数据（每次扫描前建议先跑）：

```bash
python3 scanner/fetch_freedns.py
curl -sL "https://raw.githubusercontent.com/PublicFreeSuffix/PublicFreeSuffix/main/reserved_words.txt" -o data/pfs-reserved-words.txt
```

## 部署到 Cloudflare Pages

### 方式一：Wrangler（命令行）

```bash
npx wrangler login
npx wrangler pages deploy . --project-name short-domain-radar
```

首次部署会创建 `short-domain-radar` 项目，得到 `https://short-domain-radar.pages.dev`。之后每次更新快照后重新跑同一条命令即可。

### 方式二：GitHub 连接（推荐，可自动更新）

1. 把本目录推到一个 GitHub 仓库。
2. Cloudflare 控制台 → Workers & Pages → Create → Pages → Connect to Git，选这个仓库。
3. Framework preset 选 None，Build command 留空，Build output directory 填 `.`（项目根目录）。
4. 部署后得到 `https://short-domain-radar.pages.dev`。
5. 每日自动更新：仓库里已带 `.github/workflows/weekly-scan.yml`（每天 16:05 UTC / 北京时间 00:05 扫描 → 提交新快照 → 部署）：
   - 在 Cloudflare 控制台 **My Profile → API Tokens → Create Token**，选 **"Edit Cloudflare Workers"** 模板，确认包含 `Account → Cloudflare Pages → Edit` 与 `Account → Account Settings → Read` 权限。
   - 在 GitHub 仓库 **Settings → Secrets and variables → Actions** 中：
     - **Secrets** 添加 `CLOUDFLARE_API_TOKEN`（填入生成的 Token）。
     - **Variables** 添加 `CLOUDFLARE_ACCOUNT_ID`（填入 32 位 Cloudflare Account ID，**强烈建议必填**，见下方注意点）。

## 已知注意点

- **Cloudflare Token 与 `CLOUDFLARE_ACCOUNT_ID` 报错（`code: 9106`）**：若未在 GitHub Actions Variables 中配置 `CLOUDFLARE_ACCOUNT_ID`，`wrangler` 会尝试请求 `/memberships` 接口自动探测账号 ID；而 "Edit Cloudflare Workers" 模板默认不含 `User → Memberships → Read` 权限，会导致 `Authentication failed (status: 400) [code: 9106]`。配置好 `CLOUDFLARE_ACCOUNT_ID` 变量（或在 Token 中额外加上 `User → Memberships → Read`）即可解决。

- PFS 保留词表行数：研究记录（2026-12-07）称上游文件 1,059 行，但两次抓取（Content-Length 4195 字节核对一致）均为 529 行——上游文件可能已更新。本站以实际抓取到的 529 词为准。
- 本机扫描约 10 次/秒是出口代理限速；在 GitHub Actions Runner 上跑会快得多（直连出口）。
- `wrangler pages deploy .` 会把整个目录（含 `scanner/`、`research/`、`data/` 原始抓取文件）一并发布，这些都是公开数据、无密钥，可以放心。
