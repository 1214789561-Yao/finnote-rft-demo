import React, { useMemo, useState } from "react";

const DOMAIN_OPTIONS = [
  { key: "company", title: "公司", desc: "招股书、公告、财报、核心产品、品牌增长" },
  { key: "industry", title: "行业/赛道", desc: "行业趋势、市场空间、竞争格局、产业政策" },
  { key: "macro", title: "宏观/市场", desc: "利率、汇率、通胀、黄金、ETF、股市波动" },
];

const EXAMPLES = {
  company: `公司是一家以临床价值为导向的创新型生物医药企业，聚焦肿瘤、自身免疫性疾病、代谢性疾病等重大疾病领域，依托自主构建的新药发现平台、抗肿瘤耐药联合治疗平台、差异化临床设计和开发平台三大核心技术体系，致力于研发具有全球自主知识产权的全球首创药物（First-in-Class）及针对未满足临床需求的创新药物。公司已建立包括12款候选药物在内的丰富管线，其中1款1类创新药BEBT-908已获批上市，7款产品处于临床试验阶段，4款产品处于临床前研究阶段。`,
  industry: `功能饮料行业增长主要来自即时消费场景扩张、价格带下沉和渠道覆盖提升。相比传统高价能量饮料，新品牌通过更低单价、更大容量和高频线下陈列进入司机、蓝领、外卖员、学生和加班人群。行业竞争重点从单一广告曝光，逐渐转向渠道效率、复购习惯和品牌心智的持续积累。`,
  macro: `美联储表示，将继续关注通胀、就业和金融环境变化，并根据后续数据决定政策路径。市场普遍关注降息节奏是否会推迟，以及美元利率变化对汇率、黄金、港股和风险资产的影响。`,
};

const riskyWords = ["稳赚", "必涨", "闭眼入", "无脑买", "保证收益", "翻倍", "买入", "卖出", "强烈推荐"];

function splitSentences(text) {
  return text
    .replace(/\s+/g, " ")
    .replace(/([。！？；;])\s*/g, "$1| ")
    .split("|")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 80);
}

function uniq(arr) {
  return [...new Set(arr.filter(Boolean))];
}

function extractNumbers(text) {
  const matches = text.match(/\d+(?:\.\d+)?\s*(?:%|亿元|亿美元|万亿元|万元|万|亿|款|个|项|年|月|日|期|倍|人次|ml|mL|元|美元)/g) || [];
  return uniq(matches).slice(0, 8);
}

function extractProducts(text) {
  const english = text.match(/[A-Z]{2,}[A-Z0-9-]*\d*[A-Z0-9-]*/g) || [];
  const chineseDrug = text.match(/[\u4e00-\u9fa5A-Za-z0-9-]{2,18}(?:注射液|片剂|胶囊|饮料|特饮|单抗|多抗|疫苗|抗体新药|新药)/g) || [];
  // 「破伤风针」「新替妥」 这种引号包裹的产品名(优先级最高,口语好记)
  const quoted = text.match(/[「『""]([\u4e00-\u9fa5A-Za-z0-9®®-]{2,20})[」』""]/g) || [];
  const quotedClean = quoted.map(q => q.replace(/[「『""」』""]/g, ""));
  // 含品牌符号 ® 的(也是口语名)
  const branded = text.match(/[\u4e00-\u9fa5A-Za-z0-9-]{2,15}®/g) || [];

  // 过滤掉以动词/介词开头的明显非产品
  const filterBad = arr => arr.filter(p => !/^(公司|靠|通过|为了|致力|发展|推动|打造|实现|聚焦|针对|依托|矢志|主要|继续|本次|进一步|为中国|在全球|结果)/.test(p));

  // 优先级:引号短名 > 品牌® > 英文代号 > 中文药物长名
  const ordered = [
    ...filterBad(quotedClean),
    ...filterBad(branded),
    ...filterBad(english),
    ...filterBad(chineseDrug),
  ];
  return uniq(ordered).slice(0, 8);
}

function extractCompany(text) {
  // 跳过明显的"动词起始"前缀
  const m = text.match(/([\u4e00-\u9fa5A-Za-z0-9]{2,18})(?:股份有限公司|有限公司|集团|药业|医药|生物科技|科技公司|公司)/g);
  if (m) {
    for (const candidate of m) {
      const clean = candidate.replace(/股份有限公司|有限公司|集团|药业|医药|生物科技|科技公司|公司/g, "");
      // 跳过以动词开头的(致力于、聚焦于、依托等)
      if (/^(致力|聚焦|依托|发展|建立|实现|打造|推动|针对|主要)/.test(clean)) continue;
      if (clean.length < 2 || clean.length > 16) continue;
      return clean;
    }
  }
  if (/泰诺麦博|泰诺脉搏/.test(text)) return "泰诺麦博";
  if (/东鹏/.test(text)) return "东鹏特饮";
  return "这家公司";
}

function detectDomain(text, selected) {
  if (selected !== "auto") return selected;
  if (/利率|汇率|通胀|降息|央行|美联储|黄金|ETF|港股|A股|股市|美元|人民币/.test(text)) return "macro";
  if (/行业|赛道|市场规模|竞争格局|产业链|政策|渗透率|需求|供给|渠道/.test(text) && !/公司|招股书|财报/.test(text)) return "industry";
  return "company";
}

function sentenceScore(sentence, domain) {
  let score = 0;
  if (/\d/.test(sentence)) score += 5;
  if (/公司|品牌|产品|管线|收入|利润|毛利|财报|招股|上市|获批|临床|NDA|BD|营销|渠道|定价/.test(sentence)) score += domain === "company" ? 5 : 2;
  if (/行业|市场|规模|竞争|需求|供给|产业|政策|渗透|技术|趋势/.test(sentence)) score += domain === "industry" ? 5 : 2;
  if (/利率|汇率|通胀|央行|美联储|黄金|ETF|港股|A股|政策路径|降息/.test(sentence)) score += domain === "macro" ? 5 : 2;
  if (/首先|其次|此外|其中|预计|目前|截至|已|将|通过|主要|核心|定位/.test(sentence)) score += 2;
  if (sentence.length > 18 && sentence.length < 140) score += 2;
  if (sentence.length > 220) score -= 4;
  return score;
}

function pickKeySentences(text, domain) {
  const sentences = splitSentences(text);
  const scored = sentences
    .map((s, i) => ({ s, i, score: sentenceScore(s, domain) }))
    .sort((a, b) => b.score - a.score || a.i - b.i);
  const picked = [];
  for (const item of scored) {
    const clean = item.s.replace(/^▍|^[①②③④⑤⑥⑦]\s*/g, "").trim();
    if (clean.length < 8) continue;
    if (picked.some((p) => p.includes(clean.slice(0, 16)) || clean.includes(p.slice(0, 16)))) continue;
    picked.push(clean);
    if (picked.length >= 5) break;
  }
  if (picked.length < 3) {
    for (const s of sentences) {
      if (s.length > 5 && !picked.includes(s)) picked.push(s);
      if (picked.length >= 3) break;
    }
  }
  return picked;
}

