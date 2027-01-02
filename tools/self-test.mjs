#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later
// SPDX-FileCopyrightText: 2026 MarchBeta2087
//
// 反向测试：向文档副本逐项植入错误，确认 tools/check-consistency.mjs 确实能捕获。
//
// 用法：node tools/self-test.mjs
//
// 为什么需要它：校验器一旦因为解析失败（表头改名、正则不匹配、编码差异）而“什么都没检查”，
// 结果同样是“0 错误”，CI 就会变成假绿灯。本脚本只操作临时目录中的副本，
// 不修改工作区任何文件；不依赖 PowerShell，任何装有 Node 的平台都可运行。

import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, "..");
const checkerUrl = pathToFileURL(join(here, "check-consistency.mjs")).href;

// 校验脚本会读取或扫描的文件（与 check-consistency.mjs 的 files 表及附加检查一致）
const DOCS = [
  "qunxing.md",
  "README.md",
  "CONTRIBUTING.md",
  "student_amount.md",
  "CHANGELOG.md",
  "mapping/provinces.md",
  "mapping/prefecture-level-14.md",
  "mapping/prefecture-level-33.md",
  "mapping/prefecture-level-37.md",
  "mapping/prefecture-level-44.md",
  "mapping/prefecture-level-52.md",
  "LICENSE",
  "tools/README.md",
  "tools/LICENSE",
  "tools/check-consistency.mjs",
  "tools/self-test.mjs",
  "docs/release-notes/v3.1.0.md",
  "docs/release-notes/v3.2.0.md",
  "docs/release-notes/v3.3.0.md",
  "docs/release-notes/v3.3.1.md",
  "docs/release-notes/v3.4.0.md",
  "docs/release-notes/v3.5.0.md",
];

