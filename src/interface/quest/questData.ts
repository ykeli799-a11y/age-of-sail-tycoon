import {
  buyItem,
  exitBuildingIfNotLodge,
  receiveGold,
  receiveFirstShip,
  assignFirstRoles,
  recruitRocco,
  recruitEnrico,
} from '../../state/actionsPort';
import { asInferredKeysWithValue } from '../../utils';

export const messagePositions = [0, 1, 2] as const;
export type MessagePosition = (typeof messagePositions)[number];

export type Message = VendorMessage | CharacterMessage;

export type VendorMessage = {
  position: Extract<MessagePosition, 0>;
} & MessageCommon;

export type CharacterMessage = {
  characterId: string;
  position: Extract<MessagePosition, 1 | 2>;
} & MessageCommon;

type MessageCommon = {
  body: string;
  action?: () => void;
  completeQuest?: true;
  exitBuilding?: true;
  confirm?: {
    yes: () => void;
    no: () => void;
  };
  fadeBeforeNext?: true;
};

const questData = asInferredKeysWithValue<Message[]>()({
  // 公爵的家：出航前
  houseBeforeQuest: [
    {
      body: '父親，您找我嗎？',
      characterId: '1',
      position: 2,
    },
    {
      body: '啊，$firstName，我正好有些事情想問你。',
      characterId: '19',
      position: 1,
    },
    {
      body: '首先，你的劍術有進步嗎？',
      characterId: '19',
      position: 1,
    },
    {
      body: '有，比以前進步了。不過，如果要和父親交手，我恐怕連五分之一的勝算都沒有。',
      characterId: '1',
      position: 2,
    },
    {
      body: '那麼，你有好好學習航海知識嗎？',
      characterId: '19',
      position: 1,
    },
    {
      body: '我已經完成學校的課程了。不過，我認為沒有實際經驗的知識，實在派不上什麼用場。',
      characterId: '1',
      position: 2,
    },
    {
      body: '我明白了。那麼，你精通地理了嗎？',
      characterId: '19',
      position: 1,
    },
    {
      body: '我從來沒被允許離開里斯本，所以目前只知道書本上教的內容。',
      characterId: '1',
      position: 2,
    },
    {
      body: '$firstName，別小看教科書。別人的經驗與建議，有時候可是非常寶貴的。',
      characterId: '19',
      position: 1,
    },
    {
      body: '是的，父親。',
      characterId: '1',
      position: 2,
    },
    {
      body: '記住這一點，$firstName。最後，你的魯特琴練得怎麼樣了？',
      characterId: '19',
      position: 1,
    },
    {
      body: '那只是我的興趣而已，父親。我還沒有好到能在觀眾面前演奏。',
      characterId: '1',
      position: 2,
    },
    {
      body: '真的嗎？你母親倒是說，你在她朋友之間的評價相當不錯。',
      characterId: '19',
      position: 1,
    },
    {
      body: '您不是在開玩笑吧？',
      characterId: '1',
      position: 2,
    },
    {
      body: '哈哈哈！改天我可得親耳聽你演奏一次。',
      characterId: '19',
      position: 1,
    },
    {
      body: '好了，$firstName，我們來談正事吧……',
      characterId: '19',
      position: 1,
    },
    {
      body: '是，父親？',
      characterId: '1',
      position: 2,
    },
    {
      body: '今天我有一件非常重要的事情要告訴你。',
      characterId: '19',
      position: 1,
    },
    {
      body: '是什麼事呢，父親？',
      characterId: '1',
      position: 2,
    },
    {
      body: '你應該知道，當年我像你這麼大的時候，早已航行於大海之上，與海盜和惡徒交戰了。',
      characterId: '19',
      position: 1,
    },
    {
      body: '那些故事我都聽過了。（又來了！）',
      characterId: '1',
      position: 2,
    },
    {
      body: '直到現在，我仍然禁止你離開這座港口，因為你還年輕，缺乏經驗。',
      characterId: '19',
      position: 1,
    },
    {
      body: '然而，$lastName 家族的男人，不可能永遠待在陸地上。',
      characterId: '19',
      position: 1,
    },
    {
      body: '你已經累積了足夠的知識，現在你需要的是實際經驗。',
      characterId: '19',
      position: 1,
    },
    {
      body: '我要你去尋找冒險，像我當年一樣，過著充滿挑戰的生活。',
      characterId: '19',
      position: 1,
    },
    {
      body: '是！父親！',
      characterId: '1',
      position: 2,
    },
    {
      body: '除此之外，我還有一項重要任務交給你：去尋找亞特蘭提斯的秘密。',
      characterId: '19',
      position: 1,
    },
    {
      body: '亞特蘭提斯的秘密？那是什麼意思？',
      characterId: '1',
      position: 2,
    },
    {
      body: '這件事就得靠你自己去發掘了，孩子！',
      characterId: '19',
      position: 1,
    },
    {
      body: '這是一項艱難的任務，途中可能會遭遇許多困難，但你必須盡快找到答案。',
      characterId: '19',
      position: 1,
    },
    {
      body: '另外，我已經命令鎮上的居民，從今以後要把你當成普通平民看待。你也要做好心理準備。',
      characterId: '19',
      position: 1,
    },
    {
      body: '你的船現在正在建造，很快就要出航了。立刻做好準備吧。祝你好運，孩子，別讓我失望！',
      characterId: '19',
      position: 1,
    },
    {
      body: '羅科！羅科！你在哪裡？！',
      characterId: '19',
      position: 1,
    },
    {
      body: '船長！我在這裡！',
      characterId: '32',
      position: 2,
    },
    {
      body: '我把他的教育交給你負責。教他如何成為一名真正的水手。',
      characterId: '19',
      position: 1,
    },
    {
      body: '遵命，船長……我是說，公爵大人。',
      characterId: '32',
      position: 2,
    },
    {
      body: '別因為他是我的兒子就手下留情。羅科，把他鍛鍊成真正的男子漢。',
      characterId: '19',
      position: 1,
    },
    {
      body: '走吧，小菜鳥！我們去造船廠。',
      characterId: '32',
      position: 2,
    },
    {
      body: '好的，羅科。不過在那之前，我得先向露西亞和卡洛塔道別。',
      characterId: '1',
      position: 2,
      action: () => {
        recruitRocco();
      },
      completeQuest: true,
      exitBuilding: true,
    },
  ],

  // 公爵的家：出航後禁止進入
  houseAfterQuest: [
    {
      body: '真的非常抱歉，但這是公爵大人的明確命令。您不能再進入這棟宅邸了。',
      characterId: '7',
      position: 1,
      exitBuilding: true,
    },
  ],

  // 公爵的家：與母親告別
  houseAfterQuestAndPub: [
    {
      body: '啊，$firstName，我實在不明白，為什麼你父親一定要禁止你回家。',
      characterId: '20',
      position: 1,
    },
    {
      body: '母親，請您別擔心。我答應您，一定會找到亞特蘭提斯的秘密，然後平安回來。',
      characterId: '1',
      position: 2,
    },
    {
      body: '是啊，夫人。$lastName 家族的人，遲早都得出海闖蕩一番。',
      characterId: '32',
      position: 2,
    },
    {
      body: '而且，我覺得船長……我是說公爵大人，似乎和某位貴族之間有些麻煩。',
      characterId: '32',
      position: 2,
    },
    {
      body: '我也這麼認為。他和那位名叫馬丁內斯的貴族，已經爭吵過好幾次了。',
      characterId: '20',
      position: 1,
    },
    {
      body: '問題就在這裡。如果不是馬丁內斯從中作梗，公爵大人就能親自去尋找亞特蘭提斯的秘密，而 $firstName 也就能留在這裡了。',
      characterId: '32',
      position: 2,
    },
    {
      body: '所以他才想找另一位船長來接替自己的位置。',
      characterId: '32',
      position: 2,
    },
    {
      body: '哎呀，親愛的羅科，沒想到你比外表看起來聰明多了。簡直就像能看穿公爵大人的心思一樣！',
      characterId: '20',
      position: 1,
    },
    {
      body: '那是當然！我認識公爵大人的時候，他還只是個小不點呢！',
      characterId: '32',
      position: 2,
    },
    {
      body: '不管原因是好是壞，我都贊成讓這孩子出海，去見識一下外面的世界。',
      characterId: '32',
      position: 2,
    },
    {
      body: '沒有什麼比在海上歷練，更能讓一個年輕人成長了。',
      characterId: '32',
      position: 2,
    },
    {
      body: '既然如此，我就把 $firstName 托付給你了。他是我唯一的兒子，請你一定要好好照顧他。',
      characterId: '20',
      position: 1,
    },
    {
      body: '$firstName，我聽露西亞說，你這趟航行的經費似乎不太充裕。',
      characterId: '20',
      position: 1,
    },
    {
      body: '事情來得太突然，我來不及準備好所有東西，不過請你收下這個。',
      characterId: '20',
      position: 1,
      action: () => {
        buyItem('53', true);
      },
    },
    {
      body: '這是你父親送給我的海藍寶石冠冕。',
      characterId: '20',
      position: 1,
    },
    {
      body: '想辦法把它賣掉，能賣多少就賣多少。但千萬別告訴你父親。',
      characterId: '20',
      position: 1,
    },
    {
      body: '$firstName，我唯一的兒子，一定要小心！願你一路順風，旅途平安。',
      characterId: '20',
      position: 1,
      completeQuest: true,
      exitBuilding: true,
    },
  ],

  // 公爵的家：尚未完成母親的告別事件
  houseAfterQuestAndPub2: [
    {
      body: '真的非常抱歉，但這是公爵大人的明確命令。您不能再進入這棟宅邸了。',
      characterId: '7',
      position: 1,
    },
    {
      body: '我知道。我只是想在啟程之前，先回來向大家道別。',
      characterId: '1',
      position: 2,
    },
    {
      body: '既然如此，$firstName 少爺，請您一定要保重。大海就像一位善變的女士，隨時都可能變臉。',
      characterId: '7',
      position: 1,
      exitBuilding: true,
    },
  ],

  // 酒館：出航前
  pubBeforeQuest: [
    {
      body: '哎呀，$firstName 少爺，今天真是稀客啊！',
      characterId: '98',
      position: 1,
    },
    {
      body: '嘿，$firstName！要不要用你的魯特琴為我演奏一曲？我現在很想唱歌呢！',
      characterId: '99',
      position: 1,
    },
    {
      body: '露西亞！你應該對貴族的兒子有禮貌一點！',
      characterId: '98',
      position: 1,
    },
    {
      body: '沒關係啦，我和露西亞可是從小玩到大的朋友！',
      characterId: '1',
      position: 2,
    },
    {
      body: '對了，$firstName，羅科剛才來這裡找你。他說公爵大人正在找你。',
      characterId: '98',
      position: 1,
    },
    {
      body: '父親找我？那麼，抱歉，我得先告辭了。',
      characterId: '1',
      position: 2,
    },
    {
      body: '啊，$firstName！你這麼快就要走了嗎？！',
      characterId: '99',
      position: 1,
      completeQuest: true,
      exitBuilding: true,
    },
  ],

  // 酒館：出航前的再次對話
  pubBeforeQuest2: [
    {
      body: '$firstName 少爺，我想您現在最好先回家一趟。',
      characterId: '98',
      position: 1,
      exitBuilding: true,
    },
  ],

  // 酒館：接受出航任務後
  pubAfterQuest: [
    {
      body: '$firstName 少爺，究竟發生什麼事了？整座城鎮都鬧哄哄的。',
      characterId: '98',
      position: 1,
    },
    {
      body: '你真的要出海旅行了嗎？',
      characterId: '99',
      position: 1,
    },
    {
      body: '恐怕是的。畢竟這是 $lastName 家族的傳統。',
      characterId: '1',
      position: 2,
    },
    {
      body: '只是，我還不知道該怎麼籌措旅費。',
      characterId: '1',
      position: 2,
    },
    {
      body: '那不如組成一支巡迴樂團吧！我很樂意為你們唱歌！',
      characterId: '99',
      position: 1,
    },
    {
      body: '好了，露西亞，別再胡鬧了。',
      characterId: '98',
      position: 1,
    },
    {
      body: '$firstName 少爺，這裡有一千枚金幣，請您收下。',
      characterId: '98',
      position: 1,
    },
    {
      body: '我原本還以為這間酒館生意不好，沒想到你們竟然存了不少錢啊。',
      characterId: '32',
      position: 1,
    },
    {
      body: '謝謝你。抱歉，我們這間酒館的財力不符合你的標準啊，羅科。',
      characterId: '98',
      position: 1,
    },
    {
      body: '$firstName 少爺，請您務必收下這份禮物。',
      characterId: '98',
      position: 1,
    },
    {
      body: '不，真的很抱歉，我不能收下。我沒有辦法把這筆錢還給你。',
      characterId: '1',
      position: 2,
    },
    {
      body: '別擔心。其實，這件事我本來不應該說出來，但這筆錢真正的來源是你的父親，也就是公爵大人。',
      characterId: '98',
      position: 1,
    },
    {
      body: '他說：「如果 $firstName 來找你，就把這筆錢交給他。」',
      characterId: '98',
      position: 1,
    },
    {
      body: '我的父親……？',
      characterId: '1',
      position: 2,
      action: () => {
        receiveGold(1000);
      },
    },
    {
      body: '這樣雖然不錯，但如果想航行到里斯本以外的地方，我們還需要更多錢才行……',
      characterId: '32',
      position: 1,
    },
    {
      body: '哎呀！我怎麼沒早點想到呢？你的母親一定能幫上忙！',
      characterId: '32',
      position: 1,
    },
    {
      body: '可是要怎麼辦？我甚至連家門都不能進。',
      characterId: '1',
      position: 2,
    },
    {
      body: '別擔心，我可以幫你傳話。',
      characterId: '99',
      position: 2,
    },
    {
      body: '露西亞！',
      characterId: '1',
      position: 2,
      fadeBeforeNext: true,
    },
    {
      body: '我回來了。',
      characterId: '99',
      position: 1,
    },
    {
      body: '怎麼樣，小姑娘？事情辦得如何？',
      characterId: '32',
      position: 1,
    },
    {
      body: '她希望你晚上十點到十二點之間到家裡一趟。',
      characterId: '99',
      position: 1,
    },
    {
      body: '謝謝你的建議，卡洛塔。也謝謝你，露西亞。',
      characterId: '1',
      position: 2,
      completeQuest: true,
      exitBuilding: true,
    },
  ],

  // 酒館：等待晚上探望母親
  pubAfterQuest2: [
    {
      body: '我聽說你母親希望你晚上十點到十二點之間回家一趟。',
      characterId: '99',
      position: 1,
      exitBuilding: true,
    },
  ],

  // 旅館、銀行、公會：出航前隨機對話一
  lodgeBankGuildBeforeQuestRandom1: [
    {
      body: '哎呀，真是稀客啊，$firstName 少爺。您是不是在躲避什麼事情？',
      position: 0,
    },
    {
      body: '您可是 $lastName 家族的人，想必很快就要出遠門了吧？',
      position: 0,
      action: () => {
        exitBuildingIfNotLodge();
      },
    },
  ],

  // 旅館、銀行、公會：出航前隨機對話二
  lodgeBankGuildBeforeQuestRandom2: [
    {
      body: '歡迎光臨，$lastName 少爺。您的父親可是我這裡最重要的客戶之一。',
      position: 0,
    },
    {
      body: '羅科剛才來這裡找過您。',
      position: 0,
      action: () => {
        exitBuildingIfNotLodge();
      },
    },
  ],

  // 旅館、銀行、公會：出航前隨機對話三
  lodgeBankGuildBeforeQuestRandom3: [
    {
      body: '給您一個小建議，$firstName 少爺。如果遇到麻煩，記得隨時來酒館找人幫忙。',
      position: 0,
    },
    {
      body: '酒館老闆卡洛塔，在您父親公爵大人年輕時，可是幫過他不少忙呢。',
      position: 0,
      action: () => {
        exitBuildingIfNotLodge();
      },
    },
  ],

  // 旅館、銀行、公會：出航後隨機對話一
  lodgeBankGuildAfterQuestRandom1: [
    {
      body: '$firstName 少爺，聽說大家從現在開始都要把您當成普通平民看待，是真的嗎？',
      position: 0,
    },
    {
      body: '沒錯。所以就把我當成普通水手看待就好了，好嗎？',
      characterId: '1',
      position: 2,
    },
  ],

  // 旅館、銀行、公會：出航後隨機對話二
  lodgeBankGuildAfterQuestRandom2: [
    {
      body: '$firstName 少爺，我相信您一定能找到亞特蘭提斯的秘密。',
      position: 0,
    },
  ],

  // 旅館、銀行、公會：出航後隨機對話三
  lodgeBankGuildAfterQuestRandom3: [
    {
      body: '$firstName 少爺，聽說您很快就要出發了，對吧？',
      position: 0,
    },
  ],

  // 王宮：出航前
  palaceBeforeQuest: [
    {
      body: '歡迎光臨，$firstName 少爺。$lastName 公爵大人剛才還在這裡找您呢。',
      position: 0,
      exitBuilding: true,
    },
  ],

  // 王宮：出航後
  palaceAfterQuest: [
    {
      body: '$firstName 少爺，公爵大人已經下令，所有人都必須把您當成普通平民看待。因此，很抱歉，從今以後請您不要再進入王宮了。',
      position: 0,
      exitBuilding: true,
    },
  ],

  // 道具店：出航前
  itemShopBeforeQuest: [
    {
      body: '您好，$firstName 少爺。羅科稍早之前才來這裡找過您。',
      position: 0,
      exitBuilding: true,
    },
  ],

  // 道具店：出航後取得佩劍
  itemShopAfterQuest: [
    {
      body: '歡迎光臨，$firstName 少爺。我有一樣東西要交給您。',
      position: 0,
    },
    {
      body: '給我的？',
      characterId: '1',
      position: 2,
    },
    {
      body: '您的管家馬可來過這裡，他交代我，如果您來了，就把這把細劍交給您。',
      position: 0,
    },
    {
      body: '這把劍的費用已經付清了，請您收下。',
      position: 0,
      action: () => {
        buyItem('4', true);
      },
      completeQuest: true,
    },
    {
      body: '出門在外請多加小心。還有，記住，武器如果沒有裝備在身上，就一點用處也沒有。',
      position: 0,
    },
  ],

  // 道具店：取得佩劍後
  itemShopAfterQuest2: [
    {
      body: '出門在外請多加小心。還有，記住，武器如果沒有裝備在身上，就一點用處也沒有。',
      position: 0,
    },
  ],

  // 造船廠：出航前
  shipyardBeforeQuest: [
    {
      body: '聽說有人奉公爵 $lastName 大人的命令，正在建造一艘船！真不知道最後會由誰來使用呢？',
      position: 0,
    },
    {
      body: '大概是羅科吧。',
      characterId: '1',
      position: 2,
    },
    {
      body: '說到羅科，他剛才也來這裡找過您。',
      position: 0,
      exitBuilding: true,
    },
  ],

  // 造船廠：取得第一艘船
  shipyardAfterQuest: [
    {
      body: '喂！我們的船已經完工了嗎？',
      characterId: '32',
      position: 2,
    },
    {
      body: '哎呀，這不是羅科嗎！沒錯，老朋友，船已經全部完工了。',
      position: 0,
    },
    {
      body: '我完全按照里昂公爵的要求建造。這是一艘拉丁帆船，就和他當年第一次出航時使用的船一樣。',
      position: 0,
    },
    {
      body: '這艘船的名字叫做赫密斯二世。她配備了三角帆，就算是沒有航海經驗的人也很容易操控。',
      position: 0,
      action: () => {
        receiveFirstShip();
      },
      completeQuest: true,
      exitBuilding: true,
    },
  ],

  // 教堂：出航前
  churchBeforeQuest: [
    {
      body: '$firstName 少爺，請問公爵 $lastName 家族裡，有沒有人可能出遠門旅行呢？',
      position: 0,
    },
    {
      body: '恐怕沒有。我父親非常忙碌，而我自己也毫無經驗。',
      characterId: '1',
      position: 2,
    },
    {
      body: '我正在尋找一位可靠的人來……算了，沒什麼。',
      position: 0,
    },
    {
      body: '對了，說起來，羅科剛才來這裡找過您。',
      position: 0,
    },
    {
      body: '原來如此。那麼，我想我還是先回家一趟吧。',
      characterId: '1',
      position: 2,
      completeQuest: true,
      exitBuilding: true,
    },
  ],

  // 教堂：出航前再次對話
  churchBeforeQuest2: [
    {
      body: '$firstName 少爺，您現在要回家了嗎？',
      position: 0,
      exitBuilding: true,
    },
  ],

  // 教堂：出航後接受傳教士委託
  churchAfterQuest: [
    {
      body: '$firstName 少爺，很高興您能來。',
      position: 0,
    },
    {
      body: '我聽說您似乎有些心事。發生什麼事了？',
      characterId: '1',
      position: 2,
    },
    {
      body: '其實，我有一件事情想拜託您。',
      position: 0,
    },
    {
      body: '等一下。您是在尋找水手，對吧？',
      characterId: '1',
      position: 2,
    },
    {
      body: '沒錯。而且，$firstName 少爺，我也聽說了有關您的傳聞，尤其是您即將出航的消息。',
      position: 0,
    },
    {
      body: '我和我的同僚長久以來，都對亞特蘭提斯是否存在的謎團深感著迷。我們非常敬佩您這次的探索行動。',
      position: 0,
    },
    {
      body: '除此之外，我還有一件事情想請年輕的少爺幫忙。',
      position: 0,
    },
    {
      body: '恩里科，恩里科修士！請到這裡來。',
      position: 0,
    },
    {
      body: '是的，神父！',
      characterId: '33',
      position: 2,
    },
    {
      body: '這位是恩里科修士，一名方濟各會的傳教士。',
      position: 0,
    },
    {
      body: '$firstName 少爺，我們希望能將基督信仰傳播到東方。',
      position: 0,
    },
    {
      body: '我知道這個請求可能有些強人所難，但我們希望您能帶他前往日本。',
      position: 0,
    },
    {
      body: '您說日本？！我曾聽父親說過，那是遠東一座美麗的島國，馬可波羅也曾經在他的著作中提到過。不過……',
      characterId: '1',
      position: 2,
    },
    {
      body: '我現在根本不可能辦到。我甚至連伊比利半島都還沒離開過呢！',
      characterId: '1',
      position: 2,
    },
    {
      body: '但是，我希望能與當地人交流知識，並向他們傳授我的信仰。',
      characterId: '33',
      position: 2,
    },
    {
      body: '梵蒂岡已經委託我前往那裡傳教。',
      characterId: '33',
      position: 2,
    },
    {
      body: '拜託您了，請帶我前往日本。',
      characterId: '33',
      position: 2,
    },
    {
      body: '既然您如此堅持，我想我也沒有理由拒絕。不過，究竟需要花上多少年才能抵達，我可不敢保證。',
      characterId: '1',
      position: 2,
    },
    {
      body: '船長，你真的確定要答應嗎？我是說，這種承諾可不是開玩笑的……',
      characterId: '32',
      position: 2,
    },
    {
      body: '日本確實非常遙遠，但只要一天一天努力，一步一步前進，總有一天一定能抵達。',
      characterId: '1',
      position: 2,
    },
    {
      body: '嗯，說得也有道理。',
      characterId: '32',
      position: 2,
      completeQuest: true,
      action: () => {
        recruitEnrico();
      },
    },
  ],

  // 接受、捐贈、拒絕的選項尚未實作
  churchAfterEnrico: [
    {
      body: '啊，$firstName 少爺。非常感謝您願意帶恩里科修士同行。',
      position: 0,
    },
    {
      body: '我設法替您籌集了一些金幣，請您妥善使用。',
      position: 0,
      action: () => {
        receiveGold(1000);
      },
    },
    {
      body: '非常感謝您。我一定會好好運用這筆錢。',
      characterId: '1',
      position: 2,
      completeQuest: true,
    },
  ],

  // 恩里科已收到資助後
  churchAfterEnricoAfterGift: [
    {
      body: '啊，$firstName 少爺。非常感謝您願意帶恩里科修士同行。',
      position: 0,
    },
  ],

  // 港口：出航前
  harborBeforeQuest: [
    {
      body: '$firstName 少爺，如果您遇到任何麻煩，就到酒館去找人幫忙吧。',
      position: 0,
    },
    {
      body: '酒館老闆卡洛塔，在公爵大人年輕時，可是幫過他不少忙呢。',
      position: 0,
      exitBuilding: true,
    },
  ],

  // 港口：取得船隻前
  harborBeforeShip: [
    {
      body: '沒有船，我們可沒辦法出海啊！走吧，我們去造船廠。',
      characterId: '32',
      position: 1,
      exitBuilding: true,
    },
  ],

  // 港口：尋找恩里科前
  harborBeforeEnrico: [
    {
      body: '嘿，$firstName 少爺！里斯本教堂的費利佩神父正在找您。',
      position: 0,
    },
    {
      body: '嗯，不知道他找我有什麼事。',
      characterId: '1',
      position: 2,
      exitBuilding: true,
    },
  ],

  // 港口：招募恩里科後
  harborAfterEnrico: [
    {
      body: '如果我們不想辦法弄到一些金幣，恐怕就要成為鯨魚的晚餐了。為什麼不去酒館找卡洛塔幫忙呢？',
      characterId: '32',
      position: 1,
    },
  ],

  // 港口：招募恩里科後再次提醒
  harborAfterEnrico2: [
    {
      body: '夥計，我們的金幣快要見底了。你應該去酒館找卡洛塔幫忙。她以前也幫過年輕時的公爵大人。',
      characterId: '32',
      position: 1,
    },
  ],

  // 港口：拜訪母親前
  harborAfterEnricoBeforeMother: [
    {
      body: '船長，您不覺得我們還需要再多準備一些錢嗎？',
      characterId: '32',
      position: 1,
    },
  ],

  // 港口：正式開始航海與貿易
  harborFinal: [
    {
      body: '那麼，我們接下來有什麼計畫？',
      characterId: '32',
      position: 1,
    },
    {
      body: '嗯，我本來想說，就從一個港口航行到另一個港口吧。',
      characterId: '1',
      position: 2,
    },
    {
      body: '哈哈！這可不是什麼高明的計畫。',
      characterId: '32',
      position: 1,
    },
    {
      body: '為什麼？',
      characterId: '1',
      position: 2,
    },
    {
      body: '因為金幣啊！要讓這樣一艘船持續航行，可得花上大把金幣。',
      characterId: '32',
      position: 1,
    },
    {
      body: '海水雖然不用錢，但你可不知道，養活整艘船的船員究竟要花多少錢。',
      characterId: '32',
      position: 1,
    },
    {
      body: '你的意思是，現在這些錢還不夠嗎？',
      characterId: '1',
      position: 2,
    },
    {
      body: '嗯，這些錢大概能讓我們撐上一個月。但光是靠這些錢，可沒辦法讓我們繼續航行下去！',
      characterId: '32',
      position: 1,
    },
    {
      body: '不過，你的方向倒是沒錯。從一個港口航行到另一個港口，確實是個不錯的開始，因為……',
      characterId: '32',
      position: 1,
    },
    {
      body: '啊！你的意思是，我們可以一邊航行，一邊進行貿易賺取利潤，對吧？',
      characterId: '33',
      position: 1,
    },
    {
      body: '哈哈！總算有個會動腦筋的傢伙了！',
      characterId: '32',
      position: 1,
    },
    {
      body: '可是，就算我們決定做生意，我也不知道該在哪裡買什麼，又該把貨物賣到哪裡。',
      characterId: '1',
      position: 2,
    },
    {
      body: '舉例來說，我們應該購買各個港口特有的商品。像是里斯本的岩鹽。',
      characterId: '33',
      position: 1,
    },
    {
      body: '嗯……',
      characterId: '1',
      position: 2,
    },
    {
      body: '雖然我是一名傳教士，但我對經濟學非常感興趣。研究市場行情一直是我的嗜好。',
      characterId: '33',
      position: 1,
    },
    {
      body: '如果我們在這裡以四十枚金幣買進岩鹽，到了塞維亞，應該至少能以六十枚金幣賣出。',
      characterId: '33',
      position: 1,
    },
    {
      body: '船長，恩里科修士似乎很擅長計算。何不讓他擔任我們船上的會計呢？',
      characterId: '32',
      position: 1,
      confirm: {
        yes: () => {
          assignFirstRoles();

          questData.harborFinal.push(
            {
              body: '這主意不錯。歡迎加入我們的船隊，恩里科修士。',
              characterId: '1',
              position: 2,
            },
            {
              body: '還有，羅科，我希望你擔任我們的大副。',
              characterId: '1',
              position: 2,
            },
            {
              body: '嗯，我對自己讀過的那些港口價格，確實有一些了解。',
              characterId: '33',
              position: 1,
            },
            {
              body: '只要查看我們的貨物紀錄，我應該就能判斷出，每種商品在哪個港口能賣到最高價格。',
              characterId: '33',
              position: 1,
              completeQuest: true,
            },
          );
        },
        no: () => {
          questData.harborFinal.push(
            {
              body: '不行，要求恩里科修士做這種工作，似乎不太妥當。',
              characterId: '1',
              position: 2,
            },
            {
              body: '其實，我一點也不介意！我很樂意幫忙！',
              characterId: '33',
              position: 1,
            },
            {
              body: '既然如此，等我們開始貿易時，也許我會再請你幫忙。',
              characterId: '1',
              position: 2,
              completeQuest: true,
            },
          );
        },
      },
    },
  ],

  // 市場：出航前
  marketBeforeQuest: [
    {
      body: '歡迎光臨，$lastName 少爺。能見到我最重要的客戶，也就是公爵大人的兒子，真是我的榮幸。',
      position: 0,
    },
    {
      body: '羅科剛才才來這裡找過您。',
      position: 0,
    },
    {
      body: '順帶一提，我們這裡的岩鹽，拿到地中海一帶可以賣出相當不錯的價格。',
      position: 0,
    },
    {
      body: '另外，從這裡到塞維亞的貿易航線也很有利可圖，尤其是他們出產的瓷器。',
      position: 0,
      exitBuilding: true,
    },
  ],

  // 市場：取得船隻前
  marketAfterQuestBeforeShip: [
    {
      body: '$firstName 少爺，真是抱歉，您目前還沒有船隻，無法存放任何貨物。',
      position: 0,
    },
    {
      body: '等您取得船隻之後再來吧。感謝您的光臨，期待很快能與您做生意！',
      position: 0,
      exitBuilding: true,
    },
  ],

  // 卡洛塔的日常招呼
  pubCarlottaGreeting: [
    {
      body: '你好啊，$firstName。要不要來點蘭姆酒？',
      characterId: '98',
      position: 2,
    },
  ],
});

export type QuestId = keyof typeof questData;

export default questData;
