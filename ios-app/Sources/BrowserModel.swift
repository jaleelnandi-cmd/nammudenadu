import Combine
import Foundation
import UIKit
import WebKit

/// Native container for the SAME hosted Next.js application and PostgreSQL data.
/// No admin passwords, API secrets, or customer records are bundled in this app.
@MainActor
final class BrowserModel: NSObject, ObservableObject, WKNavigationDelegate, WKUIDelegate {
    @Published private(set) var serverURL: URL?
    @Published private(set) var progress: Double = 0
    @Published private(set) var isLoading = false
    @Published private(set) var canGoBack = false
    @Published private(set) var loadError: String?
    let fixedServer: Bool
    let webView: WKWebView
    private var observations: [NSKeyValueObservation] = []
    private static let serverKey = "nattu_server_origin"

    override init() {
        let configuration = WKWebViewConfiguration()
        // This store persists cookies AND localStorage across app launches.
        configuration.websiteDataStore = .default()
        configuration.defaultWebpagePreferences.allowsContentJavaScript = true
        configuration.applicationNameForUserAgent = "NattuVandi-iOS/1.0"
        webView = WKWebView(frame: .zero, configuration: configuration)
        let configured = Self.normalizedServer(Bundle.main.object(forInfoDictionaryKey: "NattuServerURL") as? String ?? "")
        fixedServer = configured != nil
        serverURL = configured ?? Self.normalizedServer(UserDefaults.standard.string(forKey: Self.serverKey) ?? "")
        super.init()
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsBackForwardNavigationGestures = true
        webView.backgroundColor = .systemBackground
        webView.scrollView.backgroundColor = .systemGroupedBackground
        webView.scrollView.keyboardDismissMode = .interactive
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        if #available(iOS 16.4, *) { webView.isInspectable = false }
        observations = [
            webView.observe(\.estimatedProgress, options: [.initial, .new]) { [weak self] view, _ in
                let value = view.estimatedProgress
                Task { @MainActor [weak self] in self?.progress = value }
            },
            webView.observe(\.isLoading, options: [.initial, .new]) { [weak self] view, _ in
                let value = view.isLoading
                Task { @MainActor [weak self] in self?.isLoading = value }
            },
            webView.observe(\.canGoBack, options: [.initial, .new]) { [weak self] view, _ in
                let value = view.canGoBack
                Task { @MainActor [weak self] in self?.canGoBack = value }
            }
        ]
        goHome()
    }

    /// Only a trusted public HTTPS origin, never a protected sandbox URL.
    static func normalizedServer(_ raw: String) -> URL? {
        guard var parts = URLComponents(string: raw.trimmingCharacters(in: .whitespacesAndNewlines)),
              parts.scheme?.lowercased() == "https",
              parts.user == nil, parts.password == nil,
              var host = parts.host?.lowercased(), !host.isEmpty else { return nil }
        while host.hasSuffix(".") { host.removeLast() }
        guard host != "localhost", host != "127.0.0.1", host != "::1",
              !host.hasSuffix(".localhost"), !host.hasSuffix(".e2b.app"), !host.hasSuffix(".e2b.dev") else { return nil }
        parts.scheme = "https"
        parts.host = host
        parts.path = "/"
        parts.query = nil
        parts.fragment = nil
        return parts.url
    }

    /// Only URL settings go in UserDefaults; WebKit owns the credential store.
    func configureServer(_ input: String) -> String? {
        guard !fixedServer else { return "This release uses the official server configured by its publisher." }
        guard let url = Self.normalizedServer(input) else {
            return "Enter the permanent public HTTPS address of your Nattu Vandi website. Temporary preview links cannot be used."
        }
        UserDefaults.standard.set(url.absoluteString, forKey: Self.serverKey)
        serverURL = url
        goHome()
        return nil
    }

    func goHome() {
        guard let serverURL else { return }
        loadError = nil
        webView.load(URLRequest(url: serverURL))
    }
    func reload() {
        loadError = nil
        if webView.url == nil { goHome() } else { webView.reload() }
    }
    func goBack() {
        guard webView.canGoBack else { return }
        loadError = nil
        webView.goBack()
    }
    func openInBrowser() {
        guard let serverURL else { return }
        UIApplication.shared.open(serverURL)
    }

    private func sameOrigin(_ url: URL) -> Bool {
        guard let base = serverURL else { return false }
        return url.scheme?.lowercased() == "https"
            && url.host?.lowercased() == base.host?.lowercased()
            && (url.port ?? 443) == (base.port ?? 443)
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = navigationAction.request.url else { decisionHandler(.cancel); return }
        let scheme = url.scheme?.lowercased()
        if scheme == "tel" || scheme == "mailto" {
            UIApplication.shared.open(url)
            decisionHandler(.cancel)
            return
        }
        if url.absoluteString == "about:blank" { decisionHandler(.allow); return }
        guard scheme == "https" else { decisionHandler(.cancel); return }
        if navigationAction.shouldPerformDownload || ["zip", "apk", "ipa", "pdf"].contains(url.pathExtension.lowercased()) {
            UIApplication.shared.open(url)
            decisionHandler(.cancel)
        } else if sameOrigin(url) {
            decisionHandler(.allow)
        } else {
            UIApplication.shared.open(url)
            decisionHandler(.cancel)
        }
    }

    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) { loadError = nil }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { loadError = nil }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { navigationFailed(error) }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { navigationFailed(error) }
    private func navigationFailed(_ error: Error) {
        let nsError = error as NSError
        if nsError.domain == NSURLErrorDomain && nsError.code == NSURLErrorCancelled { return }
        loadError = "Unable to reach Nattu Vandi. Check your internet connection and the server address, then try again."
    }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        loadError = "The web view was paused by iOS. Tap Retry to reopen it."
    }

    // Do not bypass TLS challenges or accept self-signed/invalid certificates.
    // WebKit and App Transport Security retain their normal HTTPS verification.

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = navigationAction.request.url {
            if sameOrigin(url) { webView.load(navigationAction.request) }
            else if ["https", "tel", "mailto"].contains(url.scheme?.lowercased() ?? "") { UIApplication.shared.open(url) }
        }
        return nil
    }

    private func presenter(for webView: WKWebView) -> UIViewController? {
        var presenter = webView.window?.rootViewController
        while let top = presenter?.presentedViewController { presenter = top }
        return presenter
    }

    // Required for window.alert / window.confirm / window.prompt in the shared UI.
    // Every branch calls its completion handler so JavaScript cannot stay blocked.
    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        guard let presenter = presenter(for: webView) else { completionHandler(); return }
        let alert = UIAlertController(title: "Nattu Vandi", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
        presenter.present(alert, animated: true)
    }
    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        guard let presenter = presenter(for: webView) else { completionHandler(false); return }
        let alert = UIAlertController(title: "Nattu Vandi", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(false) })
        alert.addAction(UIAlertAction(title: "Confirm", style: .default) { _ in completionHandler(true) })
        presenter.present(alert, animated: true)
    }
    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (String?) -> Void) {
        guard let presenter = presenter(for: webView) else { completionHandler(nil); return }
        let alert = UIAlertController(title: "Nattu Vandi", message: prompt, preferredStyle: .alert)
        alert.addTextField { $0.text = defaultText }
        alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(nil) })
        alert.addAction(UIAlertAction(title: "OK", style: .default) { [weak alert] _ in completionHandler(alert?.textFields?.first?.text) })
        presenter.present(alert, animated: true)
    }
}
