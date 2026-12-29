(function (global) {
  "use strict";
  var HC = global.HeartCatchData = global.HeartCatchData || {};

  var VOICE_KINDS = ["start", "fever", "win", "lose", "pain", "combo", "item", "time", "easy", "normal", "hard", "special", "special-ready", "evil-special", "evil-special-ready"];
  /* 声が重ならないよう優先度で管理する。再生中の声より優先度が低いものは
     スキップし、同等以上は割り込んで切り替える（painが最優先）。 */
  var VOICE_PRIORITY = { pain: 100, win: 90, lose: 90, fever: 80, start: 70, easy: 70, normal: 70, hard: 70, special: 85, "special-ready": 75, "evil-special": 85, "evil-special-ready": 75, time: 60, combo: 50, item: 40 };
  var VOICE_DATA = {
    "girl-start": "assets/audio/girl-start.mp3",
    "girl-fever": "assets/audio/girl-fever.mp3",
    "girl-win": "assets/audio/girl-win.mp3",
    "girl-lose": "assets/audio/girl-lose.mp3",
    "pain": "assets/audio/pain.mp3",
    "zato-start": "assets/audio/zato-start.mp3",
    "zato-fever": "assets/audio/zato-fever.mp3",
    "zato-win": "assets/audio/zato-win.mp3",
    "zato-lose": "assets/audio/zato-lose.mp3",
    "sister-start": "assets/audio/sister-start.mp3",
    "sister-fever": "assets/audio/sister-fever.mp3",
    "sister-win": "assets/audio/sister-win.mp3",
    "sister-lose": "assets/audio/sister-lose.mp3",
    "boy-start": "assets/audio/boy-start.mp3",
    "boy-fever": "assets/audio/boy-fever.mp3",
    "boy-win": "assets/audio/boy-win.mp3",
    "boy-lose": "assets/audio/boy-lose.mp3",
    "girl-combo": "assets/audio/girl-combo.mp3",
    "girl-item": "assets/audio/girl-item.mp3",
    "girl-time": "assets/audio/girl-time.mp3",
    "zato-combo": "assets/audio/zato-combo.mp3",
    "zato-item": "assets/audio/zato-item.mp3",
    "zato-time": "assets/audio/zato-time.mp3",
    "sister-combo": "assets/audio/sister-combo.mp3",
    "sister-item": "assets/audio/sister-item.mp3",
    "sister-time": "assets/audio/sister-time.mp3",
    "boy-combo": "assets/audio/boy-combo.mp3",
    "boy-item": "assets/audio/boy-item.mp3",
    "boy-time": "assets/audio/boy-time.mp3",
    "girl-easy": "assets/audio/girl-easy.mp3",
    "girl-normal": "assets/audio/girl-normal.mp3",
    "girl-hard": "assets/audio/girl-hard.mp3",
    "zato-easy": "assets/audio/zato-easy.mp3",
    "zato-normal": "assets/audio/zato-normal.mp3",
    "zato-hard": "assets/audio/zato-hard.mp3",
    "sister-easy": "assets/audio/sister-easy.mp3",
    "sister-normal": "assets/audio/sister-normal.mp3",
    "sister-hard": "assets/audio/sister-hard.mp3",
    "boy-easy": "assets/audio/boy-easy.mp3",
    "boy-normal": "assets/audio/boy-normal.mp3",
    "boy-hard": "assets/audio/boy-hard.mp3",
    "girl-special": "assets/audio/girl-special.mp3",
    "girl-special-ready": "assets/audio/girl-special-ready.mp3",
    "girl-evil-special": "assets/audio/girl-evil-special.mp3",
    "girl-evil-special-ready": "assets/audio/girl-evil-special-ready.mp3",
    "zato-special": "assets/audio/zato-special.mp3",
    "zato-special-ready": "assets/audio/zato-special-ready.mp3",
    "zato-evil-special": "assets/audio/zato-evil-special.mp3",
    "zato-evil-special-ready": "assets/audio/zato-evil-special-ready.mp3",
    "sister-special": "assets/audio/sister-special.mp3",
    "sister-special-ready": "assets/audio/sister-special-ready.mp3",
    "sister-evil-special": "assets/audio/sister-evil-special.mp3",
    "sister-evil-special-ready": "assets/audio/sister-evil-special-ready.mp3",
    "boy-special": "assets/audio/boy-special.mp3",
    "boy-special-ready": "assets/audio/boy-special-ready.mp3",
    "boy-evil-special": "assets/audio/boy-evil-special.mp3",
    "boy-evil-special-ready": "assets/audio/boy-evil-special-ready.mp3"
  };

  HC.VOICE_KINDS = VOICE_KINDS;
  HC.VOICE_PRIORITY = VOICE_PRIORITY;
  HC.VOICE_DATA = VOICE_DATA;
})(window);
