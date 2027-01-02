# 贡献指南

感谢你愿意为“群星中学”架空设定项目做出贡献。

## 项目性质

本仓库的主体是一个**架空世界设定文档项目**，并在 `tools/` 目录附有真实的一致性校验工具；它不是对外提供教务服务的软件项目。

- 除 `tools/` 目录外，本仓库的设定文本、文档与校验配置以 [CC0 1.0](LICENSE) 发布。
- `tools/` 目录下的校验脚本与说明另以 GNU Affero 通用公共许可证第三版或后续版本（AGPL-3.0-or-later）发布，全文见 [tools/LICENSE](tools/LICENSE)，说明见 [tools/README.md](tools/README.md)。该许可证适用于 `tools/` 中受版权保护的代码、注释与文档，并不影响独立创作的设定文本：只要不把 `tools/` 的文本大段复制进设定（不实质性复制其中的代码、注释或其他受版权保护的表达），设定仍然可以保持 CC0。
- 设定中出现的教务系统、NyaCodeOven、“GNU AGPLv3+”等内容只是架空设定描述，不是对 `tools/` 或本仓库其他部分的真实许可证声明。

## 贡献即同意相应许可证

提交 Issue、Pull Request、评论或其他贡献时，即表示你同意：

1. 你提交的设定文本、文档等可受版权保护的内容按 **CC0 1.0 Universal** 发布；
2. 你提交到 `tools/` 目录的代码、注释与文档按 **AGPL-3.0-or-later** 发布；
3. 你确认自己有权按相应许可证这样做；
4. 你理解许可证意味着相关版权利益可被他人按对应条款自由使用、修改和再发布：CC0 放弃相关版权利益，AGPL 则要求后续分发与网络使用遵守其条件。

如果你不能接受这一点，请不要提交可受版权保护的内容。

## 可以贡献什么

欢迎以下类型的贡献：

- 错别字、标点、格式、链接修正；
- 设定内部一致性修正；
- 数据表、统计表、映射表修正；
- 学号、邮箱、交通、教务系统等规则说明的补充；
- 新增架空设定、示例、表格或说明；
- 对 README、映射表、索引文件的整理。
- Markdown 格式、校验脚本、lint 规则或 CI 配置的改进。

## 写作与数据规范

贡献时请尽量遵守以下规范：

1. **历法统一**：默认使用西敏纪元，写作“W.E.”或“西敏纪元”。涉及公元换算时，请按 README 中的公式说明。
2. **数据注明截止日期**：修改学生数量、班级数量、毕业生数量等数据时，请注明数据截止日期。
3. **表格保持可读**：新增或修改 Markdown 表格时，保持列对齐和表头清晰。
4. **交叉引用一致**：修改学号规则、班级编号、邮箱规则等内容时，检查相关示例是否需要同步修改。
5. **明确虚构性质**：涉及现实世界映射表时，请理解这是架空设定中的虚构对照，不应用于表达现实政治立场或主张。
6. **京都市说明**：本设定中的“京都市”不是日本京都市，相关说明不要删除或混淆。
7. **不要提交真实个人信息**：不要提交真实姓名、联系方式、身份证号、住址、未公开资料等。
8. **不要提交受版权保护的长文本**：不要复制粘贴他人文章、歌词、代码或其他受版权保护内容，除非你确认有权按相应许可证贡献。
9. **不要擅自更改许可证**：除非维护者明确同意，不要修改 `LICENSE`、`tools/LICENSE`、`tools/README.md` 中的许可证说明或源码的 SPDX 文件头，也不要新增与 CC0 或 AGPL-3.0-or-later 冲突的许可证声明。
10. **不要把 `tools/` 的文本大段复制进设定文本**：`tools/` 以 AGPL-3.0-or-later 授权，引用或修改其中的代码、注释和文档时应保留其许可证与 SPDX 文件头。设定文本提及工具或引用文件名不改变其 CC0 状态，但不得大段照搬 `tools/` 的文本；如需新增或修改 `tools/` 中的工具，请按该目录的 AGPL-3.0-or-later 许可证贡献，不要把真实软件代码放进设定文本目录。