function compressSentence(s, max = 78) {
  let t = s
    .replace(/^▍/g, "")
    .replace(/^[①②③④⑤⑥⑦⑧⑨]\s*/g, "")
    .replace(/公司是一家/g, "这家公司是")
    .replace(/致力于/g, "主要做")
    .replace(/聚焦/g, "聚焦")
    .replace(/依托/g, "靠")
    .replace(/自主构建/g, "自己搭建")
    .replace(/候选药物/g, "管线")
    .replace(/临床试验阶段/g, "临床阶段")
    .replace(/临床前研究阶段/g, "临床前")
    .replace(/具有全球自主知识产权的/g, "有自主知识产权的")
    .replace(/针对未满足临床需求的/g, "针对未被满足需求的")
    .replace(/实现快速转型/g, "结构在变化")
    .replace(/市场规模/g, "市场")
    .replace(/正式获得/g, "获得")
    .replace(/进一步推动/g, "继续推动")
    .replace(/通过/g, "靠")
    .replace(/以及/g, "和")
    .replace(/\s+/g, " ")
    .trim();
  if (t.length > max) t = t.slice(0, max - 1).replace(/[，、；：][^，、；：]*$/, "") + "…";
  return t;
}

function topicFrom({ text, domain, company, products, shortMode }) {
  const clean = text.trim();
  if (shortMode) return clean || "这个话题";
  if (products[0]) return products[0];
  if (company && company !== "这家公司") return company;
  if (domain === "industry") {
    const m = clean.match(/[\u4e00-\u9fa5A-Za-z0-9]{2,16}(?:行业|赛道|市场)/);
    return m ? m[0] : "这条赛道";
  }
  if (domain === "macro") return "这段宏观消息";
  return "这家公司";
}

function titleFromText(text, domain, company, products, shortMode) {
  const topic = topicFrom({ text, domain, company, products, shortMode });
  const product = products[0];
  const c = company && company !== "这家公司" ? company : "";

  if (domain === "company") {
    if (product && c) {
      return [
        `${c}这家药企太牛了吧!竟然搞出了${product} ✨`,
        `${c}又有新动作了 —— ${product}`,
        `${product}是什么?${c}做的`,
      ];
    }
    if (c) {
      return [
        `${c}这家公司,值得好好看一眼`,
        `${c}最近在做什么?替你看完了`,
        `朋友问${c}怎么样,我说看 3 件事`,
      ];
    }
    if (product) {
      return [
        `${product}是什么?替你拆完了`,
        `刚看到${product},挺有意思的`,
        `${product}背后这家公司,先看 3 件事`,
      ];
    }
    return [
      `这家公司有点东西,看完跟你说`,
      `又一家公司出新动作,3 件事先看`,
      `这种公司公告,普通人怎么看`,
    ];
  }
  if (domain === "industry") {
    return [
      `${topic}最近为什么这么火?`,
      `${topic}这条赛道,普通人先看这 3 个变化`,
      `别只看热度,${topic}背后真正变的是什么`,
    ];
  }
  return [
    `${topic}出来了,跟你工资有啥关系?`,
    `这条宏观新闻,我替你翻译过来了`,
    `${topic}之后,普通人该怎么办?`,
  ];
}

function buildCards({ text, domain, keySentences, numbers, products, company, shortMode }) {
  const topic = topicFrom({ text, domain, company, products, shortMode });
  const nums = numbers.slice(0, 4).join(" / ");
  const c = company && company !== "这家公司" ? company : "";
  const mainProduct = products[0];

  if (shortMode) {
    if (domain === "industry") {
      return [
        { tag: "封面", title: `${topic}最近为什么这么火?`, body: `先别看热度,看 3 个变化:需求、供给、竞争。` },
        { tag: "内页 1", title: "需求侧 💡", body: `用户为什么现在需要它?是价格、场景还是生活方式变了。` },
        { tag: "内页 2", title: "供给侧 🚚", body: `新品牌、新渠道、新技术 —— 这些才是真信号。` },
        { tag: "内页 3", title: "竞争侧 ⚔️", body: `不是谁声音大,是谁能把成本、复购跑顺。` },
        { tag: "结尾", title: "一句话 📝", body: `${topic}看的是变化有没有持续,不是热度。` },
      ];
    }
    if (domain === "macro") {
      return [
        { tag: "封面", title: `${topic},跟普通人有啥关系?`, body: `宏观消息不要看新闻里那句话,看影响链条。` },
        { tag: "内页 1", title: "它说的是什么 💡", body: `是宽松还是收紧?语气有没有变?` },
        { tag: "内页 2", title: "影响哪条线 🔗", body: `利率影响融资,汇率影响出海,通胀影响消费。` },
        { tag: "内页 3", title: "后面看什么 👀", body: `等下轮数据出来再判断,不要被单条新闻带跑。` },
        { tag: "结尾", title: "一句话 📝", body: `${topic}放在数据和后续政策里看,才准。` },
      ];
    }
    return [
      { tag: "封面", title: c ? `${c}这家公司,值得看一眼` : `这种公司公告,先看 3 件事`, body: `公司是谁、靠什么撑着、走到哪一步。` },
      { tag: "内页 1", title: "它是谁 💡", body: `一句话讲清楚公司定位,不要堆术语。` },
      { tag: "内页 2", title: "靠什么撑着 💊", body: `产品、管线、门店、渠道 —— 真支撑点在哪。` },
      { tag: "内页 3", title: "走到哪一步 📍", body: `上市没?获批没?有真实收入吗?` },
      { tag: "结尾", title: "一句话 📝", body: `公司信息拆成「定位 + 业务 + 进展」,比堆术语清楚。` },
    ];
  }

  const c1 = keySentences[0] ? xhsCompress(keySentences[0], 75) : "";
  const c2 = keySentences[1] ? xhsCompress(keySentences[1], 75) : "";
  const c3 = keySentences[2] ? xhsCompress(keySentences[2], 75) : "";
  const c4 = keySentences[3] ? xhsCompress(keySentences[3], 75) : "";
  const productLine = products.slice(0, 3).join(" / ");

  if (domain === "company") {
    return [
      {
        tag: "封面",
        title: c && mainProduct ? `${c}这家公司又有新动作了 ✨` : c ? `${c}这家公司,看完跟你说 👀` : mainProduct ? `${mainProduct},是什么?` : `这家公司有点东西`,
        body: mainProduct ? `核心是 ${mainProduct}。3 件事拆给你看 ↓` : `先看公司是谁、靠什么撑着、走到哪一步 ↓`
      },
      { tag: "内页 1", title: "在做什么 💡", body: c1 || (c ? `${c} 在做什么,这是判断公司的第一步。` : "先看公司主营业务是什么。") },
      { tag: "内页 2", title: productLine ? `产品/管线 💊` : "靠什么撑着 💊", body: productLine ? `${productLine}` : (c2 || "看产品、看管线、看核心业务。") },
      { tag: "内页 3", title: nums ? "关键数字 🔢" : "走到哪一步 📍", body: nums ? `${nums}` : (c3 || "看进展节点:上市?获批?有收入吗?") },
      { tag: "结尾", title: "一句话 📝", body: c4 || c3 || "这种公司信息,关键是把定位、产品、进展讲清楚。" },
    ];
  }

  if (domain === "industry") {
    return [
      { tag: "封面", title: `${topic}最近为什么这么火 🔥`, body: `先别看热度,看 3 个真变化 ↓` },
      { tag: "内页 1", title: "需求侧 💡", body: c1 || "需求是不是真在变?" },
      { tag: "内页 2", title: "供给/渠道侧 🚚", body: c2 || "供给端有没有新品牌、新渠道、新技术。" },
      { tag: "内页 3", title: nums ? "关键数字 🔢" : "竞争侧 ⚔️", body: nums ? `原文里的数字:${nums}` : (c3 || "竞争看效率,不看声量。") },
      { tag: "结尾", title: "一句话 📝", body: c4 || c3 || `${topic} 看变化有没有持续,而不是看热度。` },
    ];
  }

  // macro
  return [
    { tag: "封面", title: `${topic},跟你工资有啥关系?`, body: `先别看新闻原文,看影响链条 ↓` },
    { tag: "内页 1", title: "原文重点 💡", body: c1 || "先抓住政策的核心表述。" },
    { tag: "内页 2", title: "影响哪条线 🔗", body: c2 || "看它影响利率、汇率、还是资产价格。" },
    { tag: "内页 3", title: nums ? "关键数字 🔢" : "后面看什么 👀", body: nums ? `${nums}` : (c3 || "看接下来 1-2 期数据怎么走。") },
    { tag: "结尾", title: "一句话 📝", body: c4 || c3 || "宏观/市场内容不写预测,写「可能影响什么」。" },
  ];
}

