import UIKit
import WebKit

// Granit-App fuers iPhone: zeigt die Granit-Web-App und kann den Granit-Pack an Minecraft uebergeben.
let appURL = URL(string: "https://dcl.tailafcfe1.ts.net:8443/app/")!

@main
class AppDelegate: UIResponder, UIApplicationDelegate {
    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        window = UIWindow(frame: UIScreen.main.bounds)
        window?.rootViewController = WebController()
        window?.makeKeyAndVisible()
        return true
    }
}

class WebController: UIViewController, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler, UIDocumentInteractionControllerDelegate {
    private var web: WKWebView!
    private var doc: UIDocumentInteractionController?
    private var importing = false

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }

    override func loadView() {
        let cfg = WKWebViewConfiguration()
        cfg.applicationNameForUserAgent = "GranitApp/iOS"
        cfg.userContentController.add(WeakHandler(self), name: "granit")
        web = WKWebView(frame: .zero, configuration: cfg)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.isOpaque = false
        web.backgroundColor = UIColor(red: 0.067, green: 0.071, blue: 0.078, alpha: 1)
        web.scrollView.backgroundColor = web.backgroundColor
        web.allowsBackForwardNavigationGestures = false
        view = web
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        web.load(URLRequest(url: appURL))
    }

    // Nachrichten aus der Web-App: window.webkit.messageHandlers.granit.postMessage({action: 'importPack'})
    func userContentController(_ ucc: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.request.url?.host == appURL.host,
              let body = message.body as? [String: Any], let action = body["action"] as? String else { return }
        switch action {
        case "importPack": importPack()
        case "reload": web.load(URLRequest(url: appURL))
        default: break
        }
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { return decisionHandler(.cancel) }
        if url.host == appURL.host || url.scheme == "about" {
            if url.pathExtension == "mcaddon" { importPack(); return decisionHandler(.cancel) }
            return decisionHandler(.allow)
        }
        // fremde Links in Safari
        UIApplication.shared.open(url)
        decisionHandler(.cancel)
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { showOffline() }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url { UIApplication.shared.open(url) }
        return nil
    }

    // Bestaetigungen aus der Web-App (confirm/alert) als echte iOS-Dialoge
    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "Abbrechen", style: .cancel) { _ in completionHandler(false) })
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
        present(a, animated: true)
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
        present(a, animated: true)
    }

    private func showOffline() {
        let html = """
        <html><head><meta name='viewport' content='width=device-width,initial-scale=1'></head>
        <body style='background:#111214;color:#ecebe6;font-family:-apple-system;text-align:center;padding-top:40%'>
        <h2>Keine Verbindung</h2><p style='color:#8f9098'>Der Granit-Server ist gerade nicht erreichbar.</p>
        <button style='background:#ef8a3a;border:0;border-radius:10px;padding:12px 20px;font-size:17px'
          onclick="window.webkit.messageHandlers.granit.postMessage({action:'reload'})">Nochmal versuchen</button></body></html>
        """
        web.loadHTMLString(html, baseURL: appURL)
    }

    /// Pack laden und das "Oeffnen in"-Menue zeigen – dort Minecraft antippen.
    private func importPack() {
        if importing { return }
        importing = true
        let src = appURL.appendingPathComponent("Granit-Pack.mcaddon")
        URLSession.shared.downloadTask(with: src) { tmp, resp, err in
            DispatchQueue.main.async {
                self.importing = false
                guard let tmp = tmp, err == nil, (resp as? HTTPURLResponse)?.statusCode == 200 else { return self.alert("Laden fehlgeschlagen – bist du online?") }
                let dest = FileManager.default.temporaryDirectory.appendingPathComponent("Granit-Pack.mcaddon")
                try? FileManager.default.removeItem(at: dest)
                do { try FileManager.default.moveItem(at: tmp, to: dest) } catch { return self.alert("Speichern fehlgeschlagen") }
                let d = UIDocumentInteractionController(url: dest)
                d.delegate = self
                d.uti = "public.data"
                self.doc = d
                if !d.presentOpenInMenu(from: CGRect(x: self.view.bounds.midX, y: self.view.bounds.maxY - 80, width: 1, height: 1), in: self.view, animated: true) {
                    self.alert("Minecraft ist nicht installiert")
                }
            }
        }.resume()
    }

    private func alert(_ text: String) {
        let a = UIAlertController(title: "Granit", message: text, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: "OK", style: .default))
        present(a, animated: true)
    }
}

/// Verhindert, dass WKUserContentController den Controller festhaelt.
class WeakHandler: NSObject, WKScriptMessageHandler {
    weak var target: WKScriptMessageHandler?
    init(_ t: WKScriptMessageHandler) { target = t }
    func userContentController(_ ucc: WKUserContentController, didReceive message: WKScriptMessage) {
        target?.userContentController(ucc, didReceive: message)
    }
}
