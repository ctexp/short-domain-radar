# TODO

## 明天继续：Cloudflare Access 管理员保护

- [ ] 在 Cloudflare Zero Trust 创建 Self-hosted Access 应用。
- [ ] 保护管理员页面：`getshort.kz.ci/admin` 和 `getshort.kz.ci/admin/*`。
- [ ] 保护管理员 API：`getshort.kz.ci/api/admin/*`。
- [x] 复查 DNSHE 登录后 WHOIS 请求：确认是依赖 Cookie + CSRF 的 `ajax_whois_lookup`；同时确认公开 `endpoint=whois` 可作为服务端全局 WHOIS。
- [x] DNSHE 采用“定时 DNS 候选 + 用户主动 WHOIS”策略，不在每日任务中批量调用 WHOIS，避免 API 限流。
- [ ] 配置 Allow Policy，仅允许管理员邮箱；普通推荐页、WHOIS 查询接口和 provider 页面保持公开。
- [ ] 配置 One-time PIN 或 Cloudflare 身份登录。
- [ ] 保留现有应用层 `admin` 密码，形成 Access + 应用密码双层保护。
- [ ] 使用无痕窗口验证：未授权用户无法进入 `/admin`，授权用户仍能完成管理员查询。

### known_issue

- [ ] `short-domain-radar.pages.dev/admin` 当前仍可能绕过 Cloudflare Access，直接显示应用层 admin 登录页；稳定 Pages 主域名保护暂未解决。
- [ ] 后续优先评估 Pages Function Host guard：仅允许 `getshort.kz.ci` 访问 `/admin` 和 `/api/admin/*`，拒绝 `pages.dev` Host。
- [ ] 重新研究 Cloudflare Pages `*.pages.dev` Access known-issue 流程，并用无 Cookie 请求验证。
- [ ] 暂不配置 Bulk Redirect；如果未来启用，需要先确认不会影响普通 Pages 内容和 Preview 地址。

## 新提供商：DNS WWXX / `wwxx.uk`

### 产品与页面

- [x] 新增提供商：DNS WWXX，官方站点 `https://dns.wwxx.uk/`。
- [x] 新增推荐区：`wwxx.uk`。
- [x] 只支持三位和四位名称；明确不开放二位名称。
- [x] 新增 `providers/wwxx.html`，包括统计、精选、搜索、变化、未核实结果和查询说明。
- [x] 更新首页 provider 卡片、导航、服务商数量、区数量和介绍文案。
- [x] 更新 README、英文/中文 CHANGELOG，并记录新版本变更。

### 扫描与推荐

- [x] 先核实 `wwxx.uk` 已纳入 Public Suffix List，以及官方开放规则、保留词和 DNS 判断方法。
- [x] 更新 `scanner/zones.json`：新增 WWXX 配置，`lengths: [3, 4]`，不扫描二位。
- [x] 确定三位/四位扫描词表范围、标准保留词和未知状态处理。
- [x] 生成并检查 `data/snapshot.json`、`scanner/out/` 结果和首页统计。
- [x] 确认永久 `DOMAIN_OVERRIDES` 会同样过滤 `wwxx.uk` 推荐结果。

### 公开可用性接口

用户提供并初步验证：WWXX 首页查询接口公开，无登录、API Key 或其他鉴权：

```text
GET https://dns.wwxx.uk/api/check?name=example&suffix=wwxx.uk
```

示例响应：

```json
{
  "ok": true,
  "name": "example",
  "fqdn": "example.wwxx.uk",
  "status": "available",
  "msg": "可以申请"
}
```

- [x] 部署前再次实测已注册、可注册、非法名称、未知后缀、限流/异常响应。
- [x] 接入 `functions/api/check.js`：传递 `name` 和 `suffix=wwxx.uk`，不要调用 `/api/apply`。
- [x] 明确状态映射：`status=available` 才返回可注册；其他非明确可用状态返回已注册/未知，不能猜测。
- [x] 这是 availability check，不是完整 WHOIS；不展示注册商、创建时间或联系人字段。
- [x] 增加服务商速率限制、短缓存和异常提示，避免把接口错误误判为可用。
- [x] 查询明确已注册时写入永久 `DOMAIN_OVERRIDES`；明确可用时清除对应覆盖。
- [x] 在管理员查询下拉列表中加入 `.wwxx.uk`；匿名用户继续遵守每日配额。
- [x] 官方页面暂未确认支持预填域名，复核入口打开官方主页。

### 测试与发布

