using System;
using System.Collections.Generic;
using System.IO;
using System.Text;
using System.Text.RegularExpressions;
using System.Linq;

public class Clean
{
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

    public static string Run(string dir)
    {
        var path = Path.Combine(dir, "jxedt_ckm1_full.json");
        var raw = File.ReadAllText(path);
        var m = Regex.Match(raw, "\"questions\":\\[(.*)\\]\\}\\s*$", RegexOptions.Singleline);
        var arr = m.Groups[1].Value;
        var objs = SplitObjects(arr);

        var good = new List<string>();
        var seen = new HashSet<int>();
        int dropped = 0, dup = 0;
        foreach (var o in objs)
        {
            var idm = Regex.Match(o, "^\\{\\s*\"id\":\"(\\d+)\"");
            if (!idm.Success) { dropped++; continue; }               // template placeholder / junk
            var qm = Regex.Match(o, "\"question\":\"((?:[^\"\\\\]|\\\\.)*)\"");
            if (!qm.Success || qm.Groups[1].Value.Trim().Length == 0) { dropped++; continue; }
            if (qm.Groups[1].Value.Contains("$question")) { dropped++; continue; }
            int id = int.Parse(idm.Groups[1].Value);
            if (seen.Contains(id)) { dup++; continue; }
            seen.Add(id);
            good.Add(o);
        }

        var sb = new StringBuilder();
        sb.Append("{\"meta\":{\"source\":\"https://mnks.jxedt.com/ckm1/sxlx/\"");
        sb.Append(",\"crawledAt\":\"").Append(DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss")).Append("\"");
        sb.Append(",\"totalQuestions\":").Append(good.Count);
        int withSkill = 0, withCmt = 0, totalCmt = 0;
        foreach (var o in good)
        {
            if (Regex.IsMatch(o, "\"skillInfo\":\"[^\"]+\"")) withSkill++;
            var cm = Regex.Match(o, "\"comments\":\\[(.*)\\]", RegexOptions.Singleline);
            if (cm.Success && cm.Groups[1].Value.Trim().Length > 0)
            {
                withCmt++;
                totalCmt += SplitObjects(cm.Groups[1].Value).Count;
            }
        }
        sb.Append(",\"withSkill\":").Append(withSkill);
        sb.Append(",\"questionsWithComments\":").Append(withCmt);
        sb.Append(",\"totalComments\":").Append(totalCmt);
        sb.Append("},\"questions\":[");
        sb.Append(string.Join(",", good));
        sb.Append("]}");
        File.WriteAllText(path, sb.ToString(), new UTF8Encoding(false));

        return "kept:" + good.Count + " dropped:" + dropped + " dup:" + dup + " skill:" + withSkill + " qWithCmt:" + withCmt + " cmts:" + totalCmt;
    }
}
