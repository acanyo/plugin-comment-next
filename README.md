# 评论组件 Next

评论组件 Next 是为 Halo 打造的下一代评论系统，提供更现代的评论框、评论列表、互动能力和后台管理能力。它不仅支持富文本评论、图片上传、表情包、私密评论、评论精选/置顶、举报、黑灰名单、验证码和徽章体系，也可以结合 Halo AI Foundation 提供 AI 写作、@AI 自动回复、AI 自动回复管理和 AI 恶意评论拦截。

UI 部分基于 Svelte Web Component 构建，由插件自动注入到 Halo 主题的评论位中使用。

运行环境：Halo 2.27.0 及以上。

![Cover](./images/img.png)

## 功能特性

- 富文本评论框：支持图片上传、表情包分页、每页数量配置、私密评论、移动端适配和主题 CSS 变量定制。
- 评论互动增强：支持文章表情回应、评论/回复表情回应、评论精选、评论置顶、用户徽章和评论举报。
- 头像降级：支持默认头像池和按身份生成的本地图案。
- 内置 IPv4 和 IPv6 属地库。评论与回复保存后异步解析省份或国家（如「广东」「日本」），站长也可配置在线查询。
- 图片上传：支持 Halo 附件库和 ImgBB，可分别配置登录用户与未登录用户的上传方式、大小限制和安全拦截。
- 验证码：支持图片验证码、GeeTest、ALTCHA、Cap、Cloudflare Turnstile 和 Google reCAPTCHA（v2 复选框 / v3 评分），统一在提交评论时弹出验证。reCAPTCHA 默认使用中国大陆可直连的 `www.recaptcha.net`，也可切换回 `www.google.com`。
- 安全管理：支持 IP、邮箱、用户名、关键词、域名、UA 的黑名单/灰名单规则，支持精确、包含和正则匹配。
- 评论邮箱：支持提交前拒绝指定匿名邮箱、拦截示例邮箱，自动防止匿名评论冒用管理员邮箱；同时覆盖主评论与回复。
- AI 能力：支持 AI 写作助手、@AI 自动回复、AI 自动回复候选审核、AI 恶意评论识别和拦截通知。
- 后台管理：提供按邮箱、IP、评论者、内容和来源组合查询，以及评论表情、举报记录、AI 回复管理、AI 拦截记录、黑灰名单、徽章设置等控制台菜单。

## 配置概览

插件安装后，可在插件设置中按 7 个精简分组配置（从旧版本升级时，可在「基本设置」顶部点击「一键迁移旧版配置」）：

- 基本设置：评论分页、回复分页、回复预加载、设备信息、片段评论、图片灯箱、回复通知开关、私密评论与回复，以及评论框/编辑器设置与互动增强装扮开关。
- 头像与资料：头像服务（WeAvatar、Gravatar 及自定义 HTTPS 模板、适用范围与默认头像池）、QQ 昵称自动获取、IP 属地（内置离线库、可选在线查询与历史属地补查）。
- 安全与风控：验证码（字母数字、算术、GeeTest、ALTCHA、Cap、Cloudflare Turnstile、Google reCAPTCHA v2/v3，按游客/全部用户/指定角色生效）、匿名评论邮箱限制（拦截示例域名、保护管理员邮箱、禁止名单）以及评论/回复举报与自动待审核。
- 表情与图片：图片上传（Halo 附件库 / ImgBB、分身份策略与限流）以及表情与 Lottie 设置（默认暂停、每页数量、最大尺寸、跨域 Host 白名单）。
- 互动与徽章：文章/评论/回复表情回应、首评与管理员徽章配置，以及读者排行排除用户/邮箱。
- AI 助手：AI 写作助手、@AI 自动回复、接口防盗链与限流，以及独立开关的 AI 自动回复和 AI 恶意评论拦截。
- AI 提示词：统一维护写作助手、AI 自动回复与 AI 恶意评论审核三项提示词，并支持一键获取当前版本默认提示词。

如果只想保留 @助手，在「AI 助手」中关闭「显示 AI 写作按钮」，开启「允许 @AI 自动回复」。可在「回复签名」填写多行纯文本，助手会在每条提及回复的末尾附上签名。

### 验证码服务准备

