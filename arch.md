# Cat5Dev 项目架构与实现原理

> 版本 v0.7.2。本文梳理本仓库的 **项目目的、原理、核心实现步骤、编译方法、使用方法**。

---

## 1. 项目目的（Why）

CATIA V5 的 VBA 宏传统上只能在 CATIA 自带的 VBA 编辑器（VBE）里写。
该编辑器的补全、格式化、符号导航、Lint 能力都很弱。

Cat5Dev 的目标：**让 CATIA VBA 宏在 VSCode 中以原生开发体验被维护**——
VSCode 负责编辑/补全/格式化/Lint，CATIA 继续负责运行/调试。
两者之间通过临时加载的 VBA 辅助工程（C5D_Bridge）同步模块。

核心价值：

- Pull/Push 模块，VSCode 作为"真源"。
- 提供 **CATIA API** 级别的 IntelliSense（依赖 `catia_api.db`）。
- 提供保守变换的 Lint 与格式化（vbafmt）。
- 跨三语 UI（ja/en/zh）。

**明确放弃**：VSCode 内调试 CATIA VBA；UserForm 设计器；文档模块（类型 100）。

---

## 2. 技术栈与组件职责（What）

```
┌──────────────────────┐  spawn + JSON 文件   ┌──────────────────────┐
│  VSCode (扩展进程)   │ ◀──────────────────▶ │  catia-run.exe (C#)  │
│  TypeScript + Node   │                      │  .NET Framework 4.x  │
└──────────────────────┘                      └──────────┬───────────┘
                                                          │ SystemService.ExecuteScript
                                                          ▼
                                           ┌───────────────────────────────────┐
                                           │ CATIA (CNEXT.exe)                 │
                                           │   C5D_Bridge.catvba (临时加载)    │
                                           │   ├─ C5D_Bridge_Push.bas (入口)   │
                                           │   └─ C5D_Bridge_Runtime.bas (API) │
                                           └───────────────────────────────────┘
          spawn + stdio LSP               spawn + HTTP
┌──────────────────────┐   ┌──────────────────────┐   ┌───────────────────┐
│ vba-ls.exe (Go)      │   │ vbafmt.exe (Go)      │   │ catia_api.db (SQLite) │
│ ANTLR VBA 文法 + TLB │   │ 格式化 + Lint        │   │ Python 离线抽取      │
└──────────────────────┘   └──────────────────────┘   └───────────────────┘
```

| 组件 | 语言 | 位置 | 角色 |
|---|---|---|---|
| 扩展主体 | TypeScript | `src/` | 命令注册、Pull/Push 编排、排他锁、Pull 事务、文件监视、语言切换 |
| catia-run.exe | C# 5 / .NET FW 4.x | `tools/catia-run/` | COM 连 CATIA、加载/卸载 Bridge、把 request.json 交给 VBA 执行、写 result.json |
| C5D_Bridge | VBA | `resources/bridge/*.bas(.catvba)` | 在 CATIA 进程内真正操作 VBE/VBProject 对象 |
| vba-ls | Go | `tools/vba-ls/` | LSP 服务：补全、悬停、跳转、签名、诊断（ANTLR 文法驱动） |
| vbafmt | Go | `tools/vbafmt/` | Lint 规则（VBA001–010）+ 格式化（关键字大小写/缩进/空白） |
| tlb-extractor | Python | `tools/tlb-extractor/` | 从 CATIA Type Library 生成 `catia_api.db`（SQLite） |

---

## 3. 核心原理（How It Works）

### 3.1 为什么要 C5D_Bridge？

CATIA 的 `VBProject` COM 对象默认受"信任访问"限制——外部进程无法直接操作。
Cat5Dev 不走 VBScript（`.catvbs`/`cscript`），而是利用唯一公开的入口
**`SystemService.ExecuteScript(工程路径, 2, 模块, 入口函数)`**：
CATIA 会自动把 `.catvba` 作为临时 VBA 工程加载并执行指定入口。
这等于在 CATIA 进程内获得了完全的 VBE/VBProject 访问权限。

### 3.2 Bridge 文件体系

