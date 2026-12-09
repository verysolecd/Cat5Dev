import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { readProjectSettings, writeTomlKey, writeTomlProjectKey } from './lintConfig';
import { codePageForLanguage } from './ansiCodePage';

export type Language = 'ja' | 'en' | 'zh';

export function getLanguage(): Language {
    const workspaceFolders = vscode.workspace.workspaceFolders;
    if (workspaceFolders) {
        const tomlPath = path.join(workspaceFolders[0].uri.fsPath, 'cat5dev.toml');
        if (fs.existsSync(tomlPath)) {
            const { language } = readProjectSettings(workspaceFolders[0].uri.fsPath);
            if (language === 'ja' || language === 'en' || language === 'zh') { return language; }
        }
    }

    // Fallback 1: VSCode config setting (explicitly set by the user only; package.json default is ignored)
    const inspected = vscode.workspace.getConfiguration('cat5dev').inspect<string>('language');
    const configLang = inspected?.workspaceFolderValue ?? inspected?.workspaceValue ?? inspected?.globalValue;
    if (configLang === 'ja' || configLang === 'en' || configLang === 'zh') { return configLang; }

    // Fallback 2: VSCode display language
    const envLang = vscode.env.language.toLowerCase();
    if (envLang.startsWith('zh')) { return 'zh'; }

    return 'ja'; // Default fallback
}

export async function setLanguage(lang: Language): Promise<void> {
    const workspaceFolders = vscode.workspace.workspaceFolders;
    if (!workspaceFolders) { return; }

    const tomlPath = path.join(workspaceFolders[0].uri.fsPath, 'cat5dev.toml');
    if (fs.existsSync(tomlPath)) {
        const root = workspaceFolders[0].uri.fsPath;
        writeTomlProjectKey(root, 'language', lang);
        // VBA010 の判定コードページも言語に合わせる（ja = 932 / en = 1252 / zh = 936）
        writeTomlKey(root, 'lint.rules', 'ansi_code_page', String(codePageForLanguage(lang)));
    } else {
        // Fallback to updating VSCode configuration if toml doesn't exist
        await vscode.workspace.getConfiguration('cat5dev').update('language', lang, vscode.ConfigurationTarget.Workspace);
    }
}

