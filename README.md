# krun examples

可独立构建、部署到 krun Workers 的示例。每个项目都有自己的锁文件和 Wrangler 配置；纯静态示例由 Workers runtime 服务资产，无需用户编写 Worker 入口，其余示例包含业务 Worker 代码。

| 示例 | 功能 | 项目目录 |
| --- | --- | --- |
| [一隅 · 静态小站](examples/static-site) | 纯 HTML / CSS / SVG，assets-only 部署，无 Worker 入口或资源绑定 | `examples/static-site` |
| [拾光 · Photo Wall](examples/photo-wall) | 无需数据库的轻量照片墙，Worker + R2 | `examples/photo-wall` |
| [Hono Worker](examples/hono) | Hono 页面与 JSON API | `examples/hono` |
| [Astro Worker](examples/astro) | Astro 服务端渲染与 JSON API | `examples/astro` |
| [留白 · PostgreSQL 待办清单](examples/postgres-todo) | 静态前端、Worker JSON API 和 PostgreSQL 持久化 | `examples/postgres-todo` |
| [拾物 · Object Studio](examples/object-storage) | 文件工作台：上传、预览、下载、搜索与 R2 对象存储 | `examples/object-storage` |

在 krun 中关联此仓库，选择项目目录后执行构建、绑定资源并发布。具体步骤见各项目 README。
仓库不包含访问密钥、平台令牌或部署环境的私有配置。

## 公开与 Access 入口回归

[Check examples](.github/workflows/check.yml) 在 PR 和推送到 `main` 时运行单测，并用 Wrangler、
本地 R2 和临时 PostgreSQL 跑四组 HTTPS 测试。此处的 Access 由本地测试代理模拟，不读取部署密钥。

[External regression](.github/workflows/external.yml) 对**已经部署**的独立测试站点运行同一组客户端。
它会写入和清理合成数据，不负责部署。请使用专用空桶和测试数据库，避免与业务数据混用。

| 示例 | 公开环境 | Access 环境 | 验收内容 |
| --- | --- | --- | --- |
| Object Studio | `object-storage-public` | `object-storage-access` | 上传中文、空格、井号和百分号文件名，下载逐字节核对、HEAD、列表、删除和删除后 404 |
| PostgreSQL 待办 | `postgres-todo-public` | `postgres-todo-access` | 静态资源、缓存头、新增、查询、完成与恢复、删除、异常输入 |

写入前会先匿名访问首页和列表 API。公开站点必须都返回 200。Access 站点的 HTML 请求必须
302 到同源 Access 登录页，API 必须返回 401，然后使用该环境的服务令牌验收。请求不跟随重定向。

### 配置外部回归

1. 按上表创建四个 GitHub Environments，限制部署分支为 `main`。分别设置环境密钥
   `KRUN_ORIGIN` 为对应的 HTTPS 业务地址（不含路径）。两个 Access 环境还需各自设置
   `KRUN_ACCESS_CLIENT_ID` 和 `KRUN_ACCESS_CLIENT_SECRET`。不要将令牌存为仓库级密钥。
2. 确认 GitHub 托管 runner 能访问这四个地址。在 Actions 中选择 **External regression**，
   选择 `main` 并手动运行。缺少必需配置会使相应用例失败，其他用例仍会执行。
3. 发布系统可在部署完成后发送 `examples-deployed` 类型的 `repository_dispatch` 事件。
   如需每日回归，将仓库变量 `EXTERNAL_REGRESSION_ENABLED` 设为 `true`，计划时间为 UTC 21:17。

只有内网可达的站点，可以在能访问目标的受信任机器上使用 Node.js 24 从仓库根目录运行。
示例命令每次检查一个站点。公开场景保持两个令牌变量未设置，Access 场景通过密钥管理按站点注入。
环境变量 `KRUN_ORIGIN` 指向本次要验证的站点。

```sh
node scripts/external.mjs object-storage public
node scripts/external.mjs postgres-todo access
```
