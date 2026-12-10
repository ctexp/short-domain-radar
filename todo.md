# TODO

## 明天继续：Cloudflare Access 管理员保护

- [ ] 在 Cloudflare Zero Trust 创建 Self-hosted Access 应用。
- [ ] 保护管理员页面：`getshort.kz.ci/admin` 和 `getshort.kz.ci/admin/*`。
- [ ] 保护管理员 API：`getshort.kz.ci/api/admin/*`。
- [ ] 配置 Allow Policy，仅允许管理员邮箱；普通推荐页、WHOIS 查询接口和 provider 页面保持公开。
- [ ] 配置 One-time PIN 或 Cloudflare 身份登录。
- [ ] 保留现有应用层 `admin` 密码，形成 Access + 应用密码双层保护。
- [ ] 使用无痕窗口验证：未授权用户无法进入 `/admin`，授权用户仍能完成管理员查询。

## 新提供商：DNS WWXX / `wwxx.uk`

### 产品与页面

- [ ] 新增提供商：DNS WWXX，官方站点 `https://dns.wwxx.uk/`。
- [ ] 新增推荐区：`wwxx.uk`。
- [ ] 只支持三位和四位名称；明确不开放二位名称。
- [ ] 新增 `providers/wwxx.html`，包括统计、精选、搜索、变化、未核实结果和查询说明。
- [ ] 更新首页 provider 卡片、导航、服务商数量、区数量和介绍文案。
- [ ] 更新 README、英文/中文 CHANGELOG，并记录新版本变更。

### 扫描与推荐

- [ ] 先核实 `wwxx.uk` 已纳入 Public Suffix List，以及官方开放规则、保留词和 DNS 判断方法。
- [ ] 更新 `scanner/zones.json`：新增 WWXX 配置，`lengths: [3, 4]`，不扫描二位。
- [ ] 确定三位/四位扫描词表范围、标准保留词和未知状态处理。
- [ ] 生成并检查 `data/snapshot.json`、`scanner/out/` 结果和首页统计。
- [ ] 确认永久 `DOMAIN_OVERRIDES` 会同样过滤 `wwxx.uk` 推荐结果。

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

- [ ] 部署前再次实测已注册、可注册、非法名称、未知后缀、限流/异常响应。
- [ ] 接入 `functions/api/check.js`：传递 `name` 和 `suffix=wwxx.uk`，不要调用 `/api/apply`。
- [ ] 明确状态映射：`status=available` 才返回可注册；其他非明确可用状态返回已注册/未知，不能猜测。
- [ ] 这是 availability check，不是完整 WHOIS；不展示注册商、创建时间或联系人字段。
- [ ] 增加服务商速率限制、短缓存和异常提示，避免把接口错误误判为可用。
- [ ] 查询明确已注册时写入永久 `DOMAIN_OVERRIDES`；明确可用时清除对应覆盖。
- [ ] 在管理员查询下拉列表中加入 `.wwxx.uk`；匿名用户继续遵守每日配额。
- [ ] 若官方页面支持预填域名，再生成带参数的官方复核链接；否则打开官方查询页并说明需要手动粘贴。

### 测试与发布

- [ ] 测试三位和四位推荐名称的生成、显示、复制和查询。
- [ ] 测试 `example.wwxx.uk` 等公开接口返回，并确认不误判异常状态。
- [ ] 测试 WHOIS/可用性结果写入永久排除层后，刷新快照仍不会重新推荐。
- [ ] 测试管理员无限查询和匿名查询配额。
- [ ] 更新部署配置、KV 说明和回滚文档。
- [ ] 完成测试后创建下一个版本标签（建议 `v1.1.0`）。

## 当前明确不做

- 不接入 WWXX `/api/apply` 注册接口；该接口需要登录状态。
- 不要求 WWXX API Key；公开 `/api/check` 已足够完成可用性查询。
- 不把 WWXX 的 availability response 当作完整 WHOIS 详情。
