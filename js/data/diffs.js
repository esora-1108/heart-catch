(function (global) {
  "use strict";
  var HC = global.HeartCatchData = global.HeartCatchData || {};

  var DIFFS = {
    easy:   { label: "かんたん",   desc: "60秒・ゆっくり・雲少なめ",       time: 60, speed: 0.72, cloud: 0.45, spawn: 1.18, score: 1 },
    normal: { label: "ふつう",     desc: "45秒・いつもの速さ",             time: 45, speed: 1,    cloud: 1,    spawn: 1,    score: 1 },
    hard:   { label: "むずかしい", desc: "45秒・速い・雲多め・得点1.5倍",  time: 45, speed: 1.38, cloud: 1.65, spawn: 0.82, score: 1.5 }
  };
  var DIFF_ORDER = ["easy", "normal", "hard"];

  HC.DIFFS = DIFFS;
  HC.DIFF_ORDER = DIFF_ORDER;
})(window);
