// Windows Framework C# 5. Every response comes from this assembly's embedded
// resources. No document root, URL reservations, downloads, or elevated access.
using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Text;
using System.Threading;

[assembly: AssemblyTitle("Seoul Snack Attack - Midnight Delivery")]
[assembly: AssemblyDescription("Private offline play build")]

internal static class Midnight
{
    const int Port = 5364; // Save data belongs to this browser origin.
    static readonly Assembly Content = Assembly.GetExecutingAssembly();
    static readonly ManualResetEvent Stop = new ManualResetEvent(false);
    static string host;

    // A second launch can signal the owner of this exact build and port.
    // Never probe the port or send a browser to an unidentified listener.
    static string EventName(int port, bool manual)
    {
        return @"Local\MidnightDelivery." + Content.ManifestModule.ModuleVersionId.ToString("N")
            + "." + port + (manual ? ".manual" : ".open");
    }

    static EventWaitHandle Register(int port, bool manual)
    {
        try { return new EventWaitHandle(false, EventResetMode.AutoReset, EventName(port, manual)); }
        catch (UnauthorizedAccessException) { }
        catch (IOException) { }
        catch (WaitHandleCannotBeOpenedException) { }
        // The console's own reopen command still works without a named event.
        return new AutoResetEvent(false);
    }

    static bool Running(int port, bool manual, bool reopen)
    {
        try
        {
            using (var owner = EventWaitHandle.OpenExisting(EventName(port, manual)))
                return !reopen || owner.Set();
        }
        catch (WaitHandleCannotBeOpenedException) { return false; }
        catch (UnauthorizedAccessException) { return false; }
        catch (IOException) { return false; }
    }

    static string ReadCommand()
    {
        try { return Console.ReadLine(); }
        catch (IOException) { return null; }
    }

    static bool Reopen(string command)
    {
        return command != null && command.Trim().Equals("O", StringComparison.OrdinalIgnoreCase);
    }

    static int Busy(int port, bool interactive, SocketException error)
    {
        // Two quick launches can race between binding and registering.
        bool canOpen = false, manual = false;
        for (int i = 0; i < 5; i++)
        {
            if (i > 0) Thread.Sleep(50);
            canOpen = Running(port, false, false);
            manual = !canOpen && Running(port, true, false);
            if (canOpen || manual) break;
        }
        if (canOpen || manual)
        {
            Console.WriteLine("Midnight Delivery is already running. Switch to its browser tab.");
            if (interactive && canOpen)
            {
                Console.WriteLine("If you closed the tab, type O and press Enter to reopen it.");
                Console.WriteLine("Press Enter alone to close this message and keep playing.");
                // Reacquire the event after waiting. Don't keep a stopped server's event alive.
                if (Reopen(ReadCommand()) && !Running(port, false, true))
                {
                    Console.WriteLine("The original window closed. Start Midnight again. Press Enter to exit.");
                    ReadCommand();
                    return 1;
                }
            }
            else
            {
                Console.WriteLine("If the tab is closed, use the address in the original console.");
                if (interactive) { Console.WriteLine("Press Enter to close this message."); ReadCommand(); }
            }
            return 0;
        }
        Console.Error.WriteLine("Cannot use local port {0}. An earlier build or another app may be using it.", port);
        Console.Error.WriteLine("Close any earlier Midnight tab and console, then try again.");
        Console.Error.WriteLine(error.Message);
        if (interactive) { Console.WriteLine("Press Enter to exit."); ReadCommand(); }
        return 1;
    }

    static void OpenBrowser(string url)
    {
        Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
    }

    static int Main(string[] args) { return Run(args, Port, OpenBrowser); }

