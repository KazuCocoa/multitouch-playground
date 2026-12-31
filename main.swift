import AVFoundation
import UIKit

class Synth {
  let engine = AVAudioEngine()
  let format = AVAudioFormat(standardFormatWithSampleRate: 44100, channels: 1)!
  var voices = [AVAudioPlayerNode]()
  var buffers = [AVAudioPCMBuffer]()
  init() {
    for key in 0...12 {
      let node = AVAudioPlayerNode()
      engine.attach(node)
      engine.connect(node, to: engine.mainMixerNode, format: format)
      voices.append(node)
      let b = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: 44100 * 6)!
      b.frameLength = b.frameCapacity
      let omega = 2 * Double.pi * 261.625565 * pow(2, Double(key) / 12)
      for i in 0..<Int(b.frameLength) {
        let t = Double(i) / 44100
        let a = t * omega
        let wave = sin(a) + 0.32 * sin(2.002 * a) * exp(-2 * t) + 0.16 * sin(3.01 * a) * exp(-4 * t)
        b.floatChannelData![0][i] = Float(0.095 * wave * min(1, t * 180) * exp(-1.15 * t))
      }
      buffers.append(b)
    }
    try? AVAudioSession.sharedInstance().setCategory(.playback, options: .mixWithOthers)
    try? engine.start()
  }
  func play(_ k: Int) {
    if !engine.isRunning { try? engine.start() }
    guard engine.isRunning else { return }
    voices[k].stop()
    voices[k].scheduleBuffer(buffers[k])
    voices[k].play()
  }
}
func color(_ n: Int) -> UIColor {
  UIColor(
    red: CGFloat(n >> 16) / 255, green: CGFloat(n >> 8 & 255) / 255, blue: CGFloat(n & 255) / 255,
    alpha: 1)
}
let names = ["C4", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B", "C5"]
let white = [0, 2, 4, 5, 7, 9, 11, 12]
let ink = color(0x10121E)
let mist = color(0xA9B0CA)
let mint = color(0x63F2CA)
let palette = [
  mint, color(0xFFA169), color(0xB29AFF), color(0xFF749C), color(0x75CBFF), color(0xFFE175),
]
let docs = URL.documentsDirectory
struct Contact {
  let id: Int
  var key: Int?
  var path: [CGPoint]
  var tint: UIColor { palette[(id - 1) % palette.count] }
}
class Keys: UIView {
  let synth = Synth()
  var live = [ObjectIdentifier: Contact](), past = [Contact](), history = [String]()
  var serial = 0, peak = 0
  let log = docs.appending(path: "events.ndjson")
  var file: FileHandle!
  var w: CGFloat { bounds.width }
  var h: CGFloat { bounds.height }
  var pad: CGFloat { min(w * 0.05, 40) }
  var top: CGFloat { safeAreaInsets.top + 16 }
  var bottom: CGFloat { h - safeAreaInsets.bottom - 20 }
  var wide: Bool { w > 600 }
  var board: CGRect {
    CGRect(
      x: pad, y: top + (bottom - top) * 0.51, width: w - 2 * pad, height: (bottom - top) * 0.49)
  }
  var reset: CGRect { CGRect(x: w - pad - 82, y: top, width: 82, height: 38) }
  func rect(_ k: Int) -> CGRect {
    let u = board.width / 8
    if let i = white.firstIndex(of: k) {
      return CGRect(
        x: pad + CGFloat(i) * u + 1.5, y: board.minY, width: u - 3, height: board.height)
    }
    return CGRect(
      x: pad + (CGFloat(white.firstIndex(of: k - 1)!) + 0.69) * u, y: board.minY, width: u * 0.62,
      height: board.height * 0.57)
  }
  func note(_ p: CGPoint) -> Int? {
    [1, 3, 6, 8, 10].first { rect($0).contains(p) } ?? white.first { rect($0).contains(p) }
  }
  func clear() {
    for n in synth.voices { n.stop() }
    live.removeAll()
    past = []
    history = []
    serial = 0
    peak = 0
    try? file?.close()
    try! Data().write(to: log, options: .atomic)
    file = try! FileHandle(forWritingTo: log)
    setNeedsDisplay()
  }
  override init(frame: CGRect) {
    super.init(frame: frame)
    backgroundColor = ink
    isMultipleTouchEnabled = true
    clear()
    Timer.scheduledTimer(withTimeInterval: 0.05, repeats: true) { [weak self] _ in
      let f = docs.appending(path: "reset")
      if FileManager.default.fileExists(atPath: f.path), self?.live.isEmpty == true {
        self?.clear()
        try? FileManager.default.removeItem(at: f)
      }
    }
  }
  required init?(coder: NSCoder) { fatalError() }
  override func layoutSubviews() {
    super.layoutSubviews()
    let layout: [String: Any] = [
      "width": w, "height": h, "audio": synth.engine.isRunning,
      "points": white.map {
        ["x": Int(rect($0).midX), "y": Int(board.minY + board.height * 0.78)]
      },
    ]
    try? JSONSerialization.data(withJSONObject: layout).write(
      to: docs.appending(path: "layout.json"), options: .atomic)
    setNeedsDisplay()
  }
  func update(_ touches: Set<UITouch>, _ phase: String) {
    for touch in touches.sorted(by: { $0.location(in: self).x < $1.location(in: self).x }) {
      let p = touch.location(in: self)
      let token = ObjectIdentifier(touch)
      if phase == "began" {
        if reset.contains(p) && live.isEmpty {
          clear()
          continue
        }
        serial += 1
        live[token] = Contact(id: serial, path: [])
      }
      guard var c = live[token] else { continue }
      let end = phase == "ended" || phase == "cancelled"
      let old = c.key
      c.path.append(p)
      c.key = end ? nil : note(p)
      if end {
        live[token] = nil
        past.append(c)
        past = Array(past.suffix(6))
      } else {
        live[token] = c
      }
      if old != c.key {
        if let k = old, !live.values.contains(where: { $0.key == k }) { synth.voices[k].stop() }
        if let k = c.key { synth.play(k) }
      }
      peak = max(peak, live.count)
      let n = note(p).map { names[$0] } ?? "·"
      let row: [String: Any] = [
        "id": c.id, "x": p.x, "y": p.y, "t": touch.timestamp, "phase": phase, "key": n,
        "active": live.count,
      ]
      file.write((try! JSONSerialization.data(withJSONObject: row)) + Data([10]))
      if phase != "moved" || old != c.key {
        history.insert("#\(c.id)  \(phase.uppercased())  \(n)", at: 0)
        history = Array(history.prefix(6))
      }
    }
    setNeedsDisplay()
  }
  override func touchesBegan(_ t: Set<UITouch>, with e: UIEvent?) { update(t, "began") }
  override func touchesMoved(_ t: Set<UITouch>, with e: UIEvent?) { update(t, "moved") }
  override func touchesEnded(_ t: Set<UITouch>, with e: UIEvent?) { update(t, "ended") }
  override func touchesCancelled(_ t: Set<UITouch>, with e: UIEvent?) { update(t, "cancelled") }
  override func draw(_ dirty: CGRect) {
    func box(_ r: CGRect, _ c: UIColor, _ radius: CGFloat = 12) {
      c.setFill()
      UIBezierPath(roundedRect: r, cornerRadius: radius).fill()
    }
    func label(
      _ s: String, _ x: CGFloat, _ y: CGFloat, _ size: CGFloat, _ c: UIColor,
      _ center: Bool = false, _ bold: Bool = false
    ) {
      let f =
        bold
        ? UIFont.systemFont(ofSize: size, weight: .bold)
        : UIFont.monospacedSystemFont(ofSize: size, weight: .medium)
      let a: [NSAttributedString.Key: Any] = [.font: f, .foregroundColor: c]
      (s as NSString).draw(
        at: CGPoint(x: x - (center ? (s as NSString).size(withAttributes: a).width / 2 : 0), y: y),
        withAttributes: a)
    }
    let a = board.minY - top
    let compact = a < 240
    label("Touch Lab", pad, top, wide ? 36 : 28, .white, false, true)
    box(reset, color(0x292D40), 19)
    label("Reset", reset.midX, top + 10, 15, .white, true, true)
    if !compact {
      label("POLYPHONIC   /   01", pad, top + 49, 12, mint)
      let y = top + a * 0.32
      label("\(live.count)   ACTIVE     \(peak)   PEAK", pad, y, wide ? 16 : 12, mist)
      let keys = Set(live.values.compactMap { $0.key }).sorted()
      label(
        keys.isEmpty ? "Play a chord" : keys.map { names[$0] }.joined(separator: "  "), pad, y + 25,
        wide ? 38 : 23, .white, false, true)
      let r = CGRect(x: pad, y: top + a * 0.59, width: board.width, height: a * 0.35)
      box(r, color(0x1C2032), 19)
      for x in stride(from: r.minX + 16, to: r.maxX - 10, by: 18) {
        for y in stride(from: r.minY + 16, to: r.maxY - 10, by: 18) {
          box(CGRect(x: x, y: y, width: 2, height: 2), color(0x393F58), 1)
        }
      }
      label("TOUCH  /  XY", r.minX + 15, r.minY + 13, 11, mint)
      let x = r.maxX - (wide ? 210 : 151)
      for c in past + Array(live.values) {
        func project(_ p: CGPoint) -> CGPoint {
          CGPoint(
            x: r.minX + 12 + p.x / w * (x - r.minX - 24), y: r.minY + 32 + p.y / h * (r.height - 44)
          )
        }
        let path = UIBezierPath()
        path.move(to: project(c.path.first!))
        for pt in c.path { path.addLine(to: project(pt)) }
        let t = c.tint.withAlphaComponent(live.values.contains { $0.id == c.id } ? 1 : 0.45)
        t.setStroke()
        path.lineWidth = 3
        path.stroke()
        let q = project(c.path.last!)
        box(CGRect(x: q.x - 5, y: q.y - 5, width: 10, height: 10), t, 5)
      }
      box(CGRect(x: x, y: r.minY, width: r.maxX - x, height: r.height), color(0x24283C))
      label("EVENTS", x + 14, r.minY + 12, 11, mist)
      for (i, s) in history.prefix(max(0, Int((r.height - 34) / 20))).enumerated() {
        label(s, x + 14, r.minY + 32 + CGFloat(i) * 20, wide ? 14 : 10, .white)
      }
    } else {
      label("\(live.count) ACTIVE", w / 2, top + 13, 13, mint, true)
    }
    for k in white + [1, 3, 6, 8, 10] {
      let r = rect(k)
      let light = white.contains(k)
      let finger = live.values.first { $0.key == k }
      box(r, light ? color(0x989DB9) : .black, 8)
      box(
        r.insetBy(dx: 0, dy: 0).divided(
          atDistance: r.height - (finger == nil ? 8 : 3), from: .minYEdge
        ).slice, finger?.tint ?? (light ? color(0xF4F3FC) : color(0x26293A)), 8)
      if light { label(names[k], r.midX, r.maxY - 39, wide ? 18 : 13, ink, true, true) }
    }
    for c in past + Array(live.values) {
      let active = c.key != nil || live.values.contains { $0.id == c.id }
      let path = UIBezierPath()
      path.move(to: c.path.first!)
      for p in c.path { path.addLine(to: p) }
      c.tint.withAlphaComponent(active ? 1 : 0.5).setStroke()
      path.lineWidth = 5
      path.stroke()
      let p = c.path.last!
      let d: CGFloat = wide ? 44 : 30
      let r = CGRect(x: p.x - d / 2, y: p.y - d / 2, width: d, height: d)
      if active {
        box(r, ink, d / 2)
        label("\(c.id)", p.x, p.y - 9, 15, c.tint, true, true)
      } else {
        box(r.insetBy(dx: 9, dy: 9), c.tint.withAlphaComponent(0.5))
      }
    }
  }
}
class VC: UIViewController {
  override func loadView() { view = Keys(frame: .zero) }
  override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }
}
class Delegate: UIResponder, UIApplicationDelegate {
  func application(
    _ application: UIApplication,
    configurationForConnecting session: UISceneSession,
    options connectionOptions: UIScene.ConnectionOptions
  ) -> UISceneConfiguration {
    let configuration = UISceneConfiguration(name: nil, sessionRole: session.role)
    configuration.delegateClass = SceneDelegate.self
    return configuration
  }
}

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
  var window: UIWindow?

  func scene(
    _ scene: UIScene, willConnectTo session: UISceneSession,
    options connectionOptions: UIScene.ConnectionOptions
  ) {
    guard let windowScene = scene as? UIWindowScene else { return }
    let window = UIWindow(windowScene: windowScene)
    window.rootViewController = VC()
    self.window = window
    window.makeKeyAndVisible()
  }
}
UIApplicationMain(CommandLine.argc, CommandLine.unsafeArgv, nil, NSStringFromClass(Delegate.self))
