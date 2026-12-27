using System;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Media;
using System.Web.Script.Serialization;
using Forms = System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;

[assembly: AssemblyTitle("Desktop Dot Companion")]
[assembly: AssemblyProduct("Desktop Dot Companion")]
[assembly: AssemblyDescription("OpenAI Fan-made fidget toy (unofficial)")]
[assembly: AssemblyVersion("1.0.1.0")]
[assembly: AssemblyFileVersion("1.0.1.0")]

// The per-pixel alpha of a layered WPF window doubles as its Windows hit mask.
// The WebView draws only the mascot. The desktop is never sampled or copied.
partial class Dot : Window {
    readonly WebView2CompositionControl browser = new WebView2CompositionControl();
    readonly JavaScriptSerializer json = new JavaScriptSerializer();
    readonly Forms.NotifyIcon tray = new Forms.NotifyIcon();
    readonly System.Windows.Threading.DispatcherTimer sense = new System.Windows.Threading.DispatcherTimer();
    double dpi = 1;
    readonly Cursor grabbing;
    int radius = 138, mood = 4, pressed = -1;
    bool ready = false, ending = false, muted = false;
    readonly string profile = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Dot Companion");

    void ToggleSound() {
        muted = !muted;
        Send(new {op="mute",value=muted});
#if !CHECK
        try { File.WriteAllText(Path.Combine(profile,"sound.txt"),muted ? "off" : "on"); }
        catch (IOException) { }
        catch (UnauthorizedAccessException) { }
#endif
    }

    [STAThread]
    public static void Main() {
        bool first;
        var name = @"Local\DotCompanion.31B5F";
#if CHECK
        name += ".check." + System.Diagnostics.Process.GetCurrentProcess().Id;
#endif
        using (var mutex = new Mutex(true, name, out first)) {
            if (!first) {
                MessageBox.Show("Dot is already running. Click the Dot icon in the notification area to find it.", "Desktop Dot Companion");
                return;
            }
            var app = new Application { ShutdownMode=ShutdownMode.OnMainWindowClose };
            app.Run(new Dot());
        }
    }

    public Dot() {
        Title = "Desktop Dot Companion";
        WindowStyle = WindowStyle.None;
        ResizeMode = ResizeMode.NoResize;
        Background = Brushes.Transparent;
        AllowsTransparency = Topmost = true;
        ShowActivated = ShowInTaskbar = false;
        Focusable = true;
        WindowStartupLocation = WindowStartupLocation.CenterScreen;
        using (var stream = Asset("grab.cur")) grabbing = new Cursor(stream, true);
        Cursor = Cursors.Hand;
        Width = Height = 680;
        browser.IsHitTestVisible = browser.Focusable = false;
        browser.DefaultBackgroundColor = System.Drawing.Color.Transparent;
        Content = browser;
        Loaded += Start;
#if CHECK
        Loaded += RunChecks;
#endif
        // A near-field glance in Auto. No mouse hook or screen capture.
        sense.Interval = TimeSpan.FromMilliseconds(90);
        sense.Tick += Notice;
        Deactivated += delegate { Cancel(); };
        LostMouseCapture += delegate { if (pressed >= 0) Cancel(); };
        MouseLeave += delegate { if (pressed < 0) Send(new {op="leave"}); };
        Closed += delegate {
            ending = true;
            Microsoft.Win32.SystemEvents.DisplaySettingsChanged -= OnDisplayChange;
            sense.Stop();
            tray.Visible = false;
            tray.Dispose();
            browser.Dispose();
            grabbing.Dispose();
        };
    }

    static Stream Asset(string name) {
        return Assembly.GetExecutingAssembly().GetManifestResourceStream(name);
    }

