(function (global) {
  "use strict";
  var HC = global.HeartCatchData = global.HeartCatchData || {};

  var ART = {
    heart: '<svg viewBox="0 0 48 48"><path d="M24 42C11 31.5 5 23.5 5 15.5 5 8.6 10 4 15.8 4c3.6 0 6.6 1.9 8.2 4.8C25.6 5.9 28.6 4 32.2 4 38 4 43 8.6 43 15.5c0 8-6 16-19 26.5z" fill="#f472b6" stroke="#fff" stroke-width="2.6"/><ellipse cx="16" cy="14" rx="4.6" ry="3.2" fill="#fff" opacity="0.75" transform="rotate(-24 16 14)"/></svg>',
    star: '<svg viewBox="0 0 48 48"><path d="M24 4l5.6 12.4L43 18l-10 9.2 2.7 13.3L24 33.8l-11.7 6.7L15 27.2 5 18l13.4-1.6z" fill="#fbbf24" stroke="#fff" stroke-width="2.6" stroke-linejoin="round"/><circle cx="20" cy="21" r="1.9" fill="#92400e"/><circle cx="28" cy="21" r="1.9" fill="#92400e"/><path d="M20.5 26.5c1 1.4 6 1.4 7 0" fill="none" stroke="#92400e" stroke-width="2" stroke-linecap="round"/></svg>',
    candy: '<svg viewBox="0 0 48 48"><path d="M15 24 4 15c-1.6 6-1.6 12 0 18z" fill="#c4b5fd" stroke="#fff" stroke-width="2.4" stroke-linejoin="round"/><path d="M33 24l11-9c1.6 6 1.6 12 0 18z" fill="#c4b5fd" stroke="#fff" stroke-width="2.4" stroke-linejoin="round"/><circle cx="24" cy="24" r="11.5" fill="#a78bfa" stroke="#fff" stroke-width="2.6"/><path d="M17 17.5c4 3.4 10 9.6 14 13M31 17.5c-4 3.4-10 9.6-14 13" stroke="#ede9fe" stroke-width="3" stroke-linecap="round" fill="none"/></svg>',
    cloud: '<svg viewBox="0 0 48 48"><path d="M14 34a8.5 8.5 0 0 1-.6-17A12 12 0 0 1 36.6 14 9.5 9.5 0 0 1 35 34z" fill="#6d5aa8" stroke="#fff" stroke-width="2.6" stroke-linejoin="round"/><circle cx="19" cy="23" r="2" fill="#fff"/><circle cx="29" cy="23" r="2" fill="#fff"/><path d="M20 29.5c1.4-1.3 6.6-1.3 8 0" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/><path d="M25 33l-3.6 6.4h3.4L22 45l7-7.4h-3.6l2.6-4.6z" fill="#fde047" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/></svg>',
    magnet: '<svg viewBox="0 0 48 48"><path d="M13 6v15a11 11 0 0 0 22 0V6h-9v15a2 2 0 0 1-4 0V6z" fill="#ef4444" stroke="#fff" stroke-width="2.6" stroke-linejoin="round"/><path d="M13 6h9v9h-9zM26 6h9v9h-9z" fill="#e5e7eb"/><path d="M10 38c2 2.4 5 3.6 8 3.4M30 41.4c3 .2 6-1 8-3.4" fill="none" stroke="#f472b6" stroke-width="2.6" stroke-linecap="round"/></svg>',
    slow: '<svg viewBox="0 0 48 48"><circle cx="24" cy="26" r="17" fill="#38bdf8" stroke="#fff" stroke-width="2.8"/><path d="M24 16v10l7 5" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M17 4h14M24 4v5" stroke="#0284c7" stroke-width="3.4" stroke-linecap="round"/><path d="M8 14c-2 3-2 6 0 9M40 14c2 3 2 6 0 9" fill="none" stroke="#bae6fd" stroke-width="2.6" stroke-linecap="round"/></svg>',
    barrier: '<svg viewBox="0 0 48 48"><path d="M24 4l15 5v12c0 10-6.4 17.6-15 22C15.4 38.6 9 31 9 21V9z" fill="#22d3ee" stroke="#fff" stroke-width="2.8" stroke-linejoin="round"/><path d="M24 9.5l10 3.4V21c0 7-4.2 12.6-10 16-5.8-3.4-10-9-10-16v-8.1z" fill="#a5f3fc"/><path d="M17.5 23.5 22 28l8.5-9.5" fill="none" stroke="#0369a1" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    double: '<svg viewBox="0 0 48 48"><path d="M24 3l5.8 12.8L43.5 17.5 33.2 27l2.8 13.7L24 33.6l-12 7.1L14.8 27 4.5 17.5l13.7-1.7z" fill="#f59e0b" stroke="#fff" stroke-width="2.6" stroke-linejoin="round"/><text x="24" y="29" text-anchor="middle" font-size="14" font-weight="800" fill="#fff" stroke="#b45309" stroke-width="0.7" font-family="sans-serif">×2</text></svg>',
    timeplus: '<svg viewBox="0 0 48 48"><circle cx="22" cy="27" r="16" fill="#34d399" stroke="#fff" stroke-width="2.8"/><path d="M22 18v9l6 4" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M15 5h14M22 5v6" stroke="#059669" stroke-width="3.4" stroke-linecap="round"/><circle cx="37" cy="12" r="9" fill="#f472b6" stroke="#fff" stroke-width="2.4"/><text x="37" y="16.5" text-anchor="middle" font-size="10.5" font-weight="800" fill="#fff" font-family="sans-serif">+5</text></svg>'
  };
  /* アイテム定義: 得点・名前・説明はここが正。難易度画面の説明リストも
     このデータから生成する（HTML側に同じ情報を二重に書かない）。 */
  var TYPES = {
    heart: { pts: 10,  good: true,  name: "ハート" },
    candy: { pts: 20,  good: true,  name: "キャンディ" },
    star:  { pts: 30,  good: true,  name: "お星さま" },
    cloud: { pts: -20, good: false, name: "いたずら雲" },
    magnet:   { pts: 0, good: true, power: true, name: "磁石",       desc: "すいよせ5秒！",   legend: "すいよせ5秒" },
    slow:     { pts: 0, good: true, power: true, name: "スロー",     desc: "ゆっくり5秒！",   legend: "ゆっくり5秒" },
    barrier:  { pts: 0, good: true, power: true, name: "バリア",     desc: "雲を1回防ぐ！",   legend: "雲を1回防ぐ" },
    double:   { pts: 0, good: true, power: true, name: "2倍スター",  desc: "得点2倍10秒！",   legend: "得点2倍10秒" },
    timeplus: { pts: 0, good: true, power: true, name: "時間+5",     desc: "5秒のびた！",     legend: "5秒のびる" }
  };
  var BASIC_TYPES = ["heart", "candy", "star", "cloud"];
  var POWER_TYPES = ["magnet", "slow", "barrier", "double", "timeplus"];

  HC.ART = ART;
  HC.TYPES = TYPES;
  HC.BASIC_TYPES = BASIC_TYPES;
  HC.POWER_TYPES = POWER_TYPES;
})(window);
