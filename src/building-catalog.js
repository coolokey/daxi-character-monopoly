/** Original miniatures; dimensions include roof ornaments and the entrance porch. */
const theme=(id,name,category,description,color,width,depth,height=5.8)=>({id,name,category,description,color,footprint:{width,depth,height}});
export const BUILDING_THEMES=[
 theme('grade7','彩虹迎新屋','classroom','七年級固定主題：圓弧屋頂、五色彩虹與迎新雲朵。','#f6b854',4.2,3.6,5.6),
 theme('grade8','森林合作工坊','classroom','八年級固定主題：交錯木梁、綠色斜頂、合作齒輪。','#6aa66d',4.2,3.6,5.6),
 theme('grade9','星空勇氣塔','classroom','九年級固定主題：雙塔、藍金尖頂與勇氣星章。','#6885c7',4.2,3.6,6.2),
 theme('academic','知識領航所','office','教務處：翻開書頁的屋頂與筆形領航塔。','#67a8ce',4.8,4.1,5.9),
 theme('student-affairs','友善守護站','office','學務處：盾形屋頂、雙側門廊與友善心章。','#ef9c79',4.8,4.1,5.9),
 theme('general','校園修繕局','office','總務處：工坊山牆、工具牆與雙煙囪。','#bba47b',4.8,4.1,5.7),
 theme('principal','星光領航廳','office','校長室：中央圓頂、前柱廊與星光徽章。','#c69a63',4.8,4.4,6.2),
 theme('personnel','人才交流屋','office','人事室：雙人形門牌、對稱小窗與文件匣屋頂。','#b49ed3',3.8,3.6,5.1),
 theme('accounting','金幣規劃所','office','會計室：算盤式窗框、硬幣屋頂與規劃帳本。','#ddb957',3.8,3.6,5.2),
 theme('counseling','暖心傾聽屋','office','輔導與諮商空間：柔和雙弧屋頂、愛心和安靜門廊。','#d795ad',5.1,4.5,5.4),
 theme('health','安心健康站','service','健康中心：白色圓角醫護屋、醫護十字和圓頂。','#88c8bb',5.1,4.5,5.5),
 theme('shop','歡樂合作舖','service','合作社：條紋遮雨棚、展示窗與購物袋。','#eea777',4.8,4.2,5.1),
 theme('music','旋律樂章館','special','音樂教室：鋼琴鍵門廊、流線琴蓋屋頂與實體音符。','#bc8ac7',5.5,4.5,6.0),
 theme('art','彩繪創作坊','special','美術教室：傾斜畫架門面、調色盤屋頂與彩色畫筆。','#e68b7d',5.5,4.5,6.1),
 theme('library','大書本圖書館','special','圖書室：雙翼書頁屋頂、中央書脊塔與閱讀長窗。','#9c83bd',7.5,6.0,6.8),
 theme('computer','像素電腦館','special','電腦教室：大型螢幕屋頂、鍵盤門廊與像素天線。','#6ba8c5',6.0,5.0,6.1),
 theme('laboratory','好奇實驗館','special','理化／生物實驗室：圓頂、試管、燒瓶和防護護目鏡牌。','#76b7be',6.5,5.5,6.6),
 theme('woodwork','木藝傳承坊','special','木藝教室：外露木梁、雙坡屋頂、鉋刀工作臺。','#b2885e',5.8,4.8,5.9),
 theme('cooking','香氣餐飲屋','special','餐飲教室：大廚師帽屋頂、料理鍋與通風煙囪。','#efbd7e',6.5,5.5,6.6),
 theme('technology','機械創客館','special','生科與科技空間：錯層工坊、齒輪、機械臂和太陽能板。','#83a7aa',6.3,5.2,6.4),
 theme('meeting','圓桌交流廳','office','會議與研習空間：六角中央廳、雙側議事翼與圓桌。','#8caac1',6.0,5.0,5.9),
 theme('office','夥伴辦公屋','office','導師與專任辦公室：側向文件塔、連續長窗及前廊。','#9da9c6',4.4,4.0,5.3),
 theme('community','校友連心館','office','家長、志工、校友與教師會：相連雙屋、交握圓環與會客陽臺。','#9dbb92',5.2,4.5,5.7),
 theme('storage','整齊器材庫','service','器材與檔案空間：拱形倉庫頂、收納箱、整齊層架。','#abac8b',4.8,4.4,5.2),
 theme('inclusive','共融星芽屋','special','特教／資源班：無障礙斜坡、寬門、雙葉屋頂與星芽。','#91bdad',5.1,4.5,5.6),
 theme('kindergarten','童趣積木園','special','幼兒園：不等高積木屋、彩球、圓窗與低矮寬門。','#efb275',6.5,5.5,5.9),
 theme('gym','陽光體育館','sports','活動中心：大型拱頂、觀眾席翼、籃框與屋頂球章。','#d79d79',9.0,7.0,7.6),
 theme('sports','活力訓練館','sports','教練／訓練／樂活空間：運動看臺、計分板、球形屋頂。','#83b7be',6.0,5.0,6.0),
 theme('recycling','森林再生所','service','回收室：葉片雙坡頂、分色收納桶與循環三角牌。','#86aa6a',4.8,4.4,5.5),
 theme('media','光影視聽館','special','視聽／表藝教室：舞臺口、劇院帷幕與聚光燈。','#9f8fc4',6.0,5.0,6.3),
 theme('language','語言交流塔','special','語言／本土語教室：對話泡泡、書卷與多窗交流塔。','#dca27c',5.2,4.4,5.9),
 theme('boardgame','巧思桌遊館','special','桌遊／社團／生涯發展：棋盤門廊、立體骰子與交錯屋頂。','#b1a66c',5.5,4.5,5.9),
 theme('history','時光校史館','special','校史室：紀念門廊、時鐘與階梯紀念塔。','#c4aa7d',5.5,4.8,6.1),
 theme('infrastructure','安全設備站','service','消防／資訊機房：百葉設備屋、通風管與安全警示燈。','#8faaa8',4.2,4.0,5.4),
];
const THEME_MAP=Object.fromEntries(BUILDING_THEMES.map(t=>[t.id,t]));

