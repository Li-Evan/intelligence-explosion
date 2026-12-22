// Safari's engine with no window: load the page, run scripts, save what it draws.
// usage: wk <url> <outdir> <width> <height> <js file>      the js file returns a JSON string; every value that starts with data:image is saved as a png
import Cocoa
import WebKit
final class T: NSObject, WKNavigationDelegate, WKScriptMessageHandler {
  let web: WKWebView, out: URL, js: String
  init(url: URL, out: URL, size: NSSize, js: String) {
    let c = WKWebViewConfiguration(); self.out = out; self.js = js
    let log = "self.requestAnimationFrame=f=>setTimeout(()=>f(performance.now()),16);self.cancelAnimationFrame=clearTimeout;Object.defineProperty(document,'hidden',{get:()=>false});Object.defineProperty(document,'visibilityState',{get:()=>'visible'});addEventListener('error',e=>webkit.messageHandlers.log.postMessage('ERROR '+e.message+' '+(e.filename||'')+':'+e.lineno));addEventListener('unhandledrejection',e=>webkit.messageHandlers.log.postMessage('REJECT '+(e.reason&&e.reason.stack||e.reason)));for(const k of['error','warn'])console[k]=(...a)=>webkit.messageHandlers.log.postMessage(k+' '+a.join(' '));"
    web = WKWebView(frame: NSRect(origin: .zero, size: size), configuration: c)
    super.init()
    c.userContentController.add(self, name: "log")
    web.configuration.userContentController.addUserScript(WKUserScript(source: log, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    web.navigationDelegate = self
    if url.isFileURL { web.loadFileURL(url, allowingReadAccessTo: url.deletingLastPathComponent()) } else { web.load(URLRequest(url: url)) }
  }
  func userContentController(_ u: WKUserContentController, didReceive m: WKScriptMessage) { print("[page]", m.body) }
  func webView(_ w: WKWebView, didFail n: WKNavigation!, withError e: Error) { print("fail", e); exit(1) }
  func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) { print("fail", e); exit(1) }
  func webView(_ w: WKWebView, didCommit n: WKNavigation!) { print("committed") }
  func webViewWebContentProcessDidTerminate(_ w: WKWebView) { print("page process died"); exit(3) }
  func webView(_ w: WKWebView, didFinish n: WKNavigation!) {
    print("finished loading")
    w.callAsyncJavaScript(js, arguments: [:], in: nil, in: .page) { r in
      switch r {
      case .failure(let e): print("script failed:", (e as NSError).userInfo["WKJavaScriptExceptionMessage"] ?? e); exit(1)
      case .success(let v):
        guard let s = v as? String, let d = try? JSONSerialization.jsonObject(with: Data(s.utf8)) as? [String: Any] else { print("result:", v); exit(0) }
        for (k, x) in d.sorted(by: { $0.key < $1.key }) {
          if let t = x as? String, t.hasPrefix("data:image"), let b = Data(base64Encoded: String(t.split(separator: ",")[1])) { try? b.write(to: self.out.appendingPathComponent(k + ".png")); print("saved", k + ".png", b.count) } else { print(k + ":", x) }
        }
        let c = WKSnapshotConfiguration(); c.afterScreenUpdates = false
        w.takeSnapshot(with: c) { img, e in
          if let img, let t = img.tiffRepresentation, let r = NSBitmapImageRep(data: t), let p = r.representation(using: .png, properties: [:]) { try? p.write(to: self.out.appendingPathComponent("snapshot.png")); print("saved snapshot.png", p.count) } else { print("no snapshot", e ?? "") }
          exit(0)
        }
      }
    }
  }
}
setbuf(stdout, nil)
let a = CommandLine.arguments, app = NSApplication.shared
app.setActivationPolicy(.prohibited)
let u = a[1].hasPrefix("/") ? URL(fileURLWithPath: a[1]) : URL(string: a[1])!
let t = T(url: u, out: URL(fileURLWithPath: a[2]), size: NSSize(width: Double(a[3])!, height: Double(a[4])!), js: try! String(contentsOfFile: a[5], encoding: .utf8))
DispatchQueue.main.asyncAfter(deadline: .now() + 170) { print("time is up"); exit(2) }
app.run()