上述第 2、3、4 条（数据截止日期、表格可读、交叉引用）由 `tools/check-consistency.mjs` 自动检查。

## 本地校验

本仓库提供无第三方依赖的一致性校验脚本，并用 markdownlint 检查 Markdown 规范。`tools/` 中的脚本无需安装依赖；markdownlint-cli2 记录在 `package.json` 的开发依赖中，运行需要 Node 22 或以上。

### 一致性校验与反向测试

改动数据表或正文声明后，请先运行：

```sh
node tools/check-consistency.mjs
```

它会检查：

- Markdown 表格的列数一致性与单元格可辨读性（例如一个单元格内不得混排两个数值）；
- 标点与文本卫生（四连破折号、行尾空白、结尾换行、班级编号的半角括号；其他非班级的半角括号只作提示）；
- 设定正文是否残留“（需要补充）”一类的占位标记（CHANGELOG 与发布说明要把清除占位写进历史，不受此条约束）；
- 跨表数据一致性（年段表、原籍省级/地级表、毕业生表、高考占比表、投资表、各班人数表，以及五张地级市映射表的标题、省份对应、现实世界地级行政区名称与顺序、跨表重名）；
- 正文声明与表格推导值是否吻合（学生总数、占比、极值班级、教学楼数量、社团分裂数量算式）；
- 各班人数表注 2 的每一个查表示例：IDX 加行头加数是否等于班级号、示例结论里的班级是否与被查班级一致、按示例写明的毕业年份定位到表格行后人数是否吻合；
- 外校案例的统计口径、截止日期、关键事实与详细程度；
- 新生礼物与礼盒外观、发放领取流程、新生第一课、服务器与群星Laptop 的 GNU Boot／GPLv2 Only 说明、群星Laptop 两代配置与发放对象、保修与升级及硬件列表的中文标点；
- CodeMagicCafe 与 NyaCodeOven 的沿革与规模数据的截止日期，以及 NyaCodeOven、群星教务系统两处“无JS版本”是否沿用同一条 `nojs.` 域名约定；
- 故事集入口与投稿许可证说明（README Q7）、README 文档索引中的映射表入口、交通章节的九条“内部主干道”表述；
- README 版本行、文档索引、CHANGELOG 当前条目与发布说明标题之间的版本一致性；`docs/release-notes/` 下的每一份发布说明还会核对标题版本号是否与文件名一致、标题日期是否与 CHANGELOG 吻合；
- AI 辅助贡献政策（`USE_OF_AI.md`）是否被 README 与 CONTRIBUTING 指向，GPG 公钥文件与文档记录的指纹、密钥 ID 是否吻合，贡献邮箱是否为有效的 `mailto:` 链接，Codeberg 镜像入口是否存在；
- 目录锚点与相对链接是否有效；
- 许可证边界（`tools/LICENSE` 的 AGPL 全文、SPDX 文件头，以及 README、CONTRIBUTING、tools/README 中 AGPL-3.0-or-later 与 CC0 的范围说明）。

脚本报告“0 错误”即可提交。CI（`.github/workflows/docs-check.yml`）会在每次 Pull Request 上依次执行校验脚本与反向测试。

如需确认脚本本身仍然有效（确实能发现问题，而不是静默通过），可运行反向测试：

```sh
node tools/self-test.mjs
```

它只依赖 Node，跨平台可用；会在系统临时目录中复制文档与工具文件，按 `tools/self-test.mjs` 里的 `CASES` 清单逐项植入错误并要求校验脚本全部捕获，同时断言“植入前基线 0 错误”与“复原后复查 0 错误”。它不会改动工作区的任何文件。

### Markdown 规范检查

首次运行前先安装锁定版本的开发依赖：

```sh
npm ci
```

然后运行 markdownlint：

```sh
npm run lint:md
```

该命令对 `**/*.md` 运行 markdownlint-cli2（排除 `node_modules/`、`.git/`、`.local/`），规则配置在 `.markdownlint.yml`：不限制行长（MD013），允许不同版本下重复出现“新增”“变更”“修复”等标题（MD024 只检查同一父标题下的重名），并将加粗短句视作行文而非标题（MD036）。CI 的 `markdownlint` job 会执行同一命令。

