(function(){
'use strict';
if(location.pathname.indexOf('/exam')===0)return;

var D={"首页": "Home", "游戏": "Games", "收藏": "Collection", "关于": "About", "联系": "Contact", "联系 ↗": "Contact ↗", "隐私政策": "Privacy Policy", "订阅": "RSS", "更多": "More", "导航": "Navigate", "领域": "Fields", "把系统跑起来，再把它讲清楚。": "Build the system, then explain it clearly.", "这里是我的实验室和收藏夹。": "My lab and collection.", "个人实验室": "Personal Lab", "Voss Wang · 个人实验室": "Voss Wang · Personal Lab", "实验室": "Lab", "实验室 · Voss Wang": "Lab · Voss Wang", "实验室和收藏夹": "Lab & collection", "五个纯前端小游戏，没有依赖，打开就能玩。": "Five pure front-end games. No dependencies, just open and play.", "全部游戏": "All Games", "开始玩 →": "Play →", "返回实验室": "← Back to Lab", "扫雷": "Minesweeper", "2048": "2048", "俄罗斯方块": "Tetris", "贪吃蛇": "Snake", "打砖块": "Breakout", "扫雷 · Voss Wang": "Minesweeper · Voss Wang", "俄罗斯方块 · Voss Wang": "Tetris · Voss Wang", "贪吃蛇 · Voss Wang": "Snake · Voss Wang", "打砖块 · Voss Wang": "Breakout · Voss Wang", "经典规则，键盘和触屏都能玩。": "Classic rules. Keyboard and touch supported.", "合并数字，目标是 2048。": "Merge tiles to reach 2048.", "消行得分，速度会越来越快。": "Clear lines, speed increases.", "吃食物变长，别撞到自己。": "Eat food to grow. Don't hit yourself.", "控制挡板，把砖块全部打掉。": "Move the paddle and clear all bricks.", "最佳": "Best", "得分": "Score", "模式：": "Mode:", "主题：": "Theme:", "简单": "Easy", "中等": "Medium", "困难": "Hard", "不可能": "Impossible", "极速": "Rush", "全屏": "Full Screen", "按空格键开始。": "Press Space to Play.", "按空格开始": "PRESS START", "游戏结束": "GAME OVER", "用方向键或鼠标操作": "Use arrow keys or mouse", "音乐：M": "Music: M", "音效：S": "SFX: S", "音量：↑ ↓": "Volume: ↑ ↓", "开始：空格键": "Start: Space", "开始": "START", "最高分：": "Highscore: ", "长度：": "Length: ", "再玩一次？": "Play Again?", "[已暂停]<p/>按 [空格] 继续。": "[Paused]<p/>Press [space] to unpause.", "在 Windows 上按 F11 可进入全屏模式。": "On Windows, press F11 for full screen.", "贪吃蛇<p></p>": "Snake<p></p>", "贪吃蛇<p></p>用屏幕上的<strong>方向按钮</strong>玩游戏。": "Snake<p></p>Use the <strong>on-screen game pad</strong> to play.", "贪吃蛇<p></p>用键盘上的<strong>方向键</strong>玩游戏。": "Snake<p></p>Use the <strong>arrow keys</strong> on your keyboard to play.", "结束！": "dead!", "开始！": "init!", "踩到雷了。点笑脸重来。": "Boom. Click the face to restart.", "清完了，用时 ": "Cleared in ", " 秒。": " seconds.", "方向键 / WASD 移动，手机上直接滑动": "Arrow keys / WASD to move, swipe on mobile", "抱歉，此示例无法运行，因为你的浏览器不支持": "Sorry, this example cannot run because your browser does not support the", "收藏 · Voss Wang": "Collection · Voss Wang", "值得收藏的项目": "Worth Bookmarking", "GitHub 高星项目中文收藏：编程学习、精选清单、AI 与智能体、工具与框架。": "Curated high-star GitHub projects: learning, lists, AI agents, tools & frameworks.", "从 GitHub 上挑了一些值得反复看的项目，按主题分组。数据来自 GitHub，收录于 2026 年 11 月 23 日。": "A hand-picked selection of GitHub projects worth revisiting, grouped by topic. Data from GitHub, collected on Nov 23, 2026.", "精选项目": "Featured Projects", "按主题浏览": "Browse by Topic", "编程学习": "Learn to Code", "精选清单": "Awesome Lists", "AI 与智能体": "AI & Agents", "工具与框架": "Tools & Frameworks", "从零造轮子": "Build Your Own X", "自由编程营开源课程": "freeCodeCamp", "免费编程书单": "Free Programming Books", "系统设计入门": "System Design Primer", "开发者路线图": "Developer Roadmap", "程序员面试大学": "Coding Interview University", "项目式学习教程": "Project-Based Learning", "算法合集（Python）": "Algorithms in Python", "计算机科学自学路径": "CS Self-Study", "优质资源总览": "Awesome", "免费接口大全": "Public APIs", "自托管服务清单": "Awesome Selfhosted", "工具精选（Python）": "Awesome Python", "秘密知识宝典": "Book of Secret Knowledge", "智能体逆向工程": "AI Reverse Engineering", "全能智能助手": "OpenClaw", "深度求索智能框架": "DeepSeek Harness", "赫尔墨斯智能体": "Hermes Agent", "工程师技能集": "Engineering Skills", "超能力框架": "Superpowers", "智能体性能优化系统": "Agent Performance System", "卡帕西技能集": "Karpathy Skills", "开源编程智能体": "OpenCode", "音视频下载器": "yt-dlp", "工作流自动化平台": "n8n", "内核（Linux）": "Linux Kernel", "界面库（React）": "React", "前端框架（Vue 2）": "Vue 2", "免费域名": "Free Domain", "语言：": "Language: ", "查看全部 29 个项目 →": "View all 29 projects →", "个精选项目": "curated projects", "个小游戏": "mini games", "第三方追踪": "third-party trackers", "全站 HTTPS": "HTTPS everywhere", "29": "29", "05": "05", "00": "00", "100%": "100%", "关于我 · Voss Wang": "About · Voss Wang", "关于我": "About Me", "一个把系统跑起来、再把它讲清楚的人。": "Someone who builds systems, then explains them clearly.", "我做后端与基础设施方向的工作。大部分时间花在三件事上：让服务稳定运行、把重复的流程自动化、以及搞清楚「为什么它不工作」。": "I work on backend and infrastructure. Most of my time goes to three things: keeping services stable, automating repetitive work, and figuring out why something doesn't work.", "这个站点是我的实验室和收藏夹——放游戏、放值得看的项目，也放一点实践笔记。": "This site is my lab and collection — games, projects worth seeing, and a few practice notes.", "常用工具": "Tools I Use", "取消": "Cancel", "联系 · Voss Wang": "Contact · Voss Wang", "有问题、发现错误，或者想聊技术，都可以直接写信。": "Questions, corrections, or tech talk — just write.", "联系方式": "Contact Info", "本域名下唯一的公开联系地址。技术问题请附复现步骤与环境信息。": "The only public contact address on this domain. For tech questions, please include reproduction steps and environment info.", "隐私政策 · Voss Wang": "Privacy · Voss Wang", "本站不收集访客数据。": "This site collects no visitor data.", "说明": "Details", "没有 Cookie，没有 localStorage 写入。": "No cookies, no localStorage writes.", "没有第三方统计、广告或追踪脚本。": "No third-party analytics, ads, or tracking scripts.", "没有外部字体、图标库或 CDN 请求。": "No external fonts, icon libraries, or CDN requests.", "站点托管在 Cloudflare Pages，访问请求会产生标准访问日志用于安全与计费，这部分不由本站控制。": "Hosted on Cloudflare Pages. Requests generate standard access logs for security and billing, outside this site's control.", "页面不存在": "Page Not Found", "地址可能写错了，或者内容已经移动。": "The address may be wrong or the content moved.", "返回首页 →": "Back to Home →", "聊聊技术？": "Let's Talk Tech?", "发现问题或者想交流，直接写信。": "Found an issue or want to chat? Just write.", "三条原则": "Three Principles", "写下来，是为了下次少走一遍。": "Written down so I don't repeat the same mistakes.", "方法": "Method", "先跑通，再优化": "Make it work, then optimize", "能工作的最小版本比漂亮的架构图有用。跑通之后才知道瓶颈在哪。": "A working minimum beats a pretty architecture diagram. You only know the bottleneck after it runs.", "原始信息优先": "Raw data first", "日志、报错和命令原文比结论可靠。三个月后回看，那一行输出才是线索。": "Logs, errors, and raw commands beat conclusions. Three months later, that one line is the clue.", "能删的依赖就不留": "Delete what you can", "每多一个外部请求，就多一个会挂的地方。静态优先，零依赖交付。": "Every external request is another thing that can break. Static first, zero dependencies.", "推广": "Sponsored", "全球住宅代理 IP 服务": "Global Residential Proxy IPs", "9000 万纯净 IP · 覆盖 195+ 国家 · 动态、静态与不限量代理": "90M clean IPs · 195+ countries · Dynamic, static & unlimited proxies", "查看代理方案 →": "View Proxy Plans →", "立即查看代理方案 →": "Explore Proxy Plans →", "让数据采集不再受限": "Data collection without limits", "9000 万+ 纯净住宅 IP，覆盖 195+ 国家与地区。动态、静态、不限量三种方案，支持 HTTP(S) 与 SOCKS5 协议。": "90M+ clean residential IPs across 195+ countries. Dynamic, static, and unlimited plans with HTTP(S) and SOCKS5 support.", "纯净 IP 池": "Clean IPs", "覆盖国家": "Countries", "请求成功率": "Success rate", "免费测试代理 IP": "Free Proxy Trial", "500MB 流量 · 点击领取": "500MB traffic · Claim now", "中英双语": "Bilingual", "EN": "EN", "中": "中", "语言": "Language"};
var STORE='ty_lang';
function lang(){try{return localStorage.getItem(STORE)||'zh'}catch(e){return 'zh'}}
function apply(l){
  document.documentElement.lang=(l==='en'?'en':'zh-CN');
  var nodes=document.querySelectorAll('h1,h2,h3,h4,h5,p,span,a,li,button,small,time,b,strong,td,th,title');
  for(var i=0;i<nodes.length;i++){
    var el=nodes[i];
    if(el.dataset && el.dataset.i18nDone) continue;
    if(el.children.length) continue;
    var t=el.textContent.trim();
    if(!t) continue;
    var target=(l==='en')?(D[t]||t):t;
    if(el.dataset){el.dataset.i18nDone='1'}
    el.textContent=el.textContent.replace(t,target);
  }
  document.querySelectorAll('[data-i18n]').forEach(function(el){
    var t=el.getAttribute('data-i18n');
    el.textContent=(l==='en')?(D[t]||t):t;
  });
  document.querySelectorAll('.lang-btn').forEach(function(b){b.classList.toggle('on',b.dataset.lang===l)});
}
var cur=lang();
apply(cur);
document.addEventListener('DOMContentLoaded',function(){apply(lang())});
document.addEventListener('click',function(e){
  var b=e.target.closest&&e.target.closest('.lang-btn');
  if(!b)return;
  var l=b.dataset.lang;
  try{localStorage.setItem(STORE,l)}catch(err){}
  apply(l);
});
// watch for game JS injecting Chinese text
if(window.MutationObserver){
  var mo=new MutationObserver(function(){
    if(lang()!=='en')return;
    var nodes=document.querySelectorAll('h1,h2,h3,h4,h5,p,span,div,button,li,b,strong,small');
    for(var i=0;i<nodes.length;i++){
      var el=nodes[i];
      if(el.children.length)continue;
      var t=el.textContent.trim();
      if(D[t])el.textContent=el.textContent.replace(t,D[t]);
    }
  });
  mo.observe(document.body,{childList:true,subtree:true,characterData:true});
}
})();
