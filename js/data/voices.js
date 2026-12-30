(function (global) {
  "use strict";
  var HC = global.HeartCatchData = global.HeartCatchData || {};

  var BASE_KINDS = ["start", "fever", "win", "lose", "pain", "combo", "item", "time", "easy", "normal", "hard", "special", "special-ready"];
  /* 殺意フォーム時は pain 以外すべて奇声（evil- 付き）に差し替える */
  var VOICE_KINDS = BASE_KINDS.concat(BASE_KINDS.filter(function (k) { return k !== "pain"; }).map(function (k) { return "evil-" + k; }));
  /* 声が重ならないよう優先度で管理する。再生中の声より優先度が低いものは
     スキップし、同等以上は割り込んで切り替える（painが最優先）。 */
  var VOICE_PRIORITY = { pain: 100, win: 90, lose: 90, fever: 80, start: 70, easy: 70, normal: 70, hard: 70, special: 85, "special-ready": 75, time: 60, combo: 50, item: 40 };
  Object.keys(VOICE_PRIORITY).forEach(function (k) { if (k !== "pain") VOICE_PRIORITY["evil-" + k] = VOICE_PRIORITY[k]; });
  /* 音声ファイルは assets/audio/{キャラ接頭辞}-{種別}.mp3 の規則で置く。
     「痛ってぇ！」(pain) だけ全員共通の1ファイル。 */
  /* 接頭辞はキャラ定義（characters.js を先に読む）が正。キャラ追加時はここを触らない */
  var VOICE_PREFIXES = HC.CHAR_ORDER.map(function (id) { return HC.CHARACTERS[id].voicePrefix; });
  /* 同名で差し替えた音声が端末キャッシュに残らないよう版を付ける。
     音声を差し替えたらこの版と index.html のキャッシュバスターを上げる */
  var VOICE_VERSION = "?v=20261230am";
  function voiceUrl(key) { return "assets/audio/" + key + ".mp3" + VOICE_VERSION; }
  var VOICE_DATA = { pain: voiceUrl("pain") };
  VOICE_PREFIXES.forEach(function (prefix) {
    VOICE_KINDS.forEach(function (kind) {
      if (kind === "pain") return;
      var key = prefix + "-" + kind;
      VOICE_DATA[key] = voiceUrl(key);
    });
  });

  HC.VOICE_KINDS = VOICE_KINDS;
  HC.VOICE_PRIORITY = VOICE_PRIORITY;
  HC.VOICE_DATA = VOICE_DATA;
})(window);