也可以运行 `npm test`：它会依次执行一致性校验、反向测试与 markdownlint（首次使用前仍需 `npm ci`）。

## 提交 Pull Request 的流程

1. Fork 本仓库；
2. 新建分支，例如 `fix/student-id-rule` 或 `data/update-103-09-30`；
3. 修改文件，保持提交说明清晰；
4. 按 PR 模板填写变更摘要和检查清单；
5. 提交 Pull Request，等待维护者审阅。

维护者可能会要求补充依据、拆分 PR 或调整表述。维护者保留合并与否的裁量权。

## 发布与版本记录

合并进 `main` 之后，由维护者完成三件事：

1. 核对并补全 `CHANGELOG.md` 中该版本的条目；
2. 在 `docs/release-notes/` 下新增 `vX.Y.Z.md`，作为 GitHub Release 的正文来源；
3. 在合并提交上打 tag 并发布：

```sh
git tag -a vX.Y.Z -m "vX.Y.Z"
git push origin vX.Y.Z
gh release create vX.Y.Z --title vX.Y.Z --notes-file docs/release-notes/vX.Y.Z.md
```

贡献者通常不必改这两处。如果你的 PR 新增了用户可见的设定内容，在 PR 描述里写清要点即可，由维护者整理进上述两个文件。

## 提交 Issue

请优先使用 Issue 模板：

- 设定勘误或一致性问题：使用“设定勘误或一致性问题”模板；
- 数据表、映射表问题：使用“数据或映射表问题”模板；
- 新设定、新内容提案：使用“设定扩展或新内容”模板。

提交前请先搜索是否已有类似 Issue。Issue 中请尽量写明：

- 涉及文件；
- 章节或表格；
- 当前内容；
- 问题描述；
- 建议修改；
- 依据或计算过程。

## 行为准则

请保持基本尊重：

- 不进行人身攻击；
- 不发布骚扰、歧视或恶意内容；
- 不泄露他人隐私；
- 不把架空设定争论上升为现实政治攻击。

## 不确定时怎么办

如果你不确定某项修改是否合适，可以先开 Issue 讨论，不必直接提交 PR。

## 通过邮箱贡献

除了 GitHub，你也可以用电子邮件提交修改：把补丁发到 [pixeltenth9@gmail.com](mailto:pixeltenth9@gmail.com)。

推荐用 `git format-patch` 生成补丁，连同一个简短说明一起发送：

```sh
git checkout -b fix/student-id-rule
# ...修改并提交...
git format-patch main --stdout > v3.6.0-email.patch
```

维护者会用 `git am` 把它并入仓库，因此补丁的提交说明和作者信息会保留。不便使用 Git 时，直接附上修改后的文件或写明“哪个文件、哪一节、原文改成了什么”也可以。

如果希望别人能验证你的邮件确实出自你手，可以用下面这把密钥沟通：

- GPG 指纹：`6083E48526191A0AD8AD0F3C6BAFE14DB2693ABA`
- 公钥文件：[MarchBeta2087_0x6BAFE14DB2693ABA_public.asc](MarchBeta2087_0x6BAFE14DB2693ABA_public.asc)

## 通过 Codeberg 贡献

本仓库在 Codeberg 上有镜像：<https://codeberg.org/MarchBeta2087/qunxing-middle>。Codeberg 端的 Issue 与 Pull Request 同样会被处理；设定内容、许可证和本指南对两个平台一并适用，不必在两边重复提交同一个 PR。

需要注意的是，CI 目前只在 GitHub 端运行（见 `.github/workflows/docs-check.yml`）。从 Codeberg 提交 PR 时，请在本地先跑一遍 `node tools/check-consistency.mjs`、`node tools/self-test.mjs` 与 `npm run lint:md`。

## 关于 AI 辅助贡献

本仓库对是否使用 AI 辅助贡献的政策见 [USE_OF_AI.md](USE_OF_AI.md)。简而言之：允许用 AI 订正错误、检查问题、补充内容、编写脚本与 `CHANGELOG.md`，但不接受不经判断、直接从 AI 输出抄写大段内容。