// 把抽取的关键句进一步小红书化:删套话 + 短句 + 口语化
function xhsCompress(s, max = 70) {
  let t = s
    .replace(/^▍/g, "")
    .replace(/^[①②③④⑤⑥⑦⑧⑨]\s*/g, "")
    .replace(/公司是一家/g, "这家公司是")
    .replace(/致力于/g, "主要做")
    .replace(/聚焦/g, "做")
    .replace(/依托/g, "靠")
    .replace(/自主构建/g, "自己搭的")
    .replace(/具有全球自主知识产权的/g, "有自主知识产权的")
    .replace(/针对未满足临床需求的/g, "针对没解决的临床需求")
    .replace(/候选药物/g, "管线")
    .replace(/临床试验阶段/g, "临床阶段")
    .replace(/临床前研究阶段/g, "临床前")
    .replace(/全球首创/g, "全球首创")
    .replace(/重大疾病领域/g, "重大疾病")
    .replace(/正式获得/g, "拿到")
    .replace(/进一步推动/g, "继续推动")
    .replace(/予以/g, "给")
    .replace(/通过/g, "靠")
    .replace(/以及/g, "和")
    .replace(/同时/g, "")
    .replace(/此外/g, "")
    .replace(/旨在/g, "为了")
    .replace(/为契机/g, "")
    .replace(/构筑.*?基石/g, "")
    .replace(/回馈.*?投资人/g, "")
    .replace(/惠及民生/g, "")
    .replace(/矢志/g, "想")
    .replace(/打造/g, "做")
    .replace(/纵深拓展/g, "继续做深")
    .replace(/革新替代/g, "替代和创新")
    .replace(/亮丽名片/g, "")
    .replace(/鲜亮的?名片/g, "")
    .replace(/递上.*?名片/g, "拿出新成绩")
    .replace(/\s+/g, " ")
    .trim();
  // 去除空 / 残尾
  t = t.replace(/[，、；：][^，、；：]{0,3}$/g, "").replace(/[，、；：]$/g, "");
  if (t.length > max) t = t.slice(0, max - 1) + "…";
  return t;
}

