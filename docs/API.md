# API 现状（schemaVersion 11）

服务入口：`server.mjs` → `src/core.mjs` 的 `api()`；合作方接口在 `src/partners.mjs`，项目/学校/素材/图文接口在 `src/domain.mjs`。
除 `POST /api/login`、`POST /api/register` 外，所有接口要求 Cookie `weiai_session`。非 GET 请求会校验 `Origin` 与 Host 一致，请求体为 JSON，单文件上限 10MB、请求体上限约 7MB。

## 认证与状态

| 方法与路径 | 角色 | 说明 |
| --- | --- | --- |
| POST `/api/login` | 公开 | 账号密码登录，写入 HttpOnly Cookie，有效期 24 小时 |
| POST `/api/register` | 公开 | 使用邀请码注册老师 / 捐赠人 / 工作人员 |
| POST `/api/logout` | 已登录 | 清除会话 |
| GET `/api/state` | 已登录 | 返回按角色裁剪的工作台快照（schemaVersion 11） |
| POST `/api/users/status` | staff | 启用 / 停用成员；至少保留一名启用中的审核责任人 |

## 老师、个人资料与打卡

| 方法与路径 | 角色 | 说明 |
| --- | --- | --- |
| POST `/api/teacher-profile` | teacher（本人）/ staff | 老师首次登记或工作人员更正：姓名、学校、项目、教室；教室必须属于所选学校且项目一致 |
| POST `/api/profile` | staff / teacher | 姓名、性别、年龄、头像、职务、部门、电话、邮箱 |
| POST `/api/checkins` | teacher | 打卡：教室、标题、记录、1–9 图或 1 个 MP4、心得（≤1000 字）、人数、时长、授权确认；同教室同日只能一次 |
| POST `/api/checkins/select` | staff | 勾选素材加入素材库（写 `libraryAt`） |
| POST `/api/checkins/:id` | 作者 teacher / staff | 编辑标题、记录、类目、人数、时长、心得 |
| POST `/api/checkins/:id/like` | teacher / staff | 点赞 / 取消点赞打卡 |
| POST `/api/checkins/:id/comments` | teacher / staff | 新增评论（1–500 字） |
| POST `/api/checkins/:id/comments/:commentId/like` | teacher / staff | 点赞 / 取消点赞评论 |
| POST `/api/checkins/:id/delete` | 作者 teacher / staff | 老师直接删除自己的发布；工作人员提交删除申请 |
| POST `/api/checkins/:id/delete-approve` | 审核责任人 | 批准删除 |
| POST `/api/checkins/:id/delete-reject` | 审核责任人 | 驳回删除 |

## 批量导入与飞书

| 方法与路径 | 角色 | 说明 |
| --- | --- | --- |
| POST `/api/imports/precheck` | staff | 最多 500 行，返回 ok / duplicate / error 明细 |
| POST `/api/imports/commit` | staff | 只写入预检通过的记录，跳过重复与错误 |
| POST `/api/imports/feishu` | staff | 传 `content` 或 `url`；仅接受 feishu.cn / larksuite.com / doubao.com；先调用本机 `lark-cli`，失败再尝试公开抓取；不自动转存图片 |

## 项目、学校、教室、成员

| 方法与路径 | 角色 | 说明 |
| --- | --- | --- |
| POST `/api/projects` | staff | 新建 / 编辑项目：名称、状态、排序、简介、正文、起止日期、时间线、飞书链接、关联学校；学校及其教室同步项目 |
| POST `/api/schools` | staff | 新建 / 编辑学校：名称、地区、所属项目、反馈周期、下次反馈日、暂停；同步旧 `teams` 字段 |
| POST `/api/teams` | staff | 兼容入口，转发为 `/api/schools` |
| POST `/api/classrooms` | staff | 教室新建 / 编辑；项目必须与学校所属项目一致，禁止跨学校移动 |
| POST `/api/assignments` | staff | 设置老师任教教室；教室必须属于指定学校 |
| POST `/api/membership` | staff | 调整老师 / 捐赠人的学校访问范围 |
| POST `/api/teachers` | staff | 直接创建老师账号（初始密码 12–128 位），并绑定教室 |
| POST `/api/members/:id/reviewer` | staff | 指定 / 取消审核责任人，至少保留一名 |
| POST `/api/sponsors` | staff | 捐赠方及绑定账号、项目 |
| POST `/api/sponsorships` | staff | 合作范围：捐赠方 + 教室 + 起止日期 + 历史可见起始日 + 是否有效 |
| POST `/api/contacts` | staff | 通知联系人：姓名、邮箱 / 电话、主联系人 / 知会人、绑定账号 |
| POST `/api/invites` | staff | 创建邀请码（7 天有效）；老师邀请需关联一所已有教室的学校 |
| POST `/api/invites/:id/revoke` | staff | 撤销邀请码 |

## 图文与通知

| 方法与路径 | 角色 | 说明 |
| --- | --- | --- |
| POST `/api/posts` | staff | 新建 / 保存草稿。`audience` 为 `public` 或 `schools`；公共图文可插入 `claim` 待认领项目；`sourceIds` 必须已入库 |
| POST `/api/posts/:id/submit` | staff | 提交审核（`pending`） |
| POST `/api/posts/:id/publish` | 审核责任人 | 需 `reviewed:true`；写入版本快照，生成捐赠人通知与通知待办 |
| POST `/api/posts/:id/reject` | 审核责任人 | 驳回并记录原因 |
| POST `/api/posts/:id/withdraw` | 审核责任人 | 撤回为草稿 |
| POST `/api/posts/:id/view` | 有权限用户 | 捐赠人记录已读 |
| POST `/api/notifications/read` | 已登录 | 标记本人通知已读 |
| POST `/api/followups` | staff | 记录老师跟进并发送站内提醒 |
| POST `/api/settings` | staff | 提醒周期 1–90 天 |
| POST `/api/deliveries` | staff | 登记通知状态：manual / failed / pending |
| POST `/api/upload` | teacher / staff | data URL 上传 JPG / PNG / WebP / MP4，返回 `/media/:id` |

## 合作方（`src/partners.mjs`）

| 方法与路径 | 角色 | 说明 |
| --- | --- | --- |
| POST `/api/claims` | donor | 对未合作教室提交「认领 / 冠名」意向（联系方式 + 备注） |
| POST `/api/claims/review` | staff | `approved` / `declined`；批准后建立合作关系并通知捐赠人 |
| POST `/api/greetings` | staff | 向捐赠方绑定账号发送站内寄语 |

## 权限与可见性约定

- 捐赠人只能读取已发布图文；`audience=public` 面向全部捐赠人，无学校限制。
- 学校图文按合作关系中的教室、学校、`historyFrom` 过滤段落与图片。
- 老师只能看到同校同项目教室组的打卡与评论。
- 媒体读取通过 `authorizeMedia` 二次鉴权，不依赖前端隐藏。
