// MICHI for Windows: the simulator in its own native window. The web build sits in the "web" folder
// next to MICHI.exe and is served by the program itself, so it runs without a browser or internet.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net.Http;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace Michi
{
    static class Program
    {
        [STAThread]
        static int Main(string[] args)
        {
            Application.EnableVisualStyles();
            var f = new MainForm(Array.IndexOf(args, "--selftest") >= 0);
            Application.Run(f);
            return f.Result;
        }
    }

    /// Racing wheels and pedals plugged in to USB, and whether Windows has a working driver for them.
    static class Usb
    {
        // Logitech, Fanatec, Thrustmaster, MOZA, Simagic, HORI, PXN
        static readonly string[] Vendors = { "046D", "0EB7", "044F", "346E", "3670", "0F0D", "11FF" };
        const uint Enumerator = 0x1, Present = 0x100, HasProblem = 0x400;
        [DllImport("cfgmgr32.dll", CharSet = CharSet.Unicode)] static extern uint CM_Get_Device_ID_List_SizeW(out uint len, string filter, uint flags);
        [DllImport("cfgmgr32.dll", CharSet = CharSet.Unicode)] static extern uint CM_Get_Device_ID_ListW(string filter, [Out] char[] buffer, uint len, uint flags);
        [DllImport("cfgmgr32.dll", CharSet = CharSet.Unicode)] static extern uint CM_Locate_DevNodeW(out uint node, string id, uint flags);
        [DllImport("cfgmgr32.dll")] static extern uint CM_Get_DevNode_Status(out uint status, out uint problem, uint node, uint flags);

        /// JSON list for the page: [{vendor, product, name, ok}]
        public static string List()
        {
            uint len;
            if (CM_Get_Device_ID_List_SizeW(out len, "USB", Enumerator | Present) != 0 || len == 0) return "[]";
            var buffer = new char[len];
            if (CM_Get_Device_ID_ListW("USB", buffer, len, Enumerator | Present) != 0) return "[]";
            var found = new Dictionary<string, bool>();
            foreach (var id in new string(buffer).Split(new[] { '\0' }, StringSplitOptions.RemoveEmptyEntries))
            {
                var m = Regex.Match(id, "VID_([0-9A-F]{4})&PID_([0-9A-F]{4})", RegexOptions.IgnoreCase);
                if (!m.Success || Array.IndexOf(Vendors, m.Groups[1].Value.ToUpperInvariant()) < 0) continue;
                uint node, status, problem;
                var ok = CM_Locate_DevNodeW(out node, id, 0) != 0 || CM_Get_DevNode_Status(out status, out problem, node, 0) != 0 || (status & HasProblem) == 0;
                var key = (m.Groups[1].Value + "|" + m.Groups[2].Value).ToLowerInvariant();
                bool before;
                found[key] = ok && (!found.TryGetValue(key, out before) || before);
            }
            var json = new StringBuilder("[");
            foreach (var d in found)
            {
                var ids = d.Key.Split('|');
                if (json.Length > 1) json.Append(',');
                json.Append("{\"vendor\":\"" + ids[0] + "\",\"product\":\"" + ids[1] + "\",\"name\":\"\",\"ok\":" + (d.Value ? "true" : "false") + "}");
            }
            return json.Append("]").ToString();
        }
    }

    class MainForm : Form
    {
        const string Site = "https://michi-driving-sim.vercel.app";
        const string Host = "https://michi.example"; // reserved name: never leaves this computer
        static readonly string Web = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "web");
        static readonly Dictionary<string, string> Types = new Dictionary<string, string>
        {
            { ".html", "text/html; charset=utf-8" }, { ".js", "text/javascript" }, { ".css", "text/css" }, { ".json", "application/json" },
            { ".svg", "image/svg+xml" }, { ".webp", "image/webp" }, { ".jpg", "image/jpeg" }, { ".png", "image/png" },
            { ".glb", "model/gltf-binary" }, { ".mp3", "audio/mpeg" }, { ".wasm", "application/wasm" }, { ".txt", "text/plain; charset=utf-8" }, { ".woff2", "font/woff2" },
        };
        readonly WebView2 view = new WebView2 { Dock = DockStyle.Fill, DefaultBackgroundColor = Color.FromArgb(8, 13, 26) };
        readonly bool selfTest;
        FormBorderStyle border;
        FormWindowState state;
        public int Result;

        public MainForm(bool selfTest)
        {
            this.selfTest = selfTest;
            Text = "MICHI 道";
            Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            ClientSize = new Size(1360, 850);
            MinimumSize = new Size(800, 560);
            StartPosition = FormStartPosition.CenterScreen;
            Controls.Add(view);
            Load += async (s, e) => await Start();
        }

        async Task Start()
        {
            try
            {
                var data = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "MICHI");
                var env = await CoreWebView2Environment.CreateAsync(null, data, new CoreWebView2EnvironmentOptions("--autoplay-policy=no-user-gesture-required"));
                await view.EnsureCoreWebView2Async(env);
            }
            catch (WebView2RuntimeNotFoundException)
            {
                MessageBox.Show("MICHI needs the free Microsoft Edge WebView2 Runtime (already part of Windows 11).\nInstall it from Microsoft, then start MICHI again.", "MICHI");
                Process.Start("https://developer.microsoft.com/microsoft-edge/webview2/");
                Result = 1;
                Close();
                return;
            }
            var c = view.CoreWebView2;
            c.Settings.AreDefaultContextMenusEnabled = false;
            c.Settings.IsStatusBarEnabled = false;
            c.Settings.IsZoomControlEnabled = false;
            c.AddWebResourceRequestedFilter(Host + "/*", CoreWebView2WebResourceContext.All);
            c.WebResourceRequested += Serve;
            // Links to other sites open in the player's browser.
            c.NewWindowRequested += (s, e) => { e.Handled = true; Open(e.Uri); };
            c.NavigationStarting += (s, e) => { if (Regex.IsMatch(e.Uri, "^(https?|mailto):") && !e.Uri.StartsWith(Host)) { e.Cancel = true; Open(e.Uri); } };
            c.ContainsFullScreenElementChanged += (s, e) => FullScreen(c.ContainsFullScreenElement);
            // Tell the page which wheels are plugged in, so it can say when a driver is missing.
            var usb = new Timer { Interval = 2000 };
            usb.Tick += async (s, e) => { try { await c.ExecuteScriptAsync("window.__michiUsb=" + Usb.List()); } catch (Exception) { /* page is changing */ } };
            usb.Start();
            c.Navigate(Host + "/drive");
            if (selfTest) await Test(); else await CheckForUpdate();
        }

        static void Open(string uri)
        {
            if (Regex.IsMatch(uri, "^(https?|mailto):")) Process.Start(new ProcessStartInfo(uri) { UseShellExecute = true });
        }

        void Serve(object sender, CoreWebView2WebResourceRequestedEventArgs e)
        {
            var path = Uri.UnescapeDataString(new Uri(e.Request.Uri).AbsolutePath);
            // Pages such as /drive are all index.html; files that do not exist are a real 404.
            if (Path.GetExtension(path) == "") path = "/index.html";
            var file = Path.GetFullPath(Path.Combine(Web, path.TrimStart('/').Replace('/', Path.DirectorySeparatorChar)));
            var ok = file.StartsWith(Web + Path.DirectorySeparatorChar) && File.Exists(file);
            string type;
            if (!Types.TryGetValue(Path.GetExtension(file).ToLowerInvariant(), out type)) type = "application/octet-stream";
            var body = ok ? new MemoryStream(File.ReadAllBytes(file)) : new MemoryStream();
            e.Response = view.CoreWebView2.Environment.CreateWebResourceResponse(body, ok ? 200 : 404, ok ? "OK" : "Not Found", "Content-Type: " + type + "\r\nCache-Control: no-cache");
        }

        void FullScreen(bool on)
        {
            if (on)
            {
                border = FormBorderStyle;
                state = WindowState;
                WindowState = FormWindowState.Normal;
                FormBorderStyle = FormBorderStyle.None;
                WindowState = FormWindowState.Maximized;
            }
            else
            {
                FormBorderStyle = border;
                WindowState = state;
            }
        }

        /// Every update of MICHI rebuilds the apps; tell the player when this copy is older (nothing is sent).
        async Task CheckForUpdate()
        {
            try
            {
                Func<string, string, string> get = (json, key) => Regex.Match(json, "\"" + key + "\"\\s*:\\s*\"([^\"]+)\"").Groups[1].Value;
                var mine = File.ReadAllText(Path.Combine(Web, "app-version.json"));
                string live;
                using (var h = new HttpClient { Timeout = TimeSpan.FromSeconds(10) }) live = await h.GetStringAsync(Site + "/downloads/version.json");
                if (get(live, "commit") == "" || get(live, "commit") == get(mine, "commit") || string.CompareOrdinal(get(live, "built"), get(mine, "built")) <= 0) return;
                if (MessageBox.Show(this, "A new version of MICHI is available. Open the download page?\n新しいバージョンがあります。ダウンロードページを開きますか？", "MICHI", MessageBoxButtons.YesNo) == DialogResult.Yes) Open(Site + "/downloads");
            }
            catch (Exception) { /* offline: play on */ }
        }

        /// MICHI.exe --selftest: start a drive, check the 3-D view and the model files, write selftest.txt.
        async Task Test()
        {
            await Task.Delay(6000);
            await view.CoreWebView2.ExecuteScriptAsync("sessionStorage.setItem('michi.inDrive','1'); location.href='/drive'");
            await Task.Delay(30000);
            await view.CoreWebView2.ExecuteScriptAsync(
                "Promise.all(['/vehicles/prius/model.glb','/people/motion.json','/props/sakura.glb','/nothing.glb'].map(u=>fetch(u).then(r=>r.status))).then(s=>{const c=[...document.querySelectorAll('canvas')].sort((a,b)=>b.width-a.width)[0];window.__t=JSON.stringify({webgl:!!(c&&c.getContext('webgl2')),files:s,hud:/km\\/h/.test(document.body.innerText)})})");
            await Task.Delay(4000);
            var r = Regex.Unescape(await view.CoreWebView2.ExecuteScriptAsync("window.__t||''"));
            var ok = r.Contains("\"webgl\":true") && r.Contains("[200,200,200,404]") && r.Contains("\"hud\":true");
            File.WriteAllText(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "selftest.txt"), r + (ok ? "\nSELFTEST OK" : "\nSELFTEST FAILED"));
            Result = ok ? 0 : 1;
            Close();
        }
    }
}
