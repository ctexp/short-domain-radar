# 更新日志

## 未发布

- 接入 DNSHE 公开 WHOIS API 查询入口；定时扫描采用 DNS 候选，用户主动查询时再做精确 WHOIS 核验。
- 明确区分公开 `endpoint=whois` 全局查询与账号范围的 `subdomains/list` 管理接口；凭据只通过服务端 Secret 注入，避免批量扫描触发限流。
- 移除 DNSHE 无法保留查询域名的官方导入表单，避免与有效的 WHOIS 查询入口重复和误导。
- 新增 DNS WWXX 的 `kk5.uk` 区，复用同一公开 availability API，支持三位和四位流行词推荐、查询和跨后缀搜索；项目覆盖区数量由 14 个更新为 15 个。
- 精选推荐页新增核验等级和风险提示，区分 WHOIS/API 已核验、公开名单筛选与 DNS 候选，提醒用户对未全量 WHOIS 的后缀主动复核。
- 新增 freedns.my 的 `nl0.net` 和 FurryDNS 的 `furry.biz`，分别复用原 provider 的二位/三位扫描、推荐和查询逻辑；项目覆盖区数量由 15 个更新为 17 个。
- freedns.my 公开名单刷新遇到区域限制、限流或网络错误时，保留上一份有效名单并继续扫描，避免每日 GitHub Action 因临时上游错误中断。

## v1.1.0 — 扩展提供商与核验能力

- Yunamo 新增 `gv.uy`：复用 `loc.cc` 的 DNS 交叉验证、标准保留词、公开 WHOIS 二次核验、直接查询和跨后缀搜索逻辑，仅扫描三位与四位流行词。
- 修正 Yunamo 推荐逻辑：DNS 空闲候选必须再通过公开 WHOIS 核验，已注册、超时、限流或未知的名称不会显示为可用；详情页现在展示 WHOIS 核验统计。
- 复核并统一更新 7 家 provider 的公开说明：位数、邀请 / 准入、Cloudflare 托管、配额、有效期 / 续期和保留词。
- 修正 freedns.my 新账号 3 个域名、180 天续期规则，以及 DNSHE 的“3+2”配额和一年期续期规则。
- 对 PFS、Yunamo、Zerexa、FurryDNS、DNS WWXX 中无法由公开资料确认的字段统一标记“未核实”，并将来源与结论记录到 `research/providers.md`。
- 修正 README 和首页关于 PFS 固定位数、WWXX 开放范围以及“所有后缀都可独立托管 Cloudflare”的过度概括。

- 新增 DNS WWXX 提供商和 `wwxx.uk` 详情页。
- 新增三位、四位域名推荐，明确不扫描二位域名。
- 接入 `https://dns.wwxx.uk/api/check` 公开可用性接口，不调用需要登录的注册接口。
- 管理员查询下拉、永久注册排除层和首页导航均已加入 `wwxx.uk`。
- 由于该区 DNS 返回类似通配解析，WWXX 定时扫描使用公开 availability API，而不是 DNS-only 判断。
- 首页提供跨后缀与服务商搜索；输入一个名称即可比较不同后缀下的注册状态，并获得可注册结果的服务商入口。一次搜索只消耗一次匿名额度，单个服务商失败不会阻断其他后缀结果。
- 将首页完整精选名单拆分到独立的 `featured.html` 标签页，降低首页信息密度。
- 精选页新增最近扫描变化横幅，轮播显示刚被注册和刚释放可注册的域名。
- 已将生产环境稳定 `pages.dev` 管理路径可能绕过 Cloudflare Access 的问题记录为 known issue；暂未配置 Bulk Redirect。

## v1.0.0 — 第一个稳定版本

这是短域名雷达的第一个稳定版本。Git 标签指向稳定功能代码；Cloudflare Secret 和 KV 数据属于部署环境，需要在代码回滚时单独保留和管理。

### 产品范围

- 覆盖 6 家服务商、12 个免费/公共后缀区。
- 每日使用 Cloudflare DoH 与 Google DoH 对 A、NS 记录进行交叉验证。
- 每个服务商页面提供区统计、精选域名、搜索过滤、变化记录、未核实结果和注册说明。
- 支持复制完整域名，并提供官方核验入口。

### 按需 WHOIS / 注册状态查询

Pages Function：`functions/api/check.js` 会把各服务商返回统一为“可注册”“已注册”或“服务商异常/未知”：

- Yunamo：支持 `loc.cc`，使用公开 WHOIS API。
- freedns.my：支持 `kz.ci`、`xyz.ci`、`pvf.cc`，调用官方 WHOIS 页面。
- PublicFreeSuffix / SEUS：支持 `fs.kg`、`bg5.net`、`is-a.si`，调用公开 WHOIS JSON API。
- Zerexa：支持 `fj.kg`，调用公开 WHOIS JSON API。
- FurryDNS：支持 `xwx.me`，调用其公开 WHOIS 查询函数。
- DNSHE：目前只保留官方查询入口。虽然文档提供 API，但实际环境要求 API Key + Secret，因此项目不保存 DNSHE 密钥。

WHOIS 结果只返回状态信息，不向前端展示或保存注册人姓名、电话、地址等联系信息。

### 永久排除已注册域名

- 服务商明确返回“已注册”后，将写入 `domain-status:<完整域名>` 到 `DOMAIN_OVERRIDES`。
- 记录永久有效，会从精选列表、可用域名列表和总览统计中隐藏，即使第二天重新生成扫描快照也不会重新出现。
- 之后明确查询为“可注册”时，才会删除该排除记录。
- 超时、限流或未知结果不会修改推荐状态。
- 旧的 24 小时覆盖记录已迁移为永久记录，远程 KV 中的 19 条记录均已完成迁移。

### 匿名配额与超级管理员

- 匿名用户按公网 IP + UTC 日期计算，每天最多查询 3 次。
- 相同域名的查询结果缓存 60 秒，缓存命中不重复消耗次数。
- 绑定 `QUERY_LIMITS` KV 后，额度会在多个 Worker 实例之间共享。
- `/admin` 提供固定的 `admin` 账号，密码通过 `ADMIN_PASSWORD` Secret 配置。
- 管理员使用签名 HttpOnly Cookie 登录，不受匿名查询次数限制。
- v1.0.0 暂不包含用户注册、用户配额和管理员用户管理。

### Cloudflare 配置

- Pages Function 位于 `functions/` 目录。
- Secret：`ADMIN_PASSWORD`。
- KV 绑定：`DOMAIN_OVERRIDES`。
- KV 绑定：`QUERY_LIMITS`。
- `.dev.vars` 仅用于本地开发，已被 Git 忽略。

### 已知限制

- freedns.my 可能限制 Cloudflare Worker 的共享出口 IP。页面会明确提示上游限流，并提供官方 WHOIS 链接，不会把异常误判为可用或已注册。
- FurryDNS 当前只接入 `xwx.me`，其他 FurryDNS 后缀暂未加入雷达支持列表。
- SEUS 和 Zerexa 的官方页面目前不支持可靠的预填域名 URL，因此官方复核链接会打开查询页，用户需要手动粘贴域名。
- `net.fly` 等 FurryDNS 其他后缀不属于当前雷达支持范围；FurryDNS 测试应使用 `xwx.me`。

### 回滚方式

```bash
git fetch origin
git checkout v1.0.0
npx wrangler pages deploy . --project-name short-domain-radar
```

回滚代码不会回滚 `DOMAIN_OVERRIDES` 或 `QUERY_LIMITS`。KV 状态属于独立的生产数据，需要单独管理。
