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
  static final int[] whites = {0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23, 24, 26, 28, 29, 31, 33, 35, 36};
  static final int[] blacks = {1, 3, 6, 8, 10, 13, 15, 18, 20, 22, 25, 27, 30, 32, 34};
  static final String[] names = {
      "C3", "C♯3", "D3", "D♯3", "E3", "F3", "F♯3", "G3", "G♯3", "A3", "A♯3", "B3",
      "C4", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B", "C5",
      "C♯5", "D5", "D♯5", "E5", "F5", "F♯5", "G5", "G♯5", "A5", "A♯5", "B5", "C6"};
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
    AudioTrack[] voices = new AudioTrack[names.length];
    RectF[] notes = new RectF[names.length];
    RectF reset = new RectF(), range = new RectF();
    int octaves = 1;
    int firstKey() { return octaves == 3 ? 0 : 12; }
    int whiteCount, blackCount;
    int keyAt(int index) {
      return index < whiteCount ? firstKey() + whites[index] : firstKey() + blacks[index - whiteCount];
    }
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
      for (int k = 0; k < names.length; k++) {
        short[] buf = new short[44100 * 6];
        double omega = 2 * Math.PI * 130.8127825 * Math.pow(2, k / 12.0);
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
      range.set(reset.left - 90 * unit, top, reset.left - 8 * unit, reset.bottom);
      layoutKeys();
    }

    void layoutKeys() {
      int rows = w / unit < 610 && h > w ? octaves : 1;
      whiteCount = 7 * octaves + 1;
      blackCount = 5 * octaves;
      float rowHeight = (bottom - board - 10 * unit * (rows - 1)) / rows;
      for (int j = 0; j < whiteCount; j++) {
        int row = Math.min(j / 7, rows - 1);
        int rowKeys = rows == 1 ? whiteCount : (row == rows - 1 ? 8 : 7);
        float width = (w - 2 * pad) / rowKeys;
        float x = pad + (j - 7 * row) * width;
        float y = bottom - rowHeight - row * (rowHeight + 10 * unit);
        int key = keyAt(j);
        notes[key] = new RectF(x + unit, y, x + width - unit, y + rowHeight);
        if (j + 1 < whiteCount && keyAt(j + 1) == key + 2)
          notes[key + 1] = new RectF(x + .69f * width, y, x + 1.31f * width, y + .57f * rowHeight);
      }
      publishLayout();
    }

    void publishLayout() {
      // Readers can poll during rotation or while switching octaves.
      File temp = new File(getFilesDir(), "layout.tmp");
      try {
        JSONArray points = new JSONArray(), chromatic = new JSONArray();
        for (int j = 0; j < whiteCount; j++)
          points.put(point(notes[keyAt(j)]));
        for (int k = firstKey(); k <= firstKey() + 12 * octaves; k++)
          chromatic.put(point(notes[k]).put("key", names[k]));
        JSONObject layout = new JSONObject().put("width", (int) w).put("height", (int) h)
            .put("range", point(range)).put("points", points).put("chromatic", chromatic);
        java.nio.file.Files.write(temp.toPath(), layout.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8));
        java.nio.file.Files.move(temp.toPath(), new File(getFilesDir(), "layout.json").toPath(),
            java.nio.file.StandardCopyOption.ATOMIC_MOVE);
      } catch (Exception e) {
        throw new RuntimeException(e);
      }
    }
    JSONObject point(RectF r) throws org.json.JSONException {
      return new JSONObject().put("x", (int) r.centerX()).put("y", (int) (r.top + .78f * r.height()));
    }

    void sample(MotionEvent e, int i, String phase) {
      float x = e.getX(i), y = e.getY(i);
      int token = e.getPointerId(i), k = -1;
      for (int j = whiteCount + blackCount - 1; j >= 0; j--)
        if (notes[keyAt(j)].contains(x, y)) {
          k = keyAt(j);
          break;
        }
      if (phase.equals("began")) {
        if (live.isEmpty() && range.contains(x, y)) {
          octaves = octaves % 3 + 1;
          past.clear();
          layoutKeys();
          invalidate();
          return;
        }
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
      box(g, range, octaves > 1 ? mint : 0xff292d40, 19);
      text(g, octaves + " OCT", range.centerX(), top + 10 * u, 13,
          octaves > 1 ? ink : mint, true, true);
      box(g, reset, 0xff292d40, 19);
      text(g, "Reset", reset.centerX(), top + 9 * u, 15, Color.WHITE, true, true);
      text(g, "POLYPHONIC  /  " + names[firstKey()] + " – " + names[firstKey() + 12 * octaves], pad, top + 39 * u, 11, mint, false, false);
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
      for (int j = 0; j < whiteCount + blackCount; j++) {
        int k = keyAt(j);
        RectF r = new RectF(notes[k]);
        int col = j < whiteCount ? 0xfff4f3fc : 0xff26293a;
        for (Finger c : live.values())
          if (c.key == k)
            col = c.color;
        box(g, r, j < whiteCount ? 0xff989db9 : Color.BLACK, 8);
        r.bottom -= 7 * u;
        box(g, r, col, 8);
        if (j < whiteCount)
          text(g, names[k], r.centerX(), r.bottom - Math.min(31 * u, r.height() * .28f), 13, ink, true, true);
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
