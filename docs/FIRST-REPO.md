# 第一次维护 GitHub 仓库

Git 在本机保存修改历史。GitHub 托管你选择推送的版本。ChatGPT Sites 是运行网站的地方，D1 是保存日报和收藏的数据库。三个地方的数据不会因为一次提交自动全部同步。

## 哪些文件需要保留

- README 告诉别人项目能做什么、如何启动。功能和启动步骤变化时一起更新。
- LICENSE 决定别人如何复用你的代码。本仓库沿用原有 MIT。别人可以使用、修改、分发和商用，但需要按条款保留版权和许可声明。一般选一份适合目标的主许可即可。第三方代码的许可单独保留。论文和图片的出处另行标注。
- .gitignore 忽略本地配置、密钥、运行数据和构建产物。它不会抹去已提交的历史。package-lock.json 则需要提交，便于其他人安装相同版本。
- .github/workflows/check.yml 在推送和拉取请求时运行测试、类型检查和构建。可在 Actions 查看记录。不需要为构建提供生产密钥。
- SECURITY.md 说明如何处理敏感信息。向别人展示截图时也要检查个人资料和令牌。

## 每次改代码的安全习惯

1. 先看 `git status`。确认自己位于正确的项目目录，尚未提交的本地修改已经妥善保存。
2. 在主分支运行 `git pull --ff-only` 获取远端变化。为每个独立改动创建一个小分支，例如 `git switch -c feature/paper-filter`。
3. 修改文件后执行 `npm test`、`npm run typecheck`、`npm run build`。
4. 用 `git diff` 检查修改，再用 `git add 文件名` 选择要提交的内容，用 `git diff --cached` 最后复核。尤其留意 .env、用户数据和截图。
5. 用 `git commit -m "改进论文筛选"` 保存版本，再用 `git push -u origin feature/paper-filter` 推送。此时主分支仍未改变。
6. 在 GitHub 发起 Pull Request，也就是合并请求。看看 Files changed 和自动检查，通过后再合并。更新线上版本还需要单独发布到 Sites。

## 新建下一个仓库

先决定是否需要公开，自己用的项目可先设为私有。先写一句清楚的用途，再准备 README、忽略规则和测试。只有准备授权别人复用代码时才选择开源许可。多人协作时可按需开启主分支保护、依赖漏洞提醒和密钥保护。可见性和权限请在 GitHub Settings 核对。

参考 [GitHub 仓库实践](https://docs.github.com/en/repositories/creating-and-managing-repositories/best-practices-for-repositories)、[GitHub 许可证说明](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository)、[MIT 条款](https://choosealicense.com/licenses/mit/)。
