// Optional iPhone app: shows the phone controller in a web view and adds a TrueDepth face scan.
// Untested source. Create an iOS App project in Xcode (SwiftUI), replace the generated file with this one,
// add "Privacy - Camera Usage Description" to Info, set `home` below, and run it on an iPhone with Face ID.
import ARKit
import SwiftUI
import WebKit

let home = URL(string: "https://YOUR-WORKER.workers.dev/play/")!

@main struct BiyahePinasFaceApp: App {
    var body: some Scene { WindowGroup { Controller().ignoresSafeArea() } }
}

struct Controller: UIViewRepresentable {
    func makeCoordinator() -> Scanner { Scanner() }
    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        if ARFaceTrackingConfiguration.isSupported { config.userContentController.add(context.coordinator, name: "deedFace") }
        let web = WKWebView(frame: .zero, configuration: config)
        web.uiDelegate = context.coordinator
        context.coordinator.web = web
        web.load(URLRequest(url: home))
        return web
    }
    func updateUIView(_ web: WKWebView, context: Context) {}
}

final class Scanner: NSObject, WKScriptMessageHandler, WKUIDelegate, ARSessionDelegate {
    weak var web: WKWebView?
    private let session = ARSession()
    private var steady = 0, sum: [SIMD3<Float>] = [], started = Date()

    // Only the game's own page may start a scan.
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        guard m.frameInfo.isMainFrame, m.frameInfo.securityOrigin.host == home.host else { return }
        steady = 0; sum = []; started = Date()
        session.delegate = self
        session.run(ARFaceTrackingConfiguration(), options: [.resetTracking, .removeExistingAnchors])
    }
    func webView(_ w: WKWebView, requestMediaCapturePermissionFor o: WKSecurityOrigin, initiatedByFrame f: WKFrameInfo, type: WKMediaCaptureType, decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        decisionHandler(o.host == home.host ? .prompt : .deny)
    }
    func session(_ s: ARSession, didFailWithError e: Error) { reply(["error": "The TrueDepth camera is not available"]) }

    func session(_ s: ARSession, didUpdate frame: ARFrame) {
        if Date().timeIntervalSince(started) > 25 { s.pause(); return reply(["error": "No face found. Try again"]) }
        guard let face = frame.anchors.compactMap({ $0 as? ARFaceAnchor }).first, face.isTracked else { steady = 0; sum = []; return }
        // Wait for a face that looks straight at the phone, then average 20 depth meshes.
        let toCamera = simd_normalize(simd_inverse(face.transform) * frame.camera.transform.columns.3 * SIMD4<Float>(1, 1, 1, 0))
        guard toCamera.z > 0.97 else { steady = 0; sum = []; return }
        let v = face.geometry.vertices
        if sum.isEmpty { sum = v } else { for i in v.indices { sum[i] += v[i] } }
        steady += 1
        if steady < 20 { return }
        s.pause()

        let image = CIImage(cvPixelBuffer: frame.capturedImage).oriented(.leftMirrored)
        let size = image.extent.size
        let px = v.map { p -> CGPoint in
            let world = face.transform * SIMD4<Float>(p, 1)
            let q = frame.camera.projectPoint(SIMD3(world.x, world.y, world.z), orientation: .portrait, viewportSize: size)
            return CGPoint(x: size.width - q.x, y: q.y) // the picture is mirrored, so mirror the lookup as well
        }
        let xs = px.map(\.x), ys = px.map(\.y)
        let box = CGRect(x: xs.min()!, y: ys.min()!, width: xs.max()! - xs.min()!, height: ys.max()! - ys.min()!).insetBy(dx: -6, dy: -6)
        let crop = image.cropped(to: CGRect(x: box.minX, y: size.height - box.maxY, width: box.width, height: box.height))
        let scale = 384 / max(box.width, box.height)
        let ctx = CIContext()
        guard let cg = ctx.createCGImage(crop.transformed(by: CGAffineTransform(scaleX: scale, y: scale)), from: crop.extent.applying(CGAffineTransform(scaleX: scale, y: scale))),
              let jpg = UIImage(cgImage: cg).jpegData(compressionQuality: 0.8) else { return reply(["error": "The picture could not be saved"]) }

        // Average colour of the picture's middle, used for ears, neck and hands.
        var rgba = [UInt8](repeating: 0, count: 4)
        let mid = crop.extent.insetBy(dx: crop.extent.width * 0.3, dy: crop.extent.height * 0.3)
        if let avg = CIFilter(name: "CIAreaAverage", parameters: [kCIInputImageKey: crop, kCIInputExtentKey: CIVector(cgRect: mid)])?.outputImage {
            ctx.render(avg, toBitmap: &rgba, rowBytes: 4, bounds: CGRect(x: avg.extent.minX, y: avg.extent.minY, width: 1, height: 1), format: .RGBA8, colorSpace: CGColorSpace(name: CGColorSpace.sRGB))
        }
        reply([
            "p": sum.map { [Double($0.x) / 20, Double($0.y) / 20, Double($0.z) / 20] },
            "i": face.geometry.triangleIndices.map { Int($0) },
            "uv": px.map { [Double(($0.x - box.minX) / box.width), Double(($0.y - box.minY) / box.height)] },
            "tex": "data:image/jpeg;base64," + jpg.base64EncodedString(),
            "skin": String(format: "#%02x%02x%02x", rgba[0], rgba[1], rgba[2]),
        ])
    }
    private func reply(_ o: [String: Any]) {
        guard let d = try? JSONSerialization.data(withJSONObject: o), let s = String(data: d, encoding: .utf8) else { return }
        DispatchQueue.main.async { self.web?.evaluateJavaScript("window.deedFaceResult?.(\(s))") }
    }
}
