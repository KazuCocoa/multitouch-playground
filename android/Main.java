package lab.touch.keys;

import android.app.Activity;
import android.graphics.*;
import android.media.*;
import android.os.Bundle;
import android.view.*;
import java.io.*;
import java.util.*;
import org.json.*;

public class Main extends Activity {
  Keys keys;
  @Override
  public void onCreate(Bundle b) {
    super.onCreate(b);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    keys = new Keys();
    setContentView(keys);
  }
  @Override
  public void onDestroy() {
    keys.resetObserver.stopWatching();
    keys.log.close();
    for (AudioTrack v : keys.voices) v.release();
    super.onDestroy();
  }
  static final int ink = 0xff10121e, mint = 0xff63f2ca, mist = 0xffa9b0ca;
  static final int[] colors = {mint, 0xffffa169, 0xffb29aff, 0xffff749c, 0xff75cbff, 0xffffe175};
  static final int[] order = {0, 2, 4, 5, 7, 9, 11, 12, 1, 3, 6, 8, 10};
  static final String[] names = {
      "C4", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B", "C5"};
  static class Finger {
    int id, key = -1, color;
    ArrayList<PointF> trail = new ArrayList<>();
    Finger(int n) {
      id = n;
      color = colors[(id - 1) % colors.length];
    }
  }
  class Keys extends View {
    Map<Integer, Finger> live = new HashMap<>();
    ArrayList<Finger> past = new ArrayList<>();
    ArrayList<String> history = new ArrayList<>();
    Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    AudioTrack[] voices = new AudioTrack[13];
    RectF[] notes = new RectF[13];
    RectF reset = new RectF();
    int serial, peak;
    float unit, w, h, pad, top, board, bottom;
    PrintWriter log;
    File request = new File(getFilesDir(), "reset");
    // A recurring main-thread timer makes Espresso wait for the next reset
    // check whenever it falls inside the idle detector's lookahead window.
    boolean resetPending;
    final android.os.FileObserver resetObserver = new android.os.FileObserver(
        getFilesDir().getAbsolutePath(), android.os.FileObserver.CREATE | android.os.FileObserver.MOVED_TO) {
      @Override
      public void onEvent(int event, String path) {
        if ("reset".equals(path))
          post(Keys.this::requestReset);
      }
    };

    void requestReset() {
      resetPending = request.exists();
      if (resetPending && live.isEmpty()) {
        clear();
        resetPending = !request.delete();
      }
    }

    Keys() {
      super(Main.this);
      setBackgroundColor(ink);
      for (int k = 0; k < 13; k++) {
        short[] buf = new short[44100 * 6];
        double omega = 2 * Math.PI * 261.625565 * Math.pow(2, k / 12.0);
        for (int i = 0; i < buf.length; i++) {
          double t = i / 44100., a = t * omega;
          double wave = Math.sin(a) + .32 * Math.sin(2.002 * a) * Math.exp(-2 * t)
              + .16 * Math.sin(3.01 * a) * Math.exp(-4 * t);
          buf[i] = (short) (3100 * wave * Math.min(1, t * 180) * Math.exp(-1.15 * t));
        }
        AudioTrack v =
            new AudioTrack.Builder()
                .setAudioAttributes(
                    new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).build())
                .setAudioFormat(new AudioFormat.Builder()
                        .setSampleRate(44100)
                        .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                        .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                        .build())
                .setBufferSizeInBytes(buf.length * 2)
                .setTransferMode(AudioTrack.MODE_STATIC)
                .build();
        v.write(buf, 0, buf.length);
        voices[k] = v;
      }
      clear();
      resetObserver.startWatching();
      requestReset();
    }
    void clear() {
      for (AudioTrack v : voices) v.stop();
      serial = peak = 0;
      past.clear();
      history.clear();
      live.clear();
      if (log != null)
        log.close();
      try {
        log = new PrintWriter(new File(getFilesDir(), "events.ndjson"));
      } catch (IOException e) {
        throw new RuntimeException(e);
      }
      invalidate();
    }
    @Override
    protected void onSizeChanged(int width, int height, int ow, int oh) {
      unit = Math.min(
          getResources().getDisplayMetrics().density, Math.min(width / 350f, height / 650f));
      w = width;
      h = height;
      pad = .05f * w;
      top = 55 * unit;
      bottom = h - 54 * unit;
      board = top + (bottom - top) * .51f;
      reset.set(w - pad - 82 * unit, top, w - pad, top + 38 * unit);
      float u = (w - 2 * pad) / 8;
      JSONArray points = new JSONArray();
      try (PrintWriter f = new PrintWriter(new File(getFilesDir(), "layout.json"))) {
        for (int j = 0; j < 8; j++) {
          float x = pad + j * u;
          notes[order[j]] = new RectF(x + unit, board, x + u - unit, bottom);
          points.put(new JSONObject()
                  .put("x", (int) (x + u / 2))
                  .put("y", (int) (board + (bottom - board) * .78)));
          if (j != 2 && j < 6)
            notes[order[j] + 1] =
                new RectF(x + .69f * u, board, x + 1.31f * u, board + .57f * (bottom - board));
        }
        f.println(new JSONObject().put("width", width).put("height", height).put("points", points));
      } catch (Exception e) {
        throw new RuntimeException(e);
      }
    }
    void sample(MotionEvent e, int i, String phase) {
      float x = e.getX(i), y = e.getY(i);
      int token = e.getPointerId(i), k = -1;
      for (int j = 12; j >= 0; j--)
        if (notes[order[j]].contains(x, y)) {
          k = order[j];
          break;
        }
      if (phase.equals("began")) {
        if (live.isEmpty() && reset.contains(x, y)) {
          clear();
          return;
        }
        live.put(token, new Finger(++serial));
      }
      Finger c = live.get(token);
      if (c == null)
        return;
      c.trail.add(new PointF(x, y));
      boolean end = phase.equals("ended") || phase.equals("cancelled");
      if (end) {
        live.remove(token);
        past.add(c);
        if (past.size() > 6)
          past.remove(0);
      }
      peak = Math.max(peak, live.size());
      int old = c.key;
      c.key = end ? -1 : k;
      if (old != c.key) {
        boolean held = false;
        for (Finger a : live.values())
          if (a.key == old)
            held = true;
        if (old >= 0 && !held)
          voices[old].stop();
        if (c.key >= 0) {
          AudioTrack v = voices[k];
          v.stop();
          v.reloadStaticData();
          v.play();
        }
      }
      String n = k < 0 ? "·" : names[k];
      if (!phase.equals("moved") || old != k) {
        history.add(0, "#" + c.id + "  " + phase.toUpperCase(Locale.ROOT) + "  " + n);
        if (history.size() > 6)
          history.remove(6);
      }
      try {
        log.println(new JSONObject()
                .put("id", c.id)
                .put("t", e.getEventTime() / 1000.0)
                .put("receivedMs", android.os.SystemClock.uptimeMillis())
                .put("x", x)
                .put("y", y)
                .put("phase", phase)
                .put("key", n)
                .put("active", live.size()));
      } catch (Exception ex) {
        throw new RuntimeException(ex);
      }
    }
    @Override
    public boolean onTouchEvent(MotionEvent e) {
      int a = e.getActionMasked();
      if (a == MotionEvent.ACTION_MOVE || a == MotionEvent.ACTION_CANCEL) {
        for (int i = 0; i < e.getPointerCount(); i++)
          sample(e, i, a == MotionEvent.ACTION_MOVE ? "moved" : "cancelled");
      } else
        sample(e, e.getActionIndex(),
            a == MotionEvent.ACTION_DOWN || a == MotionEvent.ACTION_POINTER_DOWN ? "began"
                                                                                 : "ended");
      log.flush();
      if (resetPending && live.isEmpty())
        requestReset();
      invalidate();
      return true;
    }
    void text(
        Canvas g, String s, float x, float y, float size, int col, boolean center, boolean bold) {
      paint.setColor(col);
      paint.setTextSize(size * unit);
      paint.setTypeface(bold ? Typeface.DEFAULT_BOLD : Typeface.MONOSPACE);
      paint.setTextAlign(center ? Paint.Align.CENTER : Paint.Align.LEFT);
      g.drawText(s, x, y - paint.ascent(), paint);
    }
    void box(Canvas g, RectF r, int col, float radius) {
      paint.setColor(col);
      g.drawRoundRect(r, radius * unit, radius * unit, paint);
    }
    @Override
    protected void onDraw(Canvas g) {
      float u = unit, a = board - top;
      text(g, "Touch Lab", pad, top, 28, Color.WHITE, false, true);
      box(g, reset, 0xff292d40, 19);
      text(g, "Reset", reset.centerX(), top + 9 * u, 15, Color.WHITE, true, true);
      text(g, "POLYPHONIC  /  01", pad, top + 39 * u, 11, mint, false, false);
      text(g, live.size() + "   ACTIVE     " + peak + "   PEAK", pad, top + a * .27f, 12, mist,
          false, false);
      TreeSet<Integer> playing = new TreeSet<>();
      for (Finger c : live.values())
        if (c.key >= 0)
          playing.add(c.key);
      String chord = "";
      for (int k : playing) chord += names[k] + "  ";
      text(g, chord.isEmpty() ? "Play a chord" : chord, pad, top + a * .27f + 22 * u, 23,
          Color.WHITE, false, true);
      float l = w - pad - 151 * u, b = top + .56f * a;
      box(g, new RectF(pad, b, w - pad, board - 16 * u), 0xff1c2032, 16);
      for (float x = pad + 14 * u; x < l; x += 18 * u)
        for (float y = b + 36 * u; y < board - 24 * u; y += 18 * u) {
          paint.setColor(0xff393f58);
          g.drawCircle(x, y, u, paint);
        }
      box(g, new RectF(l, b, w - pad, board - 16 * u), 0xff24283c, 12);
      text(g, "TOUCH  /  XY", pad + 12 * u, b + 10 * u, 11, mint, false, false);
      text(g, "EVENTS", l + 12 * u, b + 10 * u, 11, mist, false, false);
      for (int i = 0; i < history.size() && b + (60 + i * 17) * u < board; i++)
        text(g, history.get(i), l + 12 * u, b + (28 + i * 17) * u, 10, Color.WHITE, false, false);
      for (int j = 0; j < 13; j++) {
        int k = order[j];
        RectF r = new RectF(notes[k]);
        int col = j < 8 ? 0xfff4f3fc : 0xff26293a;
        for (Finger c : live.values())
          if (c.key == k)
            col = c.color;
        box(g, r, j < 8 ? 0xff989db9 : Color.BLACK, 8);
        r.bottom -= 7 * u;
        box(g, r, col, 8);
        if (j < 8)
          text(g, names[k], r.centerX(), bottom - 38 * u, 13, ink, true, true);
      }
      ArrayList<Finger> all = new ArrayList<>(past);
      all.addAll(live.values());
      for (Finger c : all) {
        boolean on = live.containsValue(c);
        paint.setColor(c.color);
        paint.setAlpha(on ? 255 : 135);
        paint.setStrokeWidth(4 * u);
        PointF prev = null;
        float x = 0, y = 0, px = 0, py = 0;
        for (PointF p : c.trail) {
          x = pad + 10 * u + p.x / w * (l - pad - 20 * u);
          y = b + 30 * u + p.y / h * (board - b - 56 * u);
          if (prev != null) {
            g.drawLine(prev.x, prev.y, p.x, p.y, paint);
            g.drawLine(px, py, x, y, paint);
          }
          prev = p;
          px = x;
          py = y;
        }
        g.drawCircle(x, y, 5 * u, paint);
        if (on)
          paint.setColor(ink);
        g.drawCircle(prev.x, prev.y, (on ? 15 : 6) * u, paint);
        if (on)
          text(g, "" + c.id, prev.x, prev.y - 9 * u, 15, c.color, true, true);
      }
    }
  }
}
