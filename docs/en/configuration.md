# Configuration Reference

[← Back to README](../../README.md)

Cat5Dev is configured mainly through `cat5dev.toml` at the workspace root.

- [Creating cat5dev.toml](#creating-cat5devtoml)
- [All cat5dev.toml settings](#all-cat5devtoml-settings)
- [Display language](#display-language)
- [VSCode settings and environment variables](#vscode-settings-and-environment-variables)
- [Files and folders that are created](#files-and-folders-that-are-created)

---

## Creating cat5dev.toml

Run **`CATIA: Initialize Project (cat5dev.toml)`** from the Command Palette (`Ctrl+Shift+P`) to create the following files and open them in the editor.

| File | Contents |
|------|----------|
| `cat5dev.toml` | A settings file with every setting at its default value (Lint and the formatter disabled) |
| `.gitignore` | Git ignore rules (below) |

- If `cat5dev.toml` already exists, you are asked whether to overwrite it. The `target_project` value is kept even if you overwrite.
- If `.gitignore` already exists, you are asked separately whether to overwrite it. `cat5dev.toml` is created even if you choose not to overwrite `.gitignore`.
- `cat5dev.toml` is never created automatically. **Saving the target project requires `cat5dev.toml`**, so run this command first.

<details>
<summary>Contents of the generated <code>.gitignore</code></summary>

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

`cat5dev.toml` is excluded from Git because it changes every time you edit a setting. If it is already committed, adding it to `.gitignore` has no effect; run `git rm --cached cat5dev.toml` and commit that change.
</details>

---

## All cat5dev.toml settings

Changes to `cat5dev.toml` take effect as soon as you save the file.

```toml
# Cat5Dev configuration file

[project]
target_project = ""          # Target CATIA VBA project name (set with the ⚙️ button)
language = "ja"              # Display language: ja / en / zh
modules_dir = "modules"      # Local module folder name (relative to workspace root; no ".." allowed; see below)

[lint]
enabled = false              # true to enable Lint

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
ansi_code_page = 932         # code page used by VBA010 (rewritten when you switch the language; 0 = detect automatically)

[formatter]
enabled = false              # true to enable the formatter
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
breadcrumbs_sort = "name"    # Breadcrumbs sort order: position / name / type
```

### [project]
| Key | Default | Description |
|-----|---------|-------------|
| `target_project` | `""` | Name of the CATIA VBA project to sync. Written when you select it with the ⚙️ button |
| `language` | `"ja"` | Display language (`ja` / `en` / `zh`). Written when you switch with the 🌐 button |
| `modules_dir` | `"modules"` | **Local folder used for Pull / Push**. See [Module folder `modules_dir`](#module-folder-modules_dir) below |

> [!NOTE]
> `encoding` of earlier versions (the encoding used when exchanging code with CATIA) is no longer used. Pull / Push carry the text as Unicode. If an old `cat5dev.toml` still has it, it is ignored (see [Character encoding](sync.md#character-encoding)).

### Module folder `modules_dir`

By default Cat5Dev puts Pulled `.bas / .cls / .frm` files under `modules/` at the workspace root, and Push scans the same folder. Set `modules_dir` to use a different folder name.

```toml
[project]
modules_dir = "modules"       # default
modules_dir = "vba"           # → vba/
modules_dir = "macros"        # → macros/
modules_dir = "src/vba"       # sub-folders are supported
```

- **Format**: a **relative path** from the workspace root (use `/` as separator). Absolute paths are also accepted.
- **Forbidden**: values containing `..` (prevents walking out of the workspace, e.g. `modules_dir = "../../C:\"`). Invalid values fall back to the default `"modules"`.
- **File extensions are fixed**: Pulled files keep their original `.bas / .cls / .frm` extensions (same as CATIA VBA editor File → Export). No extra suffix like `_utf` is added.
- **No restart needed**: save `cat5dev.toml` and the next Pull / Push picks up the new folder immediately. The module tree in the VSCode side bar refreshes automatically.
- **You can write it by hand**: the initialization command is optional. Create `cat5dev.toml` manually at the workspace root — **this is the minimal valid config**:

  ```toml
  [project]
  modules_dir = "vba"
  ```

  All other keys (`target_project`, `language`, `[lint]`, …) fall back to defaults when omitted. `target_project` is required before the first Pull (pick it automatically from CATIA with the ⚙️ button), but changing only the folder name does not affect that.

- **Ways to configure (by priority, highest first)**:
  1. `modules_dir` in `cat5dev.toml` (recommended, project-level; safe to commit to Git)
  2. Planned for a future version: VSCode settings (`cat5dev.modulesDir`)
  3. Default `"modules"`

### [lint] / [lint.rules]
See [Lint and Formatter](lint-format.md#vba-lint).

`ansi_code_page` is the code page used only by VBA010, which warns about characters that Push replaces with `?` (see [VBA010](lint-format.md#vba010-characters-that-catia-vba-cannot-represent)). It is a different setting from the former `encoding` in `[project]` above and does not change how Push / Pull work.

When you switch the display language with the 🌐 button, `ansi_code_page` is rewritten together with `language` to the value for that language (`ja` = 932 / `en` = 1252 / `zh` = 936; see [Display language](#display-language)).

### [formatter]
See [Lint and Formatter](lint-format.md#vba-formatter).

### [editor]
| Key | Default | Description |
|-----|---------|-------------|
| `breadcrumbs_sort` | (no change if the key is absent) | Sort order of the breadcrumbs and Outline. `position` (source order) / `name` (by name) / `type` (by kind). Written to `breadcrumbs.symbolSortOrder` in the workspace settings `.vscode/settings.json` |

### Syntax notes
- Everything from `#` to the end of the line is treated as a comment. **A value in `"…"` cannot contain `#`.**
- `true` / `false` can be written in lowercase or uppercase.

---

## Display language

Notifications and dialog messages can be shown in Japanese, English, or Chinese (Simplified). Switch with the 🌐 button at the top of the panel (`CATIA: Switch Language`).

- After switching, messages appear in the new language immediately (no reload needed).
- If `cat5dev.toml` exists, `ansi_code_page` in `[lint.rules]` (the code page used by VBA010) is also rewritten: Japanese = 932 / English = 1252 / Chinese = 936. A value you wrote by hand, or `0` (detect automatically), is overwritten too, so set it again after switching if you need a different value. The English value 1252 has not yet been confirmed on an English CATIA installation.
- Tree labels (Modules, etc.), command names, and Lint messages (except VBA010) are not translated.

The language is determined in this order:

1. `language` in `cat5dev.toml`
2. The VSCode setting `cat5dev.language` (only if you set it yourself)
3. `zh` if the VSCode display language is Chinese
4. Otherwise `ja`

The language selected with the 🌐 button is saved to `cat5dev.toml` if it exists, or otherwise to `.vscode/settings.json` (`cat5dev.language`) in the workspace.

---

## VSCode settings and environment variables

### VSCode settings
| Setting | Default | Description |
|---------|---------|-------------|
| `cat5dev.language` | — | Display language. `language` in `cat5dev.toml` takes precedence |

> [!NOTE]
> Formatter settings go in the `[formatter]` section of `cat5dev.toml`. For compatibility, the old VSCode setting `cat5dev.formatter.formatOnPull` is still read, but only when `format_on_pull` is not written in `cat5dev.toml`.

### Environment variables (advanced)
| Variable | Description |
|----------|-------------|
| `CAT5DEV_TLB_DB` | Path to the CATIA API type information database. Set it to use a database with descriptions (see [IntelliSense](intellisense.md#catia-api-type-information)) |
| `CAT5DEV_VBA_LS` | Path to the language server `vba-ls.exe`. For development |

Restart VSCode after changing environment variables.

---

## Files and folders that are created

### In the workspace
```
<workspace>/
├── cat5dev.toml               Settings file (created by Initialize Project)
├── .gitignore                 Created by Initialize Project
├── .vscode/settings.json      Stores breadcrumbs_sort, and the display language when there is no cat5dev.toml
├── modules/
│   ├── Module1.bas        Standard module
│   ├── Class1.cls         Class module
│   └── UserForm1.frm      UserForm (code only)
└── .cat5dev-pull-XXXXXX/      Temporary folder created only during Pull (remains only if Pull failed and could not restore)
```

- The `` suffix in the extensions distinguishes these files from files that CATIA exports in Shift-JIS and similar encodings. The content is UTF-8.
- If `.cat5dev-pull-XXXXXX/` remains, do not delete it until you have restored your files from the `backup/` folder inside it (see [Sync](sync.md#safety-net-on-failure)).

### Outside the workspace
| Location | Contents |
|----------|----------|
| `%LOCALAPPDATA%\Cat5Dev\operation-lock\` | Sync lock information (see [Sync lock](sync.md#preventing-concurrent-operations-and-the-sync-lock)) |
| `%LOCALAPPDATA%\Cat5Dev\bridge\` | Files of `C5D_Bridge`, the helper project loaded into CATIA temporarily (a read-only copy of the bundled file and a hard link made for each operation). The per-operation files are deleted automatically at the next operation after CATIA exits. You may delete them yourself while CATIA is not running (see [Files in the `bridge` folder](sync.md#files-in-the-bridge-folder)) |
| `%TEMP%\cat5dev-…\` | Temporary files used to exchange data with CATIA. Normally deleted when the operation ends |
