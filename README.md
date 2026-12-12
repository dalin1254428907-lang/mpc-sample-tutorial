# MPC Sample 图文教程

面向 Akai Professional MPC Sample 的中文新手教程和练习站。

- [在线首页](https://dalin1254428907-lang.github.io/mpc-sample-tutorial/)
- [开始跟打](midi-loop/index.html)：先练军鼓第 2、4 拍，再练三件鼓的 Boom Bap。可以用键盘或触屏，接上真机后也能用 USB MIDI。
- [硬件图解](chapters/01-functions.html)：从开机、试音和录第一段 beat，到采样、加效果与保存。
- [音频分析](audio-lab/index.html)：拖入一段鼓循环，估 BPM、查看鼓击候选和节奏格，不上传文件。混音中重叠的声音只能估计，不等于拆轨或原鼓组。分析出的单小节可以带入跟打练习，不携带原音频。

## 继续学习

[够用的乐理](chapters/01c-music-theory.html) · [一起写 Beat](chapters/02-drums-and-beats.html) · [采样与节奏](chapters/03-sampling-tempo-styles.html) · [节奏网格实验室](chapters/03c-beat-grid-lab.html) · [按键与界面速查](chapters/04-controls-reference.html) · [术语表](chapters/05-glossary.html)

## 真机跟打

用能传数据的 USB 线连接电脑，建议用桌面 Chrome / Edge，从 HTTPS 打开网页。机器上按住 **SHIFT** 再按 **PAD 8**，把 **MIDI Port** 设为 **USB**，**Pad MIDI Out** 设为 **Always**。网页点击连接，照提示敲军鼓、底鼓、踩镲三个垫即可。只接 MIDI 输入就能评分；把网页示范发回机器出声是可选功能，需另开 **Pad MIDI In**。详见 [Akai MIDI 设置](https://www.akaipro.com/guides/mpc-sample/midi_configuration.htm)。

## 本地预览与发布

无需安装构建依赖。仓库是静态 HTML/CSS/JS，并使用 `.nojekyll`。在仓库根目录运行：

```sh
python3 -m http.server 8000
# 打开 http://localhost:8000/
```

GitHub Pages 可从 **main / (root)** 发布。在发布前先本地检查首页三个入口、无设备的键盘 / 触屏跟打、MIDI 连接提示和音频实验室。

## 音频分析测试

```sh
node --test tests/audio-lab.test.mjs
```

## 图片来源

- 正面照片：作者本人的机器。
- 后面板与侧面：Akai Professional 官方产品图（[akaipro.com](https://www.akaipro.com/mpc-sample/)），版权归 Akai Professional / inMusic 所有，仅作教学说明引用。
