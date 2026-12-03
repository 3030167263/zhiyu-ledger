/** Local concepts for the paid object, not vendor names or utterance templates. */
const scenes:Record<string,[RegExp,RegExp]>={
 rent:[/租住|租金|月租|房租|住房|房费|租房/,/租金|房租|房费|月租|短租|合租|整租|租房|房东/],
 utilities:[/水电|生活缴费|公共事业|物业/,/水电|电费|电表|电卡|水费|物业|宽带|供暖|取暖费|燃气|天然气|自来水/],
 food:[/餐饮|伙食|膳食|三餐|饭钱|工作餐/,/吃面|餐|饭|面馆|面条|拉面|牛肉面|拌面|炒面|包子|小笼包|灌饼|粥|豆浆|油条|饺|馄饨|云吞|米粉|炒粉|肠粉|食堂|食材|烧烤|烤鱼|火锅|麻辣烫|汉堡|寿司|披萨|便当|外卖|吃饭|咖啡|奶茶/],
 commute:[/交通|出行|通勤|差旅/,/地铁|公交|高铁|动车|火车|车票|船票|轮渡|班车|大巴|巴士|机票|航班|机场|骑行|单车|共享电动|车费|路费|代驾|停车|打车|打的|出租车|网约车|过路|通行费/],
 daily:[/日用|生活用品|家庭用品|日杂/,/纸巾|抽纸|手纸|卫生纸|厨房纸|毛巾|浴巾|牙膏|牙刷|牙线|洗衣|清洁剂|洗洁|拖把|抹布|扫帚|垃圾袋|收纳|沐浴|香皂|肥皂|洗发|洗手液|百货/],
 clothes:[/衣|穿搭|服饰|鞋帽/,/衣|裤|裙|鞋|靴|衫|袜|帽子|羽绒服|运动服|冲锋衣|西装|袖口|围巾|外套|皮带|背心/],
 snacks:[/零食|饮料|点心/,/薯片|爆米花|饼干|曲奇|巧克力|果冻|软糖|糖果|坚果|饮料|矿泉水|可乐|果汁|汽水|酸梅|零食|水果|苏打水/],
 entertainment:[/娱乐|玩乐|文娱|游玩|运动健身/,/台球|台费|桌游|密室|剧本杀|脱口秀|门票|包厢|唱歌|KTV|游乐|游戏|攀岩|保龄球|街机|话剧|电影|音乐剧|音乐节|音乐会|演唱会|演出|观光|入场票|电玩|球馆|美术馆|水族馆/],
 medical:[/医疗|就医|看病|医药/,/医院|诊所|门诊|药店|药房|药费|买药|感冒药|止咳药|退烧药|挂号|看病|体检|牙医|补牙|洗牙|输液|打针|处方药|验血|抽血|核磁|心电图|创可贴|眼科/],
 study:[/学习|教育|备考|进修/,/学费|课程|教材|考研|考证|考试|辅导|练习册|培训|网课|词典|字典|自习|备考|题库|真题|学习/],
 work:[/工作|办公|物料/,/办公|打印|复印|印刷|名片|会议|合同|公司文件|工位|订书|装订|工作用|工作材料/],
 gift:[/礼物|人情|送礼/,/礼物|送给|送花|随礼|礼金|份子钱|压岁钱|生日送|婚礼|生日礼/],
 other:[/其他|杂项|杂费/,/其他|杂项|杂费/]
};
export function paidObject(text:string) {
 // Drop a completed background activity only if a subsequent purchase is stated.
 // A venue or finished activity is not necessarily what the money bought.
 const after=text.replace(/(?:打完|看完|玩完|喝完|吃完|做完|结束|下班|下课).{0,22}?(?=去|后|再|顺便|买了|吃了|吃[面饭]|叫(?:车|网约车|出租车)|打车)/,'');
 return after.replace(/(?:电影院|影城|剧院|球馆|车站|机场|医院|超市)(?:里|内|门口)?(?:顺便)?(?=买|购买)/,'');

}
export function sceneScores(text:string,id:string,name:string):number {
 let score=0;
 for(const [key,[label,examples]] of Object.entries(scenes)){
   if(id!=='expense-'+key&&!label.test(name))continue;
   for(const match of text.matchAll(new RegExp(examples,'g')))score=Math.max(score,match[0].length);
 }
 return score;
}

export function sceneFamilyIds(id:string,name:string):string[] {
 return Object.entries(scenes).filter(([key,[label]])=>id==='expense-'+key||label.test(name)).map(([key])=>'expense-'+key);
}
