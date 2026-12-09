# 設定リファレンス

[← README に戻る](README.ja.md)

Cat5Dev の設定は、主にワークスペースのルートに置く `cat5dev.toml` に書きます。

- [cat5dev.toml の作成](#cat5devtoml-の作成)
- [cat5dev.toml の全項目](#cat5devtoml-の全項目)
- [表示言語](#表示言語)
- [VSCode の設定と環境変数](#vscode-の設定と環境変数)
- [作成されるファイルとフォルダ](#作成されるファイルとフォルダ)

---

## cat5dev.toml の作成

コマンドパレット（`Ctrl+Shift+P`）から **`CATIA: Initialize Project (cat5dev.toml)`** を実行すると、次のファイルを作成してエディタで開きます。

| ファイル | 内容 |
|----------|------|
| `cat5dev.toml` | 全項目を既定値で書いた設定ファイル（Lint とフォーマッタは無効の状態） |
| `.gitignore` | Git 用の除外設定（下記） |

- `cat5dev.toml` がすでにある場合は、上書きするか確認します。上書きしても `target_project` の値は引き継ぎます。
- `.gitignore` がすでにある場合は、別途上書きするか確認します。「上書きしない」を選んでも `cat5dev.toml` は作成されます。
- `cat5dev.toml` が自動で作られることはありません。**対象プロジェクトの保存には `cat5dev.toml` が必要**なので、最初に実行してください。

<details>
<summary>作成される <code>.gitignore</code> の内容</summary>

```gitignore
Thumbs.db
.vscode/
*.log
logs/
.cache/
tmp/
temp/
*.zip
*.tar
*.gz
*.tmp
*.bak
.claude/
cat5dev.toml
```

`cat5dev.toml` は設定を変えるたびに差分が出るので、Git の管理から外しています。すでにコミット済みのリポジトリでは `.gitignore` に書いても効かないため、`git rm --cached cat5dev.toml` を実行してから、その変更をコミットしてください。
</details>

---

## cat5dev.toml の全項目

`cat5dev.toml` の変更は保存するとすぐに反映されます。

```toml
# Cat5Dev 設定ファイル

[project]
target_project = ""          # 対象の CATIA VBA プロジェクト名（⚙️ ボタンで設定）
language = "ja"              # 表示言語 ja / en / zh
modules_dir = "modules"      # モジュールのローカルフォルダ名（ワークスペース相対。.. は禁止。詳細は下記）

[lint]
enabled = false              # true で Lint を有効にする

[lint.rules]
option_explicit = true
on_error_resume_next = false
goto = false
max_line_length = 100
unused_variables = true
max_nesting_depth = 5
max_function_lines = 300
unmatched_parens = true
unmatched_blocks = true
non_ansi_character = true
ansi_code_page = 932         # VBA010 の判定に使うコードページ（言語の切り替えで書き換わる。0 = 自動検出）

[formatter]
enabled = false              # true でフォーマッタを有効にする
indent_size = 4
capitalize_keywords = true
fix_indentation = true
trim_trailing_space = true
ensure_continuation_space = true
indent_continuation_lines = true
max_blank_lines = 2
normalize_operator_spacing = false
normalize_comma_spacing = false
normalize_comment_space = false
expand_type_suffixes = false
format_on_save = false
format_on_pull = false

[editor]
breadcrumbs_sort = "name"    # パンくずリストの並び順 position / name / type
```

### [project]
| キー | 既定値 | 説明 |
|------|--------|------|
| `target_project` | `""` | 同期する CATIA の VBA プロジェクト名。⚙️ ボタンで選ぶと書き込まれます |
| `language` | `"ja"` | 表示言語（`ja` / `en` / `zh`）。🌐 ボタンで切り替えると書き込まれます |
| `modules_dir` | `"modules"` | **Pull / Push に使うローカルフォルダ名**。詳細は下記 [モジュールフォルダ modules_dir](#モジュールフォルダ-modules_dir) |

> [!NOTE]
> 以前の版の `encoding`（CATIA とやり取りするときの文字コード）は使われなくなりました。Pull / Push は本文を Unicode のまま運びます。古い `cat5dev.toml` に残っていても無視されます（[文字コード](sync.md#文字コードエンコーディング) を参照）。

### モジュールフォルダ `modules_dir`

Cat5Dev は既定で Pull した `.bas / .cls / .frm` ファイルをワークスペースルート下の `modules/` に置き、Push でも同フォルダを走査します。`modules_dir` を設定すると別名に変えられます。

```toml
[project]
modules_dir = "modules"       # 既定
modules_dir = "vba"           # "vba/" に変更
modules_dir = "macros"        # "macros/" に変更
modules_dir = "src/vba"       # サブフォルダ対応
```

- **形式**: ワークスペースルートからの**相対パス**（`/` 区切り）。絶対パスも可。
- **禁止**: パスに `..` を含む値（`modules_dir = "../../C:\"` のようなフォルダ外への脱出を防ぐ）。不正な値は既定の `"modules"` にフォールバックします。
- **ファイル拡張子は固定**: Pull したものは元の `.bas / .cls / .frm` のまま（CATIA VBA エディタのエクスポート形式に同じ）。`_utf` などの追加サフィックスは付きません。
- **再起動不要**: `cat5dev.toml` を保存すると次の Pull / Push から即反映。VSCode サイドバーのモジュールツリーも自動で新フォルダ名に刷新されます。
- **手書きでも OK**: 「初期化」コマンドは必須ではありません。ワークスペースルートに `cat5dev.toml` を手動で作り、**最小限ならこの 2 行だけで有効です**:

  ```toml
  [project]
  modules_dir = "vba"
  ```

  他のキー（`target_project`、`language`、`[lint]` 等）は未記入でも既定値で動きます。`target_project` は初回 Pull 前に必要（⚙️ ボタンで CATIA から自動取得も可）ですが、フォルダ名だけ変えるなら影響ありません。

- **設定方式（優先度順）**:
  1. `cat5dev.toml` の `modules_dir` キー（推奨。プロジェクトごとに固定。Git に含めて OK）
  2. 今後対応予定：VSCode settings（`cat5dev.modulesDir`）
  3. 既定値 `"modules"`

### [lint] / [lint.rules]
[Lint とフォーマッタ](lint-format.md#vba-lint) を参照してください。

`ansi_code_page` は、Push で `?` に置き換わる文字を警告する VBA010 の判定だけに使うコードページです（[VBA010](lint-format.md#vba010-catia-の-vba-で表せない文字) を参照）。上の `[project]` の旧 `encoding` とは別の設定で、Push / Pull の動作には影響しません。

🌐 ボタンで表示言語を切り替えると、`language` と一緒に `ansi_code_page` も言語の値（`ja` = 932 / `en` = 1252 / `zh` = 936）に書き換わります（[表示言語](#表示言語) を参照）。

### [formatter]
[Lint とフォーマッタ](lint-format.md#vba-フォーマッタ) を参照してください。

### [editor]
| キー | 既定値 | 説明 |
|------|--------|------|
| `breadcrumbs_sort` | （キーが無ければ変更しない） | パンくずリスト・アウトラインの並び順。`position`（記述順）/ `name`（名前順）/ `type`（種類順）。ワークスペース設定 `.vscode/settings.json` の `breadcrumbs.symbolSortOrder` に書き込まれます |

### 書き方の注意
- `#` から行末まではコメントとして扱います。**値の `"…"` の中に `#` を含めることはできません。**
- `true` / `false` は小文字・大文字どちらでも構いません。

---

## 表示言語

通知やダイアログのメッセージを日本語・英語・中国語（簡体字）で表示できます。パネル上部の 🌐 ボタン（`CATIA: Switch Language`）で切り替えます。

- 切り替えるとメッセージはすぐに新しい言語になります（再読み込みは不要です）。
- `cat5dev.toml` がある場合は、`[lint.rules]` の `ansi_code_page`（VBA010 の判定に使うコードページ）も、日本語 = 932 / 英語 = 1252 / 中国語 = 936 に書き換わります。手で書いた値や `0`（自動検出）も上書きされるので、別の値を使う場合は切り替えた後に書き直してください。英語の 1252 は、英語版 CATIA の実機ではまだ確かめていません。
- ツリーの表示名（Modules など）、コマンド名、Lint のメッセージ（VBA010 を除く）は翻訳されません。

言語は次の順に決まります。

1. `cat5dev.toml` の `language`
2. VSCode の設定 `cat5dev.language`（自分で設定した場合のみ）
3. VSCode の表示言語が中国語なら `zh`
4. それ以外は `ja`

🌐 ボタンで選んだ言語は、`cat5dev.toml` があればそこに、無ければワークスペースの `.vscode/settings.json`（`cat5dev.language`）に保存されます。

---

## VSCode の設定と環境変数

### VSCode の設定
| 設定 | 既定値 | 説明 |
|------|--------|------|
| `cat5dev.language` | — | 表示言語。`cat5dev.toml` の `language` が優先されます |

> [!NOTE]
> フォーマッタの設定は `cat5dev.toml` の `[formatter]` に書きます。以前の VSCode の設定 `cat5dev.formatter.formatOnPull` は、`cat5dev.toml` に `format_on_pull` が無い場合に限り、互換のため引き続き読み込まれます。

### 環境変数（上級者向け）
| 環境変数 | 説明 |
|----------|------|
| `CAT5DEV_TLB_DB` | CATIA API の型情報データベースのパス。説明文付きのデータベースを使う場合に設定します（[IntelliSense](intellisense.md#catia-api-の型情報) を参照） |
| `CAT5DEV_VBA_LS` | 言語サーバー `vba-ls.exe` のパス。開発用です |

環境変数を変えた後は VSCode を再起動してください。

---

## 作成されるファイルとフォルダ

### ワークスペース内
```
<ワークスペース>/
├── cat5dev.toml               設定ファイル（Initialize Project で作成）
├── .gitignore                 Initialize Project で作成
├── .vscode/settings.json      breadcrumbs_sort や、cat5dev.toml が無いときの表示言語を保存
├── modules/
│   ├── Module1.bas        標準モジュール
│   ├── Class1.cls         クラスモジュール
│   └── UserForm1.frm      ユーザーフォーム（コードのみ）
└── .cat5dev-pull-XXXXXX/      Pull 中だけ作られる一時フォルダ（失敗して復元できなかった場合のみ残る）
```

- `` の付いた拡張子は、CATIA が Shift-JIS などで書き出すファイルと区別するためのものです。中身は UTF-8 です。
- `.cat5dev-pull-XXXXXX/` が残っている場合は、中の `backup/` からファイルを復元するまで削除しないでください（[同期](sync.md#失敗したときの安全策) を参照）。

### ワークスペースの外
| 場所 | 内容 |
|------|------|
| `%LOCALAPPDATA%\Cat5Dev\operation-lock\` | 同期ロックの情報（[同期ロック](sync.md#同時実行の防止と同期ロック) を参照） |
| `%LOCALAPPDATA%\Cat5Dev\bridge\` | CATIA に一時的に読み込む仲介プロジェクト `C5D_Bridge` のファイル（同梱ファイルの読み取り専用コピーと、処理ごとに作るハードリンク）。処理ごとのファイルは、CATIA の終了後、次の処理のときに自動で削除されます。CATIA を終了していれば手動で削除してもかまいません（[`bridge` フォルダのファイル](sync.md#bridge-フォルダのファイル) を参照） |
| `%TEMP%\cat5dev-…\` | CATIA とのやり取りに使う一時ファイル。通常は処理の終了時に削除されます |
