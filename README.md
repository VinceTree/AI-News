# 知新 AI · 大模型动态、前沿科研与 AI 技术博客

面向个人的中文 AI 日报。首页并排展示大模型动态与前沿研究，顶部推荐本期技术文章。

- **大模型动态** 按重要性、证据和当日增量排序。重大发布看官方记录，更新与性能查基线和实测，社区与开源查维护者及开发者原帖，行业动态查专业媒体与原始文件。按来源或事件类型筛选，打开详情查看各来源分别补充了什么。旧版转载仍可通过历史检索查看。
- **前沿科研** 独立追踪各领域研究。可切换论文、阅读中文摘要、放大方法原图、对照步骤并查看研究局限。
- **[AI 技术博客](https://zhixin-ai-daily-7p4h.dearmacaron2048.chatgpt.site/#tab=blog)** 从每日精选、全部文章、作者库、技术分类和经典精读进入。按作者、技术方向、身份、等级、发布时间、语言和难度组合筛选。文章有中文导读和原文链接，精读附方法拆解与练习。实战保留可复制的提示词模板、打印和本机验收清单。
- **[作者库](https://zhixin-ai-daily-7p4h.dearmacaron2048.chatgpt.site/#tab=blog&pane=作者库)** 按署名合并跨站作品，合著文章可由每位作者查到。站主可手动定级，恢复自动后才跟随 AI 建议。旧作按技术类别和适用性降低推荐权重，历史索引保留。

## 阅读与更新

- 每期的日期指北京时间当天零点至下一天零点之间的进展。定时任务计划在次日 08:00 启动，完成后页面读取最新一期。尚未更新时保留已有档案并标出日期。
- 日报按重要程度分级。可筛选必读、关注、动态，按日期回顾、跨期搜索或收藏。原图加载失败会明确标注，简化示意仅使用已核实的步骤。
- 页底的来源记录区分已核查来源、补充搜索和无法读取的来源。外部站点可能变更、限流或缺少历史订阅条目，无法保证全网无遗漏。

## 从零开始

需要 Node.js 22.19 或以上的 22.x 版本、npm 和 Git。以下命令在仓库根目录运行。

```sh
npm ci
npm test
npm run typecheck
npm run build
npm run db:local
npm run dev
```

在终端显示的本机地址打开页面。首次创建本地数据库时运行一次 `npm run db:local`。后续启动只需 `npm run dev`。旧版已有数据库只需执行一次 `npm run db:authors`。本地 D1 与线上 D1 相互独立。干净的克隆不包含个人数据和线上日报，默认显示空状态。

要测试本机写入，可在开发服务器运行时用另一个终端执行 `node scripts/local-example.mjs`。脚本只接受本机回环地址，向本地 D1 写入一条明确标注的演示条目。自定义端口可在命令后追加对应的本机 URL。

## 目录速查

| 位置 | 用途 |
| --- | --- |
| `app/page.tsx` 和 `app/globals.css` | 双栏首页、博客书架、论文阅读器、搜索与收藏 |
| `components/studio.tsx` 和 `app/studio.css` | 专栏、提示词模板、验收清单和打印样式 |
| `components/library.tsx` 和 `app/library.css` | 博客、作者档案、分类和筛选 |
| `lib/library.ts` 和 `lib/books-server.ts` | 评级、时效权重、作者聚合、全库筛选与分页 |
| `app/api/library` 和 `app/api/curate` | 公开阅读、站主定级和授权采编队列 |
| `lib/catalog.ts` | 固定来源、采编规则和写入范例 |
| `lib/discovery.ts` | 分组检索、发布与上榜时间、候选排序、去重与分页 |
| `lib/writer.ts` | 采编端身份校验 |
| `lib/feeds.ts` | RSS 与 Atom 线索，按来源分批并换算北京时间 |
| `lib/daily.ts` | 数据校验、来源归一化和排序 |
| `app/api/edition` | 给关联的云任务读取规则、拉取线索、分批写入 |
| `app/api/brief` | 日报、历史查询以及按阅读者隔离的收藏 |
| `db/schema.ts` 和 `drizzle/` | D1 表定义与迁移 |
| `tests/` | 自动测试 |
| `docs/` | 仓库入门与维护指南 |

## 全球博客搜索

[采集器](collector/README.md) 每天北京时间 06:30 运行，使用公开作者订阅、GitHub 目录、链接博客和历史文章发现新作者。查看 [Actions 运行记录](https://github.com/VinceTree/AI-News/actions/workflows/blog-scan.yml) 和 [公开候选清单](https://github.com/VinceTree/AI-News/blob/blog-candidates/latest.json)。采集结果按来源保留，原文与多位推荐者分开。本站 08:00 任务核验并生成中文解读，预采集失败仍会走原有检索流程。复制到其他项目时请在 collector/collect.mjs 和 lib/intake.ts 中替换自己的站点与仓库地址。

## 部署与自动采编

站点使用 ChatGPT Sites 的 Vinext 模板与 Cloudflare D1。GitHub 存放可复用源码。推送 GitHub 不会直接更新线上站点。仓库中的 `.openai/hosting.json` 保留了本机运行所需的数据库绑定，已去掉线上站点编号。要发布自己的副本，请在 ChatGPT Sites 创建私人项目并为它设置自己的项目编号，保持站点仅所有者可访问，绑定 D1 为 `DB`。按 [更新流程](docs/UPDATE.md) 配置采编验证值。无论站点是否公开，正式站点默认拒绝未通过采编校验的日报写入。

站点负责分组检索、初筛、来源归并、验证和保存日报。联网补充搜索、跨来源判断、中文解读与排版由独立的 Sites 云任务完成，仓库本身不包含模型密钥。克隆仓库不会复制站点权限或定时任务。

发布后按 [更新流程](docs/UPDATE.md) 验证无人值守访问。保存计划、一次更新成功、未来每天正常执行是三项不同的检查。

## AI 技术博客检索

在全站搜索或博客栏目直接输入问题，例如「怎么判断智能体是偶尔做对，还是每次都能做对」。默认先显示关键词结果，浏览器从本站按需加载 Bekko 分词器和量化权重，再把查询和向量交给本站合并检索。可切到「只看关键词」。新闻和论文始终只查关键词。查询不会发到 GitHub 或第三方模型 API。

[采集器和检索评测](collector/README.md) 在本机或 Actions 的 CPU 上运行。blog-index 分支只发布博客编号和向量。站点在远程索引不可用时使用随版本发布的索引，新条目仍可按关键词找到。语义相近只代表内容可能相关。文章质量需结合原文证据、内容类型与时效单独判断。

## 项目维护与许可

请查看 [第一次维护 GitHub 仓库](docs/FIRST-REPO.md)、[安全说明](SECURITY.md)、[MIT 主许可证](LICENSE) 和 [第三方许可说明](THIRD_PARTY_NOTICES.md)。
