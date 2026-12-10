# 数据结构（schemaVersion 11）

持久化位置：`server.mjs` 把整份状态写入 `DATA_DIR/state.json`；未设置 `DATA_DIR` 时使用系统临时目录下的 `weiai-data/state.json`，媒体写入同目录 `media/`。`data/weiai.sqlite` 仅由云端/旧路径使用，本地服务当前不读写它。

`upgrade(s)` 在每次请求前幂等执行，`domainSnapshot` 固定返回 `schemaVersion: 11`。

## 迁移记录

| 版本 | 变更 |
| --- | --- |
| 2 | 拆出 `projects`、`schools`、`classrooms`、`assignments`、`sponsors`、`sponsorships`、`contacts`、`reviews`、`deliveries` |
| 3 | 初始化 `settings` |
| 4 | 打卡增加 `libraryAt`，标记素材是否入库 |
| 5 | 工作人员 `isReviewer`；项目 `status`/`order`；打卡删除申请字段 |
| 6 | 删除打卡 `reviewed`/`reviewedAt` |
| 7 | 新增 `claims`、`greetings`、`uploads`；打卡增加 `videos`、`comments`、`reflection`；老师增加 `needsProfile` |
| 8 | 删除 `checkins[].archivedAt`、`settings.autoArchive`、`settings.archiveRetentionDays`（归档库移除） |
| 9 | 评论增加 `likes[]` |
| 10 | 用户增加 `avatar`、`gender`、`age` |
| 11 | 用户增加 `jobTitle`、`department`、`phone`、`email`、`active` |

## 实体与字段

### users

`id, username, name, role(staff|teacher|donor), teamId, teamIds[], active, avatar, gender, age, jobTitle, department, phone, email, password("salt:hash"), needsProfile, profileScope, isReviewer, createdAt`

- 老师 `teamId` 为主学校；`assignments` 才是教室关系。
- 捐赠人 `teamIds` 为学校范围，实际可见范围由 `sponsorships` 决定。
- 工作人员 `isReviewer` 控制送审、发布、撤回、删除审批。

### teams（兼容旧结构）

`id, name, school, location, children, photo, project, createdAt`

`/api/schools` 会同步维护对应 `teams` 行，保证旧前端字段可用。

### schools

`id, name, region, projectId, children, photo, createdAt, feedbackDays, nextFeedbackAt, paused`

`projectId` 可为空；为空时该学校进入「未归属项目」分组。

### classrooms

`id, schoolId, name, type, namingUnit, donatedAt, projectId`

`projectId` 必须等于学校所属项目；跨项目写入会被拒绝。

### projects

`id, name, status(active|paused), order, description, content, startAt, endAt, timeline[{date,title,description}], feishuUrl`

### 关系与联系人

- `assignments`: `userId, classroomId`
- `sponsors`: `id, name, userIds[], projectIds[]`
- `sponsorships`: `id, sponsorId, classroomId, startAt, endAt, historyFrom, active`
- `contacts`: `id, sponsorId, name, role(primary|cc), email, phone, userId`

### checkins（课堂素材）

`id, userId, teamId, classroomId, category, activityAt, title, text, reflection, images[], videos[], comments[], students, minutes, consent, createdAt, likes[], libraryAt, deleteRequestedAt, deleteRequestedBy`

- `libraryAt` 为 `null` 表示未进入素材库。
- `images` 最多 9 条 `/media/*`，`videos` 最多 1 条 `/media/*.mp4`。
- `comments[]`: `id, userId, name, text, likes[], createdAt`。

### posts（图文）

`id, title, summary, audience(public|schools), teamIds[], blocks[], sourceIds[], status(draft|pending|published), version, createdAt, publishedAt, author, cover, views[], reviewNote, reviewedBy, reviewedAt`

`blocks[]` 支持：

- `type`: `text | heading | quote | image | claim`
- 样式：`size(s|m|l)`、`color(default|orange|green|blue|gray)`、`align(left|center|right)`、`bold`、`level(2|3|4)`
- 可见范围：`schoolIds[]`、`classroomIds[]`、`groupId`
- `image`: `src` 只能为 `/assets/*` 或 `/media/*`
- `claim`（仅公共图文）：`classroomId` 指向待认领教室

`sourceIds` 中的素材必须已入库（`libraryAt` 非空）且属于 `teamIds` 关联学校。

### 合作与通知

- `claims`: `id, userId, classroomId, kind(认领|冠名), contact, note, createdAt, status(pending|approved|declined), reviewedAt, actor`
- `greetings`: `id, sponsorId, title, text, recipients[], createdAt, actor`
- `deliveries`: `id, postId, version, sponsorId, contactId, recipient, channel(email|phone), status(pending|manual|failed), createdAt, note, updatedAt, actor`
- `notifications`: `id, userId, title, text, postId?, version?, createdAt, read`
- `reviews`: `id, postId, version, actor, actorName, createdAt, snapshot`（发布时完整快照）
- `invites`: `id, code, role, teamIds[], sponsorId, contactId, createdAt, expiresAt, usedAt, usedBy, revoked`
- `uploads`: `id, ownerId, checkinId, contentType, createdAt`
- `followups`: `id, teacherId, note, createdAt, actor`
- `sessions`: `token, userId, expires`
- `settings`: `reminderDays`
- `audit`: `id, actorId, actor, action, target, createdAt`，最多保留 1000 条

## 可见性规则

- 工作人员：全部数据。
- 老师：只能看到同校同项目教室组内的打卡与评论；评论与点赞仅限该范围。
- 捐赠人：只读已发布图文；`audience=public` 不限学校；学校图文按 `sponsorships` 的教室、学校、`historyFrom` 过滤段落与图片；媒体经 `authorizeMedia` 鉴权。
- 已停用账号（`active=false`）的会话会被清除。