function buildPost({ text, domain, keySentences, numbers, products, company, shortMode }) {
  const topic = topicFrom({ text, domain, company, products, shortMode });
  const nums = numbers.slice(0, 4);
  const c = company && company !== "这家公司" ? company : "";
  const productList = products.slice(0, 5);
  const mainProduct = productList[0];
  const otherProducts = productList.slice(1, 4);

  // SHORT MODE
  if (shortMode) {
    if (domain === "company") {
      return `${topic}这家公司,我替你看完了 👀\n\n💡 公司是谁?\n先用一句话讲清楚定位 —— 是做药的、做消费的还是做硬件的。\n\n💡 靠什么撑着?\n看产品、管线、门店、渠道 —— 真正的支撑点在哪。\n\n💡 走到哪一步了?\n上市没?获批没?有真实收入了吗?\n\n这 3 件事讲清楚,比堆术语强。\n\n仅作信息整理,不构成投资建议。\n\n# 公司分析 # 投资笔记 # 翻译成人话`;
    }
    if (domain === "industry") {
      return `${topic}最近又被讨论起来 🔥\n\n但说实话,看一条赛道不能只看「火不火」。\n\n💡 需求在变吗?\n是用户行为变了,还是只是被广告烘起来的?\n\n💡 供给在变吗?\n新品牌、新渠道、新技术 —— 这些才是真信号。\n\n💡 竞争在变吗?\n不是谁声音大,是谁能把成本、复购跑顺。\n\n看赛道,看的是变化有没有持续,不是热度。\n\n仅作行业观察,不构成投资建议。\n\n# 行业观察 # 投资认知`;
    }
    return `${topic}出来了,跟我们有啥关系? 💭\n\n宏观消息不要只看新闻里那句话。\n\n💡 它说的是宽松还是收紧?\n💡 影响利率、汇率、还是资产价格?\n💡 接下来要看哪几个数据?\n\n3 个问题问下来,大部分噪音就过滤掉了。\n\n别被政策原文吓到,普通人看影响就行。\n\n仅作信息整理,不构成投资建议。\n\n# 宏观经济 # 翻译成人话 # 普通人理财`;
  }

  // 真模式:用抽取的句子 + 数字 + 产品名重组
  const c1 = keySentences[0] ? xhsCompress(keySentences[0], 90) : "";
  const c2 = keySentences[1] ? xhsCompress(keySentences[1], 90) : "";
  const c3 = keySentences[2] ? xhsCompress(keySentences[2], 90) : "";
  const c4 = keySentences[3] ? xhsCompress(keySentences[3], 90) : "";

  if (domain === "company") {
    const lines = [];
    // 钩子句 —— 真正的小红书博主语气
    if (c && mainProduct) {
      lines.push(`${c}这家公司太牛了吧 ✨`);
      lines.push(`竟然搞出了 ${mainProduct} 💉`);
    } else if (c) {
      lines.push(`${c}这家公司,我替你看完了 👀`);
    } else if (mainProduct) {
      lines.push(`刚刷到 ${mainProduct},挺有意思的 ✨`);
    } else {
      lines.push(`刚看到一段公司资料,替你拆开看 👀`);
    }
    lines.push("");

    // 主体 —— 来自原文的具体句子
    if (c1) {
      lines.push(`💡 在做什么`);
      lines.push(c1);
      lines.push("");
    }
    if (otherProducts.length > 0) {
      lines.push(`💊 主要产品/管线`);
      lines.push(`${productList.join(" / ")}`);
      lines.push("");
    }
    if (c2) {
      lines.push(`📍 现在走到哪一步`);
      lines.push(c2);
      lines.push("");
    }
    if (nums.length > 0) {
      lines.push(`🔢 关键数字`);
      lines.push(nums.join(" / "));
      lines.push("");
    }
    if (c3) {
      lines.push(`👀 还有一点值得注意`);
      lines.push(c3);
      lines.push("");
    }

    // 结尾
    lines.push(`---`);
    lines.push(`仅作公司信息整理,不构成投资建议,具体以公开披露为准。`);
    lines.push("");
    const tagBits = [];
    if (c) tagBits.push(`# ${c}`);
    if (mainProduct) tagBits.push(`# ${mainProduct}`);
    tagBits.push("# 公司分析", "# 投资笔记", "# 翻译成人话");
    lines.push(tagBits.join(" "));
    return lines.join("\n");
  }

  if (domain === "industry") {
    const lines = [];
    lines.push(`${topic}这条赛道,最近又被翻出来讨论 🔥`);
    lines.push(`先别看热度,看的是「变化」有没有真在发生。`);
    lines.push("");
    if (c1) {
      lines.push(`💡 需求侧`);
      lines.push(c1);
      lines.push("");
    }
    if (c2) {
      lines.push(`🚚 供给/渠道侧`);
      lines.push(c2);
      lines.push("");
    }
    if (nums.length > 0) {
      lines.push(`🔢 几个关键数字`);
      lines.push(nums.join(" / "));
      lines.push("");
    }
    if (c3) {
      lines.push(`⚔️ 竞争看什么`);
      lines.push(c3);
      lines.push("");
    }
    if (c4) {
      lines.push(`📝 一个值得多想一步的点`);
      lines.push(c4);
      lines.push("");
    }
    lines.push(`---`);
    lines.push(`仅作行业观察,不构成投资建议。`);
    lines.push("");
    lines.push(`# ${topic} # 行业观察 # 投资认知 # 翻译成人话`);
    return lines.join("\n");
  }

  // macro
  const lines = [];
  lines.push(`${topic}的消息出来了 📅`);
  lines.push(`新闻读起来正式,但跟普通人有啥关系?替你拆开看。`);
  lines.push("");
  if (c1) {
    lines.push(`💡 它在说什么`);
    lines.push(c1);
    lines.push("");
  }
  if (c2) {
    lines.push(`🔗 影响哪条线`);
    lines.push(c2);
    lines.push("");
  }
  if (nums.length > 0) {
    lines.push(`🔢 关键数字`);
    lines.push(nums.join(" / "));
    lines.push("");
  }
  if (c3) {
    lines.push(`📍 还有一点`);
    lines.push(c3);
    lines.push("");
  }
  lines.push(`👀 普通人能做什么`);
  lines.push(`- 别被原文措辞绕晕,看影响链条`);
  lines.push(`- 等下一轮数据出来再判断节奏`);
  lines.push(`- 不要单条新闻就调整大仓位`);
  lines.push("");
  lines.push(`---`);
  lines.push(`仅作信息整理,不构成投资建议。`);
  lines.push("");
  lines.push(`# 宏观经济 # 翻译成人话 # 普通人理财`);
  return lines.join("\n");
}

