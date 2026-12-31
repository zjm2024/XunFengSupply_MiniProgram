---
name: supplychain-mp-rules
description: 薰风经销商下单系统（SupplyChain.MiniProgram）项目开发规范。适用于 UniApp Vue3 + Vite + Pinia 的 APP、H5 和微信小程序开发、源码排版与评审。包含技术栈约束、代码风格、API协议、编译验证流程、后端对接规则。每次修改代码后必须执行编译验证。
metadata:
  skillhub.creator: "project-owner"
  skillhub.version: "V2"
  skillhub.source: "project-skill"
---

# 薰风经销商下单系统 - 项目开发规范

**开工必读**　新增、修改、重构或评审代码前，先读[全项目代码可读性规范](<E:/MyWork/Codex/经销商下单系统/功能文档/项目资料/最终方案/全项目代码可读性规范.md>)的当前生效版本。交付时按文末六问说明实际用例和证据。

## 当前仓库定位（强制）

- **APP 唯一可编辑根目录**：`E:\MyWork\AppProject\SupplyChain.MiniProgram`
- **订单模块**：`src/subPackages/order/`；页面依次位于 `pages/list`、`pages/detail`、`pages/logistics`、`pages/pay`、`pages/cancel`、`pages/after-sale`，接口位于 `api/orderApi.js`。
- **通用基础设施**：路由和运行配置在 `src/app/`，通用 API、会话、状态、组件和工具在 `src/shared/`。
- `E:\MyWork\全部项目\供应链项目\SupplyChain.MiniProgram` 是历史副本，**禁止对其实施前端代码修改、构建或验收**。如用户未明确指定其他目录，所有 APP 修改、构建与测试均在本仓库执行。

开始 APP 任务时，先确认 `src/pages.json` 的实际路由和目标文件；不得依据历史目录、同名文件或旧 Skill 推断编辑位置。

## 技术栈概览

| 层面 | 技术 | 版本 |
|------|------|------|
| 框架 | UniApp (Vue 3 Script Setup) | Vite 构建 |
| 状态管理 | Pinia | 模块化 Store |
| UI 方案 | uni-ui + 自研组件 | **禁止** uView/Vant |
| 目标平台 | 微信小程序 + App | |
| 主色调 | `#D7192D` 高级红 | B2B 品牌风格 |
| 后端协议 | 动态调度 `/api/dispatch` | .NET 8 |

---

## 编译验证（必须执行）

⚠️ **每次修改代码后，必须运行编译确认无错误：**

```bash
npm run build:weixin
```

成功标志：输出 `Build complete.` 和 `运行方式：打开 微信开发者工具, 导入 dist\build\mp-weixin 运行`

### 常见编译错误及修复

| 错误信息 | 原因 | 修复方式 |
|----------|------|----------|
| `await isn't allowed in non-async function` | Pinia action 使用了 await 但忘记加 async | 给方法添加 `async` 关键字 |
| `Multiple exports with the same name` | 函数已用 `export function` 导出，又重复 `export {}` | 删除底部重复的 `export { }` |
| `Unknown word` in SCSS file | `<style>` 缺少 `lang="scss"` 但导入了 .scss 文件 | 添加 `lang="scss"` 或改用纯 CSS 导入 |
| `DEPRECATION WARNING [legacy-js-api]` | Sass 老版 API 警告 | ⚠️ 可忽略，不影响编译 |

---

## API 协议规范

### 唯一请求入口：动态调度

所有接口统一走 `POST /api/dispatch`：

```json
{
  "module": "System",
  "class": "Mini.AuthController",
  "method": "Login",
  "params": { "username": "admin", "password": "***" }
}
```

### 模块映射表

| Module | Controller | 说明 |
|--------|------------|------|
| `System` | `Mini.AuthController` | 登录/退出/用户信息/改密/刷新Token |
| `System` | `Mini.SysAreaController` | 行政区划 |
| `System` | `Mini.QiniuController` | 文件上传凭证 |
| `System` | `Mini.AppVersionController` | App版本检查 |
| `MallProduct` | `Mini.ProductController` | 商品浏览（列表/详情/分类树） |
| `MallProduct` | `Mini.CartController` | 购物车 |
| `MallOrder` | `Mini.OrderController` | 订单操作 |
| `MallOrder` | `Mini.AfterSaleController` | 售后申请 |
| `ThirdParty` | `Mini.LogisticsController` | 采购订单及包裹物流轨迹，凭据只放后端 |
| `Finance` | `Mini.InvoiceController` | 发票金额、申请、本人抬头列表及PDF查询 |
| `MallDealer` | `Mini.ProfileController` | 个人资料 |
| `MallDealer` | `Mini.SubAccountController` | 子账号管理 |
| `MallDealer` | `Mini.MessageController` | 消息通知 |
| `MallDealer` | `Mini.ApplicationController` | 入驻申请 |

### ⚠️ 控制器命名规则

**所有控制器统一带 `Mini.` 前缀**，与后端 Mini 端接口对应：
- `Mini.AuthController`, `Mini.SysAreaController`, `Mini.QiniuController`, `Mini.AppVersionController`
- `Mini.ProductController`, `Mini.OrderController`, `Mini.SubAccountController`, `Mini.ProfileController`

### ⚠️ 关键规则

1. **systemType 不需要前端传入** — 后端宿主自动判断（Mini=2）
2. **公开接口白名单**：`Login`, `AutoLogin` — 这些接口不传 Authorization
3. **禁止前端传入身份参数**：`dealerId`, `customerId` 等由后端从登录态获取
4. **页面与领域层使用 camelCase；分包 API 适配层负责将请求转换为后端 PascalCase DTO，并将响应规范化为 camelCase。**

### 参数传递规范

**API 层职责**：封装 `dispatch`，把页面传入的 camelCase 领域参数转换为后端 PascalCase DTO，并将响应转换为 camelCase 领域模型。

```javascript
// ✅ 正确：API 层集中完成契约适配
export function getOrderList(params) {
  return dispatch('MallOrder', 'Mini.OrderController', 'GetOrderList', {
    PageNum: params.pageNum,
    PageSize: params.pageSize,
  }).then(normalizeOrderList)
}
```

**页面层职责**：仅构建 camelCase 领域参数，不直接调用 `dispatch`。

```javascript
// ✅ 正确：页面层构建 camelCase 参数
const params = {
  pageNum: 1,
  pageSize: 20,
  orderStatus: 20,
}
const result = await getOrderList(params)
```