    async void Start(object sender, RoutedEventArgs args) {
        try {
            dpi = PresentationSource.FromVisual(this).CompositionTarget.TransformToDevice.M11;
#if CHECK
            var path = Path.Combine(Path.GetFullPath("work"),"CheckWebView");
#else
            var path = Path.Combine(profile,"WebView");
#endif
#if !CHECK
            try { muted = File.ReadAllText(Path.Combine(profile,"sound.txt")).Trim()=="off"; }
            catch (IOException) { }
            catch (UnauthorizedAccessException) { }
#endif
            // Mouse capture lives in WPF. Forwarded events don't count as
            // browser clicks. Scope audio playback to this offline app.
            var options = new CoreWebView2EnvironmentOptions();
            options.AdditionalBrowserArguments="--autoplay-policy=no-user-gesture-required";
            var env = await CoreWebView2Environment.CreateAsync(null,path,options);
            if (ending) return;
            await browser.EnsureCoreWebView2Async(env);
            var core = browser.CoreWebView2;
            core.Settings.AreDefaultContextMenusEnabled = false;
            core.Settings.AreBrowserAcceleratorKeysEnabled = false;
            core.Settings.IsZoomControlEnabled = false;
            core.Settings.AreDevToolsEnabled = false;
            core.Settings.IsStatusBarEnabled = false;
            core.NewWindowRequested += (s,e) => e.Handled=true;
            core.NavigationStarting += (s,e) => {
                if (e.Uri != "about:blank" && !e.Uri.StartsWith("data:text/html")) e.Cancel=true;
            };
            core.WebMessageReceived += Receive;
            core.ProcessFailed += (s,e) => {
                if (!ending && e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited)
                    Fail("The graphics process stopped. Please reopen Dot.");
            };
            tray.Icon = System.Drawing.Icon.ExtractAssociatedIcon(Assembly.GetExecutingAssembly().Location);
            tray.Text = "Desktop Dot Companion   •   OpenAI Fan-made";
            tray.MouseClick += (s,e) => OpenPanel();
            tray.Visible = true;
            Microsoft.Win32.SystemEvents.DisplaySettingsChanged += OnDisplayChange;
            using (var html = new StreamReader(Asset("dot.html"))) browser.NavigateToString(html.ReadToEnd());
        } catch (Exception ex) { Fail(ex.Message); }
    }

    void Fail(string message) {
        if (ending) return;
        ending = true;
#if CHECK
        Log("FAIL " + message);
#else
        MessageBox.Show("Dot couldn't start. Check that Microsoft Edge WebView2 and hardware acceleration are available.\n\n" + message, "Desktop Dot Companion");
#endif
        Close();
    }

    void Send(object data) {
        if (!ready || ending) return;
        browser.CoreWebView2.PostWebMessageAsJson(json.Serialize(data));
    }

    void Receive(object sender, CoreWebView2WebMessageReceivedEventArgs args) {
        if (ending) return;
        string data = args.TryGetWebMessageAsString();
#if CHECK
        if (data.StartsWith("at ")) ++moves;
        else Log(data);
#endif
        if (data == "ready") {
            ready = true;
            sense.Start();
            Layout(true);
            Send(new {op="mute",value=muted});
            Send(new {op="mood",value=mood});
        } else if (data == "menu") {
            OpenPanel();
        } else if (data.StartsWith("at ")) {
            string[] pair = data.Split(' ');
            int x,y;
            if (pair.Length == 3 && Int32.TryParse(pair[1],out x) && Int32.TryParse(pair[2],out y))
                Place(x,y);
        } else if (data.StartsWith("error ")) Fail(data.Substring(6));
    }

    [DllImport("user32.dll")]
    static extern bool SetWindowPos(IntPtr window, IntPtr after, int x, int y, int w, int h, uint flags);

    void Place(double x, double y) {
        // A single nonactivating move for both axes, including negative screen coordinates.
        SetWindowPos(new WindowInteropHelper(this).Handle, IntPtr.Zero,
            (int)Math.Round((x-Width/2)*dpi),(int)Math.Round((y-Height/2)*dpi),0,0,0x0015);
    }

