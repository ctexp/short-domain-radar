# 短域名雷达（Cloudflare Pages 版）

每天扫描一次，找出 12 个免费后缀下还没被注册的短域名（按各区规则扫描二至四字母），做成可直接部署到 Cloudflare Pages 的静态站。

## 覆盖的区

| 服务商 | 区 | 排除表 |
| --- | --- | --- |
| freedns.my | kz.ci、pvf.cc、xyz.ci | 注册局公开名单（`data/freedns-domains.json`，704 个名，2026-12-07 抓取）+ 标准保留词 |
| DNSHE | bbroot.com、l.cd、bot.cd | 标准保留词（无公开名单） |
| PublicFreeSuffix（s.eus） | fs.kg、bg5.net、is-a.si | 官方保留词表（`data/pfs-reserved-words.txt`，529 词，2026-12-07 抓取）+ 标准保留词 |
| nic.fj.kg（Zerexa） | fj.kg | 标准保留词（无公开名单） |
| FurryDNS（TransFur.io） | xwx.me | 标准保留词（无公开名单） |
| Yunamo（NodeLoc） | loc.cc | 标准保留词（无公开名单） |

12 个区都在 Public Suffix List 里。服务商事实来源见 `research/providers.md`；页面上标「未核实」的说法表示官方来源未能确认，不要当作事实。

## 判断方法

DNS 查询（DoH，Cloudflare 与 Google 交叉验证）：只有两个解析器对 A 查询都返回 NXDOMAIN，并且对 NS 查询也都返回 NXDOMAIN，才标为空闲；NOERROR = 已注册，SERVFAIL/出错或解析器结果不一致 = 未核实（既不算空闲也不算已注册）。DNS 说空闲但在排除表里的名字（已注册但不发 DNS 记录，如 `club.kz.ci`）也会被排除。

注意：freedns.my 的 `domains.php` 仅包含 FreeDNS 本身已注册名单，不包含共用同一后缀的第三方平台 DNSHE（`dnshe.com`）上未发布 DNS 记录的域名（如 `ok.kz.ci`），也不包含未公开的内部保留词（如 `ai`）；官方核验入口有访问频率限制，不能用于批量逐名核对。PFS、FurryDNS 和 Yunamo 目前仍以 DNS 为主，只有 Zerexa 接入了服务商 availability API。注册前请以各服务商官方核验页面为准。

## 服务商状态核验

DNS 只说明当前解析系统没有发现记录，不能证明服务商注册库中没有这个名字。目前只有 Zerexa 接入了匿名 availability API；其他服务商不在定时扫描中自动调用注册查询接口，页面提供官方入口供人工确认：

| 服务商 | 当前实现 | 页面人工核验入口 |
| --- | --- | --- |
| freedns.my | DNS + `domains.php` 公开号单；公开名单可能不覆盖 DNSHE 注册名 | freedns.my 官方核验入口 |
| Zerexa | DNS + 官方 availability API；API 确认可用后才进入空闲名单 | nic.fj.kg 注册查询 |
| FurryDNS | DNS + 标准保留词；不接入自动注册库查询 | FurryDNS 官方核验入口 |
| DNSHE | DNS + 标准保留词；不接入自动注册库查询 | DNSHE 官方入口 |
| PublicFreeSuffix | DNS + 官方保留词表；不接入登录型注册查询 | SEUS 控制台 |
| Yunamo | DNS + 标准保留词；不接入登录型可用性查询 | Yunamo 注册查询 |

只有 Zerexa availability API 返回明确可用时，候选才会经过服务商级过滤；其他区的名单都应理解为 DNS 候选。注册前请使用页面提供的官方入口再次确认。

关于位数：PublicFreeSuffix（s.eus）三个区规则不同——`fs.kg` 只允许 4 位（仅扫描流行四字母词表 `scanner/words4.txt`）、`bg5.net` 允许 2 位和 3 位（二字母全量 + 流行三字母）、`is-a.si` 只允许 3 位（仅扫描流行三字母）。Yunamo（`loc.cc`）支持 3 位及以上，推荐并扫描流行三字母 + 流行四字母。DNSHE 三个区、freedns.my 三个区、fj.kg 和 xwx.me 均扫描二字母全量 + 流行三字母（741 词，`scanner/words3.txt`）。

## 目录

```
index.html                  总览：6 家服务商卡片 + 各区空闲数
providers/freedns.html      freedns.my 三区
providers/dnshe.html        DNSHE 三区
providers/pfs.html          PublicFreeSuffix 三区
providers/fjkg.html         fj.kg
providers/furrydns.html     xwx.me
providers/yunamo.html       loc.cc
assets/style.css            样式（仿 FreeDNS 雷达 Space：浅绿底、白卡、绿大数字、绿描边芯片）
assets/radar.js             前端逻辑（读 data/snapshot.json 渲染）
data/snapshot.json           当前快照（扫描生成）
data/freedns-domains.json    freedns.my 公开名单（抓取生成）
data/pfs-reserved-words.txt  PFS 官方保留词表（抓取）
scanner/scan.mjs            扫描器（Node，无依赖）
scanner/zones.json          区配置 + 标准保留词
scanner/words3.txt          流行三字母词表（741 词）
scanner/words4.txt          流行四字母词表（fs.kg 专用）
scanner/fetch_freedns.py    重抓 freedns.my 公开名单
scanner/update.sh           一键重扫
wrangler.toml               Cloudflare Pages 项目配置
.github/workflows/weekly-scan.yml  每天 16:05 UTC（北京时间 00:05）自动扫描 + 部署
```

## 本地重扫

```bash
bash scanner/update.sh        # 全量 12 区；启用 A+NS 交叉验证后耗时更长（本机出口限速约 10 次/秒）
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
