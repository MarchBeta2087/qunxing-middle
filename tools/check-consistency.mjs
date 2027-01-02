#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later
// SPDX-FileCopyrightText: 2026 MarchBeta2087
//
// 群星中学设定仓库一致性校验（无第三方依赖）
//
// 用法：node tools/check-consistency.mjs
//
// 校验范围：
//   1. Markdown 表格结构与数值可辨读性（列数一致、单元格不混排多个数值、无残缺句子）
//   2. 标点与文本卫生（四连破折号、行尾空白、结尾换行、班级编号使用全角括号）
//   3. 跨表数据一致性（年段表 / 原籍省级表 / 原籍地级表 / 毕业生表 / 占比表 / 投资表 / 各班人数表）
//   4. 正文声明与表格推导值一致（总数、占比、极值班级、社团分裂数量、目录锚点、相对链接）
//   5. 外校案例的统计口径、截止日期、关键事实与详细程度
//   6. 许可证边界（CC0 与 tools/ 的 AGPL-3.0-or-later、AGPL 全文、SPDX 文件头）
//   7. v3.3.1–v3.6.0 故事集与主干道说明、新生礼物/群星Laptop 配置、服务器 GNU Boot、发放领取、
//      入学教育与保修升级、地级市映射表、CodeMagicCafe 与两处“无JS版本”、AI 政策与 GPG 公钥检查
//   8. 设定正文不残留“需要补充”一类的占位标记
// 该脚本不修改任何文件，只报告问题。

import { createHash } from "node:crypto";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// 仓库根目录：默认取脚本所在目录的上一级，因此不含任何绝对路径，
// 任何人、任何平台 clone 后都能直接运行。QX_ROOT 仅用于 tools/self-test.mjs
// 把检查指向临时副本，普通贡献者不需要设置它。
const here = fileURLToPath(import.meta.url);
const root = resolve(process.env.QX_ROOT ? resolve(process.env.QX_ROOT) : resolve(dirname(here), ".."));
const isMain = process.argv[1] ? resolve(process.argv[1]) === here : false;
const errors = [];
const warnings = [];
const fail = (file, msg) => errors.push(`  ✗ ${file} — ${msg}`);
const warn = (file, msg) => warnings.push(`  ! ${file} — ${msg}`);

const read = (rel) => {
  const p = resolve(root, rel);
  if (!existsSync(p)) {
    errors.push(`  ✗ ${rel} — 文件不存在`);
    return null;
  }
  return readFileSync(p, "utf8").replace(/\r\n/g, "\n");
};

// 从 ASCII Armor 公钥里算出 v4 主密钥指纹：SHA-1(0x99 || 2 字节长度 || 公钥包体)。
// 自己走一遍包边界，目的是在“换了密钥但文档里的指纹没跟着改”时报错，
// 而不是让一个对不上的公钥静静地留在仓库里。只用 Node 内置的 crypto。
function pgpPrimaryFingerprint(armor) {
  const m = /-----BEGIN PGP PUBLIC KEY BLOCK-----\n([\s\S]*?)\n-----END PGP PUBLIC KEY BLOCK-----/.exec(armor);
  if (!m) return null;
  const lines = [];
  for (const raw of m[1].split("\n")) {
    const line = raw.trim();
    if (line === "") continue;
    if (line.startsWith("=")) break; // CRC24 校验行，其后再无密钥体
    if (/^[A-Za-z][A-Za-z-]*:\s/.test(line)) continue; // Armor 头（Version: 等）
    lines.push(line);
  }
  const b64 = lines.join("");
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) return null;
  const bytes = Buffer.from(b64, "base64");
  if (bytes.length < 4 || bytes.toString("base64") !== b64) return null; // 拒绝被改动过的 base64
  for (let i = 0; i + 1 < bytes.length;) {
    const tag = bytes[i];
    if ((tag & 0x80) === 0) return null;
    let type, len, start;
    if (tag & 0x40) {
      type = tag & 0x3f;
      const l0 = bytes[i + 1];
      if (l0 < 128) { len = l0; start = i + 2; }
      else if (l0 < 255) { len = ((l0 & 0x7f) << 8) + bytes[i + 2]; start = i + 3; }
      else if (i + 5 < bytes.length) { len = bytes.readUInt32BE(i + 2); start = i + 6; }
      else return null;
    } else {
      type = (tag >> 2) & 0x0f;
      const lt = tag & 0x03;
      if (lt === 0) { len = bytes[i + 1]; start = i + 2; }
      else if (lt === 1 && i + 2 < bytes.length) { len = bytes.readUInt16BE(i + 1); start = i + 3; }
      else if (lt === 2 && i + 4 < bytes.length) { len = bytes.readUInt32BE(i + 1); start = i + 5; }
      else return null; // 长度到文件尾或越界，无法定界
    }
    const body = bytes.subarray(start, start + len);
    if (body.length !== len) return null;
    if (type === 6) return body[0] === 4
      ? createHash("sha1").update(Buffer.concat([Buffer.from([0x99, (len >> 8) & 0xff, len & 0xff]), body])).digest("hex").toUpperCase()
      : null;
    i = start + len;
  }
  return null;
}

// 解析表格/正文中的数值：容忍千分位、空格、百分号与“约”
const N = (s) => Number(String(s).replace(/[,，\s%约]/g, ""));
const finite = (...vals) => vals.every((v) => Number.isFinite(v));
const round2 = (x) => Math.round(x * 100) / 100;
const near = (a, b, tol = 0.005) => Math.abs(a - b) <= tol;

/* ---------------------------- Markdown 解析 ---------------------------- */

const splitRow = (line) =>
  line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
const isSep = (cells) => cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));

function tablesOf(text) {
  const lines = text.split("\n");
  const blocks = [];
  let cur = null;
  lines.forEach((l, i) => {
    if (l.trim().startsWith("|")) {
      cur = cur || { line: i + 1, rows: [] };
      cur.rows.push({ line: i + 1, cells: splitRow(l) });
    } else if (cur) {
      blocks.push(cur);
      cur = null;
    }
  });
  if (cur) blocks.push(cur);
  return blocks.map((b) => ({
    line: b.line,
    raw: b.rows,
    header: b.rows[0].cells,
    body: b.rows.slice(isSep(b.rows[1]?.cells ?? []) ? 2 : 1).map((r) => r.cells),
  }));
}

function pickTable(tables, test, label, file) {
  const found = tables.filter(test);
  if (found.length !== 1) {
    fail(file, `应当恰好有 1 张${label}表，实际找到 ${found.length} 张`);
    return null;
  }
  return found[0];
}

function sectionsOf(text) {
  const lines = text.split("\n");
  const out = [];
  lines.forEach((l, i) => {
    const m = /^(#{1,6})\s+(.*)$/.exec(l);
    if (m) out.push({ level: m[1].length, title: m[2].trim(), line: i + 1 });
  });
  return out.map((s, i) => {
    // 章节体截止到下一个同级或更高级标题，使 H2 章节包含其 H3 子节
    let end = lines.length;
    for (let j = s.line; j < lines.length; j++) {
      const m = /^(#{1,6})\s+/.exec(lines[j]);
      if (m && m[1].length <= s.level) { end = j; break; }
    }
    return { ...s, body: lines.slice(s.line, end).join("\n") };
  });
}

// 取指定标题下的正文（含子标题）
const section = (text, title) => sectionsOf(text).find((s) => s.title === title)?.body ?? "";

// 扫描仓库内全部 Markdown（含 .github 模板）。跳过行内代码、围栏代码块和链接目标，
// 只检查真正行文里的班级写法。
function markdownFiles(dir = root, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if ([".git", ".local", "node_modules"].includes(entry.name)) continue;
    const abs = resolve(dir, entry.name);
    if (entry.isDirectory()) markdownFiles(abs, out);
    else if (/\.md$/i.test(entry.name)) out.push(abs.slice(root.length).replace(/^[\\/]+/, "").split("\\").join("/"));
  }
  return out;
}

function proseLines(text) {
  const out = [];
  let fenced = false;
  for (const line of text.split("\n")) {
    if (/^\s*```/.test(line)) {
      fenced = !fenced;
      out.push("");
      continue;
    }
    if (fenced) {
      out.push("");
      continue;
    }
    out.push(line.replace(/`[^`\n]*`/g, "").replace(/\]\([^)\n]*\)/g, "]"));
  }
  return out;
}

// 抹掉围栏代码块与行内代码，但保留链接写法本身：用于链接检查。
// 文档里常有“示例性的坏链接”（例如 CHANGELOG 记述某次修正时把原样写法放进行内代码），
// 把它们当真链接去解析会误报。
function nonCodeLines(text) {
  const out = [];
  let fenced = false;
  for (const line of text.split("\n")) {
    if (/^\s*```/.test(line)) {
      fenced = !fenced;
      out.push("");
      continue;
    }
    out.push(fenced ? "" : line.replace(/`[^`\n]*`/g, ""));
  }
  return out;
}

// GitHub 锚点规则：转小写、去标点（保留字母/数字/空格/连字符/下划线）、空格转连字符
const ghAnchor = (heading) =>
  heading
    .toLowerCase()
    .replace(/[^\p{Letter}\p{Number}\s_-]/gu, "")
    .trim()
    .replace(/\s+/g, "-");

/* ------------------ 发布说明的收集（不再写死版本号） ------------------ */

// 历史版本在这里逐个写死，是过去每次发版都要回来改一次这个表的原因：漏改一行的话，
// “当前版本”的判定会静静地指向上一个版本，校验照样报 0 错误。改为按目录实际存在的文件收集，
// 语义化倒序排列，最新的那份即当前发布说明，发版时不必再改本脚本。
const cmpVersionDesc = (a, b) => {
  const pa = a.match(/\d+/g).map(Number);
  const pb = b.match(/\d+/g).map(Number);
  for (let i = 0; i < 3; i += 1) {
    if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pb[i] ?? 0) - (pa[i] ?? 0);
  }
  return 0;
};