**错误示例**：
```javascript
// ❌ 错误：页面绕过 API 适配层，直接调用 dispatch
export function getOrderList(params) {
  return dispatch('MallOrder', 'Mini.OrderController', 'GetOrderList', params)
}

// ❌ 错误：页面传 PascalCase，绕过领域模型
await getOrderList({ PageNum: 1, PageSize: 20 })
```

---

## 目录结构规范

```
src/
├── app/                         # 应用启动、配置与路由守卫
│   ├── config/                  # routes、runtime、startup 配置
│   └── navigation/              # navigator、routeGuard
├── shared/                      # 可复用基础设施
│   ├── api/                     # dispatchClient 与通用接口封装
│   ├── session/                 # 用户会话与身份状态
│   ├── model/                   # 通用 Pinia 状态
│   ├── ui/                      # AppHeader、FixedActionBar 等共享组件
│   ├── composables/             # 通用组合式函数
│   └── utils/                   # 工具函数
├── pages/                       # 主包页面
├── subPackages/                 # 领域分包
│   ├── order/                   # 订单：api、model、composables、pages
│   ├── commerce/                # 商品、购物车、结算
│   ├── account/                 # 账户、库存、账单
│   ├── auth/                    # 登录、签约
│   └── content/                 # 消息、帮助、公告
├── static/                      # 静态资源
└── uni.scss                     # Design Tokens
```

---

## 代码风格规则

### JavaScript / Vue

1. **禁止 TypeScript** — 使用原生 JS（`.js` / `.vue`）
2. **使用 `<script setup>`** — 禁止 Options API
3. **导入顺序**：
   ```javascript
   // 1. Vue 核心
   import { ref, computed, onMounted } from 'vue'
   // 2. UniApp
   import { onLaunch, onLoad } from '@dcloudio/uni-app'
   // 3. 项目内部（相对路径）
   import { dispatch } from '@/shared/api/dispatchClient.js'
   import { useUserStore } from '@/shared/session/userStore.js'
   ```
4. **Pinia Store 规范**：
   - state 用 `storage.get/set` 持久化关键字段
   - logout() 必须是 `async`（因为用了 dynamic import）
   - 禁止在 state 中使用 `Set`/`Map`（序列化问题），用 `Array` 替代

### SCSS 样式

1. **Design Tokens 在 `uni.scss`** 中定义
2. **变量命名**：`$color-brand-500`, `$radius-card`, `$space-4`
3. **App.vue 的 `<style>` 必须加 `lang="scss"`**
4. **不要在 `.scss` 文件中使用 `@use`** — PostCSS 无法处理
5. **CSS 变量直接在 App.vue 内联定义**，不通过 @import 引入

### APP 源码排版（Vue、JS、SCSS）

适用于正式仓库 `src/` 的 APP、H5、微信小程序页面、组件及相关 JS、SCSS。以 `src/subPackages/account/pages/recharge/index.vue` 的充值记录入口、表单和支付反馈为例。下面给出整理后的写法，文件中尚未整理的历史片段不能作为格式样板。新增代码和本次改动的完整逻辑块按本节执行。仅在用户要求整页整理时扩大到整页。第三方、生成文件、压缩资源与原始协议文本不作批量格式化。

**文件和分区**

- 沿用 UTF-8 和文件现有换行符。每层 2 个空格，不用 Tab 混排。块之间空一行，同组连续声明保持紧凑。长行优先在标签属性、参数、条件或声明边界换行，不按字数硬切字符串、翻译键、路径或数字。
- 页面按 `<template>`、`<script setup>`、`<style lang="scss" scoped>` 排列，顶层块之间空一行。仅保留实际使用的块。全局样式、入口和已约定的共享样式保留原作用域。不要为了排版调整组件层级、插槽位置或全局样式生效范围。
- 模板按实际显示顺序划分区域。充值页可按页头、账户概览、金额与档位、支付方式、操作、弹窗阅读。脚本按上面的导入顺序起步，再按业务职责就近放置状态、派生值、监听和操作。生命周期入口与清理逻辑应容易相互定位。避免把无关业务集中成一大段声明，也不为凑分区增加空壳方法或文件。

**模板**

- 短标签和单个短文本可以同行。父节点包含多个子节点时，开始标签、各子节点和结束标签分行，子节点缩进一级。多行标签每行一个属性，`>` 或 `/>` 与开始标签的 `<` 对齐。保持 `</AppButton>` 等结束标签完整，避免出现行首 `><AppIcon`、`></view>` 的断行。
- 新标签按结构指令和键、标识和样式、业务属性、状态与可访问性、事件排列。指令与属性使用双引号。已有 `v-bind`、同名属性、修饰符和条件相邻关系按原语义保留。内联文本、金额和单位之间的空白可能影响渲染，换行后核对实际显示。

充值页的 `records-entry` 建议写成下面这样，保留原按钮、翻译键、图标、事件和层级。

```vue
<view class="records-entry">
  <AppButton size="sm" variant="ghost" @tap="goToRecords">
    <text>{{ t('account.recharge.records') }}</text>
    <AppIcon name="chevron-right" :size="14" />
  </AppButton>
</view>
```

**脚本与交互**

- 普通 JS 字符串使用单引号，沿用无行尾分号风格，保留避免自动分号插入歧义所需的分隔符。一个独立状态一条声明，解构赋值可保持原样。一个业务动作一行，短守卫可直接返回。长条件按逻辑层次换行，多行调用、对象和数组按参数或成员分行。保留短路顺序和必要括号。
- 回调和异步流程用空行区分前置校验、执行、应用结果与清理。注释说明跨端差异、权限、竞态或释放原因，不把说明搬到页面上。`// #ifdef H5` 等编译指令独立成行，保持匹配、相对顺序和包围范围。禁止为排版移动副作用导入、立即执行的监听、请求或依赖初始化。
- 例如充值页支付反馈的三个状态分开声明，便于检索每个状态的读写位置。

```js
const onlineFeedbackVisible = ref(false)
const onlineFeedbackPhase = ref('error')
const onlineFeedbackError = ref(null)
```

- 复核充值页时，从 `showRecharge` 看可见性和重复事件拦截，从 `hideRecharge`、`onUnload` 看停止与解绑，从 `startRecharge` 看确认与提交。多个入口需要同一份数据时优先复用读取流程。排版不增加接口、查单、定时器或订阅，不把每个区域拆成独立加载。其他页面按自身业务检查，无统一接口数量上限。

**样式与验收**

- 选择器按对应页面区域分组。多条属性逐行书写，属性名后用冒号加空格，每条声明以分号结束。嵌套和媒体查询按层级缩进。保留原声明顺序、回退值、单位、变量、选择器优先级和平台条件，不因整理改视觉参数或改变级联。
- 例如充值页支付方式标题的三条声明保持原顺序。

