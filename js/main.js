(function () {
  "use strict";

  /* ---------- DOM参照と共通ヘルパー ---------- */
  function $(id) { return document.getElementById(id); }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  // 描画座標は整数pxに丸める（小数px移動の再ラスタライズ回避。共通部品）
  function px(v) { return Math.round(v); }
  function makeEl(tag, className, text) {
    var el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }
  function appendAll(parent, children) {
    children.forEach(function (child) { parent.appendChild(child); });
    return parent;
  }
  function vibrate(pattern) { if (navigator.vibrate) navigator.vibrate(pattern); }
  // 一定間隔より短い連続実行を間引くゲート（同時キャッチ対策の共通部品）。
  // 戻り値の関数が true の時だけ実行してよい。
  function throttleGate(ms) {
    var last = 0;
    return function () {
      var now = performance.now();
      if (now - last < ms) return false;
      last = now;
      return true;
    };
  }
  /* 画像差し替えは変わる時だけ。同じURLでも src 再代入は
     再読み込み・再デコードの引き金になり得るため。 */
  function setImgSrc(img, src) {
    if (img.getAttribute("src") !== src) img.src = src;
  }
  /* 裏レイヤー用: src を入れて decode まで済ませておく（切替時の待ちをなくす） */
  function primeImgSrc(img, src) {
    if (img.getAttribute("src") === src) return;
    img.src = src;
    if (img.decode) img.decode().catch(function () {});
  }
  /* src を差し替えた直後は、新しい絵が届くまで前の絵が表示され続ける
     ことがある（名前は新キャラ・絵は前キャラ、という不一致になる）。
     未読み込みの間は隠し、読み込めたら表示する。stillWanted が
     false になった場合（表示条件が変わった場合）は戻さない。 */
  function hideUntilLoaded(img, stillWanted) {
    var src = img.getAttribute("src");
    if (!src || (img.complete && img.naturalWidth > 0)) {
      img.style.visibility = "";
      return;
    }
    img.style.visibility = "hidden";
    if (img._pendingSrc === src) return;
    img._pendingSrc = src;
    function show() {
      if (img._pendingSrc === src) img._pendingSrc = null;
      if (img.getAttribute("src") === src && (!stillWanted || stillWanted())) {
        img.style.visibility = "";
      }
    }
    img.addEventListener("load", show, { once: true });
    img.addEventListener("error", show, { once: true });
  }
  /* プールへ戻す（上限を超えた分は破棄）。粒子・紙吹雪・アイテム共用。 */
  function releasePooled(el, pool, cap) {
    // プール分もDOMに残さない（非表示ノードが数十個溜まると
    // スタイル再計算・レイヤーツリーの対象が増えてプレイ中が重くなる）。
    // 再利用時は呼び出し側が appendChild する。
    el.remove();
    if (pool.length < cap) pool.push(el);
  }
  // エフェクト要素を隠してプールへ戻す（粒子・フロート文字・紙吹雪共用）
  function releaseFx(el, pool, cap) {
    el.style.display = "none";
    releasePooled(el, pool, cap);
  }
  /* バナー表示（殺意・フィーバー共用）: 文字を出して ms 後に消す。
     連続表示時は前のタイマーを止めて出し直す。
     class付け替え＋offsetWidth読み（強制レイアウト）はタップ直後の
     DOM書き込みと重なって変身演出を遅らせるため、WAAPIで再生する。 */
  function makeBanner(el) {
    var timer = null, anim = null;
    function hide() {
      if (anim) { anim.cancel(); anim = null; }
      el.style.opacity = "";
      if (timer) { clearTimeout(timer); timer = null; }
    }
    return {
      show: function (text, ms) {
        el.textContent = text;
        if (timer) clearTimeout(timer);
        if (anim) anim.cancel();
        if (reducedMotion || !el.animate) {
          el.style.opacity = "1";
          anim = null;
        } else {
          el.style.opacity = "";
          anim = el.animate([
            { opacity: 0, transform: "translate(-50%, -50%) scale(0.4) rotate(-5deg)" },
            { opacity: 1, transform: "translate(-50%, -50%) scale(1.12) rotate(1.5deg)", offset: 0.14 },
            { opacity: 1, transform: "translate(-50%, -50%) scale(1) rotate(-1deg)", offset: 0.26 },
            { opacity: 1, transform: "translate(-50%, -54%) scale(1.02) rotate(-1deg)", offset: 0.78 },
            { opacity: 0, transform: "translate(-50%, -70%) scale(1.04) rotate(-1deg)" }
          ], { duration: ms, easing: "ease-out", fill: "forwards" });
        }
        timer = setTimeout(hide, ms);
      },
      hide: hide
    };
  }
  /* 次の描画が終わってから実行する。タップ直後の重い処理
     （音声再生・先読み開始・非表示要素の差し替え）をここへ逃がすと、
     選択演出の1フレーム目が先に画面へ出る。 */
  function afterPaint(fn) {
    requestAnimationFrame(function () { setTimeout(fn, 0); });
  }
  /* ボタン反応: click は指を離してから発火するうえ環境により遅延が入るため、
     pointerdown（触れた瞬間）で実行し後続 click は無視する。
     キーボード操作（Enter/Space）は click のみ来るのでそちらで拾う。
     後続 click の無視は要素ごとではなく全体で行う: pointerdown で画面が
     切り替わると、指を離した時の click は同じ位置にある次の画面の要素
     （例:「難易度をえらぶ」の真下にある「スタート」）へ届いてしまい、
     その要素自身は pointerdown を受けていないため素通りしてしまう
     （難易度画面を飛ばしてゲームが始まる）。そこで pointerdown で
     実行したタップを記録し、対応する click は届いた先がどこであれ
     キャプチャ段階で1回だけ止める。時間で判定しないので長押しでも効く。 */
  var consumedTaps = {}; // pointerId -> {x, y}（pointerdown で実行済みのタップ）
  function forgetTap(id) { delete consumedTaps[id]; }
  document.addEventListener("click", function (e) {
    if (e.detail === 0) return; // キーボード／プログラム的な click は対象外
    var id = e.pointerId;
    if (id === undefined || !consumedTaps[id]) {
      // pointerId が取れない環境向け: 押した位置の近くに来た click を対応付ける
      id = null;
      for (var key in consumedTaps) {
        var tap = consumedTaps[key];
        if (Math.abs(e.clientX - tap.x) <= 40 && Math.abs(e.clientY - tap.y) <= 40) {
          id = key;
          break;
        }
      }
      if (id === null) return;
    }
    forgetTap(id);
    e.preventDefault();
    e.stopPropagation();
  }, true);
  // click が来ないまま終わったタップ（キャンセル等）の記録を残さない。
  // pointerup 後は click がすぐ来るので、少し待ってから消す。
  document.addEventListener("pointerup", function (e) {
    if (consumedTaps[e.pointerId]) setTimeout(forgetTap, 1000, e.pointerId);
  }, true);
  document.addEventListener("pointercancel", function (e) {
    forgetTap(e.pointerId);
  }, true);
  function onTap(el, fn) {
    el.addEventListener("pointerdown", function (e) {
      if (e.button !== undefined && e.button !== 0) return;
      // スタート等で状態が変わった後にステージのドラッグ開始へ
      // 伝わってキャラが跳ばないよう、ここで止める
      e.stopPropagation();
      consumedTaps[e.pointerId] = { x: e.clientX, y: e.clientY };
      fn(e);
    });
    el.addEventListener("click", function (e) {
      e.stopPropagation();
      fn(e);
    });
  }
  /* 画像の遅延読み込み: まとめて一気に読むと、タイトル→キャラ選択と
     素早く進んだ時に読み込み・デコードがタップ処理と競合して
     選択演出が遅れる。そのため1枚ずつキューで読み、decode() まで
     済ませておく（差し替え時に未デコード画像を待たない）。
     デコード済み Image は参照を保持して破棄（再デコード）を防ぐ。 */
  var preloadedImgs = {}; // src -> Image（デコード済み保持用）
  var preloadQueue = [];
  var preloadQueued = {};
  var preloadRunning = false;
  var lastCharTapAt = 0; // キャラ選択タップ直後は先読みを止めて切替描画を優先
  // 画像・ボイス両キューの共通停止判定（タップ直後／プレイ中）。
  // プレイ中に画像デコードやmp3読み込みが走ると、その瞬間だけ動きが止まるため、
  // 先読みはメニュー画面の間だけ進める（必要な声・ちび絵は難易度画面で優先先読み）。
  // state は後方で宣言されるが、キューが動くのはスクリプト実行後なので参照できる。
  function preloadBlocked(pump) {
    if (state === "playing") {
      setTimeout(pump, 600);
      return true;
    }
    if (Date.now() - lastCharTapAt >= 350) return false;
    setTimeout(pump, 120);
    return true;
  }
  function pumpPreloadQueue() {
    if (preloadRunning) return;
    if (preloadBlocked(pumpPreloadQueue)) return;
    var src = preloadQueue.shift();
    if (!src) return;
    preloadRunning = true;
    var img = new Image();
    img.decoding = "async";
    preloadedImgs[src] = img;
    var done = false;
    function next() {
      if (done) return;
      done = true;
      preloadRunning = false;
      // 連続実行でメインスレッドを塞がないよう間隔を空ける
      setTimeout(pumpPreloadQueue, 40);
    }
    img.onload = function () {
      // decode() が返ってこない環境でもキューを止めない（読み込み済みなら
      // ブラウザキャッシュには入っているので次へ進んでよい）
      setTimeout(next, 250);
      if (img.decode) img.decode().then(next, next);
      else next();
    };
    img.onerror = next;
    img.src = src;
    setTimeout(next, 1500); // 読み込みが詰まってもキューを止めない
  }
  function preloadImages(srcs, priority) {
    var fresh = [];
    srcs.forEach(function (src) {
      if (!src || preloadedImgs[src] || preloadQueued[src]) return;
      preloadQueued[src] = true;
      fresh.push(src);
    });
    if (!fresh.length) return;
    // 優先分（選択中キャラの殺意絵など次タップで要るもの）はキューの先頭へ。
    // 通常分もアイドル待ちだと選択画面に間に合わないため短い遅延で開始する。
    if (priority) preloadQueue = fresh.concat(preloadQueue);
    else preloadQueue = preloadQueue.concat(fresh);
    setTimeout(pumpPreloadQueue, priority ? 0 : 60);
  }
  // エフェクト用要素をステージに置く／アニメーション終了で消す
  function fxEl(className, x, y) {
    var el = makeEl("div", className);
    el.style.left = x + "px";
    el.style.top = y + "px";
    stage.appendChild(el);
    return el;
  }
  // 全画面フラッシュは普段 visibility:hidden で描画対象から外し、
  // 出す時だけ表示する（透明な全画面グラデーション層を常駐させない）。
  function flashFx(el, opacity, duration) {
    el.style.visibility = "visible";
    var anim = el.animate([{ opacity: opacity }, { opacity: 0 }],
      { duration: duration, easing: "ease-out" });
    anim.onfinish = function () { el.style.visibility = ""; };
    return anim;
  }
  function animateRemove(el, keyframes, options) {
    var anim = el.animate(keyframes, options);
    anim.onfinish = function () { el.remove(); };
    return anim;
  }

  var stage = $("stage");
  var skyFx = $("skyFx");
  var girl = $("girl");
  var girlImg = $("girlImg");
  var girl3d = $("girl3d");
  var girlFloat = $("girlFloat");
  var girlSparkles = $("girlSparkles");
  var speech = $("speech");
  var flash = $("flash");
  // HUD
  var scoreVal = $("scoreVal");
  var comboPill = $("comboPill");
  var timeVal = $("timeVal");
  var timePill = $("timePill");
  var timeBar = $("timeBar");
  var feverPill = $("feverPill");
  var feverBar = $("feverBar");
  var feverBanner = $("feverBanner");
  var feverText = $("feverText");
  var cooldownPill = $("cooldownPill");
  var effectPills = $("effectPills");
  var pauseBtn = $("pauseBtn");
  var specialBtn = $("specialBtn");
  var specialGaugeFill = $("specialGaugeFill");
  var specialBtnName = $("specialBtnName");
  var specialBtnPct = $("specialBtnPct");
  // 画面（オーバーレイ）
  var titleOverlay = $("titleOverlay");
  var charOverlay = $("charOverlay");
  var diffOverlay = $("diffOverlay");
  var endOverlay = $("endOverlay");
  var pauseOverlay = $("pauseOverlay");
  var bestLine = $("bestLine");
  // キャラ選択・難易度選択
  var titleChars = $("titleChars");
  var charRow = $("charRow");
  var charPreview = $("charPreview");
  var previewInner = $("previewInner");
  var previewImg = $("previewImg");
  var previewImgAlt = $("previewImgAlt");
  var previewName = $("previewName");
  var selectLabel = $("selectLabel");
  var skillLabel = $("skillLabel");
  var skillName = $("skillName");
  var skillDesc = $("skillDesc");
  var playTip = $("playTip");
  var diffList = $("diffList");
  var diffCharImg = $("diffCharImg");
  var diffCharName = $("diffCharName");
  var diffSkillText = $("diffSkillText");
  var evilFlash = $("evilFlash");
  var evilBannerCtl = makeBanner($("evilBanner"));
  var feverBannerCtl = makeBanner(feverBanner);
  // リザルト
  var endCard = document.querySelector("#endOverlay .card");
  var endDiffEl = $("endDiff");
  var rankBadge = $("rankBadge");
  var finalScoreEl = $("finalScore");
  var endComment = $("endComment");
  var endQuip = $("endQuip");
  var shareBtn = $("shareBtn");
  var shareStatus = $("shareStatus");
  var statCaught = $("statCaught");
  var statCombo = $("statCombo");
  var statBest = $("statBest");
  var resultDrag = $("resultDrag");
  var resultDragHint = $("resultDragHint");
  var resultShadow = $("resultShadow");
  var resultToggleBtn = $("resultToggleBtn");
  var resultToggleLabel = $("resultToggleLabel");

  /* ---------- item artwork (inline SVG) ---------- */
  var HC_DATA = window.HeartCatchData;
  var ART = HC_DATA.ART;
  var TYPES = HC_DATA.TYPES;
  var BASIC_TYPES = HC_DATA.BASIC_TYPES;
  var POWER_TYPES = HC_DATA.POWER_TYPES;

  function itemIcon(type) {
    var ico = makeEl("span", "ico");
    ico.innerHTML = ART[type];
    return ico;
  }
  // 難易度画面の「何点？／アイテム説明」リストを TYPES から生成する
  (function buildItemLegend() {
    var howtoList = $("howtoList");
    BASIC_TYPES.forEach(function (type) {
      var info = TYPES[type];
      var pts = makeEl("span", "pts" + (info.pts < 0 ? " minus" : ""),
        (info.pts > 0 ? "+" : "−") + Math.abs(info.pts));
      howtoList.appendChild(appendAll(makeEl("li"),
        [itemIcon(type), document.createTextNode(info.name), pts]));
    });
    var itemLegend = $("itemLegend");
    POWER_TYPES.forEach(function (type) {
      var info = TYPES[type];
      itemLegend.appendChild(appendAll(makeEl("li"),
        [itemIcon(type), document.createTextNode(info.name),
         makeEl("br"), document.createTextNode(info.legend)]));
    });
  })();

  /* ---------- sky decoration ---------- */
  [
    { top: "9%",  w: 92,  dur: 46, delay: -12 },
    { top: "20%", w: 64,  dur: 60, delay: -38 },
    { top: "33%", w: 110, dur: 54, delay: -26 },
    { top: "6%",  w: 56,  dur: 70, delay: -52 }
  ].forEach(function (c) {
    var d = makeEl("div", "cloud");
    d.style.top = c.top;
    d.style.width = c.w + "px";
    d.style.height = Math.round(c.w * 0.32) + "px";
    d.style.animationDuration = c.dur + "s";
    d.style.animationDelay = c.delay + "s";
    skyFx.appendChild(d);
  });
  for (var i = 0; i < 26; i++) {
    var tw = makeEl("div", "twinkle");
    tw.style.left = (Math.random() * 96) + "%";
    tw.style.top = (Math.random() * 62) + "%";
    var sz = 7 + Math.random() * 10;
    tw.style.width = sz + "px";
    tw.style.height = sz + "px";
    tw.style.animationDelay = (Math.random() * 2.6) + "s";
    skyFx.appendChild(tw);
  }

  /* ---------- sound ---------- */
  var audioCtx = null, masterGain = null, soundOn = true;
  function ensureAudio() {
   try {
    if (!audioCtx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      audioCtx = new AC();
      masterGain = audioCtx.createGain();
      masterGain.gain.value = 0.5;
      masterGain.connect(audioCtx.destination);
      // iOSで割り込み（着信・他アプリの音等）から戻った時にBGMを再開する。
      // これが無いと、止まったまま次のタップまで無音になる。
      audioCtx.onstatechange = syncBgm;
    }
    if (audioCtx.state !== "running") {
      var resumed = audioCtx.resume();
      if (resumed && typeof resumed.then === "function") {
        resumed.then(syncBgm).catch(function () {});
      }
    }
   } catch (err) {}
    syncBgm();
  }
  // 音を鳴らせる状態なら開始時刻を、そうでなければ null を返す
  function audioTime(delay) {
    return (!soundOn || !audioCtx) ? null : audioCtx.currentTime + (delay || 0);
  }
  // 鳴り終わった音源とその経路ノードを切り離す（ノードを溜めない）
  function disconnectOnEnded(source, nodes) {
    source.onended = function () {
      try { source.disconnect(); } catch (err) {}
      (nodes || []).forEach(function (node) {
        try { node.disconnect(); } catch (err) {}
      });
    };
  }
  // vol から無音へ指数減衰するゲインを作って master に繋ぐ（打撃音用）
  function decayGain(vol, t, dur) {
    var g = audioCtx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(masterGain);
    return g;
  }
  function tone(freq, dur, type, vol, delay) {
    var t = audioTime(delay);
    if (t === null) return;
    var o = audioCtx.createOscillator();
    var g = audioCtx.createGain();
    o.type = type || "sine";
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.22, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(masterGain);
    disconnectOnEnded(o, [g]);
    o.start(t); o.stop(t + dur + 0.05);
  }
  var SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760];
  // 同じ長さ・音色の音を等間隔で鳴らす（mul でオクターブ上げ等）
  function seq(freqs, dur, type, vol, step, delay, mul) {
    freqs.forEach(function (f, i) {
      tone(f * (mul || 1), dur, type, vol, (delay || 0) + i * step);
    });
  }
  // [周波数, 長さ, 音色, 音量, 遅延] のリストを鳴らす
  function tones(list) {
    list.forEach(function (n) { tone(n[0], n[1], n[2], n[3], n[4]); });
  }
  var catchSndGate = throttleGate(55);
  function sndCatch(combo) {
    if (!catchSndGate()) return; // 同時キャッチの音の重なりを間引く
    var f = SCALE[Math.min(combo, SCALE.length - 1)];
    tones([[f, 0.22, "sine", 0.24], [f * 2, 0.14, "sine", 0.07]]);
  }
  function sndStar() { seq([1046.5, 1318.51, 1567.98, 2093], 0.26, "triangle", 0.22, 0.07); }
  function sndCloud() { tones([[220, 0.3, "sawtooth", 0.10], [174.61, 0.38, "sawtooth", 0.10, 0.1]]); }
  function sndTick() { tone(1567.98, 0.1, "square", 0.06); }
  function sndEnd() { seq([659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.51], 0.34, "triangle", 0.22, 0.14); }
  function sndDown() { seq([659.25, 587.33, 523.25, 440], 0.42, "triangle", 0.16, 0.2); }
  function sndStart() { seq([523.25, 659.25, 783.99, 1046.5], 0.24, "triangle", 0.2, 0.08); }
  function sndFever() {
    seq([523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98, 2093], 0.3, "triangle", 0.22, 0.07);
    seq([1046.5, 1318.51, 1567.98], 0.22, "sine", 0.08, 0.09, 0.35, 2);
  }
  function sndFeverEnd() { seq([1567.98, 1318.51, 1046.5], 0.24, "triangle", 0.14, 0.1); }
  function sndPower() { seq([880, 1174.66, 1567.98, 2093], 0.24, "triangle", 0.2, 0.06); }
  /* iOS等でAudioContextがsuspendedのまま予約すると音が消えるため、
     resume完了後に鳴らす（満タンはタップ外で起きるので特に重要） */
  function playWhenRunning(fn) {
    ensureAudio();
    if (!audioCtx) return;
    if (audioCtx.state === "running") { fn(); return; }
    var p = audioCtx.resume();
    if (p && typeof p.then === "function") p.then(function () { if (soundOn) fn(); }).catch(function () {});
    else fn();
  }
  /* ノイズは1秒分を1回だけ作って使い回す（必殺技発動の瞬間に
     バッファ生成＋数千サンプルの乱数埋めをやらない。BGMのハットと共用） */
  var noiseBuf = null;
  function sharedNoiseBuffer() {
    if (!noiseBuf) {
      noiseBuf = audioCtx.createBuffer(1, audioCtx.sampleRate, audioCtx.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return noiseBuf;
  }
  /* 必殺技用: キャッチ音(高音サインのピロッ)と混ざらないよう、
     ノイズ・打撃・低音中心の音色にする */
  function noiseHit(dur, vol, delay, filterType, freq, q) {
    var t = audioTime(delay);
    if (t === null) return;
    var src = audioCtx.createBufferSource(); src.buffer = sharedNoiseBuffer();
    var f = audioCtx.createBiquadFilter();
    f.type = filterType || "bandpass"; f.frequency.value = freq || 1800; f.Q.value = q || 0.8;
    var g = decayGain(vol, t, dur);
    src.connect(f); f.connect(g);
    disconnectOnEnded(src, [f, g]);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02);
  }
  /* 太鼓: ピッチが急降下する低音打撃 */
  function drumHit(vol, delay, hi, lo, dur) {
    var t = audioTime(delay);
    if (t === null) return;
    dur = dur || 0.16;
    var o = audioCtx.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(hi || 190, t);
    o.frequency.exponentialRampToValueAtTime(lo || 58, t + dur);
    var g = decayGain(vol, t, dur);
    o.connect(g);
    disconnectOnEnded(o, [g]);
    o.start(t); o.stop(t + dur + 0.02);
  }
  /* 必殺ゲージ満タン: キャラ声が主役、合成音は控えめな補助のキラッだけ */
  function sndSpecialReady() {
    if (!soundOn) return;
    playWhenRunning(function () {
      tones([[1567.98, 0.35, "sine", 0.05, 0], [2093, 0.45, "sine", 0.04, 0.07]]);
    });
  }
  /* 必殺技発動: キャラの叫びが主役、合成音は小さな衝撃だけ */
  function sndSpecialActivate() {
    if (!soundOn) return;
    playWhenRunning(function () {
      drumHit(0.25, 0, 120, 40, 0.5);
      noiseHit(0.12, 0.2, 0, "lowpass", 600, 0.3);
    });
  }
  function sndBarrier() { tones([[659.25, 0.2, "sine", 0.2], [987.77, 0.3, "sine", 0.18, 0.08]]); }
  function sndEvil() {
    seq([110, 116.54, 220, 233.08], 0.55, "sawtooth", 0.13, 0.09);
    tone(55, 0.8, "sine", 0.22, 0.05);
  }
  function sndSlash() {
    seq([1567.98, 2093, 2637], 0.16, "triangle", 0.2, 0.045);
    tone(3135.96, 0.22, "sine", 0.1, 0.13);
  }
  /* 殺意スキルの音: 爆発・居合・波動・怨念は低く重く */
  function sndExplosion() {
    tones([[65, 0.5, "sine", 0.34], [98, 0.42, "sawtooth", 0.16],
           [147, 0.3, "sawtooth", 0.1, 0.05], [880, 0.18, "triangle", 0.08, 0.03]]);
  }
  function sndIaido() {
    sndSlash();
    tones([[110, 0.45, "sawtooth", 0.14, 0.02], [55, 0.55, "sine", 0.24, 0.02]]);
  }
  function sndMuscleWave() {
    tones([[55, 0.7, "sine", 0.34], [82.5, 0.6, "sawtooth", 0.16, 0.04],
           [220, 0.4, "triangle", 0.14, 0.1], [440, 0.34, "triangle", 0.1, 0.2]]);
  }
  function sndGrudge() {
    seq([392, 370, 311, 233], 0.34, "sawtooth", 0.07, 0.09);
    tone(116.5, 0.55, "sine", 0.16, 0.05);
  }


  /* BGM: 音声ファイルは使わず WebAudio で生成する（追加読み込みなしで軽い）。
     通常は明るい楽しい曲、殺意フォーム選択中（キャラ選択・難易度・
     プレイ中・リザルト）は地獄のような曲に切り替わる。
     AudioContext は最初のタップ等の操作で作られる（ensureAudio）ため、
     自動再生制限に引っかからず、操作前は無音。音量OFF・ポーズ中・
     タブ非表示では止まり、戻ると再開する。先読みスケジューラは
     1秒先まで予約する（短いと、プレイ中の描画が一瞬詰まっただけで
     予約が枯れて音が途切れ、遅れた音が団子になってスクラッチ状に聞こえる）。
     予約の補充はフレーム毎の軽い確認＋250ms間隔の保険タイマーで行う。 */
  var bgmGain = null, bgmHellIn = null;
  var bgmTimer = null, bgmMode = null, bgmStep = 0, bgmNextAt = 0;
  var bgmNodes = []; // 鳴っている最中のノード（切替時に止めるため）
  var BGM_LEVEL = 0.62; // 声・効果音と重なって割れない（スクラッチ状の歪み防止）よう控えめに
  var BGM_LOOKAHEAD = 1.0; // 先読み予約の長さ（秒）。短いと描画の詰まりで音が途切れる
  function midiHz(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }
  /* 32ステップ（8分音符×4小節）ループ。melody はMIDI番号、0は休符。
     fun: C-G-Am-F の明るい進行。hell: 減和音と三全音だらけの進行。 */
  var BGM_TRACKS = {
    fun: {
      bpm: 132, roots: [48, 43, 45, 41],
      chords: [[60, 64, 67], [59, 62, 67], [57, 60, 64], [57, 60, 65]],
      melody: [76, 0, 79, 84, 81, 79, 76, 74,
               74, 0, 79, 83, 81, 83, 86, 83,
               84, 0, 81, 76, 81, 84, 86, 83,
               81, 0, 77, 81, 79, 76, 74, 0]
    },
    hell: {
      bpm: 84, roots: [38, 38, 39, 37],
      chords: [[50, 53, 56], [50, 53, 56], [51, 54, 57], [49, 52, 55]],
      melody: [62, 0, 0, 65, 0, 68, 0, 65,
               62, 0, 0, 61, 0, 65, 0, 0,
               63, 0, 0, 66, 0, 69, 0, 66,
               61, 0, 0, 65, 0, 56, 0, 0]
    }
  };
  function bgmEnsureNodes() {
    if (bgmGain || !audioCtx) return;
    bgmGain = audioCtx.createGain();
    bgmGain.gain.value = 0;
    bgmGain.connect(masterGain);
    // 地獄側の入口: 歪み＋ローパスでドローン・パッド・旋律を潰す
    var shaper = audioCtx.createWaveShaper();
    var curve = new Float32Array(256);
    for (var i = 0; i < 256; i++) {
      var x = i / 127.5 - 1;
      curve[i] = 19 * x / (1 + 18 * Math.abs(x));
    }
    shaper.curve = curve;
    var low = audioCtx.createBiquadFilter();
    low.type = "lowpass"; low.frequency.value = 1100; low.Q.value = 0.4;
    bgmHellIn = audioCtx.createGain();
    bgmHellIn.connect(shaper); shaper.connect(low); low.connect(bgmGain);
    sharedNoiseBuffer(); // ハット用ノイズを先に用意しておく（共用バッファ）
  }
  function bgmTrack(node, chain) {
    bgmNodes.push(node);
    node.onended = function () {
      var i = bgmNodes.indexOf(node);
      if (i >= 0) bgmNodes.splice(i, 1);
      // エンベロープ等の経路ノードも切り離して溜めない
      try { node.disconnect(); } catch (err) {}
      (chain || []).forEach(function (n) {
        try { n.disconnect(); } catch (err) {}
      });
    };
  }
  // vol から無音へ減衰するゲインを作って dest に繋ぐ（BGM各音の共通部品。
  // attack があれば立ち上がりも付ける）
  function bgmEnvelope(dest, t, vol, dur, attack) {
    var g = audioCtx.createGain();
    if (attack) {
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + attack);
    } else {
      g.gain.setValueAtTime(vol, t);
    }
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(dest || bgmGain);
    return g;
  }
  // 追跡対象にして t に開始し、endAfter 秒後に止める
  function bgmStart(node, t, endAfter, chain) {
    bgmTrack(node, chain);
    node.start(t); node.stop(t + endAfter);
  }
  // BGM用の1音。opts: type / vol / dest / attack / detune(セント)
  function bgmNote(freq, t, dur, opts) {
    opts = opts || {};
    var o = audioCtx.createOscillator();
    o.type = opts.type || "triangle";
    o.frequency.setValueAtTime(freq, t);
    if (opts.detune) o.detune.value = opts.detune;
    var env = bgmEnvelope(opts.dest, t, opts.vol || 0.1, dur, opts.attack || 0.012);
    o.connect(env);
    bgmStart(o, t, dur + 0.05, [env]);
  }
  function bgmHat(t, vol) {
    var src = audioCtx.createBufferSource();
    src.buffer = sharedNoiseBuffer();
    var f = audioCtx.createBiquadFilter();
    f.type = "highpass"; f.frequency.value = 6500;
    var env = bgmEnvelope(null, t, vol, 0.035);
    src.connect(f); f.connect(env);
    bgmStart(src, t, 0.06, [f, env]);
  }
  // 心臓の鼓動／キック: ピッチが急降下する低音（予約時刻 t に鳴らす）
  function bgmDrum(t, vol, hi, lo, dur) {
    var o = audioCtx.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(hi, t);
    o.frequency.exponentialRampToValueAtTime(lo, t + dur);
    var env = bgmEnvelope(null, t, vol, dur);
    o.connect(env);
    bgmStart(o, t, dur + 0.05, [env]);
  }
  // 不協和な鐘（基音＋非整数倍の倍音を長く響かせる）
  function bgmBell(midi, t, vol) {
    bgmNote(midiHz(midi), t, 2.2, { type: "sine", vol: vol });
    bgmNote(midiHz(midi) * 2.74, t, 1.4, { type: "sine", vol: vol * 0.35 });
  }
  function bgmStepDur(mode) { return 60 / BGM_TRACKS[mode].bpm / 2; }
  function bgmScheduleStep(mode, step, t) {
    var track = BGM_TRACKS[mode];
    var bar = Math.floor(step / 8) % 4, s = step % 8;
    var root = track.roots[bar], chord = track.chords[bar];
    var note = track.melody[step];
    if (mode === "fun") {
      if (note) bgmNote(midiHz(note), t, 0.26, { type: "triangle", vol: 0.17 });
      if (s % 2 === 0) { // ベース: ルートと5度を行き来する弾む動き
        bgmNote(midiHz(root + (s === 2 || s === 6 ? 7 : s === 4 ? 12 : 0)),
          t, 0.3, { type: "triangle", vol: 0.2 });
      } else { // コードのアルペジオ＋ハット
        bgmNote(midiHz(chord[(s - 1) / 2] + 12), t, 0.28, { type: "sine", vol: 0.045 });
        bgmHat(t, 0.018);
      }
      if (s === 0 || s === 4) bgmDrum(t, 0.12, 150, 60, 0.12);
    } else {
      var barDur = bgmStepDur(mode) * 8;
      if (s === 0) { // 小節頭: 三全音ドローン＋減和音パッド＋鐘＋鼓動
        [-6, 6].forEach(function (detune) {
          bgmNote(midiHz(root), t, barDur,
            { type: "sawtooth", vol: 0.07, dest: bgmHellIn, attack: 0.4, detune: detune });
          bgmNote(midiHz(root + 6), t, barDur,
            { type: "sawtooth", vol: 0.05, dest: bgmHellIn, attack: 0.5, detune: -detune });
        });
        chord.forEach(function (midi, i) {
          bgmNote(midiHz(midi), t, barDur,
            { type: "triangle", vol: 0.035, dest: bgmHellIn, attack: 0.5,
              detune: i % 2 ? 5 : -5 });
        });
        if (bar % 2 === 0 && note) bgmBell(note, t, 0.05);
        bgmDrum(t, 0.28, 95, 38, 0.28);
      }
      if (s === 3) bgmDrum(t, 0.17, 85, 36, 0.22); // 鼓動の2打目
      if (s === 4) bgmNote(midiHz(root), t, 0.5, { type: "sine", vol: 0.18 });
      if (note && s !== 0) {
        bgmNote(midiHz(note), t, 0.7,
          { type: "sawtooth", vol: 0.075, dest: bgmHellIn, attack: 0.03 });
      }
    }
  }
  function bgmPump() {
    if (!bgmMode || !audioCtx || audioCtx.state !== "running") return;
    var now = audioCtx.currentTime;
    var stepDur = bgmStepDur(bgmMode);
    // 描画の詰まり等で予約時刻が過去になった分は、鳴らさずに飛ばす。
    // 過去時刻で start() すると遅れた音が全部同時に鳴って
    // スクラッチのように聞こえるため（拍の位相は保つ）。
    if (bgmNextAt < now + 0.03) {
      var missed = Math.ceil((now + 0.03 - bgmNextAt) / stepDur);
      bgmStep = (bgmStep + missed) % 32;
      bgmNextAt += missed * stepDur;
    }
    while (bgmNextAt < now + BGM_LOOKAHEAD) {
      bgmScheduleStep(bgmMode, bgmStep, bgmNextAt);
      bgmStep = (bgmStep + 1) % 32;
      bgmNextAt += stepDur;
    }
  }
  // 今鳴らすべきBGM（null = 無音）。evil / state は後方で宣言されるが、
  // 呼ばれるのは初期化後の操作時だけなので参照してよい。
  function bgmWanted() {
    // AudioContext が suspended / interrupted（iOSの割り込み）でも曲は
    // 「鳴らすべきもの」として保持する。ここで null にすると syncBgm が
    // タイマーごと止めてしまい、復帰しても再開しなくなる。
    // 実際に音が出るのは running の間だけ（bgmPump が判定する）。
    if (!soundOn || !audioCtx) return null;
    if (document.hidden || state === "paused") return null;
    return evil ? "hell" : "fun";
  }
  function bgmFadeTo(level, at, dur) {
    var g = bgmGain.gain, now = audioCtx.currentTime;
    // ランプ途中の現在値を保持してから切り替える（g.value は自動化の
    // 現在値を返さない環境があり、音量が跳んでブツッと聞こえる）。
    if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(now);
    else { g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); }
    g.linearRampToValueAtTime(0, at);
    if (level > 0) g.linearRampToValueAtTime(level, at + dur);
  }
  /* BGMの開始・切替・停止をここに集約する。ensureAudio（操作時）・
     キャラ選択（殺意⇔通常）・状態遷移（ポーズ等）・音量ボタン・
     タブ表示切替から呼ばれる。同じ曲が既に鳴っていれば何もしない。 */
  function bgmEnsureTimer() {
    if (!bgmTimer) bgmTimer = setInterval(bgmPump, 250);
  }
  function syncBgm() {
    var want = bgmWanted();
    if (want === bgmMode) {
      if (want) bgmEnsureTimer();
      return;
    }
    if (!audioCtx) { bgmMode = null; return; }
    bgmEnsureNodes();
    var now = audioCtx.currentTime;
    // 前の曲は短くフェードして止め、新しい曲は頭から即入る
    bgmFadeTo(want ? BGM_LEVEL : 0, now + 0.07, want === "hell" ? 0.9 : 0.35);
    var oldNodes = bgmNodes;
    bgmNodes = [];
    oldNodes.forEach(function (node) {
      try { node.stop(now + 0.1); } catch (err) {}
    });
    // フェード後に切り離す（先読みで予約済みの音が残って鳴らないように）
    if (oldNodes.length) setTimeout(function () {
      oldNodes.forEach(function (node) { try { node.disconnect(); } catch (err) {} });
    }, 300);
    bgmMode = want;
    bgmStep = 0;
    if (!want) {
      if (bgmTimer) { clearInterval(bgmTimer); bgmTimer = null; }
      return;
    }
    bgmNextAt = now + 0.1;
    bgmEnsureTimer();
    bgmPump();
  }

  /* キャラクターボイス（あらかじめ生成した滑らかな音声）。
     speechSynthesisの機械音声はやめて、assets/audio/ のmp3ファイルを再生する
     （64kbpsモノラル、メタデータ除去済み。ファイル規則は voices.js 参照）。
     種別は start（キャラ選択・スタート）／easy・normal・hard（難易度選択）／
     fever／win・lose（リザルト）／combo（5・15・25到達）／item（アイテム取得）／
     time（残り10秒）／special・special-ready（必殺技）。殺意フォーム時は
     pain 以外すべて奇声（evil- 付き）に差し替える。雲ヒットの「痛ってぇ！」
     (pain) だけは全員共通のおっさん声1ファイルで、殺意時もそのまま。
     キャッチ毎の短いセリフは読み上げず吹き出しのみ。
     再生に失敗してもゲームは止まらない。 */
  var VOICE_KINDS = HC_DATA.VOICE_KINDS;
  var VOICE_PRIORITY = HC_DATA.VOICE_PRIORITY;
  var VOICE_DATA = HC_DATA.VOICE_DATA;
  var voiceCache = {}; // "girl-start" / "pain" -> Audio
  var currentVoice = null, currentVoiceKind = null, currentVoicePriority = 0, lastPainAt = 0;
  function voiceAudio(charId, kind) {
    var key = kind === "pain" ? "pain" : CHARACTERS[charId].voicePrefix + "-" + kind;
    if (!voiceCache[key]) {
      var a = new Audio(VOICE_DATA[key]);
      a.preload = "auto";
      a.addEventListener("ended", function () {
        if (currentVoice === a) {
          currentVoice = null;
          currentVoiceKind = null;
          currentVoicePriority = 0;
        }
      });
      voiceCache[key] = a;
    }
    return voiceCache[key];
  }
  /* ボイスの先読みも1件ずつキューで。全種別（25件）を一気に load() すると
     キャラ選択のタップと競合して演出が遅れるため。再生が必要になった
     ものは playVoice 側でその場で読み込むので、遅れても問題ない。 */
  var voicePreloadQueue = [];
  var voicePreloadQueued = {};
  var voicePreloadRunning = false;
  function pumpVoicePreloadQueue() {
    if (voicePreloadRunning) return;
    if (preloadBlocked(pumpVoicePreloadQueue)) return;
    var job = voicePreloadQueue.shift();
    if (!job) return;
    voicePreloadRunning = true;
    var a = voiceAudio(job.charId, job.kind);
    if (!a._hcLoaded) { // load()の繰り返しは再デコードで引っかかる
      a._hcLoaded = true;
      try { a.load(); } catch (err) {}
    }
    setTimeout(function () {
      voicePreloadRunning = false;
      pumpVoicePreloadQueue();
    }, 70);
  }
  function preloadVoiceKinds(charId, kinds, priority) {
    if (!CHARACTERS[charId]) return;
    var fresh = [];
    kinds.forEach(function (kind) {
      var key = charId + ":" + kind;
      if (voicePreloadQueued[key]) return;
      voicePreloadQueued[key] = true;
      fresh.push({ charId: charId, kind: kind });
    });
    if (!fresh.length) return;
    if (priority) voicePreloadQueue = fresh.concat(voicePreloadQueue);
    else voicePreloadQueue = voicePreloadQueue.concat(fresh);
    setTimeout(pumpVoicePreloadQueue, priority ? 0 : 80);
  }
  function preloadVoices(charId) { preloadVoiceKinds(charId, VOICE_KINDS); }
  // プレイ中に鳴る声（通常＋殺意の奇声＋痛ってぇ）。先読みはプレイ中止まるので、
  // スタート前の難易度画面で優先的に揃えておく。
  var PLAY_VOICE_KINDS = ["pain"];
  ["start", "fever", "combo", "item", "time", "special", "special-ready", "win", "lose"]
    .forEach(function (kind) { PLAY_VOICE_KINDS.push(kind, "evil-" + kind); });
  function playVoice(kind) {
    if (!soundOn || !kind) return false;
    // 殺意フォーム時は「痛ってぇ！」以外すべて奇声に差し替える
    if (evil && kind !== "pain" && kind.indexOf("evil-") !== 0) kind = "evil-" + kind;
    var priority = VOICE_PRIORITY[kind] || 0;
    // 再生中の声より優先度が低いものは重ねずにスキップする
    var playing = currentVoice && !currentVoice.paused && !currentVoice.ended;
    if (playing && priority < currentVoicePriority) return false;
    var now = Date.now();
    // 雲ヒットが連続しても「痛ってぇ！」が途切れ途切れにならないよう間引く
    if (kind === "pain" && currentVoiceKind === "pain" && now - lastPainAt < 800) return false;
    try {
      var a = voiceAudio(selectedChar, kind);
      // 邪悪フォームでは声も低く野太く（ピッチごと下げる）
      try { a.playbackRate = 1; a.preservesPitch = false; } catch (err) {} // pain含め加工済み音声をそのまま再生
      if (currentVoice && currentVoice !== a) {
        currentVoice.pause();
        // currentTime=0 のシークはmp3の再デコードを招くので、進んでいる時だけ戻す
        try { if (currentVoice.currentTime > 0.05) currentVoice.currentTime = 0; } catch (err) {}
      }
      a._hcLoaded = true; // 先読みキューが再生中に load() して止めないように
      currentVoice = a;
      currentVoiceKind = kind;
      currentVoicePriority = priority;
      if (kind === "pain") lastPainAt = now;
      try { if (a.currentTime > 0.05) a.currentTime = 0; } catch (err) {}
      var p = a.play();
      if (p && typeof p.catch === "function") p.catch(function () {});
      return true;
    } catch (err) { /* 吹き出しだけ出す */ return false; }
  }
  function stopVoices() {
    if (currentVoice) {
      try { currentVoice.pause(); currentVoice.currentTime = 0; } catch (err) {}
    }
    currentVoice = null;
    currentVoiceKind = null;
    currentVoicePriority = 0;
  }

  var soundOnIco = $("soundOnIco");
  var soundOffIco = $("soundOffIco");
  $("soundBtn").addEventListener("click", function (e) {
    e.stopPropagation();
    soundOn = !soundOn;
    soundOnIco.style.display = soundOn ? "" : "none";
    soundOffIco.style.display = soundOn ? "none" : "";
    if (soundOn) { ensureAudio(); tone(1046.5, 0.18, "sine", 0.18); }
    else { stopVoices(); syncBgm(); }
  });

  /* ---------- characters ---------- */
  // Select and result screens show the regular character;
  // during play the 2-head chibi version.
  var CHARACTERS = HC_DATA.CHARACTERS;
  var CHAR_ORDER = HC_DATA.CHAR_ORDER;
  var selectedChar = "lavender";
  var evil = false; // 殺意の波動に目覚めた（邪悪）フォームかどうか
  /* 隠しキャラ（hidden: true）: キャラ選択画面で通常キャラ全員を選択し、
     殺意フォームも全員分やると出現する。入った時点で選択されている
     通常キャラ（初期はラベンダーの子）は通常選択済みとして数える。
     進捗は保存しない（メモリ上のみ）うえ、
     キャラ選択画面を離れた時点（タイトルへ戻る／難易度へ進む等）で
     出現状態と進捗をリセットするので、次に選択画面へ来たら毎回全員分やり直す。
     旧バージョンが保存したキーが残っていれば削除しておく。 */
  var BASE_CHAR_ORDER = CHAR_ORDER.filter(function (id) { return !CHARACTERS[id].hidden; });
  var HIDDEN_CHAR_ID = CHAR_ORDER.filter(function (id) { return CHARACTERS[id].hidden; })[0];
  var hiddenUnlock = { normal: [], evil: [], unlocked: false };
  try { localStorage.removeItem("heartCatchSachiko"); } catch (err) {}
  function isHiddenLocked(id) { return CHARACTERS[id].hidden && !hiddenUnlock.unlocked; }
  function visibleCharOrder() {
    return CHAR_ORDER.filter(function (id) { return !isHiddenLocked(id); });
  }
  function charDef() { return CHARACTERS[selectedChar]; }
  function line(key) { return charDef().lines[key]; }
  // 選択中キャラが殺意フォームで、指定の殺意スキルを持つか
  function hasEvilSkill(skill) { return evil && charDef().evilSkill === skill; }
  // キャラの絵一式（normal / chibi / evil / evilChibi / guts / down のうち存在するもの）
  function charImageSrcs(def, kinds) {
    return kinds.map(function (kind) { return def[kind]; }).filter(Boolean);
  }
  // 通常キャラ全員の指定種別の絵を先読みする（隠しキャラは条件が進むまで読まない）
  function preloadBaseCharImages(kind, priority) {
    preloadImages(BASE_CHAR_ORDER.map(function (id) { return CHARACTERS[id][kind]; }), priority);
  }
  // 通常キャラ全員の選択ボイス（通常・殺意）を先読みする
  function preloadBaseSelectVoices() {
    BASE_CHAR_ORDER.forEach(function (id) {
      preloadVoiceKinds(id, ["start", "evil-start"]);
    });
  }
  /* 殺意フォーム名の表示用HTML: 「殺意の波動に目覚めた」で改行して
     次の行にキャラ名（名前は固定文字列のみなのでそのまま埋め込む） */
  // 表示名HTML（幸子は「ラスボス／幸子」の2行。name自体は保存・読み上げ用に1行のまま）
  function charNameHTML(def) { return def.nameHtml || def.name; }
  function evilNameHTML(def, suffix) {
    return "殺意の波動に目覚めた<br>" + charNameHTML(def) + (suffix || "");
  }
  /* タイトル画面のちびキャラとキャラ選択カードを CHARACTERS から生成する。
     絵の読み込みはタイトル絵だけ即時（HTML側で preload）、
     立ち絵はアイドル時、殺意フォーム絵はキャラ選択時に遅延読み込みする。 */
  var CHECK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 12.5 10 18 19.5 6.5"/></svg>';
  var charCards = [];
  var titleCharImgs = [];
  CHAR_ORDER.forEach(function (id) {
    var def = CHARACTERS[id];
    // 隠しキャラは出現後もタイトル画面には出さない
    if (!def.hidden) {
      var titleImg = makeEl("img", "titleCharImg");
      titleImg.setAttribute("data-char", id);
      titleImg.setAttribute("fetchpriority", "high");
      titleImg.alt = "";
      titleImg.draggable = false;
      titleImg.src = def.chibi;
      titleChars.appendChild(titleImg);
      titleCharImgs.push({ id: id, img: titleImg });
    }

    var card = makeEl("button", "charCard");
    card.type = "button";
    card.setAttribute("data-char", id);
    card.setAttribute("aria-pressed", id === selectedChar ? "true" : "false");
    card.setAttribute("aria-label",
      def.name + "をえらぶ。スキル：" + def.skillName + "。" + def.skillDesc);
    var img = makeEl("img");
    img.alt = "";
    img.draggable = false;
    img.decoding = "async";
    // lazy だと選択画面を開くまで読み込みが始まらず、タップ時の
    // プレビュー差し替えで未読み込み画像を待つことになるため即時読み込み。
    // 隠しキャラだけは出現までカードに src を入れない（表示しない）。
    if (!def.hidden) img.src = def.normal;
    // 殺意絵は重ねた裏レイヤーに用意しておき、切替時は表示入替だけにする
    // （src差し替えの再デコード待ちをなくす。srcは選択後に初めて入れる）
    var evilImg = makeEl("img", "cardEvilImg");
    evilImg.alt = "";
    evilImg.setAttribute("aria-hidden", "true");
    evilImg.draggable = false;
    evilImg.decoding = "async";
    var badge = makeEl("span", "checkBadge");
    badge.setAttribute("aria-hidden", "true");
    badge.innerHTML = CHECK_SVG;
    var name = makeEl("span", "charName" + (def.name.length >= 7 ? " long" : ""));
    name.innerHTML = charNameHTML(def);
    appendAll(card, [img, evilImg, badge, name]);
    if (isHiddenLocked(id)) card.style.display = "none";
    charRow.appendChild(card);
    charCards.push({ id: id, card: card, img: img, evilImg: evilImg, name: name });
  });
  function charCardEntry(id) {
    return charCards.filter(function (e) { return e.id === id; })[0];
  }
  // kind: "normal" (select/result) | "chibi" (playing)
  //       | "guts" / "down" (result pose by score。専用絵が無いキャラは通常ポーズ)
  function setSprite(kind) {
    var def = charDef();
    if (!def[kind]) kind = "normal";
    // 邪悪フォーム: 選択・リザルトは邪悪版の絵、プレイ中は専用の邪悪ちび絵＋オーラ演出
    var src = evil ? (kind === "chibi" ? def.evilChibi : def.evil) : def[kind];
    setImgSrc(girlImg, src);
    girlImg.alt = evil ? (kind === "chibi" ? def.altEvilChibi : def.altEvil) :
      kind === "chibi" ? def.altChibi :
      kind === "guts" ? def.altGuts :
      kind === "down" ? def.altDown : def.altNormal;
    // 疑似3Dの厚み・光沢レイヤーのシルエットも同じ絵に合わせる
    girl.style.setProperty("--sprite", 'url("' + src + '")');
  }
  var previewCenter = null;
  function cachePreviewCenter() {
    if (!charPreview || charOverlay.classList.contains("hidden")) return;
    var sr = stage.getBoundingClientRect();
    var cr = charPreview.getBoundingClientRect();
    if (cr.width > 0) {
      previewCenter = {
        x: cr.left - sr.left + cr.width / 2,
        y: cr.top - sr.top + cr.height / 2
      };
    }
  }
  /* 変身演出: 赤黒いフラッシュ＋バナー＋赤い粒子＋低い音。
     見た目の切替が最優先なので、演出は全部「切替が描画された後」に回す。
     フラッシュを切替と同時に出すと絵の変化が覆われて遅く感じるため、
     開始不透明度も下げて短くする。 */
  var evilFlashAnim = null;
  function cancelTransformFx() {
    if (evilFlashAnim) { evilFlashAnim.cancel(); evilFlashAnim = null; }
    evilFlash.style.visibility = "";
    evilBannerCtl.hide();
  }
  function transformFx(seq) {
    afterPaint(function () {
      if (seq && seq !== selectSeq) return;
      if (!evil) return;
      evilBannerCtl.show("殺意の波動に目覚めた！", 1750);
      if (evilFlashAnim) evilFlashAnim.cancel();
      evilFlashAnim = flashFx(evilFlash, 0.5, 380);
      sndEvil();
      vibrate([40, 30, 90]);
      if (!reducedMotion) {
      // プレビュー中心は選択画面表示時に計測済みのキャッシュを使う。
      // タップ直後に getBoundingClientRect を読むと、直前のDOM書き込みと
      // 重なって強制レイアウトになり演出が遅れる。
      var bx = previewCenter ? previewCenter.x : stageW() / 2;
      var by = previewCenter ? previewCenter.y : stageH() * 0.38;
      if (selectedChar === HIDDEN_CHAR_ID) {
        // 殺意幸子は別格: リング3重＋赤白金粒子＋紙吹雪
        sachikoRings(bx, by, 3, 3);
        burst(bx, by, 54, SACHIKO_COLORS.concat("#7f1d1d"),
          { sizeSpread: 15, distBase: 60, distSpread: 130, lift: 55, durBase: 700, durSpread: 420 });
        spawnConfettiN(10);
        shakeStage(6);
      } else {
        burst(bx, by, 26,
          ["#dc2626", "#7f1d1d", "#111827", "#fca5a5"],
          { sizeSpread: 13, distBase: 50, distSpread: 90, lift: 40, durBase: 620, durSpread: 340 });
      }
      }
    });
  }
  function updateCharCards(id, onlyId) {
    charCards.forEach(function (entry) {
      if (onlyId && entry.id !== onlyId) return; // 殺意切替時は選択中カードだけ
      var card = entry.card;
      var on = entry.id === id;
      var def = CHARACTERS[entry.id];
      // 変わっていないものは書き込まない（絵は setImgSrc が判定する）。
      var pressed = on ? "true" : "false";
      if (card.getAttribute("aria-pressed") !== pressed) {
        card.setAttribute("aria-pressed", pressed);
      }
      var showEvil = on && evil;
      card.classList.toggle("evil", showEvil);
      if (!isHiddenLocked(entry.id)) {
        var evilReady = entry.evilImg.getAttribute("src") === def.evil &&
          entry.evilImg.complete && entry.evilImg.naturalWidth > 0;
        if (showEvil && evilReady) {
          entry.evilImg.style.visibility = "visible";
          entry.img.style.visibility = "hidden";
        } else {
          entry.evilImg.style.visibility = "hidden";
          entry.img.style.visibility = "";
          setImgSrc(entry.img, showEvil ? def.evil : def.normal);
          // 未読み込みの間は前の絵を隠す（殺意レイヤー表示中は戻さない）
          hideUntilLoaded(entry.img, function () {
            return !(entry.id === selectedChar && evil);
          });
        }
      }
      var nameHtml = showEvil ? "殺意<br>" + charNameHTML(def) : charNameHTML(def);
      if (entry._nameHtml !== nameHtml) {
        entry._nameHtml = nameHtml;
        entry.name.innerHTML = nameHtml;
      }
      var label = showEvil
        ? "殺意の波動に目覚めた" + def.name + "（もう一度タップで戻る）。スキル：" + def.evilSkillName + "。" + def.evilSkillDesc
        : def.name + "をえらぶ。スキル：" + def.skillName + "。" + def.skillDesc +
          (on ? "。もう一度タップすると…？" : "");
      if (entry._label !== label) {
        entry._label = label;
        card.setAttribute("aria-label", label);
      }
    });
  }
  /* ポップ演出は WAAPI で。class付け替え＋offsetWidth読み
     （restartClass）は強制レイアウトになるため使わない。
     前のアニメーションが残っていたら止めてから再生し、新しいものを返す。 */
  function popAnim(el, prev, keyframes, duration) {
    if (reducedMotion || !el.animate) return prev;
    if (prev) prev.cancel();
    return el.animate(keyframes, { duration: duration, easing: "ease-out" });
  }
  function popCard(entry) {
    entry._popAnim = popAnim(entry.img, entry._popAnim, [
      { transform: "translateY(0) scale(1, 1)" },
      { transform: "translateY(-14px) scale(0.97, 1.04)", offset: 0.35 },
      { transform: "translateY(2px) scale(1.04, 0.95)", offset: 0.65 },
      { transform: "translateY(0) scale(1, 1)" }
    ], 380);
  }
  var previewPopAnim = null;
  function popPreview() {
    // 開始時の透明度が低いと変身絵が出るまで遅く感じるため、ほぼ不透明から
    previewPopAnim = popAnim(previewInner, previewPopAnim, [
      { transform: "translateY(10px) scale(0.97, 0.98)", opacity: 0.85 },
      { transform: "translateY(-8px) scale(0.985, 1.025)", opacity: 1, offset: 0.45 },
      { transform: "translateY(2px) scale(1.012, 0.99)", offset: 0.72 },
      { transform: "translateY(0) scale(1, 1)", opacity: 1 }
    ], 340);
  }
  // 現在フォームのスキル表示（通常／殺意）一式
  function currentSkill(def) {
    return evil
      ? { label: "殺意スキル", name: def.evilSkillName, desc: def.evilSkillDesc }
      : { label: "スキル", name: def.skillName, desc: def.skillDesc };
  }
  var lastSkillBarKey = "";
  function updateSkillBar(id) {
    var key = id + (evil ? ":evil" : "");
    if (key === lastSkillBarKey) return;
    lastSkillBarKey = key;
    var def = CHARACTERS[id];
    // フルネームはプレビュー枠内（previewName）だけに出す。下の見出しは重複させない
    if (evil) selectLabel.textContent = "殺意の波動に目覚めた！";
    else selectLabel.innerHTML = 'キャラをえらんでね <span class="evilHint">（もう一度タップで…？）</span>';
    var skill = currentSkill(def);
    skillLabel.textContent = skill.label;
    skillName.textContent = skill.name;
    skillDesc.textContent = skill.desc + "／必殺技：" + def.specialName;
    playTip.textContent = (evil && def.evilPlayTip) || def.playTip || "";
  }
  /* プレビューは2枚重ね（通常／殺意）の二重バッファ。
     殺意⇔通常の切替では src を差し替えず表示/非表示を入れ替えるだけに
     するので、画像の再読み込み・再デコード待ちが一切ない。
     裏の1枚には反対フォームの絵を描画後に先回りで入れて decode しておく。
     タイトル絵・難易度画面など今見えていない要素の差し替えも描画後へ。 */
  var previewLayers = [previewImg, previewImgAlt];
  var previewActive = 0;
  function updatePreviewImage(id) {
    var def = CHARACTERS[id];
    var previewSrc = evil ? def.evil : def.normal;
    var cur = previewLayers[previewActive];
    if (cur.getAttribute("src") !== previewSrc) {
      var back = previewLayers[1 - previewActive];
      if (back.getAttribute("src") === previewSrc) {
        // 裏に用意済みの絵へ即切替（src差し替えなし）
        back.classList.remove("previewHidden");
        back.removeAttribute("aria-hidden");
        cur.classList.add("previewHidden");
        cur.setAttribute("aria-hidden", "true");
        previewActive = 1 - previewActive;
        cur = back;
      } else {
        setImgSrc(cur, previewSrc); // 別キャラ選択直後など未用意の場合のみ
      }
    }
    // 未読み込みの間は前のキャラの絵を隠す（名前との不一致を防ぐ）
    hideUntilLoaded(cur);
    cur.alt = evil ? def.altEvil : def.altNormal;
    previewName.innerHTML = evil ? evilNameHTML(def) : charNameHTML(def);
  }
  // 裏レイヤーに反対フォームの絵を用意してデコードまで済ませる（描画後に呼ぶ）
  function primePreviewBack(id) {
    var def = CHARACTERS[id];
    if (!def) return;
    primeImgSrc(previewLayers[1 - previewActive], evil ? def.normal : def.evil);
  }
  // 次の殺意変身で要る絵・奇声を最優先で先読みする（出現時・選択時共通）
  function preloadEvilAssets(id) {
    preloadImages(charImageSrcs(CHARACTERS[id], ["evil", "evilChibi"]), true);
    preloadVoiceKinds(id, ["evil-start", "start"], true);
  }
  function primeCardEvil(id) {
    var entry = charCardEntry(id);
    if (!entry || isHiddenLocked(id)) return;
    primeImgSrc(entry.evilImg, CHARACTERS[id].evil);
  }
  function updateDeferredCharImages(id) {
    var def = CHARACTERS[id];
    titleCharImgs.forEach(function (entry) {
      var src = entry.id === id && evil ? CHARACTERS[entry.id].evilChibi : CHARACTERS[entry.id].chibi;
      setImgSrc(entry.img, src);
    });
    var diffSrc = evil ? def.evilChibi : def.chibi;
    setImgSrc(diffCharImg, diffSrc);
    diffCharName.innerHTML = previewName.innerHTML;
    var skill = currentSkill(def);
    diffSkillText.textContent =
      skill.label + "：" + skill.name + "／必殺技：" + def.specialName;
    specialBtnName.textContent = def.specialNameBtn || def.specialName;
    specialBtn.setAttribute("aria-label", "必殺技 " + def.specialName + "：" + def.specialDesc);
  }
  var selectSeq = 0;
  function selectChar(id, pop, onlyCard, forceNormal) {
    if (!CHARACTERS[id]) return 0;
    // 別キャラを選ぶと邪悪フォーム解除。forceNormal は隠しキャラ出現用で、
    // 直前のキャラが殺意フォームでも必ず通常フォームで出す。
    if (id !== selectedChar || forceNormal) evil = false;
    selectedChar = id;
    var seq = ++selectSeq;
    if (stage.dataset.char !== id) stage.dataset.char = id;
    stage.classList.toggle("evil", evil);
    syncBgm(); // 殺意フォームなら地獄、通常なら楽しい曲へ
    // 即時: プレビュー・選択状態だけを先に描画する（演出は後回し）
    updatePreviewImage(id);
    updateCharCards(id, onlyCard ? id : null);
    updateSkillBar(id);
    if (pop) {
      var entry = charCardEntry(id);
      if (entry) popCard(entry);
      popPreview();
    }
    /* 描画後: 見えていない要素の差し替えと先読み。
       ready 中は #girl が display:none なのでスプライト差し替え自体を
       省く（開始時に setSprite("chibi") される）。メトリクス無効化も
       ready 中は不要で、むしろ次フレームの placeGirl で強制レイアウトに
       なるため、プレイ中／リザルト中だけ行う。 */
    afterPaint(function () {
      if (seq !== selectSeq) return; // 連続タップ時は最新選択分だけ
      primePreviewBack(id); // 次の殺意⇔通常切替を即時にするため裏を用意
      primeCardEvil(id);
      updateDeferredCharImages(id);
      if (state === "playing" || state === "paused" || state === "ended") {
        setSprite(state === "ended" ? "normal" : "chibi");
        invalidateMetrics();
        if (state === "ended") setTimeout(invalidateMetrics, 500); // 幅トランジション後
      }
      preloadEvilAssets(id);
      preloadImages(charImageSrcs(CHARACTERS[id], ["chibi", "guts", "down"]));
      // 難易度ボイスは次の画面ですぐ使うので全種別より先に（殺意分も）
      preloadVoiceKinds(id, DIFF_VOICE_KINDS);
      preloadVoices(id);
    });
    return seq;
  }
  /* 選択ボイスは演出の描画後に再生する（Audio の読み込み・再生開始が
     タップ直後の描画を塞がないように）。連続タップ時は最新分だけ鳴らす。 */
  function playSelectVoice(seq) {
    afterPaint(function () {
      if (seq && seq !== selectSeq) return;
      playVoice("start");
    });
  }
  /* 隠しキャラの絵は、出現条件があと少し（6/8）まで進んだ時点で
     表示せず裏で先読みしておく。出現の瞬間に初回読み込みを待つと、
     音・バナーだけ先に出て絵の表示が遅れるため。タイトルや選択画面に
     絵が出ることはない（src を入れるのは保持用 Image だけ）。 */
  var hiddenImagesPrimed = false;
  function primeHiddenImages() {
    if (hiddenImagesPrimed) return;
    hiddenImagesPrimed = true;
    var def = CHARACTERS[HIDDEN_CHAR_ID];
    [def.normal, def.evil, def.chibi, def.evilChibi].forEach(function (src) {
      if (!src || preloadedImgs[src]) return;
      var img = new Image();
      img.decoding = "async";
      img.fetchPriority = "high";
      preloadedImgs[src] = img; // デコード済み絵を保持して再読み込みを防ぐ
      img.src = src;
      if (img.decode) img.decode().catch(function () {});
    });
  }
  function revealHiddenChar() {
    hiddenUnlock.unlocked = true;
    var def = CHARACTERS[HIDDEN_CHAR_ID];
    var entry = charCardEntry(HIDDEN_CHAR_ID);
    primeHiddenImages();
    /* 最後のタップは殺意変身なので、その変身バナー／フラッシュを消してから
       絵の読み込みを待たず即・通常フォームで選択する（forceNormal）。
       未読み込みの間は hideUntilLoaded が前のキャラの絵を隠すので、
       「名前・カードは幸子、絵は前のキャラ」という不一致にはならない。 */
    cancelTransformFx();
    if (entry) {
      entry.img.fetchPriority = "high";
      entry.card.style.display = "";
    }
    var seq = selectChar(HIDDEN_CHAR_ID, true, false, true);
    evilBannerCtl.show("隠しキャラ「" + def.name + "」出現！", 2400);
    sachikoFlash();
    sndFever();
    vibrate([60, 40, 60, 40, 160]);
    var cx = stageW() / 2, cy = stageH() * 0.38;
    sachikoRings(cx, cy, 3, 3.4);
    burst(cx, cy, 60, SACHIKO_COLORS,
      { sizeSpread: 16, distBase: 70, distSpread: 150, lift: 60, durBase: 750, durSpread: 450 });
    [0.18, 0.82].forEach(function (fx) {
      burst(stageW() * fx, stageH() * 0.28, 26, SACHIKO_COLORS,
        { sizeSpread: 13, distBase: 50, distSpread: 100, lift: 50, durBase: 700, durSpread: 400 });
    });
    spawnConfettiN(14);
    playSelectVoice(seq);
  }
  /* キャラ選択画面を離れたら隠しキャラを消し、進捗もリセットする。
     幸子を選択したまま難易度へ進んだ場合は、その回の選択だけは残して
     プレイできるようにし、タイトル／選択画面へ入る時点で選択も通常キャラへ
     戻す（showMenu 参照）。 */
  function resetHiddenUnlock() {
    hiddenUnlock.normal = [];
    hiddenUnlock.evil = [];
    hiddenUnlock.unlocked = false;
    var entry = charCardEntry(HIDDEN_CHAR_ID);
    if (entry) entry.card.style.display = "none";
    // 出現バナーが次の画面に残らないように消す
    evilBannerCtl.hide();
  }
  function recordCharSelect(id, isEvil) {
    if (hiddenUnlock.unlocked || BASE_CHAR_ORDER.indexOf(id) < 0) return false;
    var list = isEvil ? hiddenUnlock.evil : hiddenUnlock.normal;
    if (list.indexOf(id) < 0) list.push(id);
    var done = BASE_CHAR_ORDER.every(function (cid) {
      return hiddenUnlock.normal.indexOf(cid) >= 0 && hiddenUnlock.evil.indexOf(cid) >= 0;
    });
    // あと少しで出現する段階で、幸子の絵を裏で先読みして出現を即表示にする
    if (!done && hiddenUnlock.normal.length + hiddenUnlock.evil.length >= 6) {
      primeHiddenImages();
    }
    return done;
  }
  /* 選択画面に入った時点で選択されている通常キャラ（初期はラベンダーの子）は、
     タップし直さなくても通常選択済みとして数える。殺意フォームで入った場合は
     通常選択には数えない。 */
  function recordInitialCharSelect() {
    if (!evil && recordCharSelect(selectedChar, false)) revealHiddenChar();
  }
  function chooseChar(id) {
    // 選択中のキャラをもう一度タップ → 殺意の波動に目覚める（もう一度で戻る）。
    // 別キャラを選んだ場合は selectChar 側で殺意フォームが解除される。
    // 殺意⇔通常の切替は見た目最優先: ポップ演出（縮小・半透明から始まる）
    // は出さず即スナップ、通常へ戻る時は残ったバナー/フラッシュも即消す。
    // AudioContext の生成・再開は描画後（タップ直後の描画を塞がない）。
    lastCharTapAt = Date.now();
    var toggling = id === selectedChar;
    if (toggling) evil = !evil;
    var seq = selectChar(id, !toggling, toggling);
    // 殺意になった時だけ変身演出。それ以外（通常へ戻る／別キャラへ
    // 変える＝通常フォーム）では、残っているバナー・フラッシュを即消す。
    if (evil) transformFx(seq);
    else cancelTransformFx();
    afterPaint(ensureAudio);
    if (recordCharSelect(id, evil)) { revealHiddenChar(); return; }
    // 選択した瞬間にそのキャラの声でしゃべる（start音声）。
    // 演出の描画後に再生し、連続タップ時は最新選択分だけ鳴らす。
    // 音オフ時は playVoice 側で鳴らさない。
    playSelectVoice(seq);
  }
  charCards.forEach(function (entry) {
    onTap(entry.card, function () { chooseChar(entry.id); });
  });

  /* ---------- game state ---------- */
  /* 難易度: かんたん=60秒・ゆっくり・雲少なめ / ふつう=今まで通り45秒
     むずかしい=45秒・速い・雲多め・得点1.5倍 */
  var DIFFS = HC_DATA.DIFFS;
  var DIFF_ORDER = HC_DATA.DIFF_ORDER;
  // 難易度選択ボイス（殺意時の奇声分も含む）の先読みリスト
  var DIFF_VOICE_KINDS = ["easy", "normal", "hard",
    "evil-easy", "evil-normal", "evil-hard"];
  var selectedDiff = "normal"; // タイトルで選んでいる難易度
  var gameDiff = "normal";     // プレイ中の難易度（途中で変えない）
  function diffDef() { return DIFFS[gameDiff]; }
  // 難易度ボタンを DIFFS から生成する
  var diffBtns = DIFF_ORDER.map(function (id) {
    var btn = makeEl("button", "diffBtn");
    btn.type = "button";
    btn.setAttribute("data-diff", id);
    btn.setAttribute("aria-pressed", id === selectedDiff ? "true" : "false");
    appendAll(btn, [
      makeEl("span", "diffName", DIFFS[id].label),
      makeEl("span", "diffSub", DIFFS[id].desc)
    ]);
    diffList.appendChild(btn);
    return btn;
  });
  var GAME_TIME = 45;
  var totalTime = GAME_TIME; // 時間+5アイテムで伸びる
  var state = "ready"; // ready | playing | paused | ended
  // フレーム落ちが続く端末では自動で軽量表示へ落とす（セッション中は維持）。
  // 判定は frame() 側、効き目は burst/confetti 上限と CSS .lite。
  var liteMode = false;
  function setState(next) {
    state = next;
    stage.dataset.state = state;
    syncBgm();
    invalidateMetrics();
    // 幅トランジション後の測り直しはリザルトだけ。プレイ中に500ms後の
    // 強制レイアウトを起こさない（プレイ中はCSS側で幅トランジション自体を切る）。
    if (next === "ended") setTimeout(invalidateMetrics, 500);
  }
  var score = 0, combo = 0, maxCombo = 0, caught = 0, best = 0;
  var timeLeft = GAME_TIME, elapsed = 0, spawnTimer = 0, lastTickSec = GAME_TIME;
  /* アイテム効果の残り時間・バリアの残り回数 */
  var magnetLeft = 0, slowLeft = 0, doubleLeft = 0, barrierCount = 0;
  /* 破壊の筋肉（殺意お姉さん）: 6秒ごとに波動、発動中0.9秒は全部引き寄せる */
  var MUSCLE_WAVE_INTERVAL = 6;
  var muscleWaveTimer = 0, musclePullLeft = 0;
  var spawnsSincePower = 0;
  var items = [];
  var girlX = 0, targetX = 0, girlVel = 0;
  var speechTimer = null;
  /* フィーバータイム: 10コンボで発動、8秒間 得点2倍・出現率アップ・雲なし。
     フィーバー中は落としてもコンボが途切れない。20/30…コンボで+4秒延長できるが、
     1回のフィーバーは合計12秒まで（上限）。終了後は10秒クールダウンで再発動しない。 */
  var FEVER_TIME = 8, FEVER_EXTEND = 4, FEVER_MAX = 12, FEVER_COOLDOWN = 10;
  var fever = false, feverLeft = 0, feverElapsed = 0, feverCooldown = 0;
  /* 必殺技: キャッチでゲージが溜まり（フィーバー中は半分）、満タンで
     ボタン／スペース／Xキー発動。スキル・殺意スキル・フィーバーとは別枠で、
     発動してもそれらの状態は変えない（得点倍率もそのまま乗る）。 */
  var SPECIAL_MAX = 100;
  var specialGauge = 0, suppressSpecialGain = false;
  var megaLeft = 0;        // お姉さん「超筋肉キャッチ」
  var showerLeft = 0, showerTimer = 0, showerTotal = 12; // ハートシャワー／鳳凰乱舞の残り個数
  // 殺意フォーム時は言葉ではなく叫び声（evil- 付き）のボイスを使う
  function specialVoiceKind(ready) {
    return (evil ? "evil-special" : "special") + (ready ? "-ready" : "");
  }
  function gainSpecial(amount) {
    if (suppressSpecialGain || state !== "playing") return;
    var before = specialGauge;
    specialGauge = Math.min(SPECIAL_MAX, specialGauge + amount * (fever ? 0.5 : 1));
    if (before < SPECIAL_MAX && specialGauge >= SPECIAL_MAX) {
      sndSpecialReady();
      playVoice(specialVoiceKind(true));
      floatTextCenter(0.34, "必殺技 OK！", "big");
      vibrate([30, 30, 60]);
    }
  }
  var lastSpecialPct = -1, lastSpecialReady = null;
  function updateSpecialBtn() {
    var pct = Math.floor(specialGauge / SPECIAL_MAX * 100);
    if (pct !== lastSpecialPct) {
      lastSpecialPct = pct;
      // height（レイアウト）ではなく transform で伸ばす
      specialGaugeFill.style.transform = "scaleY(" + (pct / 100) + ")";
      specialBtnPct.textContent = pct >= 100 ? "発動可！" : pct + "%";
    }
    var ready = specialGauge >= SPECIAL_MAX;
    var readyOn = ready && state === "playing";
    if (readyOn !== lastSpecialReady) {
      lastSpecialReady = readyOn;
      specialBtn.disabled = !ready;
      specialBtn.classList.toggle("ready", readyOn);
    }
  }
  var confettiTimer = 0;
  var reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- shared ranking TOP100 (Supabase REST) ---------- */
  var SUPABASE_URL = "https://bkgltqhtuhlxpdpwmsnf.supabase.co";
  var SUPABASE_KEY = "sb_publishable_hRuNWGcBi7FY-UyUCJgPHw_6p_dalDP";
  var RANK_LIMIT = 100;
  var rankBodies = [$("titleRankBody"), $("endRankBody")];
  var entryForm = $("entryForm");
  var entryName = $("entryName");
  var entryBtn = $("entryBtn");
  var entryStatus = $("entryStatus");
  var lastRankRows = null;
  var rankReqSeq = 0;
  // ランキングの難易度タブ（"all" か DIFFS のキー）。タイトル／リザルトで共有。
  // 記録は character 欄に "lavender:hard" 形式で難易度が入っているので、
  // サーバー側で末尾一致（like *:hard）で絞る。難易度なしの旧記録は「すべて」のみ。
  var rankTab = "all";
  var rankCache = {}; // tab -> rows（タブ切替を即時にし、再取得は裏で更新）
  var myEntryId = null;
  var entrySending = false, entrySubmitted = false, entryGameSeq = 0;

  function supabaseFetch(path, options) {
    options = options || {};
    options.headers = {
      "apikey": SUPABASE_KEY,
      "Authorization": "Bearer " + SUPABASE_KEY,
      "Content-Type": "application/json"
    };
    if (options.prefer) options.headers["Prefer"] = options.prefer;
    delete options.prefer;
    var timer = null;
    if (window.AbortController) {
      var ctrl = new AbortController();
      options.signal = ctrl.signal;
      timer = setTimeout(function () { ctrl.abort(); }, 8000);
    }
    return fetch(SUPABASE_URL + path, options).then(function (res) {
      if (timer) clearTimeout(timer);
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.json();
    }, function (err) {
      if (timer) clearTimeout(timer);
      throw err;
    });
  }
  function parseCharField(value) {
    // character欄は "lavender:hard" のように難易度付きで保存する（旧記録は難易度なし）
    // 邪悪フォームは "lavender-evil:hard"
    var parts = String(value || "").split(":");
    var evilFlag = /-evil$/.test(parts[0]);
    return { char: parts[0].replace(/-evil$/, ""), evil: evilFlag, diff: DIFFS[parts[1]] ? parts[1] : null };
  }
  // 旧記録のキャラ欄は日本語名のことがあるので、キャラIDへ寄せる
  var RANK_CHAR_ALIASES = {
    "ラベンダーの子": "lavender", "ラベンダー": "lavender",
    "座頭市": "swordsman",
    "大人のお姉さん": "oneesan", "お姉さん": "oneesan",
    "陰湿男子": "gloomy"
  };
  function resolveCharId(value) {
    if (CHARACTERS[value]) return value;
    return RANK_CHAR_ALIASES[value] || null;
  }
  function charShortName(value) {
    var id = resolveCharId(value);
    return id ? CHARACTERS[id].shortName : (value ? String(value) : "—");
  }
  function rankDateText(value) {
    var d = new Date(value);
    if (isNaN(d.getTime())) return "";
    return (d.getMonth() + 1) + "/" + d.getDate();
  }
  function buildRankRow(row, idx) {
    var parsed = parseCharField(row.character);
    var charId = resolveCharId(parsed.char);
    var name = makeEl("span", "rankName", row.name ? String(row.name) : "ななし");
    name.title = name.textContent;
    var chr = makeEl("span",
      "rankChar" + (parsed.evil ? " evil" : charId && charId !== "lavender" ? " " + charId : ""),
      (parsed.evil ? "殺意" : "") + charShortName(parsed.char));
    if (parsed.evil && CHARACTERS[parsed.char]) {
      chr.title = "殺意の波動に目覚めた\n" + CHARACTERS[parsed.char].name;
    }
    var score = makeEl("span", "rankScore", (parseInt(row.score, 10) || 0) + " ");
    score.appendChild(makeEl("small", null, "点"));
    var diff = parsed.diff
      ? makeEl("span", "rankDiff " + parsed.diff, DIFFS[parsed.diff].label)
      : makeEl("span");
    return appendAll(
      makeEl("li", "rankRow" + (myEntryId && row.id === myEntryId ? " me" : "")),
      [makeEl("span", "rankNum", idx + 1), name, chr, diff,
       makeEl("span", "rankDate", rankDateText(row.created_at)), score]);
  }
  function renderRankings(rows, loading) {
    rankBodies.forEach(function (body) {
      body.innerHTML = "";
      if (!rows || rows.length === 0) {
        body.appendChild(makeEl("p", "rankMsg",
          loading ? "よみこみ中…"
            : rows ? (rankTab === "all" ? "まだ記録がないよ。1位をねらおう！"
                : DIFFS[rankTab].label + "の記録はまだないよ。1位をねらおう！")
            : "ランキングをよみこめなかったよ"));
        return;
      }
      var list = makeEl("ol", "rankList");
      rows.slice(0, RANK_LIMIT).forEach(function (row, idx) {
        list.appendChild(buildRankRow(row, idx));
      });
      body.appendChild(list);
    });
  }
  var RANK_TABS = [["all", "すべて"]].concat(
    DIFF_ORDER.map(function (id) { return [id, DIFFS[id].label]; }));
  var rankTabBtns = [];
  function syncRankTabs() {
    rankTabBtns.forEach(function (btn) {
      var on = btn.getAttribute("data-rank-tab") === rankTab;
      btn.classList.toggle("on", on);
      btn.setAttribute("aria-selected", on ? "true" : "false");
    });
  }
  function setRankTab(tab, fetchFresh) {
    if (tab !== "all" && !DIFFS[tab]) tab = "all";
    rankTab = tab;
    syncRankTabs();
    if (rankCache[tab]) { lastRankRows = rankCache[tab]; renderRankings(lastRankRows); }
    else renderRankings(null, true);
    if (fetchFresh !== false) fetchRanking();
  }
  // タイトル／リザルト両方のタブ行を生成（タップがタイトル遷移に伝わらないよう止める）
  document.querySelectorAll(".rankTabs").forEach(function (box) {
    RANK_TABS.forEach(function (tab) {
      var btn = makeEl("button", "rankTab", tab[1]);
      btn.type = "button";
      btn.setAttribute("role", "tab");
      btn.setAttribute("data-rank-tab", tab[0]);
      btn.addEventListener("pointerdown", function (e) { e.stopPropagation(); });
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        if (rankTab !== tab[0]) setRankTab(tab[0]);
      });
      rankTabBtns.push(btn);
      box.appendChild(btn);
    });
  });
  syncRankTabs();
  function fetchRanking() {
    var tab = rankTab;
    var seq = ++rankReqSeq;
    var path = "/rest/v1/scores?select=id,name,score,character,created_at" +
      "&order=score.desc,created_at.asc&limit=" + RANK_LIMIT +
      (tab === "all" ? "" : "&character=like.*" + encodeURIComponent(":" + tab));
    return supabaseFetch(path, { method: "GET" }).then(function (rows) {
      if (!Array.isArray(rows)) rows = [];
      rankCache[tab] = rows;
      if (seq === rankReqSeq && tab === rankTab) {
        lastRankRows = rows;
        renderRankings(rows);
      }
      return rows;
    }).catch(function () {
      // 通信失敗でもゲームは止めない。前に取れた表示があれば残す。
      if (seq === rankReqSeq && tab === rankTab && !rankCache[tab]) renderRankings(null);
      return null;
    });
  }
  function resetEntry() {
    entryGameSeq++;
    entrySending = false;
    entrySubmitted = false;
    myEntryId = null;
    entryName.disabled = false;
    entryBtn.disabled = false;
    entryBtn.textContent = "ランキングに登録";
    entryStatus.textContent = "名前が空のままなら「ななし」で登録するよ";
    entryStatus.className = "entryStatus";
  }
  entryForm.addEventListener("submit", function (e) {
    e.preventDefault();
    if (entrySending || entrySubmitted || state !== "ended") return;
    var name = entryName.value.replace(/\s+/g, " ").trim().slice(0, 12) || "ななし";
    var seq = entryGameSeq;
    var finalScoreValue = score;
    var charValue = selectedChar + (evil ? "-evil" : "") + ":" + gameDiff;
    entrySending = true;
    entryName.disabled = true;
    entryBtn.disabled = true;
    entryStatus.textContent = "登録中…";
    entryStatus.className = "entryStatus";
    supabaseFetch("/rest/v1/scores", {
      method: "POST",
      prefer: "return=representation",
      body: JSON.stringify({ name: name, score: finalScoreValue, character: charValue })
    }).then(function (rows) {
      var insertedId = (Array.isArray(rows) && rows[0] && rows[0].id) || null;
      if (seq === entryGameSeq) {
        entrySending = false;
        entrySubmitted = true;
        myEntryId = insertedId;
        entryBtn.textContent = "登録したよ！";
        entryStatus.textContent = "登録したよ！";
        entryStatus.className = "entryStatus ok";
        ensureAudio();
        tones([[1318.51, 0.22, "triangle", 0.2], [1760, 0.3, "triangle", 0.16, 0.09]]);
      } else {
        myEntryId = insertedId;
      }
      // 登録後は自分の難易度タブに切り替えて、その中での順位を見せる
      setRankTab(gameDiff, false);
      return fetchRanking().then(function (top) {
        if (seq !== entryGameSeq || !top || !insertedId) return;
        var inTop = top.some(function (r) { return r.id === insertedId; });
        entryStatus.textContent = inTop
          ? DIFFS[gameDiff].label + " TOP" + RANK_LIMIT + "入り！登録したよ！"
          : "登録したよ！" + DIFFS[gameDiff].label + " TOP" + RANK_LIMIT + "入りはならず…つぎがんばろう";
      });
    }).catch(function () {
      if (seq !== entryGameSeq) { fetchRanking(); return; }
      entrySending = false;
      entryName.disabled = false;
      entryBtn.disabled = false;
      entryStatus.textContent = "登録できなかったよ。通信をたしかめて、もう一回ためしてね";
      entryStatus.className = "entryStatus ng";
    });
  });

  /* サイズ計測キャッシュ: clientWidth/offsetWidth 等の読み取りは
     直前のDOM書き込みと重なると強制レイアウト（カクつき）になるため、
     毎フレームは測らず、画面遷移・リサイズ時だけ測り直す。 */
  var metrics = { stageW: 0, stageH: 0, stageLeft: 0, girlW: 180, girlH: 220, girlTop: 0, speechW: 140 };
  var metricsDirty = true;
  function refreshMetrics() {
    metrics.stageW = stage.clientWidth;
    metrics.stageH = stage.clientHeight;
    // ポインター座標換算用。pointermove毎の getBoundingClientRect を避ける
    metrics.stageLeft = stage.getBoundingClientRect().left;
    var gw = girl.offsetWidth, gh = girl.offsetHeight;
    if (gw > 0) metrics.girlW = gw;
    if (gh > 0) { metrics.girlH = gh; metrics.girlTop = girl.offsetTop; }
    var sw = speech.offsetWidth;
    if (sw > 0) metrics.speechW = sw;
    metricsDirty = false;
  }
  function invalidateMetrics() { metricsDirty = true; }
  function metric(key) { if (metricsDirty) refreshMetrics(); return metrics[key]; }
  function stageW() { return metric("stageW"); }
  function stageH() { return metric("stageH"); }
  function girlW() { return metric("girlW"); }
  function girlH() { return metric("girlH"); }
  // キャッチ判定の中心X（キャラごとの絵のずれ catchOffset を含む）
  function girlCenterX() { return girlX + girlW() * charDef().catchOffset; }
  // キャラの体まわりのエフェクト位置Y（ratio: 足元からの高さ割合）
  function girlFxY(ratio) { return stageH() - 34 - girlH() * ratio; }

  var lastGirlTransform = "", lastSpeechX = -999, lastSpeechY = -999;
  function placeGirl() {
    var half = girlW() / 2;
    girlX = clamp(girlX, half - 14, stageW() - half + 14);
    var tilt = clamp(girlVel * 0.55, -9, 9);
    // left書き換え（レイアウト対象）をやめ transform だけで動かす。
    // 座標は整数px・傾きは0.2度刻みに丸める（小数px移動は大きなキャラ絵の
    // 再サンプリングを毎フレーム起こす。丸めても見た目は変わらない）。
    var tf = "translate3d(" + px(girlX) + "px,0,0) translateX(-50%) rotate(" +
      (Math.round(tilt * 5) / 5) + "deg)";
    if (tf !== lastGirlTransform) { girl.style.transform = tf; lastGirlTransform = tf; }
    // speech bubble follows the body centre, clamped inside stage。
    // left/top書き込みは2px以上動いた時だけ（topはプレイ中ほぼ不変）。
    // 吹き出しが隠れている間は left/top（レイアウト対象）を書き換えない。
    // 表示開始時は say() が lastSpeechX を戻して置き直す。
    if (!speech.classList.contains("show")) return;
    var halfSpeech = metrics.speechW / 2 + 6;
    var sx = Math.round(clamp(girlCenterX(), halfSpeech, stageW() - halfSpeech) / 3) * 3;
    var sy = px((metrics.girlTop || stageH() - 34 - girlH()) - 12);
    if (sx !== lastSpeechX) { speech.style.left = sx + "px"; lastSpeechX = sx; }
    if (sy !== lastSpeechY) { speech.style.top = sy + "px"; lastSpeechY = sy; }
  }

  /* voiceKind: "start" / "fever" / "win" / "lose" / "combo" / "item" / "time"
     = 対応する音声ファイルを再生（優先度は VOICE_PRIORITY 参照）。
     雲ヒット（cls="ossan"）は全員共通のおっさん声（pain）。
     省略したセリフは吹き出しのみ（キャッチ毎の短いセリフは読み上げない）。 */
  var speechWidthCache = {}; // セリフ -> 吹き出し幅（同じ文で測り直さない）
  function say(text, ms, cls, voiceKind) {
    speech.textContent = text;
    // 吹き出し幅は次フレームで測る（取得の瞬間に強制レイアウトしない）。
    // 同じセリフはキャッシュを使い、キャッチの瞬間に測り直さない。
    var cacheKey = (cls || "") + ":" + text;
    if (speechWidthCache[cacheKey]) {
      metrics.speechW = speechWidthCache[cacheKey];
    } else {
      requestAnimationFrame(function () {
        var w = speech.offsetWidth;
        if (w > 0) { metrics.speechW = w; speechWidthCache[cacheKey] = w; }
      });
    }
    speech.classList.toggle("ossan", cls === "ossan");
    speech.classList.add("show");
    lastSpeechX = -999; // 隠れている間にキャラが動いていた分を置き直す
    if (state !== "ready") placeGirl();
    if (speechTimer) clearTimeout(speechTimer);
    speechTimer = setTimeout(function () { speech.classList.remove("show"); }, ms || 1300);
    if (cls === "ossan") playVoice("pain");
    else if (voiceKind) playVoice(voiceKind);
  }

  function scoreMult() {
    return (combo >= 20 ? 3 : combo >= 10 ? 2 : 1) *
           (fever ? 2 : 1) * (doubleLeft > 0 ? 2 : 1) * diffDef().score;
  }
  var effectEls = {}; // key -> {el,labelEl,barEl,lastLabel,lastRatio}
  var effectElCount = 0;
  function setEffectPill(key, label, ratio) {
    var rec = effectEls[key];
    if (label === null) {
      if (rec) { rec.el.remove(); delete effectEls[key]; effectElCount--; }
      return;
    }
    if (!rec) {
      var el = makeEl("div", "effectPill");
      var labelEl = makeEl("span", "eLabel");
      var barWrap = makeEl("span", "eBarWrap");
      var barEl = makeEl("span", "eBar");
      barWrap.appendChild(barEl);
      appendAll(el, [labelEl, barWrap]);
      effectPills.appendChild(el);
      rec = effectEls[key] = { el: el, labelEl: labelEl, barEl: barEl, lastLabel: null, lastRatio: -1 };
      effectElCount++;
    }
    if (label !== rec.lastLabel) { rec.labelEl.textContent = label; rec.lastLabel = label; }
    var r = Math.round(clamp(ratio, 0, 1) * 50) / 50; // 2%刻みで十分
    if (r !== rec.lastRatio) { rec.barEl.style.transform = "scaleX(" + r + ")"; rec.lastRatio = r; }
  }
  function toggleClassIf(el, cls, on) {
    if (el.classList.contains(cls) !== on) el.classList.toggle(cls, on);
  }
  var lastHud = { score: -1, combo: -1, sec: -1, mult: -1, feverSec: -1, cooldownSec: -1,
                  feverBarQ: -1, timeBarQ: -1 };
  // バーは0.5%刻みでだけ書き込む（毎フレームのstyle書き換えを避ける）
  function setBarScale(el, ratio, lastQ) {
    var q = Math.round(clamp(ratio, 0, 1) * 200);
    if (q !== lastQ) el.style.transform = "scaleX(" + (q / 200) + ")";
    return q;
  }
  var lastHudAt = 0, hudPending = false;
  function updateHud(force) {
    // 同時キャッチで1フレームに何度も呼ばれても1回にまとめる。
    // 間引いた分は定期更新（20Hz）で追いつく。画面遷移などは force。
    var nowH = performance.now();
    if (!force && state === "playing" && nowH - lastHudAt < 34) { hudPending = true; return; }
    lastHudAt = nowH; hudPending = false;
    if (score !== lastHud.score) { scoreVal.textContent = score; lastHud.score = score; }
    var mult = scoreMult();
    if (combo !== lastHud.combo || mult !== lastHud.mult) {
      lastHud.combo = combo; lastHud.mult = mult;
      toggleClassIf(comboPill, "on", combo >= 3);
      toggleClassIf(comboPill, "hot", mult > 1);
      comboPill.textContent = combo + " コンボ" +
        (mult > 1 ? " ×" + (Math.round(mult * 10) / 10) : "");
    }
    toggleClassIf(feverPill, "on", fever);
    toggleClassIf(feverPill, "ending", fever && feverLeft <= 2);
    if (fever) {
      var fsec = Math.ceil(feverLeft);
      if (fsec !== lastHud.feverSec) {
        lastHud.feverSec = fsec;
        feverText.textContent = "FEVER ×2 のこり" + fsec + "秒";
      }
      // バーは上限12秒に対する残り（延長しても満タンには戻らない）
      lastHud.feverBarQ = setBarScale(feverBar, feverLeft / FEVER_MAX, lastHud.feverBarQ);
    }
    toggleClassIf(cooldownPill, "on", !fever && feverCooldown > 0 && state === "playing");
    if (feverCooldown > 0) {
      var csec = Math.ceil(feverCooldown);
      if (csec !== lastHud.cooldownSec) {
        lastHud.cooldownSec = csec;
        cooldownPill.textContent = "フィーバー充電中…あと" + csec + "秒";
      }
    }
    var muscleOn = hasEvilSkill("muscle") && state === "playing";
    var phoenixOn = hasEvilSkill("phoenix") && state === "playing";
    // 効果が何も無く、消すべきピルも残っていない間は配列も文字列も作らない
    var anyEffect = magnetLeft > 0 || slowLeft > 0 || doubleLeft > 0 || barrierCount > 0 ||
      muscleOn || megaLeft > 0 || phoenixOn || showerLeft > 0;
    if (anyEffect || effectElCount) {
      [
        ["magnet", magnetLeft > 0 ? "磁石 すいよせ " + Math.ceil(magnetLeft) + "秒" : null, magnetLeft / 5],
        ["slow", slowLeft > 0 ? "スロー ゆっくり " + Math.ceil(slowLeft) + "秒" : null, slowLeft / 5],
        ["double", doubleLeft > 0 ? "2倍スター 得点2倍 " + Math.ceil(doubleLeft) + "秒" : null, doubleLeft / 10],
        ["barrier", barrierCount > 0 ? "バリア ×" + barrierCount + "（雲を防ぐ）" : null, 1],
        ["muscle",
          muscleOn ? (musclePullLeft > 0 ? "破壊の筋肉 波動発動中！" :
            "破壊の筋肉 波動まで" + Math.ceil(muscleWaveTimer) + "秒") : null,
          musclePullLeft > 0 ? 1 : 1 - muscleWaveTimer / MUSCLE_WAVE_INTERVAL],
        ["mega", megaLeft > 0 ? "超筋肉キャッチ " + Math.ceil(megaLeft) + "秒" : null, megaLeft / 6],
        ["phoenix", phoenixOn ? "鳳凰の衣装 吸い寄せ中" : null, 1],
        ["shower", showerLeft > 0 ? charDef().specialNameBtn.replace("\n", "") + " のこり" + showerLeft + "個" : null, showerLeft / showerTotal]
      ].forEach(function (pill) { setEffectPill(pill[0], pill[1], pill[2]); });
    }
    updateSpecialBtn();
    toggleClassIf(girl, "shieldOn", barrierCount > 0 && state === "playing");
    toggleClassIf(girl, "magnetOn", magnetLeft > 0 && state === "playing");
    var sec = Math.max(0, Math.ceil(timeLeft));
    if (sec !== lastHud.sec) { timeVal.textContent = sec; lastHud.sec = sec; }
    lastHud.timeBarQ = setBarScale(timeBar, timeLeft / totalTime, lastHud.timeBarQ);
    toggleClassIf(timePill, "danger", state === "playing" && timeLeft <= 5.5);
  }

  /* ---------- fx ---------- */
  var PARTICLE_COLORS = ["#f472b6", "#fbbf24", "#a78bfa", "#fff", "#f9a8d4"];
  var EVIL_PARTICLE_COLORS = ["#dc2626", "#7f1d1d", "#111827", "#fca5a5", "#f59e0b"];
  function particleColors() { return evil ? EVIL_PARTICLE_COLORS : PARTICLE_COLORS; }
  /* 星型パーティクルを放射状に飛ばす。opts で大きさ・距離・速さを変えられる
     （変身演出は少し大きく遠くまで）。 */
  /* 粒子・フロート文字・紙吹雪は使い回す（生成/破棄の繰り返しと
     同時アニメーション数がカクつきの元）。上限を超えたら間引く。 */
  var particlePool = [], activeParticles = 0, PARTICLE_CAP = 24;
  function burst(x, y, n, colors, opts) {
    if (reducedMotion) n = Math.min(n, 8);
    // 殺意幸子は吸い寄せで同時キャッチが連発する。粒子が溜まっている間は
    // 1回分を間引いて、同時アニメーション数を抑える（派手さは密度で残る）。
    // 上限は24（軽量モード10）: clip-path付き粒子の同時アニメーションが
    // iOS Safari の合成負荷の中心になるため抑える。
    var cap = liteMode ? 10 : PARTICLE_CAP;
    if (activeParticles > cap * 0.55) n = Math.ceil(n / 2);
    if (activeParticles > cap * 0.8) n = Math.ceil(n / 2);
    n = Math.min(n, Math.max(0, cap - activeParticles));
    x = px(x); y = px(y);
    var cols = colors || PARTICLE_COLORS;
    opts = opts || {};
    var sizeSpread = opts.sizeSpread || 12;
    var distBase = opts.distBase || 42;
    var distSpread = opts.distSpread || 66;
    var lift = opts.lift || 34;
    var durBase = opts.durBase || 560;
    var durSpread = opts.durSpread || 320;
    for (var i = 0; i < n; i++) {
      var p = particlePool.pop() || makeEl("div", "particle");
      p.style.display = "";
      stage.appendChild(p);
      activeParticles++;
      p.style.background = cols[i % cols.length];
      // 位置・大きさは left/top/width/height（レイアウト対象）ではなく
      // transform だけで表す（基準サイズ14px、scaleで大きさを変える）
      var sc = (8 + Math.random() * sizeSpread) / 14;
      var ang = Math.random() * Math.PI * 2;
      var dist = distBase + Math.random() * distSpread;
      var dx = px(Math.cos(ang) * dist), dy = px(Math.sin(ang) * dist - lift);
      (function (el) {
        var anim = el.animate([
          { transform: "translate3d(" + x + "px," + y + "px,0) translate(-50%,-50%) scale(" + sc + ") rotate(0deg)", opacity: 1 },
          { transform: "translate3d(" + (x + dx) + "px," + (y + dy) + "px,0) translate(-50%,-50%) scale(" + (sc * 0.2) + ") rotate(" + (140 + Math.random() * 160) + "deg)", opacity: 0 }
        ], { duration: durBase + Math.random() * durSpread, easing: "cubic-bezier(.17,.67,.35,1)" });
        anim.onfinish = function () {
          activeParticles--;
          releaseFx(el, particlePool, PARTICLE_CAP);
        };
      })(p);
    }
  }
  var floatPool = [], activeFloats = 0;
  var FLOAT_POOL_CAP = 12; // 得点ポップアップ等のDOMプール上限
  function floatText(x, y, text, cls) {
    // 同時キャッチで得点文字が重なりすぎる時は間引く（影付き文字は描画が重い）。
    // 大きな告知（big/evil/コンボ節目）は優先して出す。
    var priority = /(^| )(big|evil|comboMilestone)( |$)/.test(cls || "");
    if (activeFloats >= (liteMode ? 4 : 8) && !priority) return;
    x = px(x); y = px(y);
    activeFloats++;
    var el = floatPool.pop() || makeEl("div");
    el.className = "floatText" + (cls ? " " + cls : "");
    el.style.display = "";
    el.textContent = text;
    stage.appendChild(el);
    var base = "translate3d(" + x + "px," + y + "px,0) ";
    var anim = el.animate([
      { transform: base + "translate(-50%,-50%) scale(0.7)", opacity: 0 },
      { transform: base + "translate(-50%,-90%) scale(1.12)", opacity: 1, offset: 0.25 },
      { transform: base + "translate(-50%,-190%) scale(1)", opacity: 0 }
    ], { duration: 880, easing: "ease-out" });
    anim.onfinish = function () { activeFloats--; releaseFx(el, floatPool, FLOAT_POOL_CAP); };
  }
  // 画面中央の大きなお知らせ文字（yRatio はステージ高さに対する割合）
  function floatTextCenter(yRatio, text, cls) {
    floatText(stageW() / 2, stageH() * yRatio, text, cls);
  }
  /* キャッチ位置の小さなリング＋斬撃風ライン。キャラ別カラーはCSSクラスで
     色分けし、殺意フォームは赤黒寄りにする。プール再利用＋間引きで上限付き。 */
  var catchRingPool = [], activeCatchRings = 0, catchRingGate = throttleGate(80);
  function catchRingFx(x, y) {
    if (reducedMotion || activeCatchRings >= (liteMode ? 3 : 6)) return;
    if (!catchRingGate()) return;
    activeCatchRings++;
    var el = catchRingPool.pop() || makeEl("div");
    el.className = "catchRing char-" + selectedChar + (evil ? " evilRing" : "");
    el.style.display = "";
    el.style.left = px(x) + "px";
    el.style.top = px(y) + "px";
    stage.appendChild(el);
    var anim = el.animate([
      { transform: "translate(-50%,-50%) scale(0.35) rotate(-14deg)", opacity: 1 },
      { transform: "translate(-50%,-50%) scale(1.18) rotate(10deg)", opacity: 0 }
    ], { duration: 380, easing: "cubic-bezier(.17,.67,.35,1)" });
    anim.onfinish = function () {
      activeCatchRings--;
      releaseFx(el, catchRingPool, 8);
    };
  }
  /* 座頭市の雲斬り: 白い斬撃ラインが雲を斜めに切り裂く（殺意版は赤い二重斬り） */
  function slashFx(x, y, evilSlash) {
    if (reducedMotion) return;
    var slashes = [{ rot: -38, mid: 1.15, end: 1.3, dur: 380, delay: 0 }];
    if (evilSlash) slashes.push({ rot: 34, mid: 1.2, end: 1.35, dur: 430, delay: 60 });
    slashes.forEach(function (slash) {
      var el = fxEl("slashFx" + (evilSlash ? " evil" : ""), x, y);
      var base = "translate(-50%,-50%) rotate(" + slash.rot + "deg) scaleX(";
      animateRemove(el, [
        { transform: base + "0.15)", opacity: 0 },
        { transform: base + slash.mid + ")", opacity: 1, offset: 0.3 },
        { transform: base + slash.end + ")", opacity: 0 }
      ], { duration: slash.dur, easing: "ease-out", delay: slash.delay });
    });
  }
  /* 広がるリング演出の共通ループ。class名・キーフレーム・長さは
     リング番号 i ごとに呼び出し側が決める。 */
  function ringFx(x, y, count, classFor, keyframesFor, durationFor, delayStep) {
    if (reducedMotion) return;
    for (var r = 0; r < count; r++) {
      animateRemove(fxEl(classFor(r), x, y), keyframesFor(r),
        { duration: durationFor(r), easing: "cubic-bezier(.17,.67,.35,1)", delay: r * (delayStep || 0) });
    }
  }
  /* 滅殺ハートの爆発リング */
  function explosionFx(x, y) {
    burst(x, y, 18, EVIL_PARTICLE_COLORS);
    ringFx(x, y, 1,
      function () { return "explosionRing"; },
      function () { return [
        { transform: "translate(-50%,-50%) scale(0.18)", opacity: 1 },
        { transform: "translate(-50%,-50%) scale(1)", opacity: 0.95, offset: 0.45 },
        { transform: "translate(-50%,-50%) scale(1.18)", opacity: 0 }
      ]; },
      function () { return 460; });
  }
  /* 幸子専用の派手演出: 赤白金のリング＋放射粒子。
     filter/blurは使わず transform/opacity のみで軽く。 */
  var SACHIKO_COLORS = ["#dc2626", "#f59e0b", "#ffffff", "#f472b6", "#fde047"];
  function sachikoRings(x, y, count, maxScale) {
    ringFx(x, y, count,
      function (r) { return "sachikoRing" + (r % 2 ? " gold" : ""); },
      function (r) { return [
        { transform: "translate(-50%,-50%) scale(0.25) rotate(0deg)", opacity: 1 },
        { transform: "translate(-50%,-50%) scale(" + maxScale + ") rotate(" + (r % 2 ? -24 : 24) + "deg)", opacity: 0 }
      ]; },
      function (r) { return 760 + r * 130; }, 110);
  }
  function sachikoFlash() {
    flashFx(evilFlash, 1, 700);
    flashFx(flash, 1, 900);
  }
  /* 破壊の筋肉の波動リング（キャラから画面いっぱいに広がる） */
  function muscleWaveFx(x, y) {
    burst(x, y, 15, EVIL_PARTICLE_COLORS);
    ringFx(x, y, 2,
      function () { return "muscleWaveRing"; },
      function () { return [
        { transform: "translate(-50%,-50%) scale(0.4)", opacity: 1 },
        { transform: "translate(-50%,-50%) scale(5.2)", opacity: 0 }
      ]; },
      function () { return 780; }, 140);
  }
  /* 画面を揺らす（破壊の筋肉・滅殺の巻き込み時） */
  function shakeStage(strength) {
    if (reducedMotion) return;
    var a = strength || 7;
    stage.animate([
      { transform: "translate(0,0)" },
      { transform: "translate(" + (-a) + "px," + (a * 0.6) + "px)" },
      { transform: "translate(" + a + "px," + (-a * 0.5) + "px)" },
      { transform: "translate(" + (-a * 0.6) + "px," + (-a * 0.4) + "px)" },
      { transform: "translate(" + (a * 0.4) + "px," + (a * 0.3) + "px)" },
      { transform: "translate(0,0)" }
    ], { duration: 340, easing: "ease-out" });
  }
  /* キャッチ時の跳ね／震えは WAAPI で。class付け替え＋offsetWidth読み
     （強制レイアウト）を毎キャッチやらない。 */
  var girlBounceAnim = null, bounceGate = throttleGate(140);
  function bounceGirl(cls) {
    if (reducedMotion) return;
    // 同時キャッチで毎回アニメーションを作り直さない（hurtShake は優先）
    if (cls !== "hurtShake" && !bounceGate()) return;
    if (girlBounceAnim) girlBounceAnim.cancel();
    girlBounceAnim = cls === "hurtShake"
      ? girlImg.animate([
          { transform: "translateX(0)" },
          { transform: "translateX(-7px) rotate(-2deg)", offset: 0.2 },
          { transform: "translateX(6px) rotate(2deg)", offset: 0.45 },
          { transform: "translateX(-4px)", offset: 0.7 },
          { transform: "translateX(0)" }
        ], { duration: 400, easing: "ease-in-out" })
      : girlImg.animate([
          { transform: "translateY(0) scale(1,1)" },
          { transform: "translateY(-16px) scale(0.96,1.05)", offset: 0.35 },
          { transform: "translateY(2px) scale(1.05,0.94)", offset: 0.65 },
          { transform: "translateY(0) scale(1,1)" }
        ], { duration: 340, easing: "ease-out" });
  }

  /* ---------- リザルト画面の疑似3Dキャラ ----------
     アイドル: ゆらゆら浮遊しながら左右にゆっくり回転（rotateY/rotateX）。
     ドラッグ: 指・マウスに追従して大きく傾き、離すとバネで戻る
     （勢いよく離すと少し回ってから戻る）。マウスホバーでも少し傾く。
     影・光沢・キラキラも回転と浮遊に連動する。両キャラ共通。 */
  var r3 = {
    ry: 0, rx: 0, vy: 0, vx: 0, scale: 1,
    tRy: 0, tRx: 0,
    dragging: false, dragId: null,
    startX: 0, startY: 0, startRy: 0, startRx: 0,
    lastTRy: 0, lastTRx: 0, lastMoveT: 0, flingVy: 0, flingVx: 0,
    hovering: false, hoverRy: 0, hoverRx: 0,
    shadowTop: 0, layoutAt: 0, confettiAt: 0
  };
  // リザルトのポーズ: 1000点以上ガッツ / 500点未満ガッカリ / その間は通常
  var resultPose = "normal";

  // キラキラ粒子をキャラの周りに散らす（表示はリザルト画面だけCSSで）
  (function makeResultSparkles() {
    var colors = PARTICLE_COLORS.concat("#fde047");
    for (var i = 0; i < 16; i++) {
      var sp = makeEl("span", "resultSpark" + (i % 4 === 3 ? " dot" : ""));
      var sz = 7 + Math.random() * 12;
      sp.style.width = sz + "px";
      sp.style.height = sz + "px";
      sp.style.left = (Math.random() * 94) + "%";
      sp.style.top = (Math.random() * 92) + "%";
      sp.style.background = colors[i % colors.length];
      sp.style.animationDuration = (1.7 + Math.random() * 1.8) + "s";
      sp.style.animationDelay = (Math.random() * 2.4) + "s";
      girlSparkles.appendChild(sp);
    }
  })();

  // ドラッグ判定レイヤーの高さ（カードの上端まで）と影の位置を合わせる。
  // ランキング読み込みやスクロールでカード位置が変わるので定期的に測り直す。
  function layoutResultDrag() {
    if (state !== "ended") return;
    var sr = stage.getBoundingClientRect();
    var card = endCard.getBoundingClientRect();
    var gr = girl.getBoundingClientRect();
    var cardTop = card.top - sr.top;
    // リザルト非表示中は画面全体でドラッグ回転できる
    var hidden = stage.classList.contains("resultHidden");
    var h = hidden ? stageH() : clamp(cardTop + 4, 110, Math.max(120, stageH() - 70));
    resultDrag.style.height = h + "px";
    // 足元がカードに隠れている時はカード上端に影を落とす
    r3.shadowTop = hidden ? gr.bottom - sr.top - 4 : Math.min(gr.bottom - sr.top, cardTop + 2);
    resultShadow.style.top = r3.shadowTop + "px";
    resultShadow.style.width = Math.max(86, girlW() * 1.1) + "px";
  }
  endOverlay.addEventListener("scroll", layoutResultDrag, { passive: true });

  // リザルトの表示/非表示。非表示中はキャラが大きく見えて、
  // 画面全体をドラッグして回せる。もう一度押すとカードが戻る。
  function setResultHidden(hidden, silent) {
    stage.classList.toggle("resultHidden", hidden);
    resultToggleBtn.setAttribute("aria-pressed", hidden ? "true" : "false");
    resultToggleBtn.setAttribute("aria-label", hidden ? "リザルトを表示する" : "リザルトを隠してキャラを見る");
    resultToggleLabel.textContent = hidden ? "リザルトを表示" : "リザルトを隠す";
    if (hidden) {
      resultDragHint.classList.remove("faded");
      if (document.activeElement && endOverlay.contains(document.activeElement)) {
        document.activeElement.blur();
      }
    }
    if (!silent) {
      ensureAudio();
      tone(hidden ? 660 : 880, 0.12, "sine", 0.08);
    }
    layoutResultDrag();
    // キャラの拡大/縮小アニメーションが終わった頃に影と判定を合わせ直す
    setTimeout(layoutResultDrag, 480);
  }
  resultToggleBtn.addEventListener("click", function () {
    if (state !== "ended") return;
    setResultHidden(!stage.classList.contains("resultHidden"));
  });

  function resetResult3D(showHint) {
    r3.ry = 0; r3.rx = 0; r3.vy = 0; r3.vx = 0; r3.scale = 1;
    r3.tRy = 0; r3.tRx = 0;
    r3.dragging = false; r3.dragId = null; r3.hovering = false;
    r3.flingVy = 0; r3.flingVx = 0;
    resultDrag.classList.remove("dragging");
    resultDragHint.classList.toggle("faded", !showHint);
    girl3d.style.transform = "";
    girlFloat.style.transform = "";
    girl.style.setProperty("--shine-x", "50%");
    resultShadow.style.opacity = "0";
  }

  function updateResult3D(now, dt) {
    var t = now / 1000;
    // ポーズごとのアイドルモーション（目標角度・浮遊・伸び縮み・揺れ）
    var idleRy, idleRx, floatY, roll = 0, squashX = 1, squashY = 1;
    if (resultPose === "guts") {
      // ぴょんぴょん跳ねる。着地で少し潰れて、空中で伸びる
      var jump = reducedMotion ? 0 : Math.abs(Math.sin(t * 4.4));
      floatY = -jump * 30;
      idleRy = reducedMotion ? 0 : Math.sin(t * 2.1) * 11;
      idleRx = reducedMotion ? 0 : -3 + Math.sin(t * 4.4) * 3.5;
      roll = reducedMotion ? 0 : Math.sin(t * 4.4) * 2;
      squashY = 0.93 + jump * 0.10;
      squashX = 1.05 - jump * 0.06;
      // 紙吹雪が降り続ける
      if (!reducedMotion && now > r3.confettiAt) {
        spawnConfettiN(2);
        r3.confettiAt = now + 240;
      }
    } else if (resultPose === "down") {
      // しょんぼり沈んで、ゆっくり左右に揺れる。頭も少しうつむく
      floatY = reducedMotion ? 5 : 7 + Math.sin(t * 1.05) * 2.5;
      idleRy = reducedMotion ? 0 : Math.sin(t * 0.5) * 6.5;
      idleRx = -9 + (reducedMotion ? 0 : Math.sin(t * 0.75) * 2.5);
      roll = reducedMotion ? 0 : Math.sin(t * 0.9) * 2.4;
    } else {
      // 通常: ゆらゆら浮遊しながら左右にゆっくり回転
      idleRy = reducedMotion ? 0 : Math.sin(t * 0.85) * 17;
      idleRx = reducedMotion ? 0 : Math.sin(t * 0.62 + 1.3) * 5.5;
      floatY = reducedMotion ? 0 : -4 - Math.sin(t * 1.7) * 5;
    }
    var targetRy, targetRx, targetScale;
    if (r3.dragging) {
      targetRy = r3.tRy; targetRx = r3.tRx; targetScale = 1.05;
    } else if (r3.hovering) {
      targetRy = r3.hoverRy; targetRx = r3.hoverRx; targetScale = 1.02;
    } else {
      targetRy = idleRy; targetRx = idleRx; targetScale = 1;
    }

    if (r3.dragging) {
      // 指にきびきび追従
      var k = Math.min(1, 1 - Math.pow(0.000001, dt));
      r3.ry += (targetRy - r3.ry) * k;
      r3.rx += (targetRx - r3.rx) * k;
      r3.vy = 0; r3.vx = 0;
    } else {
      // バネで目標へ。離した勢い（vy/vx）で少し回ってから戻る
      var stiff = 110, damp = 13;
      r3.vy += ((targetRy - r3.ry) * stiff - r3.vy * damp) * dt;
      r3.vx += ((targetRx - r3.rx) * stiff - r3.vx * damp) * dt;
      r3.ry += r3.vy * dt;
      r3.rx += r3.vx * dt;
      if (r3.ry > 64) { r3.ry = 64; r3.vy = Math.min(r3.vy, 0); }
      if (r3.ry < -64) { r3.ry = -64; r3.vy = Math.max(r3.vy, 0); }
      if (r3.rx > 32) { r3.rx = 32; r3.vx = Math.min(r3.vx, 0); }
      if (r3.rx < -30) { r3.rx = -30; r3.vx = Math.max(r3.vx, 0); }
    }
    r3.scale += (targetScale - r3.scale) * Math.min(1, 1 - Math.pow(0.001, dt));

    girl3d.style.transform =
      "rotateX(" + r3.rx.toFixed(2) + "deg) rotateY(" + r3.ry.toFixed(2) + "deg)" +
      " scale(" + r3.scale.toFixed(3) + ")";
    girlFloat.style.transform =
      "translateY(" + floatY.toFixed(2) + "px)" +
      " rotate(" + roll.toFixed(2) + "deg)" +
      " scale(" + squashX.toFixed(3) + "," + squashY.toFixed(3) + ")";
    // 光沢は回転に合わせてシルエットの上を流れる
    girl.style.setProperty("--shine-x", (50 + r3.ry * 1.15).toFixed(1) + "%");

    // 影: 浮くほど小さく薄く、回るほど細く、傾きと反対へずれる
    var shadowScaleX = (0.94 - Math.abs(r3.ry) / 64 * 0.3) * (1 + floatY * 0.012);
    resultShadow.style.left = girlX + "px";
    resultShadow.style.transform =
      "translate(calc(-50% + " + (-r3.ry * 0.35).toFixed(1) + "px), -50%)" +
      " scaleX(" + shadowScaleX.toFixed(3) + ")";
    resultShadow.style.opacity = clamp(0.58 + floatY * 0.022, 0.34, 0.66).toFixed(3);

    // カード位置が変わっていたら判定レイヤーと影を合わせ直す
    if (now - r3.layoutAt > 400) {
      r3.layoutAt = now;
      layoutResultDrag();
    }
  }

  resultDrag.addEventListener("pointerdown", function (e) {
    if (state !== "ended") return;
    e.preventDefault();
    ensureAudio();
    r3.dragging = true;
    r3.dragId = e.pointerId;
    r3.hovering = false;
    r3.startX = e.clientX; r3.startY = e.clientY;
    r3.startRy = r3.ry; r3.startRx = r3.rx;
    r3.tRy = r3.ry; r3.tRx = r3.rx;
    r3.lastTRy = r3.ry; r3.lastTRx = r3.rx;
    r3.lastMoveT = performance.now();
    r3.flingVy = 0; r3.flingVx = 0;
    try { resultDrag.setPointerCapture(e.pointerId); } catch (err) {}
    resultDrag.classList.add("dragging");
    resultDragHint.classList.add("faded");
    tone(880, 0.14, "sine", 0.1);
  });
  resultDrag.addEventListener("pointermove", function (e) {
    if (state !== "ended") return;
    if (r3.dragging && e.pointerId === r3.dragId) {
      var dx = e.clientX - r3.startX;
      var dy = e.clientY - r3.startY;
      r3.tRy = clamp(r3.startRy + dx * 0.42, -58, 58);
      r3.tRx = clamp(r3.startRx - dy * 0.32, -24, 26);
      var nowMs = performance.now();
      var dtMs = Math.max(1, nowMs - r3.lastMoveT);
      var vy = clamp((r3.tRy - r3.lastTRy) / dtMs * 1000, -320, 320);
      var vx = clamp((r3.tRx - r3.lastTRx) / dtMs * 1000, -220, 220);
      r3.flingVy = r3.flingVy * 0.55 + vy * 0.45;
      r3.flingVx = r3.flingVx * 0.55 + vx * 0.45;
      r3.lastTRy = r3.tRy; r3.lastTRx = r3.tRx; r3.lastMoveT = nowMs;
    } else if (e.pointerType === "mouse" && !r3.dragging) {
      var rect = resultDrag.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        r3.hovering = true;
        r3.hoverRy = ((e.clientX - rect.left) / rect.width - 0.5) * 32;
        r3.hoverRx = -((e.clientY - rect.top) / rect.height - 0.5) * 15;
      }
    }
  });
  function endResultDrag(e) {
    if (!r3.dragging || (e && e.pointerId !== r3.dragId)) return;
    r3.dragging = false;
    r3.dragId = null;
    resultDrag.classList.remove("dragging");
    // 離した勢いを引き継いで、バネでアイドルに戻る
    r3.vy = r3.flingVy * 0.6;
    r3.vx = r3.flingVx * 0.6;
    if (Math.abs(r3.flingVy) > 130) {
      burst(girlX, Math.max(70, r3.shadowTop - girlH() * 0.55), 14);
      tones([[1318.51, 0.2, "triangle", 0.12], [1760, 0.24, "triangle", 0.09, 0.07]]);
    }
  }
  resultDrag.addEventListener("pointerup", endResultDrag);
  resultDrag.addEventListener("pointercancel", endResultDrag);
  resultDrag.addEventListener("pointerleave", function () { r3.hovering = false; });

  /* ---------- fever time ---------- */
  // duration指定時（鳳凰乱舞の10秒フィーバー）はクールダウン中でも発動し、
  // すでにフィーバー中なら残り時間を短くしない
  /* light 指定時（鳳凰乱舞から）は判定だけ先に切り替え、見た目
     （.fever クラス・粒子・音・振動・HUD）は呼び出し側が次の
     フレームで feverFx() を呼んで出す。必殺技の効果・共通演出と
     同じフレームに重ねないため。 */
  function startFever(duration, light) {
    // duration指定時は必殺技側のバナー／セリフを優先し、フィーバー側の表示は出さない
    feverLeft = duration ? Math.max(fever ? feverLeft : 0, duration) : FEVER_TIME;
    feverElapsed = duration ? Math.min(feverElapsed, Math.max(0, FEVER_MAX - duration)) : 0;
    fever = true;
    feverCooldown = 0;
    confettiTimer = 0;
    // 画面に残っているいたずら雲はハートに変身（フィーバー中は減点なし）
    turnCloudsIntoHearts(function (it) { burst(it.x, it.y, 6); });
    if (!duration) {
      feverBannerCtl.show("フィーバータイム！", 1550);
      say(line("fever"), 2500, null, "fever");
    }
    lastHud.mult = -1; // 倍率表示を更新
    if (!light) feverFx();
  }
  function feverFx() {
    stage.classList.add("fever");
    sndFever();
    burst(girlX, girlFxY(0.7), 14);
    [0.22, 0.78].forEach(function (fx) { burst(stageW() * fx, stageH() * 0.3, 7); });
    vibrate([40, 40, 90]);
    updateHud();
  }
  function extendFever() {
    // 延長しても、1回のフィーバー合計12秒が上限
    var room = FEVER_MAX - feverElapsed;
    var newLeft = Math.min(feverLeft + FEVER_EXTEND, room);
    if (newLeft <= feverLeft + 0.05) {
      feverBannerCtl.show("フィーバー上限！", 1550);
    } else {
      feverLeft = newLeft;
      feverBannerCtl.show("フィーバー延長！", 1550);
    }
    sndFever();
    updateHud();
  }
  function endFever(silent) {
    var wasFever = fever;
    fever = false;
    feverLeft = 0;
    feverElapsed = 0;
    stage.classList.remove("fever");
    feverBannerCtl.hide();
    if (wasFever && !silent) {
      // 終了後は10秒クールダウン（その間は再発動しない）
      feverCooldown = FEVER_COOLDOWN;
      floatTextCenter(0.3, "フィーバー終了", "big");
      sndFeverEnd();
    }
    lastHud.mult = -1;
    updateHud();
  }
  /* コンボ到達時のフィーバー判定。発動したら true。
     milestoneCombo 指定時はそのコンボ数で判定する（一括回収で
     節目を通過してしまった場合に、回収後にまとめて判定するため）。 */
  function checkFeverTrigger(milestoneCombo) {
    var c = milestoneCombo === undefined ? combo : milestoneCombo;
    if (c < 10 || c % 10 !== 0) return false;
    if (!fever) {
      if (feverCooldown > 0) return false; // クールダウン中は発動しない
      startFever();
      return true;
    }
    if (c > 10) extendFever();
    return false;
  }
  var CONFETTI_COLORS = ["#f472b6", "#fbbf24", "#a78bfa", "#38bdf8", "#fde047", "#fff"];
  var confettiPool = [], activeConfetti = 0;
  function spawnConfetti() {
    // フィーバー中ずっと降るので上限は10（軽量モードではプレイ中出さない）。
    if (reducedMotion || activeConfetti >= 10) return;
    if (liteMode && state === "playing") return;
    var p = confettiPool.pop() || makeEl("div", "confetti");
    p.style.display = "";
    activeConfetti++;
    p.style.background = CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)];
    // 大きさ・位置・丸みは left/width/height（レイアウト対象）ではなく
    // transform と class だけで表す（基準サイズはCSS側）。
    p.classList.toggle("round", Math.random() < 0.3);
    stage.appendChild(p);
    var x = px(Math.random() * stageW());
    var drift = px((Math.random() - 0.5) * 120);
    var sc = (0.65 + Math.random() * 0.7).toFixed(2);
    var anim = p.animate([
      { transform: "translate3d(" + x + "px,-16px,0) rotate(0deg) scale(" + sc + ")", opacity: 1 },
      { transform: "translate3d(" + (x + drift) + "px," + (stageH() + 24) + "px,0) rotate(" +
          px(360 + Math.random() * 540) + "deg) scale(" + sc + ")", opacity: 0.85 }
    ], { duration: 1700 + Math.random() * 1100, easing: "cubic-bezier(.25,.6,.45,1)" });
    anim.onfinish = function () {
      activeConfetti--;
      releaseFx(p, confettiPool, 10);
    };
  }
  function spawnConfettiN(n) {
    for (var i = 0; i < n; i++) spawnConfetti();
  }

  /* ---------- items ---------- */
  function pickPowerType() {
    var pool = POWER_TYPES.filter(function (t) {
      return t !== "barrier" || barrierCount < 2;
    });
    return pool[Math.floor(Math.random() * pool.length)];
  }
  function pickType() {
    // アイテムは低確率で。ただし一定回数出なかったら次は必ずアイテム。
    // 出現率・確定回数はキャラ定義側（陰湿男子「アイテム引き寄せ体質」は
    // 確率約2倍・8回で確定。殺意版「怨念」も出現率はそのまま）。
    var def = charDef();
    spawnsSincePower++;
    if (spawnsSincePower >= (def.powerGuarantee || 14) ||
        Math.random() < (fever ? (def.feverPowerChance || 0.05)
                                : (def.powerChance || 0.075))) {
      spawnsSincePower = 0;
      return pickPowerType();
    }
    var r = Math.random();
    if (fever) {
      // フィーバー中: いたずら雲は出ない、お星さま・キャンディ多め
      if (r < 0.18) return "star";
      if (r < 0.42) return "candy";
      return "heart";
    }
    var cloudRate = Math.min(0.34,
      (0.13 + Math.min(0.09, elapsed / totalTime * 0.09)) * diffDef().cloud);
    if (r < cloudRate) return "cloud";
    if (r < cloudRate + 0.12) return "star";
    if (r < cloudRate + 0.28) return "candy";
    return "heart";
  }
  /* アイテム要素は種別ごとに使い回す。毎スポーンの innerHTML(SVG) 解析を避ける。
     アイテムの状態オブジェクトもプールして、スポーン毎の確保をなくす。 */
  var itemPool = {};
  var itemObjPool = [];
  function acquireItemEl(type) {
    var pool = itemPool[type];
    if (pool && pool.length) return pool.pop();
    var info = TYPES[type];
    var el = makeEl("div", "item" + (type === "cloud" ? " cloudItem" : info.power ? " powerItem" : ""));
    el.innerHTML = ART[type] +
      (info.power ? '<span class="itemLabel">' + info.name + "</span>" : "");
    return el;
  }
  function spawn(typeOverride) {
    var type = typeOverride || pickType();
    var info = TYPES[type];
    var el = acquireItemEl(type);
    el.style.display = "";
    stage.appendChild(el);
    var margin = 34;
    var speedBase = (150 + (elapsed / totalTime) * 190) * diffDef().speed;
    var spawnX = margin + Math.random() * Math.max(10, stageW() - margin * 2);
    el.style.transform = "translate3d(" + px(spawnX - (type === "cloud" ? 29 : info.power ? 28 : 23)) + "px,-84px,0)";
    var it = itemObjPool.pop() || {};
    it.el = el; it.type = type;
    it.x = spawnX;
    it.y = -56;
    it.vy = speedBase * (0.85 + Math.random() * 0.45) *
        (type === "star" ? 1.18 : info.power ? 0.92 : 1);
    it.sway = Math.random() * Math.PI * 2;
    it.swayAmp = 10 + Math.random() * 22;
    it.rot = info.power ? 0 : (Math.random() - 0.5) * 24;
    it.vr = info.power ? 0 : (Math.random() - 0.5) * 70;
    it.size = type === "cloud" ? 58 : info.power ? 56 : 46;
    it.dead = false; it.returning = false; it.returned = false;
    it.tossed = false; it.noCatch = 0; it._frame = 0; it._tf = "";
    items.push(it);
  }
  function removeItem(it) {
    it.el.classList.remove("returningItem");
    it.el.style.display = "none";
    var pool = itemPool[it.type] || (itemPool[it.type] = []);
    releasePooled(it.el, pool, 10);
  }
  // 画面と items 配列の両方から取り除く（オブジェクトはプールへ戻す）
  function detachItem(it) {
    if (it.dead) return;
    it.dead = true;
    removeItem(it);
    var idx = items.indexOf(it);
    if (idx >= 0) items.splice(idx, 1);
    if (itemObjPool.length < 24) itemObjPool.push(it);
  }
  function setItemTransform(it, x) {
    // 整数px・整数度に丸めて、変わらないフレームは書き込まない
    // （小数pxのSVG移動は毎フレーム再ラスタライズになりやすい）。
    var tf = "translate3d(" + px(x - it.size / 2) + "px," +
      px(it.y - it.size / 2) + "px,0) rotate(" + px(it.rot) + "deg)";
    if (tf !== it._tf) { it.el.style.transform = tf; it._tf = tf; }
  }
  // いたずら雲をハートに変える（真・居合で単体、turnCloudsIntoHearts で一括）。
  // innerHTML(SVG) の再解析を避け、プール済みハート要素と差し替える。
  function turnIntoHeart(it) {
    var heartEl = acquireItemEl("heart");
    heartEl.style.display = "";
    heartEl.style.transform = it.el.style.transform;
    stage.replaceChild(heartEl, it.el);
    releasePooled(it.el, itemPool.cloud || (itemPool.cloud = []), 10);
    it.el = heartEl;
    it.type = "heart";
    it.size = 46;
  }
  /* 画面上の雲を全部ハートに変える。onTurn(it) でキャラ別の演出を足し、
     変えた個数を返す（フィーバー発動・一閃・鳳凰乱舞で共用）。
     演出は先頭 fxCap 個まで（雲が多い時に斬撃・粒子の同時生成で
     発動の瞬間が止まらないよう。変換自体は全部やる）。 */
  function turnCloudsIntoHearts(onTurn, fxCap) {
    var turned = 0;
    items.forEach(function (it) {
      if (it.type !== "cloud") return;
      if (onTurn && turned < (fxCap === undefined ? 4 : fxCap)) onTurn(it);
      turnIntoHeart(it);
      turned++;
    });
    return turned;
  }
  var COMBO_MILESTONE_TEXT = { 5: "5 COMBO!", 10: "GREAT!", 20: "AMAZING!", 30: "LEGENDARY!" };
  // キャッチ成功の共通処理（コンボ・最大コンボ・キャッチ数）
  function registerCatch() {
    combo++;
    if (combo > maxCombo) maxCombo = combo;
    caught++;
    var milestone = COMBO_MILESTONE_TEXT[combo];
    if (milestone) floatTextCenter(0.36, milestone, "comboMilestone");
  }

  function applyPower(type) {
    if (type === "magnet") magnetLeft = 5;
    else if (type === "slow") slowLeft = 5;
    else if (type === "double") doubleLeft = 10;
    else if (type === "barrier") barrierCount = Math.min(2, barrierCount + 1);
    else if (type === "timeplus") {
      timeLeft += 5;
      totalTime += 5;
      lastTickSec = Math.ceil(timeLeft);
    }
  }
  /* コンボ5・15・25到達で combo ボイス（フィーバー発動の10・20・30とは別）。
     節目なら吹き出し＋ボイスを出して true を返す。 */
  function sayComboMilestone() {
    if (combo !== 5 && combo !== 15 && combo !== 25) return false;
    say(combo + "コンボ！", 2400, null, "combo");
    return true;
  }
  /* フィーバー発動・コンボ節目のセリフが優先。どちらも無ければ fallback を出す */
  function sayUnlessMilestone(feverStarted, fallback) {
    if (!feverStarted && !sayComboMilestone()) fallback();
  }
  /* まとめて回収（滅殺ハートの巻き込み・怨念回収で共用）:
     対象を画面から消してコンボ・得点・アイテム効果に変える。
     良いものの得点倍率は goodMult（キャラ倍率など）、雲は20点。
     戻り値 { total, gotPower }。スコア加算と表示は呼び出し側。 */
  /* deferFever 指定時はフィーバー判定を呼び出し側に任せる
     （戻り値 feverCombo を次のフレームで checkFeverTrigger に渡す）。
     回収の途中でフィーバー演出が割り込むと、そのフレームだけ重くなるため。
     粒子は先頭数個だけ（全部に出しても上限で間引かれて見えない）。 */
  function collectMany(targets, goodMult, deferFever) {
    var total = 0, gotPower = false, feverCombo = 0, fxDone = 0;
    // 節目を越えたら残りの回収分にもフィーバー倍率を先に乗せる
    // （判定自体を後へ回しても得点が従来と変わらないように）
    var feverBoost = 1;
    targets.forEach(function (it) {
      if (it.dead) return; // 既に消えていたら飛ばす（detachItem が dead を立てる）
      var info = TYPES[it.type];
      if (fxDone < 6) { burst(it.x, it.y, targets.length > 6 ? 4 : 7, EVIL_PARTICLE_COLORS); fxDone++; }
      detachItem(it);
      registerCatch();
      if (info.power) { applyPower(it.type); gotPower = true; }
      else if (info.good) total += Math.round(info.pts * goodMult * scoreMult() * feverBoost);
      else total += Math.round(20 * scoreMult() * feverBoost); // 雲も得点に変える
      if (combo >= 10 && combo % 10 === 0) {
        feverCombo = combo;
        if (!fever && feverCooldown <= 0) feverBoost = 2;
      }
    });
    if (feverCombo && !deferFever) checkFeverTrigger(feverCombo);
    return { total: total, gotPower: gotPower, feverCombo: feverCombo };
  }
  /* 滅殺ハート（殺意ラベンダー）: ハートを取ると爆発し、周囲のものを
     巻き込んで得点・効果にする。巻き込んだハートで連鎖爆発はしない。 */
  var EXPLOSION_RADIUS = 170;
  function explodeHeart(source, cx, cy) {
    explosionFx(cx, cy);
    sndExplosion();
    var victims = [];
    var radiusSq = EXPLOSION_RADIUS * EXPLOSION_RADIUS;
    for (var i = 0; i < items.length; i++) {
      var other = items[i];
      if (other === source || other.returning || other.dead) continue;
      var dx = other.x - cx, dy = other.y - cy;
      if (dx * dx + dy * dy <= radiusSq) victims.push(other);
    }
    if (victims.length === 0) return;
    var got = collectMany(victims, 1.5);
    score += got.total;
    floatText(cx, cy - 64,
      "滅殺！" + (got.total > 0 ? " +" + got.total : "") + (got.gotPower ? " アイテムも！" : ""),
      "evil");
    shakeStage(6);
    vibrate([30, 30, 60]);
  }
  /* 破壊の筋肉（殺意お姉さん）: 定期的に波動を放ち、画面を揺らして
     良いもの・アイテムを全部引き寄せる（雲は吹き飛ばす）。 */
  function triggerMuscleWave() {
    musclePullLeft = 0.9;
    var cx = girlCenterX();
    var cy = girlFxY(0.55);
    muscleWaveFx(cx, cy);
    shakeStage(9);
    floatText(cx, cy - girlH() * 0.62, "破壊の筋肉！", "evil");
    say("全部こっちへ来い！", 1400);
    sndMuscleWave();
    bounceGirl("catchBounce");
    vibrate([50, 40, 90]);
  }
  function onCatch(it) {
    var info = TYPES[it.type];
    var cx = it.x, cy = it.y;
    if (info.power) {
      registerCatch();
      gainSpecial(8);
      var feverStarted = checkFeverTrigger();
      applyPower(it.type);
      burst(cx, cy, 14);
      catchRingFx(cx, cy);
      floatText(cx, cy - 20, info.name + "！ " + info.desc, "big");
      bounceGirl("catchBounce");
      sndPower();
      // アイテム取得で item ボイス。コンボ節目と重なったら combo を優先する
      sayUnlessMilestone(feverStarted, function () {
        say(info.name + "ゲット！", 2200, null, "item");
      });
      vibrate(35);
    } else if (info.good) {
      registerCatch();
      gainSpecial(it.type === "star" ? 10 : it.type === "candy" ? 8 : 6);
      var feverStarted = checkFeverTrigger();
      // 得点倍率はキャラ定義側（ラベンダー「ハートブースト」1.5倍。
      // 殺意版「滅殺ハート」も倍率はそのまま、代わりにハートで爆発する）
      var skillMult = charDef().scoreMult || 1;
      var pts = Math.round(info.pts * skillMult * scoreMult());
      score += pts;
      burst(cx, cy, it.type === "star" || fever ? 12 : 8,
        selectedChar === HIDDEN_CHAR_ID ? SACHIKO_COLORS : undefined);
      catchRingFx(cx, cy);
      floatText(cx, cy - 18, "+" + pts + (skillMult > 1 ? "♥" : ""),
        (fever || doubleLeft > 0 ? "fever " : it.type === "star" ? "big " : "") +
        "scorePop char-" + selectedChar + (evil ? " evilPop" : ""));
      bounceGirl("catchBounce");
      if (it.type === "star") sndStar();
      else sndCatch(combo);
      sayUnlessMilestone(feverStarted, function () {
        if (combo === 20) say(line("combo20"), 1500);
        else if (combo === 30) say(line("combo30"), 1500);
        else if (combo > 0 && combo % 15 === 0) say(combo + "コンボ！", 1300);
        else if (it.type === "star") say(line("star"), 1200);
      });
      if (hasEvilSkill("explode") && it.type === "heart") {
        explodeHeart(it, cx, cy);
      }
    } else if (megaLeft > 0 && !fever) {
      // 超筋肉キャッチ中: 雲も叩き落として得点、コンボも続く
      registerCatch();
      var feverStarted = checkFeverTrigger();
      var smashPts = Math.round(20 * scoreMult());
      score += smashPts;
      burst(cx, cy, 15);
      floatText(cx, cy - 22, "叩き落とし！ +" + smashPts, "big");
      bounceGirl("catchBounce");
      sndExplosion();
      shakeStage(5);
      sayUnlessMilestone(feverStarted, function () {
        say("フッ、雲など効かん！", 1100);
      });
      vibrate(35);
    } else if (selectedChar === "swordsman" && !fever && (evil || Math.random() < 0.5)) {
      if (evil) {
        // 真・居合（殺意座頭市）: 雲を必ず斬り、斬った雲がハートに変わって
        // 跳ね上がる。少しの間はキャッチ判定なし（跳ね上がってから取る）。
        slashFx(cx, cy, true);
        burst(cx, cy, 14, EVIL_PARTICLE_COLORS);
        floatText(cx, cy - 30, "真・居合！", "evil");
        turnIntoHeart(it);
        it.vy = -340;
        it.tossed = true;
        it.noCatch = 0.5;
        it.swayAmp = Math.min(it.swayAmp, 12);
        bounceGirl("catchBounce");
        sndIaido();
        say("斬！ 雲がハートに…！", 1300);
        vibrate(35);
        updateHud();
        return true; // ハートとして画面に残す
      }
      // 座頭市のスキル「仕込み刀・雲斬り」: 50%で雲を斬って無効化＋30点、コンボも続く
      registerCatch();
      gainSpecial(6);
      var feverStarted = checkFeverTrigger();
      var slashPts = 30;
      score += slashPts;
      slashFx(cx, cy);
      burst(cx, cy, 12);
      catchRingFx(cx, cy);
      floatText(cx, cy - 22, "雲斬り！ +" + slashPts, "slash");
      bounceGirl("catchBounce");
      sndSlash();
      sayUnlessMilestone(feverStarted, function () { say("斬！", 1100); });
      vibrate(30);
    } else if (barrierCount > 0 && !fever) {
      // バリアが雲を1回防ぐ（減点なし・コンボも途切れない・おっさん声も出ない）
      barrierCount--;
      gainSpecial(4);
      floatText(cx, cy - 18, "バリアで防いだ！", "big");
      burst(cx, cy, 12);
      bounceGirl("catchBounce");
      sndBarrier();
      say("バリアで防いだ！", 1300);
      vibrate(30);
    } else if (fever) {
      // フィーバー中は雲に当たっても減点なし・コンボも途切れない（通常は雲が出ないので念のため）
      floatText(cx, cy - 18, "セーフ！", "fever");
      burst(cx, cy, 7);
    } else {
      combo = 0;
      score = Math.max(0, score + info.pts);
      floatText(cx, cy - 18, String(info.pts), "minus");
      bounceGirl("hurtShake");
      sndCloud();
      say(line("cloud"), 1300, "ossan"); // 全員共通のおっさん声
      flashFx(flash, 1, 420);
      vibrate(60);
    }
    updateHud();
  }
  function onMiss(it) {
    // 怨念（殺意陰湿男子）: 落としたものが怨念で戻ってくる。
    // ミスにならずコンボも途切れない（フィーバー中も戻ってくる）。
    if (hasEvilSkill("grudge") && TYPES[it.type].good && !it.returned) {
      it.returned = true;
      it.returning = true;
      it.el.classList.add("returningItem");
      floatText(it.x, stageH() - 92, "怨念で戻る！", "evil");
      burst(it.x, stageH() - 70, 9, EVIL_PARTICLE_COLORS);
      sndGrudge();
      if (combo >= 5) say("逃がさない…", 1200);
      vibrate(25);
      return true; // 戻ってくるので画面に残す
    }
    if (!TYPES[it.type].good || TYPES[it.type].power) return false; // アイテムを落としてもコンボは途切れない
    if (fever) return false; // フィーバー中は落としてもコンボが途切れない
    if (combo >= 5) say(line("miss"), 1100);
    combo = 0;
    updateHud();
    return false;
  }

  /* ---------- 必殺技 ---------- */
  function startShower(count) { showerLeft = showerTotal = count; showerTimer = 0; }
  /* キャラ別必殺技の効果（共通演出は activateSpecial 側）。
     本体は判定・状態変更だけを行い、重い演出は「次のフレームで
     やること」のリストとして返す。発動の瞬間に全部を同じフレームで
     やると一瞬止まるため、activateSpecial が1フレームずつ分散する。 */
  var SPECIAL_ACTIONS = {
    // ラベンダー「ハートシャワー」: 良いものが12個降ってくる
    lavender: function () { startShower(12); },
    // 座頭市「一閃・雲斬り」: 画面上の雲を全部斬ってハートに変える（得点はキャッチ時）
    swordsman: function () {
      var slashed = turnCloudsIntoHearts(function (it) {
        slashFx(it.x, it.y, evil);
        burst(it.x, it.y, 6, particleColors());
      }, 5);
      return [function () {
        slashFx(girlX, stageH() * 0.45, evil);
        sndIaido();
        floatTextCenter(0.42,
          slashed > 0 ? "一閃・雲斬り！ 雲" + slashed + "個がハートに！" : "一閃・雲斬り！（雲なし）", "slash");
      }];
    },
    // お姉さん「超筋肉キャッチ」: 6秒間範囲拡大＋雲も叩き落として得点
    oneesan: function () {
      megaLeft = 6;
      return [function () {
        muscleWaveFx(girlX, girlFxY(0.55));
        shakeStage(8);
      }];
    },
    // 陰湿男子「怨念回収」: 画面のものを全部回収（雲も得点、アイテム効果も得る）
    gloomy: function () {
      suppressSpecialGain = true; // 回収分ではゲージを再充填しない
      var got = collectMany(items.slice(), charDef().scoreMult || 1, true);
      suppressSpecialGain = false;
      score += got.total;
      return [function () {
        floatTextCenter(0.42,
          "怨念回収！" + (got.total > 0 ? " +" + got.total : "") + (got.gotPower ? " アイテムも！" : ""), "evil");
        sndGrudge();
        // フィーバー判定は回収と別フレームで（演出が割り込まないように）
        if (got.feverCombo) checkFeverTrigger(got.feverCombo);
        updateHud();
      }];
    },
    // ラスボス幸子「鳳凰乱舞」: 雲を全部ハート化＋30個シャワー＋10秒フィーバー
    sachiko: function () {
      var turned = turnCloudsIntoHearts(function (it) {
        burst(it.x, it.y, 6, SACHIKO_COLORS);
      });
      startShower(30);
      startFever(10, true); // 見た目は下の演出ステップで出す
      return [
        function () {
          feverFx();
          floatTextCenter(0.42,
            charDef().specialName + "！" + (turned > 0 ? " 雲" + turned + "個がハートに！" : "") + " 10秒フィーバー！", "big");
        },
        function () {
          sachikoFlash();
          sachikoRings(girlX, girlFxY(0.6), 3, 4.2);
          shakeStage(9);
        },
        function () {
          burst(girlX, girlFxY(0.7), 24, SACHIKO_COLORS,
            { sizeSpread: 16, distBase: 70, distSpread: 160, lift: 70, durBase: 800, durSpread: 450 });
          [0.15, 0.85].forEach(function (fx) {
            burst(stageW() * fx, stageH() * 0.3, 8, SACHIKO_COLORS);
          });
          spawnConfettiN(8);
        }
      ];
    }
  };
  /* キューに入れた処理を1フレームに1つずつ実行する（実行中に
     キューへ追加された分も続けて処理する）。ポーズ中は待ち、
     ゲームが終わっていたら残りは捨てる。 */
  function stageFrames(queue) {
    var i = 0;
    function next() {
      if (i >= queue.length) return;
      if (state === "paused") { requestAnimationFrame(next); return; }
      if (state !== "playing") return;
      queue[i++]();
      if (i < queue.length) requestAnimationFrame(next);
    }
    requestAnimationFrame(next);
  }
  function activateSpecial() {
    if (state !== "playing" || specialGauge < SPECIAL_MAX) return;
    specialGauge = 0;
    var def = charDef(), charId = selectedChar, evilNow = evil;
    ensureAudio();
    // 即時の反応はバナー・跳ねだけ（ゲージ表示のリセットは効果本体の
    // updateHud で。指が触れている間にボタンを disabled にしない）。
    // 効果→声・共通演出→キャラ別演出を次のフレームから1つずつ出し、
    // 発動の瞬間にDOM生成・音声再生・全画面演出が重なって止まるのを避ける。
    feverBannerCtl.show("必殺技：" + def.specialName + "！", 1550);
    bounceGirl("catchBounce");
    var queue = [
      function () { // 効果本体。返ってきた演出はキューの後ろへ
        var action = SPECIAL_ACTIONS[charId];
        var decor = action ? action() : null;
        if (decor) decor.forEach(function (fn) { queue.push(fn); });
        updateHud();
      },
      function () { // 声・発動音・共通粒子
        say(evilNow ? "ぐあああああっ！！" : def.specialLine, 2400, null,
          (evilNow ? "evil-special" : "special"));
        sndSpecialActivate();
        if (charId === HIDDEN_CHAR_ID) {
          sachikoRings(girlX, girlFxY(0.6), 2, 3.6);
          burst(girlX, girlFxY(0.7), 24, SACHIKO_COLORS,
            { sizeSpread: 15, distBase: 60, distSpread: 140, lift: 60, durBase: 750, durSpread: 420 });
        } else {
          burst(girlX, girlFxY(0.7), 18, particleColors());
        }
        vibrate([50, 40, 90]);
      }
    ];
    stageFrames(queue);
  }
  // 指を離す click ではなく触れた瞬間（pointerdown）で発動する。
  // ドラッグ開始と競合しないようステージへは伝えない（onTap が止める）。
  onTap(specialBtn, activateSpecial);

  /* ---------- flow ---------- */
  // アイテム効果・フィーバーを初期状態に戻す（muscleTimer は次の波動まで）
  function resetEffects(muscleTimer) {
    endFever(true);
    feverCooldown = 0;
    magnetLeft = 0; slowLeft = 0; doubleLeft = 0; barrierCount = 0;
    specialGauge = 0; megaLeft = 0; showerLeft = 0; showerTimer = 0;
    muscleWaveTimer = muscleTimer; musclePullLeft = 0;
  }
  function resetResultPose() {
    resultPose = "normal";
    stage.dataset.pose = "normal";
    setResultHidden(false, true);
    resetResult3D(false);
  }
  function hideAllOverlays() {
    [titleOverlay, charOverlay, diffOverlay, endOverlay, pauseOverlay]
      .forEach(function (overlay) { overlay.classList.add("hidden"); });
  }
  function clearItems() {
    items.forEach(function (it) {
      it.dead = true;
      removeItem(it);
      if (itemObjPool.length < 24) itemObjPool.push(it);
    });
    items = [];
  }
  function startGame() {
    ensureAudio();
    // 先読みはプレイ中停止するので、ここでは開始しない（難易度画面で済ませる）
    resetEntry();
    clearItems();
    resetEffects(3); // 破壊の筋肉: 最初の波動は3秒後
    spawnsSincePower = 0;
    gameDiff = selectedDiff;
    totalTime = diffDef().time;
    score = 0; combo = 0; maxCombo = 0; caught = 0;
    timeLeft = totalTime; elapsed = 0; spawnTimer = 0.25; lastTickSec = totalTime;
    girlX = targetX = stageW() / 2;
    frameMsEma = 16.7; playFrames = 0;
    resetResultPose();
    setSprite("chibi");
    setState("playing");
    hideAllOverlays();
    pauseBtn.style.display = "";
    lastHud.mult = -1;
    updateHud();
    placeGirl();
    say(line("start"), 3300, null, "start");
    sndStart();
  }
  /* リザルトの「変な一言」: キャラ×スコア帯（高900+／中450+／低）で変わる */
  var lastResult = null;
  function resultQuipFor(def, scoreValue) {
    var lines = def.resultLines || {};
    if (scoreValue >= 900) return lines.high || "";
    if (scoreValue >= 450) return lines.mid || "";
    return lines.low || "";
  }
  function shareText() {
    if (!lastResult) return "";
    var def = CHARACTERS[lastResult.charId];
    var name = (lastResult.evil ? "殺意の波動に目覚めた" : "") + def.name;
    return "ハート♥キャッチ！で" + lastResult.score + "点（" +
      lastResult.diffLabel + "）！ " + name + "「" + lastResult.quip + "」";
  }
  function copyShareText(text) {
    function done(ok) {
      shareStatus.textContent = ok ? "コピーしたよ！" : "コピーできなかった…";
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); },
        function () { done(false); });
      return;
    }
    // 古い環境向けフォールバック
    var ta = makeEl("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (err) {}
    ta.remove();
    done(ok);
  }
  function shareResult() {
    if (!lastResult) return;
    var text = shareText();
    var url = location.href.split("#")[0].split("?")[0];
    if (navigator.share) {
      navigator.share({ title: "ハート♥キャッチ！", text: text, url: url })
        .catch(function (err) {
          // ユーザーが閉じただけなら何もしない。それ以外はコピーへ回す
          if (!err || err.name !== "AbortError") copyShareText(text + " " + url);
        });
    } else {
      copyShareText(text + " " + url);
    }
  }
  function endGame() {
    // スコアでポーズを変える: いい点はガッツ、よくない点はガッカリ
    resultPose = score >= 1000 ? "guts" : score < 500 ? "down" : "normal";
    stage.dataset.pose = resultPose;
    setSprite(resultPose);
    setState("ended");
    endFever(true);
    muscleWaveTimer = 0; musclePullLeft = 0;
    clearItems();
    pauseBtn.style.display = "none";
    if (score > best) best = score;
    var rankInfo = [
      { min: 900, rank: "S", comment: "でんせつのハートハンター！" },
      { min: 650, rank: "A", comment: "とっても上手！キラキラだね" },
      { min: 450, rank: "B", comment: "いい感じ！その調子！" },
      { min: 250, rank: "C", comment: "がんばったね！もう一回いこう" },
      { min: 0,   rank: "D", comment: "つぎはもっと集めようね" }
    ].filter(function (r) { return score >= r.min; })[0];
    var comment = rankInfo.comment;
    if (evil) comment = evilNameHTML(charDef(), "！ " + comment);
    endDiffEl.textContent = diffDef().label;
    endDiffEl.className = gameDiff;
    rankBadge.textContent = rankInfo.rank;
    finalScoreEl.textContent = score;
    endComment.innerHTML = comment;
    var quip = resultQuipFor(charDef(), score);
    endQuip.textContent = quip ? "「" + quip + "」" : "";
    shareStatus.textContent = "";
    lastResult = {
      score: score, charId: selectedChar, evil: evil,
      quip: quip, diffLabel: diffDef().label
    };
    statCaught.textContent = caught;
    statCombo.textContent = maxCombo;
    statBest.textContent = best;
    bestLine.textContent = "ベストスコア：" + best + " 点（" + diffDef().label + "）";
    setRankTab(gameDiff); // リザルトは今回の難易度のランキングを表示
    setResultHidden(false, true);
    endOverlay.classList.remove("hidden");
    endOverlay.scrollTop = endOverlay.scrollHeight;
    // 疑似3Dキャラは中央で見せる（最後の位置から滑らかに戻る）
    targetX = stageW() / 2;
    resetResult3D(true);
    layoutResultDrag();
    if (resultPose === "guts") {
      say(line("endGuts"), 3200, null, "win");
      burst(stageW() / 2, stageH() * 0.36, 30);
      [0.2, 0.8].forEach(function (fx) { burst(stageW() * fx, stageH() * 0.3, 16); });
      spawnConfettiN(16);
      sndFever();
    } else if (resultPose === "down") {
      say(line("endDown"), 3500, null, "lose");
      sndDown();
    } else {
      say(score >= 450 ? line("endGood") : line("endOk"), 3000, null, score >= 450 ? "win" : "lose");
      burst(stageW() / 2, stageH() * 0.42, 26);
      sndEnd();
    }
    updateHud();
  }
  function setPaused(p) {
    if (p && state === "playing") {
      setState("paused");
      stopVoices();
      pauseOverlay.classList.remove("hidden");
    } else if (!p && state === "paused") {
      setState("playing");
      pauseOverlay.classList.add("hidden");
      ensureAudio();
    }
  }

  // プレイ／リザルトを抜けてメニュー画面（title | char）へ戻る
  function quitToMenu(menuName) {
    stopVoices();
    resetEffects(0);
    clearItems();
    resetResultPose();
    setSprite("normal");
    setState("ready");
    score = 0; combo = 0; maxCombo = 0; caught = 0;
    totalTime = DIFFS[selectedDiff].time;
    timeLeft = totalTime; elapsed = 0; lastTickSec = totalTime;
    updateHud();
    endOverlay.classList.add("hidden");
    pauseOverlay.classList.add("hidden");
    showMenu(menuName);
    pauseBtn.style.display = "none";
    girlX = targetX = stageW() / 2;
    speech.classList.remove("show");
    fetchRanking();
  }
  function backToSelect() { quitToMenu("char"); }
  // ポーズ中からタイトルへ戻る（途中のスコアは登録されずに破棄される）
  function backToTitleFromPause() {
    if (state !== "paused") return;
    ensureAudio();
    quitToMenu("title");
  }
  /* ---------- 画面遷移: タイトル → キャラ選択 → 難易度選択 → ゲーム ---------- */
  var menuScreen = "title"; // title | char | diff（state が ready の間だけ意味を持つ）
  var MENU_OVERLAYS = [
    ["title", titleOverlay], ["char", charOverlay], ["diff", diffOverlay]
  ];
  function showMenu(name) {
    // キャラ選択画面を離れたら隠しキャラの出現状態と進捗をリセット
    if (menuScreen === "char" && name !== "char") resetHiddenUnlock();
    // タイトル／選択画面へ入る時点で隠しキャラが未出現なら、選択も通常キャラへ
    // 戻す（幸子のまま難易度・ゲームへ進んで戻ってきた場合など。
    // 難易度画面ではその回の選択として幸子を残す）
    if ((name === "char" || name === "title") && isHiddenLocked(selectedChar)) {
      evil = false;
      selectChar(BASE_CHAR_ORDER[0], false);
    }
    menuScreen = name;
    MENU_OVERLAYS.forEach(function (pair) {
      pair[1].classList.toggle("hidden", name !== pair[0]);
    });
    if (name === "char") {
      recordInitialCharSelect();
      updatePreviewImage(selectedChar);
      updateCharCards(selectedChar);
      updateSkillBar(selectedChar);
      afterPaint(function () { primePreviewBack(selectedChar); primeCardEvil(selectedChar); });
      // 殺意変身の粒子位置を事前に測っておく（タップ時に測らない）
      afterPaint(cachePreviewCenter);
      // 選択で必要になる絵・声の先読みを優先キューへ（1件ずつ処理）
      preloadBaseCharImages("evil", true);
      preloadBaseSelectVoices();
    }
    if (name === "diff") {
      preloadVoiceKinds(selectedChar, DIFF_VOICE_KINDS);
      // プレイ中は先読みが止まるので、鳴る声とちび絵はここで優先的に揃える
      preloadVoiceKinds(selectedChar, PLAY_VOICE_KINDS, true);
      preloadImages(charImageSrcs(CHARACTERS[selectedChar],
        ["chibi", "evilChibi", "guts", "down", "normal", "evil"]), true);
    }
  }
  var diffSeq = 0;
  function selectDiff(id) {
    if (!DIFFS[id]) return 0;
    selectedDiff = id;
    var seq = ++diffSeq;
    // 即時: 選択状態の見た目だけ先に描画する（変わったボタンだけ書き込む）
    diffBtns.forEach(function (btn) {
      var pressed = btn.getAttribute("data-diff") === id ? "true" : "false";
      if (btn.getAttribute("aria-pressed") !== pressed) {
        btn.setAttribute("aria-pressed", pressed);
      }
    });
    if (state === "ready") {
      totalTime = DIFFS[id].time;
      timeLeft = totalTime;
    }
    // HUD更新は今見えていないので描画後へ
    afterPaint(function () {
      if (seq !== diffSeq || state !== "ready") return;
      lastHud.sec = -1;
      updateHud();
    });
    return seq;
  }
  /* 難易度を押してもすぐには始まらない。選択状態にしてボイスを鳴らすだけ。
     ゲーム開始は「スタート」ボタンから。 */
  function chooseDiff(id, btn) {
    if (state !== "ready" || menuScreen !== "diff") return;
    ensureAudio();
    var seq = selectDiff(id);
    // 押したボタンだけ小さくポップ（WAAPI。強制レイアウトなし）
    if (btn) {
      btn._popAnim = popAnim(btn, btn._popAnim, [
        { transform: "scale(0.96)" },
        { transform: "scale(1.03)", offset: 0.45 },
        { transform: "scale(1)" }
      ], 260);
    }
    // ボイスは演出の描画後に再生（Audio読み込みで描画を塞がない）。
    // 殺意フォーム時は playVoice 側で奇声に差し替わる。
    // 連続タップ時は最新選択分だけ鳴らす。音オフ時は鳴らさない。
    afterPaint(function () {
      if (seq !== diffSeq) return;
      playVoice(id);
    });
  }
  diffBtns.forEach(function (btn) {
    onTap(btn, function () { chooseDiff(btn.getAttribute("data-diff"), btn); });
  });
  // タイトル画面はどこをタップしてもキャラ選択へ
  titleOverlay.addEventListener("click", function () {
    if (state !== "ready" || menuScreen !== "title") return;
    ensureAudio();
    tones([[880, 0.18, "sine", 0.16], [1318.51, 0.24, "sine", 0.14, 0.07]]);
    showMenu("char");
  });
  onTap($("backToTitleBtn"), function () {
    ensureAudio();
    showMenu("title");
    fetchRanking();
  });
  onTap($("toDiffBtn"), function () {
    ensureAudio();
    tone(1046.5, 0.18, "sine", 0.15);
    preloadVoiceKinds(selectedChar, DIFF_VOICE_KINDS);
    showMenu("diff");
  });
  onTap($("backToCharBtn"), function () {
    ensureAudio();
    showMenu("char");
  });
  onTap($("startBtn"), function () {
    if (state !== "ready" || menuScreen !== "diff") return;
    startGame();
  });
  // シェアはユーザー操作の文脈を保つため click で受ける
  shareBtn.addEventListener("click", function (e) {
    e.stopPropagation();
    shareResult();
  });
  onTap($("retryBtn"), startGame);
  onTap($("changeCharBtn"), backToSelect);
  onTap($("resumeBtn"), function () { setPaused(false); });
  onTap($("pauseToTitleBtn"), backToTitleFromPause);
  pauseBtn.addEventListener("pointerdown", function (e) { e.stopPropagation(); });
  onTap(pauseBtn, function (e) { e.stopPropagation(); setPaused(true); });
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) setPaused(true);
    syncBgm();
  });

  /* ---------- input ---------- */
  var dragging = false;
  function pointerToX(e) {
    // pointermove毎に測らない（計測キャッシュの stageLeft を使う）
    return e.clientX - metric("stageLeft");
  }
  stage.addEventListener("pointerdown", function (e) {
    if (state !== "playing") return;
    dragging = true;
    targetX = pointerToX(e);
    try { stage.setPointerCapture(e.pointerId); } catch (err) {}
  });
  stage.addEventListener("pointermove", function (e) {
    if (state !== "playing") return;
    if (dragging || e.pointerType === "mouse") targetX = pointerToX(e);
  });
  function endStageDrag() { dragging = false; }
  stage.addEventListener("pointerup", endStageDrag);
  stage.addEventListener("pointercancel", endStageDrag);

  var keys = {};
  document.addEventListener("keydown", function (e) {
    // 名前入力中はゲーム操作キーとして扱わない（Enterはフォーム送信）
    if (e.target && e.target.closest && e.target.closest("input, textarea")) return;
    keys[e.key] = true;
    if (state === "ready" && menuScreen === "char" && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
      ensureAudio();
      var order = visibleCharOrder();
      var idx = order.indexOf(selectedChar);
      var step = e.key === "ArrowLeft" ? -1 : 1;
      playSelectVoice(selectChar(
        order[(idx + step + order.length) % order.length], true)); // 矢印キーでもしゃべる
    }
    // リザルト画面では左右キーでもキャラを回せる
    if (state === "ended" && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
      e.preventDefault();
      r3.vy += e.key === "ArrowRight" ? 190 : -190;
    }
    var onButton = e.target && e.target.closest && e.target.closest("button");
    if (!onButton && (e.key === " " || e.key === "Enter") && state !== "playing" && state !== "paused") {
      e.preventDefault();
      // Enter/スペースでも画面を進める（タイトル→キャラ→難易度→スタート）
      if (state === "ready" && menuScreen === "title") { ensureAudio(); showMenu("char"); }
      else if (state === "ready" && menuScreen === "char") { ensureAudio(); showMenu("diff"); }
      else if (state === "ready" && menuScreen === "diff") startGame();
      else startGame();
    }
    if (state === "playing" && (e.key === " " || e.key === "x" || e.key === "X")) {
      e.preventDefault();
      activateSpecial();
    }
    if (e.key === "p" || e.key === "Escape") {
      if (state === "playing") setPaused(true);
      else if (state === "paused") setPaused(false);
    }
  });
  document.addEventListener("keyup", function (e) { keys[e.key] = false; });

  // 残り時間を dt だけ減らす（0未満にはしない）
  function tickDown(left, dt) { return left > 0 ? Math.max(0, left - dt) : left; }
  // アイテム効果・フィーバーのカウントダウン (paused時は進まない)
  function updateEffectTimers(dt) {
    megaLeft = tickDown(megaLeft, dt);
    if (showerLeft > 0) {
      showerTimer -= dt;
      if (showerTimer <= 0) {
        var showerTypes = ["heart", "heart", "candy", "heart", "star", "candy"];
        spawn(showerTypes[Math.floor(Math.random() * showerTypes.length)]);
        showerLeft--;
        showerTimer = 0.18;
      }
    }
    magnetLeft = tickDown(magnetLeft, dt);
    slowLeft = tickDown(slowLeft, dt);
    doubleLeft = tickDown(doubleLeft, dt);
    feverCooldown = tickDown(feverCooldown, dt);
    // 破壊の筋肉（殺意お姉さん）: 6秒ごとに波動
    if (hasEvilSkill("muscle")) {
      musclePullLeft = tickDown(musclePullLeft, dt);
      muscleWaveTimer -= dt;
      if (muscleWaveTimer <= 0) {
        triggerMuscleWave();
        muscleWaveTimer = MUSCLE_WAVE_INTERVAL;
      }
    }
    // fever countdown + confetti (paused時は進まない)
    if (fever) {
      feverLeft -= dt;
      feverElapsed += dt;
      confettiTimer -= dt;
      if (confettiTimer <= 0) {
        spawnConfetti();
        confettiTimer = 0.34;
      }
      if (feverLeft <= 0) endFever(false);
    }
  }

  function updateSpawning(dt) {
    // spawn: gets busier over time, much busier in fever
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawn();
      var interval = (0.72 - (elapsed / totalTime) * 0.34) * diffDef().spawn;
      if (fever) interval *= 0.52;
      spawnTimer = interval * (0.75 + Math.random() * 0.5);
    }
  }

  var itemFrameSeq = 0;
  // 落下・吸い寄せ・キャッチ／ミス判定
  function updateItems(dt) {
    var def = charDef();
    var gh = girlH(), sH = stageH(), sW = stageW();
    var gTop = sH - 34 - gh;
    var catchTop = gTop + gh * 0.04;
    var catchBottom = gTop + gh * 0.62;
    // キャッチ範囲の倍率はキャラ定義側（お姉さん1.5倍／幸子は通常2倍・殺意3倍。
    // 殺意お姉さん「破壊の筋肉」は範囲そのまま、波動が本命）。
    // 邪悪ちび絵は表示幅が違うので、判定の広さは通常時と同等に補正する
    var catchMult = (evil && def.evilCatchMult) || def.catchMult || 1;
    var catchHalf = girlW() * 0.40 * (evil ? def.evilChibiCatch : 1) *
      catchMult * (megaLeft > 0 ? 2.2 : 1);
    var groundY = sH - 46;

    var centerX = girlX + girlW() * def.catchOffset;
    var phoenixOn = hasEvilSkill("phoenix");
    var slowFactor = slowLeft > 0 ? 0.45 : 1;
    // 爆発（滅殺ハート）がループ中に他のアイテムを消すので後ろ向きに回す
    // （毎フレームのコピーを作らない）。splice で添字がずれて同じアイテムを
    // 二重処理しないよう、フレーム印で処理済みを弾く。
    itemFrameSeq++;
    for (var i = items.length - 1; i >= 0; i--) {
      var it = items[i];
      if (!it || it.dead || it._frame === itemFrameSeq) continue;
      it._frame = itemFrameSeq;
      // 怨念で戻ってくる途中: キャラへまっすぐ飛んでキャッチされる
      if (it.returning) {
        var tx = centerX, ty = catchTop + gh * 0.32;
        var rdx = tx - it.x, rdy = ty - it.y;
        var dist = Math.sqrt(rdx * rdx + rdy * rdy);
        var step = 560 * dt;
        it.rot += 540 * dt;
        if (dist <= Math.max(40, step)) {
          it.x = tx; it.y = ty;
          onCatch(it);
          detachItem(it);
        } else {
          it.x += rdx / dist * step;
          it.y += rdy / dist * step;
          setItemTransform(it, it.x);
        }
        continue;
      }
      // 真・居合で跳ね上がったハート: 重力で落ちてくる
      if (it.tossed) {
        it.vy = Math.min(520, it.vy + 720 * dt);
        if (it.noCatch > 0) it.noCatch -= dt;
      }
      it.y += it.vy * dt * slowFactor;
      var good = TYPES[it.type].good;
      // 磁石: 近くの良いもの・アイテムがキャラへ吸い寄せられる（雲は吸わない）
      if (magnetLeft > 0 && good &&
          it.y > catchTop - 280 && it.y < catchBottom + 30) {
        var mdx = centerX - it.x;
        if (Math.abs(mdx) < 250) it.x += mdx * Math.min(1, dt * 3.4);
      }
      // 鳳凰の衣装（殺意幸子）: 良いもの・アイテムが常に衣装へ吸い寄せられる（雲は吸わない）
      if (phoenixOn && good &&
          it.y > catchTop - 420 && it.y < catchBottom + 30) {
        var pdx = centerX - it.x;
        if (Math.abs(pdx) < 340) it.x += pdx * Math.min(1, dt * 2.6);
      }
      // 破壊の筋肉の波動: 良いもの・アイテムは全部引き寄せ、雲は吹き飛ばす
      if (musclePullLeft > 0) {
        if (good) {
          it.x += (centerX - it.x) * Math.min(1, dt * 4.2);
        } else {
          var pushDir = it.x < centerX ? -1 : 1;
          it.x = clamp(it.x + pushDir * 210 * dt, 26, sW - 26);
        }
      }
      it.sway += dt * 2.4;
      it.rot += it.vr * dt;
      var drawX = it.x + Math.sin(it.sway) * it.swayAmp * 0.35;
      setItemTransform(it, drawX);

      if (!(it.noCatch > 0) &&
          it.y >= catchTop && it.y <= catchBottom && Math.abs(drawX - centerX) <= catchHalf) {
        it.x = drawX;
        var keepCaught = onCatch(it); // 真・居合のハートは画面に残る
        if (!keepCaught) detachItem(it);
      } else if (it.y > groundY) {
        var keepMissed = onMiss(it); // 怨念で戻るものは画面に残る
        if (!keepMissed) detachItem(it);
      }
    }
  }

  /* ---------- main loop ---------- */
  var lastT = performance.now();
  var hudTimer = 0;
  var frameMsEma = 16.7, playFrames = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    bgmPump(); // BGM予約の補充（済んでいれば即戻る。タイマー遅延の保険）
    var rawMs = now - lastT;
    var dt = Math.min(0.05, rawMs / 1000);
    lastT = now;
    // プレイ中のフレーム間隔を測り、落ちが続く端末は軽量表示へ自動で落とす
    // （粒子・紙吹雪の上限と背景・発光の描画を削る。見た目はほぼ同じ）。
    if (state === "playing" && !liteMode && rawMs > 0 && rawMs < 250) {
      frameMsEma += (rawMs - frameMsEma) * 0.08;
      playFrames++;
      if ((playFrames > 20 && frameMsEma > 30) ||
          (playFrames > 45 && frameMsEma > 21)) {
        liteMode = true;
        stage.classList.add("lite");
      }
    }

    // keyboard movement
    if (state === "playing") {
      var kSpeed = stageW() * 1.5 * (charDef().keySpeedMult || 1);
      if (keys["ArrowLeft"] || keys["a"]) targetX -= kSpeed * dt;
      if (keys["ArrowRight"] || keys["d"]) targetX += kSpeed * dt;
    }

    // girl follows target with a little spring
    var prevX = girlX;
    // 追従の速さはキャラ定義側（陰湿男子は少し遅い＝スキルの代償）
    var followBase = state === "playing" ? (charDef().followBase || 0.0001) : 0.01;
    var follow = 1 - Math.pow(followBase, dt);
    girlX += (targetX - girlX) * Math.min(1, follow);
    girlVel = dt > 0 ? (girlX - prevX) / dt / 60 : 0;
    // ready 中は #girl が非表示。配置計算（メトリクス読み）を省き、
    // キャラ選択タップ直後のフレームを軽くする
    if (state !== "ready") placeGirl();

    // リザルト画面の疑似3Dキャラ（浮遊・回転・影）
    if (state === "ended") updateResult3D(now, dt);

    if (state !== "playing") return;

    elapsed += dt;
    timeLeft -= dt;
    var sec = Math.ceil(timeLeft);
    if (sec !== lastTickSec) {
      lastTickSec = sec;
      // 残り10秒で time ボイス（時間+5で戻って再び10秒になったらもう一度）
      if (sec === 10) say(line("time"), 2600, null, "time");
      if (sec <= 5 && sec > 0) sndTick();
    }
    if (timeLeft <= 0) {
      timeLeft = 0;
      updateHud();
      endGame();
      return;
    }
    updateEffectTimers(dt);
    // HUDの定期更新は12.5Hzで十分（スコア・コンボ等はキャッチ時に即時更新される）。
    // 毎フレームのDOM書き換え判定と文字列生成を避ける。
    hudTimer += dt;
    if (hudTimer >= 0.08 || (hudPending && hudTimer >= 0.05)) { hudTimer = 0; updateHud(true); }
    updateSpawning(dt);
    updateItems(dt);
  }

  function init() {
    girlX = targetX = stageW() / 2;
    placeGirl();
    updateHud();
  }
  window.addEventListener("resize", function () {
    invalidateMetrics();
    targetX = clamp(targetX, 0, stageW());
    if (state === "ended") targetX = stageW() / 2;
    if (state !== "ready") placeGirl();
    layoutResultDrag();
    afterPaint(cachePreviewCenter);
  });
  // ページスクロールでステージ位置（stageLeft）がずれたら測り直す
  window.addEventListener("scroll", invalidateMetrics, { passive: true });
  girlImg.addEventListener("load", invalidateMetrics);
  if (girlImg.complete) init();
  else girlImg.addEventListener("load", init);
  init();
  fetchRanking();
  /* 初期表示の後、アイドル時に次画面以降の絵とボイスを1件ずつ読み込む。
     キャラ選択で差し替える立ち絵・殺意絵と選択ボイスを先に済ませ、
     タップ時に未読み込み・未デコードを待たないようにする。
     隠しキャラの声は出現まで読み込まない（絵は条件6/8で裏先読み）。 */
  // 通常立ち絵はカード側で読み込み中なので、殺意絵を先に済ませる
  ["evil", "evilChibi", "normal"].forEach(function (kind) { preloadBaseCharImages(kind); });
  preloadImages(charImageSrcs(charDef(), ["chibi", "guts", "down"]));
  preloadBaseSelectVoices();
  preloadVoices(selectedChar);
  requestAnimationFrame(frame);
})();
