// MICHI for Mac: the simulator in its own native window. The web build is inside the app and is
// served by the app itself (michi:// scheme), so it runs without a browser and without internet.
import AppKit
import IOKit.hid
import WebKit

let site = "https://michi-driving-sim.vercel.app"
let selfTest = CommandLine.arguments.contains("--selftest")
let web = Bundle.main.resourceURL!.appendingPathComponent("web")

final class Files: NSObject, WKURLSchemeHandler {
  static let types = [
    "html": "text/html; charset=utf-8", "js": "text/javascript", "css": "text/css", "json": "application/json", "svg": "image/svg+xml",
    "webp": "image/webp", "jpg": "image/jpeg", "png": "image/png", "glb": "model/gltf-binary", "wasm": "application/wasm", "mp4": "video/mp4", "mp3": "audio/mpeg",
    "txt": "text/plain; charset=utf-8", "woff2": "font/woff2",
  ]
  func webView(_ w: WKWebView, start task: WKURLSchemeTask) {
    let url = task.request.url!
    var file = web.appendingPathComponent(url.path).standardizedFileURL
    // Pages such as /drive are all index.html; files that do not exist are a real 404.
    if url.pathExtension.isEmpty { file = web.appendingPathComponent("index.html") }
    let data = file.path.hasPrefix(web.standardizedFileURL.path) ? try? Data(contentsOf: file) : nil
    let head = [
      "Content-Type": Files.types[file.pathExtension.lowercased()] ?? "application/octet-stream",
      "Content-Length": String(data?.count ?? 0), "Cache-Control": "no-cache",
    ]
    task.didReceive(HTTPURLResponse(url: url, statusCode: data == nil ? 404 : 200, httpVersion: "HTTP/1.1", headerFields: head)!)
    task.didReceive(data ?? Data())
    task.didFinish()
  }
  func webView(_ w: WKWebView, stop task: WKURLSchemeTask) {}
}

/// Racing wheels and pedals, read straight from USB (the web view leaves most of them out). The page gets
/// them as `window.__michiPads`, with axes numbered as in Chrome: X, Y, Z, Rx, Ry, Rz, slider, dial, wheel, hat.
final class Wheels {
  /// Makers of racing wheels: Logitech, Fanatec, Thrustmaster, MOZA, Simagic, HORI, PXN.
  static let vendors = [0x046d, 0x0eb7, 0x044f, 0x346e, 0x3670, 0x0f0d, 0x11ff]
  final class Device {
    let id: String
    var axes = [Double](repeating: 0, count: 16)
    var buttons = [Bool](repeating: false, count: 64)
    init(_ id: String) { self.id = id }
  }
  private let manager = IOHIDManagerCreate(kCFAllocatorDefault, IOOptionBits(kIOHIDOptionsTypeNone))
  private var devices: [IOHIDDevice: Device] = [:]
  private var changed = false
  private var quiet = 0

  func start(_ view: WKWebView) {
    let kinds = [kHIDUsage_GD_Joystick, kHIDUsage_GD_GamePad, kHIDUsage_GD_MultiAxisController]
    let match = Wheels.vendors.flatMap { v in kinds.map { [kIOHIDVendorIDKey: v, kIOHIDDeviceUsagePageKey: kHIDPage_GenericDesktop, kIOHIDDeviceUsageKey: $0] as [String: Any] } }
    IOHIDManagerSetDeviceMatchingMultiple(manager, match as CFArray)
    let me = Unmanaged.passUnretained(self).toOpaque()
    IOHIDManagerRegisterDeviceMatchingCallback(manager, { me, _, _, d in Unmanaged<Wheels>.fromOpaque(me!).takeUnretainedValue().add(d) }, me)
    IOHIDManagerRegisterDeviceRemovalCallback(manager, { me, _, _, d in
      let w = Unmanaged<Wheels>.fromOpaque(me!).takeUnretainedValue()
      w.devices[d] = nil
      w.changed = true
    }, me)
    IOHIDManagerRegisterInputValueCallback(manager, { me, _, _, v in Unmanaged<Wheels>.fromOpaque(me!).takeUnretainedValue().input(v) }, me)
    IOHIDManagerScheduleWithRunLoop(manager, CFRunLoopGetMain(), CFRunLoopMode.commonModes.rawValue)
    IOHIDManagerOpen(manager, IOOptionBits(kIOHIDOptionsTypeNone))
    let t = Timer(timeInterval: 1.0 / 60, repeats: true) { [weak self, weak view] _ in if let view { self?.send(view) } }
    RunLoop.main.add(t, forMode: .common)
  }