    // The isolated launcher check supplies an ephemeral port and a browser
    // stand-in at compile time. The packaged game has no port or URL override.
    internal static int Run(string[] args, int port, Action<string> open)
    {
        bool test = Array.IndexOf(args, "--check-server") >= 0;
        bool manual = test || Array.IndexOf(args, "--no-browser") >= 0;
        var server = new TcpListener(IPAddress.Loopback, test ? 0 : port);
        try { server.Start(32); }
        catch (SocketException e) { return Busy(port, !manual, e); }
        host = server.LocalEndpoint.ToString();
        string url = "http://" + host + "/midnight.html";
        Console.CancelKeyPress += delegate(object sender, ConsoleCancelEventArgs e) { e.Cancel = true; Stop.Set(); };
        var listener = new Thread(() => {
            try
            {
                while (!Stop.WaitOne(0))
                    ThreadPool.QueueUserWorkItem(Serve, server.AcceptTcpClient());
            }
            catch (SocketException) { Stop.Set(); }
            catch (ObjectDisposedException) { Stop.Set(); }
        });
        listener.IsBackground = true;
        listener.Start();
        using (var request = test ? new AutoResetEvent(false) : Register(((IPEndPoint)server.LocalEndpoint).Port, manual))
        {
            Console.WriteLine("Seoul Snack Attack  /  Midnight Delivery  /  Private build");
            Console.WriteLine(url);
            Console.WriteLine("Keep this console open and play in one browser tab.");
            if (!manual) Console.WriteLine("Closed the tab? Type O and press Enter to reopen it.");
            Console.WriteLine("To quit, close the tab, then press Enter or Ctrl+C here.");
            ThreadPool.QueueUserWorkItem(delegate {
                // A closed input pipe ends a QA run. Ordinary headless servers
                // can start without stdin and still serve the printed address.
                for (;;)
                {
                    string command = ReadCommand();
                    if (command == null) { if (test) Stop.Set(); return; }
                    if (command.Trim() == "") { Stop.Set(); return; }
                    if (manual || !Reopen(command)) { Console.WriteLine(url); continue; }
                    try { request.Set(); }
                    catch (ObjectDisposedException) { return; }
                }
            });
            var signals = new WaitHandle[] { Stop, request };
            do
            {
                if (!manual)
                {
                    try { open(url); }
                    catch (System.ComponentModel.Win32Exception)
                    {
                        Console.WriteLine("Could not open the default browser. Open this address in Chrome or Edge:");
                        Console.WriteLine(url);
                    }
                }
            } while (WaitHandle.WaitAny(signals) == 1);
        }
        server.Stop();
        return 0;
    }

    static string Mime(string path)
    {
        switch (Path.GetExtension(path).ToLowerInvariant())
        {
            case ".html": return "text/html; charset=utf-8";
            case ".txt": return "text/plain; charset=utf-8";
            case ".css": return "text/css; charset=utf-8";
            case ".js": return "text/javascript; charset=utf-8";
            case ".json": return "application/json";
            case ".glb": return "model/gltf-binary";
            case ".mp3": return "audio/mpeg";
            case ".ogg": return "audio/ogg";
            case ".wav": return "audio/wav";
            case ".webp": return "image/webp";
            case ".png": return "image/png";
            case ".jpg": case ".jpeg": return "image/jpeg";
            case ".svg": return "image/svg+xml";
            case ".woff2": return "font/woff2";
            default: return "application/octet-stream";
        }
    }

    static void Headers(Stream stream, string status, long size = 0, string mime = "text/plain", string extra = "")
    {
        var bytes = Encoding.ASCII.GetBytes("HTTP/1.1 " + status + "\r\nConnection: close\r\nCache-Control: no-store\r\n"
            + "X-Content-Type-Options: nosniff\r\nCross-Origin-Resource-Policy: same-origin\r\nX-Frame-Options: DENY\r\n"
            + "Content-Type: " + mime + "\r\nContent-Length: " + size + "\r\n" + extra + "\r\n");
        stream.Write(bytes, 0, bytes.Length);
    }

