# Shopify 店铺

[English](README.md)

## 概述 {#overview}

按地点找出可售数量低于阈值的商品变体，对照在手库存。另获授权后，还可核查近期订单的付款和履约状态。店铺操作全部只读。

## 功能 {#features}

- 浏览商品、变体，或直接查找库存项。按数字 ID 对比同一库存项在不同地点的数量。不同变体可能共用一个 SKU。
- 分别查看**可售**和**在手**数量。低库存只比较可售数量，负数和零都计入。未追踪或缺少可售数量的变体不参与筛选。在手数量缺失但可售数量已知时，仍可按可售数量判断。
- 小组件按选定的有效地点查询第一页，地点和阈值保存在本地工作区设置中。点按标题可回到匹配的页面，核对筛选条件后再查询。
- 获准后可按时间倒序查最近 1 至 60 天的订单。核对订单 ID、订单号、以店铺货币计价的当前订单总额、付款与履约状态。未提供的付款状态为未知。请另行核实实收和结算金额。

每页最多检查 25 条原始记录，最多查到第 10 页。低库存按变体逐页筛选。当前页没有匹配项时，若还有下一页，请继续核对。查看查询时间、页码、部分结果提示和缺项数后再下结论。翻页时数据可能发生变化，超过查询上限的记录请在 Shopify 核对。

## 开始使用 {#getting-started}

1. 在需要的领域启用 Shopify。在账户设置中核对获准店铺，使用有权读取商品和库存的用户登录。查询低库存需选中这两项权限。未另获批准时保持订单权限关闭。
2. 在领域中选择连接、允许展示并按需启用读取操作。绑定该店铺的小写永久域名，如 `sample-shop.myshopify.com`，不要填写协议或路径。名称相同时再次核对账户和店铺。
3. 打开 Shopify 页面。点「商品」，选定商品后点「查看变体」，选择变体后点「查看各地点库存」。也可从「库存项」开始。要查低库存，点「地点」，选择已启用的地点，填写整数阈值后点「查询此处低库存」。本页没有匹配项时，若有「下一页」仍需继续。
4. 在仪表盘打开「编辑小组件」，选择「Shopify 低库存」。预览仅使用虚构的商品变体，不访问店铺。可选小号（1×1）、中号（2×1，默认）或大号（2×2）。选择店铺，填写数字地点 ID 和阈值，默认 5 件。点「检查第一页」，小、中、大号分别最多显示 1、3、6 项匹配结果。点「隐藏」可清除结果。小组件无权访问订单。
5. 另获批准后，为连接启用订单权限，并在领域允许查看近期订单。展开「近期订单」，选择天数后点「读取订单」，包含所示 UTC 开始时刻，不含结束时刻。若要打开原件，请先核对店铺和目标再确认。

操作不可用时请检查账户、权限范围和领域设置。在线会话过期后需重新登录。离线时先恢复网络，限流时请等待提示的间隔。若翻页期间记录变化或必要字段不可见，请复核权限后从首页重查。组件不使用模拟数据填补结果。

## 示例 {#examples}

询问“如何按仓库列出可售少于五件的变体？”技能会引导你在页面中操作，不读取店铺数据。逐一选择仓库，阈值设为 5。可售 4 件、在手 8 件的变体会列出，可售正好 5 件的不会列出。未知数量需另查。核对其余页面后，再切换到下一处仓库。

## 使用条件 {#requirements}

客户端和工作区主机需使用具备 Shopify 面板及小组件的 Aides 0.8.6 或更高版本，支持原生展示第 4 版、service v1、ecosystemServices v2、serviceGroups v1 和 widgetPresentation v1。缺少控件时，请升级两端。技能指引无需连接店铺。读取店铺需要网络、获准的 Shopify 用户、可信组件包、审核有效的登录服务和指定店铺注册。缺少注册时无法登录。

测试需有获准的[开发店](https://shopify.dev/docs/apps/build/stores/development-stores)。适用 Shopify 套餐和服务限额。组件不会购买服务或升级套餐。[分发资格](https://shopify.dev/docs/apps/launch/distribution/select-distribution-method)和[受保护客户数据权限](https://shopify.dev/docs/apps/launch/protected-customer-data)分别核准。

## 权限 {#permissions}

- 工作区主机通过已审核的授权服务获取[在线用户授权](https://shopify.dev/docs/apps/build/authentication-authorization/access-tokens)。请勿把凭据粘贴到页面或聊天中。主机向获准店铺发送固定 GraphQL 只读查询，组件不能指定地址、查询文本或令牌。
- `read_products` 用于商品和变体。`read_inventory` 用于库存项、最少的[地点信息](https://shopify.dev/docs/api/admin-graphql/2026-10/objects/Location)和[库存数量](https://shopify.dev/docs/api/admin-graphql/2026-10/objects/InventoryLevel)。低库存需要两项权限。不会请求地点地址。
- [订单](https://shopify.dev/docs/api/admin-graphql/2026-10/objects/Order)需通过受保护数据审核、商户授予[可选权限](https://shopify.dev/docs/apps/build/authentication-authorization/manage-access-scopes) `read_orders`，且登录用户有权读取。不会查询更早的订单、姓名、地址和联系方式。拒绝订单权限后，获准的商品和库存操作仍可用。
- 店铺记录和派生值仅供获准的原生界面展示。无模型读取、训练、历史留存、检索索引、向量化、自动刷新、导出或写入功能。技能仅提供指引，请勿将业务数据输入聊天。
- 要停止本地订单查询，请在领域关闭对应操作。要撤销上游权限，请联系店铺管理员在 Shopify 撤销订单授权，再按剩余权限重新连接并核对店铺。要停止全部读取，请停用连接并移除绑定。店铺管理员可以卸载 Shopify 应用以完全解除上游授权。卸载 Aides 组件不会删除店铺原始记录。重装后请重新核对账户和权限。

## 开发 {#development}

使用 Node.js 24.12 或更高版本。[固定版本工具](https://github.com/Aides-Project/components/tree/62a415fbe88026cf3556d43ffaf778fe7aac7020)尚不支持本次未发布格式。测试开发分支时，CLI 和 SDK 请使用同一份经复核且支持 `connectors/` 和 `widgetPresentation` v1 的工具源码。将 AIDES_COMPONENT_CLI 设为该目录中 cli/index.mts 的绝对路径。按[英文开发步骤](README.md#development)执行校验、测试、两种文档检查、打包和摘要核验。安装前确认 `inspect` 的 hostRequirements 包含 service v1、ecosystemServices v2、serviceGroups v1 和 widgetPresentation v1。

将 AIDES_DEBUG_SERVER 设为对应调试版 AidesServer 的绝对路径，运行 `node test/isolated.mjs dist/shopify-1.0.0.zip` 在临时工作区检查安装。真实接入前先查阅[授权与恢复](AUTHORIZATION.md)。预览双语正常、空白、出错和拒绝四种状态。先用合成响应验证固定的 Admin GraphQL 2026-10 查询。ZIP 只打包 component/ 下的文件。

## 参与贡献 {#contributing}

请遵循[贡献指南](CONTRIBUTING.md)，仅使用合成店铺与记录。改动应附拒绝测试、英中对照和[更新日志](CHANGELOG.zh-Hans.md)。

## 许可 {#license}

组件采用 [MIT 许可证](LICENSE)，访问 Shopify 仍须遵守 [Shopify API 条款](https://www.shopify.com/legal/api-terms)。
