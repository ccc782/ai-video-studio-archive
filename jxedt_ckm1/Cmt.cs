using System;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Collections.Concurrent;

public class Cmt
{
    public static async Task<string> Run(string outDir, int[] ids, int conc)
    {
        ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
        ServicePointManager.DefaultConnectionLimit = 100;
        var handler = new HttpClientHandler { UseCookies = true, AutomaticDecompression = DecompressionMethods.GZip | DecompressionMethods.Deflate };
        var c = new HttpClient(handler);
        c.Timeout = TimeSpan.FromSeconds(25);
        c.DefaultRequestHeaders.TryAddWithoutValidation("User-Agent", "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1");
        c.DefaultRequestHeaders.TryAddWithoutValidation("Referer", "https://m.jxedt.com/mnks/ckm1/sxlx/");
        try { var w = await c.GetAsync("https://m.jxedt.com/mnks/ckm1/sxlx/"); } catch { }

        var cms = new ConcurrentDictionary<int, string>();
        var sem = new SemaphoreSlim(conc);
        var tasks = new List<Task>();

        foreach (var id0 in ids)
        {
            int id = id0;
            tasks.Add(Task.Run(async () =>
            {
                await sem.WaitAsync();
                try
                {
                    for (int r = 0; r < 3; r++)
                    {
                        try
                        {
                            var resp = await c.GetAsync("https://m.jxedt.com/questioncomment?id=" + id + "&page=1&pagesize=500");
                            if (resp.IsSuccessStatusCode)
                            {
                                var bytes = await resp.Content.ReadAsByteArrayAsync();
                                var t = Encoding.UTF8.GetString(bytes);
                                if (t.TrimStart().StartsWith("[")) cms[id] = t.Replace("\r", " ").Replace("\n", " ").Replace("\t", " ");
                                break;
                            }
                        }
                        catch { }
                        await Task.Delay(400);
                    }
                }
                finally { sem.Release(); }
            }));
        }

        await Task.WhenAll(tasks);

        var sb = new StringBuilder();
        sb.Append("{\"comments\":{");
        bool f = true;
        var ck = new List<int>(cms.Keys);
        ck.Sort();
        foreach (var k in ck)
        {
            if (!f) sb.Append(",");
            sb.Append("\"" + k + "\":" + cms[k]);
            f = false;
        }
        sb.Append("}}");
        var name = "comments_" + ids[0] + "_" + ids[ids.Length - 1] + ".json";
        File.WriteAllText(Path.Combine(outDir, name), sb.ToString(), new UTF8Encoding(false));

        int withC = 0;
        foreach (var kv in cms) { if (kv.Value.Trim().Length > 2) withC++; }
        return name + " total:" + cms.Count + " withComments:" + withC;
    }
}
