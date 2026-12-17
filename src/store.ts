import type { AppData } from "./types";

/**
 * Local data layer.
 *
 * The daemon API today covers health, session creation, streaming turns and
 * approvals. Session lists, topics, spaces and artifacts have no daemon
 * endpoints yet, so they live locally (localStorage) behind this module;
 * when the daemon grows those endpoints, only this file changes.
 * First run seeds the same example data as ui-mockup-v6 so the design is
 * visible before the daemon is connected. Real chat turns append to the
 * active session and go through the daemon (see App.tsx).
 */

const KEY = "hatch_desktop_data_v1";
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export function loadData(): AppData {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as AppData;
  } catch {
    /* fall through to seed */
  }
  return seed();
}

export function saveData(data: AppData) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    /* storage full/unavailable: UI keeps working in-memory */
  }
}

let seq = 0;
export function uid(prefix: string): string {
  seq += 1;
  return `${prefix}-${Date.now().toString(36)}-${seq}`;
}

function seed(): AppData {
  const now = Date.now();
  const weeklyMd = [
    "# 本周周报",
    "",
    "2026 年 12 月 14 日 – 12 月 17 日",
    "",
    "## 完成",
    "",
    "- **验证链**：factorial-v4 全量回归交付 112/112，原 8 次阻断全部恢复。",
    "- **桌面端**：UI 设计稿定版，左栏需要你 + 主对话 + 主题分组 + 空间区。",
    "- **公众号**：《让 Agent 真正交付》排版完成，等待批准发布。",
    "",
    "## 下周",
    "",
    "- 桌面端按设计稿落地 React 实现。",
    "- 正式 heldout 排期确认。",
  ].join("\n");
  const dashboardHtml = `<!doctype html><html><head><meta charset="utf-8"><style>
    body{font-family:-apple-system,"PingFang SC",sans-serif;background:#faf9f5;color:#2b2620;margin:0;padding:20px}
    h1{font-family:Georgia,"Songti SC",serif;font-size:20px;margin:0 0 4px}
    .sub{color:#7a7264;font-size:12px;margin-bottom:18px}
    .row{display:flex;align-items:center;gap:10px;margin:10px 0;font-size:13px}
    .row span{width:64px;color:#7a7264}
    .bar{flex:1;height:14px;background:#f3f1ea;border-radius:7px;overflow:hidden}
    .bar i{display:block;height:100%;background:#bf5b34;border-radius:7px}
    .row b{width:76px;text-align:right;font-variant-numeric:tabular-nums}
  </style></head><body>
    <h1>本周模型用量</h1><div class="sub">按天统计 · tokens</div>
    <div class="row"><span>周一</span><div class="bar"><i style="width:46%"></i></div><b>182k</b></div>
    <div class="row"><span>周二</span><div class="bar"><i style="width:72%"></i></div><b>286k</b></div>
    <div class="row"><span>周三</span><div class="bar"><i style="width:100%"></i></div><b>397k</b></div>
    <div class="row"><span>周四</span><div class="bar"><i style="width:58%"></i></div><b>231k</b></div>
  </body></html>`;
  const articleMd = [
    "# 让 Agent 真正交付：Hatch 的验证链设计与实验",
    "",
    "很多 Agent 演示看起来聪明，真正交付时却不可靠：说做完了，其实没做；做了，做的不是批准的那一版。",
    "",
    "Hatch 的做法是把验证做成链：写前回读、执行留痕、写后回读，PASS 必须引用写后观测。",
    "",
    "（全文略，批准后按此版本发布。）",
  ].join("\n");

  return {
    mainSessionId: "main",
    topics: [
      { id: "verify", name: "验证链", color: "#bf5b34", icon: "shield" },
      { id: "wechat", name: "公众号", color: "#b07d2b", icon: "megaphone" },
      { id: "desktop", name: "桌面端", color: "#2e7d4f", icon: "monitor" },
      { id: "study", name: "学习", color: "#5b7a99", icon: "book" },
      { id: "life", name: "生活", color: "#8a8172", icon: "heart" },
    ],
    sessions: [
      { id: "main", title: "主对话", topicId: null, status: "wait", updatedAt: now - HOUR },
      { id: "s-accept", title: "跨步骤验收条件设计（审查⑤）", topicId: "verify", status: "done", pinned: true, updatedAt: now - 2 * DAY },
      { id: "s-factorial", title: "factorial-v4 全量回归", topicId: "verify", status: "done", updatedAt: now - DAY },
      { id: "s-toolbridge", title: "ToolBridge 验收", topicId: "verify", status: "wait", updatedAt: now - 7 * DAY },
      { id: "s-verify-exp", title: "Hatch 验证链实验", topicId: "verify", status: "done", updatedAt: now - 14 * DAY },
      { id: "s-weekly", title: "周报与发布", topicId: "wechat", status: "wait", updatedAt: now - 2 * HOUR },
      { id: "s-tts-article", title: "流式语音复盘文", topicId: "wechat", status: "done", updatedAt: now - DAY },
      { id: "s-topics", title: "文章选题", topicId: "wechat", status: "done", updatedAt: now - 4 * DAY },
      { id: "s-ep2", title: "EP2 漫剧制作", topicId: "wechat", status: "done", updatedAt: now - 7 * DAY },
      { id: "s-layout", title: "公众号版式对比", topicId: "wechat", status: "done", updatedAt: now - 8 * DAY },
      { id: "s-ui", title: "UI 视觉稿迭代", topicId: "desktop", status: "run", updatedAt: now - HOUR },
      { id: "s-aistudio", title: "AI Studio 原型审计", topicId: "desktop", status: "done", updatedAt: now - 3 * HOUR },
      { id: "s-deepgram", title: "Deepgram 语音选项", topicId: "desktop", status: "done", updatedAt: now - 5 * DAY },
      { id: "s-30u30", title: "30u30 学习进度", topicId: "study", status: "run", updatedAt: now - DAY },
      { id: "s-kemu", title: "科目一刷题", topicId: "study", status: "done", updatedAt: now - 7 * DAY },
      { id: "s-speech", title: "流式语音复盘", topicId: "study", status: "done", updatedAt: now - 21 * DAY },
      { id: "s-diet", title: "降血脂饮食计划", topicId: "life", status: "run", updatedAt: now - 7 * DAY },
      { id: "s-digest", title: "每日 AI 消息速递", topicId: "life", status: "done", updatedAt: now - DAY },
      { id: "s-meeting", title: "方案评审会安排", topicId: "life", status: "done", updatedAt: now - 5 * HOUR },
      { id: "s-quote", title: "给客户的报价邮件", topicId: "life", status: "done", updatedAt: now - DAY },
      { id: "s-upwork", title: "Upwork 投单记录", topicId: "life", status: "done", updatedAt: now - 14 * DAY },
    ],
    spaces: [
      { id: "sp-kemu", name: "科目一刷题", color: "#5b7a99", icon: "clipboard" },
      { id: "sp-gold", name: "实时金价看板", color: "#b07d2b", icon: "chart" },
      { id: "sp-prayer", name: "祷告词", color: "#8a8172", icon: "book" },
      { id: "sp-english", name: "英语口语听力计划", color: "#2e7d4f", icon: "headphones" },
    ],
    artifacts: [
      { id: "a-weekly", title: "weekly-2026-12-17.md", kind: "md", size: "2.1 KB", verified: true, sessionId: "s-weekly", content: weeklyMd },
      { id: "a-dashboard", title: "token-dashboard.html", kind: "html", size: "8.4 KB", verified: true, sessionId: "s-weekly", content: dashboardHtml },
      { id: "a-article", title: "hatch-verification.md", kind: "md", size: "12.6 KB", verified: true, sessionId: "s-weekly", content: articleMd },
    ],
    details: {
      main: {
        items: [
          { kind: "assistant", id: "m1", text: "早上好。每日 AI 速递已送达，公众号文章还等你批准，其余没有需要你处理的事。" },
        ],
        acceptance: [],
        artifactIds: [],
        usedMemory: [],
      },
      "s-weekly": {
        items: [
          { kind: "user", id: "w1", text: "把这周的工作整理成周报，再做一个模型用量看板。公众号那篇验证链的文章排版好，准备发布。" },
          {
            kind: "assistant",
            id: "w2",
            text: "好，我先汇总本周的验证链、桌面端和公众号进展。\n\n| 线 | 本周结果 |\n|---|---|\n| 验证链 | factorial-v4 交付 112/112 |\n| 桌面端 | UI 设计稿定版 |\n| 公众号 | 文章排版完成，待批准 |\n\n用量统计脚本长这样：\n\n```python count_tokens.py\nimport json, collections\n\ndef count(path):\n    total = collections.Counter()\n    for line in open(path):\n        rec = json.loads(line)  # usage record\n        total[rec[\"day\"]] += rec[\"tokens\"]\n    return total\n```",
          },
          {
            kind: "verified",
            id: "w3",
            summary: "周报已写入 · 脚本已试跑 · 看板已生成",
            steps: [
              { name: "write_file", args: "weekly-2026-12-17.md", result: "写入 2.1 KB，回读一致", status: "done" },
              { name: "exec", args: "python count_tokens.py usage.jsonl", result: "退出码 0，输出 4 天用量", status: "done" },
              { name: "write_file", args: "token-dashboard.html", result: "写入 8.4 KB，回读一致", status: "done" },
            ],
          },
          { kind: "artifact", id: "w4", artifactId: "a-weekly" },
          { kind: "artifact", id: "w5", artifactId: "a-dashboard" },
          {
            kind: "approval",
            id: "w6",
            approvalId: "",
            title: "发布公众号文章《让 Agent 真正交付》？",
            summary: "对象：微信公众号 · 全文已排版，点开看全文。发布后所有关注者可见。",
            fullText: articleMd,
            artifactId: "a-article",
          },
        ],
        plan: {
          waitingApproval: true,
          steps: [
            { text: "汇总本周进展，写周报", state: "done" },
            { text: "统计模型用量，生成看板", state: "done" },
            { text: "公众号文章排版", state: "done" },
            { text: "发布公众号文章", state: "doing" },
          ],
        },
        acceptance: [
          { text: "周报文件已写入且内容完整", state: "pass", evidence: "写后回读" },
          { text: "用量脚本试跑通过", state: "pass", evidence: "退出码 0" },
          { text: "看板页面可打开", state: "pass", evidence: "回读验证" },
          { text: "公众号文章发布", state: "wait", evidence: "等你批准" },
        ],
        artifactIds: ["a-weekly", "a-dashboard", "a-article"],
        usedMemory: ["公众号版式标准", "评审会常驻参会人"],
        usage: { calls: 21, tokens: 35206, costYuan: 2.4 },
      },
    },
  };
}
