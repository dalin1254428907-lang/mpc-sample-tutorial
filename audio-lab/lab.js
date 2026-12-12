import { getBar, guessStart, MAX_SECONDS, TYPES } from './analyzer.mjs';
import { demoWav } from './demo.mjs';

const $ = id => document.getElementById(id);
const names = { kick: 'Kick 底鼓', snare: 'Snare 军鼓', hat: 'Hi-hat 踩镲', unknown: '待确认' };
const player = $('player');
const bpm = $('bpm');
const startTime = $('startTime');
const dropZone = $('dropZone');
let analysis, objectUrl, worker, job = 0, animation = 0;
let barNumber = 0, currentStep = -1;

function reject(message) {
  $('status').textContent = message;
  $('result').hidden = true;
}

async function load(file) {
  const thisJob = ++job;
  worker?.terminate();
  worker = null;
  cancelAnimationFrame(animation);
  player.pause();
  player.removeAttribute('src');
  player.load();
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  objectUrl = null;
  analysis = null;
  $('result').hidden = true;

  if (!file.size) return reject('这个文件是空的，换一段音频试试。');
  if (file.size > 40 * 1024 * 1024) return reject('文件超过 40 MB。先截一段鼓循环，再试一次。');
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context || !window.Worker) return reject('当前浏览器不能分析音频，试试新版 Chrome、Edge 或 Safari。');
  $('status').textContent = '正在读取音频、估算节奏…';
  let context;
  try {
    context = new Context({ sampleRate: 22050 });
    const decoded = await context.decodeAudioData(await file.arrayBuffer());
    if (thisJob !== job) return;
    if (!decoded.length || decoded.duration < 0.2) return reject('这段音频太短了，建议试一段至少几秒的鼓循环。');
    const length = Math.min(decoded.length, MAX_SECONDS * decoded.sampleRate);
    const channels = Array.from({ length: Math.min(2, decoded.numberOfChannels) }, (_, i) =>
      decoded.getChannelData(i).slice(0, length));
    const nextWorker = new Worker(new URL('./worker.mjs', import.meta.url), { type: 'module' });
    worker = nextWorker;
    nextWorker.addEventListener('message', ({ data }) => {
      nextWorker.terminate();
      if (thisJob !== job) return;
      worker = null;
      if (data.error) return reject('这次分析没完成。请先用示例检查，或试一段较短的 WAV。');
      openResult(data.analysis, decoded.duration, file);
    });
    nextWorker.addEventListener('error', () => {
      nextWorker.terminate();
      if (thisJob !== job) return;
      worker = null;
      reject('分析工具无法启动。请从网站打开此页，不要直接双击本地 HTML 文件。');
    });
    nextWorker.postMessage({ channels, sampleRate: decoded.sampleRate }, channels.map(c => c.buffer));
  } catch {
    if (thisJob === job) reject('浏览器读不了这个文件。试试 WAV 或 MP3，也可以先点「试试示例」。');
  } finally {
    if (context) context.close().catch(() => {});
  }
}

function openResult(result, duration, file) {
  analysis = result;
  barNumber = 0;
  objectUrl = URL.createObjectURL(file);
  player.src = objectUrl;
  $('status').textContent = result.hits.length ? '分析完成。需要时可校正速度和鼓声。' : '分析完成，没有找到明显鼓点。';
  $('fileInfo').textContent = `${file.name} · ${duration.toFixed(1)} 秒${duration > MAX_SECONDS ? ' · 分析开头 90 秒' : ''}`;
  $('bpmGuess').textContent = result.tempo ? `估算约 ${result.tempo.bpm} BPM${result.tempo.weak ? '（节拍线索较弱）' : ''}。音频有时会出现半速或倍速两种读法。`
    : '没有可靠的速度估计。如果你知道原速度，可以手动填入 BPM。';
  bpm.value = result.tempo?.bpm ?? '';
  startTime.value = result.start.toFixed(3);
  startTime.max = result.duration.toFixed(3);
  $('alternatives').replaceChildren();
  for (const alternate of result.tempo?.alternatives ?? []) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = `试 ${alternate} BPM`;
    button.addEventListener('click', () => {
      bpm.value = alternate;
      changeTempo();
    });
    $('alternatives').append(button);
  }
  $('result').hidden = false;
  render();
}