```scss
.channel-title {
  flex: 1;
  min-width: 0;
  margin-left: 10px;
}
```

- 排版修改与业务改动分别说明。对照差异检查标签闭合、文字空白、事件绑定、条件编译、判断和调用顺序、样式作用域。按项目既有规则编译和回归。只检查时列出文件、位置与建议，不自动改写。

### 组件命名

- 页面按现有业务目录组织，入口使用 `index.vue`，同目录详情等沿现有语义命名；不恢复历史 `orderSub/authSub` 路径。
- 公共组件沿 `shared/ui/` 的 PascalCase 文件或同名目录组织，业务组件复用所在模块约定。
- 分包目录沿当前 `subPackages/order`、`commerce`、`account`、`auth`、`content`，以实际 pages.json 为准。

---

## 标题栏组件统一规范

项目标题栏组件已统一收敛为以下三类，**禁止**在业务页面中自行组合 `AppBackButton` 或其他标题栏：

| 组件 | 路径 | 使用场景 | 特性 |
|------|------|---------|------|
| `AppHeader` | `shared/ui/AppHeader/AppHeader.vue` | 约 30 个标准业务页面 | 支持标题居中、返回按钮、消息入口、购物车、语言切换 |
| `AppCatalogHeader` | `shared/ui/AppCatalogHeader/AppCatalogHeader.vue` | 商品列表页 | 返回 + 搜索 + 排序 + 筛选 |
| `HomeTopBar` | `pages/home/components/HomeTopBar.vue` | 主 Tab 首页 | Logo、Tab 标题、设置和消息入口 |

三者内部统一复用唯一的 `AppBackButton` 组件（`shared/ui/AppBackButton/AppBackButton.vue`）。

### 使用规范

1. **标准业务页**（账户、安全、语言、订单、帮助等）→ 使用 `<AppHeader>`
2. **商品列表页** → 使用 `<AppCatalogHeader>`
3. **首页 Tab** → 使用 `<HomeTopBar>`
4. **禁止**在页面中直接使用 `AppBackButton` 自行拼接标题栏

### 返回行为

所有返回操作统一走 `navigator.back()`（`app/navigation/navigator.js`），`AppHeader` 内置该调用，无需页面自行处理。

```vue
<!-- ✅ 正确：标准业务页使用 AppHeader -->
<AppHeader title="安全设置" :show-back="true" :show-shadow="true" />

<!-- ❌ 错误：自行使用 AppBackButton 拼接标题栏 -->
<view class="custom-header">
  <AppBackButton @click="goBack" />
  <text>安全设置</text>
</view>
```

### AppHeader 常用 Props

| Prop | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `title` | String | `''` | 页面标题（绝对居中） |
| `showBack` | Boolean | `false` | 显示返回按钮 |
| `showLogo` | Boolean | `false` | 显示 Logo（首页用） |
| `showMessage` | Boolean | `false` | 显示消息入口 |
| `unreadCount` | Number | `0` | 未读数，> 0 显示红点 |
| `showShadow` | Boolean | `false` | 显示底部分割线 |
| `transparent` | Boolean | `false` | 透明背景（商品详情等） |
| `theme` | String | `'dark'` | `dark` / `light`（明暗图标） |

---

## 后端对接清单

当需要对接新接口时，按以下步骤：

1. **查阅 API 文档**：后端提供的接口文档
2. **确认参数结构**：检查 DTO 定义
3. **确认模块/控制器名称**：所有控制器统一带 `Mini.` 前缀
4. **禁止传入身份相关参数**：`customerId`, `dealerId` 等由后端从登录态获取
5. **在对应 api 文件中添加函数**：
   ```javascript
   export function xxxApi(params) {
     // 页面camelCase参数在这里转换为后端DTO
     return dispatch('Module', 'Mini.Controller', 'Method', { PageNum: params.pageNum, PageSize: params.pageSize })
   }
   ```
6. **由页面层传入 camelCase 领域参数，API 适配层转换为 PascalCase DTO**：
   ```javascript
   const params = {
      pageNum: 1,
      pageSize: 20,
      keyword: '搜索关键词',
   }
   const result = await xxxApi(params)
   ```
7. **运行 `npm run build:weixin` 验证**

---

## 环境配置

| 文件 | 用途 |
|------|------|
| `.env.development` | 开发环境 |
| `.env.production` | 生产环境 |

后端 Mini API 默认端口：**5002**

---

## 已知注意事项

1. **订单 API 不在 `src/api/`** — 使用 `src/subPackages/order/api/orderApi.js`，公共请求入口在 `src/shared/api/`。
2. **用户会话位于 `shared/session/userStore.js`**，不要恢复旧 `store/modules/user.js` 导入。
3. **路由常量与守卫分别位于 `app/config/routes.js`、`app/navigation/routeGuard.js`**。
4. **标题栏与固定操作栏优先复用 `shared/ui/AppHeader/`、`shared/ui/FixedActionBar/`**，禁止页面自行拼接。
5. **账号状态** — 以当前登录/会话接口返回和正式源码为准；旧 `checkAccountStatus()` 占位说明不作为当前能力依据。
6. **设备免登** — 以本 Skill 后文的设备SN自动登记规则及唯一设备免登方案为准；旧 `autoLogin()` 占位说明不作为正式实现或验收状态。

---

## 修改代码后的标准流程

```
1. 编辑代码（JS/VUE/SCSS）
2. 运行 npm run build:weixin
3. 检查输出是否为 Build complete.
4. 如有错误 → 根据错误类型对照上表修复 → 回到步骤 2
5. 确认无误 → 核对精确SVN归属；仅按当前授权纳管，不默认commit
```

## 列表、按钮与资料选择（2026-11-05用户确认）

