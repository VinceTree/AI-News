# 第三方许可与内容来源

项目自行编写的代码采用根目录的 [MIT 许可证](LICENSE)。第三方作品保留各自的许可与署名。

## 随仓库提供的第三方文件

- Sites Vite 插件，© 2026 OpenAI，随附 [MIT 原文](scripts/vite/sites-vite-plugin.LICENSE)。
- shadcn 样式，© 2023 shadcn，随附 [MIT 原文](vendor/shadcn-tailwind-4.13.0.LICENSE.md)。
- 界面基于 ChatGPT Sites 提供的 Vinext 模板，保留模板内已有的来源及授权注释。

## 主要依赖

以下文件从锁定版本的依赖中原样保留，仅适用于各自依赖。

| 依赖 | 许可文件 |
| --- | --- |
| React、React DOM | [React](licenses/react.txt)、[React DOM](licenses/react-dom.txt) |
| Next.js、Vinext | [Next.js](licenses/next.txt)、[Vinext](licenses/vinext.txt) |
| Lucide React | [ISC 及上游图标许可](licenses/lucide-react.txt) |
| Zod | [Zod](licenses/zod.txt) |
| Drizzle ORM | [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0) |

依赖版本和声明见 [package-lock.json](package-lock.json)。准确条款以对应版本随附的 LICENSE 和 NOTICE 文件为准。若分发构建产物，保留所用依赖要求的声明。

## 资讯与论文

文献、机构标志、新闻原文和论文插图的权利归相应作者或出版方。仓库的 MIT 许可不授予复用这些材料的权利。页面提供原文和图像来源，在可确认授权时标注作者与许可。简图与中文解读由系统另行生成，与论文原图区分展示。

## 博客采集器

上游快照的提交、文件路径和 SHA-256 记录在 [sources.json](collector/seeds/sources.json)。保留各自上游许可。

- [alexmolas/ml-blogs](https://github.com/alexmolas/ml-blogs) 的作者目录，见 [MIT](collector/seeds/ml-blogs/LICENSE)。
- [alexisdufresne/aiweekly-awesome-ai-eng-blogs](https://github.com/alexisdufresne/aiweekly-awesome-ai-eng-blogs) 的 OPML，见 [CC0](collector/seeds/aiweekly-awesome-ai-eng-blogs/LICENSE)。
- [seyonv/agentic-reading-list](https://github.com/seyonv/agentic-reading-list) 的专题索引，见 [MIT](collector/seeds/agentic-reading-list/LICENSE)。

采集器从包管理器安装 Feedsmith、Feedscout 和 Trafilatura 等依赖。版本见 [Node 锁文件](collector/package-lock.json) 与 [Python 依赖清单](collector/requirements.txt)。文章链接和作者主页仅供溯源，文章正文、图片和其他作品保留原有权利。

## 语义检索和质量排序

- [Bekko Static Embedding v1](https://huggingface.co/hotchpotch/bekko-static-embedding-v1/tree/c18167b8f244c1bc6de21ce9b710bac8a29c4615) 由 Yuichi Tateno 提供。保留 [MIT 许可](public/bekko-v1/LICENSE.txt)，分词器和重排为分块格式的 INT8 权重由本站托管。转换见 [export_model.py](collector/export_model.py)。
- 通过 npm 安装 [Transformers.js](https://github.com/huggingface/transformers.js) 及 [Tokenizers.js](https://github.com/huggingface/tokenizers.js)，保留各自的 Apache-2.0 许可。采集时下载 [multilingual-e5-small 的 ONNX 版本](https://huggingface.co/Xenova/multilingual-e5-small/tree/761b726dd34fb83930e26aab4e9ac3899aa1fa78)，见 [原模型及 MIT 许可](https://huggingface.co/intfloat/multilingual-e5-small)。仓库不分发 E5 权重。
- 从 [DataTrove](https://github.com/huggingface/datatrove/blob/441859a817523971db38ced2612b08f80b194d76/src/datatrove/pipeline/filters/gopher_repetition_filter.py) 提取重复统计函数，从 [Data-Juicer](https://github.com/datajuicer/data-juicer/blob/a37c2b324ff3ddb1912c38c02a1c5074098a7447/data_juicer/ops/deduplicator/document_minhash_deduplicator.py) 提取分词窗口函数。改动和上游出处写在各文件头部，随附 [DataTrove 许可](collector/vendor/datatrove.LICENSE) 和 [Data-Juicer 许可](collector/vendor/data-juicer.LICENSE)。