function changeTempo() {
  if (!bpm.value || !bpm.checkValidity() || !analysis) return render();
  // Keep a user-selected start. Re-estimate only when still using the last guess.
  if (Math.abs(Number(startTime.value) - analysis.start) < 0.0006) {
    analysis.start = guessStart(analysis.hits, Number(bpm.value), analysis.duration);
    startTime.value = analysis.start.toFixed(3);
  }
  barNumber = 0;
  render();
}

function buildHeading() {
  const row = document.createElement('tr');
  const first = document.createElement('th');
  first.scope = 'col';
  first.textContent = '鼓声 / 步';
  row.append(first);
  for (let i = 0; i < 16; i++) {
    const col = document.createElement('th');
    col.scope = 'col';
    col.dataset.step = i;
    col.textContent = (i % 4 === 0 ? i / 4 + 1 : ['','e','&','a'][i % 4]);
    col.setAttribute('aria-label', `第 ${i + 1} 格`);
    row.append(col);
  }
  $('gridHead').replaceChildren(row);
}
buildHeading();

function renderGrid(bar) {
  const rows = TYPES.map(type => {
    const row = document.createElement('tr');
    row.dataset.type = type;
    const title = document.createElement('th');
    title.scope = 'row';
    title.textContent = names[type];
    row.append(title);
    bar.rows[type].forEach((hits, step) => {
      const td = document.createElement('td');
      td.dataset.step = step;
      if (hits.length) {
        td.className = 'hit';
        td.textContent = hits.length === 1 ? '●' : String(hits.length);
        td.setAttribute('aria-label', `${hits.length} 次`);
      } else {
        td.textContent = '·';
        td.setAttribute('aria-label', '无');
      }
      row.append(td);
    });
    return row;
  });
  $('gridBody').replaceChildren(...rows);
  const found = TYPES.slice(0, 3).map(type => {
    const count = bar.rows[type].flat().length;
    return count ? `${names[type]} × ${count}` : '';
  }).filter(Boolean);
  const practice = $('practiceBar');
  const pattern = Object.fromEntries(['kick','snare','hat'].map(type => [type,
    bar.rows[type].flatMap((hits, step) => hits.length ? [step] : [])]));
  practice.hidden = !found.length;
  if (found.length) {
    practice.href = '../midi-loop/#beat=' + encodeURIComponent(JSON.stringify({ bpm: Number(bpm.value), pattern }));
  }
  $('kit').textContent = found.length ? `这一小节的鼓组建议：${found.join('、')}。` : '这一小节还没有猜出明确的鼓声。';
  const features = [];
  if (pattern.snare.includes(4) && pattern.snare.includes(12)) features.push('军鼓落在第 2、4 拍');
  if (pattern.hat.length >= 2 && pattern.hat.filter(step => step % 4 === 2).length >= pattern.hat.length * .75) features.push('踩镲主要在每拍中间（反拍）');
  if (pattern.kick.some(step => step % 4 !== 0)) features.push('有底鼓落在拍间');
  const feel = features.length ? features.join('；') + '。' : '';
  $('rhythm').textContent = bar.matched.length ?
    `${feel}在当前速度和起点下，${bar.matched.length} 个落点里有 ${bar.close} 个靠近 16 分音符的格线。网格会吸附到最近的格，原音不会被改动。中间的「e、&、a」把每一拍分成四格。`
    : '这一小节没有检测到鼓点，可以翻到下一节或调整第一拍。';
  currentStep = -2;
}

