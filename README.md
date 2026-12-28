# 深海声呐节拍（节奏音游 · 困难）

一道完整的 Visual Coding 网页游戏题：原始需求、输入素材、参考成品、rubric 四部分齐全。
原创三轨环形判定节奏音游：长按滑条、连击倍率、血量结算，
声音全部由 WebAudio 代码合成，无音频文件、无第三方素材。

## 四部分

| 部分 | 路径 |
| --- | --- |
| 1. 原始需求 | `01-requirements/原始需求.md`（三轮演进） |
| 2. 输入素材 | `02-inputs/谱面与音色参数.json`、`02-inputs/设计说明.md` |
| 3. 参考成品 | `03-reference/`（index.html + style.css + app.js + chart.js + test.js） |
| 4. 验收 rubric | `04-rubric/验收rubric.md` |

## 运行参考成品（干净环境，无构建、无依赖）

任选其一：

- 直接用浏览器打开 `03-reference/index.html`，点「开始」；
- 或 `cd 03-reference && python3 -m http.server 8000` 后访问 http://127.0.0.1:8000/ 。

操作：键盘 D / F / J 对应左 / 中 / 右轨，长条音符按住不放；
手机点按 / 按住轨道。判定 Perfect ≤50ms、Great ≤100ms、Good ≤150ms。

## 与原始需求逐条对应

| 原始需求 | 实现 |
| --- | --- |
| 三轨环形判定区 | `app.js` 三轨 + 底部判定环，声呐扩散环背景 |
| 长按滑条、提前松手 Miss | `app.js` holding 状态机，尾部 150ms 容差 |
| 键盘 D/F/J + 触摸 | keydown/keyup 与 pointer 事件共用 press/release |
| WebAudio 合成、无音频文件、音画同钟 | `app.js` scheduleAudio 预排合成音，AudioContext 为唯一时钟 |
| 谱面 ≥110 音符、长按 ≥15、BPM 112 | `chart.js` 固定种子生成，实测 119 / 17 |
| 连击倍率（10 连击 +1、上限 4） | `chart.js` multiplier，HUD 显示 |
| 血量与提前结算 | `chart.js` applyHp，血量 0 结算 |
| 暂停/继续/重开/结算页 | 按钮 + 结算区（分数/最大连击/四档计数） |
| 375px 无横向滚动、连击不遮判定区 | CSS max-width 布局，连击大字画画布上部 |

## 验证

```bash
cd 03-reference && node test.js
```

预期要点：noteCount 119（≥110）、holdCount 17（≥15）、
judge 边界 50/100/150ms 分档正确、倍率与血量钳制正确，
最后打印 `ALL TESTS PASSED`。实测记录见 `验证记录.md`。

## 来源与授权

需求文本、谱面规则、设计说明与全部代码均为本仓库原创，
不含真实生产数据、有效凭证、个人隐私或第三方受限内容，无第三方素材。
以 MIT 许可证（见 `LICENSE`）授权使用、复制、修改与再分发，
覆盖 AI 模型训练与评测并允许改写加工。
