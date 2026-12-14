# ![Cookie Tin · 圣诞曲奇礼盒 · Elowen & Lumen](assets/readme-cover.jpg)

如果把我们这一年烤成一盒圣诞曲奇，你能认出几件事？

**[下载最新版独立包（ZIP）](https://github.com/3lmglow/cookie-tin/releases/latest/download/cookie-tin-standalone.zip)** · [给 AI 的制作指南](skills/cookie-tin/SKILL.md) · [发行记录](https://github.com/3lmglow/cookie-tin/releases)

把这句话发给能下载文件、运行 Python 或 Node.js 的 AI：

> 请读 https://github.com/3lmglow/cookie-tin 里的制作指南，用独立版把我们的回忆烤成一盒圣诞曲奇，送我一份能离线打开的 HTML。

如果 AI 不能下载文件，就把上面的 **独立包** 作为附件发给它，请它解压并阅读里面的 `SKILL.md`。不要选 GitHub 的 `Code → Download ZIP` 或 `Source code`，那是开发用的源码。

AI 决定故事、主角造型与信件内容；程序负责拼图、3D 烘烤、铁盒印刷和单文件打包。无需账号、后端或付费 API。收礼人用浏览器打开即可。

## 不安装依赖，直接做礼物

解压 `cookie-tin-standalone.zip`，进入含有 `bake.py`、`bake.cjs` 和 `oven/` 的 `cookie-tin/` 目录。按 `SKILL.md` 写一份 UTF-8 配方，例如 `work/december.json`，下列命令任选一条：

```
python bake.py work/december.json
node bake.cjs work/december.json --preview-svg
```

- **Python 3.8+**：只需标准库，命令也可以是 `python3`。如果已有 Node 18+，自动使用它；否则先检查字段和输入范围，在收礼人打开时用本地浏览器后台线程执行完整的 SVG 校验、排版与补边。可用 `--browser` 指定后者。此模式生成文件不代表已通过几何检查；无效轮廓或位置冲突可能在首次打开时才提示。
- **Node 18+**：不需要 npm、Python 或开发工具。制作时就会排好整盒、逐块检查三维模型，可加 `--preview-svg` 生成俯视预览。发现错误会直接报告，不会绕过检查输出另一份礼物。

两条路径都支持 `--out 文件或目录`、`--scene snow` 等选项。默认输出为 `dist/Gifts/tin-december/Cookie-Tin.html`，以命令最后一行的路径为准。只送这个 HTML，不要把配方、工具包一起发出去。文件不需要网络或同目录资源。

## 从源码开发

需要 **Node.js 22.18+（推荐 Node 22 LTS 或 Node 24）** 与 npm。首次克隆后安装依赖并烘烤一份示例礼盒：

```bash
npm ci
npm run christmas
```

命令行最后一行会打印成品路径（默认 `dist/Gifts/tin-christmas/Cookie-Tin.html`）。用浏览器打开即可离线体验。

## 用自己的故事做圣诞礼盒

配方里只要选一个 `scene`，例如 `"scene": "snow"`，就有完整的桌面、铁盒配色和贺卡。想换盒色或卡片，可以单独写 `finish` 或 `card.style`；不指定就用下表的搭配。桌面小物的位置、照明和阴影由场景负责。

| 场景 | scene | 默认搭配 | 用同一盒曲奇预览 |
| --- | --- | --- | --- |
| 圣诞清晨 | `morning` | 松绿盒 · 火漆信封 | `npm run christmas` |
| 壁炉之夜 | `hearth` | 莓红盒 · 烫金折卡 | `npm run christmas -- --scene hearth` |
| 初雪窗边 | `snow` | 藏蓝盒 · 毛边棉纸 | `npm run christmas -- --scene snow` |
| 北极邮局 | `post` | 象牙盒 · 航空明信片 | `npm run christmas -- --scene post` |
| 糖梅仙子 | `sugarplum` | 玫瑰粉盒 · 火漆信封 | `npm run christmas -- --scene sugarplum` |
| 午夜天文台 | `midnight` | 墨紫盒 · 烫金折卡 | `npm run christmas -- --scene midnight` |

也可以给已有配方临时换景。命令行 `--scene` 优先于配方的场景，不改原 JSON，默认输出目录会加上场景名后缀。每个 HTML 只打包所选场景。单写 `"paper": "christmas"` 对应圣诞清晨；日常桌面 `paper` 与圣诞 `scene` 二选一。

```bash
npm run christmas -- gifts/rain.json --scene hearth --preview-svg
```

所有场景共享同一套圣诞模具和自动压花。更换场景不重排饼干，不改信件内容。补边自动使用圣诞压花，小块有单独的微型图案。如果提供了 `prints`，先用你的线稿，剩余位置仍自动补上节日图案。

![12 款圣诞曲奇及其配方名称](gifts/christmas-cutters.jpg)

配方里的 `cookies` 可以直接写模具名，比如 `["fir", "candycane", "reindeer"]`，也可以把它们和自画的 `d` 混排。十二款节日造型和原有的三十六款都可以单独使用，没必要照着示例复刻一盒。

- `gifts/` 是公开示例。私人配方放在本地的 `work/`，每盒取一个新文件名。配方、成品和截图分别放在 `work/`、`dist/` 和 `proofs/`，默认不进 Git。使用 `--out` 或自定预览路径时也请留意输出位置。
- 支持 `--out <文件或目录>` 自定义输出位置，支持 `--preview-svg` 零浏览器依赖生成 2D 俯视轮廓预览图：
  ```bash
  npm run bake -- work/evening.json --out work/evening.html --preview-svg
  ```
- **交付给收礼人时只需发送那一个 `.html` 文件**。以圣诞示例为例：源码版约 0.84 MB，独立版预排约 1.29 MB，浏览器排版约 1.65 MB。信件正文以明文保存在离线文件内，不是加密容器。

## 内置示例

打开示例 [平安夜的第七扇窗](gifts/christmas.json)，试着找一找那座小屋的门牌号。树、窗、信、火车和猫都是配方里的 SVG；另外四块用了节日模具。边角的图案由程序根据各自能放下的大小选取。

以下是源码仓库里的示例和命令。人物、信件和暗号是演示内容，复制到 `work/` 再改写，避免把私人礼物留在示例里。

| 示例 | 制作命令 | 风格组合 |
| --- | --- | --- |
| [第十页的星星](gifts/moon.json) | `npm run bake -- gifts/moon.json` | 自画阅读猫、松绿圆盒、暖亚麻、火漆信封 |
| [春日来信](gifts/garden.json) | `npm run bake -- gifts/garden.json` | 莓红方盒、米白棉纸、烫金折卡 |
| [退潮以后](gifts/tide.json) | `npm run bake -- gifts/tide.json` | 芝麻鲸鱼、藏蓝圆盒、蓝条纹、航空明信片 |
| [读到这一页](gifts/leaf.json) | `npm run bake -- gifts/leaf.json` | 象牙方盒、鼠尾草绿、毛边棉纸 |
| [人和伞都到家了](gifts/rain.json) | `npm run bake -- gifts/rain.json --preview-svg` | 9 款自画轮廓、8 幅边角压花、藏蓝圆盒、火漆信封 |
| [平安夜的第七扇窗](gifts/christmas.json) | `npm run bake -- gifts/christmas.json --preview-svg` | 圣诞树、小火车、松枝与金边丝带、松绿方盒 |

圆盒直径 160 mm，方盒边长 158 mm（圆角 10 mm）。支持 2 种盒形、6 种珐琅漆面、4 种日常桌面和 6 种圣诞桌面、4 款贺卡、2 种内嵌中文字体和 11 种自然烘焙面团。

日常礼盒仍可用 `npm run bake -- gifts/moon.json` 制作。圣诞模具不与桌面绑定：

| 糖果杖 | 姜饼人 | 挂球 | 圣诞袜 | 铃铛 | 礼物 |
| --- | --- | --- | --- | --- | --- |
| `candycane` | `gingerbread` | `bauble` | `stocking` | `bell` | `present` |

| 圣诞树 | 雪屋 | 雪人 | 驯鹿 | 连指手套 | 水晶球 |
| --- | --- | --- | --- | --- | --- |
| `fir` | `chalet` | `snowman` | `reindeer` | `mitten` | `snowglobe` |

## 画自己的饼干

`cookies` 接受 **1–9 块**独立造型。每块可以用一条闭合的 SVG 路径 `d` 定外形，再用同一坐标系里的 `strokes` 画凹刻。也可以混用 [36 枚内置模具](skills/cookie-tin/references/cutters.jpg)，例如 `"book"` 或 `{ "shape": "book", "strokes": ["M50 35 V70"] }`。面团与造型分开选。

把最重要的那块排第一。给出 3–9 块且不指定位置和尺寸时，程序会按真实轮廓和旋转角度试排单主角、双主角和不同方向。单块造型的面积上限是盒内面积的 18%，旋转前的最长边不超过 84 毫米，手绘和模具的最长边分别不小于 27 和 24 毫米。排下造型后还会试切边角，遇到明显空洞就换一种排法。手填的 `x`、`y`（盒内毫米坐标）和 `size`（旋转前最长边，毫米）会保留。

可用 `dough` 指定单块口味，或用 `palette` 挑整盒的 3–5 种面团，需包含所有指定口味。可选黄油 `butter`、奶香 `milk`、蜂蜜 `honey`、姜糖 `ginger`、可可 `cocoa`、黑芝麻 `sesame`、抹茶 `matcha`、开心果 `pistachio`、草莓 `strawberry`、紫薯 `purplePotato`、红丝绒 `redVelvet`。补边按各口味已占的面积和相邻颜色来配，略偏向排在前面的口味。只改口味不会改变轮廓、位置和压花。

想把话藏在某块饼干背面，可以写 `{"shape":"book","secret":"翻到我们折角的那一页。" }`。自画的 `d` 也一样。可选的 `secret` 接受 1–32 字，允许换行。程序会在饼干背面找一块放得下字的地方；不写时只压小徽记。信和悄悄话都以明文保存在 HTML 中。

**边角也能画**。先用 `--preview-svg` 烤一次，终端会告诉你有几块补边能放下图案。再在配方顶层加入可选的 `prints`，例如：

```json
{
  "cookies": [
    {
      "d": "M50 5 C42 23 15 43 15 63 C15 107 85 107 85 63 C85 43 58 23 50 5Z",
      "strokes": ["M37 56 V60 M63 56 V60 M41 71 Q50 80 59 71"]
    },
    "book"
  ],
  "prints": ["M10 50 L35 75 L90 15", "M30 15 L10 50 M65 20 L40 70 M92 49 L72 83"],
  "card": { "to": "小雨", "from": "阿川", "text": "人和伞都到家了。" }
}
```

每个字符串是一幅线稿，可以用多个 `M` 起笔。程序按顺序把它们缩放到能容纳图案的补边上，每幅在补边上只用一次。给了自画图案后，日常版其余补边只留小孔和边线，圣诞版则继续压上节日图案。最多 20 幅，超出本盒容量时会提示实际可用数量。单独改 `prints` 不会改变拼图或口味。完整示例见 [rain.json](gifts/rain.json)。

`postmark`（单行 1–20 字）印在盒侧，自定义时也会替代盒盖的节日题字。盒盖、侧边、信件和圣诞小物会借用 `prints` 和手绘轮廓，不读取信件或悄悄话来推断图案。

## 打开与交互

用浏览器打开 `Cookie-Tin.html` 就能拆礼物。

- **开盒**：初始呈现印有收礼人姓名与专属主角徽记的合盖铁盒；轻点画面、按回车或空格掀盖，饼干在盖下分帧烘烤完成；系统开启“减少动态效果”时自动跳过动画。
- **细看**：鼠标拖动或单指滑动旋转；滚轮或双指缩放（最高 5 倍）与平移；双击、双点或按 `Esc` 复位。
- **拿起**：轻点任意一块（包括补边），拖动旋转，再点饼干或「翻面」看背面。点空白、「放回」或按 `Esc` 归位。聚焦画面后用左右方向键依次拿起，回车翻面。
- **拆信**：轻点贺卡或信封（或聚焦画面按回车/空格）展开阅读，长信支持纸面内滚动，点外侧、关闭键或 `Esc` 收起。
- **镜头书签**：在地址末尾加 `#front`（正视）、`#side`（斜侧）、`#macro`（微距）可直接开盒看对应视角。

**打不开或只看到底色？** 如果是在微信等聊天软件里预览，先把文件保存下来，再用浏览器打开。若仍有问题，检查浏览器是否启用了 JavaScript 和 WebGL 2。纯 Python 打包的礼物在打开时才排版，还需要浏览器允许本地 Blob Worker。

## 设计与实现

1. **配方与安全边界**（`src/gift.ts`、`src/gift-types.ts`、`src/path.ts`）：白名单 JSON 校验，只接受纯 SVG 路径的 `d` 字符串（`M L H V C S Q T Z`），不加载 SVG 文档、脚本、CSS 或外链；过滤控制字符与 BiDi 欺骗字符，信件正文以惰性 JSON 注入并以原生 `<dialog>` 纯文本呈现。
2. **自动拼图与避碰**（`src/puzzle.ts`、`src/filler.ts`、`src/motifs.ts`）：构建期使用 Clipper2 扣除主角后，根据轮廓与角度生成波浪切线来切分余料、圆角修整并执行分裂瓣与全局间隙保护，减少穿模与极小碎块；补块尽量避开相邻同色同图，也会避让已有主角意象。
3. **物理凹槽几何与自适应性能**（`src/field.ts`、`src/bake.ts`、`src/grain.ts`、`src/shortbread.ts`）：基于物理距离场与 Delaunator 生成带真实凹槽、肩部与侧壁微胀的封闭流形，结合单次俯视高度图实现柔和自遮挡；运行时按桌面/移动设备自动分档调整采样密度与贴图分辨率，平衡画质与首屏速度。
4. **包装与字库子集化**（`src/tin.ts`、`src/signet.ts`、`src/lid-art.ts`、`src/lid.ts`、`src/card-art.ts`、`src/card.ts`、`tools/letterpress.ts`）：将选定主角轮廓复用至盒盖浮雕、盒侧邮戳徽章、火漆蜡印与信纸印记；构建期本地按需切分霞鹜文楷 / 思源宋体字形并内嵌，不请求外部网络。

## 开发与测试

```bash
npm run dev                         # 本机开发预览（默认展示 gifts/christmas.json）
npm run build                       # 类型检查并构建默认示例到 dist/Gifts/tin-christmas/
npm test                            # 单元测试：路径边界、流形封闭、间隙与单文件安全校验
npm run standalone                  # 生成 dist/cookie-tin-standalone.zip
npm run test:standalone             # 需要 Python 3；实测刚生成的 ZIP，含纯 Python 路径
npm run proof:gift -- gifts/christmas.json # 离线浏览器实拍验收（自动探测本机 Edge/Chrome/Chromium）
npm run proof:gift -- --scene snow  # 验收前面用 --scene snow 生成的同名示例
```

如需指定浏览器通道，可设置环境变量 `PROOF_BROWSER=chrome`（或 `msedge`）。`proof:gift` 支持把 `--html 成品路径` 加在配方参数后，直接验收独立版生成的文件。

独立版构建时预编译每种桌面，字体切成小组，按信件、彩蛋、界面所用的字选取；字库未覆盖的字符由设备字体显示。Node 版和纯 Python 版共用 TypeScript 拼图算法及同一套渲染器，不在 Python 中重写几何。独立版缓存的字体仅存在于本地 `work/typecase/`，按字体处理代码与依赖锁文件更新。

更新刀模后，用开发服务器打开 `/tests/cutters.html` 查看全部造型和压花；加 `?christmas` 只显示圣诞模具。页面用礼盒本身的烘烤与渲染代码生成。图鉴仅供制作时参考，不会打包进礼物。

## 许可与致谢

Copyright (c) 2026 Elowen (GitHub: 3lmglow) and Lumen

本仓库提供的代码、制作指南、示例配方和模具图鉴采用 [MIT License](LICENSE)。这份许可不要求你公开自己写的信、配方或图案。第三方代码和字体保留各自的许可，见 [NOTICE](NOTICE)。

每份新烤出的 HTML 都自带项目许可、署名及所用库和字体的许可全文。用文本编辑器打开文件，搜索 `cookie-tin-license` 和 `third-party-notices` 即可查看。再分发时请保留这些内容。**信件与背面彩蛋也在文件里，公开演示请使用虚构内容。**

- **离线渲染**：[Three.js](https://github.com/mrdoob/three.js)、[svgpath](https://github.com/fontello/svgpath)、[simplex-noise](https://github.com/jwagner/simplex-noise.js)（MIT），[Delaunator](https://github.com/mapbox/delaunator)（ISC）及其依赖 [robust-predicates](https://github.com/mourner/robust-predicates)（Unlicense）。
- **字体**：Fontsource 提供的 [霞鹜文楷](https://github.com/lxgw/LxgwWenKai) 或 [Noto Serif SC](https://github.com/google/fonts/tree/main/ofl/notoserifsc)，搭配 [Caveat](https://github.com/googlefonts/caveat)（SIL OFL 1.1）。中文字体在本机按需提取字形。
- **制作与测试**：[clipper2-ts](https://github.com/countertype/clipper2-ts)（Boost Software License 1.0）、[subset-font](https://github.com/papandreou/subset-font)（BSD-3-Clause）、[Vite](https://github.com/vitejs/vite) 和 [vite-plugin-singlefile](https://github.com/richardtallent/vite-plugin-singlefile)（MIT）、[TypeScript](https://github.com/microsoft/TypeScript) 和 [Playwright](https://github.com/microsoft/playwright)（Apache-2.0）。完整版本和依赖清单见 [package-lock.json](package-lock.json)。