function renderHitList(bar) {
  $('hitList').replaceChildren(...bar.matched.map(({ id, hit, cell }) => {
    const li = document.createElement('li');
    const seek = document.createElement('button');
    seek.type = 'button';
    seek.textContent = `${hit.time.toFixed(3)} 秒 · 第 ${cell + 1} 格`;
    seek.addEventListener('click', () => {
      player.currentTime = Math.max(0, hit.time - 0.025);
      player.focus();
    });
    const select = document.createElement('select');
    select.setAttribute('aria-label', `${hit.time.toFixed(3)} 秒鼓声类型`);
    for (const type of TYPES) select.append(new Option(names[type], type));
    select.value = hit.type;
    select.addEventListener('change', () => {
      analysis.hits[id].type = select.value;
      renderGrid(getBar(analysis.hits, Number(bpm.value), Number(startTime.value), barNumber));
      paintStep();
    });
    li.append(seek, select);
    return li;
  }));
}
function render() {
  const valid = analysis && bpm.value && bpm.checkValidity() && startTime.value && startTime.checkValidity()
    && Number(startTime.value) < analysis.duration;
  $('pattern').hidden = !valid;
  $('gridStatus').textContent = valid ? '如果网格不合拍，可以先试半速或倍速，再调整第一拍。'
    : '填入 35–260 BPM，并将第 1 拍放在分析过的时间范围内，即可显示网格。';
  // Recover from an invalid start-time edit: keep the controls visible when the tempo is valid.
  $('pattern').classList.toggle('invalid-grid', Boolean(analysis && bpm.value && bpm.checkValidity() && !valid));
  if (!valid && $('pattern').classList.contains('invalid-grid')) $('pattern').hidden = false;
  if (!valid) return;
  const total = Math.max(1, Math.ceil((analysis.duration - Number(startTime.value)) * Number(bpm.value) / 240 - 0.0001));
  barNumber = Math.max(0, Math.min(total - 1, barNumber));
  $('prevBar').disabled = barNumber === 0;
  $('nextBar').disabled = barNumber + 1 >= total;
  $('barLabel').textContent = `第 ${barNumber + 1} / ${total} 小节`;
  const bar = getBar(analysis.hits, Number(bpm.value), Number(startTime.value), barNumber);
  renderGrid(bar);
  renderHitList(bar);
  paintStep();
}

function paintStep() {
  if (!analysis || $('pattern').hidden || $('pattern').classList.contains('invalid-grid')) return;
  const index = Math.floor((player.currentTime - Number(startTime.value)) * Number(bpm.value) / 15) - barNumber * 16;
  const next = index >= 0 && index < 16 ? index : -1;
  if (next === currentStep) return;
  currentStep = next;
  $('grid').querySelectorAll('[data-step]').forEach(cell => cell.classList.toggle('current', Number(cell.dataset.step) === next));
}
function animate() {
  paintStep();
  if (!player.paused) animation = requestAnimationFrame(animate);
}

$('pickFile').addEventListener('click', () => $('audioFile').click());
$('audioFile').addEventListener('change', event => {
  const file = event.target.files[0];
  if (file) void load(file);
  event.target.value = '';
});
$('loadDemo').addEventListener('click', () => {
  void load(new File([demoWav()], '示例鼓循环.wav', { type: 'audio/wav' }));
});
dropZone.addEventListener('dragover', event => {
  event.preventDefault();
  dropZone.classList.add('dragging');
});
dropZone.addEventListener('dragleave', event => {
  if (!dropZone.contains(event.relatedTarget)) dropZone.classList.remove('dragging');
});
dropZone.addEventListener('drop', event => {
  event.preventDefault();
  dropZone.classList.remove('dragging');
  const file = event.dataTransfer?.files[0];
  if (file) void load(file);
});
bpm.addEventListener('change', changeTempo);
startTime.addEventListener('change', () => { barNumber = 0; render(); });
$('setStart').addEventListener('click', () => {
  if (player.currentTime >= analysis.duration) {
    $('gridStatus').textContent = '这里在分析范围外，请把播放位置拉回前 90 秒内。';
    return;
  }
  startTime.value = player.currentTime.toFixed(3);
  barNumber = 0;
  render();
});
$('seekBar').addEventListener('click', () => {
  player.currentTime = Number(startTime.value) + barNumber * 240 / Number(bpm.value);
});
$('prevBar').addEventListener('click', () => { barNumber--; render(); });
$('nextBar').addEventListener('click', () => { barNumber++; render(); });
player.addEventListener('play', () => { cancelAnimationFrame(animation); animate(); });
player.addEventListener('pause', () => { cancelAnimationFrame(animation); paintStep(); });
player.addEventListener('seeking', paintStep);