- [x] 测试三位和四位推荐名称的生成、显示、复制和查询。
- [x] 测试 `example.wwxx.uk` 等公开接口返回，并确认不误判异常状态。
- [x] 测试 WHOIS/可用性结果写入永久排除层后，刷新快照仍不会重新推荐。
- [ ] 测试管理员无限查询和匿名查询配额。
- [x] 更新部署配置、KV 说明和回滚文档。
- [ ] 完成测试后创建下一个版本标签（建议 `v1.1.0`）。

## 当前明确不做

- 不接入 WWXX `/api/apply` 注册接口；该接口需要登录状态。
- 不要求 WWXX API Key；公开 `/api/check` 已足够完成可用性查询。
- 不把 WWXX 的 availability response 当作完整 WHOIS 详情。

### WWXX 新增 `kk5.uk`

- [x] 核实 `kk5.uk` 已纳入 PSL，并确认复用 `https://dns.wwxx.uk/api/check` 的 `suffix=kk5.uk` 参数。
- [x] 新增三位、四位流行词扫描、推荐、单域名查询、管理员下拉和跨后缀搜索支持。

### 新增 freedns.my `nl0.net` 与 FurryDNS `furry.biz`

- [x] 新增 `nl0.net`：复用 freedns.my 公开名单、DNS 筛查、WHOIS 查询和二位/三位推荐逻辑。
- [x] 新增 `furry.biz`：复用 FurryDNS DNS 筛查、WHOIS 查询和二位/三位推荐逻辑。

## 新需求：跨后缀靓词搜索与注册引导

### 用户体验

- [x] 在首页增加“靓词跨后缀搜索”入口。
- [x] 用户输入一个名称，例如 `example`、`neo` 或 `myapp`，系统自动规范化并验证名称格式。
- [x] 轮询当前支持的所有后缀，返回每个后缀的状态：可注册、已注册、保留/不可申请、未知或服务商限流。
- [x] 结果按“可注册”优先展示，并显示完整域名、服务商、状态和查询时间。
- [x] 每个可注册结果提供“立即注册”按钮，直达对应服务商注册页面。
- [x] 对需要手动粘贴的官方页面明确提示，不伪造预填参数。
- [ ] 支持一键复制完整域名，并保留单域名查询的官方复核入口。

### 查询策略与后端

- [x] 复用现有 `functions/api/check.js` 的 provider 适配器，不让前端直接暴露第三方接口细节。
- [x] 为跨后缀搜索增加统一 API：`POST /api/search-name`。
- [x] 并发查询限制为 3，避免一次搜索瞬间触发全部上游请求。
- [ ] 对相同名称+后缀做独立短缓存，并分别处理可用、已注册、保留、未知和限流状态。
- [x] 匿名用户的一次跨后缀搜索计为一次操作，不按后缀数量扣除多次额度。
- [x] 管理员可执行完整跨后缀查询，不消耗匿名额度。
- [x] 某个服务商失败时，其他后缀仍返回结果。
- [x] 明确区分“可注册”和“未核实”，不把超时或限流显示为可用。
- [x] 精选推荐显示每个后缀的核验等级，并提示 DNS-only 候选需要进入 provider 页面主动 WHOIS 复核。
- [x] DNSHE 在跨后缀搜索中使用公开 WHOIS；未配置服务端 Secret 或触发限流时返回“未核实”，不伪造可用状态。
- [x] WHOIS/availability 明确返回已注册时继续写入永久 `DOMAIN_OVERRIDES`。

### 注册入口与邀请链接

- [ ] 新增统一的服务商注册入口配置表，每个 provider 记录：官方注册 URL、是否支持预填域名、是否需要手动粘贴、备注。
- [ ] 增加邀请链接展示区域，按服务商展示你的 referral/invite URL。
- [ ] 只有在你提供并确认链接后才写入，不能猜测或生成邀请链接。
- [ ] 邀请链接明确标注“邀请链接/推荐链接”，保持透明，避免让用户误以为是官方普通链接。
- [ ] 如果邀请链接有奖励条件，展示简短说明，例如额外积分、注册奖励或有效期。
- [ ] 邀请链接不可用时提供官方注册链接作为 fallback。
- [ ] 不在查询接口日志或 KV 中保存用户邮箱、注册资料或其他注册隐私。

### 页面说明与发布

- [ ] 更新首页“这是什么”说明，介绍“输入一个靓词，跨后缀查找可注册域名”的能力。
- [ ] 在搜索结果中显示服务商注册说明和最终以官方注册页面为准的提示。
- [ ] 更新 README、英文/中文 CHANGELOG 和管理员说明。
- [ ] 为邀请链接建立单独的可维护配置位置，避免散落在多个 HTML 页面。
- [ ] 增加测试：单个名称、非法名称、全部服务商部分失败、全部无结果、缓存命中、匿名额度和管理员无限查询。
- [ ] 完成后创建下一个版本标签，建议 `v1.2.0`。
