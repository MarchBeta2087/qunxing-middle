$ErrorActionPreference = "Stop"
$src = "C:\Users\msgoogle\qunxing-middle"
$base = Join-Path $env:TEMP "qx-selftest"
if (Test-Path $base) { Remove-Item $base -Recurse -Force }
New-Item -ItemType Directory -Path $base | Out-Null
New-Item -ItemType Directory -Path (Join-Path $base "mapping") | Out-Null
New-Item -ItemType Directory -Path (Join-Path $base "tools") | Out-Null
foreach ($f in @("qunxing.md","README.md","CONTRIBUTING.md","student_amount.md","CHANGELOG.md",".gitattributes","LICENSE")) {
  Copy-Item (Join-Path $src $f) (Join-Path $base $f)
}
Copy-Item (Join-Path $src "mapping\provinces.md") (Join-Path $base "mapping\provinces.md")
Copy-Item (Join-Path $src "mapping\prefecture-level-37.md") (Join-Path $base "mapping\prefecture-level-37.md")
Copy-Item (Join-Path $src "tools\check-consistency.mjs") (Join-Path $base "tools\check-consistency.mjs")

# name, file, find, replace, expected keyword in output
$cases = @(
  @{ n = "投资表数值混排一格"; f = "qunxing.md"; a = '\| 103 \| 57\.31 \| 1-9月已投，全年预计68\.24 \|'; b = '| 103 | 57.31(1-9月已投)68.24(全年预计总量) | |'; k = "无法辨读" },
  @{ n = "投资合计错误";       f = "qunxing.md"; a = '\| 98-103年合计 \| 235\.25'; b = '| 98-103年合计 | 235.20'; k = "逐年相加" },
  @{ n = "省级表人数被改";     f = "qunxing.md"; a = '\| 京都市\(京\) \| 82 \|'; b = '| 京都市(京) | 83 |'; k = "原籍省级表" },
  @{ n = "占比表百分比错误";   f = "qunxing.md"; a = '98\.69%'; b = '98.70%'; k = "应为" },
  @{ n = "四连破折号";         f = "qunxing.md"; a = '历史上第二大的社团是动漫社'; b = '历史上第二大社团————动漫社'; k = "破折号" },
  @{ n = "投资缺截止日期";     f = "qunxing.md"; a = '数据截止至103年9月30日。其中103年'; b = '数据说明。其中103年'; k = "截止日期" },
  @{ n = "社团分裂数量算式";   f = "qunxing.md"; a = '分裂出82个新社团（29 \+ 23 \+ 18 \+ 12）'; b = '分裂出90个新社团（29 + 23 + 18 + 12）'; k = "但" },
  @{ n = "目录锚点错误";       f = "qunxing.md"; a = '\[投资\]\(#投资\)'; b = '[投资](#투资)'; k = "锚点" },
  @{ n = "人数表单格错误";     f = "student_amount.md"; a = '\| 106 / 000 \| 266 \|'; b = '| 106 / 000 | 267 |'; k = "行合计" },
  @{ n = "毕业生表单调性";     f = "qunxing.md"; a = '\| 98 \| 101 \| 35412 \| 33816 \| 16932 \| 2316 \| 185 \|'; b = '| 98 | 101 | 35412 | 33816 | 16932 | 2316 | 2400 |'; k = "单调性" },
  @{ n = "删除反刷题说明";     f = "qunxing.md"; a = '反刷题'; b = '题海战术'; k = "反刷题" },
  @{ n = "占比列缺百分号";     f = "qunxing.md"; a = '98\.69% \| 53\.93%'; b = '98.69 | 53.93'; k = "百分号" },
  @{ n = "映射表名称不一致";   f = "qunxing.md"; a = '\| 蓬溟市 \| 18554'; b = '| 蓬莱市 | 18554'; k = "名称或顺序不一致" },
  @{ n = "正文占比错误";       f = "qunxing.md"; a = '名高中生大约 41\.89%'; b = '名高中生大约 42.89%'; k = "重新计算" },
  @{ n = "教学楼数量不一致";   f = "qunxing.md"; a = '每个年段各被拆成14栋教学楼（因此总共有42栋教学楼）'; b = '每个年段各被拆成13栋教学楼（因此总共有42栋教学楼）'; k = "栋" },
  @{ n = "行尾空白";           f = "qunxing.md"; a = '## 教务系统'; b = '## 教务系统   '; k = "行尾空白" }
  @{ n = "同日解体声明失效";   f = "qunxing.md"; a = '103年5月26日，日语社解体'; b = '103年5月27日，日语社解体'; k = "同一天解体" }
  @{ n = "LICENSE首行被改";    f = "LICENSE"; a = 'Creative Commons CC0 1\.0 Universal \(CC-0\)'; b = 'Creative Commons CC0 (CC-0)'; k = "首行应声明" },
  @{ n = "LICENSE 缺整节";     f = "LICENSE"; a = '3\. Public License Fallback'; b = '3. Public License'; k = "疑为节选文本" },
  @{ n = "README 丢边界说明";  f = "README.md"; a = '第 4\(a\)、4\(c\) 条'; b = "LICENSE"; k = "许可证边界说明" },
  @{ n = "术语漂移贡献/让渡";  f = "README.md"; a = '公有领域让渡'; b = '公有领域贡献'; k = "公有领域让渡" },
  @{ n = "CONTRIBUTING丢链接"; f = "CONTRIBUTING.md"; a = '\[CC0 1\.0\]\(LICENSE\)'; b = 'CC0 1.0'; k = "LICENSE 的链接" }
  @{ n = "目录缩进层级错误";   f = "qunxing.md"; a = '    - \[社团解体\]\(#社团解体\)'; b = '  - [社团解体](#社团解体)'; k = "缩进为第" },
  @{ n = "目录漏列章节";       f = "qunxing.md"; a = '- \[交通\]\(#交通\)\r?\n'; b = ''; k = "未列入目录" }
)

$fail = 0
foreach ($c in $cases) {
  $target = Join-Path $base $c.f
  $orig = Get-Content (Join-Path $src $c.f) -Raw
  $mut = [regex]::Replace($orig, $c.a, $c.b)
  if ($mut -eq $orig) { Write-Host "SKIP(未命中) $($c.n)" -ForegroundColor Yellow; $fail++; continue }
  Set-Content -Path $target -Value $mut -NoNewline -Encoding utf8
  Push-Location $base
  $out = node tools/check-consistency.mjs 2>&1 | Out-String
  $code = $LASTEXITCODE
  Pop-Location
  if ($code -ne 0 -and $out -match [regex]::Escape($c.k)) {
    Write-Host ("PASS  {0,-18} -> 退出码 {1}，报告含「{2}」" -f $c.n, $code, $c.k) -ForegroundColor Green
  } else {
    Write-Host ("FAIL  {0,-18} -> 退出码 {1}，未含关键词「{2}」" -f $c.n, $code, $c.k) -ForegroundColor Red
    Write-Host ($out -split "`n" | Select-Object -Last 8 | Out-String)
    $fail++
  }
  Copy-Item (Join-Path $src $c.f) $target -Force
}
Write-Host ""
Write-Host ("未捕获的用例数：{0}" -f $fail) -ForegroundColor ($(if ($fail) { "Red" } else { "Green" }))
if ($fail) { exit 1 } else { exit 0 }