// 财经术语字典:term 可以是 string 或 RegExp,xhs 是面向小红书读者的人话解释
// domain 数组表示这个词在哪些 domain 下解释最贴(空数组 = 通用)
const FIN_GLOSSARY = [
  // ===== 创新药 / 医药 =====
  { term: "管线", xhs: "公司在研发的药物清单(还没上市卖的产品),数量多 ≠ 都有商业化希望", domain: ["company", "industry"] },
  { term: "候选药物", xhs: "正在研究但还没上市的药,本质上是「管线」", domain: ["company"] },
  { term: "BD 授权", xhs: "把自己的药卖给别的公司开发,先付首付 + 后期里程碑分钱", domain: ["company", "industry"] },
  { term: /\bBD\b/, xhs: "Business Development,商务合作 / 授权交易", domain: ["company"] },
  { term: "里程碑付款", xhs: "对方分阶段付钱,做到一个研发节点付一笔", domain: ["company"] },
  { term: "首付款", xhs: "BD 交易里立刻给的钱,占比越高说明对方越看好", domain: ["company"] },
  { term: "临床前", xhs: "还没进人体试验的阶段,成药率只有 5-10%", domain: ["company"] },
  { term: /(关键性\s*)?II\s*期(临床)?/, xhs: "决定能不能上市卖药的关键测试阶段", domain: ["company"] },
  { term: /III\s*期(临床)?/, xhs: "最大规模的临床试验,通过就能申请上市", domain: ["company"] },
  { term: "readout", xhs: "临床数据「读出」—— 试验结果出来了,直接决定股价大涨大跌", domain: ["company"] },
  { term: "First-in-Class", xhs: "全球第一个走这个路线的药 / 靶点,前景大但风险也大" },
  { term: "1类创新药", xhs: "全球都没上市过的全新药(分类最高的创新药)", domain: ["company"] },
  { term: "适应症", xhs: "这个药能治的具体病" },
  { term: "靶点", xhs: "药物在身体里要作用的目标(蛋白 / 受体等)", domain: ["company"] },
  { term: "管线丰富", xhs: "在研产品多。但要看进度,光多没用", domain: ["company"] },
  { term: /\bADC\b/, xhs: "抗体偶联药物 —— 让抗体精准把毒素带到癌细胞" },
  { term: "单抗", xhs: "单克隆抗体药物,针对一个靶点做的「精准武器」" },
  { term: "皮试", xhs: "打针前先小剂量测试有没有过敏" },
  { term: "国家药监局", xhs: "审批新药能不能上市卖的部门(NMPA)" },
  { term: "获批上市", xhs: "拿到药监局批文,可以正式卖了" },
  { term: "在研", xhs: "还在研发中,没拿到批文" },
  { term: "商业化", xhs: "药能真正卖给医院 / 患者,产生收入" },
  { term: "未满足临床需求", xhs: "现在的药解决不了 / 解决不好的病" },
  { term: "联合治疗", xhs: "多个药一起用,提高疗效或克服耐药" },
  { term: "耐药", xhs: "药用一段时间后,癌细胞 / 病菌不再被杀死" },

  // ===== 财报 / 公司经营 =====
  { term: "同店销售", xhs: "老店今年比去年卖得多少(衡量经营质量,不是开店速度)", domain: ["company", "industry"] },
  { term: "同店增长", xhs: "同店销售的同比变化,看真实经营质量" },
  { term: "客单价", xhs: "平均一个客人花多少钱" },
  { term: "单店模型", xhs: "一家店是不是赚钱的基本盘:收入 - (房租 + 人力 + 货)" },
  { term: "毛利率", xhs: "卖出价减去成本,剩下多少 ÷ 卖出价。看产品本身赚不赚钱" },
  { term: "净利率", xhs: "扣完所有成本和税之后真正赚到的钱占比" },
  { term: "营业收入", xhs: "公司一段时间内卖东西/服务收到的总钱" },
  { term: /\b营收\b/, xhs: "营业收入,公司一段时间内卖东西/服务收到的总钱" },
  { term: "同比", xhs: "跟去年同一时期比" },
  { term: "环比", xhs: "跟上一期比(上月 / 上季度)" },
  { term: /\bEBITDA\b/, xhs: "息税折旧摊销前利润 —— 主营业务的「裸赚钱能力」" },
  { term: "经营性现金流", xhs: "靠主营业务实打实赚到手的钱(不算融资和投资)" },
  { term: "现金流 runway", xhs: "现金 ÷ 单季度净支出 = 还能烧几个季度", domain: ["company"] },
  { term: /\brunway\b/i, xhs: "公司账上的钱还能撑多久(月或季度数)" },
  { term: "加盟店", xhs: "别人出钱开但挂这个品牌的店" },
  { term: "直营店", xhs: "总部直接管的店" },
  { term: "下沉市场", xhs: "三线及以下城市,客单价天然更低" },
  { term: "门店净增", xhs: "新开店数 - 关店数,看真实扩张速度" },

  // ===== 估值 / IPO =====
  { term: "估值锚", xhs: "判断一个东西值多少钱的参考标准(常用同类公司)" },
  { term: "可比公司估值", xhs: "看同类公司值多少钱,给自己定参考价", domain: ["company"] },
  { term: "估值假设下修", xhs: "市场之前想得太乐观,现在要重新打折" },
  { term: /\bIPO\b/, xhs: "公司第一次公开发行股票上市" },
  { term: "招股书", xhs: "公司 IPO 前必须公开的「身份证」,核心看业务 + 财务 + 风险三章" },
  { term: "发行上市", xhs: "公司上市卖股票" },
  { term: "市值", xhs: "公司在股市里被定的总价 = 股价 × 总股数" },
  { term: "破发", xhs: "新股上市第一天股价就跌破发行价" },
  { term: /\bDCF\b/, xhs: "现金流折现估值法 —— 预测未来现金流再「打折」到现在" },
  { term: /\bP\s*\/\s*E\b|\bPE\b/, xhs: "市盈率,股价 ÷ 每股盈利,看股价相对利润贵不贵" },

  // ===== 宏观 / 央行 =====
  { term: "美联储", xhs: "美国的「央行」,决定美元利率,直接影响全球资产" },
  { term: /\bFOMC\b/, xhs: "美联储的议息会议(每年 8 次,决定美元利率)" },
  { term: "议息", xhs: "央行开会决定要不要调整利率" },
  { term: "降息", xhs: "央行下调基准利率,钱变便宜,一般利好资产价格" },
  { term: "加息", xhs: "央行上调基准利率,钱变贵,一般压制资产价格" },
  { term: "降准", xhs: "央行降低银行存款准备金率,放更多钱进市场" },
  { term: "基点", xhs: "0.01%(一个百分点的百分之一)。25 bp = 0.25%" },
  { term: /\bbp\b|\bbps\b/i, xhs: "基点,0.01%。25 bp = 0.25%" },
  { term: "联邦基金利率", xhs: "美元的「基准价」,美联储调控的核心利率" },
  { term: /\bLPR\b/, xhs: "贷款市场报价利率,跟你房贷直接挂钩" },
  { term: /\bMLF\b/, xhs: "中期借贷便利,央行向银行借钱的工具" },
  { term: "缩表", xhs: "央行把之前放出去的钱收回来(跟降息反方向)" },
  { term: /\bQT\b/, xhs: "Quantitative Tightening 缩表" },
  { term: /\bQE\b/, xhs: "Quantitative Easing 量化宽松,印钱买资产放水" },
  { term: "data-dependent", xhs: "「看数据再说」—— 央行不承诺路径" },
  { term: "通胀", xhs: "物价整体上涨" },
  { term: /\bCPI\b/, xhs: "居民消费价格指数,衡量通胀的核心数据" },
  { term: /\bPCE\b/, xhs: "个人消费支出价格指数,美联储更看的通胀指标" },
  { term: /\bPMI\b/, xhs: "采购经理指数,看制造业景气度" },
  { term: "鲍威尔", xhs: "美联储主席 Jerome Powell" },
  { term: "中间价", xhs: "央行公布的当天人民币兑美元参考价" },
  { term: "美元指数", xhs: "美元在国际上的综合「贵贱」指数" },
  { term: "中美利差", xhs: "中国国债和美国国债利率的差" },
  { term: "双向波动", xhs: "既可能升值也可能贬值,不是只朝一个方向走" },
  { term: "防止单边预期", xhs: "央行明确说「别赌方向」" },

  // ===== 行业 / 赛道 =====
  { term: "渗透率", xhs: "这类产品在目标用户里覆盖了百分之多少" },
  { term: "市占率", xhs: "在整个市场里占多大份额" },
  { term: "市场规模", xhs: "这个赛道现在总盘子有多大" },
  { term: "竞争格局", xhs: "这个赛道有几家主要玩家,各自占多少" },
  { term: "国产替代", xhs: "用国内厂商的产品替换原本进口的" },
  { term: /\bHBM\b/, xhs: "高带宽内存,AI 芯片专用的「快内存」(全球就 3 家会做)" },
  { term: /\bCoWoS\b/, xhs: "台积电的先进封装技术,把芯片和 HBM 焊在一起" },
  { term: "先进制程", xhs: "5nm / 3nm 这种最尖端的芯片工艺,全球只有台积电 + 三星能做" },
  { term: /\bASIC\b/, xhs: "专门定制的 AI 芯片(谷歌 TPU / 亚马逊 Trainium 都是)" },
  { term: "差异化", xhs: "跟同行不一样的地方 —— 但要看「有没有客户愿意为这个差异买单」" },
  { term: "产业链", xhs: "做一个产品需要的所有上下游环节" },
  { term: "出海", xhs: "把业务扩展到海外市场" },

  // ===== 资产 / 投资 =====
  { term: /\bETF\b/, xhs: "交易所交易基金,一篮子股票打包,流动性好价差小" },
  { term: /\bREITs?\b/, xhs: "不动产投资信托基金,买房地产收租金分给你" },
  { term: "可转债", xhs: "可以转换成股票的债券,进可攻退可守" },
  { term: "对冲", xhs: "用反向操作减少风险敞口" },
  { term: "做空", xhs: "押注价格下跌,跌了你赚" },
  { term: "避险", xhs: "担心其他资产下跌,转去买黄金 / 国债保值" },
  { term: "技术超买", xhs: "短期涨太多,价格图形上显示可能要回调" },
  { term: "央行购金", xhs: "各国央行买黄金作为外汇储备(目的是去美元化,跟散户买金逻辑不一样)" },
  { term: /\bCOMEX\b/, xhs: "美国主要的黄金期货交易市场" },
  { term: "盎司", xhs: "黄金的国际计量单位,1 盎司 ≈ 31.1 克" },
  { term: "港股", xhs: "在香港交易所上市的股票" },
  { term: "A 股", xhs: "在沪深交易所上市的人民币股票" },

  // ===== 通用财经表达 =====
  { term: "致力于", xhs: "想做 / 主要做(招股书套话,可以删)" },
  { term: "聚焦", xhs: "主要做 / 专做(经常出现的招股书用词)" },
  { term: "依托", xhs: "靠 / 基于" },
  { term: "自主研发", xhs: "自己做出来的,不是买的或授权来的" },
  { term: "First-in-Class", xhs: "全球第一个走这个路线的药 / 靶点" },
  { term: "本次发行", xhs: "本次 IPO" },
];

