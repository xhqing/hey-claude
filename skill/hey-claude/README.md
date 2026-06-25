# claude-skill

让 Claude Code 用上任何模型——几行配置搞定 Anthropic → OpenAI 格式转换。

## 核心价值

- **让 Claude Code 能调用任意 OpenAI 兼容格式的模型**（DeepSeek、通义千问、Kimi 等）
- **让任何 AI Agent 类软件里的智能体轻松调用 Claude Code CLI**

## 快速开始

### 1. 配置环境变量

复制并编辑配置文件：

```bash
cp .env.example .env
```

修改 4 行环境变量：

```env
OPENAI_API_BASE=https://your-api-endpoint
OPENAI_API_KEY=your-api-key
PROXY_PORT=8080
PROXY_HOST=127.0.0.1
```

### 2. 启动代理

```bash
chmod +x claude.sh && ./claude.sh
```

### 3. 配置 Claude Code

在 Claude Code 中设置 API Base 为 `http://127.0.0.1:8080`，即可调用任何 OpenAI 兼容模型。

## 支持的模型

- DeepSeek V3 / R1
- 通义千问 Qwen 系列
- Kimi Moonshot
- 硅基流动全系列
- 兼容任何 OpenAI 格式 API

## 技术原理

```
Claude Code → Anthropic API 请求 → 本地代理 (claude-proxy.js)
                                      ↓
                              格式转换 → OpenAI API 请求 → 中转站 API
                                      ↓
                              响应转换 → Anthropic 格式返回 → Claude Code
```

## 文件说明

| 文件 | 说明 |
|------|------|
| `claude-proxy.js` | 核心代理服务器，实现格式转换 |
| `claude.sh` | 快速启动脚本 |
| `.env.example` | 环境变量配置模板 |

## 📦 网盘资源包

包含完整 Skill 源码 + 各中转站注册教程（新用户可享专属优惠），后续持续更新更多经过本人验证的实用 Skill。

**[立即获取资源包](https://你的网盘邀请链接)**

> 网盘内包含以下 Skill，持续更新中：

| Skill | 说明 |
|-------|------|
| claude-skill | 让 Claude Code 调用任意 OpenAI 兼容模型 + 让任何 AI Agent 调用 Claude Code CLI |
| 更多实用 Skill | 持续收录经过验证的优质 Skill，敬请期待 |

## 推荐 API 服务

以下服务已通过 claude-skill 兼容测试，新用户注册可享受专属优惠：

| 服务商 | 网站 | 注册链接 |
|--------|------|---------|
| 硅基流动 | https://cloud.siliconflow.cn | [立即注册](你的邀请链接) |
| FreeModel | https://freemodel.dev | [立即注册](你的邀请链接) |
| API2D | https://api2d.com | [立即注册](你的邀请链接) |

> 通过以上链接注册，可获得新用户优惠额度。
