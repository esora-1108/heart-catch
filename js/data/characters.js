(function (global) {
  "use strict";
  var HC = global.HeartCatchData = global.HeartCatchData || {};

  var CHARACTERS = {
    lavender: {
      name: "ラベンダーの子",
      shortName: "ラベンダー",
      evilSkill: "explode", // 滅殺ハート
      scoreMult: 1.5,
      normal: "assets/images/lavender-normal.webp",
      evil: "assets/images/lavender-evil.webp",
      altEvil: "殺意の波動に目覚めたラベンダーの子（白目で髪が逆立ち、ボロボロの服に赤黒いオーラ）",
      evilSkillName: "滅殺ハート",
      evilSkillDesc: "得点1.5倍＋ハートを取ると爆発して周りも巻き込む！",
      chibi: "assets/images/lavender-chibi.webp",
      evilChibi: "assets/images/lavender-evil-chibi.webp",
      altEvilChibi: "殺意の波動に目覚めた2頭身のラベンダーの子（白目で髪が逆立ち、ボロボロのドレスに赤黒い炎）",
      evilChibiCatch: 0.85,
      guts: "assets/images/lavender-guts.webp",
      down: "assets/images/lavender-down.webp",
      altNormal: "ラベンダー色の衣装を着た女の子キャラクター",
      altChibi: "2頭身のラベンダーの子",
      altGuts: "両手を上げてガッツポーズするラベンダーの子",
      altDown: "しょんぼりうつむくラベンダーの子",
      catchOffset: 0,
      voicePrefix: "girl",
      skillName: "ハートブースト",
      skillDesc: "ハート・キャンディ・お星さまの得点が1.5倍",
      lines: {
        select: "よろしくね！",
        start: "いくよー！ハートいっぱい集めるね！",
        star: "お星さまゲット！",
        cloud: "痛ってぇ！",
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
      normal: "assets/images/swordsman-normal.webp",
      evil: "assets/images/swordsman-evil.webp",
      altEvil: "殺意の波動に目覚めた座頭市（白目で髪が逆立ち、ボロボロの着物に赤黒いオーラ）",
      evilSkillName: "真・居合",
      evilSkillDesc: "雲を必ず斬り、斬った雲がハートに変わる！",
      chibi: "assets/images/swordsman-chibi.webp",
      evilChibi: "assets/images/swordsman-evil-chibi.webp",
      altEvilChibi: "殺意の波動に目覚めた2頭身の座頭市（白目で髪が逆立ち、ボロボロの着物に赤黒い炎）",
      evilChibiCatch: 0.86,
      guts: "assets/images/swordsman-guts.webp",
      down: "assets/images/swordsman-down.webp",
      altNormal: "仕込み杖を持つ、着物姿の筋肉ムキムキな盲目の座頭市",
      altChibi: "2頭身の座頭市",
      altGuts: "拳を上げてガッツポーズする座頭市",
      altDown: "しょんぼりうつむく座頭市",
      catchOffset: 0.06,
      voicePrefix: "zato",
      skillName: "仕込み刀・雲斬り",
      skillDesc: "雲に当たっても50%で斬って無効化＆+30点",
      lines: {
        select: "ふむ、わしが行く",
        start: "ふむ、来い。音で分かる。",
        star: "星の音がする",
        cloud: "痛ってぇ！",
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
      normal: "assets/images/oneesan-normal.webp",
      evil: "assets/images/oneesan-evil.webp",
      altEvil: "殺意の波動に目覚めた大人のお姉さん（白目で髪が逆立ち、ボロボロの服に赤黒いオーラ）",
      evilSkillName: "破壊の筋肉",
      evilSkillDesc: "キャッチ範囲1.5倍＋定期的に波動で全部引き寄せる！",
      chibi: "assets/images/oneesan-chibi.webp",
      evilChibi: "assets/images/oneesan-evil-chibi.webp",
      altEvilChibi: "殺意の波動に目覚めた2頭身の大人のお姉さん（白目で髪が逆立ち、ボロボロの服に赤黒い炎）",
      evilChibiCatch: 1.05,
      altNormal: "赤いロングヘアに黒ニットとジーンズ、圧倒的な筋肉の大人のお姉さん",
      altChibi: "2頭身の筋肉ムキムキな大人のお姉さん",
      catchOffset: 0,
      voicePrefix: "sister",
      skillName: "筋肉キャッチ",
      skillDesc: "キャッチ範囲が1.5倍広い",
      lines: {
        select: "フッ…私を選ぶとは、見る目があるな",
        start: "フフ…全部受け止めてあげる。",
        star: "星か…悪くない",
        cloud: "痛ってぇ！",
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
      normal: "assets/images/gloomy-normal.webp",
      evil: "assets/images/gloomy-evil.webp",
      altEvil: "殺意の波動に目覚めた陰湿男子（白目で髪が逆立ち、ボロボロの制服に赤黒いオーラ）",
      evilSkillName: "怨念",
      evilSkillDesc: "落としたものが怨念で戻ってくる！コンボも途切れない",
      chibi: "assets/images/gloomy-chibi.webp",
      evilChibi: "assets/images/gloomy-evil-chibi.webp",
      altEvilChibi: "殺意の波動に目覚めた2頭身の陰湿男子（白目で髪が逆立ち、ボロボロの制服に赤黒い炎）",
      evilChibiCatch: 0.97,
      altNormal: "四角い眼鏡に制服シャツをズボンにインした、顔色の悪い陰湿男子",
      altChibi: "2頭身の陰湿男子",
      catchOffset: -0.02,
      voicePrefix: "boy",
      skillName: "アイテム引き寄せ体質",
      skillDesc: "アイテムが出やすい（でも移動が少し遅い）",
      lines: {
        select: "ぼ、僕でいいの…？",
        start: "……やるしか、ないか。",
        star: "ほ、星…眩しい…",
        cloud: "痛ってぇ！",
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
    }
  };
  var CHAR_ORDER = ["lavender", "swordsman", "oneesan", "gloomy"];

  HC.CHARACTERS = CHARACTERS;
  HC.CHAR_ORDER = CHAR_ORDER;
})(window);
