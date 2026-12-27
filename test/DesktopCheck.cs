using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using Forms = System.Windows.Forms;

partial class Dot {
    readonly bool audioOnly = Array.IndexOf(Environment.GetCommandLineArgs(),"--audio")>=0;
    int moves;
    [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(System.Drawing.Point p);
    static void Log(string s) { File.AppendAllText("work\\desktop.log",s+"\n"); }

    bool Owns(double x, double y) {
        var p=PointToScreen(new Point(x,y));
        return WindowFromPoint(new System.Drawing.Point((int)p.X,(int)p.Y))==new WindowInteropHelper(this).Handle;
    }
    void Save(string name, Window view = null) {
        if(view==null) view=this;
        var bmp=new RenderTargetBitmap((int)(view.ActualWidth*dpi),(int)(view.ActualHeight*dpi),96*dpi,96*dpi,PixelFormats.Pbgra32);
        bmp.Render(view);
        var png=new PngBitmapEncoder();
        png.Frames.Add(BitmapFrame.Create(bmp));
        using (var f=File.Create("work\\"+name+".png")) png.Save(f);
    }
    async Task Inspect(string tag) {
        string stats = await browser.CoreWebView2.ExecuteScriptAsync(@"(()=>{ const s=window.stage,f=s.flight;
            return {frame:s.renderer.info.render.frame,areas:f.areas,index:f.area,size:[innerWidth,innerHeight,devicePixelRatio],
            at:[f.x,f.y],speed:[f.vx,f.vy],handles:s.dot.body.handles.length,
            mood:s.motion.mood,audio:s.sound.context?.state,sound:s.sound.enabled,bounds:s.dot.measure()}; })()");
        Log(tag+" "+stats+" actual "+Left+","+Top+" "+ActualWidth+"x"+ActualHeight);
    }
    async void RunChecks(object sender, RoutedEventArgs e) {
        File.WriteAllText("work\\desktop.log","Starting\n");
        if (audioOnly) Opacity=0;
        try {
            for (int i=0;i<120 && moves==0 && !ending;i++) await Task.Delay(100);
            if (ending) return;
            Log("Ready "+ready+" dpi "+dpi);
            await Task.Delay(700);
            // Match actual native messages, without touching the system pointer.
            Send(new {op="down",localX=105,localY=0,x=105,y=0,button=2,t=1,shiftKey=true});
            await Task.Delay(610);
            if (audioOnly) { Close(); return; }
            await Inspect("native input");
            Log("Owns center "+Owns(ActualWidth/2,ActualHeight/2)+" corner "+Owns(16,16));
            Save("native");
            Send(new {op="move",x=174,y=-30,t=70});
            await Task.Delay(60);
            Send(new {op="up",x=220,y=-50,t=100,shiftKey=true});
            await browser.CoreWebView2.ExecuteScriptAsync("const f=stage.flight; const x=f.x,y=f.y;");
            await Task.Delay(400);
            await Inspect("stretch");
            Save("native-pinned");
            Send(new {op="shift",value=false});
            await Task.Delay(500);
            await browser.CoreWebView2.ExecuteScriptAsync(@"stage.input.down({x,y,button:0,t:101});
                stage.input.move({x:x+440,y:y+80,t:175});stage.input.up({x:x+472,y:y+85,t:181});");
            await Task.Delay(400);
            await Inspect("throw");
            await Task.Delay(1000);
            await Inspect("after");
            Log("Window moves "+moves);
            Send(new {op="center"});
            OpenPanel();
            await Task.Delay(300);
            Log("Panel "+panel.Left+","+panel.Top+" "+panel.ActualWidth+"x"+panel.ActualHeight);
            Save("palette",panel);
            foreach (var name in new [] {"Sound","Mood3","Larger","Center"}) {
                var b = (System.Windows.Controls.Button)panel.FindName(name);
                b.RaiseEvent(new RoutedEventArgs(System.Windows.Controls.Button.ClickEvent));
                await Task.Delay(300);
            }
            await Inspect("sleep large");
            if (Forms.Screen.AllScreens.Length>1) {
                await browser.CoreWebView2.ExecuteScriptAsync("f.center((f.area+1)%f.areas.length)");
                await Task.Delay(400);
                await Inspect("other monitor");
                Log("Other monitor owns center "+Owns(ActualWidth/2,ActualHeight/2)+" corner "+Owns(12,12));
            }
            OpenPanel();
            await Task.Delay(100);
            var exit = (System.Windows.Controls.Button)panel.FindName("Exit");
            exit.RaiseEvent(new RoutedEventArgs(System.Windows.Controls.Button.ClickEvent));
            Log("Exit "+ending);
        } catch (Exception ex) { Log("FAIL "+ex.ToString()); }
        if (!ending) Close();
    }
}