  private func add(_ d: IOHIDDevice) {
    let n = { (k: String) in (IOHIDDeviceGetProperty(d, k as CFString) as? Int) ?? 0 }
    let name = (IOHIDDeviceGetProperty(d, kIOHIDProductKey as CFString) as? String) ?? "Racing wheel"
    let dev = Device(name + String(format: " (Vendor: %04x Product: %04x)", n(kIOHIDVendorIDKey), n(kIOHIDProductIDKey)))
    devices[d] = dev
    // Where everything stands now, so a pedal at rest is known before it first moves.
    for case let e as IOHIDElement in (IOHIDDeviceCopyMatchingElements(d, nil, 0) as [AnyObject]?) ?? [] {
      let type = IOHIDElementGetType(e)
      guard type == kIOHIDElementTypeInput_Misc || type == kIOHIDElementTypeInput_Axis || type == kIOHIDElementTypeInput_Button else { continue }
      let seed = IOHIDValueCreateWithIntegerValue(kCFAllocatorDefault, e, 0, 0)
      var v = Unmanaged.passUnretained(seed)
      if IOHIDDeviceGetValue(d, e, &v) == kIOReturnSuccess { set(dev, e, IOHIDValueGetIntegerValue(v.takeUnretainedValue())) }
    }
    changed = true
  }

  private func input(_ v: IOHIDValue) {
    let e = IOHIDValueGetElement(v)
    guard let dev = devices[IOHIDElementGetDevice(e)] else { return }
    set(dev, e, IOHIDValueGetIntegerValue(v))
  }

  private func set(_ dev: Device, _ e: IOHIDElement, _ raw: CFIndex) {
    let page = Int(IOHIDElementGetUsagePage(e))
    let usage = Int(IOHIDElementGetUsage(e))
    if page == kHIDPage_Button, usage >= 1, usage <= dev.buttons.count {
      dev.buttons[usage - 1] = raw != 0
    } else {
      // Simulation page: accelerator, brake, clutch, steering of some pedal sets.
      let axis = page == kHIDPage_GenericDesktop ? usage - 0x30 : page == kHIDPage_Simulation ? [0xC4: 10, 0xC5: 11, 0xC6: 12, 0xC8: 13][usage] ?? -1 : -1
      let lo = Double(IOHIDElementGetLogicalMin(e)), hi = Double(IOHIDElementGetLogicalMax(e))
      guard axis >= 0, axis < dev.axes.count, hi > lo else { return }
      dev.axes[axis] = (Double(raw) - lo) / (hi - lo) * 2 - 1
    }
    changed = true
  }

  private func send(_ view: WKWebView) {
    quiet += 1
    // Also once a second without changes: the page may have been loaded anew.
    guard changed || (quiet >= 60 && !devices.isEmpty) else { return }
    changed = false
    quiet = 0
    let pads: [[String: Any]] = devices.values.map { d in ["id": d.id, "axes": d.axes.map { ($0 * 10000).rounded() / 10000 }, "buttons": d.buttons.map { ["pressed": $0, "value": $0 ? 1 : 0] as [String: Any] }] }
    guard let j = try? JSONSerialization.data(withJSONObject: pads) else { return }
    view.evaluateJavaScript("window.__michiPads=" + String(decoding: j, as: UTF8.self) + ";0")
  }
}

/// Driving keys the page has already used must not make the Mac beep.
final class QuietWindow: NSWindow {
  override func noResponder(for selector: Selector) {}
}

final class App: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate, WKScriptMessageHandler {
  var window: NSWindow!
  var view: WKWebView!
  let wheels = Wheels()