const releaseNoteFiles = (() => {
  const dir = resolve(root, "docs/release-notes");
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((n) => /^v\d+\.\d+\.\d+\.md$/.test(n))
    .map((n) => n.replace(/\.md$/, ""))
    .sort(cmpVersionDesc)
    .map((v) => `docs/release-notes/${v}.md`);
})();

/* ------------------------ 1. 表格结构与可读性 ------------------------ */

const files = {
  qunxing: "qunxing.md",
  readme: "README.md",
  contributing: "CONTRIBUTING.md",
  useOfAi: "USE_OF_AI.md",
  student: "student_amount.md",
  provinces: "mapping/provinces.md",
  prefectures: "mapping/prefecture-level-37.md",
  prefecture14: "mapping/prefecture-level-14.md",
  prefecture33: "mapping/prefecture-level-33.md",
  prefecture44: "mapping/prefecture-level-44.md",
  prefecture52: "mapping/prefecture-level-52.md",
  changelog: "CHANGELOG.md",
  license: "LICENSE",
  toolsReadme: "tools/README.md",
  gpgKey: "MarchBeta2087_0x6BAFE14DB2693ABA_public.asc",
  // 发布说明：releaseNotes 为当前（版本号最大）的一份，其余按 releaseNote1、releaseNote2… 收集
  ...Object.fromEntries(releaseNoteFiles.map((rel, i) => [i === 0 ? "releaseNotes" : `releaseNote${i}`, rel])),
};

const src = {};
for (const [k, rel] of Object.entries(files)) {
  const t = read(rel);
  if (t === null) continue;
  src[k] = { rel, text: t };
}

for (const { rel, text } of Object.values(src)) {
  for (const t of tablesOf(text)) {
    const n = t.header.length;
    t.raw.forEach((r, i) => {
      if (r.cells.length !== n) {
        fail(rel, `第 ${r.line} 行表格列数为 ${r.cells.length}，与表头 ${n} 列不一致`);
      }
    });
    // 单元格内混排多个数值：形如 “57.31(1-9月已投)68.24” —— 右括号后紧跟数字
    t.body.forEach((cells, i) => {
      cells.forEach((c) => {
        if (/\)\s*\d/.test(c)) {
          fail(rel, `表格（${t.header.join(" | ")}）第 ${i + 1} 行单元格 “${c}” 把多个数值挤在一起，无法辨读`);
        }
        if (/—{3,}/.test(c)) {
          fail(rel, `表格第 ${i + 1} 行出现 ${"—".repeat((c.match(/—+/g) || [""])[0].length)}，应使用规范破折号“——”`);
        }
      });
    });
  }
}

/* --------------------------- 2. 文本卫生 --------------------------- */

for (const { rel, text } of Object.values(src)) {
  if (!text.endsWith("\n")) fail(rel, "文件末尾缺少换行");
  const halfWidth = [];
  text.split("\n").forEach((l, i) => {
    if (/[ \t]+$/.test(l)) fail(rel, `第 ${i + 1} 行有行尾空白`);
    if (/\t/.test(l)) warn(rel, `第 ${i + 1} 行含制表符`);
    if (/—{3,}/.test(l)) fail(rel, `第 ${i + 1} 行使用四连破折号“${(l.match(/—+/g) || [""])[0]}”，中文破折号应为两个“——”`);
    if (/[一-鿿]\(/.test(l) || /\)[一-鿿]/.test(l)) halfWidth.push(i + 1);
    if (/[，。；、]\s{2,}[一-鿿]/.test(l)) warn(rel, `第 ${i + 1} 行标点后有多余空格`);
  });
  if (halfWidth.length) {
    warn(rel, `${halfWidth.length} 行半角括号紧邻中文（如第 ${halfWidth.slice(0, 6).join("、")} 行），全文以全角“（）”为主，属历史遗留风格`);
  }
}

// 班级编号的括号必须是全角；其余出现半角括号的地方只作提示。
for (const rel of markdownFiles()) {
  const t = read(rel);
  if (t === null) continue;
  proseLines(t).forEach((line, i) => {
    for (const m of line.matchAll(/\p{Script=Han}\((\d+)\)班/gu)) {
      const fixed = m[0].replace("(", "（").replace(")", "）");
      fail(rel, `第 ${i + 1} 行班级编号使用了半角括号“${m[0]}”，应改为全角“${fixed}”`);
    }
  });
}

// 设定正文里不保留“（需要补充）”一类的占位标记：这类记号一旦进了 main，通常就没人回来填。
// 只查设定正文（qunxing.md、student_amount.md、mapping/）：README、CONTRIBUTING、CHANGELOG
// 与发布说明是在说明“禁止残留占位”这件事本身，引用记号是必要的，不该被自己的规则绊倒。
const PLACEHOLDER = /(（需要补充）|（待补充）|需要补充|待补充|\bTODO\b|\bTBD\b|\bFIXME\b)/;
for (const rel of markdownFiles()) {
  if (!(rel === "qunxing.md" || rel === "student_amount.md" || rel.startsWith("mapping/"))) continue;
  const t = read(rel);
  if (t === null) continue;
  proseLines(t).forEach((line, i) => {
    const m = PLACEHOLDER.exec(line);
    if (m) fail(rel, `第 ${i + 1} 行残留占位标记“${m[1]}”，设定正文要么把内容写实，要么删掉该段`);
  });
}

/* ----------------------- 3. 数据一致性（qunxing） ----------------------- */

const q = src.qunxing;
const qTables = q ? tablesOf(q.text) : [];
const studentGradYear = (grade) => {
  const m = new RegExp(`${grade}毕业年份为(\\d{3})年`).exec(src.student?.text ?? "");
  return m ? N(m[1]) : null;
};

let gradeTotals = null; // { 高一: {classes, students, max:{cls,num}, min:{cls,num}} }
let provinceRows = null;
let cityRows = null;
let gradRows = null; // 毕业生表
let ratioRows = null; // 占比表
let investRows = null;

