const { test } = require('node:test');
const assert = require('node:assert/strict');
const { injectPullHeader, stripVbaHeader, normalizeModuleText } = require('../out/catiaTypes');

// === injectPullHeader: Pull 侧加头部 ===
test('injectPullHeader: 头部一行包含 Cat5Dev 标记、模块名、类型', () => {
    const out = injectPullHeader("x = 1\n", "OTH_unfoldme", 1, 'T');
    const [head, ...rest] = out.split('\n');
    assert.match(head, /^' Cat5Dev: module=OTH_unfoldme type=standard.*Cat5Dev Pull @ T$/);
    assert.equal(rest.join('\n'), 'x = 1\n');
});

test('injectPullHeader: 空模块只写头部一行', () => {
    const out = injectPullHeader("", "EmptyCls", 2);
    const lines = out.split('\n');
    assert.equal(lines.length, 1);
    assert.match(lines[0], /module=EmptyCls type=class/);
});

// === stripVbaHeader: Push 侧 strip ===
test('stripVbaHeader: Cat5Dev marker + Attribute + Option Explicit → 全部 strip，干净代码保留', () => {
    const src = [
        "' Cat5Dev: module=OTH_unfoldme type=standard (.bas)  <- Cat5Dev Pull @ T",
        "Attribute VB_Name = \"OTH_unfoldme\"",
        "Option Explicit",
        "",
        "Public Sub Main()",
        "    Debug.Print \"hi\"",
        "End Sub",
    ].join('\r\n');
    const out = stripVbaHeader(src);
    assert.ok(!/Cat5Dev/.test(out));
    assert.ok(!/Attribute/.test(out));
    assert.ok(!/Option Explicit/.test(out));
    assert.match(out, /^Public Sub Main\(\)/);
});

test('stripVbaHeader: 裸 Attribute 开头的文件（没有 Cat5Dev marker）也能清理', () => {
    const src = [
        "",
        "Attribute VB_Name = \"OTH_unfoldme\"",
        "Option Explicit",
        "",
        "x = 1",
    ].join('\n');
    const out = stripVbaHeader(src);
    assert.equal(out, 'x = 1');
});

test('stripVbaHeader: 干净代码（完全没有 marker/Attribute/Option）原样返回', () => {
    const src = "Option Explicit\r\n\r\nSub t()\r\nEnd Sub\r\n";
    const out = stripVbaHeader(src);
    assert.ok(!/Option Explicit/.test(out));
    assert.match(out, /^Sub t\(\)/);
});

test('stripVbaHeader: 整段都是头部 → 返回空', () => {
    const src = "' Cat5Dev: module=X type=standard\r\nAttribute VB_Name = \"X\"\r\n";
    const out = stripVbaHeader(src);
    assert.equal(out, '');
});

// === 最真实的 round-trip 场景 ===
// 用户在 CATIA 里直接写代码，没任何头部 → Cat5Dev Pull 自动加 marker → 用户编辑 → Push 回去
// 期望：Push 给 VBE 的代码里 **没有** Cat5Dev marker / Attribute / Option Explicit，只有用户写的代码
test('round-trip: Cat5Dev Pull → 用户编辑 → Push，VBE 收到的是干净代码', () => {
    const userSource = [
        "' Author: john doe",
        "",
        "Public Sub Main()",
        "    x = 1",
        "End Sub",
    ].join('\n');

    // Cat5Dev Pull 自动加 marker
    const withHeader = injectPullHeader(userSource, 'Main', 1, 'RT');
    // 用户编辑（追加一行真代码，加换行）
    const userEdited = withHeader + "\n    y = 2\n";

    // Cat5Dev Push → strip 后发给 VBE
    const toVbe = stripVbaHeader(userEdited).trimEnd();

    // 核心断言: marker / Attribute / Option Explicit 都 strip 掉了
    assert.ok(!/Cat5Dev/.test(toVbe), 'Cat5Dev marker must be gone before Push');
    assert.ok(!/Attribute/.test(toVbe), 'Attribute must be gone before Push');
    assert.ok(!/Option\s+Explicit/.test(toVbe), 'Option Explicit must be gone before Push');

    // 真代码完整
    assert.ok(normalizeModuleText(toVbe).includes('Public Sub Main'));
    assert.ok(normalizeModuleText(toVbe).includes('x = 1'));
    assert.ok(normalizeModuleText(toVbe).includes('y = 2'));
});

test('Push 干净: 任何含 marker/Attribute 的文件 Push 都不会把这些头部行送进 VBE', () => {
    // Cat5Dev 生成的文件带 marker
    const withMarker = injectPullHeader("Sub t()\r\nEnd Sub", "t", 1, 'now');
    const vbeCode = stripVbaHeader(withMarker).trimEnd();
    assert.ok(!/Cat5Dev|Attribute|Option\s+Explicit/.test(vbeCode));
    // normalizeModuleText 统一换行后比对
    assert.equal(normalizeModuleText(vbeCode), normalizeModuleText("Sub t()\r\nEnd Sub"));

    // 手工 Export 出来的 .bas 带 Attribute
    const withAttr = [
        "Attribute VB_Name = \"t\"",
        "Option Explicit",
        "",
        "Sub t()",
        "End Sub",
    ].join('\r\n');
    const vbeCode2 = stripVbaHeader(withAttr).trimEnd();
    assert.ok(!/Attribute|Option\s+Explicit/.test(vbeCode2));
    assert.equal(normalizeModuleText(vbeCode2), normalizeModuleText("Sub t()\r\nEnd Sub"));
});
