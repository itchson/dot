using System;
using System.Windows;
using System.Windows.Input;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Markup;
using Forms = System.Windows.Forms;

partial class Dot {
    Window panel;
    void OpenPanel() {
        if (ending) return;
        if (panel != null) { panel.Activate(); return; }
        var cursor = Forms.Cursor.Position;
#if CHECK
        cursor = new System.Drawing.Point(Forms.Screen.PrimaryScreen.WorkingArea.Right-4,Forms.Screen.PrimaryScreen.WorkingArea.Bottom-4);
#endif
        var area = Forms.Screen.FromPoint(cursor).WorkingArea;
        using (var stream = Asset("panel.xaml")) panel = (Window)XamlReader.Load(stream);
        var w = panel;
        w.Owner = this;
        w.Deactivated += delegate { if (w.IsVisible) w.Close(); };
        w.Closed += delegate { panel = null; };
        w.KeyDown += (s,e) => { if (e.Key == Key.Escape) w.Close(); };
        Func<string,Button> button = name => (Button)w.FindName(name);
        Action refresh = () => {
            button("Sound").Content = muted ? "Sound off" : "Sound on";
            for (int i=0;i<5;i++) {
                Button b=button("Mood"+i);
                b.Background = i==mood ? Brushes.White : new SolidColorBrush(Color.FromRgb(42,42,42));
                b.Foreground = i==mood ? Brushes.Black : Brushes.White;
            }
            ((TextBlock)w.FindName("Scale")).Text = "Size   " + Math.Round(radius*100/138.0) + "%";
            button("Smaller").IsEnabled = radius>58;
            button("Larger").IsEnabled = radius<218;
        };
        for (int i=0;i<5;i++) {
            int choice = i;
            button("Mood"+i).Click += delegate { SetMood(choice); refresh(); };
        }
        button("Sound").Click += delegate { ToggleSound(); refresh(); };
        button("Smaller").Click += delegate { radius -= 20; Layout(false); refresh(); };
        button("Larger").Click += delegate { radius += 20; Layout(false); refresh(); };
        button("Center").Click += delegate { Send(new {op="center"}); w.Close(); };
        button("Spin").Click += delegate { Send(new {op="spin"}); w.Close(); };
        button("Exit").Click += delegate { w.Close(); Close(); };
        button("Dismiss").Click += delegate { w.Close(); };
        refresh();
        var content = (FrameworkElement)w.Content;
        content.Measure(new Size(w.Width,Double.PositiveInfinity));
        w.Left = Math.Max(area.Left/dpi+6, Math.Min(cursor.X/dpi+8, area.Right/dpi-w.Width-6));
        w.Top = Math.Max(area.Top/dpi+6, Math.Min(cursor.Y/dpi+8, area.Bottom/dpi-content.DesiredSize.Height-6));
#if CHECK
        w.ShowActivated = false;
#endif
        w.Show();
#if !CHECK
        w.Activate();
#endif
    }
}