- **正本（master）**：`%LOCALAPPDATA%\Cat5Dev\bridge\C5D_Bridge-<sha8>.catvba`。
  是扩展同捆 `resources/bridge/C5D_Bridge.catvba` 的**只读**副本，
  `<sha8>` = 同捆文件 SHA-256 前 8 位。**正本路径本身从不被 CATIA 加载**。
- **链接（link）**：每次 `catia-run.exe` 调用（一个 step）由 C# 用 `CreateHardLinkW`
  创建正本硬链接（失败退化为只读复制），命名含 CNEXT pid + 毫秒时间戳。
  CATIA 按该唯一路径自动加载 Bridge。硬链接共享正本内容且只读，防篡改。
- **残骸**：上次 Close 失败留下的 Bridge。C# 进入后按链接路径识别"自己"并 Close 掉其他。
- **清扫**：CATIA 运行期间链接文件被锁，无法立即删除；TS 在下一次持锁操作中
  用共享模式 0 打开探测（EBUSY → 留到下次），空闲时 unlink。

### 3.3 通信协议（严格三方契约）

完整契约在 `docs/dev/bridge-contract.md`，TS/C#/VBA 必须同步修改。

- **request.json**（version 2，UTF-8 无 BOM，限 64 MiB）
  ```json
  { "version": 2, "operationId": "<UUID>", "stepId": "<UUID>",
    "kind": "list" | "pull" | "check" | "push",
    "targetProject": "<VBProject.Name>",
    "modules":  [ { "name": "Module1", "type": 1, "text": "..." } ],
    "deletions": [ "OldModule" ] }
  ```
- **result.json**（version 1，向后兼容）含 `expectedCount / succeededCount / failures / items / projects / updatedCount / deletedCount`。
  Pull/check 的模块正文写入同目录 `m<i>.txt`（UTF-8 无 BOM），避免大文本进 JSON。
- **退出码**（C# 侧）：2=参数非法, 10=CATIA 未运行, 11=无 SystemService,
  12=ExecuteScript 失败, 13=Bridge 不可用, 14=VBA 编辑器未打开,
  15=另一 catia-run.exe 持 Mutex。TS 将 2/10/11/13/14/15 归类为
  **PRE_DISPATCH**（确定未写入 CATIA，锁立即释放）。
- **runtime 内嵌进 catia-run.exe**：`C5D_Bridge_Runtime.bas` 在编译期以
  `/resource:` 嵌入，版本串 `Private Const RT_VERSION As String = "c5d-runtime:<n>"`
  从嵌入文本读取。运行时若 Bridge 内 runtime 版本不同，C# 会调 `C5D_Install`
  把新版本写进去。

### 3.4 锁与并发安全

- **TS 侧** `SyncOperationManager`：每 Windows 用户全局互斥，跨 VSCode 窗口，
  60 秒未确认完成 → 进入隔离态保持锁；提供"Release Lock"恢复，
  并轮询 result.json 提供"迟到结果自动解锁"（`watchLateResult`）。
- **C# 侧** 命名 Mutex `Local\Cat5Dev.catia-run`：第二重防线，
  防止 TS 锁被强拆后 exe 仍卡在 CATIA MsgBox 的串写。

---

## 4. 核心实现步骤（调用链）

### 4.1 Pull（CATIA → VSCode）

```
TS catiaSync.pull()
 ├─ syncOperation.acquire('pull')        // 取排他锁
 ├─ bridgeFiles.prepare()                // 正本准备 + 旧链接清扫
 ├─ catiaExecution.createCatiaRequest('pull', targetProject)
 ├─ catiaExecution.runCatiaRequest
 │   ├─ fs.writeFileSync(request.json)
 │   └─ execFile(catia-run.exe --bridge <master> --request <dir> --result <dir>)
 │        C#:
 │        ├─ GetActiveObject("CATIA.Application")
 │        ├─ SystemService.ExecuteScript(link, 2, C5D_Bridge_Push, C5D_Version)
 │        ├─ C5D_Who / C5D_List          // 自检单实例
 │        ├─ C5D_Install(runtime 不匹配时)
 │        ├─ C5D_RT_ListModules(targetProject)
 │        └─ 对每个模块调 C5D_RT_ReadModule → m<i>.txt
 │        写 result.json.tmp → File.Move(tmp, result.json)
 ├─ catiaExecution.readResult + validateCatiaResult
 └─ pullTransaction.applyPull            // 备份 → 写 modules/ → 失败回滚
```