    // Support a single byte interval including the open-ended and suffix forms
    // used by browsers for seeking and resuming audio.
    static bool Range(string value, long size, out long first, out long last)
    {
        first = 0;
        last = size - 1;
        if (value == null) return true;
        if (!value.StartsWith("bytes=", StringComparison.OrdinalIgnoreCase)) return false;
        string[] parts = value.Substring(6).Split('-');
        if (parts.Length != 2) return false;
        if (parts[0].Length == 0)
        {
            long suffix;
            if (!long.TryParse(parts[1], out suffix) || suffix <= 0) return false;
            first = Math.Max(0, size - suffix);
        }
        else
        {
            if (!long.TryParse(parts[0], out first) || first < 0) return false;
            if (parts[1].Length != 0 && !long.TryParse(parts[1], out last)) return false;
            last = Math.Min(size - 1, last);
        }
        return first <= last;
    }

    static void Serve(object connection)
    {
        using (var client = (TcpClient)connection)
        try
        {
            client.ReceiveTimeout = 5000;
            client.SendTimeout = 30000;
            var stream = client.GetStream();
            var header = new byte[16384];
            int n = 0;
            int end = 0;
            while (end == 0)
            {
                int read = stream.Read(header, n, header.Length - n);
                if (read == 0) return;
                for (int i = Math.Max(n, 3); i < n + read; i++)
                    if (header[i-3] == 13 && header[i-2] == 10 && header[i-1] == 13 && header[i] == 10)
                    {
                        end = i + 1;
                        break;
                    }
                n += read;
                if (n == header.Length && end == 0) { Headers(stream, "431 Request Header Fields Too Large"); return; }
            }
            var lines = Encoding.ASCII.GetString(header, 0, end).Split(new[] { "\r\n" }, StringSplitOptions.RemoveEmptyEntries);
            if (lines.Length == 0) return;
            string[] request = lines[0].Split(' ');
            if (request.Length != 3) { Headers(stream, "400 Bad Request"); return; }
            if (request[0] != "GET" && request[0] != "HEAD")
            {
                Headers(stream, "405 Method Not Allowed", extra: "Allow: GET, HEAD\r\n");
                return;
            }
            string address = null, range = null;
            for (int i = 1; i < lines.Length; i++)
            {
                if (lines[i].StartsWith("Host:", StringComparison.OrdinalIgnoreCase))
                    address = lines[i].Substring(5).Trim();
                if (lines[i].StartsWith("Range:", StringComparison.OrdinalIgnoreCase))
                    range = lines[i].Substring(6).Trim();
            }
            if (address != host) { Headers(stream, "403 Forbidden"); return; }
            string path = request[1].Split('?')[0];
            if (path == "/") path = "/midnight.html";
            if (path.Length < 2 || path[0] != '/' || path.IndexOf('\0') >= 0)
            { Headers(stream, "400 Bad Request"); return; }
            // Exact, case-sensitive resource names only. A URL is never passed
            // to a filesystem, process launcher or network client.
            using (var data = Content.GetManifestResourceStream(path.Substring(1)))
            {
                if (data == null) { Headers(stream, "404 Not Found"); return; }
                long first, last;
                if (!Range(range, data.Length, out first, out last))
                {
                    Headers(stream, "416 Range Not Satisfiable", extra: "Content-Range: bytes */" + data.Length + "\r\n");
                    return;
                }
                string extra = "Accept-Ranges: bytes\r\n";
                if (range != null) extra += "Content-Range: bytes " + first + "-" + last + "/" + data.Length + "\r\n";
                long left = last - first + 1;
                Headers(stream, range == null ? "200 OK" : "206 Partial Content", left, Mime(path), extra);
                if (request[0] == "HEAD") return;
                data.Position = first;
                var buffer = new byte[65536];
                while (left > 0)
                {
                    int count = data.Read(buffer, 0, (int)Math.Min(left, buffer.Length));
                    if (count == 0) break;
                    stream.Write(buffer, 0, count);
                    left -= count;
                }
            }
        }
        catch (IOException) { /* Client ended a transfer, e.g. switching tapes. */ }
        catch (SocketException) { /* Client disconnected. */ }
        catch (InvalidOperationException) { /* Client closed before GetStream. */ }
    }
}
