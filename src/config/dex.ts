import { SCENES, type BossKind, type MonsterKind, type SceneId } from './index';

/** 殭屍圖鑑。算命仙既是怪也是魔王，只算一頁 */
export type DexId = MonsterKind | BossKind;

export const PLACES: Record<SceneId, string> = { street: '夜市大街', harbor: '漁港碼頭', station: '地下車站', hill: '山城燈會' };

export const DEX: Record<DexId, { name: string; text: string }> = {
  office: { name: '上班族', text: '加班到忘記自己下班了沒。最怕聽到的三個字是「再改版」。' },
  rider: { name: '外送員', text: '訂單早就超時，人也早就超時。跑得飛快，因為評價只剩一顆星。' },
  gas: { name: '瓦斯桶', text: '揹著瓦斯桶到處問：「叫瓦斯嗎？」等他擠進人群再打，一次炸倒一片。' },
  fat: { name: '大胃王', text: '夜市從頭吃到尾，再從尾吃回頭。皮很厚，彩票也最多。' },
  crab: { name: '螃蟹', text: '一輩子沒走過直線，過馬路還是最快到。牠不會走過來，只會從旁邊溜走。' },
  puffer: { name: '河豚', text: '越打越氣，越氣越大，越大越好打。最後會氣到爆炸。' },
  lady: { name: '女乘客', text: '末班車開走以後，她就一直在等下一班。總是三個人一起走。' },
  dog: { name: '流浪狗', text: '其實只是想討一塊雞排。四隻一組，跑得比你的準星還快。' },
  bomb: { name: '炸彈頭', text: '脾氣火爆，就是字面上的意思。旁邊的人越多，越值得打。' },
  taxi: { name: '小黃司機', text: '「少年仔，欲去佗位？」你還沒回答，他就把車開進月台了。' },
  rugby: { name: '橄欖球員', text: '受傷越重跑越快。教練說這叫鬥志，醫生說這叫不要亂動。' },
  seer: { name: '算命仙', text: '算得出你今天會中獎，算不出自己會被打。打他，水晶球會電旁邊的殭屍。' },
  tourist: { name: '遊客', text: '來看燈會，結果成了燈會的一部分。相機裡有三千張糊掉的照片。' },
  lantern: { name: '天燈怪', text: '許願想飛高一點，願望成真了。打下來會燒到底下的殭屍。' },
  miner: { name: '礦工', text: '挖了一百年，終於挖到出口，剛好是夜市。安全帽很硬，要多打幾下。' },
  cracker: { name: '鞭炮人', text: '過年才會紅，所以他天天都當過年。倒下後連炸三次，一次比一次遠。' },
  stilt: { name: '高蹺人', text: '站得高，看得遠，就是看不到腳下的階梯。' },
  lion: { name: '舞獅', text: '走走停停不是在演，是前腳和後腳意見不合。趁牠停下來的時候打。' },
  tea: { name: '珍奶魔王', text: '全糖正常冰，還加了三份珍珠。手速不夠快，連吸管都插不進去。' },
  octopus: { name: '章魚燒魔王', text: '八隻手同時翻章魚燒，就是沒有手收錢。只打亮著的那幾顆。' },
  dragon: { name: '花燈龍', text: '提燈比賽第一名，得獎後就不肯下台。追著亮起來的那兩節打。' },
};

export const DEX_IDS = Object.keys(DEX) as DexId[];

/** 在哪些場景會遇到 */
export const placesOf = (id: DexId): SceneId[] =>
  (Object.keys(SCENES) as SceneId[]).filter((place) => id in SCENES[place].spawn.weights || SCENES[place].boss.kind === id);