### 4.2 Push（VSCode → CATIA，两步）

```
push()
 ├─ Step 1: check（catia-run.exe × 1，kind='check'）
 │    把 CATIA 当前模块列表拉回来，UI 弹出：
 │    - 本地独有文件是否删掉？
 │    - CATIA 独有模块是否删掉？
 └─ Step 2: push（catia-run.exe × 1，kind='push'）
      C5D_RT_WriteModule(modules[*])  // 新建 or 覆盖
      C5D_RT_DeleteModule(deletions[*])
```

**开销**：每 step 约 1.2 秒（Bridge 加载 0.5s + 卸载 0.6s + 实际工作）。Push 两步就是 2.4 秒打底。

### 4.3 Select Target Project

只做一步：kind='list' → `C5D_RT_ListProjects` 返回 CATIA 内所有 VBProject 名，
`cat5dev.toml` 不写死时选中后写入 `[project] target_project`。

### 4.4 Bridge 生命周期（VBA 端）

入口模块 `C5D_Bridge_Push` 提供：

| 入口 | 职责 |
|---|---|
| `C5D_Version` | 常量返回 `"c5d-bridge:2"` |
| `C5D_Who(linkPath)` | 比对 `ExecutingProject` 路径，返回 `"self"` / `"other"` |
| `C5D_List(linkPath)` | 列出名为 C5D_Bridge 的其他工程供 Close |
| `C5D_Install(moduleText)` | 把 runtime 替换/写入 `ExecutingProject.VBProject` |
| `C5D_Self` | 返回执行自身的 `IApcProject`（guard 用） |

runtime 模块 `C5D_Bridge_Runtime` 提供真正的业务 API：
`C5D_RT_ListProjects` / `C5D_RT_ListModules` / `C5D_RT_ReadModule` /
`C5D_RT_WriteModule` / `C5D_RT_DeleteModule`。
所有入口都以 `ok:` / `error:<phase>:<code>:<msg>` 前缀返回，便于 C# 统一解析。

### 4.5 IntelliSense（vba-ls）

```
lspClient.startLspClient()
 └─ spawn('bin/vba-ls.exe', stdio)
      ├─ warmUpParser()          // 启动即用合成模块预热 ANTLR DFA
      ├─ loadDB() → catia_api.db // 只读打开，失败降级
      ├─ NewWorkspace()           // 扫描 modules/*.{bas,cls,frm}
      ├─ NewDefaultResolver(db, ws)
      │   // 类型解析分层：工作区模块 > 引用库（VBA/Scripting/CATIA）
      └─ LSP: completion / hover / definition / signature / diagnostics
```

解析内核 `parser.go` 使用 ANTLR 生成的 VBA 文法（`antlr/vba.g4`），
符号由 `symbols.go` + `symbol_listener.go` 收集。
CATIA API 类型来自 `catia_api.db`（Python 从 CATIA TLB 抽取）；
DB 缺失时只保留 VBA/Scripting 内置类型的补全。

### 4.6 Lint / 格式化（vbafmt）

```
vbaServer.start()
 └─ spawn('bin/vbafmt.exe --server --port=0')
      监听 stdout /PORT=xxx → 解析端口
      HTTP /lint → 按 VBA001~010 返回诊断（VBA010 依赖 ansiCodePage 检测不可表示字符）
      HTTP /format → 格式化（capitalize/indent/spacing/blanklines 四阶段，保守变换）
```

### 4.7 Pull 事务与安全网

`pullTransaction.captureModules` 先把 `modules/` 原目录整个搬到
`.cat5dev-pull-XXXXXX/backup/`；只写真正有变化的文件；
Pull 期间若本地又被改动 → `PullConflictError` → 从 backup 回滚；
回滚失败则保留 backup 目录让用户手动恢复。

---

## 5. 编译方法（Build）

### 前置