export const messages = {
    ja: {
        'sync.busy': '別のCATIA操作が実行中、または前回操作の終了を確認できません。終了後に再実行してください。',
        'sync.pullDeletions': '以下のローカルモジュールはCATIA側に存在しません:\n{0}\n\n削除しますか？「残す」を選ぶと上書き・追加だけ続行します。',
        'sync.localChanged': '未保存の編集、またはPull中のローカル変更を検出したため中止しました。保存して再実行してください。',
        'sync.recoveryFailed': 'Pullの復元が完了しませんでした。退避先: {0}\n未復旧: {1}',
        'sync.partialFailure': 'CATIA操作に失敗がありました。成功: {0}件、失敗: {1}件。詳細はOutputを確認してください。',
        'sync.unconfirmed': 'CATIA操作の完了を確認できません。再操作を防止しています。CATIA側のMsgBox等を閉じた後、再実行時に表示される「ロック解除」で復旧できます。',
        'sync.busyQuarantined': '前回のCATIA操作の完了を確認できず、同期ロックが保留されています。CATIA側のMsgBox等を閉じてから「ロック解除」を押してください。',
        'sync.releaseConfirm': 'CATIA側のダイアログが閉じられ、前回の操作が終わっていることを確認してください。\n\nロックを解除すると、前回の処理が後からCATIAで実行された場合に重複する可能性があります。解除しますか？',
        'sync.lockRecovered': '同期ロックの復旧が完了しました。',
        'sync.lockRecoveryBlocked': '同期ロックを安全に解除できません。実行中の操作が終了しない場合はCATIAを終了し、VSCodeウィンドウを再読み込みしてから復旧コマンドを実行してください。',
        'sync.catiaNotRunning': 'CATIA が起動していません。CATIA を起動してから再実行してください。',
        'sync.bridgeUnavailable': 'Cat5Dev の仲介プロジェクト（C5D_Bridge）を準備できませんでした。詳細は Output を確認してください。解決しない場合は CATIA を再起動してから再実行してください。',
        'sync.vbaEditorClosed': 'CATIA の VBA エディタを一度も開いていないか、VBA プロジェクトが読み込まれていません。VBA エディタ（Alt+F11）を一度開き、対象の VBA プロジェクトが読み込まれていることを確認してから再実行してください。',
        'sync.runnerBusy': '別の CATIA 操作（catia-run.exe）がまだ実行中です。CATIA で MsgBox などが開いていれば閉じ、しばらく待ってから再実行してください。',
        // Sidebar & TreeView
        'sidebar.title': 'CATIA V5 VBA',
        'sidebar.modules': 'Modules',
        'treeview.modules': 'Modules',
        'treeview.classModules': 'Class Modules',
        'treeview.forms': 'Forms',
        'treeview.targetProject': 'Target CATIA VBA Project',

        // Commands
        'command.pull': 'CATIA: Pull VBA Modules',
        'command.push': 'CATIA: Push VBA Modules',
        'command.select': 'CATIA: Select Target Project',
        'command.refresh': 'Refresh Modules',
        'command.switchLanguage': 'CATIA: Switch Language',

        // Error messages
        'error.noWorkspace': 'CATIA VBA同期設定を行うには、ワークスペースフォルダを開いてください。',
        'error.pullFailed': 'プルに失敗しました。詳細 Output を確認してください。',
        'error.pushFailed': 'プッシュに失敗しました。詳細 Output を確認してください。',
        'error.selectFailed': 'CATIAからVBAプロジェクトを取得できませんでした。\n詳細 Output を確認してください。',
        'error.noModulesDir': 'プッシュ対象の modules ディレクトリがワークスペース内に見つかりません。',
        'error.noModuleFiles': 'ワークスペース内にプッシュ対象のVBAファイル (.bas, .cls, .frm) が見つかりませんでした。',
        'error.checkComponentsFailed': '[Check Components Error]',

        // Information messages
        'info.projectNotFound': 'CATIA内にVBAプロジェクトが見つかりませんでした。',
        'info.projectSelected': 'ターゲットVBAプロジェクトを {0} に設定しました。',
        'info.pullSuccess': 'CATIAから {0} 個のモジュールを正常にプルしました。',
        'info.pushSuccess': '{0} 個のモジュールをプッシュしました。{1}{2}',
        'info.pushDeleteOnly': '{0} 個のモジュールをCATIAから削除しました。',
        'info.noChanges': 'すべてのモジュール ({0} 個) は前回のプッシュから変更されていません。プッシュをスキップしました。',
        'info.pullCancelled': 'プルをキャンセルしました。',
        'info.pushCancelled': 'プッシュを中止しました。',

        // Warning messages
        'warning.deleteModules': '以下のモジュールはCATIA側に存在しますが、VSCode側には存在しません:\n{0}\n\nこれらをCATIAから削除して完全に同期しますか？',
        'warning.newUserForms': '以下のUserFormはCATIA側に存在しないため新規作成できません。CATIA側で空の同名UserFormを事前に作成してください。これらのファイルはスキップされます:\n{0}',
        'warning.noMoreFiles': 'プッシュ対象のファイルがなくなったため、処理を終了します。',
        'warning.longModuleNames': '以下のモジュール名は31文字を超えています（VBAエディタの上限）:\n{0}\n\nこのままプッシュを続行しますか？',
        'warning.unsavedModules': '以下のファイルに未保存の変更があります。プッシュはディスクに保存された内容を送信するため、未保存の変更は含まれません:\n{0}\n\nこのままプッシュを続行しますか？',

        // Dialog options
        'dialog.delete': 'はい（削除する）',
        'dialog.keep': 'いいえ（残す）',
        'dialog.continue': '続行',
        'dialog.releaseLock': 'ロック解除',

        // Progress titles
        'progress.pull': 'CATIAからVBAをプルしています ({0})...',
        'progress.push': 'CATIAへVBAをプッシュしています ({0})...',

        // Select project
        'select.placeholder': '同期対象のCATIA VBAプロジェクトを選択してください',

        // Language switch
        'language.title': '言語を選択してください',
        'language.japanese': '日本語',
        'language.english': 'English',
        'language.chinese': '简体中文',

        // File operations
        'file.rename': '名前変更',
        'file.delete': '削除',
        'file.copy': 'パスをコピー',
        'file.deleteConfirm': '{0} を削除しますか？',
        'file.deleteButton': '削除',
        'file.copySuccess': 'パスをコピーしました: {0}',
        'file.noTarget': '対象のモジュールが指定されていません。ツリーから右クリックで実行してください。',
        'file.invalidTarget': 'modules フォルダ内のVBAファイルではありません: {0}',
        'file.invalidName': 'モジュール名として使用できません: {0}',
        'file.exists': '同名のモジュールが既に存在します: {0}',
        'file.dirty': '{0} に未保存の変更があります。保存してから再実行してください。',
        'file.formRenameWarning': 'UserFormの名前を変更するとCATIA側に新規作成できず、Push時に旧フォームの削除確認が表示されます（削除を選ぶとフォームが失われます）。続行しますか？',
        'file.renameFailed': '名前変更に失敗しました ({0}): {1}',
        'file.deleteFailed': '削除に失敗しました ({0}): {1}',

        // Language switch
        'language.description': '(現在の言語)',
        'language.switched': '表示言語を {0} に切り替えました。',

        // Push
        'push.deleteSync': '（削除同期を含む）',

        // Init command
        'init.tomlExists': 'cat5dev.toml は既に存在します。上書きしますか？',
        'init.overwrite': '上書き',
        'init.gitignoreExists': '.gitignore は既に存在します。上書きしますか？',
        'init.success': 'cat5dev.toml を作成しました。',

        // Logs
        'log.vbafmt.binaryNotFound': '[vbafmt] バイナリが見つかりません: {0}',
        'log.vbafmt.buildBinaryPrompt': '[vbafmt] npm run compile:go を実行してバイナリをビルドしてください',
        'log.vbafmt.serverStarted': '[vbafmt] サーバー起動完了 (port: {0})',
        'log.vbafmt.serverStartFailed': '[vbafmt] サーバー起動失敗: {0}',
        'log.vbafmt.serverTimeout': 'サーバー起動タイムアウト',
        'log.vbafmt.processExited': 'プロセスが終了しました (exit {0})',
        'log.vbafmt.maxRestartReached': '[vbafmt] サーバー再起動の上限に達しました。手動で再起動してください。',
        'log.vbafmt.restarting': '[vbafmt] {0}秒後に再起動します... ({1}/{2})',
        'log.vbalint.error': '[vba-lint] エラー: {0}',
        'log.vbalint.requestError': '[vba-lint] リクエストエラー: {0}',
        'lint.nonAnsiCharacter': 'この文字は CATIA の VBA（コードページ {0}）で表せないため、Push すると ? などの別の文字に置き換わります: {1}',
        'log.vbalint.ansiCodePageDetected': '[vba-lint] システムの ANSI コードページ: {0}（VBA010 non_ansi_character の判定に使います）',
        'log.vbalint.ansiCodePageFallback': '[vba-lint] システムの ANSI コードページを検出できなかったため、{0} とみなします（{1}）',
        'log.vbalint.ansiCodePageUnsupported': '[vba-lint] コードページ {0} には対応していないため、VBA010 (non_ansi_character) を無効にします',
        'log.vbafmt.serverNotRunning': '[vbafmt] サーバーが起動していません',
        'log.vbafmt.error': '[vbafmt] エラー: {0}',
        'log.vbafmt.requestError': '[vbafmt] リクエストエラー: {0}',
    },
    en: {
        'sync.busy': 'Another CATIA operation is running, or its completion is unconfirmed. Try again after it finishes.',
        'sync.pullDeletions': 'These local modules do not exist in CATIA:\n{0}\n\nDelete them? Choose Keep to continue with updates and additions only.',
        'sync.localChanged': 'Pull stopped because a module has unsaved edits or local files changed during Pull. Save and try again.',
        'sync.recoveryFailed': 'Pull recovery is incomplete. Backup: {0}\nUnrestored: {1}',
        'sync.partialFailure': 'CATIA operation failed. Succeeded: {0}; failures: {1}. See Output for details.',
        'sync.unconfirmed': 'CATIA completion could not be confirmed. Further operations are blocked. After closing any MsgBox in CATIA, use "Release Lock" shown on the next attempt to recover.',
        'sync.busyQuarantined': 'The previous CATIA operation could not be confirmed, so the synchronization lock is held. Close any MsgBox in CATIA, then click "Release Lock".',
        'sync.releaseConfirm': 'Make sure the dialogs in CATIA are closed and the previous operation has finished.\n\nIf the previous operation runs later in CATIA after the lock is released, it may be applied twice. Release the lock?',
        'sync.lockRecovered': 'The synchronization lock has been recovered.',
        'sync.lockRecoveryBlocked': 'The synchronization lock cannot be safely released. If the operation does not finish, close CATIA, reload this VSCode window, and run recovery again.',
        'sync.catiaNotRunning': 'CATIA is not running. Start CATIA and try again.',
        'sync.bridgeUnavailable': 'Cat5Dev could not prepare its bridge project (C5D_Bridge). Check the Output panel for details. If the problem persists, restart CATIA and try again.',
        'sync.vbaEditorClosed': 'The CATIA VBA editor has never been opened, or no VBA project is loaded. Open the VBA editor (Alt+F11) once, make sure the target VBA project is loaded, then try again.',
        'sync.runnerBusy': 'Another CATIA operation (catia-run.exe) is still running. Close any MsgBox in CATIA, wait a moment, then try again.',
        // Sidebar & TreeView
        'sidebar.title': 'CATIA V5 VBA',
        'sidebar.modules': 'Modules',
        'treeview.modules': 'Modules',
        'treeview.classModules': 'Class Modules',
        'treeview.forms': 'Forms',
        'treeview.targetProject': 'Target CATIA VBA Project',

        // Commands
        'command.pull': 'CATIA: Pull VBA Modules',
        'command.push': 'CATIA: Push VBA Modules',
        'command.select': 'CATIA: Select Target Project',
        'command.refresh': 'Refresh Modules',
        'command.switchLanguage': 'CATIA: Switch Language',

        // Error messages
        'error.noWorkspace': 'Open a workspace folder to configure CATIA VBA sync.',
        'error.pullFailed': 'Pull failed. Check the Output panel for details.',
        'error.pushFailed': 'Push failed. Check the Output panel for details.',
        'error.selectFailed': 'Failed to retrieve VBA projects from CATIA.\nCheck the Output panel for details.',
        'error.noModulesDir': 'The modules directory not found in workspace.',
        'error.noModuleFiles': 'No VBA files (.bas, .cls, .frm) found in workspace.',
        'error.checkComponentsFailed': '[Check Components Error]',

        // Information messages
        'info.projectNotFound': 'No VBA projects found in CATIA.',
        'info.projectSelected': 'Target VBA project set to {0}.',
        'info.pullSuccess': 'Successfully pulled {0} modules from CATIA.',
        'info.pushSuccess': 'Pushed {0} modules.{1}{2}',
        'info.pushDeleteOnly': 'Deleted {0} modules from CATIA.',
        'info.noChanges': 'All modules ({0}) are unchanged since the last push. Skipped.',
        'info.pullCancelled': 'Pull cancelled.',
        'info.pushCancelled': 'Push cancelled.',

        // Warning messages
        'warning.deleteModules': 'The following modules exist in CATIA but not in VSCode:\n{0}\n\nDelete them from CATIA to fully sync?',
        'warning.newUserForms': 'The following UserForms do not exist in CATIA and cannot be created. Create empty UserForms with these names in CATIA first. These files will be skipped:\n{0}',
        'warning.noMoreFiles': 'No more files to push. Finishing.',
        'warning.longModuleNames': 'The following module names exceed 31 characters (VBA editor limit):\n{0}\n\nProceed with push anyway?',
        'warning.unsavedModules': 'The following files have unsaved changes. Push sends the content saved on disk, so unsaved edits will not be included:\n{0}\n\nProceed with push anyway?',

        // Dialog options
        'dialog.delete': 'Yes (Delete)',
        'dialog.keep': 'No (Keep)',
        'dialog.continue': 'Proceed',
        'dialog.releaseLock': 'Release Lock',

        // Progress titles
        'progress.pull': 'Pulling VBA from CATIA ({0})...',
        'progress.push': 'Pushing VBA to CATIA ({0})...',

        // Select project
        'select.placeholder': 'Select a CATIA VBA project to sync',

        // Language switch
        'language.title': 'Select a language',
        'language.japanese': '日本語',
        'language.english': 'English',
        'language.chinese': '简体中文',

        // File operations
        'file.rename': 'Rename',
        'file.delete': 'Delete',
        'file.copy': 'Copy Path',
        'file.deleteConfirm': 'Delete {0}?',
        'file.deleteButton': 'Delete',
        'file.copySuccess': 'Path copied: {0}',
        'file.noTarget': 'No target module was specified. Run this command from the tree context menu.',
        'file.invalidTarget': 'Not a VBA file in the modules folder: {0}',
        'file.invalidName': 'Cannot be used as a module name: {0}',
        'file.exists': 'A module with the same name already exists: {0}',
        'file.dirty': '{0} has unsaved changes. Save it and try again.',
        'file.formRenameWarning': 'A renamed UserForm cannot be created in CATIA, and Push will ask to delete the old form (choosing Delete loses the form). Continue?',
        'file.renameFailed': 'Rename failed ({0}): {1}',
        'file.deleteFailed': 'Delete failed ({0}): {1}',

        // Language switch
        'language.description': '(Current language)',
        'language.switched': 'Display language switched to {0}.',

        // Push
        'push.deleteSync': ' (includes deletion sync)',

        // Init command
        'init.tomlExists': 'cat5dev.toml already exists. Overwrite?',
        'init.overwrite': 'Overwrite',
        'init.gitignoreExists': '.gitignore already exists. Overwrite?',
        'init.success': 'cat5dev.toml has been created.',

        // Logs
        'log.vbafmt.binaryNotFound': '[vbafmt] Binary not found: {0}',
        'log.vbafmt.buildBinaryPrompt': '[vbafmt] Please run "npm run compile:go" to build the binary',
        'log.vbafmt.serverStarted': '[vbafmt] Server started (port: {0})',
        'log.vbafmt.serverStartFailed': '[vbafmt] Failed to start server: {0}',
        'log.vbafmt.serverTimeout': 'Server start timeout',
        'log.vbafmt.processExited': 'Process exited (exit {0})',
        'log.vbafmt.maxRestartReached': '[vbafmt] Reached maximum server restart count. Please restart manually.',
        'log.vbafmt.restarting': '[vbafmt] Restarting in {0} seconds... ({1}/{2})',
        'log.vbalint.error': '[vba-lint] Error: {0}',
        'log.vbalint.requestError': '[vba-lint] Request error: {0}',
        'lint.nonAnsiCharacter': 'CATIA VBA (code page {0}) cannot represent this character, so Push replaces it with ? or another character: {1}',
        'log.vbalint.ansiCodePageDetected': '[vba-lint] System ANSI code page: {0} (used by VBA010 non_ansi_character)',
        'log.vbalint.ansiCodePageFallback': '[vba-lint] Could not detect the system ANSI code page; assuming {0} ({1})',
        'log.vbalint.ansiCodePageUnsupported': '[vba-lint] Code page {0} is not supported; VBA010 (non_ansi_character) is disabled',
        'log.vbafmt.serverNotRunning': '[vbafmt] Server is not running',
        'log.vbafmt.error': '[vbafmt] Error: {0}',
        'log.vbafmt.requestError': '[vbafmt] Request error: {0}',
    },
    zh: {
        'sync.busy': '另一个CATIA操作正在运行，或无法确认其已结束。请在操作结束后重试。',
        'sync.pullDeletions': '以下本地模块在CATIA中不存在:\n{0}\n\n是否删除？选择保留将仅继续更新和添加。',
        'sync.localChanged': '检测到未保存的编辑或Pull期间的本地更改，已停止Pull。请保存后重试。',
        'sync.recoveryFailed': 'Pull恢复未完成。备份: {0}\n未恢复: {1}',
        'sync.partialFailure': 'CATIA操作失败。成功: {0}；失败: {1}。详情请查看输出面板。',
        'sync.unconfirmed': '无法确认CATIA操作已完成。已阻止后续操作。关闭CATIA中的MsgBox等后，可通过再次执行时显示的“解除锁定”恢复。',
        'sync.busyQuarantined': '无法确认上一次CATIA操作已完成，同步锁处于保留状态。请关闭CATIA中的MsgBox等，然后点击“解除锁定”。',
        'sync.releaseConfirm': '请确认CATIA中的对话框已关闭，且上一次操作已结束。\n\n解除锁定后，如果上一次操作稍后在CATIA中执行，可能会重复应用。是否解除锁定？',
        'sync.lockRecovered': '同步锁已恢复。',
        'sync.lockRecoveryBlocked': '无法安全释放同步锁。如果操作无法结束，请关闭CATIA，重新加载VSCode窗口，然后再次运行恢复命令。',
        'sync.catiaNotRunning': 'CATIA 未启动。请启动 CATIA 后重试。',
        'sync.bridgeUnavailable': 'Cat5Dev 无法准备中介项目（C5D_Bridge）。详情请检查输出面板。如果问题仍然存在，请重新启动 CATIA 后重试。',
        'sync.vbaEditorClosed': '从未打开过 CATIA 的 VBA 编辑器，或未加载 VBA 项目。请先打开一次 VBA 编辑器（Alt+F11），确认目标 VBA 项目已加载，然后重试。',
        'sync.runnerBusy': '另一个 CATIA 操作（catia-run.exe）仍在运行。如果 CATIA 中打开了 MsgBox 等，请将其关闭，稍等片刻后重试。',
        // Sidebar & TreeView
        'sidebar.title': 'CATIA V5 VBA',
        'sidebar.modules': 'Modules',
        'treeview.modules': 'Modules',
        'treeview.classModules': 'Class Modules',
        'treeview.forms': 'Forms',
        'treeview.targetProject': 'Target CATIA VBA Project',

        // Commands
        'command.pull': 'CATIA: Pull VBA Modules',
        'command.push': 'CATIA: Push VBA Modules',
        'command.select': 'CATIA: Select Target Project',
        'command.refresh': 'Refresh Modules',
        'command.switchLanguage': 'CATIA: Switch Language',

        // Error messages
        'error.noWorkspace': '请打开一个工作区文件夹以配置 CATIA VBA 同步。',
        'error.pullFailed': 'Pull 失败。详情请检查输出面板。',
        'error.pushFailed': 'Push 失败。详情请检查输出面板。',
        'error.selectFailed': '无法从 CATIA 获取 VBA 项目。\n详情请检查输出面板。',
        'error.noModulesDir': '工作区中未找到 modules 目录。',
        'error.noModuleFiles': '工作区中未找到可推送的 VBA 文件 (.bas, .cls, .frm)。',
        'error.checkComponentsFailed': '[检查组件错误]',

        // Information messages
        'info.projectNotFound': '在 CATIA 中未找到 VBA 项目。',
        'info.projectSelected': '已将目标 VBA 项目设置为 {0}。',
        'info.pullSuccess': '成功从 CATIA Pull 了 {0} 个 Modules。',
        'info.pushSuccess': '已 Push {0} 个 Modules。{1}{2}',
        'info.pushDeleteOnly': '已从 CATIA 删除 {0} 个 Modules。',
        'info.noChanges': '自上次 Push 以来，所有 Modules ({0} 个) 均未更改。已跳过 Push。',
        'info.pullCancelled': 'Pull 已取消。',
        'info.pushCancelled': 'Push 已取消。',

        // Warning messages
        'warning.deleteModules': '以下 Modules 存在于 CATIA 中，但不存在于 VSCode 中:\n{0}\n\n是否从 CATIA 中删除它们以实现完全同步？',
        'warning.newUserForms': '以下 Forms 在 CATIA 中不存在，无法新建。请先在 CATIA 中创建同名的空 Forms。这些文件将被跳过:\n{0}',
        'warning.noMoreFiles': '没有更多可 Push 的文件。处理结束。',
        'warning.longModuleNames': '以下 Module 名称超过了 31 个字符（VBA 编辑器的限制）:\n{0}\n\n是否仍要继续 Push？',
        'warning.unsavedModules': '以下文件有未保存的更改。Push 发送的是磁盘上已保存的内容，未保存的更改不会被包含:\n{0}\n\n是否仍要继续 Push？',

        // Dialog options
        'dialog.delete': '是 (删除)',
        'dialog.keep': '否 (保留)',
        'dialog.continue': '继续',
        'dialog.releaseLock': '解除锁定',

        // Progress titles
        'progress.pull': '正在从 CATIA Pull VBA ({0})...',
        'progress.push': '正在向 CATIA Push VBA ({0})...',

        // Select project
        'select.placeholder': '选择要同步的 CATIA VBA Target Project',

        // Language switch
        'language.title': '请选择语言',
        'language.japanese': '日本語',
        'language.english': 'English',
        'language.chinese': '简体中文',

        // File operations
        'file.rename': '重命名',
        'file.delete': '删除',
        'file.copy': '复制路径',
        'file.deleteConfirm': '确定要删除 {0} 吗？',
        'file.deleteButton': '删除',
        'file.copySuccess': '已复制路径: {0}',
        'file.noTarget': '未指定目标模块。请在树视图中右键执行。',
        'file.invalidTarget': '不是 modules 文件夹中的 VBA 文件: {0}',
        'file.invalidName': '不能用作模块名称: {0}',
        'file.exists': '已存在同名模块: {0}',
        'file.dirty': '{0} 有未保存的更改。请保存后重试。',
        'file.formRenameWarning': '重命名 UserForm 后无法在 CATIA 中新建，Push 时会显示删除旧窗体的确认（选择删除将丢失该窗体）。是否继续？',
        'file.renameFailed': '重命名失败 ({0}): {1}',
        'file.deleteFailed': '删除失败 ({0}): {1}',

        // Language switch
        'language.description': '(当前语言)',
        'language.switched': '显示语言已切换为 {0}。',

        // Push
        'push.deleteSync': '（包含删除同步）',

        // Init command
        'init.tomlExists': 'cat5dev.toml 已存在。是否覆盖？',
        'init.overwrite': '覆盖',
        'init.gitignoreExists': '.gitignore 已存在。是否覆盖？',
        'init.success': '已创建 cat5dev.toml。',

        // Logs
        'log.vbafmt.binaryNotFound': '[vbafmt] 未找到二进制文件: {0}',
        'log.vbafmt.buildBinaryPrompt': '[vbafmt] 请运行 "npm run compile:go" 以构建二进制文件',
        'log.vbafmt.serverStarted': '[vbafmt] 服务启动完成 (port: {0})',
        'log.vbafmt.serverStartFailed': '[vbafmt] 服务启动失败: {0}',
        'log.vbafmt.serverTimeout': '服务启动超时',
        'log.vbafmt.processExited': '进程已退出 (exit {0})',
        'log.vbafmt.maxRestartReached': '[vbafmt] 已达到服务重启上限。请手动重启。',
        'log.vbafmt.restarting': '[vbafmt] 将在 {0} 秒后重启... ({1}/{2})',
        'log.vbalint.error': '[vba-lint] 错误: {0}',
        'log.vbalint.requestError': '[vba-lint] 请求错误: {0}',
        'lint.nonAnsiCharacter': 'CATIA 的 VBA（代码页 {0}）无法表示此字符，Push 后会被替换为 ? 等其他字符: {1}',
        'log.vbalint.ansiCodePageDetected': '[vba-lint] 系统的 ANSI 代码页: {0}（用于 VBA010 non_ansi_character 的判断）',
        'log.vbalint.ansiCodePageFallback': '[vba-lint] 无法检测系统的 ANSI 代码页，按 {0} 处理（{1}）',
        'log.vbalint.ansiCodePageUnsupported': '[vba-lint] 不支持代码页 {0}，已禁用 VBA010 (non_ansi_character)',
        'log.vbafmt.serverNotRunning': '[vbafmt] 服务未运行',
        'log.vbafmt.error': '[vbafmt] 错误: {0}',
        'log.vbafmt.requestError': '[vbafmt] 请求错误: {0}',
    }
};

export function t(key: keyof typeof messages.ja, ...args: string[]): string {
    const lang = getLanguage();
    let text = (messages[lang] as any)[key] || messages.ja[key];

    // Simple string interpolation
    args.forEach((arg, index) => {
        text = text.replace(`{${index}}`, arg);
    });

    return text;
}
