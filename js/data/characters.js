(function (global) {
  "use strict";
  var HC = global.HeartCatchData = global.HeartCatchData || {};

  var CHARACTERS = {
    lavender: {
      name: "ラベンダーの子",
      shortName: "ラベンダー",
      evilSkill: "explode", // 滅殺ハート
      scoreMult: 1.5,
      altEvil: "殺意の波動に目覚めたラベンダーの子（白目で髪が逆立ち、ボロボロの服に赤黒いオーラ）",
      evilSkillName: "滅殺ハート",
      evilSkillDesc: "得点1.5倍＋ハートを取ると爆発して周りも巻き込む！",
      altEvilChibi: "殺意の波動に目覚めた2頭身のラベンダーの子（白目で髪が逆立ち、ボロボロのドレスに赤黒い炎）",
      evilChibiCatch: 0.85,
      resultPoses: true, // リザルト専用ポーズ絵（guts/down）あり
      altNormal: "ラベンダー色の衣装を着た女の子キャラクター",
      altChibi: "2頭身のラベンダーの子",
      altGuts: "両手を上げてガッツポーズするラベンダーの子",
      altDown: "しょんぼりうつむくラベンダーの子",
      voicePrefix: "girl",
      skillName: "ハートブースト",
      specialName: "ハートシャワー",
      specialNameBtn: "ハート\nシャワー",
      specialDesc: "ハート・キャンディ・星が12個降ってくる",
      specialLine: "必殺！ハートシャワー！",
      skillDesc: "ハート・キャンディ・お星さまの得点が1.5倍",
      playTip: "おすすめ：星とキャンディを優先して拾うと点が伸びるよ",
      evilPlayTip: "おすすめ：ハートの爆発に周りを巻き込む位置で取ろう",
      resultLines: {
        high: "ハート、数え切れないくらい集まったね！",
        mid: "ポケットからハートがはみ出してるよ",
        low: "ハートは逃げ足が速かったね…"
      },
      lines: {
        start: "いくよー！ハートいっぱい集めるね！",
        star: "お星さまゲット！",
        miss: "あっ…おちちゃった",
        fever: "フィーバーだよ！",
        time: "あと10秒！ラストスパート！",
        combo20: "20コンボ！すごい！",
        combo30: "すごいすごい！",
        endGuts: "やったー！ガッツ！",
        endDown: "うぅ…つぎがんばる…",
        endGood: "やったぁ！",
        endOk: "おつかれさま！"
      }
    },
    swordsman: {
      name: "座頭市",
      shortName: "座頭市",
      evilSkill: "iaido", // 真・居合
      altEvil: "殺意の波動に目覚めた座頭市（白目で髪が逆立ち、ボロボロの着物に赤黒いオーラ）",
      evilSkillName: "真・居合",
      evilSkillDesc: "雲を必ず斬り、斬った雲がハートに変わる！",
      altEvilChibi: "殺意の波動に目覚めた2頭身の座頭市（白目で髪が逆立ち、ボロボロの着物に赤黒い炎）",
      evilChibiCatch: 0.86,
      resultPoses: true,
      altNormal: "仕込み杖を持つ、着物姿の筋肉ムキムキな盲目の座頭市",
      altChibi: "2頭身の座頭市",
      altGuts: "拳を上げてガッツポーズする座頭市",
      altDown: "しょんぼりうつむく座頭市",
      catchOffset: 0.06,
      voicePrefix: "zato",
      skillName: "仕込み刀・雲斬り",
      specialName: "一閃・雲斬り",
      specialNameBtn: "一閃\n雲斬り",
      specialDesc: "画面の雲を全部斬ってハートに変える",
      specialLine: "必殺……一閃、雲斬り！",
      skillDesc: "雲に当たっても50%で斬って無効化＆+30点",
      playTip: "おすすめ：雲は避けすぎず、斬れる距離で受けてみよう",
      evilPlayTip: "おすすめ：雲を斬ってハート化し、跳ね上がりを待って取ろう",
      resultLines: {
        high: "見えんのに、ほぼ全部取れた",
        mid: "音だけでここまで集めたわい",
        low: "今日は風向きが悪かったんじゃ"
      },
      lines: {
        start: "ふむ、来い。音で分かる。",
        star: "星の音がする",
        miss: "音が遠ざかった…",
        fever: "フィーバーじゃ！",
        time: "あと10秒じゃ！",
        combo20: "20コンボ！冴えとる！",
        combo30: "心の目で見えとる！",
        endGuts: "ガッツじゃ！見えんでも勝てる！",
        endDown: "むぅ…修行が足らん…",
        endGood: "見えんでも集められたわい",
        endOk: "おつかれさん"
      }
    },
    // 新キャラは専用ポーズ絵なし。リザルトは通常ポーズ＋演出（跳ねる／雨雲）で表現する
    oneesan: {
      name: "大人のお姉さん",
      shortName: "お姉さん",
      evilSkill: "muscle", // 破壊の筋肉
      catchMult: 1.5,
      altEvil: "殺意の波動に目覚めた大人のお姉さん（白目で髪が逆立ち、ボロボロの服に赤黒いオーラ）",
      evilSkillName: "破壊の筋肉",
      evilSkillDesc: "キャッチ範囲1.5倍＋定期的に波動で全部引き寄せる！",
      altEvilChibi: "殺意の波動に目覚めた2頭身の大人のお姉さん（白目で髪が逆立ち、ボロボロの服に赤黒い炎）",
      evilChibiCatch: 1.05,
      altNormal: "赤いロングヘアに黒ニットとジーンズ、圧倒的な筋肉の大人のお姉さん",
      altChibi: "2頭身の筋肉ムキムキな大人のお姉さん",
      voicePrefix: "sister",
      skillName: "筋肉キャッチ",
      specialName: "超筋肉キャッチ",
      specialNameBtn: "超筋肉\nキャッチ",
      specialDesc: "6秒、範囲が超拡大＆雲も叩き落として得点",
      specialLine: "必殺！超筋肉キャッチ！",
      skillDesc: "キャッチ範囲が1.5倍広い",
      playTip: "おすすめ：真ん中を陣取って、大きく左右へ動こう",
      evilPlayTip: "おすすめ：波動の引き寄せに合わせて真ん中へ戻ろう",
      resultLines: {
        high: "フッ、筋肉の前では重力も遠慮するな",
        mid: "悪くない。腕が温まってきたところだ",
        low: "フッ、今日は筋肉が寝坊したようだ"
      },
      lines: {
        start: "フフ…全部受け止めてあげる。",
        star: "星か…悪くない",
        miss: "フッ、逃がしたか。次だ",
        fever: "フィーバーだ！止められるものなら止めてみろ！",
        time: "あと10秒だ！出し惜しみするな！",
        combo20: "20コンボ！まだまだ序の口だ",
        combo30: "30コンボ！いいぞ、その調子だ！",
        endGuts: "フハハハ！圧倒的勝利だ！",
        endDown: "フッ…こんな日もある。次は倍返しだ",
        endGood: "フッ、当然の結果だな",
        endOk: "悪くない。よくやった"
      }
    },
    gloomy: {
      name: "陰湿男子",
      shortName: "陰湿男子",
      evilSkill: "grudge", // 怨念
      keySpeedMult: 0.8,
      followBase: 0.0035,
      powerChance: 0.15, feverPowerChance: 0.10, powerGuarantee: 8,
      altEvil: "殺意の波動に目覚めた陰湿男子（白目で髪が逆立ち、ボロボロの制服に赤黒いオーラ）",
      evilSkillName: "怨念",
      evilSkillDesc: "落としたものが怨念で戻ってくる！コンボも途切れない",
      altEvilChibi: "殺意の波動に目覚めた2頭身の陰湿男子（白目で髪が逆立ち、ボロボロの制服に赤黒い炎）",
      evilChibiCatch: 0.97,
      altNormal: "四角い眼鏡に制服シャツをズボンにインした、顔色の悪い陰湿男子",
      altChibi: "2頭身の陰湿男子",
      catchOffset: -0.02,
      voicePrefix: "boy",
      skillName: "アイテム引き寄せ体質",
      specialName: "怨念回収",
      specialNameBtn: "怨念\n回収",
      specialDesc: "画面のものを全部回収する（雲も得点）",
      specialLine: "ひ、必殺…怨念回収…！",
      skillDesc: "アイテムが出やすい（でも移動が少し遅い）",
      playTip: "おすすめ：早めに寄って、アイテムを逃さないようにしよう",
      evilPlayTip: "おすすめ：落としても戻る。焦らず次の落下を見よう",
      resultLines: {
        high: "ハートは、丁寧に掴むものだ",
        mid: "……思ったより、集まってる",
        low: "……ハートも、僕を避けるんだね"
      },
      lines: {
        start: "……やるしか、ないか。",
        star: "ほ、星…眩しい…",
        miss: "……どうせ、僕なんて",
        fever: "ふ、フィーバー…！？",
        time: "あ、あと10秒…！",
        combo20: "20コンボ…夢か…？",
        combo30: "こ、こんなの初めて…",
        endGuts: "や、やった…！？僕が…！",
        endDown: "……やっぱり、僕はダメだ",
        endGood: "……まあまあ、かな",
        endOk: "……おつかれ、さま"
      }
    },
    // 隠しキャラ: 通常4キャラ全員選択＋殺意フォーム全員分で出現（main.js側で制御）
    sachiko: {
      name: "ラスボス幸子",
      nameHtml: "ラスボス<br>幸子", // 表示は「ラスボス／幸子」の2行（ランキング保存名は従来通り）
      shortName: "幸子",
      hidden: true,
      evilSkill: "phoenix", // 鳳凰の衣装
      catchMult: 2, // 通常スキルは範囲2倍のみ
      evilCatchMult: 3, // 殺意スキルは範囲3倍＋吸い寄せ
      altEvil: "殺意の波動に目覚めたラスボス幸子（白目で髪が逆立ち、ボロボロの巨大衣装に赤黒いオーラ）",
      evilSkillName: "鳳凰の衣装",
      evilSkillDesc: "キャッチ範囲3倍＋良いものが衣装に吸い寄せられる！",
      altEvilChibi: "殺意の波動に目覚めた2頭身のラスボス幸子（白目で髪が逆立ち、赤黒い炎）",
      altNormal: "巨大で豪華な衣装に鳳凰を背負った演歌歌手ラスボス幸子",
      altChibi: "2頭身のラスボス幸子",
      voicePrefix: "sachiko",
      skillName: "巨大衣装キャッチ",
      specialName: "鳳凰乱舞",
      specialNameBtn: "鳳凰\n乱舞",
      specialDesc: "雲を全部ハート化＋30個シャワー＋10秒フィーバー",
      specialLine: "必殺！鳳凰乱舞！",
      skillDesc: "衣装が巨大！キャッチ範囲が2倍広い",
      playTip: "おすすめ：衣装の広さを信じて、どっしり構えよう",
      evilPlayTip: "おすすめ：吸い寄せを信じて、真ん中で歌い続けよう",
      resultLines: {
        high: "大トリの衣装に、全部吸い込まれたわね",
        mid: "ふふ、衣装の裾がまだ揺れているわ",
        low: "あら、衣装が重くて一歩が遅れたのよ"
      },
      lines: {
        start: "さあ、大舞台よ。全部受け止めてあげるわ。",
        star: "あら、お星さま。私にふさわしいわね",
        miss: "あら、逃げちゃったのね",
        fever: "フィーバーよ！鳳凰よ、舞い上がりなさい！",
        time: "あと10秒。フィナーレを飾りなさい。",
        combo20: "20コンボ！大トリの貫禄ね",
        combo30: "30コンボ！舞台の女王よ！",
        endGuts: "当然よ。大トリは私なの。",
        endDown: "あら……衣装が重かっただけよ。",
        endGood: "ふふ、華やかだったでしょう",
        endOk: "おつかれさま。いい舞台だったわ"
      }
    }
  };
  var CHAR_ORDER = ["lavender", "swordsman", "oneesan", "gloomy", "sachiko"];

  /* 画像は assets/images/{キャラID}-{種別}.webp の規則で置く。
     catchOffset / evilChibiCatch の既定値と、雲ヒットの共通セリフもここで補う。 */
  CHAR_ORDER.forEach(function (id) {
    var def = CHARACTERS[id];
    ["normal", "evil", "chibi", "evilChibi"].forEach(function (kind) {
      def[kind] = "assets/images/" + id + "-" + kind.replace("evilChibi", "evil-chibi") + ".webp" +
        // 幸子は差し替え前の絵がキャッシュされている端末向けに新版を確実に読ませる
        (def.hidden ? "?v=20261230am" : "");
    });
    if (def.resultPoses) {
      def.guts = "assets/images/" + id + "-guts.webp";
      def.down = "assets/images/" + id + "-down.webp";
      delete def.resultPoses;
    }
    if (def.catchOffset === undefined) def.catchOffset = 0;
    if (def.evilChibiCatch === undefined) def.evilChibiCatch = 1;
    def.lines.cloud = "痛ってぇ！";
  });

  HC.CHARACTERS = CHARACTERS;
  HC.CHAR_ORDER = CHAR_ORDER;
})(window);
