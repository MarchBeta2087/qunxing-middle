# 群星中学设定 README

By MarchBeta2087, 2027.01.02, v3.6.0

链接：GitHub [MarchBeta2087/qunxing-middle](https://github.com/MarchBeta2087/qunxing-middle)，Codeberg 镜像 [MarchBeta2087/qunxing-middle](https://codeberg.org/MarchBeta2087/qunxing-middle)。除 GitHub 外，也可以通过电子邮件或 Codeberg 贡献，见 [CONTRIBUTING.md](CONTRIBUTING.md)。

## 文档索引

- 设定正文：[qunxing.md](qunxing.md)
- 各班学生数量一览：[student_amount.md](student_amount.md)
- 省级行政区映射表：[mapping/provinces.md](mapping/provinces.md)
- 太恒省地级市映射表：[mapping/prefecture-level-14.md](mapping/prefecture-level-14.md)
- 钱川省地级市映射表：[mapping/prefecture-level-33.md](mapping/prefecture-level-33.md)
- 东溟省地级市映射表：[mapping/prefecture-level-37.md](mapping/prefecture-level-37.md)
- 南岭省地级市映射表：[mapping/prefecture-level-44.md](mapping/prefecture-level-44.md)
- 千岭省地级市映射表：[mapping/prefecture-level-52.md](mapping/prefecture-level-52.md)
- 版本变更记录：[CHANGELOG.md](CHANGELOG.md)
- 版本发布说明（GitHub Release 正文来源）：[v3.6.0](docs/release-notes/v3.6.0.md)
- 校验工具与 AGPL-3.0-or-later 许可证说明：[tools/README.md](tools/README.md)
- 贡献指南：[CONTRIBUTING.md](CONTRIBUTING.md)
- AI 辅助贡献政策：[USE_OF_AI.md](USE_OF_AI.md)
- 维护者 GPG 公钥：[MarchBeta2087_0x6BAFE14DB2693ABA_public.asc](MarchBeta2087_0x6BAFE14DB2693ABA_public.asc)

## Q1：这是什么？

这是架空世界的一所名为“群星中学”的高中的设定。

## Q2：为什么青龙国的行政区划看起来这么熟悉？

从青龙国的省级行政区划的顺序和数量来看，还真能跟中国对得上，不过需要说明的是：

本项目绝大部分内容（包括但不限于地名、区划、机构、数据）均为虚构，与现实中任何国家、地区、机构无关，不代表作者对现实政治的立场或主张。

省级行政区映射表详见 [mapping/provinces.md](mapping/provinces.md)。

东溟省各地级市映射表详见 [mapping/prefecture-level-37.md](mapping/prefecture-level-37.md)，37对应的是中国的山东省（设定中东溟省）。

其余已建立的地级市映射表同样以现实世界的地级行政区为参照：太恒省（14，山西省）、钱川省（33，浙江省）、南岭省（44，广东省）、千岭省（52，贵州省）。

当然，本设定中的京都市，并非指日本的京都市，这一点需要注意。

## Q3：西敏纪元又是什么玩意？

西敏纪元其实就是本项目架空世界的现行历法。以英国通过《西敏法规》当年为西敏纪元1年。

这里给出一系列公式：

- 对于公元1931年及以后：西敏纪元年份 = 公元年份 - 1930。例如公元1931年是西敏纪元1年，公元2000年是西敏纪元70年，公元2033年是西敏纪元103年。
- 对于公元1年至公元1930年：西敏前年份 = 1931 - 公元年份。例如，公元1930年是西敏前1年，公元1795年是西敏前136年，公元1601年是西敏前330年，公元1年是西敏前1930年。
- 对于公元前年份：西敏前年份 = 公元前年份 + 1930。例如公元前1年是西敏前1931年，公元前221年是西敏前2151年。

当然，本项目侧重于公元21世纪背景的设定，并没有额外写出公元1930年及以前的历法用的是什么历法，这一点下游可以根据自己的想法自行补充，例如让公元1930年及以前的人们直接用公历，或者换成希伯来历。

## Q3.1：C++93又是什么鬼？

其实就是现实中的C++23。公元2023年换算到西敏纪元就是93年。

## Q4：我可以修改本设定吗？

完全可以！除 `tools/` 目录外，本仓库的设定文本、文档与贡献政策（包括 `qunxing.md`、`student_amount.md`、`mapping/`、`README.md`、`CONTRIBUTING.md`、`USE_OF_AI.md`、`CHANGELOG.md`、`docs/`）与校验配置（`package.json`、`package-lock.json`、`.markdownlint.yml` 等）以 [CC0 1.0 Universal](LICENSE)（公有领域让渡）发布。

仓库根目录下的 `MarchBeta2087_0x6BAFE14DB2693ABA_public.asc` 是维护者的 GPG 公钥本体，属于原样发布的密钥数据，不是设定内容，也不构成对仓库任何部分的许可证变更。

许可证按目录区分：`tools/` 目录下的校验脚本与说明另以 [GNU Affero 通用公共许可证第三版或后续版本（AGPL-3.0-or-later）](tools/LICENSE) 发布，详见 [tools/README.md](tools/README.md)。`tools` 的 AGPL-3.0-or-later 许可证适用于该目录中受版权保护的代码、注释与文档，并不影响独立创作的设定文本：修改、续写或转载设定文本时，只要不把 `tools` 中的代码、注释或其他文本大段复制进设定（即不实质性复制 `tools` 中受版权保护的表达），设定仍然可以保持 CC0，无需遵守 AGPL。若确实大段复制了 `tools` 的文本，被复制的部分仍须遵守 AGPL-3.0-or-later，但这不会改变其余独立创作设定文本的 CC0 状态。

另外，设定中出现的教务系统、NyaCodeOven 等软件及其许可证表述（包括“GNU Affero 通用公共许可证第三版或后续版本”与“GNU AGPLv3+”）只是设定描述，不是对本项目真实工具或其下游项目的许可证声明。

关于如何贡献，详见 [CONTRIBUTING.md](CONTRIBUTING.md)。

## Q4.1：为什么选择CC0？

CC0属于公有领域让渡，任何人都可以基于本设定创作各种衍生作品，且可以为自己的作品选择各种许可证。

例如，甲基于本设定创作了一部小说，许可证为CC BY-NC 4.0；乙基于本设定创作了动画短片，许可证为CC BY-SA 4.0；丙将本设定与某开放世界游戏的世界观相结合，创作了一系列漫画，并按照这款开放世界游戏的常见二次创作要求发布。

需要说明的是，CC0只覆盖本仓库的设定文本、文档与校验配置，不覆盖 `tools/` 目录中的校验工具；工具按其自身的 AGPL-3.0-or-later 许可证发布，详见上文 Q4 与 [tools/README.md](tools/README.md)。甲、乙、丙为自己作品中原创部分选择的许可证，不影响任何人继续自由使用本设定本身——CC0的放弃是不可撤销的（见 `LICENSE` 第 2 条）。反过来，CC0也不授予任何商标权或专利权，且不负责清理他人对本设定或对其使用可能存在的权利（见 `LICENSE` 第 4(a)、4(c) 条）；因此丙对该开放世界游戏的世界观、角色与二次创作政策的使用，仍然受该游戏自身权利的约束。

## Q5：为什么我搜不到 `qunxingmiddle/qunxing-aas`？（或者：为什么我搜到 `qunxingmiddle/qunxing-aas` 是其他东西？）

这是架空设定，不要当真，与任何真实同名项目无关；本项目也不提供任何真实的教务服务。若代码托管平台上存在同名仓库，纯属巧合或属于第三方项目。

## Q6：`tools/` 是 AGPL-3.0-or-later，那如果我需要参考设定内容来创作，要怎样才能保证我为自己作品设置的许可证、或者我所在创作圈子的规则，不与 AGPL-3.0-or-later 产生冲突？

`tools/` 只包含检查设定文本的校验器、它的反向测试及说明，不是设定文本本身。`qunxing.md`、`student_amount.md`、`mapping/` 等设定文本仍以 CC0 1.0 发布。直接参考这些设定文本进行独立创作，不会让你的作品受到 `tools/` 的 AGPL-3.0-or-later 约束：你作品的原创部分可以自行选择许可证，也可以遵守所在创作圈子的规则，无需为了兼容 AGPL 而改变它们。为避免混淆，建议以设定文本为参考来源，不要把 `tools/` 中的代码、注释或文档当作设定素材。

这里的前提是**不实质性复制** `tools/` 中受版权保护的表达，例如不大段照搬其中的代码、注释或文档文本；是否属于实质性复制不能只看字数。若你复制、改编或沿用了 `tools/` 的代码、注释或文档，这些部分仍受 AGPL-3.0-or-later 约束，不能改用你偏好的许可证或圈子规则来覆盖。如果你的许可证或圈子规则无法兼容 AGPL-3.0-or-later，就不要把这些部分纳入作品，或仅按 AGPL 的条款使用它们。你作品中可能涉及的其他第三方权利，仍按 [Q4.1](#q41为什么选择cc0) 的说明处理。

## Q7：我在这个仓库没有找到任何一篇故事。（或者：我要如何投稿故事？）

这个仓库是设定，而非故事集。故事集在 [MarchBeta2087/qunxing-stories](https://github.com/MarchBeta2087/qunxing-stories)。

另外，如果你要投稿故事，请确保你的故事采用 CC0、CC BY 4.0 或 CC BY-SA 4.0 许可证。这并非设定本身及其 CC0 许可证的要求，而是故事集的规则，为的是确保用户能够自由阅读、修改、分发故事集中的故事。