- 修改页面先对照现有地址管理、资金流水等相同场景页面及工作区`功能文档/APP界面统一/最终方案/APP列表按钮尺寸规范.md`，沿用当前设计体系，不用说明文案替代业务操作。
- 顶部工具/次要操作复用`AppButton size="sm"`：36px高、最小72px宽、13px字、左右12px、8px圆角；列表紧凑行操作按既有ActionRow的32px视觉高度及44px触摸排布。表单确认/底部主按钮保持44/48px。手机、iPad和桌面同一操作规格，不在页面媒体查询中重定义共享按钮尺寸。
- 列表统一使用`AppContent`的下拉刷新，接入refresher-enabled、refresher-triggered、refresh/restore/abort事件，并在finally回收状态；复用`waitForRefreshAnimation`。分页使用scrolltolower和`AppLoadMore`，不另放“刷新”或“加载更多”按钮；失败态保留重试。
- 常用资料有独立的本人列表和实际新增、编辑、删除能力，业务表单从该列表选择；资料归属由服务端登录态校验，历史单据保留提交时快照。发票抬头按经销商保存多条，禁止回退为每次重填或只覆盖一份资料。
- 输入框与占位文字用14px正文token，金额占位不能继承展示金额的大字号。标题、按钮、弹框、图标、卡片直接复用公共组件及token。
- 新页面同步注册pages.json、routes常量/工厂、REGISTERED_ROUTES和ROUTE_META；按本轮实际影响验证相关交互、路由审计、定向测试与三端构建；继承仍有效证据，不机械重跑全量测试，附真实页面多尺寸截图；明确区分浏览器验证与真机验收。

### 财务汇总与记录布局

- 发票中心按已确认参考图：汇总卡只有“去开票”主按钮，金额28px突出；申请中/已开票及抬头管理放卡脚。页签和记录合并连续面板，短红线与深色选中字，不新增另一套按钮规格。
- 记录按金额/文字状态、抬头、已有编号/审核意见、时间/可用PDF操作排序；空状态有简短说明和实际申请入口。不得照搬截图中没有接口的撤销、邮箱发送或虚构票据字段。
- 手机单列，平板/桌面复用AppContent标准820px内容框；面板通过flex承接剩余空间，不手写100vh和安全区高度。沿用品牌红、无描边卡面和公共按钮/弹框反馈，减少动态效果时关闭额外过渡。
- 具体尺寸和实例见工作区APP界面统一唯一主方案，截图参考不会自动覆盖已确认的36px工具按钮、下拉刷新、多抬头服务端维护规则。

- 无数据状态必须优先复用illustrationRegistry与AppSvgIllustration现有素材，不以普通AppIcon加色块/圆底临时拼装。发票申请使用no-order，抬头列表使用no-revenue。
- 发票抬头默认状态存服务端并按主体唯一，普通新增/申请不覆盖明确默认；选择页用明确选择动作，EventChannel仅传选择结果，原页面onShow后恢复表单。取消/导航失败保留草稿，跨账号清理；兼容原生页面/$vm/组件实例的事件通道。


## APP状态页签与库存筛选（2026-11-18用户截图修订）

公共StatusTabBar统一无描边、无投影，选中以品牌红填色、未选中以中性浅底区分，按压反馈不缩放以免手机边缘留痕。库存列表、概览、流水、详情的卡片取消投影，以白色表面与间距分区；此为库存模块对原轻阴影卡片通则的明确例外，不扩大到无关模块。库存列表只保留商品查询、规格和原批量售后操作，不增加库存汇总/流水入口。库存流水采用一行类型/时间触发器，不使用多块大筛选卡；复用底部选择面板，日期先编辑草稿，确认合法范围后一次查询，取消/重置草稿不改已生效条件。既有日期UTC边界、SKU范围、权限及库存算法保持。


## 经销商库存与售后资格

经销商没有实体仓库。库存页不显示内部默认仓名称、编码或仓位。订单售后入口以服务端 allowedActions 为准，申请数量以可售后明细接口为准。

## 原生PDF静态阅读器导航例外（2026-11-22）

APP原生独立PDF预览的标题和返回必须由阅读器同窗体承载，不依赖外层Vue标题栏的z-index或延迟避让；安全区随横竖屏更新，返回意图仍通过本地官方桥交给navigator.back。H5继续使用AppHeader，发票页内document阅读器不重复显示导航；加载/失败态保留AppHeader。普通业务Vue页的统一标题栏规则不变，浏览器模拟验证不代替原生安装包真机验收。
本例外仅限现有PDF HTML阅读器，不授权业务Vue页自行拼装标题栏。详细实施从工作区功能文档/APP界面统一进入。

## 公共图片缓存与页面重入（2026-11-22）

公共图片命中有效本地缓存时直接展示，不因页面重建而隐藏图片或反复转圈；H5同进程已显示成功的精确地址可复用加载状态。APP平台识别优先uniPlatform，不能仅凭window/document判断为网页。首次下载、换图、缓存过期/失效仍保留真实加载和错误反馈；同图并发复用请求，缓存失效只移除匹配旧路径的索引并回退，旧响应不得覆盖新图或卸载页面。图片展示缓存不缓存价格、库存、权限或代替服务端校验；沿既有sign/t处理，不扩大签名去参，保留业务版本参数，持久文件默认TTL按下述7天新规则执行。

2026-11-23首载调度修订：公共图片未命中缓存时，懒加载必须同时控制显式下载，在进入视口附近后再排队；商品图默认开启，手册列表不再整页抢先预下载或把远程DTO地址改成本地路径。有效本地缓存仍直接展示。下载网络并发保持4，下载完成即释放网络槽，保存期间同图继续去重。缓存索引首次空闲分批读取，此后增量维护；不得在每张图显示或保存前同步遍历全部缓存。过期/超量清理在空闲时分批执行，最多500条为维护完成后的上限，下载期间可暂时超过；清缓存使旧下载/保存/维护失效，不得重新写回旧索引。观察接口不可用时回退正常加载，保留加载与失败反馈。


## PDF持久缓存与资源预下载（2026-11-22）

产品手册采用文件分片与整本页预览两层本地缓存：首次原件仍按256KiB Range读取，首屏之后后台顺序生成全部页面的JPEG预览，落盘一页释放后台画布一页，前台与后台合计最多两个绘制任务。所有页真正保存成功才显示“页面就绪”，不能把文件缓存完成冒充页面准备完成；中断保留已保存页，下次只补缺页。完整页预览命中时轻量bootstrap直接显示本地页图，不加载viewer/PDF.js/worker；点击“高清预览”才进入原件。预览最长边2048、宽不超过1600、单页画布不超过350万像素，独立IndexedDB默认7天、单本128MiB/总256MiB；原文件缓存仍单本256MiB/总512MiB。身份、域名、路径与真实版本参数入键，仅沿既有七牛sign/t去重，清理代际同时使两层旧缓存失效；缺失/损坏页回退原件并重新准备。存储或准备失败必须显示部分就绪，不假报完整；发票/私有凭证不写公共页预览。公共图片/普通文件仍沿uni.saveFile默认7天、空闲维护后最多500条、网络下载并发4，未命中图片按视口附近排队；H5图片用HTTP缓存。目标设备需先更新包并完成整本准备，电脑与平板不共享缓存，不承诺未经真机测量的固定秒数。

## APP缓存完善第二阶段（2026-11-23）

