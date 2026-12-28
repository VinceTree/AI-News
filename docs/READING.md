# AI 实战阅读清单

按难度挑一篇文章，先做一个小实验，再对照结果。下面是本站策划的练习，原文属于相应作者。部分作者会调整访问方式或要求登录。每日新增内容以站点的博客栏目为准。

## 入门

- [用一次 API 改动理解 Claude Code 的四种分工](https://wangwill.ca/ai/coding-agents/claude-code) · Will D. Wang

  准备一个模拟的只读 API 改动，给审查助手一份缺少空结果测试的改动记录，要求只读并报告问题。

- [用手机镜头帮 AI 找到正确的打印机说明书](https://flaviocopes.com/pocketdive/) · Flavio Copes

  用两个仅差一个字母的设备型号测试，看助手是否会把两份文档混为一谈。

- [怎样把大任务交给 Claude Code，又能验收结果](https://addyo.substack.com/p/how-to-hand-claude-code-bigger-work) · Addy Osmani

  请助手优化一段导出两万行模拟数据的脚本。保留旧文件，再逐行比较新旧输出。

- [CLAUDE.md 越长越好吗？用盲测删掉无效规则](https://charliehills.substack.com/p/claude-md-best-practices) · Charlie Hills

  拿同一段更新日志写三次中文摘要，交替使用长、短两个版本的规则。

- [两位创作者如何用 AI 完成检索、看视频和做网页](https://aimaker.substack.com/p/ai-tool-stack) · Wyndo、Dheeraj Sharma

  用一条短教程产出三步操作卡，给每步附上原始时间点。

- [从一个重复任务做出第一个 AI 助手](https://danicasimic.substack.com/p/how-to-build-your-first-ai-agent) · Danica Simic

  请助手给五篇技术文章排阅读顺序，手工指出一次错误，并保存修订规则。

- [如何让 AI 读文档时把证据一起交出来](https://developers.openai.com/cookbook/examples/multimodal/document_and_multimodal_understanding_tips) · OpenAI Cookbook

  从有折线图的公开报告里提取三个读数和各自的出处，再手动核对。

- [什么时候用固定流程，什么时候让智能体自己判断](https://www.anthropic.com/research/building-effective-agents) · Anthropic Engineering

  给三份材料设计一个摘要流程，其中一份缺少日期。

- [温度、top-k 和 top-p 分别改变了什么](https://huyenchip.com/2024/01/16/sampling.html) · Chip Huyen

  用 0.5、0.25、0.15、0.07、0.03 这组概率比较 k=2 和 p=0.85。

## 进阶

- [把常读的技术博客做成 Kindle 日报](https://flaviocopes.com/kindle-epub-agent/) · Flavio Copes

  用三篇自己的 Markdown 笔记试做一期，第二次追加一篇，并故意重复一个链接。

- [合并 AI 改动之前，怎样设计一条有效的测试](https://www.heybeckon.ai/blog/review-coding-agent-changes-before-merging/) · Beau Johnson

  把模拟商店的截单时间从 16 点改到 14 点，分别输入 13 点、15 点和 17 点的订单。

- [助手说“已完成”时，应用真的变了吗？](https://www.heybeckon.ai/blog/test-agent-advice-against-app-state/) · Beau Johnson

  分别模拟未收藏、已收藏、保存失败，给助手同一条收藏要求。

- [让非流式语音模型也能做实时字幕](https://simonwillison.net/2026/Dec/7/transcribe-2/) · Simon Willison

  朗读同一段带有英文缩写的笔记，分别用固定窗口与停顿切分。

- [本地模型怎样变成编程助手](https://magazine.sebastianraschka.com/p/using-local-coding-agents) · Sebastian Raschka

  用一个带失败测试的字符串函数做对照，记录两种模型完成同一任务的过程。

- [怎么知道 AI 产品到底哪里不好用](https://hamel.dev/blog/posts/evals-skills/index.html) · Hamel Husain、Shreya Shankar

  抽十条 AI 生成的日报摘要，用错误日期、重复收录和缺少依据做初始标签。

- [怎么评估生成图片是否符合需求](https://developers.openai.com/cookbook/examples/multimodal/image_evals) · OpenAI Cookbook

  用两张自己的海报草稿，检查标题是否准确、标识是否齐全和是否有遮挡。

- [让检索系统知道每一段文字在讲什么](https://www.anthropic.com/research/contextual-retrieval) · Anthropic Engineering

  设计五个带时间条件的问题，记录补上下文前后排在前三的片段。

## 深入

- [从多头到分组查询，读懂注意力架构图](https://magazine.sebastianraschka.com/p/visual-attention-variants) · Sebastian Raschka

  固定上下文长度和每头维度，将四组键值头减为两组，手算缓存变化。

- [用规划、记忆和工具拆解一个智能体](https://lilianweng.github.io/posts/2023-06-23-agent/) · Lilian Weng

  用两次阅读任务做实验。第一次指定偏好，第二次换主题，检查沿用了哪些信息。

- [用 NumPy 看清 GPT 如何生成下一个词元](https://jaykmody.com/blog/gpt-from-scratch/) · Jay Mody

  构造长度为三的玩具序列，先手画因果掩码，然后与代码里的矩阵对应。
