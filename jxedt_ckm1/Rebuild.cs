using System;
using System.Collections.Generic;
using System.IO;
using System.Text;
using System.Text.RegularExpressions;
using System.Linq;

public class Rebuild
{
    // Balanced-brace object splitter that respects JSON strings
    static List<string> SplitObjects(string s)
    {
        var list = new List<string>();
        int depth = 0, start = -1;
        bool inStr = false, esc = false;
        for (int i = 0; i < s.Length; i++)
        {
            char ch = s[i];
            if (inStr)
            {
                if (esc) esc = false;
                else if (ch == '\\') esc = true;
                else if (ch == '"') inStr = false;
                continue;
            }
            if (ch == '"') { inStr = true; continue; }
            if (ch == '{') { if (depth == 0) start = i; depth++; }
            else if (ch == '}')
            {
                depth--;
                if (depth == 0 && start >= 0) { list.Add(s.Substring(start, i - start + 1)); start = -1; }
            }
        }
        return list;
    }

    static string Field(string o, string name)
    {
        var mm = Regex.Match(o, "\"" + name + "\":\"((?:[^\"\\\\]|\\\\.)*)\"");
        if (!mm.Success) return "";
        return mm.Groups[1].Value.Replace("\\\"", "\"").Replace("\\\\", "\\").Replace("\\/", "/");
    }

    public static string Run(string dir)
    {
        var files = Directory.GetFiles(dir, "full_*.json").Concat(Directory.GetFiles(dir, "comments_*.json"));
        var qmap = new Dictionary<int, string>();   // id -> question json (with comments injected)
        var cmap = new Dictionary<int, string>();   // id -> comments array

        foreach (var f in files)
        {
            var t = File.ReadAllText(f);
            var mq = Regex.Match(t, "\"questions\":\\s*\\{(.*?)\\}\\s*,\\s*\"comments\"", RegexOptions.Singleline);
            if (mq.Success)
            {
                foreach (Match mm in Regex.Matches(mq.Groups[1].Value, "\"(\\d+)\":\\s*"))
                {
                    int key = int.Parse(mm.Groups[1].Value);
                    // find the object starting at mm.Index + mm.Length
                    int st = mm.Index + mm.Length;
                    while (st < mq.Groups[1].Value.Length && char.IsWhiteSpace(mq.Groups[1].Value[st])) st++;
                    var objs = SplitObjects(mq.Groups[1].Value.Substring(st));
                    if (objs.Count > 0 && !string.IsNullOrEmpty(Field(objs[0], "question")))
                    {
                        if (!qmap.ContainsKey(key)) qmap[key] = objs[0];
                    }
                }
            }
            var mc = Regex.Match(t, "\"comments\":\\s*\\{", RegexOptions.Singleline);
            if (mc.Success)
            {
                var tail = t.Substring(mc.Index + mc.Length - 1);
                // tail starts at '{' of comments map; take the whole map content
                int depth = 0; int end = -1;
                for (int i = 0; i < tail.Length; i++)
                {
                    if (tail[i] == '{') depth++;
                    else if (tail[i] == '}') { depth--; if (depth == 0) { end = i; break; } }
                }
                if (end > 0)
                {
                    var body = tail.Substring(1, end - 1);
                    foreach (Match mm in Regex.Matches(body, "\"(\\d+)\":\\s*"))
                    {
                        int key = int.Parse(mm.Groups[1].Value);
                        int st = mm.Index + mm.Length;
                        while (st < body.Length && char.IsWhiteSpace(body[st])) st++;
                        if (st < body.Length && body[st] == '[')
                        {
                            int d2 = 0; int e2 = -1;
                            for (int i = st; i < body.Length; i++)
                            {
                                if (body[i] == '[') d2++;
                                else if (body[i] == ']') { d2--; if (d2 == 0) { e2 = i; break; } }
                            }
                            if (e2 > 0)
                            {
                                var val = body.Substring(st, e2 - st + 1);
                                string cur;
                                if (!cmap.TryGetValue(key, out cur) || cur.Length < val.Length) cmap[key] = val;
                            }
                        }
                    }
                }
            }
        }

        // Build merged array
        var sb = new StringBuilder();
        sb.Append("{\"meta\":{");
        sb.Append("\"source\":\"https://mnks.jxedt.com/ckm1/sxlx/\"");
        sb.Append(",\"crawledAt\":\"").Append(DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss")).Append("\"");
        var keys = qmap.Keys.OrderBy(x => x).ToList();
        sb.Append(",\"totalQuestions\":").Append(keys.Count);
        int withSkill = 0, withCmt = 0, totalCmt = 0;
        foreach (var k in keys)
        {
            if (Regex.IsMatch(qmap[k], "\"skillInfo\":\"[^\"]+\"")) withSkill++;
            string cv; if (cmap.TryGetValue(k, out cv) && cv.Length > 2) { withCmt++; totalCmt += Regex.Matches(cv, "\"c\":").Count; }
        }
        sb.Append(",\"withSkill\":").Append(withSkill);
        sb.Append(",\"questionsWithComments\":").Append(withCmt);
        sb.Append(",\"totalComments\":").Append(totalCmt);
        sb.Append("},\"questions\":[");
        bool first = true;
        foreach (var k in keys)
        {
            if (!first) sb.Append(",");
            var obj = qmap[k].Trim();
            string cv;
            string comments = (cmap.TryGetValue(k, out cv)) ? cv : "[]";
            if (obj.EndsWith("}")) obj = obj.Substring(0, obj.Length - 1).TrimEnd();
            obj = obj.TrimEnd(',', ' ');
            sb.Append(obj).Append(",\"comments\":").Append(comments).Append("}");
            first = false;
        }
        sb.Append("]}");
        File.WriteAllText(Path.Combine(dir, "jxedt_ckm1_full.json"), sb.ToString(), new UTF8Encoding(false));
        return "questions:" + keys.Count + " withSkill:" + withSkill + " qWithComments:" + withCmt + " totalComments:" + totalCmt;
    }
}