公共图片/普通文件的uni.saveFile缓存按7天、空闲维护后最多500条执行，并增加单文件32MiB、总量128MiB的初始预算；此预算待设备测量调整，仅适用于resourceCache，不覆盖手册PDF独立IndexedDB的既有预算。大小未知或超限时本次使用临时文件，旧索引元数据只在空闲分批补齐。删除以原生success/fail为准，失败保留精确路径和待删状态；并发清理合并，新请求等待清理完成，旧代际不登记。尚有保存任务时清理回执必须标明未完成，不能假报全部成功。Storage满导致持久登记失败时只保留本进程可证明归属，重启后不可宣称仍可追踪。

商品目录仅对无显式query入口恢复同主体/权限/语言的短时筛选快照，单条版本化、30分钟有效、序列化值最多8192字符；退出及清缓存时移除。当前只恢复关键词、分类、排序、库存筛选，重新读取第一页，不持久化价格、库存值、权限事实或完整列表。该期限为本轮默认选择，后续可按验收调整。

## P1图片调度与商品新鲜度（2026-11-23）

沿用公共缓存四网络槽，组件订阅按当前可见、附近、普通后台请求顺序排队；同优先级保留先到顺序。组件离屏、页面隐藏、换图或卸载释放自己的订阅，最后一个消费者离开才撤销排队任务或调用可用的downloadTask.abort。已有普通Promise调用继续持有任务，不能被其他组件误取消；原生取消抛错时仍占用网络槽直到真实完成。保存阶段保持同图去重，缓存命中继续直显。连续观察视口和附近范围，观察不可用正常加载。

商品列表与详情按60秒初始新鲜度预算重新校验。列表按实际可见卡片及刚访问商品ID串行读取原详情接口，原数组顺序、筛选、页码和滚动保持；滚动触发检查至少间隔5秒。详情过期静默刷新，保留仍存在的SKU选择和图片位置。失败保留当前展示，不把旧展示作为交易授权；账号、权限、语言变化及卸载/查询变更由代际阻止旧响应。60秒和5秒为本轮初始策略，待设备和接口测量调整。

图片可能来自本地、相对地址、七牛及其他远程来源，不得统一追加七牛/OSS/COS处理参数。供应商图片规格必须逐域名核验处理能力、参数缓存键和签名后才能启用；未核验保持原URL。此次不认定CDN缩略图及iPad验收已完成。

## APP全列表加载反馈（2026-11-23）

AppContent统一管理原生下拉视觉状态，先下发true再派发业务事件；业务无操作或快请求未留下状态变化时也收起控件，正常请求仍按父级refresherTriggered结束。下拉反馈沿既有560ms最短周期。所有下一页请求在既有refreshAnimation.js中复用waitForPaginationResult；唯一PAGINATION_FEEDBACK_MIN_MS初始400ms，请求与最短反馈同时计时，达到max(请求耗时,400ms)后才追加数据或交还原异常，慢请求不额外补等。首次进入、搜索/筛选重载不增加分页等待。AppLoadMore和AppContent触底间隔引用同一常量，业务锁保留至请求与等待结束，不串行叠加两轮等待。提交结果前复核原查询代际，卸载/刷新使旧响应失效；不宣称已取消底层网络。花瓣动画周期保留用户0.8秒，底部64px预留沿现有组件，加载/错误/无更多按真实结果显示。价格、库存、权限和身份失效继续原服务端校验及清理，不为等待动画扩大缓存。有限静态列表不虚构分页，图片加载独立，不把分页反馈等同图片就绪。400ms为本项目当前初始选择，后续依据目标设备测量只修改唯一常量，不冒充京东官方参数。

## 图片快速滑动防抖（2026-11-23）

在P1四槽及共享订阅基础上，未缓存远程图片先经过短驻留判断：实际可见64毫秒、仅附近160毫秒后放行，离屏/隐藏/卸载撤销尚未放行的计时；可见任务仍优先。有效本地缓存沿原直显，不增加驻留等待。已开始且最后消费者离开的下载保留120毫秒复用窗口，再次订阅复用原任务；未开始任务仍立即出队。若当前屏任务排队且四槽已满，立即回收无人使用的宽限下载，不能让复用窗口阻塞当前视口。正常持有者、后台Promise持有者及保存阶段仍受原共享保护。原生abort异常时保持原网络槽等待真实完成。

64/160/120毫秒为本轮初始策略，须说明未缓存首屏可能增加短等待，真机弱网/快速往返性能仍待测量。本策略按驻留防抖，并非已经实现速度估算、解码内存控制或长列表窗口化。


## 公司介绍整篇富文本（2026-11-24修复）

公司页使用CompanyRichText连续展示content，缺失才按原顺序拼接sections；不重复或手动拆成卡片。原生rich-text受信任标签不含section/article，转换为div后渲染，H5正文样式按用户暗红参考在CompanyRichText组件自身唯一前缀样式内维护；App/小程序关键节点排版内联写入且随窗口宽度重算，不能把H5外部class样式有效当原生已通过；宽屏左标题右正文，窄屏上下排列，时间轴使用真实节点，产品图网格专属反色；多个正文兄弟节点归到同一右栏。不使用白底阅读卡替代本次用户参考。沿既有安全清理与URL签名；APP命中本地缓存图片直显，未命中先占位，再复用resourceCache替换，内容切换及卸载拒绝旧结果。小程序原生rich-text保留网络图片，不写入其不支持的本地路径；H5沿HTTP缓存。官方依据：https://uniapp.dcloud.net.cn/component/rich-text 。仅本次公司页落地，未批量重写其他富文本页面。


### 图片标签重写与严格解析（2026-11-24）

图片HTML重写时先移除原标签末尾自闭合标记，再追加属性，最终仅在全部属性之后输出关闭标记；不能生成属性中间的斜杠。共用图片规范化须保持幂等、URL/签名/版本及其他属性，并用已安装UniApp严格解析器验证实际API→规范化→公司富文本完整链路，浏览器DOM容错不能代替该验证。验证实际源码和已安装解析器，不修改node_modules，不捕获后假报成功。


## 标题栏自定义表面与壳层（2026-11-24）

公共AppHeader允许backgroundColor纯色/RGBA、background渐变、foregroundColor文字图标色、buttonBackgroundColor按钮底色及dividerColor分隔色；transparent仅清除背景，不降低标题或按钮整体opacity。优先级transparent→background→backgroundColor→原默认，theme继续负责原生状态栏明暗。AppPageShell标题层100、内容独立层0、页面覆盖层200；默认保留标题占位，显式headerOverlay才悬浮覆盖内容，背景色可通过backgroundColor覆盖安全区。使用透明悬浮模式时，业务页按真实内容决定顶部是否需要留白；普通页继续默认占位模式，不手工复制安全区算法。标题/返回/右侧图标配色同步，禁用操作保持禁用色。公司页采用暗红渐变与浅色主题，按钮使用低透明白底；仅公司页落地新配色，不批量改其他页。