- Cloudflare Turnstile：在 Cloudflare 控制台进入 Turnstile，添加站点并复制 Site Key 与 Secret Key。站点域名需与博客访问域名一致。
- Google reCAPTCHA：在 [reCAPTCHA 管理后台](https://www.google.com/recaptcha/admin) 注册站点，按需选择 v2 复选框或 v3 评分，复制站点密钥与密钥。v3 还需设置分数阈值（默认 0.5，低于阈值视为失败）和 action（默认 `comment`）。
- reCAPTCHA 服务地址：默认 `https://www.recaptcha.net`，这是 Google 官方提供的备用域名，接口路径与 `www.google.com` 完全一致，中国大陆可直连；如站点与访客均可访问 Google，可在设置中切换为 `https://www.google.com`。若站点设置了 CSP，需要把所选域名加入 `script-src`、`connect-src` 与 `frame-src`。

徽章图标在选择后保存为 SVG 内容，前台使用内嵌图片显示，保留图标原有颜色；单色图标跟随徽章颜色。默认图标已随插件打包。旧版自定义规则若仍保存 `图标集:图标名`，在后台编辑并保存一次即可转为内嵌内容；更新前的旧规则继续兼容外链加载。首评和管理员设置中的旧图标需重新选择后保存。手动配置的外部图片地址仍需要访问对应图片服务。

### 匿名评论邮箱限制

在「插件设置 → 安全与风控 → 评论邮箱限制」中配置以下规则，主评论和回复均生效。

- **拦截示例邮箱**：默认拒绝 `example.com`、`example.net`、`example.org`、`localhost` 及 `.example`、`.test`、`.invalid` 域名和子域名下的地址。不会因为前缀是 `admin`、`test` 或 QQ 邮箱是纯数字就直接屏蔽。
- **保护管理员邮箱**：默认禁止匿名填写系统超级管理员，以及“徽章设置 → 额外管理员用户”的当前邮箱。管理员本人登录后使用账号身份，可正常评论；更换管理员邮箱后下次校验使用新地址。
- **禁止匿名评论的邮箱**：按完整地址添加本站经常出现的假邮箱、占位邮箱或其他需要保护的地址。忽略大小写和首尾空白，保存后对后续提交生效。
- **禁止匿名评论的邮箱域名**按域名及其子域名匹配。例如，添加 `mail.com` 会拦截 `user@mail.com` 和 `user@sub.mail.com`，`user@othermail.com` 仍可使用。

命中任一限制时，服务端返回 `400` 和统一提示“该邮箱不能用于匿名评论，请更换邮箱或登录后重试。”，不会创建评论或回复，评论框保留草稿。名单与管理员邮箱不通过公开配置接口返回，提示也不区分命中原因。

此功能只校验匿名填写的邮箱，不追溯处理历史内容，也不验证任意邮箱是否真实存在或属于填写者。需要限制已登录账号、关键词或其他行为时，继续使用现有黑灰名单和评论审核功能。

## 可选依赖

- 安装并启用官方「内容安全」1.x 后，在「内容安全 → 保护配置 → 检测场景」开启「评论与回复提交及修改」，选好文字或图片检测服务并启用保护。普通评论、回复和正文编辑沿用 Halo 的提交前检测。AI 自动回复、@助手回复和后台选定发布的 AI 回复也在写入前按同一场景检查最终文本。检测未通过时可在「内容安全」中查看记录。[官方配置说明](https://www.halo.run/store/apps/app-q81x2ixx)
- AI 相关功能依赖 [Halo AI Foundation](https://www.halo.run/store/apps/app-acslk9nu)。未安装或未启用时，普通评论、上传、验证码、举报、黑灰名单等功能不受影响。
- Lottie 表情依赖 [Lottie 动画插件](https://github.com/SwaggyMacro/plugin-lottie)。未安装或未启用时，普通 Emoji 与图片表情不受影响；动画素材的授权由站点管理员自行确认。
- GeeTest、Cap、ImgBB 需要站长自行准备对应服务或密钥。
- Halo 附件库上传需要在插件设置中选择存储策略和存储组。

## 使用方式

1. 下载：访问 [Releases](https://github.com/acanyo/plugin-comment-next/releases) 下载 Assets 中的 JAR 文件。
2. 安装，插件安装和更新方式可参考：<https://docs.halo.run/user-guide/plugins>。

> 需要注意的是，此插件需要主题进行适配，不会主动在内容页加载评论组件。

### 文章片段评论

在已显示评论组件的文章或独立页面中，鼠标移到正文段落时，段落右侧会出现“评论此片段”气泡。选中部分文字后点击气泡，可只引用选中的文字；手机端通过长按选择文字使用。点击后会滚动到当前文章的评论框，并显示可移除的原文引用，已有评论草稿会保留。

输入评论后提交，引用以普通引用块随评论保存，沿用当前站点的登录、验证码、审核和私密评论规则。引用最多保留 1200 字。正文保留主题原有的颜色、背景和文字装饰，不插入标记元素或覆盖样式。鼠标在已参与讨论的片段短暂停留后仅显示评论数气泡，点击气泡才展开评论内容；悬浮、长时间停留或键盘聚焦都不会自动展开。展开后可继续阅读，点击外部或按 Esc 关闭。手机上点按片段显示气泡，再点击气泡查看评论，滑动阅读不会触发；可加载更多或继续评论该片段。

刷新后插件通过原文与前后文重新定位。文章改动后，仍能唯一匹配的片段会继续关联；片段被删除或出现无法区分的重复文字时，不强行关联原文，已保存的评论和引用仍保留。计数按片段的主评论统计，不包含回复数，且不受页面普通评论分页影响。

无需新增主题模板标签。插件自动识别现有的文章正文容器或 `article` / `main` 区域，排除导航、侧栏、输入框和评论内容；多个评论组件无法确定归属时不显示入口。可在“基本设置 → 启用文章片段评论”中关闭。

### 评论与回复设置

- 开启「支持私密评论和回复」后，游客可以提交私密内容。管理员和登录作者可以查看，已审核的私密回复也对被直接回复的登录用户可见。游客填写的昵称和邮箱不能用作查看私密内容的身份凭据。
- 开启「允许评论者选择是否接收回复通知」后，可在每次评论或回复时单独选择。投递使用站点已有的 Halo 通知渠道。
- 编辑器设置可关闭表情选择器。点击回复中的引用用户名可定位原回复。原回复已展开时会直接高亮，在其他页时会打开对应详情。
- 有评论管理权限的用户可在前台编辑、审核、切换公开状态、置顶主评论或删除。通过 Halo 控制台编辑已有评论时，编辑器会载入原文。
- 验证码可按游客、所有评论者或指定角色启用。ALTCHA 支持在验证框打开后自动开始计算。

### 博主翻牌印章

拥有评论组件 Next 精选、置顶权限的用户，可在前台管理菜单或 Halo 控制台为评论或回复盖章、更换印章或撤销。每条内容最多保留一枚印章，互不影响精选和置顶。

内置「朕已阅」「说到心坎了」「感谢投喂」「神评认证」「已采纳」。在「插件设置 → 互动与徽章 → 自定义博主印章」中添加最多 12 字的名称，可从附件库选择印章图片。历史印章按名称匹配图片，改名或删除配置后原文字仍保留。

### 防剧透、手绘涂鸦和分享海报

「插件设置 → 基本设置」中可以分别关闭以下三个默认开启的功能。

- **防剧透**。在编辑器里选中文字或图片，点击「设为防剧透」。读者点击遮罩或用键盘聚焦后按回车即可展开、收起。关闭编辑入口后，已有内容仍可展开。剧透仅用于遮挡，原文仍在页面和接口中，请勿用它发送私密信息。
- **手绘涂鸦**。有图片上传权限时，可用鼠标或触屏绘制，选择颜色和笔粗，使用橡皮、撤销和重做。插入后作为 PNG 图片随草稿保存，沿用站点的图片上传限制。
- **分享海报**。公开且已审核的评论和回复可在浏览器中生成 PNG，二维码直达原评论或回复。海报会遮挡剧透，无法读取的跨域图片会降级显示。私密或待审核主评论下的回复也不提供分享入口。

### 时光胶囊

在「插件设置 → 基本设置」开启「允许发布时光胶囊」后，读者可以为主评论选择 1 分钟至 365 天后的本地日期和时间。此功能默认关闭，与普通私密选项互斥。草稿会保留设置，开启时间失效后需要重新选择或明确取消胶囊。

开启前按 Halo 私密评论处理，登录作者和有相应权限的管理员可见。游客无法凭昵称或邮箱取回隐藏的评论。附件仍遵循图床或附件库的访问规则。到期且审核通过后，插件自动公开评论。未审核的胶囊会等待审核通过。关闭创建入口不影响已封存的胶囊，插件停用期间暂停开启，重新启动后会检查到期时间。普通私密评论不会自动公开。

### 那年今日

登录读者在主评论框上方可回看自己往年同月同日留下的评论和回复。点击文章标题直达原文楼层，点击「写下今天的自己」聚焦当前评论框，保留已有草稿。每天最多展示最近 10 条，可以前后切换或选择「今日收起」。没有回忆时自动隐藏。日期按 Halo 服务器时区计算，2 月 29 日只在闰日回顾。

### 读者成就系统

登录后点击「我的成就」，可以看到当前等级、已有徽章、解锁条件与进度。首次访问时会展示历史成就，之后新解锁的成就会单独提醒。已解锁的成就可以在本地生成分享图片，保存前可预览昵称和站点信息。

| 成就 | 解锁条件 |
| --- | --- |
| 初来乍到 | 发表第一条公开评论或回复 |
| 沙发收藏家 | 在 10 篇不同文章下抢到首条公开主评论，置顶不影响顺序 |
| 深夜诗人 | 在服务器当地时间凌晨 0 点至 5 点前留言 |
| 考古学家 | 留言时文章已经发布满一年 |
| 灵魂共鸣 | 单条评论或回复获得 20 个表情回应，普通点赞和文字回复不计入 |
| 老朋友 | 从首次公开留言的日期算起满一个自然年 |
| 雨露均沾 | 在 30 篇不同文章下参与讨论 |
| 被偏爱的人 | 有 5 条评论或回复被精选 |

「那年今日」和「读者成就系统」默认开启，可在「插件设置 → 基本设置」中分别关闭。两项功能都只向当前登录账号本人提供记录，不根据游客邮箱匹配。仅统计已发布的公开文章和独立页面中已审核、公开且未删除的留言，回复还要求所属主评论公开。需要按文章计算的成就不含独立页面。成就进度依据当前有效记录重新计算，隐藏、删除、取消精选或撤回表情回应可能使进度回退。

### 本地草稿

评论框按站点、当前账号、文章和回复目标保存草稿。刷新页面或重新打开对应的回复框后，会恢复正文、片段引用和私密选项。切换回复目标时可以返回各自的草稿，提交成功后清除该目标的草稿。站点允许游客评论时，已保存游客资料的读者可以直接发布评论或回复。未登录的读者可点头像编辑游客资料或选择账号登录。通过评论框登录后，当前目标没有账号草稿时会恢复登录前写下的内容。拖入或粘贴的本地图片保存在当前浏览器的 IndexedDB 中，重新打开草稿会恢复预览。按 Ctrl+Enter（Mac 可用 ⌘+Enter）提交。使用 Halo 附件时，提交中断后会先核对上一次的结果，过期且未被引用的临时图片由插件回收。ImgBB 图片由图床管理。

### 评论和回复直达

点击评论或回复右侧的链接图标可复制直达链接。窄屏下从「…」选择「复制链接」。打开链接后，插件会按当前的排序和分页找到目标，加载所属评论和需要展开的回复，并短暂高亮目标。支持 Halo 原生的 `#halo-comment=评论名&reply=回复名` 详情链接和既有的 `#comment-next-…` 链接。分页会写入 `?comment-page=N`，可复制或通过浏览器前进、后退返回。目标已删除或不可见时，列表会提示无法定位。

### 评论读者榜

在 Halo 文章或页面的默认富文本编辑器中，从插入菜单选择“评论读者榜（页面）”或“评论读者榜（侧边栏）”，也可以输入 `/` 搜索“读者榜”。两种组件均由 Svelte Web Component 渲染，编辑器直接预览前台样式。

安装并启用新版插件后，即可在编辑器中插入榜单，展开“显示与配色”调整周期、人数、标题和颜色。发布后的内容保留这些参数，由插件加载前台组件并读取站点的真实评论统计。

- 页面组件：单张榜单，前三名按「2－1－3」排列，第一名居中突出，下方从第 4 名开始展示；手机端按排名纵向排列。可切换本周、本月、本年、全部；支持 1–50 人、标题、副标题和配色。展示评论数、获赞数及最近一条公开评论或回复的纯文本摘要和时间。
- 侧边栏组件：紧凑排行，默认前 5 名，最多 10 名；可切换本月、本年。设置“完整榜单地址”后显示跳转按钮，适合放在主题侧栏。组件提供独立标签，编辑器插入不会自动修改主题布局。

榜单按读者的已审核、非隐藏评论及回复总数排序；匿名评论以邮箱归并，但公开接口不返回邮箱。隐藏或未审核的主评论及其回复都不会进入统计。统计结果缓存一分钟，新增评论或审核变更可能稍后才反映到榜单。

获赞数为所选周期内发布的公开评论及回复的当前点赞总数。前三名引文使用真实的最近评论；页面榜单称号与评论区使用相同的等级徽章，包含名称、图标、颜色和提示。等级按累计评论数计算，不随排行周期或名次变化；没有等级徽章时不显示称号。修改徽章规则后，随徽章统计同步更新。

在插件设置的“读者排行”中，可以选择“不参与排行的用户”或添加“不参与排行的邮箱”，例如排除博主。排除对所有周期及两种组件生效，在截取榜单人数前过滤，会自动补齐后续读者；不影响评论和徽章。邮箱匹配不区分大小写，同时适用于匿名评论者和使用该邮箱的 Halo 用户。保存设置后，下次请求榜单即使用新名单。

如果需要放在主题模板中，也可以直接使用标签（插件的主题头部处理器会加载所需脚本）：

```html
<comment-ranking period="month" limit="10" title="本月活跃读者"></comment-ranking>

<comment-ranking-sidebar
  period="month"
  limit="5"
  title="评论读者墙"
  ranking-url="/readers"
></comment-ranking-sidebar>
```

两种组件均支持 `accent-color="#31536f"`、`surface-color="#ffffff"`、`text-color="#172033"`。不显示标题可设置 `show-header="false"`；页面组件可设置 `subtitle`，侧栏组件可设置 `link-text`。颜色也可由主题 CSS 变量 `--comment-ranking-accent-color`、`--comment-ranking-surface-color` 和 `--comment-ranking-text-color` 统一覆盖。深色外观跟随主题的 `.color-scheme-dark`、`.dark` 或 `[data-color-scheme="dark"]` 容器，也可直接指定背景和文字色。

#### 读者榜公开 API

主题或其他插件可以直接使用此公开接口，自行渲染读者墙，无需插入上述组件。同站页面无需登录即可请求：

```http
GET /apis/api.commentnext.xhhao.com/v1alpha1/comments/ranking?period=month&limit=10
```

| 参数 | 默认值 | 说明 |
| --- | --- | --- |
| `period` | `all` | 支持 `week`、`month`、`quarter`、`year`、`all`，分别表示本周、本月、本季、本年、全部；忽略大小写和首尾空白，其他值按 `all` 处理 |
| `limit` | `10` | 返回人数，整数限制在 1–50；超出范围取边界值，无法解析为整数时使用默认值 |

周期采用 Halo 服务端时区的自然周期：周一零点为本周起点，季度从 1、4、7、10 月的第一天开始。响应中的 `period` 和 `limit` 是规范化后的实际参数；`items` 可能少于 `limit`，没有符合条件的读者时为 `[]`。

响应示例：

```json
{
  "period": "month",
  "limit": 10,
  "items": [
    {
      "displayName": "读者",
      "avatar": "https://example.com/avatar.webp",
      "kind": "Email",
      "commentCount": 5,
      "upvoteCount": 8,
      "latestComment": "感谢分享！",
      "latestCommentAt": "2026-11-05T02:00:00Z",
      "levelBadge": null,
      "website": "https://reader.example.com",
      "emailHash": "d108b279434fe1d54ac0f1da633564604b26c2e0e221d108b0fbadb87aba02c0",
      "repliesCount": 3
    }
  ]
}
```

| `items` 字段 | 含义 |
| --- | --- |
| `displayName` | 公开昵称，登录用户优先使用当前用户资料 |
| `avatar` | 头像地址，主题可自行提供缺省头像 |
| `kind` | `Email` 为匿名评论者，`User` 为 Halo 登录用户 |
| `commentCount` | 所选周期内，该读者发表的公开主评论与回复总数 |
| `repliesCount` | 上述总数中，该读者发表的回复数；不是其评论收到的回复数。主评论数可用 `commentCount - repliesCount` 计算 |
| `upvoteCount` | 所选周期内发表的公开主评论及回复的当前获赞总数，不是该周期内新增的点赞数 |
| `latestComment` | 所选周期内最近一条公开主评论或回复的纯文本摘要，超长时截断并追加省略号 |
| `latestCommentAt` | 上述内容的发表时间，ISO 8601 格式 |
| `levelBadge` | 与评论区相同的累计等级徽章，没有时为 `null`；对象包含 `id`、`label`、`tone`、`icon`、`color`、`title` |
| `website` | 该读者在所选周期内最近一条公开主评论或回复携带的 `owner.annotations.website`；首尾空白会移除，没有时为 `null`，不会回退到更早的网址 |
| `emailHash` | 邮箱去除首尾空白、转为小写后，以 UTF-8 计算 SHA-256 得到的小写十六进制字符串；匿名评论者使用评论邮箱，登录用户使用当前用户邮箱，邮箱不可用时为 `null` |

统计与关联规则：

- 全站聚合已审核、非隐藏、未删除的主评论和回复；回复所属的主评论也必须公开且未删除。回复按自己的发表时间计入周期，即使其主评论发表于更早的周期。
- 按 `commentCount` 降序排列，同数时按昵称不区分大小写升序排列。`commentCount` 保留“主评论＋回复”的含义，新增 `repliesCount` 不改变现有排序。
- 匿名评论者按规范化邮箱归并，登录用户按用户名归并；两类身份不会自动合并，即使邮箱相同也可能分别占据两行。
- `emailHash` 可与 Halo `commentFinder` 返回的 `spec.owner.annotations['email-hash']` 关联，匿名评论也与本插件评论接口使用相同的哈希规则。它是邮箱关联键，不是榜单行的唯一 ID，也不是不可反推的匿名凭证；邮箱变更后哈希会变化。主题按邮箱关联时应兼容多个榜单行和缺失值，不应仅凭相同昵称归并读者。
- 不返回原始邮箱或内部身份字段。聚合结果按周期缓存一分钟；排除用户/邮箱设置在每次请求时、截取人数前生效，等级徽章独立读取。

前端请求示例：

```js
const response = await fetch(
  '/apis/api.commentnext.xhhao.com/v1alpha1/comments/ranking?period=month&limit=10'
);
if (!response.ok) throw new Error(`读者榜加载失败：${response.status}`);
const { items } = await response.json();
```

此路径作为公开接口供主题和插件使用。后续兼容扩展采用新增字段的方式；删除现有字段或改变既有字段语义时使用新的 API 版本。调用方应忽略未知字段，并兼容可空字段；将 `website` 渲染为链接时应限制为 HTTP/HTTPS，正文和昵称按文本渲染。

### 精选评论

在 Halo 文章或自定义页面的默认富文本编辑器中，从插入菜单选择“精选评论”，或输入 `/` 搜索“精选评论”即可直接挂载到任意页面。组件由 Svelte Web Component 渲染，编辑器内实时预览前台样式，支持在顶部快捷切换布局并展开“显示与配色”调整条数、范围、标题、引导链接和配色。

支持三种展示风格：

- `mode="wall"`（邮戳便签，默认）：真·不等高瀑布流明信片墙，带复古邮戳日期、置顶纸胶带标记、短评衬线引言放大、贴纸图拍立得装裱及分页，适合独立精选评论页或关于页。
- `mode="showcase"`（来信卡叠）：立体实体卡叠搭配右侧来信目录与「下一封 / 随机翻阅」交互，不占页面高度，适合首页或专题模块。
- `mode="editorial"`（书刊边注）：去卡片化杂志排版，头条大引言配边注索引目录，适合书刊风格站点。

如需放在主题模板中，也可直接使用标签（插件头部处理器会自动按需加载所需脚本）：

```html
<comment-featured mode="wall" limit="10" title="精选评论"></comment-featured>

<comment-featured
  mode="showcase"
  limit="8"
  more-url="/featured"
  more-text="全部精选"
></comment-featured>
```

支持 `accent-color`、`surface-color`、`text-color` 属性或 `--comment-featured-accent-color`、`--comment-featured-surface-color`、`--comment-featured-text-color` CSS 变量覆写配色；公开接口 `GET /apis/api.commentnext.xhhao.com/v1alpha1/comments/featured?page=1&size=10&target=all&publicOnly=true` 返回已审核且非私密的精选评论，并附带 `subjectTitle`、`subjectUrl`、`subjectKindName` 及直达源评论的 `commentUrl`。

## 后台菜单

插件会在 Halo 控制台的评论菜单下增加以下管理入口：

- 评论徽章
- 评论查询
- 评论表情
- 精选评论
- AI 拦截记录
- 举报记录
- AI 回复管理
- 黑灰名单

「评论查询」中的「待我回复」按发表时间从早到晚列出公开主评论。当前账号直接公开回复后，该评论会移出列表。可按文章筛选，并在列表打开回复编辑器。标记「无需回复」只影响当前账号，可在「无需回复」标签页取消标记。

## 开发环境

```bash
git clone git@github.com:acanyo/plugin-comment-next.git

# 或者当你 fork 之后

git clone git@github.com:{your_github_id}/plugin-comment-next.git
```

```bash
cd path/to/plugin-comment-next
```

```bash
./gradlew pnpmInstall

# 启动一个 Docker 容器作为开发环境并自动加载此插件
./gradlew haloServer
```

Halo 插件的详细开发文档可查阅 [插件开发](https://docs.halo.run/category/%E6%8F%92%E4%BB%B6%E5%BC%80%E5%8F%91)。

## 主题适配

### 接入

评论组件 Next 实现的是 Halo 的 `comment-widget` 扩展点。插件会向主题页面注入轻量加载器，检测到评论组件、评论排行或需要转换的 Lottie 表情时才加载对应的脚本和样式。评论列表与文章互动在靠近视口时加载，通过评论或回复链接访问时立即定位。主题只需要在文章页、独立页面的评论位置渲染 Halo 评论标签。

插件自己的前台标签是 `<comment-widget>`，但它由 Halo 的 `<halo:comment />` 扩展点自动渲染出来。常规主题适配时推荐写 `<halo:comment />`，这样可以继续遵循 Halo 的评论启用状态、内容类型和插件扩展点机制。

文章页示例：

```html
<div th:if="${haloCommentEnabled}">
  <halo:comment
    group="content.halo.run"
    kind="Post"
    th:attr="name=${post.metadata.name}"
  />
</div>
```

独立页面示例：

```html
<div th:if="${haloCommentEnabled}">
  <halo:comment
    group="content.halo.run"
    kind="SinglePage"
    th:attr="name=${singlePage.metadata.name}"
  />
</div>
```

如果主题没有渲染 `<halo:comment />`，评论组件不会出现在内容页。更多标签说明可参考 Halo 官方文档：[自定义标签](https://docs.halo.run/developer-guide/theme/template-tag#halocomment)。

### 独立使用评论框

主题或其他插件需要自行实现评论列表时，可以直接渲染 `<comment-widget>`，设置 `show-comments="false"`，只使用本插件的评论框。登录状态、匿名信息、编辑器、图片上传、验证码、AI 助手和提交处理继续复用现有功能。该模式不会渲染或请求内置评论列表，也不启用文章互动条和片段评论入口。

```html
<comment-widget
  id="custom-comment-composer"
  group="content.halo.run"
  kind="Post"
  version="v1alpha1"
  name="文章的 metadata.name"
  show-comments="false"
></comment-widget>
```

独立页面使用 `kind="SinglePage"`；其他内容类型传入其真实的 `group`、`kind`、`name` 和 `version`，该内容类型需支持 Halo 评论。两个标签 `<comment-widget>` 和 `<comment-next>` 支持相同的参数与方法，插件在主题中加载所需脚本和样式；其他前端可引入 `@xhhao/comment-next` 和 `@xhhao/comment-next/comment-next.css`。

| 参数 / 属性 | 默认值 | 说明 |
| --- | --- | --- |
| `show-comments` / `showComments` | `true` | 是否附带内置评论列表。HTML 使用 `show-comments="false"` 关闭；JS 也可设置 `element.showComments = false`。省略或移除此属性恢复显示 |
| `reply-target` / `replyTarget` | 无 | 设置回复目标，未设置时发表主评论。推荐通过 JS 赋值对象，也支持 HTML 中的 JSON 对象 |
| `base-url` / `baseUrl` | 当前站点 | API 所在站点；跨域接入需自行配置站点的凭证与跨域访问策略 |

`replyTarget` 的字段为：

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `commentName` | 是 | 所属主评论的 `metadata.name`；回复主评论或回复另一条回复时都需要 |
| `replyName` | 否 | 被回复的那条回复的 `metadata.name`，提交时作为 `quoteReply`；回复主评论时省略 |
| `displayName` | 否 | 评论框中“回复 @昵称”的展示文案，不作为身份依据 |

自定义列表的回复按钮可以更新 `replyTarget`，也可以在组件就绪后调用 `replyTo()`。切换或取消回复会保存原目标的草稿，并载入新目标的草稿。提交成功后清除该目标的草稿并回到主评论框，失败时保留草稿与回复目标。

```js
await customElements.whenDefined('comment-widget');
const composer = document.querySelector('#custom-comment-composer');

// 自定义列表点击“回复主评论”时设置：
composer.replyTarget = {
  commentName: 'comment-xxx',
  displayName: '主评论作者'
};

// 自定义列表点击“回复某条回复”时调用：
composer.replyTo({
  commentName: 'comment-xxx',
  replyName: 'reply-yyy',
  displayName: '被回复者'
});

// 取消回复、聚焦、清空编辑内容：
composer.cancelReply();
composer.setFocus();
composer.reset();
```

`replyTo()` 和 `cancelReply()` 返回是否成功操作；组件未就绪、正在提交、上传或验证码校验时返回 `false`。通过属性指定初始目标时可在组件初始化前赋值；交互期间优先使用上述方法。`reset()` 清空编辑内容，`cancelReply()` 清除回复目标，两者独立。

独立评论框成功提交后，在当前元素上派发可冒泡的 `created` 事件，自定义列表可据此重新加载数据：

```js
composer.addEventListener('created', (event) => {
  const { type, subject, commentName, replyTarget, result } = event.detail;
  // type: 'comment' 或 'reply'
  // subject: { group, kind, name, version }
  // commentName: 新主评论的 ID，或回复所属的主评论 ID
  // replyTarget: 本次回复目标；发表主评论时为空
  // result: 已创建的评论或回复，包含 id、content、approved、author 等
  // approved === false 表示已提交且等待审核，列表应按自身可见性规则刷新。
});
```

这里的 `show-comments="false"` 保留前台提交能力。后台 Vue 使用的 `editorOnly` 是由调用方处理提交的纯编辑模式，继续沿用原有行为。直接使用上述标签时，调用方负责遵守内容是否允许评论的状态；使用默认完整评论区仍推荐 `<halo:comment />`。

### 自定义样式

站长可以在 Halo 后台「评论 → 样式工作台」调整评论区的深浅主色、圆角、评论间距和列表样式。工作台使用真实评论组件和示例数据预览，支持桌面、手机及深浅模式。AI 助手支持在输入框下方选择 AI Foundation 的语言模型，清空选择后优先使用评论插件配置的模型，再使用 AI Foundation 的默认模型。生成的样式先进入草稿，发布后应用到前台评论区，页面顶部可以恢复上一个发布版本。

#### 通过 MCP 编辑样式

启用 [Halo MCP Server](https://www.halo.run/store/apps/app-ybv96zol) 1.3.0 或更新的 1.x 版本后，在「工具 → MCP 服务」的访问密钥中勾选「评论样式设计」下的工具，再复制页面生成的客户端配置。MCP Server 是可选依赖，外部客户端使用自己的模型。

| 工具 | 作用 |
| --- | --- |
| `PluginCommentNext__get_comment_style` | 读取草稿、已发布样式、上一版与当前 `revision`，并返回样式工作台地址。 |
| `PluginCommentNext__save_comment_style_draft` | 提交 `revision` 和 `changes` 更新草稿。只填写需改动的字段，传 `null` 可恢复对应的主题默认值。 |

收到版本冲突时，先重新读取最新草稿。保存成功后，在「评论 → 样式工作台」打开返回的预览地址并发布。

可用的 `changes` 字段有 `lightAccent` 和 `darkAccent`（六位 HEX 色值）、`radius`（0 到 24 像素整数）、`density`（`compact` 或 `spacious`）、`listStyle`（`flat` 或 `cards`）。

#### 主题变量

评论组件 Next 会优先读取 `--halo-cw-*` 变量，这套变量和 Halo 评论组件常用主题变量保持一致。主题如果已经定义了这些变量，评论组件会自动继承；如果需要进一步定制，也可以在主题 CSS 中覆盖这些变量。

评论框根据所在容器的实际宽度调整布局。没有指定评论字体时会继承主题字体。

- 桌面评论区的回应标题居中，表情下方显示名称，右上角显示回应数。窄屏下只显示表情和数量。「那年今日」与成就入口共用一行，默认预览一条往年留言，点击可展开详情。两项都不可用时不占空间。
- 桌面工具栏左侧是写作工具，右侧是发布选项和发布按钮。评论框或回复框的可用宽度不超过 576 像素时，点击「＋」可使用涂鸦、防剧透等工具或调整发布选项。空间特别窄时，图片入口也会移到这里。收起工具后仍能看到私密状态或胶囊开启时间。
- 点赞或表情回应、回复可直接操作。点击评论或回复右侧的「…」可生成海报、举报或管理。可用操作取决于站点设置、内容状态和用户权限。

建议优先使用以下稳定变量：

| 变量名                       | 描述                                     |
| ---------------------------- | ---------------------------------------- |
| `--halo-cw-primary-1-color`  | 主要的主题色，用于按钮背景，输入框边框等 |
| `--halo-cw-primary-2-color`  | 较浅的主题色                             |
| `--halo-cw-primary-3-color`  | 最浅的主题色                             |
| `--halo-cw-text-1-color`     | 主要文本颜色，用于标题、正文等           |
| `--halo-cw-text-2-color`     | 次要文本颜色                             |
| `--halo-cw-text-3-color`     | 辅助文本颜色                             |
| `--halo-cw-muted-1-color`    | 弱化色，用于边框、分割线、背景等辅助元素 |
| `--halo-cw-muted-2-color`    | 更浅的弱化色                             |
| `--halo-cw-muted-3-color`    | 最浅的弱化色                             |
| `--halo-cw-base-rounded`     | 基础圆角大小                             |
| `--halo-cw-avatar-rounded`   | 头像圆角大小                             |
| `--halo-cw-avatar-size`      | 头像尺寸                                 |
| `--halo-cw-base-font-size`   | 基础字体大小                             |
| `--halo-cw-base-font-family` | 基础字体族                               |

示例：

```css
:root {
  --halo-cw-primary-1-color: #2563eb;
  --halo-cw-primary-2-color: #bfdbfe;
  --halo-cw-primary-3-color: #eff6ff;

  --halo-cw-text-1-color: #172033;
  --halo-cw-text-2-color: #64748b;
  --halo-cw-text-3-color: #94a3b8;

  --halo-cw-muted-1-color: #d5dde7;
  --halo-cw-muted-2-color: #e7ecf2;
  --halo-cw-muted-3-color: #ffffff;

  --halo-cw-base-rounded: 0.875rem;
  --halo-cw-avatar-rounded: 9999px;
  --halo-cw-avatar-size: 36px;
  --halo-cw-base-font-size: 1rem;
  --halo-cw-base-font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}
```

<details>
<summary>更细粒度的变量</summary>

如果主题需要精细控制评论框、弹层、徽章、AI 面板、精选/置顶标识等细节，可以继续覆盖 `--comment-next-*` 变量。此类变量更贴近组件内部实现，后续版本可能会调整，主题适配时优先使用 `--halo-cw-*`。

```css
:root {
  --comment-next-bg-color: #ffffff;
  --comment-next-text-color: #172033;
  --comment-next-muted-color: #64748b;
  --comment-next-border-color: #d5dde7;
  --comment-next-radius-lg: 0.875rem;
  --comment-next-reaction-hover-bg-color: rgb(239 246 255 / 0.68);
  --comment-next-pinned-pill-bg-color: #fef3c7;
  --comment-next-featured-pill-bg-color: #ccfbf1;
}
```

</details>

<details>
<summary>旧主题变量</summary>

已有主题可以继续使用旧版的 `--halo-comment-widget-*` 变量来设置正文色、字体、字号、圆角、头像尺寸和圆角，以及输入框背景、边框、焦点色和发布按钮配色。新旧变量同时存在时，`--halo-cw-*` 优先。

| 旧变量 | 对应设置 |
| --- | --- |
| `--halo-comment-widget-base-color` | 正文色 |
| `--halo-comment-widget-base-font-family` / `--halo-comment-widget-base-font-size` | 字体和基础字号 |
| `--halo-comment-widget-base-border-radius` | 评论框及弹层圆角 |
| `--halo-comment-widget-component-avatar-size` / `--halo-comment-widget-component-avatar-rounded` | 头像尺寸和圆角 |
| `--halo-comment-widget-component-form-input-bg-color` | 评论框和访客资料字段的背景 |
| `--halo-comment-widget-component-form-input-border-color` / `--halo-comment-widget-component-form-input-border-color-focus` | 访客字段边框和焦点色 |
| `--halo-comment-widget-component-form-button-submit-bg-color` / `--halo-comment-widget-component-form-button-submit-color` | 发布按钮的主题色和按下时的文字色 |

</details>

### 配色切换方案

评论组件 Next 支持明亮、深色和跟随系统。主题可以在 `html`、`body` 或包裹评论区的容器上设置配色。组件取最近一层的配色标记，无标记时继承主题的 CSS `color-scheme`。

可用 class：

- `color-scheme-auto`：跟随系统。
- `color-scheme-dark` / `dark` / `dark-mode`：强制深色。
- `color-scheme-light` / `light` / `light-mode`：强制明亮。

可用 `data-color-scheme`：

- `data-color-scheme="auto"`：跟随系统。
- `data-color-scheme="dark"`：强制深色。
- `data-color-scheme="light"`：强制明亮。

`data-theme` 和 `data-color-mode` 同样支持 `light`、`dark`、`auto` 和 `system`。也识别 Bootstrap 的 `data-bs-theme="light"` 和 `data-bs-theme="dark"`。同一个元素上的 `data-color-scheme` 优先。

示例：

```css
@media (prefers-color-scheme: dark) {
  .color-scheme-auto,
  [data-color-scheme="auto"] {
    color-scheme: dark;

    --halo-cw-primary-1-color: #93c5fd;
    --halo-cw-primary-2-color: #60a5fa;
    --halo-cw-primary-3-color: #1e3a8a;

    --halo-cw-text-1-color: #f4f4f5;
    --halo-cw-text-2-color: #a1a1aa;
    --halo-cw-text-3-color: #71717a;

    --halo-cw-muted-1-color: #52525b;
    --halo-cw-muted-2-color: #3f3f46;
    --halo-cw-muted-3-color: #18181b;
  }
}

.color-scheme-dark,
.dark,
[data-color-scheme="dark"] {
  color-scheme: dark;

  --halo-cw-primary-1-color: #93c5fd;
  --halo-cw-primary-2-color: #60a5fa;
  --halo-cw-primary-3-color: #1e3a8a;

  --halo-cw-text-1-color: #f4f4f5;
  --halo-cw-text-2-color: #a1a1aa;
  --halo-cw-text-3-color: #71717a;

  --halo-cw-muted-1-color: #52525b;
  --halo-cw-muted-2-color: #3f3f46;
  --halo-cw-muted-3-color: #18181b;
}
```

## 注意事项

- 当前推荐接入方式是 Halo 插件 + 主题 `<halo:comment />` 标签，不再在 README 中提供独立 npm 组件接入说明。
- AI 写作、@AI 自动回复、AI 自动回复和 AI 拦截都需要先在 AI Foundation 中配置可用语言模型。
- 匿名上传、匿名 AI 和匿名举报会带来资源消耗风险，建议配合验证码、限流和审核策略开启。
- Cloudflare Turnstile 与 Google reCAPTCHA 的脚本与校验接口由第三方提供，访客浏览器需能访问 `challenges.cloudflare.com` 或所配置的 reCAPTCHA 服务地址，插件后端也需能访问对应的 siteverify 接口。reCAPTCHA 默认使用 `www.recaptcha.net`（Google 官方备用域名，中国大陆可直连），可在设置中切换为 `www.google.com`；不同地区与运营商的连通性存在差异，上线前建议实测。Turnstile 与 reCAPTCHA 的 token 均为一次性，有效期分别为 300 秒和 120 秒，过期后需重新验证。
- 标记为置顶的主评论和其余评论一起参与「最新」「最热」「最早」排序及分页，条目上显示「置顶」标记。
- 在评论身份信息和正文中输入 `/` 时，不会触发主题的全局搜索快捷键；编辑器内的 `/` 命令及组件外的主题快捷键仍可正常使用。
- 启用在线查询后，插件会在新评论或回复保存后，将 Halo 记录的公网 IP 发送给站长配置的属地服务。默认的太平洋电脑网接口用于查询 IPv4。需要查询 IPv6 时，可配置支持 IPv6 的公网 HTTPS 接口。评论可先发布，查询失败时属地留空。
- 列表读取已保存的属地。启用离线属地后会自动补齐历史记录，只使用本机数据库。站长也可以在「插件设置 → IP 属地」手动补查，按当前查询设置执行。任务使用评论与回复已记录的公网 IP，跳过已有属地的记录，关闭设置页后也会继续运行。重启后可再次点击，补查仍缺少属地的记录。
- 如果评论组件没有显示，优先检查主题是否渲染了 `<halo:comment />`，以及当前内容是否允许评论。

## 开源协议

本项目基于 [GPL-3.0](./LICENSE) 协议开源。