// 把字典里的术语应用到原文上,选出真正出现在原文里的,并按 domain 加权排序
function buildTranslations({ products, numbers, domain, rawText }) {
  if (!rawText) rawText = "";
  const seen = new Set();
  const matched = [];

  for (const entry of FIN_GLOSSARY) {
    let displayTerm = null;
    if (entry.term instanceof RegExp) {
      const m = rawText.match(entry.term);
      if (m) displayTerm = m[0];
    } else if (typeof entry.term === "string") {
      if (rawText.includes(entry.term)) displayTerm = entry.term;
    }
    if (!displayTerm) continue;
    const norm = displayTerm.toLowerCase();
    if (seen.has(norm)) continue;
    seen.add(norm);

    // domain 加权:本 domain 命中 = 高,其他 domain = 低,通用 = 中
    let weight = 1;
    if (!entry.domain || entry.domain.length === 0) weight = 2;
    else if (entry.domain.includes(domain)) weight = 3;
    else weight = 1;

    matched.push({ term: displayTerm, xhs: entry.xhs, weight });
  }

  // 按权重 + 出现位置排序
  matched.sort((a, b) => b.weight - a.weight);

  // 取前 8 个
  const top = matched.slice(0, 8).map(m => [m.term, m.xhs]);

  // 如果识别到产品名但产品名没匹配到字典,作为补充行(不再放 placeholder 文案)
  const additional = [];
  if (top.length < 5) {
    for (const p of products.slice(0, 3)) {
      if (top.some(t => t[0] === p)) continue;
      // 给产品名一个合理的上下文化解释,根据 domain
      const hint = domain === "company"
        ? "公司的具体产品 / 管线代号,发布时建议简单说明它治什么病或解决什么问题"
        : "原文里的具体名词,发布时建议加一句背景介绍";
      additional.push([p, hint]);
      if (top.length + additional.length >= 7) break;
    }
  }

  // 注意:不再把纯数字放进翻译表(因为不是术语)
  return [...top, ...additional];
}

function complianceScore(text) {
  // 起评 95 而不是 100,因为「完美合规」本身就不真实
  let score = 95;
  const flags = [];
  const checks = [];

  // 1. 买卖建议 / 收益承诺类(重扣)
  let hasRisky = false;
  riskyWords.forEach((w) => {
    if (text.includes(w)) {
      hasRisky = true;
      score -= 15;
      flags.push(`检测到风险词:${w}`);
    }
  });
  checks.push({
    label: "买卖建议 / 收益承诺",
    pass: !hasRisky,
    note: hasRisky ? "检测到「买入 / 稳赚 / 必涨」类表达" : "未检测到具体买卖建议或收益承诺",
  });

  // 2. 来源 / 时间点(温和扣)
  const hasSource = /来源|公告|招股|财报|披露|截至|数据来源|根据.{0,8}(公告|披露|公布|发布)|\d{4}\s*年/.test(text);
  if (!hasSource && text.length > 40) {
    score -= 8;
    flags.push("建议保留数据来源或时间点");
  }
  checks.push({
    label: "数据来源 / 时间点",
    pass: hasSource || text.length <= 40,
    note: hasSource ? "已包含来源或时间点" : "建议保留数据来源或时间点(招股书 / 公告 / 截至日期)",
  });

  // 3. 宣传性表达(温和扣)
  const promoCount = ["首创","领先","广阔","巨大","快速增长","卓越","顶尖","一流","革新","重塑","赋能","打造"].filter(w => text.includes(w)).length;
  const hasPromo = promoCount >= 2;
  if (hasPromo) {
    score -= 6;
    flags.push("宣传性表达偏强,建议弱化");
  }
  checks.push({
    label: "宣传性表达",
    pass: !hasPromo,
    note: hasPromo
      ? `检测到「${["首创","领先","广阔","巨大","快速增长","卓越","顶尖","一流","革新"].filter(w => text.includes(w)).slice(0,3).join("/")}」等宣传性表达,建议改成更平实的描述`
      : "宣传性表达适度",
  });

  // 4. 数字提醒(不扣分,只是温和提醒)
  const hasNumber = /\d+(\.\d+)?\s*(%|亿|万|元|美元|款|个|项|倍)/.test(text);
  checks.push({
    label: "具体数字",
    pass: true,
    note: hasNumber ? "文中含具体数字,发布时记得保留来源" : "未检测到具体数字",
  });

  // 5. 绝对化表达(轻扣)
  const hasAbsolute = /(必然|肯定|一定|确定上涨|不会下跌|永远)/.test(text);
  if (hasAbsolute) {
    score -= 4;
    flags.push("检测到绝对化表达,建议加「可能 / 通常 / 预计」");
  }
  checks.push({
    label: "绝对化表达",
    pass: !hasAbsolute,
    note: hasAbsolute ? "建议把「必然/一定」换成「可能 / 通常 / 预计」" : "未检测到「必然 / 一定 / 永远」类表达",
  });

  // 控制底:55-98 范围,不给 100
  const finalScore = Math.max(55, Math.min(98, score));

  // 生成 summary 摘要
  let summary;
  if (hasRisky) {
    summary = "检测到风险词,建议改写后再发";
  } else if (!hasSource && text.length > 40 && hasPromo) {
    summary = "未检测到买卖建议,但建议补充来源 + 弱化宣传性表达";
  } else if (!hasSource && text.length > 40) {
    summary = "未检测到买卖建议,但建议保留来源和时间点";
  } else if (hasPromo) {
    summary = "未检测到买卖建议,但宣传性表达偏强,建议弱化";
  } else if (hasAbsolute) {
    summary = "未检测到买卖建议,但绝对化表达建议改成「可能 / 预计」";
  } else {
    summary = "基础安全,建议发布前再核对数据来源";
  }

  return {
    score: finalScore,
    flags: flags.length ? flags : ["未检测到明显高风险表达"],
    checks,
    summary,
  };
}