## 关于App与原生正文边界（2026-11-24）

资讯公司正文页对用户命名为“关于我们”，设置及个人中心的应用信息入口命名为“关于 App”。关于App只接项目真实能力，不填写示例电话/邮箱/备案或虚构反馈、注销接口；版本取实际安装包/manifest，手动检查复用原版本接口及更新器。关于我们仅在正文成功就绪时使用暗红标题/底色，加载、失败、空数据统一浅色。H5富文本保留组件CSS；App/小程序关键节点颜色、字号、布局、时间轴与网格内联写入节点，按useResponsive.windowWidth重算，不依赖外部class样式传入原生rich-text；App标题静态布局不依赖sticky，图片filter等效果仍需原生真机验收。功能验收见工作区APP界面统一当前主方案与实施记录，局部浏览器模拟不等于iPad底座真机。

## 定制Android平板设备认证（2026-11-30）

遵守[唯一设备免登方案](<E:/MyWork/Codex/经销商下单系统/功能文档/账号与安全验证/最终方案/定制平板设备登录与长期免登_实施方案.md>)：Native.js只传公开身份和DER签名，私钥不可跨桥导出；安装身份放noBackupFilesDir，不能放resourceCache或退出清理域。未匹配设备沿普通密码登录，不增设用户选择；设备身份损坏不能阻止普通登录。续期合并并以代际拒绝迟到响应，不自动重放业务写入；离线退出保存原sid补偿，普通重新登录不能丢掉它。H5／小程序不调用Android能力。构建、隔离基座联调与正式签名业务包验收分层记录；本轮按用户要求不测试正式包。


设备SN自动登记最新口径（用户2026-11-30）：后台预录SN并分配具体账号，选择经销商默认主账号，可选具体子账号，不扩大为主体下全部账号通用。定制平板正常密码登录时内部生成持钥证明，服务端匹配SN/账号/原行版本后自动登记；已有密钥不能由客户端覆盖，显式重置需权限、原行版本及原因。APP不展示绑定卡片、SN、登记码/二维码、生成复制按钮、免登开关或绑定过程提示；未匹配/解绑/密钥不符仍可普通密码登录，冻结和密码错误不能降级成功。此口径替代本功能旧的人工配对/显式免登选择；续期、撤销、账号/主体代际、资料白名单及测试隔离保持，详细见唯一设备免登方案V1.3。


## APP列表入口精简（用户2026-11-30）

列表卡片已能进入本条记录详情时，不再展示重复的“查看详情”“查看明细”等入口；按实际处理方法核对，名称为“查看物流”“填写物流”但只跳转同一详情且无独立操作的，也移除。保留卡片导航、真实业务操作、跳转关联记录及PDF/凭证等独立能力；无剩余操作时不渲染空操作区。读屏标签不等同可见按钮，不机械删除无障碍名称。


## 旧版WebView边距兼容（2026-12-01）

公共页面横向边距默认使用 --page-padding-base（手机16px、600px起24px）；只有独立 max(0px, 0px) 与完整安全区表达式的 @supports 均通过，才覆盖 --page-content-gutter。底部安全区以 --page-safe-area-bottom 默认0px、独立 env() 检测后增强，首页内容与底部导航共用。不能只在同一 padding 前追加常量并期望变量代入失败后回退，也不能以自定义属性声明检测代替实际属性检测。保留原横屏安全区、首页/分类零底部留白覆盖和已有断点；模拟验证不能冒充旧手机原生包验收。

详细规则与验收统一从[工作区APP界面统一](<E:/MyWork/Codex/经销商下单系统/功能文档/APP界面统一/README.md>)进入。


## Chrome58卡片间距与图片占位（2026-12-01）

目标MI 5X基座实测Chrome58，支持Grid/grid-gap但不支持gap、Flex gap、max、env与aspect-ratio。所有三端样式经scripts/postcssLegacyGridGap.js在原gap/row-gap/column-gap前生成等值grid别名，保持值、important、声明顺序及断点；仅检测CSS.supports(gap)不能证明Flex gap可用。主要纵向卡片按本页明确的方向和断点使用相邻外边距，禁止无差别给全部子节点加margin；本轮@supports not(gap:1px)专门覆盖已实测Chrome58，不宣称覆盖Chrome66–83的Flex gap缺失。公共商品图片须为不支持aspect-ratio的内核保留正方形占位。

HBuilderX运行需重载本次Vite/PostCSS配置，不能仅以热更新前的样式判断未修复。正式说明与验收从工作区APP界面统一README进入。


## 全组件兼容与居中（2026-12-01）

APP以实测MI5X的Chrome58为本轮兼容验证基线。居中/定位优先通过postcssLegacyLayout展开place-*、inset及当前中英文LTR逻辑边距；安全区统一使用有0px缺省值的--page-safe-area四边变量，env仅在支持检测内赋值。min/max/clamp只能用明确的旧内核尺寸回退，不猜测未知表达式；新增表达式同步postcssLegacyMath、测试及npm run audit:compat。运行时标准API按实际使用在main最先导入runtimeCompatibility，使用显式core-js依赖，不能把语法转译当成API兼容。启动状态机、品牌展示时长、业务请求和导航契约保持。

兼容审计是新增函数回退门禁，不能代替视觉或真机。静态PDF/依赖包不计入自维护组件扫描；全量失败须保留并与独立修改前基线比较。说明统一从工作区APP界面统一README进入。


## gap统一治理当前状态（2026-12-01）

状态/按钮第一批仅23份样式已改、48组局部几何和43项回归通过。全量gap已建立逐声明清单，尚未逐布局完成兼容；audit:compat输出gapCoverageComplete=false，禁止把扫描、别名存在或数学函数回退通过表述为全项目Flex gap验收。详细入口见工作区APP界面统一README。


2026-12-01 gap第二批：已核对的公共图文/骨架及交易子行9份样式、60组几何和83回归通过；紧凑骨架行距显式8px并消除现代gap叠加。整个APP的gap覆盖未完成，仍按全量清单逐容器核对，不能以该批构建通过替代全量兼容验收。详细记录从工作区APP界面统一README进入。