- **Windows 64-bit**
- **Node.js**（执行 npm 脚本）
- **.NET Framework 4.x**（系统自带，提供 `csc.exe` 在
  `C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe`）
- **Go 1.x**（编 vba-ls / vbafmt）
- **Python + uv**（仅需刷新 `catia_api.db` 时）

### 一步发包（prepublish 等价流程）

```powershell
npm run compile           # 编译 TypeScript → out/
npm run compile:go        # 编译 vba-ls.exe + vbafmt.exe → bin/
npm run compile:bridge    # csc 编译 catia-run.exe，嵌入 runtime → bin/
npm run check:bridge      # 离线校验同捆 C5D_Bridge.catvba（脚本级验证）
```

### 分步说明

- **`npm run compile`** — 调用 `tsc -p ./`，输出 `out/*.js`。
- **`npm run compile:go`** — 先 `go build -ldflags="-s -w" -o ../../bin/vbafmt.exe`
  在 `tools/vbafmt/` 执行，再在 `tools/vba-ls/` 执行生成 `bin/vba-ls.exe`。
- **`npm run compile:bridge`** — 调用 `scripts/build-bridge.js`：
  自动找 64-bit csc.exe；编译 `CatiaRun.cs` + `CatiaRun.Request.cs`
  + `CatiaRun.Json.cs` + `CatiaRun.Bridge.cs`（注意 `EvalProbe.cs` /
  `TypeLibDump.cs` 是独立工具，不算进 catia-run.exe）；
  `/resource:resources\bridge\C5D_Bridge_Runtime.bas,C5D_Bridge_Runtime.bas`
  把 runtime 嵌入为命名清单资源。
- **`npm run check:bridge`** — 调 `scripts/build-bridge-catvba.js --inspect`
  离线读 `C5D_Bridge.catvba` 的 OLE 存储，确认模块名就是 `C5D_Bridge_Push` +
  `C5D_Bridge_Runtime`，无孤儿 storage。

### 重新生成 C5D_Bridge.catvba（开发者）

需要**正在运行的 CATIA**，见 `scripts/build-bridge-catvba.js` 头部注释：

```powershell
node scripts/build-bridge-catvba.js [--dry-run]   # 自动重建 resources/bridge/C5D_Bridge.catvba
node scripts/build-bridge-catvba.js --inspect resources/bridge/C5D_Bridge.catvba   # 仅离线校验
```

### 重新生成 catia_api.db

```powershell
cd tools/tlb-extractor
uv run python extract.py   # 输出同目录 catia_api.db
# 拷贝到 bin/catia_api.db 以便 vba-ls 加载
```

### 测试

```powershell
npm run test:unit    # tsc + node --test tests/*.test.js
npm run lint         # eslint src --ext ts
```

TS 侧单测大量使用 **注入 executor / `--validate-only`**（catia-run.exe
不接 CATIA）来模拟契约级行为；真机集成用 `tests/smokeCatia.test.js`
和 `scripts/run-vscode-smoke.js`。

---

## 6. 使用方法（使用者视角）

### 6.1 安装

