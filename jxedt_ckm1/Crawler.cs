using System;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Collections.Concurrent;

public class Full
{
    public static async Task<string> Run(string outDir, int from, int to, int conc)
    {
        ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
        ServicePointManager.DefaultConnectionLimit = 100;
        var handler = new HttpClientHandler { UseCookies = true, AutomaticDecompression = DecompressionMethods.GZip | DecompressionMethods.Deflate };
        var c = new HttpClient(handler);
        c.Timeout = TimeSpan.FromSeconds(25);
        c.DefaultRequestHeaders.TryAddWithoutValidation("User-Agent", "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1");
        c.DefaultRequestHeaders.TryAddWithoutValidation("Referer", "https://m.jxedt.com/mnks/ckm1/sxlx/");
        try { var w = await c.GetAsync("https://m.jxedt.com/mnks/ckm1/sxlx/"); } catch { }

        var qs = new ConcurrentDictionary<int, string>();
        var cms = new ConcurrentDictionary<int, string>();
        var sem = new SemaphoreSlim(conc);
        var tasks = new List<Task>();

        for (int i = from; i <= to; i++)
        {
            int id = i;
            tasks.Add(Task.Run(async () =>
            {
                await sem.WaitAsync();
                try
                {
                    string qt = null;
                    for (int r = 0; r < 3; r++)
                    {
                        try
                        {
                            var resp = await c.GetAsync("https://m.jxedt.com/mnksnew/g.asp?id=" + id);
                            if (resp.IsSuccessStatusCode)
                            {
                                var t = await resp.Content.ReadAsStringAsync();
                                if (t.Contains("\"id\"")) qt = t.Replace("\r", " ").Replace("\n", " ").Replace("\t", " ");
                                break;
                            }
                        }
                        catch { }
                        await Task.Delay(400);
                    }
                    if (qt == null) return;
                    qs[id] = qt;

                    for (int r = 0; r < 3; r++)
                    {
                        try
                        {
                            var resp = await c.GetAsync("https://m.jxedt.com/questioncomment?id=" + id + "&page=1&pagesize=500");
                            if (resp.IsSuccessStatusCode)
                            {
                                var t = await resp.Content.ReadAsStringAsync();
                                cms[id] = t.Replace("\r", " ").Replace("\n", " ").Replace("\t", " ");
                                break;
                            }
                        }
                        catch { }
                        await Task.Delay(300);
                    }
                }
                finally { sem.Release(); }
            }));
        }

        await Task.WhenAll(tasks);

        var sb = new StringBuilder();
        sb.Append("{\"range\":\"" + from + "-" + to + "\",\"questions\":{");
        bool f = true;
        var keys = new List<int>(qs.Keys);
        keys.Sort();
        foreach (var k in keys)
        {
            if (!f) sb.Append(",");
            sb.Append("\"" + k + "\":" + qs[k]);
            f = false;
        }
        sb.Append("},\"comments\":{");
        f = true;
        var ck = new List<int>(cms.Keys);
        ck.Sort();
        foreach (var k in ck)
        {
            if (!f) sb.Append(",");
            sb.Append("\"" + k + "\":" + cms[k]);
            f = false;
        }
        sb.Append("}}");
        File.WriteAllText(Path.Combine(outDir, "full_" + from + "_" + to + ".json"), sb.ToString(), new UTF8Encoding(false));

        int withC = 0;
        foreach (var kv in cms) { if (kv.Value.Trim().Length > 2) withC++; }
        return "q:" + qs.Count + " c:" + cms.Count + " withComments:" + withC;
    }
}