2026-12-01 gap第三批：规格/库存/账单财务/配送与公共列表、分组、网络提示、图片查看、搜索头11份样式，135组几何/107回归通过。购物车反向数量行当前仅一个真实子项，不加虚假间距；账单760px断点保持。全量gap仍未完成，详细从工作区APP界面统一README进入。


## 分类点选反馈（2026-12-01）

分类一级/二级点选先同步更新选中，不套用下拉刷新或分页最短反馈，不为滚动复位增加动画等待。首组请求立即启动；右栏保留原展示快照，在后续绘制帧重建首组，过渡期间拦截旧右栏跳转。后续分组接近内容底部才逐组请求和挂载，以单个尾部观察器补齐实际视口，观察器不可用用容器测量和scrolltolower回退；缓存命中也不一次挂载所有分组。新选择停止旧选择后续批次，已受理请求仍受授权代际保护并只缓存原分类，不宣称取消底层网络。分类树更换立即清除旧展示；隐藏、卸载及连续点选撤销过期绘制与观察回调。保留原缓存期限、价格权限和刷新反馈契约。此为累计渐进展开，不是完整列表窗口化；隔离组件和分帧测试不能冒充原生手指耗时。

详细实施见工作区APP界面统一README本日分类优化记录；其他gap治理仍未全部完成。


## 售后列表与帮助中心（2026-12-02）

售后列表按参考图仅保留类型、真实状态、商品、数量/日期、售后号和退款金额，整卡进入详情，列表不显示按钮；取消申请和关联订单移入详情并保留原状态/权限限制，未定价不冒充0元或到账。帮助中心正式分类/正文由System维护，APP仅查询启用分类下已发布文章；管理端状态/类型沿正式sys_dict，不写本地映射或示例客服。正文使用独立白名单富文本字段并保留原可读正文兼容旧APP和搜索；管理端沿既有编辑器/七牛上传，上传期间阻止保存与关闭，APP复用原生富文本和图片缓存，关键样式内联，旧纯文字转义展示；编辑CAS冲突保留草稿、重新读取前确认，不覆盖。详细规则与实际验证从[帮助中心唯一主方案](<E:/MyWork/Codex/经销商下单系统/功能文档/帮助中心/最终方案/帮助中心_正式实施方案.md>)进入，不表示已部署或真机验收。


## APP列表状态与售后按钮当前口径（2026-12-02）

经销商APP除商品列表外的业务列表状态统一公共StatusTag的variant="dot"（6px圆点＋真实状态文字，无标签底色），保留原状态/字典来源；筛选、数量徽标、默认/分类标记和加载反馈不作为业务状态改写。商品列表不加圆点，保留原库存文字/缺货提示，分享商品列表同样只显示状态文字；非列表标签默认外观保持。售后金额文案改为“退款金额”/Refund amount，金额来源与到账语义不变；详情动作直接复用订单详情ActionRow及溢出菜单，不用sm工具按钮，原取消资格保持。真实进度说明归入详情，终态优先。管理端不在本轮UI范围。唯一细则与证据从[APP界面统一](<E:/MyWork/Codex/经销商下单系统/功能文档/APP界面统一/README.md>)进入。


2026-12-02帮助中心参考图修订：帮助中心首页按用户参考采用搜索、双列分类卡片、推荐问题与连续文章面板；分类名称和文章内容来自正式接口，推荐仅按后端recommended标记且首屏最多5条，其余已加载文章在下方显示，不重复、不漏记录。筛选/搜索时合并展示实际结果并可清除条件；分页按原完整items/totalCount推进，隐藏/账号/语言等代际保持。分类图标与辅助短语仅是展示元数据，未知分类回退实际文章数，不硬编码分类ID或正文。联系资料仍只展示核实配置。 当前唯一规格和实际验证从[帮助中心主方案](<E:/MyWork/Codex/经销商下单系统/功能文档/帮助中心/最终方案/帮助中心_正式实施方案.md>)进入；该参考图轮次为历史APP展示调整，当前实现、迁移与验证以帮助中心唯一主方案为准。


## 规范覆盖验收（2026-12-03）

页面/API规范检查先按实际改动列覆盖表，逐条注明来源、适用文件、自动或人工方式、证据及通过/违反/不适用/未检查；待人工候选不计通过。Vue/JS/CSS用对应解析器，新增自动规则需真实正反例和边界例；编译或固定检查数不替代公共组件、视觉/交互、身份与异步语义的人工复核。仅本轮范围，不因检查Skill触发全仓或真实资源回归；未执行如实列明。共同方法执行工作区唯一Service规范12.1及全项目可读性规范，不把C#接口文件规则机械套到Vue组件。


## 测试资产版本边界（2026-12-04）

用户2026-12-04确认：三端测试模块、测试源码、辅助类、固定测试数据和测试专用配置只保留本地，不新增跟踪；已有测试资产退出跟踪并保留本地文件。后端沿现有SVN，管理端与APP沿各自现有Git，不转换仓库，不提交。退出跟踪不等于删除源码或免除回归；测试资源安全规则保持。正式业务源码、维护工具和说明文档继续按原规则纳管。

## APP资金待办数量（2026-12-08，数字角标修订）

资金待办以性能和请求数量优先。用户2026-12-08修订：“我的”资金中心图标显示两类待办合计项数的数字角标，1至99显示原数，超过99显示99+；资金中心内部两行分别显示完整“待支付 N / 未结清 N”，不截断为99+，不恢复外层两行摘要。合计是待办项数，不是订单数或金额。零、加载和查询失败隐藏提醒，原入口保留，无闪烁/呼吸动画。账单双视图、按需还款及原缓存/并发/资金规则保持。

两类数量仍用原单接口/单聚合查询、同身份单槽30秒内存缓存和在途Promise合并，无轮询、不预取业务明细。初次统计安排在原请求结束后，不阻塞主体内容；手动刷新与确认支付/取消后失效沿原契约。缓存只负责展示，不替代金额、资金、权限与状态的服务端校验；不宣称未经测量的实时性或容量。

账单单页保留“未结清/全部账单”两视图：默认未结清跨全部账期、不放月份筛选；全部账单才显示月份并按该月读取所有原状态。列表删掉分页拼出的金额汇总、重复日期及非必要元数据，详情保留真实账期/金额/流水。一次只读当前视图；快速切换串行保留最新查询，不同时预取两套列表，旧响应不能回填。

还款是经销商授信还款，沿原服务端按较早账期分配，不伪装为指定结清当前账单。操作统一在未结清视图的按需弹层，用户打开才读取账户/已用授信，确认账户和金额后沿原RepayCreditFromBalance提交；不从已加载账单求和计算全部应还。未知响应在本组件内重试原账户/金额/幂等键，服务端明确成功后才失效待办缓存；不扩展为新的资金算法或已完成跨进程恢复。详情只查账单，不预加载资金上下文。

