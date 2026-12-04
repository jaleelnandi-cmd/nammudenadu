import SwiftUI
import WebKit

@MainActor
struct WebHost: UIViewRepresentable {
    @ObservedObject var model: BrowserModel
    func makeUIView(context: Context) -> WKWebView { model.webView }
    func updateUIView(_ uiView: WKWebView, context: Context) {
        // Never reload on SwiftUI redraw: preserve forms, cookies and localStorage.
    }
}

@MainActor
struct RootView: View {
    @StateObject private var model = BrowserModel()
    @State private var showSettings = false

    var body: some View {
        NavigationStack {
            Group {
                if model.serverURL == nil {
                    ServerSetup(model: model)
                } else {
                    VStack(spacing: 0) {
                        if model.isLoading { ProgressView(value: model.progress).progressViewStyle(.linear) }
                        ZStack {
                            WebHost(model: model)
                            if let error = model.loadError {
                                VStack(spacing: 16) {
                                    Image(systemName: "wifi.exclamationmark").font(.system(size: 38)).foregroundStyle(.secondary)
                                    Text("Connection unavailable").font(.title3.bold())
                                    Text(error).font(.subheadline).multilineTextAlignment(.center).foregroundStyle(.secondary)
                                    Button("Retry · വീണ്ടും ശ്രമിക്കുക") { model.reload() }.buttonStyle(.borderedProminent)
                                    if !model.fixedServer { Button("Check server address") { showSettings = true } }
                                }
                                .padding(28)
                                .frame(maxWidth: .infinity, maxHeight: .infinity)
                                .background(Color(uiColor: .systemBackground))
                            }
                        }
                    }
                }
            }
            .navigationTitle("Nattu Vandi")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .navigationBarLeading) {
                    Button { model.goBack() } label: { Image(systemName: "chevron.left") }
                        .disabled(!model.canGoBack).accessibilityLabel("Back")
                }
                ToolbarItemGroup(placement: .navigationBarTrailing) {
                    Button { model.goHome() } label: { Image(systemName: "house") }
                        .disabled(model.serverURL == nil).accessibilityLabel("Home")
                    Menu {
                        Button { model.reload() } label: { Label("Reload", systemImage: "arrow.clockwise") }.disabled(model.serverURL == nil)
                        Button { model.openInBrowser() } label: { Label("Open in browser", systemImage: "safari") }.disabled(model.serverURL == nil)
                        if let url = model.serverURL { ShareLink(item: url) { Label("Share app website", systemImage: "square.and.arrow.up") } }
                        if !model.fixedServer { Button { showSettings = true } label: { Label("Server address", systemImage: "gearshape") } }
                    } label: { Image(systemName: "ellipsis.circle") }
                    .accessibilityLabel("App options")
                }
            }
            .sheet(isPresented: $showSettings) {
                NavigationStack {
                    ServerSetup(model: model) { showSettings = false }
                        .navigationTitle("Server address")
                        .navigationBarTitleDisplayMode(.inline)
                        .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Close") { showSettings = false } } }
                }
            }
        }
    }
}

@MainActor
struct ServerSetup: View {
    @ObservedObject var model: BrowserModel
    var onConnected: (() -> Void)? = nil
    @State private var address = ""
    @State private var error: String?

    private func connect() {
        if let message = model.configureServer(address) { error = message }
        else { error = nil; onConnected?() }
    }

    var body: some View {
        ScrollView {
            VStack(spacing: 18) {
                Image("Brandmark").resizable().scaledToFit().frame(width: 112, height: 112).clipShape(RoundedRectangle(cornerRadius: 24))
                Text("Nattu Vandi, Nandi Bazar").font(.title2.bold()).multilineTextAlignment(.center)
                Text("നാട്ടുവണ്ടി · നന്തി ബസാർ").font(.subheadline).foregroundStyle(.secondary)
                Text("Connect to your village's Nattu Vandi website. Use only the trusted public HTTPS address supplied by the app publisher.")
                    .font(.subheadline).foregroundStyle(.secondary).multilineTextAlignment(.center)
                TextField("https://your-public-website.com", text: $address)
                    .keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
                    .textFieldStyle(.roundedBorder).submitLabel(.go).onSubmit(connect)
                    .accessibilityLabel("Public HTTPS server address")
                if let error { Text(error).font(.footnote).foregroundStyle(.red).multilineTextAlignment(.center) }
                Button("Open Nattu Vandi", action: connect).buttonStyle(.borderedProminent).controlSize(.large)
                Text("A temporary preview URL cannot be used. Bookings and driver/admin login need an internet connection and the live backend.")
                    .font(.footnote).foregroundStyle(.secondary).multilineTextAlignment(.center)
                if model.serverURL != nil {
                    Text("Switching to a different website shows that server's records. Booking references and logins remain stored separately for each website.")
                        .font(.caption).foregroundStyle(.secondary).multilineTextAlignment(.center)
                }
            }
            .padding(28).frame(maxWidth: 500).frame(maxWidth: .infinity)
        }
        .onAppear { address = model.serverURL?.absoluteString ?? "" }
    }
}
