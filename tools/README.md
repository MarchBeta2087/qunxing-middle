# tools 目录说明

本目录存放“群星中学”设定仓库的维护工具：

- [`check-consistency.mjs`](check-consistency.mjs)：无第三方依赖的一致性校验脚本；
- [`self-test.mjs`](self-test.mjs)：向临时副本植入错误、检验校验器能否捕获的反向测试。

## 许可证

本目录中的代码、注释与文档以 **GNU Affero 通用公共许可证第三版或后续版本（AGPL-3.0-or-later）** 授权，许可证全文见 [LICENSE](LICENSE)。各 `.mjs` 文件开头带有 `SPDX-License-Identifier: AGPL-3.0-or-later` 与版权行。

AGPL-3.0-or-later 适用于 `tools/` 目录中受版权保护的代码、注释与文档，并不影响独立创作的设定文本。`qunxing.md`、`student_amount.md`、`mapping/`、README、CONTRIBUTING、CHANGELOG、docs 等 `tools/` 之外的内容仍按根目录 [CC0 1.0 Universal](../LICENSE)（公有领域让渡）发布。

修改设定文本不需要遵守 AGPL：只要不把 `tools/` 的文本大段复制进设定，也就是不实质性复制其中的代码、注释或其他受版权保护的表达，设定文本仍然可以保持 CC0。如果确实大段复制了 `tools/` 的文本，被复制的部分须按 AGPL-3.0-or-later 使用，但这不会改变其余独立创作的设定文本的 CC0 状态。

设定正文里关于群星教务系统、NyaCodeOven 等软件采用“GNU AGPLv3+”的描述是架空设定的一部分，和本目录真实工具的许可证是两件事。