当前契约及验收统一从[快递费用README](<E:/MyWork/Codex/经销商下单系统/功能文档/快递费用/README.md>)进入；仅原待办数量及展示例外，不开发报表、导出或改变账单核销规则。

## 农行云智付付款范围（2026-12-08）

农行配置统一使用Channels数组，Kind分WeChat/Alipay/AggregateQr；每组独立MerchantId和TerminalId，微信SubAppId仅放WeChat组，公共应用/证书/通知仍在根节点。新下单固定选本组，生命周期按原交易渠道选本组；缺项/无效/重复不借其他组，冻结商户不符拒绝恢复。旧平铺身份字段已移除，正式值由银行提供；支付宝APP协议缺口不以聚合码或固定buyer_id替代。


动态聚合码是独立二维码收款能力，不将其解释为唤起收银台；当前渠道显示范围按2026-12-10后端调配规则执行；农行各协议仍独立，不自动回退渠道。农行范围为经销商充值与快递费直付，各渠道使用自身真实协议；不得将两个SDK按钮共用动态聚合码。后端旧渠道及历史恢复保留，分享不切换。微信APP/Native已接入银行wechatorder；APP只使用银行原始SDK参数并冻结恢复。支付宝V5仅明确小程序和必填buyer_id：接口已实现，APP授权/调起协议缺失时按钮暂不可用，禁止固定buyer_id或把平台订单号当orderString。银行开放appid/appSecret、云智付报文appid和微信sub_appid分别核对配置；支付宝可选app_id仅随协议请求传入，不设当前APP静态项；RSA/AES请求与SM2公钥通知验签分开，不新增商户国密私钥配置。充值/余额/订单付款仍按G01独立，费用不写充值或账户流水；SDK与客户端回跳不表示到账。配置默认关闭，未部署、未业务库迁移或真实银行联调。协议与实际验证从工作区功能文档/支付与充值/最终方案/农行广东云智付_接入方案.md进入。


## 支付方式后端调配（2026-12-10）

2026-12-10用户确认支付方式由后端调配：充值与快递费APP按服务端methods渲染、按clientAction执行，不按业务渠道编码设客户端白名单；仅下发数据库启用、场景适用且已实现/配置有效的渠道，不做故障切换或自动选择其他渠道。基线APP内置wechat_sdk/alipay_sdk/qr_code/web_redirect，后续渠道复用已有能力只改后端；新原生能力仍需APP发版。支付宝直连充值可使用已有协议，费用未实现支付宝适配不下发；农行支付宝APP协议缺口仍不可伪造参数。密钥和商户身份留文件，sys_config只管非敏感业务配置。30秒会话/平台/场景缓存与并发合并；新意图事务实时核验停用，原交易查询/通知不被关闭；付款中/终态不读目录，SDK回调不代表到账。源码及本地分层验收完成，真机SDK/银行联调未完成、未部署。当前方案及验收从工作区功能文档/支付与充值/README.md进入。


## 项目负担审核（2026-12-10）

需求方案与代码交付必须执行[全项目可读性规范的项目负担与必要性审核](<E:/MyWork/Codex/经销商下单系统/功能文档/项目资料/最终方案/全项目代码可读性规范.md>)：定向比较运行、结构、维护成本与真实收益；重点核对重复请求/查询、常驻任务、缓存生命周期和无必要抽象。给出通过/需调整/待测量/不适用及证据，源码推断不冒充性能实测。优化不得削弱认证时效、业务新鲜度、事务/幂等及资源安全；不据此默认全仓审计或压测。详细正文仅在上述唯一规范维护。


## 订单与库存售后独立配置（2026-12-10）

原feature.after_sale_application及afterSaleApplicationEnabled只控制订单新售后；新增feature.inventory_after_sale_application及inventoryAfterSaleApplicationEnabled只控制库存批量新售后。复用sys_config和统一管理接口，GetFeatures一次查询两项，无新轮询/缓存。0181首次继承旧值且重复执行不覆盖独立值；运行时库存新项缺失关闭。两类权限、资格、金额和原意图幂等及历史后续处理保持。APP库存必须读取新增字段，旧APP不保证独立显隐，发布需配套升级。唯一详细方案：功能文档/系统权限与运维/最终方案/系统功能配置_实施方案.md。本节覆盖旧“两类售后共享总开关”口径。


## 采购订单内嵌在线充值入口（2026-12-10）

采购收银台原固定wechat_native通道已改为复用recharge场景统一支付目录、CreateAppRecharge及clientAction执行器。按平台/数据库启停/场景/实际网关能力展示方法和名称；农行聚合码作为qr_code扫码能力，不解释为银行网页收银台。明确启用的微信/支付宝直连按已有能力提供，不因农行失败自动切换渠道。SDK/网页返回不确认到账，仍经原RechargeStatus服务端充值单号与金额核验后，用主体默认资金账户余额按原订单确认幂等键结单。保持G01三个独立事实及资金权限，不改银行协议或原余额/授信算法。

同一订单/批次的在途充值冻结渠道、账号/资金账户、金额和客户端请求号；关窗/刷新/切换目录只恢复查询原单，未终结前不创建第二笔。SDK取消仍保留核对；已关闭/失败响应不得再次执行SDK。旧无channel的持久意图按原wechat_native恢复，不能作为新单的自动回退。渠道停用后原在途查询继续；新单仍由后端事务实时校验配置。前台目录复用原30秒缓存/并发合并，轮询不重复读目录。

本轮APP本地实现与验证结果见工作区功能文档/支付与充值/实施与验收/20261210_订单收银台接入统一支付目录.md；未部署、未真实银行付款或真机SDK联调。


## 订单在线充值渠道与金额切换边界（2026-12-10复核）

新意图提交前可选择渠道；生成在途/超时及0/1/5/6状态冻结原渠道、金额、账号、资金账户和请求号，SDK取消/二维码过期/关闭弹窗不等于关单。服务端3/4终态后才允许以新请求号重选渠道金额。每次生成响应执行SDK/展示二维码前、充值到账自动余额结单前（含手动查询）均核对当前金额/账户/可付性；不一致保留原充值事实，不自动扣旧金额或再收款。当前无APP主动关单能力，不能用清本地缓存模拟换渠道；跨设备独立充值仍依后端资金/订单幂等，本轮不宣称全局唯一收款意图。详细状态表见支付与充值/实施与验收/20261210_订单支付渠道与金额切换场景复核.md。