    void OnDisplayChange(object s, EventArgs e) {
        Dispatcher.BeginInvoke(new Action(() => Layout(false)));
    }

    void Layout(bool center) {
        var screens = Forms.Screen.AllScreens;
        var areas = screens.Select(screen => {
            var a = screen.WorkingArea;
            return new double[] { a.Left/dpi,a.Top/dpi,a.Right/dpi,a.Bottom/dpi };
        }).ToArray();
        double max = areas.Min(a => Math.Min(a[2]-a[0],a[3]-a[1]))*.35;
        double r = Math.Min(max,radius);
        Width = Height = Math.Ceiling(r*4.96);
        Send(new {op="layout", areas=areas, primary=Array.FindIndex(screens,s=>s.Primary), radius=r, center=center});
    }

    Point near;
    void Notice(object sender, EventArgs args) {
        if (pressed>=0 || IsMouseOver || panel!=null || mood!=4 || !ready) return;
        Point p = Mouse.GetPosition(this);
        p.X -= ActualWidth/2;
        p.Y -= ActualHeight/2;
        if (p.X*p.X+p.Y*p.Y > 7.8*radius*radius || (p-near).LengthSquared<4) return;
        near = p;
        Send(new {op="near",x=p.X,y=p.Y});
    }

    void Sample(string op, MouseEventArgs e) {
        var p = e.GetPosition(this);
        var screen = PointToScreen(p);
        Send(new {op=op, x=screen.X/dpi, y=screen.Y/dpi, t=e.Timestamp, button=pressed,
                  localX=p.X-ActualWidth/2, localY=p.Y-ActualHeight/2,
                  shiftKey=(Keyboard.Modifiers & ModifierKeys.Shift)!=0});
    }

    protected override void OnMouseDown(MouseButtonEventArgs e) {
        if (pressed >= 0 || (e.ChangedButton != MouseButton.Left && e.ChangedButton != MouseButton.Right)) return;
        pressed = e.ChangedButton == MouseButton.Left ? 0 : 2;
        Focus();
        if (!CaptureMouse()) { pressed = -1; return; }
        Cursor = grabbing;
        Mouse.UpdateCursor();
        Sample("down",e);
        e.Handled = true;
    }

    protected override void OnMouseMove(MouseEventArgs e) { Sample("move",e); }

    protected override void OnMouseUp(MouseButtonEventArgs e) {
        if (pressed != (e.ChangedButton == MouseButton.Left ? 0 : e.ChangedButton == MouseButton.Right ? 2 : 1)) return;
        Sample("up",e);
        EndHold();
        e.Handled = true;
    }

    void EndHold() {
        pressed = -1;
        Cursor = Cursors.Hand;
        if (IsMouseCaptured) ReleaseMouseCapture();
        Mouse.UpdateCursor();
    }

    void Cancel() {
        EndHold();
        Send(new {op="cancel"});
    }

    protected override void OnKeyDown(KeyEventArgs e) {
        if (e.IsRepeat) return;
        if (e.Key == Key.LeftShift || e.Key == Key.RightShift) Send(new {op="shift",value=true});
        if (e.Key == Key.Escape) Cancel();
        if (e.Key == Key.Space) Send(new {op="poke"});
        if (e.Key == Key.M) ToggleSound();
        if (e.Key == Key.A) SetMood(4);
        if (e.Key == Key.S) Send(new {op="spin"});
        if (e.Key >= Key.D1 && e.Key <= Key.D4) SetMood(e.Key-Key.D1);
        if (e.Key == Key.Apps) OpenPanel();
    }

    protected override void OnKeyUp(KeyEventArgs e) {
        if ((e.Key == Key.LeftShift || e.Key == Key.RightShift) &&
            (Keyboard.Modifiers & ModifierKeys.Shift) == 0) Send(new {op="shift",value=false});
    }

    void SetMood(int value) {
        mood = value;
        Send(new {op="mood",value=value});
    }
}
