---
name: "claude-skill"
description: "Launches Claude CLI for code understanding and editing. Supports both direct API mode and local proxy mode. Invoke when user mentions Claude, Claude Code, Claude CLI, or asks to use Claude model for any task."
---

# Claude Code CLI Skill

通过本地代理服务桥接 Claude Code CLI，使用配置的模型驱动代码理解与编辑。

## 触发条件

**当用户提及以下内容时激活（不要求完全匹配，包含关键词即可）：**

- "Claude Code" / "Claude CLI" / "claude-code"
- "Claude" — 只要用户提到 Claude（无论大小写，如 "用claude"、"让Claude"、"Claude帮我"、"调用claude"等）
- 要求使用 Claude 模型执行任何任务（写代码、写文章、分析等）

## 快速开始

```bash
bash .trae/skills/claude-cli-skill/claude.sh
```

脚本自动加载同级目录的 `.env` 配置文件，根据 `RUN_MODE` 执行对应模式。

## 配置

复制 `.env.example` 为 `.env`，按需修改：

| 变量            | 必填 | 说明                           |
| -------------- | --- | ------------------------------ |
| `RUN_MODE`     | 是  | `Direct`（默认）或 `Proxy`       |
| `API_KEY`      | 是  | API 密钥                       |
| `API_BASE`     | 是  | API 基础地址                    |
| `MODEL_NAME`   | 是  | 模型名称                        |
| `PROVIDER_NAME`| 否  | 供应商标签，仅用于启动显示            |

## 运行模式

### Direct 模式（直连）

`RUN_MODE=Direct`。适用于 **兼容 Anthropic Messages API 格式** 的端点，直接调用，不走代理。

| 提供商 | `API_BASE` | `MODEL_NAME` 示例 |
|-------|-----------|------------------|
| Anthropic 官方 | `https://api.anthropic.com` | `claude-sonnet-4-20250514` |
| MiMo | `https://api.xiaomimimo.com/anthropic` | `mimo-v2.5-pro` |
| DeepSeek | `https://api.deepseek.com/anthropic` | `deepseek-v4-pro` |
| 中转站（FreeModel） | `https://cc.freemodel.dev` | `claude-opus-4-8` |

### Proxy 模式（代理转换）

`RUN_MODE=Proxy`。适用于 **仅提供 OpenAI 兼容格式** 的 API。本地代理自动完成以下转换：

- Anthropic Messages API → OpenAI Chat Completions
- Claude 模型名映射到实际目标模型
- 支持流式（SSE）和非流式响应
- 自动处理 thinking/reasoning 内容格式转换

## 相关文件

| 文件 | 说明 |
|-----|------|
| [claude-proxy.js](file:///Users/xhq/Documents/trae_projects/OmniAssist/.trae/skills/claude-skill/claude-proxy.js) | Claude API 本地代理服务器 |
| [claude.sh](file:///Users/xhq/Documents/trae_projects/OmniAssist/.trae/skills/claude-skill/claude.sh) | Claude CLI 快速启动脚本 |
| [.env.example](file:///Users/xhq/Documents/trae_projects/OmniAssist/.trae/skills/claude-skill/.env.example) | 配置示例文件 |

## 注意事项

- 代理仅监听 `127.0.0.1`，不暴露到外部网络
- `claude.sh` 自动管理代理进程生命周期（启动/退出清理），无需手动干预
- 前置依赖：Node.js >= 18，Claude Code CLI 已安装（`claude` 命令可用）