function analyse(text, selectedDomain) {
  const clean = text.trim();
  const shortMode = clean.length > 0 && clean.length < 18;
  const domain = detectDomain(clean, selectedDomain);
  const keySentences = shortMode ? [] : pickKeySentences(clean, domain);
  const numbers = extractNumbers(clean);
  const products = extractProducts(clean);
  const company = extractCompany(clean);
  const titles = titleFromText(clean || "这段原文", domain, company, products, shortMode);
  const cards = buildCards({ text: clean || "这段原文", domain, keySentences, numbers, products, company, shortMode });
  const post = buildPost({ text: clean || "这段原文", domain, keySentences, numbers, products, company, shortMode });
  const translations = buildTranslations({ products, numbers, domain, rawText: clean });
  const compliance = complianceScore(clean);
  const desc = shortMode
    ? "输入较短,当前按「话题拆解模式」处理。若要生成完整正文和图文卡片,建议粘贴一段公告、财报、招股书或新闻原文。"
    : `抽取 ${keySentences.length} 条关键句,保留 ${numbers.length} 个数字/线索。`;
  return { domain, shortMode, keySentences, numbers, products, company, titles, cards, post, translations, compliance, desc };
}

function App() {
  const [domain, setDomain] = useState("auto");
  const [text, setText] = useState(EXAMPLES.company);
  const [tab, setTab] = useState("cards");
  const result = useMemo(() => analyse(text, domain), [text, domain]);

  const domainName = result.domain === "company" ? "公司" : result.domain === "industry" ? "行业/赛道" : "宏观/市场";

  return (
    <div className="page">
      <style>{css}</style>
      <header className="hero">
        <div className="logo">F</div>
        <div>
          <h1>FinNote <span>财经原文 → 小红书内容化转译器</span></h1>
          <p>粘贴招股书、公告、财报、行业材料或宏观新闻,FinNote 会优先抽取原文中的句子、数字、产品名和关键词,压缩成更像小红书的标题、图文卡片、正文、翻译、评论预判和合规提醒。</p>
        </div>
      </header>

      <section className="panel inputPanel">
        <div className="label">// 选择文域</div>
        <div className="domains">
        {DOMAIN_OPTIONS.map((d) => (
  <button
    key={d.key}
    onClick={() => {
      setDomain(d.key);
      setText(EXAMPLES[d.key]);
      setTab("cards");
    }}
    className={domain === d.key ? "domain active" : "domain"}
  >
    <b>{d.title}</b><span>{d.desc}</span>
  </button>
))}
        </div>
        <div className="quick">
          <button onClick={() => { setDomain("company"); setText(EXAMPLES.company); }}>公司示例</button>
          <button onClick={() => { setDomain("industry"); setText(EXAMPLES.industry); }}>行业示例</button>
          <button onClick={() => { setDomain("macro"); setText(EXAMPLES.macro); }}>宏观示例</button>
          <button onClick={() => setText("")}>清空</button>
        </div>
        <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="粘贴招股书、公告、财报、行业材料或宏观新闻；也可以只输入一个话题，但短输入只会给结构，不会假装生成完整原文解读。" />
        <p className="hint">当前不是联网搜索，也不是万能生成；它会尽量使用你原文里的真实句子和数字，做压缩、重组和口语化。</p>
      </section>

      <section className="status">
        <span className="pill">{domainName}</span>
        <span className="pill">{result.shortMode ? "短话题模式" : "抽取压缩模式"}</span>
        <span className="pill">合规 {result.compliance.score}/100</span>
        <p><b>原文识别：</b>{result.desc}</p>
        <div className="chips">
          {result.products.map((p) => <em key={p}>{p}</em>)}
          {result.numbers.map((n) => <em key={n}>{n}</em>)}
        </div>
      </section>

      <nav className="tabs">
        {[['cards','图文卡片'],['post','正文'],['translate','翻译'],['comment','评论预判'],['next','下一篇选题'],['safe','合规']].map(([k,v]) => (
          <button key={k} onClick={() => setTab(k)} className={tab===k?'on':''}>{v}</button>
        ))}
      </nav>

      <main className="output">
        {tab === 'cards' && <Cards result={result} />}
        {tab === 'post' && <Post result={result} />}
        {tab === 'translate' && <Translate rows={result.translations} />}
        {tab === 'comment' && <Comments domain={result.domain} shortMode={result.shortMode} />}
        {tab === 'next' && <Next result={result} />}
        {tab === 'safe' && <Safe result={result} />}
      </main>
      <footer>FinNote · static prototype · extraction + compression + tone rewrite · no API</footer>
    </div>
  );
}

function Cards({ result }) {
  return <div>
    <div className="yellow"><b>标题备选</b>{result.titles.map((t,i)=><p key={t}><span>v{i+1}</span>{t}</p>)}</div>
    <div className="cardList">{result.cards.map((c,i)=><article key={i} className={i===0?'xcard cover':'xcard'}><small>{c.tag}</small><h3>{c.title}</h3><p>{c.body}</p></article>)}</div>
  </div>;
}

function Post({ result }) {
  return <div className="postBox"><button onClick={() => navigator.clipboard?.writeText(result.post)}>复制正文</button><h3>{result.titles[0]}</h3><pre>{result.post}</pre></div>;
}

function Translate({ rows }) {
  return <div className="table">{rows.map(([a,b],i)=><div className="tr" key={i}><b>{a}</b><span>{b}</span></div>)}</div>;
}

function Comments({ domain, shortMode }) {
  const rows = shortMode ? [
    ["这个话题能不能直接写？", "可以写，但最好先补来源/数据/案例，不然容易空。"],
    ["没有数据怎么办？", "先做概念解释可以，但不要下结论。"],
    ["适合发小红书吗？", "适合做速读，但要讲清楚和普通人有什么关系。"],
  ] : domain === 'company' ? [
    ["这家公司能买吗？", "这篇只做信息整理，不给买卖建议，具体看公告和个人判断。"],
    ["已获批是不是就稳了？", "获批只是一个节点，后续还要看销售、支付和竞争。"],
    ["管线多是不是好？", "数量是一方面，阶段和核心产品更关键。"],
  ] : domain === 'industry' ? [
    ["这个赛道是不是风口？", "可以关注，但最好看需求、供给和竞争是否一起变化。"],
    ["普通人要不要参与？", "这里不做投资建议，只解释行业信息。"],
    ["怎么判断真假趋势？", "看有没有数据、政策、渠道或公司动作支撑。"],
  ] : [
    ["这会影响我的钱吗？", "要看它影响的是利率、汇率、资产价格还是消费预期。"],
    ["是不是马上要涨/跌？", "宏观信息不能直接推出短期涨跌。"],
    ["后面看什么？", "继续看官方表态和后续数据。"],
  ];
  return <div className="table">{rows.map(([q,a])=><div className="tr" key={q}><b>{q}</b><span>{a}</span></div>)}</div>;
}