/** 每类植入错误：find 命中数必须 ≥1，否则视为用例失效 */
const CASES = [
  { n: "投资表两个数值挤进一格", f: "qunxing.md", find: /\| 103 \| 57\.31 \| 1-9月已投，全年预计68\.24 \|/, to: "| 103 | 57.31(1-9月已投)68.24(全年预计总量) | |", kw: "无法辨读" },
  { n: "投资表合计与逐年不符", f: "qunxing.md", find: /\| 98-103年合计 \| 235\.25/, to: "| 98-103年合计 | 235.20", kw: "逐年相加" },
  { n: "省级表某格人数被改", f: "qunxing.md", find: /\| 京都市（京） \| 82 \|/, to: "| 京都市（京） | 83 |", kw: "原籍省级表" },
  { n: "占比表百分比算错", f: "qunxing.md", find: /98\.69%/g, to: "98.70%", kw: "应为" },
  { n: "占比列缺百分号", f: "qunxing.md", find: /98\.69% \| 53\.93%/, to: "98.69 | 53.93", kw: "百分号" },
  { n: "正文占比与表格不符", f: "qunxing.md", find: /名高中生大约 41\.89%/, to: "名高中生大约 42.89%", kw: "重新计算" },
  { n: "四连破折号回潮", f: "qunxing.md", find: /历史上第二大的社团是动漫社/, to: "历史上第二大社团————动漫社", kw: "破折号" },
  { n: "投资章节缺截止日期", f: "qunxing.md", find: /数据截止至103年9月30日。其中103年/, to: "数据说明。其中103年", kw: "截止日期" },
  { n: "社团分裂数量算式不符", f: "qunxing.md", find: /分裂出82个新社团（29 \+ 23 \+ 18 \+ 12）/, to: "分裂出90个新社团（29 + 23 + 18 + 12）", kw: "但" },
  { n: "同日解体声明与日期矛盾", f: "qunxing.md", find: /103年5月26日，日语社解体/, to: "103年5月27日，日语社解体", kw: "同一天解体" },
  { n: "删除反刷题说明", f: "qunxing.md", find: /反刷题/g, to: "题海战术", kw: "反刷题" },
  { n: "地级表名称与映射表不符", f: "qunxing.md", find: /\| 蓬溟市 \| 18554/, to: "| 蓬莱市 | 18554", kw: "名称或顺序不一致" },
  { n: "教学楼数量前后矛盾", f: "qunxing.md", find: /每个年段各被拆成14栋教学楼（因此总共有42栋教学楼）/, to: "每个年段各被拆成13栋教学楼（因此总共有42栋教学楼）", kw: "栋" },
  { n: "目录锚点写错", f: "qunxing.md", find: /\[投资\]\(#投资\)/, to: "[投资](#투资)", kw: "锚点" },
  { n: "目录缩进层级不符", f: "qunxing.md", find: / {4}- \[社团解体\]\(#社团解体\)/, to: "  - [社团解体](#社团解体)", kw: "缩进为第" },
  { n: "目录漏列章节", f: "qunxing.md", find: /- \[交通\]\(#交通\)\r?\n/, to: "", kw: "未列入目录" },
  { n: "文档行尾空白", f: "qunxing.md", find: /^## 教务系统$/m, to: "## 教务系统   ", kw: "行尾空白" },
  { n: "各班人数表行合计不符", f: "student_amount.md", find: /\| 106 \/ 000 \| 266 \|/, to: "| 106 / 000 | 267 |", kw: "行合计" },
  { n: "毕业生表分数段不单调", f: "qunxing.md", find: /\| 98 \| 101 \| 35412 \| 33816 \| 16932 \| 2316 \| 185 \|/, to: "| 98 | 101 | 35412 | 33816 | 16932 | 2316 | 2400 |", kw: "单调性" },
  { n: "LICENSE 首行不再是 CC0 1.0", f: "LICENSE", find: /^Creative Commons CC0 1\.0 Universal \(CC-0\)/m, to: "Creative Commons CC0 (CC-0)", kw: "首行应声明" },
  { n: "LICENSE 被替换为节选文本", f: "LICENSE", find: /3\. Public License Fallback/, to: "3. Public License", kw: "疑为节选文本" },
  { n: "README 丢失许可证边界说明", f: "README.md", find: /第 4\(a\)、4\(c\) 条/, to: "LICENSE", kw: "许可证边界说明" },
  { n: "README 术语漂移", f: "README.md", find: /公有领域让渡/g, to: "公有领域贡献", kw: "公有领域让渡" },
  { n: "CONTRIBUTING 丢失 LICENSE 链接", f: "CONTRIBUTING.md", find: /\[CC0 1\.0\]\(LICENSE\)/, to: "CC0 1.0", kw: "LICENSE 的链接" },
  { n: "发布说明的相对链接失效", f: "docs/release-notes/v3.1.0.md", find: /\.\.\/\.\.\/LICENSE/, to: "../../LICENSEE", kw: "不存在" },
  { n: "发布说明子目录锚点写错", f: "docs/release-notes/v3.1.0.md", find: /\.\.\/\.\.\/README\.md#q4我可以修改本设定吗/, to: "../../README.md#不存在的锚点", kw: "不存在" },
  { n: "班级全角括号回退为半角", f: "qunxing.md", find: /他的高一班级为高一（133）班/, to: "他的高一班级为高一(133)班", kw: "半角括号" },
  { n: "人数表查表示例括号回退", f: "student_amount.md", find: /例如，高二（56）班对应的IDX值/, to: "例如，高二(56)班对应的IDX值", kw: "半角括号" },
  { n: "外校公办民办合计不符", f: "qunxing.md", find: /其中，公办学校62所，民办学校23所/, to: "其中，公办学校62所，民办学校24所", kw: "与学校总数" },
  { n: "外校案例日期晚于统计截止", f: "qunxing.md", find: /103年4月30日，该校以/, to: "103年10月30日，该校以", kw: "晚于外校统计截止日期" },
  { n: "清水小学捐赠金额被改", f: "qunxing.md", find: /其中服务器总价值200万元/, to: "其中服务器总价值100万元", kw: "服务器总价值200万元" },
  { n: "README 丢失 AGPL 边界说明", f: "README.md", find: /并不影响独立创作的设定文本/, to: "会影响独立创作的设定文本", kw: "并不影响独立创作的设定文本" },
  { n: "README Q6 丢失实质性复制边界", f: "README.md", find: /这里的前提是\*\*不实质性复制\*\*/, to: "这里的前提是不大段复制", kw: "README Q6" },
  { n: "README Q7 故事集链接写错", f: "README.md", find: /https:\/\/github\.com\/MarchBeta2087\/qunxing-stories/, to: "https://github.com/MarchBeta2087/qunxing-story", kw: "README Q7" },
  { n: "README Q7 漏列投稿许可证", f: "README.md", find: /CC0、CC BY 4\.0 或 CC BY-SA 4\.0 许可证/, to: "CC0 或 CC BY 4.0 许可证", kw: "README Q7" },
  { n: "九条主干道退回笼统道路表述", f: "qunxing.md", find: /群中的内部主干道共九条/, to: "群中的内部道路共九条", kw: "内部主干道" },
  { n: "README 索引未跟进当前版本", f: "README.md", find: /\[v3\.5\.0\]\(docs\/release-notes\/v3\.5\.0\.md\)/, to: "[v3.4.0](docs/release-notes/v3.4.0.md)", kw: "README 文档索引" },
  { n: "CHANGELOG 缺当前版本条目", f: "CHANGELOG.md", find: /^## \[v3\.5\.0\] - 2027-01-02\r?\n/m, to: "", kw: "CHANGELOG 缺少当前版本" },
  { n: "当前发布说明标题日期错误", f: "docs/release-notes/v3.5.0.md", find: /^# v3\.5\.0（2027-01-02）/, to: "# v3.5.0（2027-01-01）", kw: "发布说明标题" },
  { n: "v3.5.0 发布说明链接失效", f: "docs/release-notes/v3.5.0.md", find: /\(\.\.\/\.\.\/CHANGELOG\.md\)/, to: "(../../CHANGELOG-typo.md)", kw: "不存在" },
  { n: "群星Laptop 目录锚点大小写不符", f: "qunxing.md", find: /\[群星Laptop\]\(#群星laptop\)/, to: "[群星Laptop](#群星Laptop)", kw: "目录锚点" },
  { n: "新生礼物漏列学生卡", f: "qunxing.md", find: /^- 学生卡一张$/m, to: "- 校园卡一张", kw: "新生礼物" },
  { n: "新生礼物使用录取通知书", f: "qunxing.md", find: /^- 入学通知书两份/m, to: "- 录取通知书两份", kw: "入学通知书" },
  { n: "群星Laptop 代际年份写错", f: "qunxing.md", find: /98年、99年、100年入学或转入群星中学的学生/, to: "101年、102年、103年入学或转入群星中学的学生", kw: "第一代" },
  { n: "硬件列表改用半角标点", f: "qunxing.md", find: /^- CPU：HyperArc A1600，RISC-V，40C56T（16P\+24E），3\.70 GHz$/m, to: "- CPU: HyperArc A1600, RISC-V, 40C56T(16P+24E), 3.70 GHz", kw: "中文冒号" },
  { n: "新生礼盒缺少校徽元素", f: "qunxing.md", find: /盒面印有三个同心圆与蓝色四芒星组成的校徽/, to: "盒面印有校徽", kw: "新生礼物" },
  { n: "发放领取缺少邮寄说明", f: "qunxing.md", find: /可向学校申请邮寄/, to: "可向学校提出申请", kw: "申请邮寄" },
  { n: "新生第一课缺少校歌", f: "qunxing.md", find: /开学典礼上，全体新生合唱校歌《闪耀自我》/, to: "开学典礼上，全体新生合唱校歌", kw: "新生第一课" },
  { n: "群星Laptop 保修期被改", f: "qunxing.md", find: /保修期为五年/, to: "保修期为三年", kw: "保修期为五年" },
  { n: "群星Laptop 升级影响保修", f: "qunxing.md", find: /升级不影响保修/, to: "升级会影响保修", kw: "升级不影响保修" },
  { n: "群星Laptop 毕业后被收回", f: "qunxing.md", find: /毕业后不收回，由学生本人保留/, to: "毕业后收回，由学校统一处理", kw: "毕业后不收回" },
  { n: "群星Laptop 电池容量被改", f: "qunxing.md", find: /^- 电池：99\.9Wh$/m, to: "- 电池：99.0Wh", kw: "99.9Wh" },
  { n: "电池行使用半角冒号", f: "qunxing.md", find: /^- 电池：99\.9Wh$/m, to: "- 电池: 99.9Wh", kw: "中文冒号" },
  { n: "CONTRIBUTING 丢失 tools/LICENSE 链接", f: "CONTRIBUTING.md", find: /\[tools\/LICENSE\]\(tools\/LICENSE\)/, to: "tools/LICENSE", kw: "tools 与设定文本的许可证边界说明" },
  { n: "tools/README 丢失大段复制边界", f: "tools/README.md", find: /大段复制/g, to: "大量复制", kw: "大段复制" },
  { n: "tools 源码 SPDX 被改", f: "tools/check-consistency.mjs", find: /SPDX-License-Identifier: AGPL-3\.0-or-later/, to: "SPDX-License-Identifier: MIT", kw: "SPDX-License-Identifier" },
  { n: "tools 的 AGPL 全文被替换", f: "tools/LICENSE", find: /13\. Remote Network Interaction/, to: "13. Remote Network", kw: "13. Remote Network Interaction" },
  { n: "主干道名称回退为旧名", f: "qunxing.md", find: /丰饶路/g, to: "丰盈路", kw: "丰饶路" },
  { n: "服务器缺少 GNU Boot 说明", f: "qunxing.md", find: /这些服务器使用 GNU Boot/, to: "这些服务器使用专有启动固件", kw: "GNU Boot" },
  { n: "群星Laptop 缺少 GPLv2 Only 说明", f: "qunxing.md", find: /所有内核驱动均为 GNU GPLv2 Only 许可的自由软件/, to: "所有内核驱动均为专有软件", kw: "GNU GPLv2 Only" },
  { n: "新增映射表标题省名写错", f: "mapping/prefecture-level-33.md", find: /^# 地级行政区映射表-钱川省/m, to: "# 地级行政区映射表-钱江省", kw: "文件标题" },
  { n: "新增映射表现实对应写错", f: "mapping/prefecture-level-44.md", find: /\| 三深市 \| 深圳市 \|/, to: "| 三深市 | 广州市 |", kw: "现实世界对应" },
  { n: "新增映射表虚构市名写错", f: "mapping/prefecture-level-14.md", find: /\| 芸川市 \| 运城市 \|/, to: "| 云川市 | 运城市 |", kw: "芸川市" },
  { n: "README 漏索引新增映射表", f: "README.md", find: /^- 太恒省地级市映射表：.*\r?\n/m, to: "", kw: "README 文档索引" },
];

const work = mkdtempSync(join(tmpdir(), "qunxing-selftest-"));
const results = [];
let failed = 0;

const runChecker = async (tag) => {
  process.env.QX_ROOT = work;
  const mod = await import(`${checkerUrl}?case=${encodeURIComponent(tag)}`);
  return mod.errors;
};

try {
  for (const f of DOCS) {
    const dest = join(work, f);
    mkdirSync(dirname(dest), { recursive: true });
    cpSync(join(repoRoot, f), dest);
  }

  // 基线：未植入错误时必须 0 错误，否则说明副本或脚本本身有问题
  const baseline = await runChecker("baseline");
  if (baseline.length) {
    failed++;
    results.push({ ok: false, n: "基线（无植入）", msg: `本应 0 错误，实际 ${baseline.length} 条` });
  } else {
    results.push({ ok: true, n: "基线（无植入）", msg: "0 错误" });
  }

/** 把副本中所有文档复原为工作区内容：否则上一个用例的植入会残留，
 *  既让“报出 N 条错误”失真，也可能凭残留错误冒充本用例的命中结果 */
const restoreAll = () => {
  for (const f of DOCS) writeFileSync(join(work, f), readFileSync(join(repoRoot, f), "utf8"));
};

  for (const [i, c] of CASES.entries()) {
    const target = join(work, c.f);
    restoreAll();
    const orig = readFileSync(target, "utf8");
    const hits = (orig.match(c.find) ?? []).length;
    if (!hits) {
      failed++;
      results.push({ ok: false, n: c.n, msg: "植入模式未命中，用例本身已失效" });
      continue;
    }
    writeFileSync(target, orig.replace(c.find, c.to));
    const errs = await runChecker(String(i));
    const hit = errs.filter((e) => e.includes(c.kw));
    if (errs.length && hit.length) {
      results.push({ ok: true, n: c.n, msg: `${errs.length} 条错误，命中“${c.kw}”` });
    } else {
      failed++;
      results.push({
        ok: false,
        n: c.n,
        msg: errs.length ? `仅报出：${errs[0].slice(0, 60)}` : "未报任何错误（假绿灯）",
      });
    }
  }

  restoreAll();
  const after = await runChecker("after");
  results.push(
    after.length
      ? { ok: false, n: "复原后复查", msg: `本应 0 错误，实际 ${after.length} 条` }
      : { ok: true, n: "复原后复查", msg: "副本已复原，0 错误" }
  );
  if (after.length) failed++;
} finally {
  rmSync(work, { recursive: true, force: true });
  delete process.env.QX_ROOT;
}

const pad = (s, w) => s + " ".repeat(Math.max(0, w - [...s].reduce((a, ch) => a + (/[\u4e00-\u9fff—「」《》（）：；、。？！，”.．]/.test(ch) ? 2 : 1), 0)));
console.log("校验器反向测试（临时副本，不改动工作区）");
console.log(`仓库根目录：${repoRoot}`);
for (const r of results) console.log(`${r.ok ? "PASS " : "FAIL "} ${pad(r.n, 26)} ${r.msg}`);
console.log(`\n共 ${results.length} 项，未捕获 ${failed} 项。`);
process.exit(failed ? 1 : 0);