  func applicationDidFinishLaunching(_ n: Notification) {
    let c = WKWebViewConfiguration()
    c.setURLSchemeHandler(Files(), forURLScheme: "michi")
    c.userContentController.add(self, name: "cursor")
    c.mediaTypesRequiringUserActionForPlayback = []
    if #available(macOS 12.3, *) { c.preferences.isElementFullscreenEnabled = true }
    view = WKWebView(frame: .zero, configuration: c)
    view.navigationDelegate = self
    view.uiDelegate = self
    window = QuietWindow(contentRect: NSRect(x: 0, y: 0, width: 1360, height: 850), styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
    window.title = "MICHI 道"
    window.minSize = NSSize(width: 800, height: 560)
    window.collectionBehavior = .fullScreenPrimary
    window.backgroundColor = NSColor(red: 0.03, green: 0.05, blue: 0.1, alpha: 1)
    window.contentView = view
    window.center()
    window.setFrameAutosaveName("MICHI")
    window.makeKeyAndOrderFront(nil)
    window.makeFirstResponder(view)
    menu()
    wheels.start(view)
    view.load(URLRequest(url: URL(string: "michi://app/drive")!))
    if selfTest { test() } else { checkForUpdate() }
  }
  /// The page hides the pointer while driving; it always comes back when another app is in front.
  var pointerHidden = false
  func userContentController(_ u: WKUserContentController, didReceive m: WKScriptMessage) { if m.name == "cursor" { hidePointer(m.body as? Bool ?? false) } }
  func hidePointer(_ hide: Bool) {
    if hide == pointerHidden || (hide && !NSApp.isActive) { return }
    pointerHidden = hide
    if hide { NSCursor.hide() } else { NSCursor.unhide() }
  }
  func applicationDidResignActive(_ n: Notification) { hidePointer(false) }
  func webView(_ w: WKWebView, didStartProvisionalNavigation n: WKNavigation!) { hidePointer(false) }
  func applicationShouldTerminateAfterLastWindowClosed(_ a: NSApplication) -> Bool { true }

  func menu() {
    let bar = NSMenu()
    func add(_ title: String, _ items: [(String, Selector, String)]) {
      let m = NSMenu(title: title)
      for (t, s, k) in items { m.addItem(withTitle: t, action: s, keyEquivalent: k) }
      let i = NSMenuItem()
      i.submenu = m
      bar.addItem(i)
    }
    add("MICHI", [("Check for Updates…", #selector(openDownloads), ""), ("Hide MICHI", #selector(NSApplication.hide(_:)), "h"), ("Quit MICHI", #selector(NSApplication.terminate(_:)), "q")])
    add("Edit", [("Cut", #selector(NSText.cut(_:)), "x"), ("Copy", #selector(NSText.copy(_:)), "c"), ("Paste", #selector(NSText.paste(_:)), "v"), ("Select All", #selector(NSText.selectAll(_:)), "a")])
    add("View", [("Home", #selector(home), "0"), ("Reload", #selector(WKWebView.reload(_:)), "r"), ("Full Screen", #selector(NSWindow.toggleFullScreen(_:)), "f")])
    NSApp.mainMenu = bar
  }
  @objc func home() { view.load(URLRequest(url: URL(string: "michi://app/")!)) }
  @objc func openDownloads() { NSWorkspace.shared.open(URL(string: site + "/downloads")!) }

  /// Every update of MICHI rebuilds the apps; tell the player when this copy is older (nothing is sent).
  func checkForUpdate() {
    struct V: Decodable { let commit: String; let built: String }
    guard let mine = try? JSONDecoder().decode(V.self, from: Data(contentsOf: web.appendingPathComponent("app-version.json"))) else { return }
    var r = URLRequest(url: URL(string: site + "/downloads/version.json")!)
    r.cachePolicy = .reloadIgnoringLocalCacheData
    URLSession.shared.dataTask(with: r) { d, _, _ in
      guard let d, let live = try? JSONDecoder().decode(V.self, from: d), live.commit != mine.commit, live.built > mine.built else { return }
      DispatchQueue.main.async {
        let a = NSAlert()
        a.messageText = "A new version of MICHI is available / 新しいバージョンがあります"
        a.addButton(withTitle: "Download / ダウンロード")
        a.addButton(withTitle: "Later / あとで")
        a.beginSheetModal(for: self.window) { if $0 == .alertFirstButtonReturn { self.openDownloads() } }
      }
    }.resume()
  }

  // Links to other sites open in the browser; exported reports go to a file the player chooses.
  func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler done: @escaping (WKNavigationActionPolicy) -> Void) {
    if a.shouldPerformDownload { return done(.download) }
    if let u = a.request.url, ["http", "https", "mailto"].contains(u.scheme ?? "") {
      NSWorkspace.shared.open(u)
      return done(.cancel)
    }
    done(.allow)
  }
  func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures f: WKWindowFeatures) -> WKWebView? {
    if let u = a.request.url, ["http", "https", "mailto"].contains(u.scheme ?? "") { NSWorkspace.shared.open(u) } else { w.load(a.request) }
    return nil
  }
  func webView(_ w: WKWebView, navigationAction a: WKNavigationAction, didBecome d: WKDownload) { d.delegate = self }
  func download(_ d: WKDownload, decideDestinationUsing r: URLResponse, suggestedFilename name: String, completionHandler done: @escaping (URL?) -> Void) {
    let p = NSSavePanel()
    p.nameFieldStringValue = name
    p.beginSheetModal(for: window) { ok in
      if ok == .OK, let u = p.url { try? FileManager.default.removeItem(at: u) }
      done(ok == .OK ? p.url : nil)
    }
  }
  func webView(_ w: WKWebView, runJavaScriptConfirmPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo, completionHandler done: @escaping (Bool) -> Void) {
    let a = NSAlert()
    a.messageText = m
    a.addButton(withTitle: "OK")
    a.addButton(withTitle: "Cancel")
    done(a.runModal() == .alertFirstButtonReturn)
  }

  /// `MICHI --selftest [picture.png]`: start a drive, hold the accelerator, check that the 3-D view and
  /// the model files work, print the result (and save what is on screen).
  func test() {
    let prepare = "sessionStorage.setItem('michi.inDrive','1'); location.href='michi://app/drive'"
    let check = """
      const c=[...document.querySelectorAll('canvas')].sort((a,b)=>b.width-a.width)[0];
      const s=await Promise.all(['/vehicles/prius/model.glb','/people/motion.json','/props/sakura.glb','/nothing.glb'].map(u=>fetch(u).then(r=>r.status)));
      localStorage.setItem('t','1'); const stored=localStorage.getItem('t'); localStorage.removeItem('t');
      return JSON.stringify({canvas:c?c.width+'x'+c.height:null,webgl:!!(c&&(c.getContext('webgl2'))),files:s,storage:stored,hud:/km\\/h/.test(document.body.innerText)});
      """
    DispatchQueue.main.asyncAfter(deadline: .now() + 4) { self.view.evaluateJavaScript(prepare) }
    DispatchQueue.main.asyncAfter(deadline: .now() + 13) {
      self.view.evaluateJavaScript("window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW',key:'w',bubbles:true}));0")
    }
    DispatchQueue.main.asyncAfter(deadline: .now() + 18) {
      self.view.callAsyncJavaScript(check, arguments: [:], in: nil, in: .page) { r in
        var ok = false
        if case .success(let v) = r, let s = v as? String {
          print(s)
          ok = s.contains("\"webgl\":true") && s.contains("[200,200,200,404]") && s.contains("\"hud\":true")
        } else { print(r) }
        print(ok ? "SELFTEST OK" : "SELFTEST FAILED")
        guard let i = CommandLine.arguments.firstIndex(of: "--selftest"), i + 1 < CommandLine.arguments.count else { exit(ok ? 0 : 1) }
        self.view.takeSnapshot(with: nil) { image, _ in
          if let t = image?.tiffRepresentation, let png = NSBitmapImageRep(data: t)?.representation(using: .png, properties: [:]) {
            try? png.write(to: URL(fileURLWithPath: CommandLine.arguments[i + 1]))
          }
          exit(ok ? 0 : 1)
        }
      }
    }
  }
}

let app = NSApplication.shared
app.setActivationPolicy(.regular)
let delegate = App()
app.delegate = delegate
if !selfTest { app.activate(ignoringOtherApps: true) }
app.run()
