package main

import "testing"

func TestPathToURI(t *testing.T) {
	for _, tc := range []struct{ path, want string }{
		{`c:\Work\TK612_プラグ\modules\clsA.cls`, "file:///c%3A/Work/TK612_%E3%83%97%E3%83%A9%E3%82%B0/modules/clsA.cls"},
		{`C:\a b\#x %y\m.bas`, "file:///c%3A/a%20b/%23x%20%25y/m.bas"},
		{`\\Server\share\m.bas`, "file://server/share/m.bas"},
	} {
		if got := pathToURI(tc.path); got != tc.want {
			t.Errorf("pathToURI(%q) = %q, want %q", tc.path, got, tc.want)
		}
	}
}

func TestURIToPathRoundTrip(t *testing.T) {
	for _, p := range []string{
		`c:\Work\TK612_プラグ\modules\clsA.cls`,
		`C:\a b\#x %y\m.bas`,
		`D:\𠮷\フォーム.frm`,
	} {
		got, ok := uriToPath(pathToURI(p))
		if !ok || pathKey(got) != pathKey(p) {
			t.Errorf("往復 %q → %q (%v)", p, got, ok)
		}
	}
	// VSCode 以外の書き方（大文字ドライブ・%3A なし・日本語そのまま）も同じキーになる
	a, ok1 := uriKey("file:///c%3A/Work/TK612_%E3%83%97%E3%83%A9%E3%82%B0/modules/clsA.cls")
	b, ok2 := uriKey("file:///C:/Work/TK612_プラグ/modules/clsA.cls")
	if !ok1 || !ok2 || a != b {
		t.Errorf("同じファイルのキーが一致しない: %q %q", a, b)
	}
	if p, ok := uriToPath("file://server/share/m.bas"); !ok || pathKey(p) != pathKey(`\\server\share\m.bas`) {
		t.Errorf("UNC: %q %v", p, ok)
	}
	for _, u := range []string{"git:/c%3A/a.cls?x", "untitled:Untitled-1", "", "file://"} {
		if _, ok := uriToPath(u); ok {
			t.Errorf("uriToPath(%q) は ok=false のはず", u)
		}
	}
}

func TestModuleIdentity(t *testing.T) {
	for _, tc := range []struct {
		path string
		name string
		kind ModuleKind
		ok   bool
	}{
		{`c:\m\A.CLS`, "A", ModuleClass, true},
		{`c:\m\Main.bas`, "Main", ModuleStd, true},
		{`/m/frm部品.frm`, "frm部品", ModuleForm, true},
		{`c:\m\a.xyz`, "", 0, false},
		{`c:\m\.bas`, "", 0, false},
	} {
		name, kind, ok := moduleIdentity(tc.path)
		if name != tc.name || kind != tc.kind || ok != tc.ok {
			t.Errorf("moduleIdentity(%q) = %q %v %v", tc.path, name, kind, ok)
		}
	}
	if n, k, ok := moduleIdentityOfURI("git:/c%3A/m/clsA.cls?ref"); !ok || n != "clsA" || k != ModuleClass {
		t.Errorf("git URI: %q %v %v", n, k, ok)
	}
	if _, _, ok := moduleIdentityOfURI("file:///test.xyz"); ok {
		t.Error("file:///test.xyz はモジュールではない")
	}
}