if (q) {
  const gradeTable = pickTable(qTables, (t) => t.header[0] === "年段", "年段统计", files.qunxing);
  if (gradeTable) {
    gradeTotals = {};
    for (const r of gradeTable.body) {
      const grade = /^(高[一二三])/.exec(r[0])?.[1];
      if (!grade) { fail(files.qunxing, `年段表首列无法解析：${r[0]}`); continue; }
      const max = /[（(](\d+)[）)]班，(\d+)人/.exec(r[3]);
      const min = /[（(](\d+)[）)]班，(\d+)人/.exec(r[4]);
      gradeTotals[grade] = {
        classes: N(r[1]),
        students: N(r[2]),
        max: max ? { cls: N(max[1]), num: N(max[2]) } : null,
        min: min ? { cls: N(min[1]), num: N(min[2]) } : null,
        enroll: /（(\d+)年入学）/.exec(r[0])?.[1] ? N(/（(\d+)年入学）/.exec(r[0])[1]) : null,
      };
      if (!max || !min) fail(files.qunxing, `年段表 ${r[0]} 的极值班级格式异常`);
      if (max && min && max[2] <= min[2]) fail(files.qunxing, `年段表 ${r[0]} 最多班级人数不大于最少班级人数`);
    }
    const declaredTotal = /学生总数\s*`?([\d,]+)`?\s*名/.exec(q.text);
    const sum = Object.values(gradeTotals).reduce((a, b) => a + b.students, 0);
    if (!declaredTotal) fail(files.qunxing, "正文缺少“学生总数 …… 名”的总数声明");
    else if (N(declaredTotal[1]) !== sum) fail(files.qunxing, `正文学生总数 ${declaredTotal[1]} ≠ 年段表合计 ${sum}`);
    const cls = Object.values(gradeTotals).reduce((a, b) => a + b.classes, 0);
    if (cls !== 588) warn(files.qunxing, `三个年段班级合计为 ${cls}，与“42 栋教学楼 × 14 班”= 588 需一致`);
    for (const [g, v] of Object.entries(gradeTotals)) {
      if (v.enroll && v.enroll + 3 !== studentGradYear(g)) {
        fail(files.qunxing, `${g}（${v.enroll}年入学）与 student_amount.md 的毕业年份映射不一致`);
      }
    }
  }

  const provTable = pickTable(qTables, (t) => /^省级行政区/.test(t.header[0] ?? ""), "原籍省级", files.qunxing);
  if (provTable) {
    provinceRows = provTable.body.map((r) => ({
      name: r[0].replace(/[(（].*$/, "").trim(),
      vals: [N(r[1]), N(r[2]), N(r[3])],
    }));
    provinceRows.forEach((r) => {
      if (!finite(...r.vals)) fail(files.qunxing, `原籍省级表 ${r.name} 行存在无法解析的数值`);
    });
    const order = ["高一", "高二", "高三"];
    order.forEach((g, i) => {
      const s = provinceRows.reduce((a, b) => a + b.vals[i], 0);
      if (gradeTotals && s !== gradeTotals[g].students) {
        fail(files.qunxing, `原籍省级表 ${g} 合计 ${s} ≠ 年段表 ${g} 学生总数 ${gradeTotals[g].students}`);
      }
    });
    const dm = provinceRows.find((r) => r.name === "东溟省");
    const cityTable = pickTable(qTables, (t) => /^地级市/.test(t.header[0] ?? ""), "原籍地级", files.qunxing);
    if (cityTable) {
      cityRows = cityTable.body.map((r) => ({ name: r[0], vals: [N(r[1]), N(r[2]), N(r[3])] }));
      cityRows.forEach((r) => {
        if (!finite(...r.vals)) fail(files.qunxing, `原籍地级表 ${r.name} 行存在无法解析的数值`);
      });
      if (dm) {
        for (let i = 0; i < 3; i++) {
          const s = cityRows.reduce((a, b) => a + b.vals[i], 0);
          if (s !== dm.vals[i]) fail(files.qunxing, `原籍地级表第 ${i + 1} 列合计 ${s} ≠ 省级表东溟省 ${dm.vals[i]}`);
        }
      }
      const t = src.provinces;
      if (t) {
        const names = tablesOf(t.text)[0]?.body.map((r) => r[0]) ?? [];
        if (names.join() !== provinceRows.map((r) => r.name).join()) {
          fail(files.qunxing, `原籍省级表与 ${files.provinces} 的名称或顺序不一致`);
        }
      }
      const p = src.prefectures;
      if (p) {
        const names = tablesOf(p.text)[0]?.body.map((r) => r[0]) ?? [];
        if (names.join() !== cityRows.map((r) => r.name).join()) {
          fail(files.qunxing, `原籍地级表与 ${files.prefectures} 的名称或顺序不一致`);
        }
        if (!/^#\s*地级行政区映射表-东溟省/m.test(p.text)) fail(files.prefectures, "文件标题未标明“东溟省”，与 README 说明不一致");
      }
    }
  }

  const gradTable = pickTable(qTables, (t) => t.header[0] === "入学年份", "毕业生与高考成绩", files.qunxing);
  if (gradTable) {
    gradRows = gradTable.body.map((r) => ({
      enroll: N(r[0]), grad: N(r[1]), total: N(r[2]), s550: N(r[3]), s600: N(r[4]), s650: N(r[5]), s680: N(r[6]),
    }));
    for (const g of gradRows) {
      if (!finite(g.enroll, g.grad, g.total, g.s550, g.s600, g.s650, g.s680)) {
        fail(files.qunxing, `毕业生表 ${g.grad}届 存在无法解析的数值`);
        continue;
      }
      if (g.enroll + 3 !== g.grad) fail(files.qunxing, `毕业生表 ${g.enroll}年入学应对应 ${g.enroll + 3}年毕业，表中为 ${g.grad}`);
      if (!(g.s550 >= g.s600 && g.s600 >= g.s650 && g.s650 >= g.s680 && g.s680 <= g.total)) {
        fail(files.qunxing, `毕业生表 ${g.grad}届 分数段人数不满足累计口径的单调性`);
      }
    }
  }

  const ratioTable = pickTable(qTables, (t) => /^届别/.test(t.header[0] ?? ""), "高考占比", files.qunxing);
  if (ratioTable && gradRows) {
    ratioRows = ratioTable.body.map((r) => ({
      grad: N(r[0].replace(/届/, "")), total: N(r[1]),
      p550: N(r[2]), p600: N(r[3]), p650: N(r[4]), p680: N(r[5]), mode: r[6],
    }));
    ratioTable.body.forEach((r, i) => {
      [2, 3, 4, 5].forEach((c) => {
        if (!/^\d+\.\d{2}%$/.test(r[c] ?? "")) {
          fail(files.qunxing, `占比表第 ${i + 1} 行第 ${c - 1} 个占比列应写作两位小数加百分号（如 98.69%），实际为 “${r[c]}”`);
        }
      });
    });
    for (const row of ratioRows) {
      if (!finite(row.total, row.p550, row.p600, row.p650, row.p680)) {
        fail(files.qunxing, `占比表 ${row.grad}届 存在无法解析的数值（占比列须写作“NN.NN%”）`);
        continue;
      }
      const g = gradRows.find((x) => x.grad === row.grad);
      if (!g) { fail(files.qunxing, `占比表 ${row.grad}届 在毕业生表中不存在`); continue; }
      if (g.total !== row.total) fail(files.qunxing, `占比表 ${row.grad}届 毕业生数量 ${row.total} ≠ 毕业生表 ${g.total}`);
      for (const [k, v] of [["p550", "s550"], ["p600", "s600"], ["p650", "s650"], ["p680", "s680"]]) {
        const calc = round2((g[v] / g.total) * 100);
        if (Math.abs(calc - row[k]) > 0.005) {
          fail(files.qunxing, `占比表 ${row.grad}届 ${k.slice(1)} 写作 ${row[k]}%，按 ${g[v]}/${g.total} 应为 ${calc}%`);
        }
      }
    }
    const modes = new Set(ratioRows.map((r) => r.mode));
    if (modes.size > 1) {
      // 一旦引入两种命题口径，正文必须保留对改革目的与选科模式不变的说
      const reform = section(q.text, "学生和班级");
      for (const kw of ["反刷题", "6选3", "命题结构", "位次"]) {
        if (!reform.includes(kw)) fail(files.qunxing, `占比表存在 ${modes.size} 种命题口径，但正文缺少“${kw}”的说明`);
      }
      const firstNew = ratioRows.find((r) => /新/.test(r.mode));
      if (firstNew && firstNew.grad !== Math.max(...ratioRows.map((r) => r.grad))) {
        fail(files.qunxing, "占比表中新命题口径应对应最近一届，实际不是");
      }
    }
  }

  const investTable = pickTable(qTables, (t) => /追加投资金额/.test(t.header.join("")), "追加投资", files.qunxing);
  if (investTable) {
    const rows = investTable.body.map((r) => ({ year: r[0], v: N(r[1]), note: r[2] ?? "" }));
    rows.forEach((r) => {
      if (!finite(r.v)) fail(files.qunxing, `投资表 ${r.year} 行金额无法解析：${r.v}`);
    });
    const yearly = rows.filter((r) => /^(9|10)\d$/.test(r.year));
    const totalRow = rows.find((r) => /合计/.test(r.year));
    const cumRow = rows.find((r) => /累计/.test(r.year));
    const sum = round2(yearly.reduce((a, b) => a + b.v, 0));
    investRows = yearly;
    if (!totalRow) fail(files.qunxing, "追加投资表缺少合计行");
    else if (Math.abs(N(totalRow.v) - sum) > 0.005) fail(files.qunxing, `追加投资合计写作 ${totalRow.v}，逐年相加为 ${sum}`);
    const build = /历时四年多，共耗费(\d+)亿元/.exec(q.text);
    if (!build) fail(files.qunxing, "正文未写明建造投入金额（应为“共耗费350亿元”且建造工期为“四年多”）");
    else if (cumRow) {
      const calc = round2(N(build[1]) + sum);
      if (Math.abs(N(cumRow.v) - calc) > 0.005) fail(files.qunxing, `累计总投入写作 ${cumRow.v}，按 ${build[1]} + ${sum} 应为 ${calc}`);
    } else fail(files.qunxing, "追加投资表缺少累计总投入行");
    const investSection = section(q.text, "投资");
    const note = /注：/.test(investSection);
    if (!note) fail(files.qunxing, "投资章节缺少“注：”说明块");
    if (!/截止至\s*103年9月30日/.test(investSection)) fail(files.qunxing, "投资章节未注明数据截止日期（CONTRIBUTING 规范 2）");
    for (const r of yearly) if (!/^\d\d\.\d\d$/.test(String(r.v))) warn(files.qunxing, `投资表 ${r.year} 年数值格式与其他行不一致：${r.v}`);
  }

  // 布局：建筑面积与总建面、教室面积、容积率、占地换算
  const layout = section(q.text, "布局");
  if (layout) {
    const zones = [...layout.matchAll(/^- (\S+?)位于.*?(?:建筑面积总共为|总建筑面积)([\d.]+)万平方米/gm)].map((m) => ({
      name: m[1], area: N(m[2]),
    }));
    const declaredAll = /建筑面积([\d.]+)万平方米/.exec(layout.split("\n")[1] ?? "");
    if (zones.length === 6) {
      const s = zones.reduce((a, b) => a + b.area, 0);
      if (declaredAll && Math.abs(s - N(declaredAll[1])) > 0.001) {
        fail(files.qunxing, `六个分区建筑面积合计 ${s} 万平方米 ≠ 正文声明 ${declaredAll[1]} 万平方米`);
      }
    } else warn(files.qunxing, `布局章节解析到 ${zones.length} 个分区的建筑面积，预期 6 个`);
    const room = /每间教室长(\d+)米，宽(\d+)米，面积为(\d+)平方米/.exec(layout);
    if (room && N(room[1]) * N(room[2]) !== N(room[3])) {
      fail(files.qunxing, `教室面积声明 ${room[3]} 平方米 ≠ ${room[1]}×${room[2]}`);
    }
    for (const line of layout.split("\n")) {
      const fsi = /容积率约([\d.]+)/.exec(line);
      if (!fsi) continue;
      const d1 = /南北[长宽](\d+)米/.exec(line);
      const d2 = /东西[长宽](\d+)米/.exec(line);
      const ba = /(?:建筑面积总共为|总建筑面积)([\d.]+)万平方米/.exec(line);
      if (d1 && d2 && ba) {
        const calc = round2((N(ba[1]) * 10000) / (N(d1[1]) * N(d2[1])));
        if (Math.abs(calc - N(fsi[1])) > 0.005) fail(files.qunxing, `${line.slice(2, 8)}容积率写作 ${fsi[1]}，按 ${ba[1]}万/${N(d1[1]) * N(d2[1])} 应为 ${calc}`);
      }
    }
    const site = /占地面积为([\d,]+)亩（([\d.]+)平方公里，或者([\d.]+)万平方米）/ .exec(q.text);
    if (site) {
      const m2 = N(site[3]) * 10000;
      if (Math.abs(m2 / (10000 / 15) - N(site[1])) > 1) fail(files.qunxing, `占地 ${site[1]} 亩与 ${site[3]} 万平方米换算不一致`);
      const len = /南北长([\d.]+)公里，东西宽([\d.]+)公里/.exec(q.text);
      if (len && Math.abs(N(len[1]) * N(len[2]) - N(site[2])) > 0.001) fail(files.qunxing, `南北×东西 = ${len[1]}×${len[2]} ≠ ${site[2]} 平方公里`);
    } else fail(files.qunxing, "未能解析占地/建筑面积声明");
  }

  // 学号规则示例
  const idRules = [...q.text.matchAll(/他的学号是\s*`(\d{9})`|他的学号就是\s*`(\d{9})`|他的学号是\s*`(\d{9})`/g)];
  for (const m of idRules) {
    const v = m[1] ?? m[2] ?? m[3];
    if (v.length !== 9) fail(files.qunxing, `学号示例 ${v} 不是 9 位`);
  }
  if (!/1班至196班分别映射到\s*`301`\s*至\s*`496`/.test(q.text)) warn(files.qunxing, "插班映射区间未使用“1班至196班 → 301 至 496”的标准表述");
  if (gradeTotals && gradeTotals.高一 && !new RegExp(`1班至${gradeTotals.高一.classes}班分别映射`).test(q.text)) {
    fail(files.qunxing, `学号规则中的插班上限与年段表班级数 ${gradeTotals.高一.classes} 不一致`);
  }

  // 正文占比声明
  const ratioPara = q.text.split("\n").find((l) => l.includes("占整个蓬溟市"));
  if (ratioPara) {
    let last = null;
    for (const clause of ratioPara.split(/[，；。]/)) {
      const nums = [...clause.matchAll(/`([\d,]+)`\s*名/g)].map((m) => N(m[1]));
      const pct = /大约\s*([\d.]+)%/.exec(clause);
      if (pct && nums.length) {
        const den = nums[0];
        if (last) {
          const calc = round2((last / den) * 100);
          if (Math.abs(calc - N(pct[1])) > 0.005) {
            fail(files.qunxing, `正文“${last}/${den}”写作 ${pct[1]}%，重新计算为 ${calc}%`);
          }
        } else warn(files.qunxing, "占比声明缺少分子，无法校验");
      } else if (nums.length) last = nums[0];
    }
  } else fail(files.qunxing, "未找到占蓬溟市/东溟省比例的正文段落");

  // 社团解体
  const clubPara = section(q.text, "社团");
  const clubs = [...clubPara.matchAll(/^历史上(?:最|第[一二三四五六七八九十]+)大的社团是(.+?)，最高曾达到([\d,]+)名成员（(\d+年\d+月\d+日)）。(\d+年\d+月\d+日)，(.+?)解体，.*?等(\d+)个社团。/gm)]
    .map((m) => ({ name: m[1], peak: N(m[2]), peakDate: m[3], dissolve: m[4], split: N(m[6]) }));
  if (clubs.length < 4) fail(files.qunxing, `仅解析到 ${clubs.length} 条“历史上第N大的社团”记录，预期至少 4 条`);
  for (let i = 1; i < clubs.length; i++) {
    if (clubs[i].peak >= clubs[i - 1].peak) {
      fail(files.qunxing, `社团历史排名与成员峰值不一致：${clubs[i].name}(${clubs[i].peak}) 不小于 ${clubs[i - 1].name}(${clubs[i - 1].peak})`);
    }
  }
  const claim = /直接分裂出(\d+)个新社团（([\d +]+)）/.exec(clubPara);
  if (claim) {
    const parts = claim[2].split("+").map((x) => N(x));
    const s = parts.reduce((a, b) => a + b, 0);
    if (s !== N(claim[1])) fail(files.qunxing, `正文称分裂出 ${claim[1]} 个社团，但 ${claim[2].replace(/ /g, "")} = ${s}`);
    if (parts.length !== clubs.length) warn(files.qunxing, `社团分裂数量列举 ${parts.length} 项，与已记录解体社团 ${clubs.length} 个不一致`);
  } else if (clubs.length) warn(files.qunxing, "正文未给出解体社团分裂数量的加总算式");
  if (clubs.some((c) => !/^103年/.test(c.dissolve))) fail(files.qunxing, "正文称四大社团均解体于103年，但存在其他年份的解体记录");
  const sameDay = clubs.filter((c, i, a) => a.findIndex((x) => x.dissolve === c.dissolve) === i);
  // 逐对检查：表格化的解体日期若有重合，正文必须点名“在同一天宣布解体”；反之正文若这样写，日期必须真的重合
  const pairs = [];
  for (let i = 0; i < clubs.length; i++) {
    for (let j = i + 1; j < clubs.length; j++) {
      if (clubs[i].dissolve === clubs[j].dissolve) pairs.push([clubs[i], clubs[j]]);
    }
  }
  for (const [a, b] of pairs) {
    const claim = `${a.name}与${b.name}在同一天宣布解体`;
    const claimR = `${b.name}与${a.name}在同一天宣布解体`;
    if (!clubPara.includes(claim) && !clubPara.includes(claimR)) {
      warn(files.qunxing, `${a.name}与${b.name}的解体日期同为 ${a.dissolve}，但正文未点明“在同一天宣布解体”`);
    }
  }
  // 用已知社团名构造正则：不能简单排除“年月日”，否则“日语社”这类含日字的社团名会被过滤掉
  const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const names = clubs.map((c) => esc(c.name));
  const claimRe = names.length
    ? new RegExp(`(${names.join("|")})与(${names.join("|")})在同一天宣布解体`, "g")
    : null;
  for (const m of claimRe ? [...clubPara.matchAll(claimRe)] : []) {
    const a = clubs.find((c) => c.name === m[1]);
    const b = clubs.find((c) => c.name === m[2]);
    if (!a || !b) { fail(files.qunxing, `正文称“${m[1]}与${m[2]}在同一天宣布解体”，但两者不在已记录的解体社团之列`); continue; }
    if (a.dissolve !== b.dissolve) fail(files.qunxing, `正文称${a.name}与${b.name}同一天解体，实际分别为 ${a.dissolve} 与 ${b.dissolve}`);
  }
  const totalClubs = /共有([\d,]+)个社团/.exec(clubPara);
  if (!totalClubs) fail(files.qunxing, "社团章节未声明在册社团总数");
  else if (!/已经包含历次社团解体之后分裂新成立的社团/.test(clubPara) && !/已包含历次社团解体/.test(clubPara)) {
    fail(files.qunxing, "在册社团总数未说明是否包含解体后分裂出的社团");
  }
  for (const c of clubs) {
    if (!new RegExp(`${c.name}解体`).test(clubPara)) fail(files.qunxing, `${c.name} 的解体记录缺少“解体”表述`);
  }

  // 教学楼数量：42 栋 = 3 年段 × 14 栋
  const b = /每个年段各被拆成(\d+)栋教学楼（因此总共有(\d+)栋教学楼）/.exec(q.text);
  const zoneBuild = /拥有(\d+)栋教学楼/.exec(q.text);
  if (b && zoneBuild) {
    if (N(b[1]) * 3 !== N(b[2])) fail(files.qunxing, `${b[1]} 栋/年段 × 3 年段 ≠ ${b[2]} 栋`);
    if (N(b[2]) !== N(zoneBuild[1])) fail(files.qunxing, `教学楼总数 ${b[2]} 与布局章节的 ${zoneBuild[1]} 不一致`);
    if (gradeTotals && N(b[1]) * 14 !== gradeTotals.高一.classes) {
      fail(files.qunxing, `${b[1]} 栋 × 每栋 14 班 ≠ 年段班级数 ${gradeTotals.高一.classes}`);
    }
  } else warn(files.qunxing, "未找到教学楼数量与年段拆分的对应表述");
}

/* ------------- 3.1 地级行政区映射表（v3.5.0 新增四省） ------------- */

const prefectureMaps = [
  {
    key: "prefectures", code: "37", province: "东溟省", realProvince: "山东省",
    real: ["济南市", "青岛市", "淄博市", "枣庄市", "东营市", "烟台市", "潍坊市", "济宁市", "泰安市", "威海市", "日照市", "临沂市", "德州市", "聊城市", "滨州市", "菏泽市"],
  },
  {
    key: "prefecture14", code: "14", province: "太恒省", realProvince: "山西省",
    real: ["太原市", "大同市", "阳泉市", "长治市", "晋城市", "朔州市", "晋中市", "运城市", "忻州市", "临汾市", "吕梁市"],
  },
  {
    key: "prefecture33", code: "33", province: "钱川省", realProvince: "浙江省",
    real: ["杭州市", "宁波市", "温州市", "嘉兴市", "湖州市", "绍兴市", "金华市", "衢州市", "舟山市", "台州市", "丽水市"],
  },
  {
    key: "prefecture44", code: "44", province: "南岭省", realProvince: "广东省",
    real: ["广州市", "韶关市", "深圳市", "珠海市", "汕头市", "佛山市", "江门市", "湛江市", "茂名市", "肇庆市", "惠州市", "梅州市", "汕尾市", "河源市", "阳江市", "清远市", "东莞市", "中山市", "潮州市", "揭阳市", "云浮市"],
  },
  {
    key: "prefecture52", code: "52", province: "千岭省", realProvince: "贵州省",
    real: ["贵阳市", "六盘水市", "遵义市", "安顺市", "毕节市", "铜仁市", "黔西南布依族苗族自治州", "黔东南苗族侗族自治州", "黔南布依族苗族自治州"],
  },
];

const mappedCities = new Map();
for (const m of prefectureMaps) {
  const f = src[m.key];
  if (!f) continue;
  if (f.rel !== `mapping/prefecture-level-${m.code}.md`) fail(f.rel, `映射表文件名应为 prefecture-level-${m.code}.md`);
  const heading = `# 地级行政区映射表-${m.province}`;
  if (!f.text.startsWith(`${heading}\n`)) fail(f.rel, `文件标题应为“${heading}”`);

  const provRow = (src.provinces ? tablesOf(src.provinces.text)[0]?.body ?? [] : []).find((r) => r[0] === m.province);
  if (!provRow || provRow[1] !== m.realProvince) fail(f.rel, `省级映射表应将${m.province}对应到${m.realProvince}`);
  if (src.readme && !src.readme.text.includes(`](${f.rel})`)) fail(src.readme.rel, `README 文档索引缺少映射表 ${f.rel}`);

  const tables = tablesOf(f.text);
  if (tables.length !== 1) { fail(f.rel, `应恰好有 1 张映射表，实际找到 ${tables.length} 张`); continue; }
  const t = tables[0];
  if (!/^地级市(?:\/自治州)?$/.test(t.header[0] ?? "") || t.header[1] !== "现实世界对应") {
    fail(f.rel, "表头应为“地级市”（或“地级市/自治州”）与“现实世界对应”");
  }
  const real = t.body.map((r) => r[1]);
  if (real.length !== m.real.length || real.some((v, i) => v !== m.real[i])) {
    fail(f.rel, `现实世界对应应按顺序为${m.realProvince}的地级行政区：${m.real.join("、")}`);
  }
  t.body.forEach((r, i) => {
    if (!r[0] || !r[1]) { fail(f.rel, `第 ${i + 1} 行存在空单元格`); return; }
    if (mappedCities.has(r[0])) fail(f.rel, `地级市名称“${r[0]}”与 ${mappedCities.get(r[0])} 重复`);
    else mappedCities.set(r[0], f.rel);
    if (r[1] !== m.real[i]) fail(f.rel, `第 ${i + 1} 行“${r[0]}”的现实世界对应应为“${m.real[i] ?? "（无）"}”，实际为“${r[1]}”`);
  });
}

// 正文中出现的外省地级市必须能在对应映射表中查到。
for (const [province, city] of [["太恒省", "芸川市"], ["南岭省", "三深市"], ["千岭省", "天同市"]]) {
  if (q?.text.includes(`${province}${city}`) && !mappedCities.has(city)) {
    fail(files.qunxing, `正文提到的${province}${city}未在对应地级市映射表中出现`);
  }
}

/* ------------------ 4. 外校统计口径与案例（qunxing） ------------------ */

if (q) {
  const schoolSec = section(q.text, "群星教务系统在其他学校");
  if (!schoolSec) fail(files.qunxing, "缺少“群星教务系统在其他学校”小节");
  else {
    const stats = /截至(\d+)年(\d+)月(\d+)日，全国已有来自(\d+)个省级行政区的(\d+)所学校（其中，公办学校(\d+)所，民办学校(\d+)所）对群星中学的教务系统进行二次开发之后部署，并且依据\s*GNU AGPLv3\+\s*提供了源代码/.exec(schoolSec);
    let cutoff = null;
    if (!stats) {
      fail(files.qunxing, "外校统计缺少截止日期、省级行政区数、学校总数、公办/民办数量、二次开发部署或 GNU AGPLv3+ 源代码说明");
    } else {
      const [y, mo, da, regions, schools, publicSchools, privateSchools] = stats.slice(1).map(N);
      cutoff = y * 10000 + mo * 100 + da;
      if (cutoff !== 1030930) fail(files.qunxing, `外校统计截止日期应写作 103年9月30日，实际为 ${y}年${mo}月${da}日`);
      if (publicSchools + privateSchools !== schools) {
        fail(files.qunxing, `外校统计公办 ${publicSchools} 所 + 民办 ${privateSchools} 所 = ${publicSchools + privateSchools}，与学校总数 ${schools} 所不符`);
      }
      if (regions < 1 || regions > 34) fail(files.qunxing, `外校来源省级行政区数 ${regions} 不在合理范围 1–34 内`);
    }

    const rawHeads = [...schoolSec.matchAll(/^\*\*(.+?)（(公办|民办)）\*\*$/gm)];
    const heads = rawHeads.map((m, i) => {
      const end = rawHeads[i + 1]?.index ?? schoolSec.length;
      return { name: m[1], kind: m[2], body: schoolSec.slice(m.index, end) };
    });
    if (heads.length < 2) {
      fail(files.qunxing, `外校案例应至少详细写出两所学校（以 **校名（公办/民办）** 独占一行开头），实际找到 ${heads.length} 所`);
    }
    if (!heads.some((h) => h.kind === "公办") || !heads.some((h) => h.kind === "民办")) {
      fail(files.qunxing, "外校案例应同时包含公办与民办学校");
    }
    for (const h of heads) {
      const dateM = /(\d+)年(\d+)月(\d+)日/.exec(h.body);
      if (!dateM) fail(files.qunxing, `${h.name} 缺少二次开发/部署日期`);
      else {
        const d = N(dateM[1]) * 10000 + N(dateM[2]) * 100 + N(dateM[3]);
        if (cutoff && d > cutoff) fail(files.qunxing, `${h.name} 的日期 ${dateM[0]} 晚于外校统计截止日期`);
      }
      if (!h.body.includes("`qunxingmiddle/qunxing-aas`")) fail(files.qunxing, `${h.name} 未写明基于 qunxingmiddle/qunxing-aas`);
      if (!/二次开发/.test(h.body) || !/(部署|上线)/.test(h.body)) fail(files.qunxing, `${h.name} 未写明二次开发后部署或上线`);
      if (!/GNU AGPLv3\+/.test(h.body)) fail(files.qunxing, `${h.name} 未写明依照 GNU AGPLv3+ 提供源代码`);
      const detail = h.body.replace(/\s+/g, "").replace(/[`*]/g, "").length;
      if (detail < 300) fail(files.qunxing, `${h.name} 的案例过于简略（非空白字符 ${detail}，至少 300）：两所都需详细扩写`);
    }

    const qingshui = heads.find((h) => h.name.includes("清水小学"));
    if (!qingshui) fail(files.qunxing, "外校案例缺少清水小学");
    else {
      const facts = [
        ["山区", "未写明学校地处山区"],
        ["低收入家庭", "未写明学生多来自低收入家庭"],
        ["众光", "未写明众光教育的捐赠"],
        ["服务器总价值200万元", "未写明服务器总价值200万元"],
        ["选科走班", "未写明与群星中学的功能差异"],
      ];
      for (const [kw, msg] of facts) {
        if (!qingshui.body.includes(kw)) fail(files.qunxing, `清水小学案例${msg}（缺少“${kw}”）`);
      }
    }
    if (!heads.some((h) => h.name.includes("光明实验中学"))) fail(files.qunxing, "外校案例缺少光明实验中学");
  }
}

/* --------------------- 5. student_amount.md 全量校验 --------------------- */

const sa = src.student;
if (sa && gradeTotals) {
  const t = tablesOf(sa.text)[0];
  if (!t || !/^毕业年份\s*\/\s*IDX$/.test(t.header[0])) fail(files.student, "首表表头应为“毕业年份 / IDX”");
  else {
    const offs = t.header.slice(1, 15).map((h) => N(h.replace("+", "")));
    if (offs.some((o, i) => o !== i + 1)) fail(files.student, "列偏移量应为 +01 至 +14 连续");
    const byYear = {};
    for (const r of t.body) {
      const m = /^(\d{3})\s*\/\s*(\d{3})$/.exec(r[0]);
      if (!m) { fail(files.student, `行头无法解析：${r[0]}`); continue; }
      const [_, year, idx] = [, m[1], N(m[2])];
      const vals = r.slice(1, 15).map(N);
      const claimed = N(r[15]);
      if (vals.length !== 14 || vals.some((v) => !Number.isFinite(v))) fail(files.student, `${r[0]} 存在非数值单元格`);
      const s = vals.reduce((a, b) => a + b, 0);
      if (s !== claimed) fail(files.student, `${r[0]} 行合计 ${s} ≠ 本组学生数量 ${claimed}`);
      byYear[year] = byYear[year] || [];
      vals.forEach((v, i) => byYear[year].push({ cls: idx + offs[i], num: v }));
    }
    // 毕业年份与年段映射（来自本文件“注”）
    const noteMap = [...sa.text.matchAll(/(高[一二三])毕业年份为(\d{3})年/g)];
    if (noteMap.length !== 3) fail(files.student, "注释未完整给出三个年段的毕业年份");
    for (const m of noteMap) {
      const grade = m[1], year = N(m[2]);
      const cells = byYear[year] ?? [];
      if (!cells.length) { fail(files.student, `缺少毕业年份 ${year} 的数据行`); continue; }
      if (cells.length !== gradeTotals[grade].classes) {
        fail(files.student, `毕业年份 ${year}（${grade}）共 ${cells.length} 个班级，与年段表 ${gradeTotals[grade].classes} 不一致`);
      }
      const total = cells.reduce((a, c) => a + c.num, 0);
      if (total !== gradeTotals[grade].students) {
        fail(files.student, `毕业年份 ${year}（${grade}）合计 ${total} ≠ 年段表 ${gradeTotals[grade].students}`);
      }
      const max = cells.reduce((a, c) => (c.num > a.num ? c : a));
      const min = cells.reduce((a, c) => (c.num < a.num ? c : a));
      if (gradeTotals[grade].max && (max.num !== gradeTotals[grade].max.num || max.cls !== gradeTotals[grade].max.cls)) {
        fail(files.student, `${grade} 实际最多班级为 ${max.cls}班(${max.num})，与年段表声明的 ${gradeTotals[grade].max.cls}班(${gradeTotals[grade].max.num}) 不一致`);
      }
      if (gradeTotals[grade].min && (min.num !== gradeTotals[grade].min.num || min.cls !== gradeTotals[grade].min.cls)) {
        fail(files.student, `${grade} 实际最少班级为 ${min.cls}班(${min.num})，与年段表声明的 ${gradeTotals[grade].min.cls}班(${gradeTotals[grade].min.num}) 不一致`);
      }
    }
    // 毕业生年份分组与 qunxing.md 毕业生表对齐
    if (gradRows) {
      for (const g of gradRows) {
        const cells = byYear[String(g.grad)] ?? [];
        if (!cells.length) { fail(files.student, `缺少毕业年份 ${g.grad}（对应 ${g.enroll}年入学）的数据行`); continue; }
        const total = cells.reduce((a, c) => a + c.num, 0);
        if (total !== g.total) fail(files.student, `毕业年份 ${g.grad} 合计 ${total} ≠ 毕业生表的 ${g.total}`);
      }
    }
    if (!/本表数据截止至\s*103年9月30日/.test(sa.text)) fail(files.student, "未注明本表数据截止日期");

    // 查表示例：按“IDX + 行头加数 = 班级号”复核算式，再用示例写明的毕业年份定位表格行核对人数。
    // 只认第一条示例会让改写后的第二条、第三条无人校验，这里逐条解析。
    const exLines = sa.text.split("\n").filter((l) => /^\s+- /.test(l) && l.includes("对应的IDX值是") && l.includes("查找可得"));
    if (!exLines.length) {
      fail(files.student, "注 2 未给出可解析的查表示例，无法校验查表方法说明");
    }
    for (const line of exLines) {
      const head = /- (高[一二三]|\d{3}届)[（(](\d+)[）)]班/.exec(line);
      const idxM = /对应的IDX值是(\d+)/.exec(line);
      const offM = /行头加数为\+(\d+)/.exec(line);
      const gradM = /毕业年份\*{0,2}为(\d{3})年/.exec(line) ?? /已在\*{0,2}(\d{3})年毕业/.exec(line);
      const tailM = /查找可得(?:(高[一二三]|\d{3}届)[（(](\d+)[）)]班)?学生数量为(\d+)名/.exec(line);
      if (!head || !idxM || !offM || !gradM || !tailM) {
        fail(files.student, `查表示例无法解析，请按“某（NN）班……对应的IDX值是NNN，行头加数为+NN，查找可得……学生数量为NNN名”改写：${line.trim()}`);
        continue;
      }
      const grade = head[1];
      const cls = N(head[2]);
      const [idx, off, grad, num] = [N(idxM[1]), N(offM[1]), N(gradM[1]), N(tailM[3])];
      if (idx + off !== cls) fail(files.student, `查表示例的 IDX ${idx} + 行头加数 ${off} ≠ 班级号 ${cls}：${line.trim()}`);
      if (tailM[2] && (N(tailM[2]) !== cls || tailM[1] !== grade)) {
        fail(files.student, `查表示例开头是 ${grade}（${cls}）班，结论处却写作 ${tailM[1]}（${tailM[2]}）班`);
      }
      const row = byYear[String(grad)];
      if (!row) { fail(files.student, `查表示例引用了表里不存在的毕业年份 ${grad} 年`); continue; }
      if (/^高[一二三]$/.test(grade)) {
        const want = noteMap.find((g) => g[1] === grade);
        if (!want) fail(files.student, `注释没有给出 ${grade} 的毕业年份，示例却引用了它`);
        else if (N(want[2]) !== grad) fail(files.student, `示例把 ${grade}（${cls}）班归到毕业年份 ${grad} 年，注释里 ${grade} 的毕业年份是 ${want[2]} 年`);
      }
      const cell = row.find((c) => c.cls === cls);
      if (!cell) { fail(files.student, `查表示例称 ${grade}（${cls}）班在毕业年份 ${grad} 年，表中没有这个班级`); continue; }
      if (cell.num !== num) fail(files.student, `查表示例称 ${grade}（${cls}）班为 ${num} 名，毕业年份 ${grad} 年的表中实为 ${cell.num} 名`);
    }
  }
}

/* ------------------------ 6. 目录锚点与链接 ------------------------ */

for (const { rel, text } of Object.values(src)) {
  const headings = sectionsOf(text).map((s) => ghAnchor(s.title));
  const secs = sectionsOf(text);
  const levelOf = new Map(secs.map((s) => [ghAnchor(s.title), s.level]));
  const toc = /## 目录\n([\s\S]*?)\n\n#{1,6} /.exec(text);
  if (toc) {
    // 目录条目按缩进层级校验（此前只查顶层条目，子条目被漏过）
    const items = [...toc[1].matchAll(/^( *)- \[(.+?)\]\(#(.+?)\)/gm)].map((m) => ({
      depth: Math.floor(m[1].length / 2), title: m[2], anchor: m[3],
    }));
    for (const it of items) {
      const lvl = levelOf.get(it.anchor);
      if (lvl === undefined) { fail(rel, `目录锚点 #${it.anchor} 没有对应的章节标题`); continue; }
      if (ghAnchor(it.title) !== it.anchor) fail(rel, `目录项“${it.title}”的锚点应为 #${ghAnchor(it.title)}，实际为 #${it.anchor}`);
      if (lvl - 1 !== it.depth) fail(rel, `目录项“${it.title}”缩进为第 ${it.depth + 1} 层，但对应标题是 H${lvl}`);
    }
    const listed = new Set(items.map((i) => i.anchor));
    for (const s of secs) {
      const a = ghAnchor(s.title);
      if (!listed.has(a)) fail(rel, `章节“${s.title}”（第 ${s.line} 行）未列入目录`);
    }
  }
  // 行内代码与围栏里的示例链接不算链接（CHANGELOG 记述某次链接修正时会原样引用坏写法）。
  for (const m of nonCodeLines(text).join("\n").matchAll(/\[([^\]]+)\]\(([^)\s]+)\)/g)) {
    const target = m[2];
    if (/^https?:\/\//.test(target)) continue;
    if (/^mailto:/.test(target)) continue;
    const [pathPart, anchor] = target.split("#");
    if (!pathPart) {
      if (anchor && !headings.includes(anchor)) fail(rel, `同文件内锚点 #${anchor} 不存在`);
      continue;
    }
    // 以仓库根目录为基准拼接：rel 本身是相对 root 的路径，若按 process.cwd() 解析，
    // 从其他目录运行本脚本就会冒出一堆“链接目标不存在”的假错误。
    const abs = resolve(root, dirname(rel), pathPart);
    if (!existsSync(abs)) { fail(rel, `链接目标 ${pathPart} 不存在`); continue; }
    if (anchor && /\.(md|txt)$/i.test(pathPart)) {
      // 用解析后的绝对路径读取：链接可能从 docs/ 等子目录出发，不能再按仓库根目录拼接。
      const th = readFileSync(abs, "utf8").replace(/\r\n/g, "\n");
      if (th && !sectionsOf(th).some((s) => ghAnchor(s.title) === anchor)) {
        fail(rel, `链接 ${target} 的锚点 #${anchor} 在 ${pathPart} 中不存在`);
      }
    }
  }
}

/* --------- 7. v3.3.1–v3.6.0 内容与版本一致性 --------- */

if (q) {
  const traffic = section(q.text, "交通");
  if (!traffic) fail(files.qunxing, "缺少“交通”章节");
  else {
    const roads = ["勤思路", "爱文路", "尚武路", "致远路", "青柳路", "光明路", "科学路", "善学路", "丰饶路"];
    const mainRoads = `群中的内部主干道共九条：${roads.join("、")}`;
    if (!traffic.includes(mainRoads)) {
      fail(files.qunxing, `交通章节应写明“群中的内部主干道共九条”并依次列出：${roads.join("、")}`);
    } else {
      for (const road of roads) {
        if (!new RegExp(`^- ${road}`, "m").test(traffic)) fail(files.qunxing, `交通章节缺少 ${road} 的说明`);
      }
    }
    if (traffic.includes("丰盈路")) fail(files.qunxing, "交通章节仍使用旧路名“丰盈路”，应统一为“丰饶路”");
  }

  const server = section(q.text, "服务器");
  if (!server) fail(files.qunxing, "缺少“服务器”章节");
  else {
    for (const kw of ["GNU Boot", "GNU GPLv3+", "GNU GPLv2 Only", "BIOS/UEFI", "内核驱动"]) {
      if (!server.includes(kw)) fail(files.qunxing, `服务器章节缺少“${kw}”的固件或驱动许可说明`);
    }
  }

  const gifts = section(q.text, "新生礼物");
  if (!gifts) fail(files.qunxing, "缺少“新生礼物”章节");
  else {
    for (const kw of [
      "每名学生入学或转入群星中学时",
      "橄榄绿",
      "三个同心圆",
      "四芒星",
      "校训",
      "校歌《闪耀自我》",
      "可回收",
      "入学通知书两份",
      "学校存档联",
      "学生留存联",
      "学生卡一张",
      "《群星中学学生证》一本",
      "《群星中学学生手册》一本",
      "“群星Laptop”RISC-V 笔记本电脑一台",
      "价值8000元",
      "预装 Trisquel 操作系统",
      "在校外参加比赛",
      "学籍与考勤",
    ]) {
      if (!gifts.includes(kw)) fail(files.qunxing, `新生礼物章节缺少“${kw}”`);
    }
    if (gifts.includes("录取通知书")) {
      fail(files.qunxing, "新生礼物章节应使用与“学号、学生卡和邮箱”一致的“入学通知书”，不要写作“录取通知书”");
    }

    const handout = section(gifts, "发放与领取");
    if (!handout) fail(files.qunxing, "新生礼物章节缺少“发放与领取”子节");
    else {
      for (const kw of [
        "新生报到日",
        "转入生到校首日",
        "新生报到处",
        "宿舍区服务点",
        "申请邮寄",
        "签收",
        "登记补发",
        "每张5元",
        "转学、休学、退学或毕业",
        "不收回",
        "回收点",
      ]) {
        if (!handout.includes(kw)) fail(files.qunxing, `“发放与领取”子节缺少“${kw}”`);
      }
    }

    const firstClass = section(gifts, "新生第一课");
    if (!firstClass) fail(files.qunxing, "新生礼物章节缺少“新生第一课”子节");
    else {
      for (const kw of [
        "入学教育周",
        "开学典礼",
        "校歌《闪耀自我》",
        "学校沿革",
        "学生手册",
        "学号与邮箱规则",
        "学生卡与校园交通",
        "CodeMagicCafe",
        "教务系统登录",
        "开箱与初始化",
        "自由软件",
        "学术诚信",
      ]) {
        if (!firstClass.includes(kw)) fail(files.qunxing, `“新生第一课”子节缺少“${kw}”`);
      }
    }
  }

  const laptop = section(q.text, "群星Laptop");
  if (!laptop) fail(files.qunxing, "缺少“群星Laptop”章节");
  else {
    if (!laptop.includes("FreedomNyaComputer")) fail(files.qunxing, "群星Laptop 章节未写明定制厂商 FreedomNyaComputer");
    if (!laptop.includes("模块化设计")) fail(files.qunxing, "群星Laptop 章节未写明模块化设计");
    for (const kw of ["GNU Boot", "GNU GPLv3+", "GNU GPLv2 Only", "内核驱动"]) {
      if (!laptop.includes(kw)) fail(files.qunxing, `群星Laptop 章节缺少“${kw}”的固件或驱动许可说明`);
    }
    const generations = [
      { name: "第一代", years: "98年、99年、100年", cpu: "HyperArc A1600", ram: "64GB", ssd: "2TB", battery: "99.9Wh" },
      { name: "第二代", years: "101年、102年、103年", cpu: "SeeMoo 2F1000", ram: "96GB", ssd: "4TB", battery: "99.9Wh" },
    ];
    for (const g of generations) {
      const sub = section(laptop, g.name);
      if (!sub) { fail(files.qunxing, `群星Laptop 章节缺少“${g.name}”子节`); continue; }
      const cohort = `${g.years}入学或转入群星中学的学生`;
      if (!sub.includes(cohort)) fail(files.qunxing, `群星Laptop ${g.name} 未写明发放对象“${cohort}”`);
      if (!sub.includes(`${g.name}“群星Laptop”`)) fail(files.qunxing, `群星Laptop ${g.name} 未写明这是${g.name}“群星Laptop”`);
      for (const [label, value] of [["处理器", g.cpu], ["内存", g.ram], ["存储", g.ssd], ["电池", g.battery]]) {
        if (!sub.includes(value)) fail(files.qunxing, `群星Laptop ${g.name} 未包含${label}“${value}”`);
      }
      if (!sub.includes("预装 Trisquel 操作系统")) fail(files.qunxing, `群星Laptop ${g.name} 未写明预装 Trisquel 操作系统`);
    }

    const warranty = section(laptop, "保修与升级");
    if (!warranty) fail(files.qunxing, "群星Laptop 章节缺少“保修与升级”子节");
    else {
      for (const kw of [
        "保修期为五年",
        "自发放之日起计算",
        "内存、SSD 与电池均为可更换模块",
        "升级不影响保修",
        "毕业后不收回",
      ]) {
        if (!warranty.includes(kw)) fail(files.qunxing, `“保修与升级”子节缺少“${kw}”`);
      }
    }
  }

for (const line of q.text.split("\n")) {
    const m = /^- (CPU|RAM|SSD|电池)([：:])(.*)$/.exec(line);
    if (!m) continue;
    if (m[2] !== "：") fail(files.qunxing, `硬件列表 ${m[1]} 行应使用中文冒号“：”，实际为“${line}”`);
    if (/[(),]/.test(m[3])) fail(files.qunxing, `硬件列表 ${m[1]} 行应使用中文逗号与括号，实际为“${line}”`);
  }
}

/* --------- 7.1 v3.6.0：CodeMagicCafe、NyaCodeOven 与两处无JS版本 --------- */

if (q) {
  const cafe = section(q.text, "CodeMagicCafe");
  if (!cafe) fail(files.qunxing, "缺少“CodeMagicCafe”章节");
  else {
    for (const kw of ["99年4月上线", "`git.cmc.dmqxzx.edu.ql`", "Gitea", "MIT", "103年5月17日", "NyaCodeOven"]) {
      if (!cafe.includes(kw)) fail(files.qunxing, `CodeMagicCafe 章节缺少“${kw}”`);
    }
    if (!/截至103年9月30日/.test(cafe)) fail(files.qunxing, "CodeMagicCafe 章节的规模数据没有注明截止日期");

    const oven = section(cafe, "NyaCodeOven");
    if (!oven) fail(files.qunxing, "CodeMagicCafe 章节缺少“NyaCodeOven”子节");
    else {
      for (const kw of [
        "101年4月",
        // 取整句而不是“C++93”“纯原生JavaScript”两个散词：时间线里还会再出现这两个词，
        // 散词检查被改写一处也照样命中，等于没检查（反向测试就是这么抓出来的）。
        "采用C++93和纯原生JavaScript编写",
        "不引入第三方JavaScript框架",
        "GNU Affero 通用公共许可证第三版或后续版本",
        "GNU AGPLv3+",
        "103年4月28日",
        "v1.0.0",
        "103年5月17日",
      ]) {
        if (!oven.includes(kw)) fail(files.qunxing, `“NyaCodeOven”子节缺少“${kw}”`);
      }
    }
  }

  // 两处无JS版本要沿用同一条域名约定，否则读者得记两套规则
  const NOJS_RULE = "无JS版本的访问方式是在常规版本的域名上再加上 `nojs.` 的前缀";
  const nojsCases = [
    { title: "无JS版本", domain: "nojs.git.cmc.dmqxzx.edu.ql" },
    { title: "群星教务系统的无JS版本", domain: "nojs.aas.dmqxzx.edu.ql" },
  ];
  for (const c of nojsCases) {
    const body = section(q.text, c.title);
    if (!body) { fail(files.qunxing, `缺少“${c.title}”子节`); continue; }
    if (!body.includes(NOJS_RULE)) fail(files.qunxing, `“${c.title}”没有写明统一的域名约定“${NOJS_RULE}”`);
    if (!body.includes("`" + c.domain + "`")) fail(files.qunxing, `“${c.title}”缺少无JS版本地址示例 ${c.domain}`);
    if (!/服务端/.test(body) || !/表单/.test(body)) fail(files.qunxing, `“${c.title}”没有说明无JS版本靠服务端渲染与表单提交工作`);
  }
}

/* --------- 7.2 v3.6.0：AI 政策、邮箱公钥与 Codeberg 入口 --------- */

{
  const ai = src.useOfAi;
  if (ai) {
    for (const kw of ["以下贡献方式可接受", "以下贡献方式不可接受", "直接从 AI 输出抄写大段内容，而不经任何修改"]) {
      if (!ai.text.includes(kw)) fail(ai.rel, `AI 辅助贡献政策缺少“${kw}”`);
    }
  }

  const ct = src.contributing;
  if (ct) {
    if (!ct.text.includes("[pixeltenth9@gmail.com](mailto:pixeltenth9@gmail.com)")) {
      fail(ct.rel, "邮箱要写成 mailto 链接：裸域名会被当成仓库内的相对路径，链接目标并不存在");
    }
    if (!ct.text.includes(`(${files.gpgKey})`)) fail(ct.rel, "没有链接到仓库内的 GPG 公钥文件");
    if (!ct.text.includes("https://codeberg.org/MarchBeta2087/qunxing-middle")) fail(ct.rel, "缺少 Codeberg 镜像入口");
    if (!/format-patch/.test(ct.text)) fail(ct.rel, "邮件贡献要说明 git format-patch 补丁流程");
    if (!ct.text.includes("[USE_OF_AI.md](USE_OF_AI.md)")) fail(ct.rel, "没有指向 USE_OF_AI.md 的 AI 辅助贡献政策");
  }

  const rd = src.readme;
  if (rd) {
    if (!rd.text.includes("[USE_OF_AI.md](USE_OF_AI.md)")) fail(rd.rel, "文档索引缺少 USE_OF_AI.md");
    if (!rd.text.includes("`USE_OF_AI.md`")) fail(rd.rel, "Q4 的 CC0 覆盖范围没有列入 USE_OF_AI.md");
    if (!rd.text.includes("codeberg.org/MarchBeta2087/qunxing-middle")) fail(rd.rel, "顶部链接缺少 Codeberg 镜像");
    if (!rd.text.includes(`(${files.gpgKey})`)) fail(rd.rel, "文档索引缺少 GPG 公钥文件入口");
  }

  // 公钥文件与文档里记录的指纹必须互相吻合：换密钥而忘了改文档，是最不容易发现的漂移
  const key = src.gpgKey;
  if (key) {
    const fpr = pgpPrimaryFingerprint(key.text);
    if (!fpr) fail(key.rel, "无法从公钥文件解析出 v4 主密钥指纹（Armor 内容或包结构被改动过）");
    else {
      if (ct && !ct.text.includes(fpr)) fail(ct.rel, `CONTRIBUTING 记录的指纹与公钥文件的实际指纹 ${fpr} 不一致`);
      const keyId = fpr.slice(24);
      if (!key.rel.toUpperCase().includes(keyId)) fail(key.rel, `文件名要包含密钥 ID ${keyId}（指纹的后 16 位）`);
    }
  }
}

{
  const rd = src.readme;
  if (rd) {
    const q7 = sectionsOf(rd.text).find((s) => s.title.startsWith("Q7："));
    if (!q7) fail(rd.rel, "README 缺少 Q7（故事集入口与投稿许可证说明）");
    else {
      for (const kw of ["这个仓库是设定，而非故事集", "https://github.com/MarchBeta2087/qunxing-stories", "CC0", "CC BY 4.0", "CC BY-SA 4.0", "自由阅读、修改、分发"]) {
        if (!q7.body.includes(kw)) fail(rd.rel, `README Q7 缺少故事集或投稿许可证说明“${kw}”`);
      }
    }

    const versionLine = /^By MarchBeta2087, (\d{4})\.(\d{2})\.(\d{2}), (v\d+\.\d+\.\d+)$/m.exec(rd.text);
    if (!versionLine) fail(rd.rel, "README 版本行应写作“By MarchBeta2087, YYYY.MM.DD, vX.Y.Z”");
    else {
      const [, y, m, d, version] = versionLine;
      const date = `${y}-${m}-${d}`;
      const expectedReleaseNote = `docs/release-notes/${version}.md`;
      if (!rd.text.includes(`[${version}](${expectedReleaseNote})`)) {
        fail(rd.rel, `README 文档索引应指向当前版本发布说明 ${expectedReleaseNote}`);
      }
      if (src.changelog && !src.changelog.text.includes(`## [${version}] - ${date}`)) {
        fail(src.changelog.rel, `CHANGELOG 缺少当前版本条目“## [${version}] - ${date}”`);
      }
      if (!releaseNoteFiles.includes(expectedReleaseNote)) {
        fail(expectedReleaseNote, `缺少当前版本 ${version} 的发布说明文件`);
      } else if (src.releaseNotes && src.releaseNotes.rel !== expectedReleaseNote) {
        fail(src.releaseNotes.rel, `目录中版本号最高的发布说明应为 ${expectedReleaseNote}，实际为 ${src.releaseNotes.rel}`);
      } else if (src.releaseNotes && !src.releaseNotes.text.startsWith(`# ${version}（${date}）`)) {
        fail(src.releaseNotes.rel, `发布说明标题应为“# ${version}（${date}）”`);
      }
    }
  }

  // 每一份发布说明都要自洽：标题里的版本与文件名一致，标题里的日期与 CHANGELOG 的条目一致。
  // 过去只查当前那一份，历史文件的标题写错或漏配条目不会被发现。
  const logText = src.changelog?.text ?? "";
  for (const rel of releaseNoteFiles) {
    const f = Object.values(src).find((s) => s.rel === rel);
    if (!f) continue;
    const want = rel.replace(/^docs\/release-notes\//, "").replace(/\.md$/, "");
    const title = /^# (.+?)\n/.exec(f.text);
    if (!title) { fail(rel, `首行应为“# ${want}（YYYY-MM-DD）”`); continue; }
    if (!title[1].startsWith(`${want}（`)) {
      fail(rel, `发布说明标题的版本应写作 ${want}，实际为“${title[1]}”`);
      continue;
    }
    const dm = /（(\d{4}-\d{2}-\d{2})）$/.exec(title[1]);
    if (!dm) { fail(rel, `发布说明标题的日期应写作“（YYYY-MM-DD）”，实际为“${title[1]}”`); continue; }
    if (logText && !logText.includes(`## [${want}] - ${dm[1]}`)) {
      fail(rel, `CHANGELOG 缺少与该发布说明吻合的条目“## [${want}] - ${dm[1]}”`);
    }
  }
}

/* --------------------- 8. 许可证表述一致性 --------------------- */

{
  const lic = src.license;
  if (lic) {
    const first = lic.text.split("\n")[0];
    if (!/CC0 1\.0 Universal/.test(first)) fail(files.license, `首行应声明 CC0 1.0 Universal，实际为 “${first}”`);
    for (const part of ["Statement of Purpose", "2. Waiver", "3. Public License Fallback", "4. Limitations and Disclaimers"]) {
      if (!lic.text.includes(part)) fail(files.license, `缺少 CC0 1.0 原文的“${part}”一节，疑为节选文本`);
    }
  }

  const agpl = read("tools/LICENSE");
  if (agpl) {
    for (const part of ["GNU AFFERO GENERAL PUBLIC LICENSE", "Version 3, 19 November 2007", "13. Remote Network Interaction", "END OF TERMS AND CONDITIONS", "How to Apply These Terms to Your New Programs"]) {
      if (!agpl.includes(part)) fail("tools/LICENSE", `缺少 AGPLv3 原文的“${part}”，疑为节选或替换文本`);
    }
  }

  for (const key of ["readme", "contributing"]) {
    const f = src[key];
    if (!f) continue;
    if (!/CC0 1\.0/.test(f.text)) fail(f.rel, "未写明许可证版本（应出现“CC0 1.0”）");
    if (!/\]\(LICENSE\)/.test(f.text)) fail(f.rel, "缺少指向 LICENSE 的链接");
  }

  const rd = src.readme;
  if (rd) {
    for (const kw of ["只是设定描述", "不可撤销", "第 4(a)"]) {
      if (!rd.text.includes(kw)) fail(rd.rel, `README 缺少许可证边界说明“${kw}”（AGPL 仅为设定描述、CC0 放弃不可撤销、不授予商标专利权）`);
    }
    for (const kw of ["AGPL-3.0-or-later", "并不影响独立创作的设定文本", "大段复制", "实质性复制", "保持 CC0", "](tools/LICENSE)", "](tools/README.md)"]) {
      if (!rd.text.includes(kw)) fail(rd.rel, `README 缺少 tools 与设定文本的许可证边界说明“${kw}”`);
    }
    const q6 = sectionsOf(rd.text).find((s) => s.title.startsWith("Q6："));
    if (!q6) fail(rd.rel, "README 缺少 Q6（参考设定创作与 tools 许可证边界）");
    else {
      for (const kw of ["不会让你的作品受到", "不实质性复制", "代码、注释或文档", "不能只看字数", "Q4.1"]) {
        if (!q6.body.includes(kw)) fail(rd.rel, `README Q6 缺少许可证边界说明“${kw}”`);
      }
    }
  }

  const ct = src.contributing;
  if (ct) {
    for (const kw of ["AGPL-3.0-or-later", "并不影响独立创作的设定文本", "大段复制", "实质性复制", "保持 CC0", "](tools/LICENSE)", "](tools/README.md)"]) {
      if (!ct.text.includes(kw)) fail(ct.rel, `CONTRIBUTING 缺少 tools 与设定文本的许可证边界说明“${kw}”`);
    }
  }

  const tr = src.toolsReadme;
  if (tr) {
    for (const kw of ["AGPL-3.0-or-later", "并不影响独立创作的设定文本", "大段复制", "实质性复制", "保持 CC0", "CC0 1.0", "](LICENSE)", "](../LICENSE)"]) {
      if (!tr.text.includes(kw)) fail(tr.rel, `tools/README 缺少许可证边界说明“${kw}”`);
    }
  } else {
    fail("tools/README.md", "缺少 tools 目录的许可证说明");
  }

  const toolDir = resolve(root, "tools");
  const toolSources = existsSync(toolDir) ? readdirSync(toolDir).filter((name) => name.endsWith(".mjs")).sort() : [];
  for (const name of ["check-consistency.mjs", "self-test.mjs"]) {
    if (!toolSources.includes(name)) fail(`tools/${name}`, "缺少工具源码文件");
  }
  for (const name of toolSources) {
    const rel = `tools/${name}`;
    const t = read(rel);
    if (t === null) continue;
    const head = t.split("\n").slice(0, 8).join("\n");
    if (!head.includes("SPDX-License-Identifier: AGPL-3.0-or-later")) {
      fail(rel, "工具源码缺少 SPDX-License-Identifier: AGPL-3.0-or-later 文件头");
    }
    if (!head.includes("SPDX-FileCopyrightText: 2026 MarchBeta2087")) {
      fail(rel, "工具源码缺少 SPDX-FileCopyrightText: 2026 MarchBeta2087 版权行");
    }
  }

  for (const { rel, text } of Object.values(src)) {
    if (/公有领域贡献/.test(text)) fail(rel, "术语应统一为“公有领域让渡”");
  }
}

/* ------------------------------ 输出 ------------------------------ */

export { errors, warnings, root };

if (isMain) {
  console.log("群星中学设定仓库一致性校验");
  console.log(`仓库根目录：${root}`);
  console.log(`检查文件：${Object.values(src).map((s) => s.rel).join(", ")}`);
  if (warnings.length) {
    console.log(`\n提示 ${warnings.length} 条：`);
    console.log(warnings.slice(0, 40).join("\n"));
    if (warnings.length > 40) console.log(`  …另有 ${warnings.length - 40} 条`);
  }
  if (errors.length) {
    console.log(`\n错误 ${errors.length} 条：`);
    console.log(errors.join("\n"));
    console.log("\n校验未通过。");
    process.exit(1);
  }
  console.log(`\n校验通过（0 错误，${warnings.length} 提示）。`);
}