function Next({ result }) {
  const base = result.shortMode ? [
    `${result.cards[0].title}：补数据版`,
    `${result.cards[0].title}：案例版`,
    `${result.cards[0].title}：普通人影响版`,
    `${result.cards[0].title}：误区版`,
    `${result.cards[0].title}：一图看懂版`,
    `${result.cards[0].title}：评论区答疑版`,
  ] : [
    `这段原文里最值得单独拆的 3 个词`,
    `把${result.products[0] || '这个关键词'}翻译成人话`,
    `原文里的数字到底说明什么`,
    `这件事对普通人可能有什么影响`,
    `不要误读：这段话不能推出什么`,
    `评论区问得最多的问题一次说清`,
  ];
  return <ol className="list">{base.map((x)=><li key={x}>{x}</li>)}</ol>;
}

function Safe({ result }) {
  const score = result.compliance.score;
  const lvl = score >= 85 ? "良好" : score >= 70 ? "可改进" : "有风险";
  const color = score >= 85 ? "#16a34a" : score >= 70 ? "#d97706" : "#dc2626";
  return (
    <div className="safe">
      <div style={{display:"flex",alignItems:"baseline",gap:14,flexWrap:"wrap",marginBottom:14}}>
        <h3 style={{margin:0,fontSize:24}}>合规健康度</h3>
        <span style={{fontFamily:"monospace",fontSize:32,fontWeight:700,color:color}}>{score}<span style={{fontSize:14}}>/100</span></span>
        <span style={{fontFamily:"monospace",fontSize:12,padding:"4px 10px",background:color,color:"#fff",borderRadius:5,letterSpacing:.5}}>{lvl}</span>
      </div>
      <p style={{fontSize:16,color:color,fontWeight:500,marginBottom:18,lineHeight:1.65}}>{result.compliance.summary}</p>
      <div style={{display:"grid",gap:10}}>
        {result.compliance.checks.map((c, i) => (
          <div key={i} style={{display:"flex",alignItems:"flex-start",gap:10,background:"#f8fafc",border:"1px solid #e5e7eb",borderRadius:12,padding:"12px 14px"}}>
            <span style={{
              display:"inline-flex",alignItems:"center",justifyContent:"center",
              width:22,height:22,borderRadius:"50%",
              background: c.pass ? "#16a34a" : "#dc2626",
              color:"#fff",fontFamily:"monospace",fontSize:12,fontWeight:600,flexShrink:0
            }}>{c.pass ? "✓" : "!"}</span>
            <div>
              <p style={{fontSize:15,fontWeight:600,margin:0,marginBottom:4}}>{c.label}</p>
              <p style={{fontSize:14,color: c.pass ? "#16a34a" : "#dc2626",margin:0,lineHeight:1.55}}>{c.note}</p>
            </div>
          </div>
        ))}
      </div>
      <p className="hint" style={{marginTop:18}}>建议保留:数据来源、时间点、风险提示;避免确定性预测和具体买卖建议。</p>
    </div>
  );
}

const css = `
*{box-sizing:border-box}body{margin:0;background:#f6f7f8;color:#111827;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",Arial,sans-serif}.page{max-width:1180px;margin:0 auto;padding:54px 28px}.hero{display:flex;gap:18px;align-items:flex-start;margin-bottom:34px}.logo{width:50px;height:50px;background:#111;border-radius:13px;color:white;display:grid;place-items:center;font-weight:900}.hero h1{font-size:42px;margin:0}.hero h1 span{font-size:20px;color:#9aa0a6}.hero p{font-size:19px;line-height:1.8;color:#4b5563;margin:16px 0 0}.panel,.status,.output{background:white;border:1px solid #e5e7eb;border-radius:24px;padding:28px;box-shadow:0 18px 45px rgba(15,23,42,.06)}.label{color:#9aa0a6;font-family:monospace;letter-spacing:.08em;font-weight:700;margin-bottom:16px}.domains{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}.domain{text-align:left;background:white;border:1px solid #ddd;border-radius:16px;padding:22px;cursor:pointer}.domain b{display:block;font-size:24px;margin-bottom:12px}.domain span{color:#666;line-height:1.6}.domain.active{background:#111;color:white}.domain.active span{color:#cfcfcf}.quick{display:flex;gap:10px;flex-wrap:wrap;margin:18px 0}.quick button{border:1px solid #ddd;background:#fff;border-radius:999px;padding:8px 14px;cursor:pointer}textarea{width:100%;height:190px;border:2px solid #2563eb;border-radius:16px;padding:20px;font-size:18px;line-height:1.8;resize:vertical}.hint{color:#8b949e;font-size:15px}.status{background:#eef8ff;border-color:#cdeeff;margin:28px 0}.pill{display:inline-block;background:#dff1ff;color:#075985;border-radius:999px;padding:8px 14px;font-weight:800;margin-right:10px}.chips{display:flex;gap:8px;flex-wrap:wrap}.chips em{font-style:normal;background:#e0f2fe;color:#0369a1;padding:6px 10px;border-radius:999px}.tabs{display:flex;gap:22px;border-bottom:1px solid #ddd;margin:30px 0 0}.tabs button{border:0;background:transparent;padding:16px 0;font-size:16px;font-weight:800;color:#667085;cursor:pointer}.tabs .on{color:#006cae;border-bottom:3px solid #006cae}.output{border-top-left-radius:0;border-top-right-radius:0}.yellow{background:#fff6c9;border:1px solid #f5d56a;border-radius:16px;padding:18px;margin-bottom:22px}.yellow p{margin:10px 0;font-weight:800}.yellow span{background:#ffe9a3;border-radius:6px;padding:4px 8px;margin-right:12px}.cardList{display:grid;gap:18px}.xcard{background:#fff;border:1px solid #e5e7eb;border-radius:18px;padding:22px}.xcard.cover{background:#006da8;color:white}.xcard small{display:inline-block;background:rgba(224,242,254,.9);color:#0369a1;padding:6px 10px;border-radius:8px;font-weight:800}.xcard.cover small{background:rgba(255,255,255,.2);color:white}.xcard h3{font-size:26px;margin:16px 0 8px}.xcard p{font-size:19px;line-height:1.8;margin:0}.postBox{position:relative}.postBox button{position:absolute;right:0;top:0;border:1px solid #ddd;background:white;border-radius:12px;padding:10px 16px}.postBox h3{font-size:26px}.postBox pre{white-space:pre-wrap;font-family:inherit;background:#f8fafc;border:1px solid #e5e7eb;border-radius:18px;padding:28px;font-size:20px;line-height:2}.table{display:grid;gap:12px}.tr{display:grid;grid-template-columns:220px 1fr;gap:16px;background:#f8fafc;border:1px solid #e5e7eb;border-radius:16px;padding:18px}.tr b{font-size:18px}.tr span{font-size:18px;color:#475467;line-height:1.7}.list{font-size:20px;line-height:2}.safe{font-size:20px;line-height:1.9}footer{text-align:center;color:#b7b7b7;margin:40px 0 0;font-family:monospace}@media(max-width:800px){.domains{grid-template-columns:1fr}.tr{grid-template-columns:1fr}.hero h1{font-size:32px}}
`;

export default App;