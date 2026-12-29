# 全球 AI 博客采集

每天北京时间 06:30 在 GitHub Actions 运行。默认按上海时区的昨天，取作者库公开主页与订阅、原有固定订阅、外部目录和链接博客。缺订阅时查主页，轮换检查站点地图、研究者主页与历史文章。作者库或单源失败会单独记录。没有任何订阅成功时拒绝发布。

在此目录使用 Node 22.13+、Python 3.12。运行 `npm ci --ignore-scripts`、`python -m pip install -r requirements.txt`、`npm test`，再运行 `npm run collect`。回放可追加 `-- YYYY-MM-DD`，仅能看到当下订阅仍保留的历史。输出在忽略的 `.run`。只读作业联网，独立发布作业校验后仅写入 blog-candidates 分支。无需站点写权限或模型密钥。

- [Feedscout](https://www.npmjs.com/package/feedscout) 从网页中发现订阅与推荐目录。[Feedsmith](https://www.npmjs.com/package/feedsmith) 解析多种订阅和 OPML。[Trafilatura](https://github.com/adbar/trafilatura) 在本地解析 HTML 与站点地图。只输出公开元数据，不保存正文。
- [ml-blogs](https://github.com/alexmolas/ml-blogs) 提供研究者主页，[AI Weekly](https://github.com/alexisdufresne/aiweekly-awesome-ai-eng-blogs) 提供订阅，[agentic-reading-list](https://github.com/seyonv/agentic-reading-list) 用于回查专题遗漏。原始文件、相应许可及固定提交见 [seeds](seeds/sources.json)。更新时重新核实许可、摘要和数量测试。各原作权利归原作者。
- latest.json 指向带运行编号的快照，每片最多 24 条，用 SHA-256 校验。daily 为疑似当天 AI 内容，review 留下主题不确定项。history、related 和 authors 分别为历史候选、外链及作者线索。coverage 和 failures 可审查来源。priorFeedMatches 为相同窗口中旧固定订阅表匹配的去重数，包含待核，不能视为旧站已录入数量。
- 排序参考主题、实验、局限、实现和代码等信号。订阅更新和推测日期必须核对。引用不等于推荐，目录条目不自动入库。正式中文解读、作者评级和实质更新判断在 08:00 的 Sites 采编环节完成。

原订阅已移除、返回空列表或无法解析时，检查作者主页声明的新订阅，同一地址每轮只加入一次。忽略评论订阅。遇到 403 或 429 记录受限，不再尝试其他入口重试受限请求。coverage 中的 replaces 指向旧订阅，rediscovered 表示本轮自动找回的可用订阅数。失败总数仍保留旧地址，以便核实后修正源表。

## 语义初筛与质量分

完成上述依赖安装后，先运行 `python download_e5.py` 再运行 `npm run collect`。脚本核对固定版本文件摘要，Transformers.js 使用本地 CPU 批量计算最多 240 篇候选的多语 E5 向量。校验或推理失败时保留原有规则，检查 stats.semanticEnabled。topicAffinity 衡量主题接近程度。similarTo 提示核对相似作品。possibleRepost 表示正文片段高度重叠。未保存文章正文、重复检测片段或 E5 向量。

quality 的六个维度依次是原创、深度、证据、复现、实用、结构。研究、工程、教程和综述的百分比权重分别为 30/25/25/10/5/5、15/20/20/25/15/5、10/15/15/30/25/5、15/25/20/5/10/25。规则根据可提取的证据粗估各维度。候选排序组合 68% 质量分、22% 初筛分（启用 E5 时含主题信息）、10% 主题分，再对高重叠内容降权。reviewLevel 用于采编排队，正式质量分回到原文重评。

## 博客向量与回归测试

在本目录运行 `node --experimental-strip-types build-index.mjs` 从站点公开博客生成 .run/vectors.json。北京时间 08:50 和 10:30 执行，同一套分词和编码用于浏览器查询。Actions 缓存只保留公开条目的编号、输入摘要和向量。按编号、模型和输入摘要复用未变的向量，移除下架文章，缓存丢失时全量重建。克隆后另行部署时需在 build-index.mjs、站点 lib/semantic-server.ts 及工作流中检查站点与仓库位置，重新生成 lib/starter-vectors.json。

运行 `node --experimental-strip-types evaluate.mjs` 读取当前公开博客，重建索引后评估 [问题集](evaluation/questions.json)。也可将全部博客对象的 JSON 数组放入 .run/bench/posts.json 后追加 `--cached` 离线复跑。每题指定一篇目标文章，统计混合检索前五和前十名的目标命中数。初始 87 篇中两组为 16/16 和 10/12。两组都用于调试，仅用于回归比较。语料增删和索引版本都会改变结果。该测试不评估采编质量或网页筛选。