/** Class identity outranks its physical building; special support classes are protected first. */
export function classifyRoom(room={}){
 const name=String(room.name||room.label||''),id=String(room.id||''),cat=String(room.cat||'');
 if(/特教|資源班/.test(name))return /辦公/.test(name)?'office':'inclusive';
 if(/幼兒園/.test(name))return 'kindergarten';
 const grade=name.match(/^\s*([789])\d{2}(?:\s|教室|體育班|質數|$)/)?.[1]||cat.match(/^grade([789])$/)?.[1];
 if(grade)return `grade${grade}`;
 if(/教務處/.test(name)||id==='academic')return 'academic';
 if(/學務處/.test(name)||id==='student-affairs')return 'student-affairs';
 if(/總務處/.test(name)||id==='general')return 'general';
 if(/校長室/.test(name)||id==='principal')return 'principal';
 if(/人事室/.test(name)||id==='personnel-accounting')return 'personnel';
 if(/會計室/.test(name)||id==='accounting')return 'accounting';
 if(/輔導|諮商/.test(name))return 'counseling';
 if(/健康中心/.test(name))return 'health';
 if(/合作社/.test(name))return 'shop';
 if(/回收/.test(name))return 'recycling';
 if(/消防機房|資訊機房/.test(name))return 'infrastructure';
 if(/圖書/.test(name))return 'library';
 if(/音樂/.test(name))return 'music';
 if(/美術/.test(name))return 'art';
 if(/電腦/.test(name))return 'computer';
 if(/理化|生物|實驗/.test(name))return 'laboratory';
 if(/木藝|木工/.test(name))return 'woodwork';
 if(/餐飲|料理/.test(name))return 'cooking';
 if(/科技|生科|自造/.test(name))return 'technology';
 if(/體育館|大禮堂|活動中心/.test(name))return 'gym';
 if(/教練|輕艇|訓練|樂活/.test(name))return 'sports';
 if(/器材|檔案|教學設備|教材製作|油印/.test(name))return 'storage';
 if(/校史/.test(name))return 'history';
 if(/視聽|表藝/.test(name))return 'media';
 if(/語言|本土語/.test(name))return 'language';
 if(/桌遊|社團|生涯/.test(name))return 'boardgame';
 if(/家長會|志工|校友|教師會/.test(name))return 'community';
 if(/會議|會客|研習/.test(name))return 'meeting';
 return 'office';
}


export function getBuildingTheme(room){return THEME_MAP[classifyRoom(room)];}
