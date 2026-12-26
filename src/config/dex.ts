import { SCENES, type BossKind, type MonsterKind, type SceneId, type SpecialWeapon } from './index';

/** 殭屍圖鑑。算命仙既是怪也是魔王，只算一頁 */
export type DexId = MonsterKind | BossKind;

export const PLACES: Record<SceneId, string> = { street: '夜市大街', harbor: '漁港碼頭', station: '地下車站', hill: '山城燈會', stadium: '夜間球場', typhoon: '颱風夜', railway: '高山小火車', onsen: '溫泉鄉' };

/** weak：弱點在哪裡 */
export const DEX: Record<DexId, { name: string; text: string; weak?: string }> = {
  office: { name: '上班族', text: '加班到忘記自己下班了沒。最怕聽到的三個字是「再改版」。' },
  rider: { name: '外送員', text: '訂單早就超時，人也早就超時。跑得飛快，因為評價只剩一顆星。' },
  gas: { name: '瓦斯桶', text: '揹著瓦斯桶到處問：「叫瓦斯嗎？」等他擠進人群再打，一次炸倒一片。', weak: '桶頂的閥門' },
  fat: { name: '大胃王', text: '夜市從頭吃到尾，再從尾吃回頭。皮很厚，彩票也最多。', weak: '頭頂' },
  crab: { name: '螃蟹', text: '一輩子沒走過直線，過馬路還是最快到。牠不會走過來，只會從旁邊溜走。' },
  puffer: { name: '河豚', text: '越打越氣，越氣越大，越大越好打。最後會氣到爆炸。', weak: '白白的肚子' },
  lady: { name: '女乘客', text: '末班車開走以後，她就一直在等下一班。總是三個人一起走。' },
  dog: { name: '流浪狗', text: '其實只是想討一塊雞排。四隻一組，跑得比你的準星還快。' },
  bomb: { name: '炸彈頭', text: '脾氣火爆，就是字面上的意思。旁邊的人越多，越值得打。', weak: '頭上的引信' },
  taxi: { name: '小黃司機', text: '「少年仔，欲去佗位？」你還沒回答，他就把車開進月台了。', weak: '墨鏡' },
  rugby: { name: '橄欖球員', text: '受傷越重跑越快。教練說這叫鬥志，醫生說這叫不要亂動。', weak: '面罩' },
  seer: { name: '算命仙', text: '算得出你今天會中獎，算不出自己會被打。打他，水晶球會電旁邊的殭屍。' },
  tourist: { name: '遊客', text: '來看燈會，結果成了燈會的一部分。相機裡有三千張糊掉的照片。' },
  lantern: { name: '天燈怪', text: '許願想飛高一點，願望成真了。打下來會燒到底下的殭屍。' },
  miner: { name: '礦工', text: '挖了一百年，終於挖到出口，剛好是夜市。安全帽很硬，要多打幾下。', weak: '頭燈' },
  cracker: { name: '鞭炮人', text: '過年才會紅，所以他天天都當過年。倒下後連炸三次，一次比一次遠。', weak: '頭上的引信' },
  stilt: { name: '高蹺人', text: '站得高，看得遠，就是看不到腳下的階梯。', weak: '綁高蹺的繩子' },
  lion: { name: '舞獅', text: '走走停停不是在演，是前腳和後腳意見不合。趁牠停下來的時候打。', weak: '額頭的鏡子' },
  catcher: { name: '捕手', text: '什麼球都接得住，包括你的子彈。等他放下手套再打。', weak: '面罩' },
  mascot: { name: '吉祥物', text: '布偶裝裡面三十八度，已經分不清是汗還是淚。抱他一下，換一堆彩票。', weak: '鼻子' },
  umbrella: { name: '雨傘人', text: '颱風天撐傘出門，下一秒就在別人家陽台。起風時會飄起來。' },
  sign: { name: '飛天招牌', text: '「本店二十四小時營業」，現在連飛行中也營業。打下來彩票很多。' },
  boar: { name: '山豬', text: '停下來是在瞄準，衝出去就不管方向了。', weak: '鼻子' },
  squirrel: { name: '飛鼠', text: '從樹上滑下來偷你的便當，成功率百分之百。兩隻一組。' },
  bather: { name: '泡湯客', text: '泡到忘記上班，毛巾是他最後的尊嚴。' },
  barrel: { name: '木桶人', text: '整個人躲在木桶裡，只露出頭頂的毛巾。', weak: '頭頂的毛巾' },
  tea: { name: '珍奶魔王', text: '全糖正常冰，還加了三份珍珠。手速不夠快，連吸管都插不進去。' },
  octopus: { name: '章魚燒魔王', text: '八隻手同時翻章魚燒，就是沒有手收錢。只打亮著的那幾顆。' },
  dragon: { name: '花燈龍', text: '提燈比賽第一名，得獎後就不肯下台。追著亮起來的那兩節打。' },
  pitcher: { name: '投手魔王', text: '九局下半，他還不肯退場。把球打掉，別讓球飛到面前。' },
  storm: { name: '颱風眼', text: '氣象局說會轉彎，結果轉到夜市來。從雲的空隙射進去。' },
  tree: { name: '神木魔王', text: '三千歲了還在玩一二三木頭人。他轉過來的時候，千萬別開槍。' },
  egg: { name: '溫泉蛋魔王', text: '七十度泡了四十分鐘，蛋黃剛好，脾氣很差。把蛋殼一片片打掉。' },
};

export const DEX_IDS = Object.keys(DEX) as DexId[];

/** 在哪些場景會遇到 */
export const placesOf = (id: DexId): SceneId[] =>
  (Object.keys(SCENES) as SceneId[]).filter((place) => id in SCENES[place].spawn.weights || SCENES[place].boss.kind === id);

/** 強力武器和進化後的特別版 */
export const GUNS: Record<SpecialWeapon, { name: string; special: string; text: string }> = {
  gatling: { name: '機關槍', special: '五管機關槍', text: '一次掃五排，原本只有三排' },
  shotgun: { name: '散彈槍', special: '爆米花散彈槍', text: '子彈更多，打得更快' },
  lightning: { name: '閃電槍', special: '雷雨閃電槍', text: '一槍電到旁邊 7 隻' },
  ice: { name: '冰爆槍', special: '剉冰冰爆槍', text: '凍得更多隻，也凍得更久' },
  firework: { name: '煙火砲', special: '跨年煙火砲', text: '煙火炸得更大' },
};