1. 从 [Releases 页](https://github.com/kantoku-code/Cat5Dev/releases) 下载 `cat5dev-x.x.x.vsix`。
2. VSCode 扩展面板 → `...` → "Install from VSIX..."，选中安装。
3. **首次使用前备份 `%APPDATA%\Dassault Systemes\CATSettings`**（罕见情况下会损坏）。

### 6.2 初始化工作区

```powershell
Ctrl+Shift+P → "CATIA: Initialize Project (cat5dev.toml)"
```
生成 `cat5dev.toml` + `.gitignore`。切 UI 语言会同步改写 `language` 与
`ansi_code_page`（ja=932 / en=1252 / zh=936 / 0=系统自动）。

### 6.3 同步前置条件

- CATIA V5 运行中。
- 目标 VBA 工程打开。
- **VBA 编辑器 (`Alt+F11`) 至少打开过一次**（之后可以关掉）。
  原因：C5D_Bridge 通过 VBE 枚举项目，从未打开的 VBE 没有项目列表。

### 6.4 选目标工程

侧栏 CATIA V5 VBA 图标 → ⚙️ → 弹出列表选一个。选中后写入
`cat5dev.toml` 的 `[project] target_project`（无 toml 则只在本次会话生效）。

### 6.5 Pull（CATIA → VSCode）

☁️↓ 按钮。写入 `modules/<name>.bas`（标准模块）/ `.cls`（类）/
`.frm`（窗体，仅代码）。UTF-8 无 BOM + LF。
若 `modules/` 里有 VSCode 内未保存的改动，Pull 中止让你先 save。

### 6.6 Push（VSCode → CATIA）

☁️↑ 按钮。先比对，只推送有变化的模块。流程：

1. VSCode 内未保存改动？→ 警告，Proceed 继续（推磁盘内容）。
2. 模块名校验：VBA 非法 / 长度 >31 / 大小写仅差重复 → 中止。
3. 有模块在 CATIA 独有？→ 对话框选是否删除。
4. **新建 UserForm 不被自动创建**（CATIA API 不能动态建窗体设计器），
   需先在 CATIA 建同名空窗体再 Push。
5. 写入。**写完必须在 CATIA VBA 编辑器 Ctrl+S 才持久化**。

### 6.7 IntelliSense / Lint / 格式化

- 打开 `*.bas` / `*.cls` / `*.frm` 即自动启用 LSP
  （补全、悬停、Ctrl+Click 跳转、参数提示、符号导航）。
- Lint 默认关闭，需在 `cat5dev.toml` 的 `[lint] enabled = true`。
- 格式化默认关闭，在 `[formatter] enabled = true` 后 VSCode "Format Document"
  会走 vbafmt；`format_on_pull = true` 可让 Pull 回来的代码立即格式化。

### 6.8 侧栏模块树

按窗体 / 模块 / 类分组显示文件；重命名 = 改文件名（VBA 约束 31 字符、不能重复）；
删除 = 移到回收站；复制路径。文件有未保存改动时禁止重命名/删除。

### 6.9 锁与恢复

CATIA 侧 MsgBox 未关导致 Push/Pull 卡住 60 秒以上 → 锁保持。
解决：关 CATIA 对话框，再点恢复按钮，按警告提示确认"Release Lock"。
迟到结果（之前那次 exe 现在刚结束）会自动解锁。

---

## 7. 已知限制一览

- VSCode 中**不能调试**（用 CATIA VBA 编辑器）。
- Push 只写 CATIA 内存，必须手动 Ctrl+S 持久化。
- UserForm 仅同步代码，不同步 `.frx` 与控件布局；Push 不能新建 UserForm。
- 文档模块（类型 100 等）不同步。
- 每 Windows 用户同时只允许一个 CATIA 操作（排他锁 + Mutex）。
- CATIA 中不能表示的字符（emoji 等）Push 时会变成 `?`，由 Lint 规则
  VBA010 `non_ansi_character` 预先提醒。

---

## 8. 主要入口文件索引

| 做什么 | 入口 |
|---|---|
| 扩展激活 | `src/extension.ts :: activate()` |
| Pull | `src/catiaSync.ts :: CatiaSync.pull()` |
| Push | `src/catiaSync.ts :: CatiaSync.push()` |
| 执行 catia-run.exe | `src/catiaExecution.ts :: runCatiaRequest()` |
| 排他锁 | `src/syncOperation.ts :: SyncOperationManager` |
| Bridge 正本准备 | `src/bridgeFiles.ts :: BridgeFiles.prepare()` |
| Pull 事务 | `src/pullTransaction.ts :: applyPull()` |
| catia-run.exe 编译 | `scripts/build-bridge.js` |
| C5D_Bridge.catvba 重建 | `scripts/build-bridge-catvba.js` |
| catia-run.exe 进程 | `tools/catia-run/CatiaRun.cs` |
| Bridge 入口 VBA | `resources/bridge/C5D_Bridge_Push.bas` |
| Bridge runtime VBA | `resources/bridge/C5D_Bridge_Runtime.bas` |
| vba-ls 启动 | `tools/vba-ls/main.go` |
| vbafmt 启动 | `tools/vbafmt/main.go` |
