---
name: "commit"
description: "自动提交当前所有 Git 改动并推送到远程仓库。当用户输入 commit 或 /commit 时触发。"
---

# Auto Commit

当用户输入 `commit` 或 `/commit` 时，自动完成以下 Git 操作：

1. 运行 `git status` 检查是否有待提交改动；
2. 若没有任何改动，直接告知用户并结束；
3. 获取当前分支名；
4. 运行 `git add -A` 暂存所有改动；
5. 根据 `git status` / `git diff --stat` 的内容生成一条简洁的英文提交信息（1-2 句话，说明改动性质）；
6. 运行 `git commit -m "<生成的提交信息>"`；
7. 运行 `git push` 将当前分支推送到远程仓库；
8. 向用户报告提交结果，包括 commit hash、分支名和推送状态。

注意：
- 禁止使用 `git push --force` 或任何破坏性操作。
- 若仓库中存在敏感文件（如 `.env`、密钥等），应在提交前提示用户，但本 skill 按用户指令执行全量提交。
