import UIKit
import UserNotifications
import Capacitor
#if canImport(GoogleSignIn)
import GoogleSignIn
#endif

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate, UNUserNotificationCenterDelegate {

    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        return true
    }

    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification,
        withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
    ) {
        if #available(iOS 14.0, *) {
            completionHandler([.banner, .badge, .sound])
        } else {
            completionHandler([.alert, .badge, .sound])
        }
    }

    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        NotificationCenter.default.post(name: .capacitorDidRegisterForRemoteNotifications, object: deviceToken)
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        NotificationCenter.default.post(name: .capacitorDidFailToRegisterForRemoteNotifications, object: error)
    }

    func applicationWillResignActive(_ application: UIApplication) {
        // Sent when the application is about to move from active to inactive state. This can occur for certain types of temporary interruptions (such as an incoming phone call or SMS message) or when the user quits the application and it begins the transition to the background state.
        // Use this method to pause ongoing tasks, disable timers, and invalidate graphics rendering callbacks. Games should use this method to pause the game.
    }

    func applicationDidEnterBackground(_ application: UIApplication) {
        // Use this method to release shared resources, save user data, invalidate timers, and store enough application state information to restore your application to its current state in case it is terminated later.
        // If your application supports background execution, this method is called instead of applicationWillTerminate: when the user quits.
    }

    func applicationWillEnterForeground(_ application: UIApplication) {
        // Called as part of the transition from the background to the active state; here you can undo many of the changes made on entering the background.
    }

    func applicationDidBecomeActive(_ application: UIApplication) {
        // Restart any tasks that were paused (or not yet started) while the application was inactive. If the application was previously in the background, optionally refresh the user interface.
    }

    func applicationWillTerminate(_ application: UIApplication) {
        // Called when the application is about to terminate. Save data if appropriate. See also applicationDidEnterBackground:.
    }

    func application(_ app: UIApplication, open url: URL, options: [UIApplication.OpenURLOptionsKey: Any] = [:]) -> Bool {
        // Called when the app was launched with a url. Feel free to add additional processing here,
        // but if you want the App API to support tracking app url opens, make sure to keep this call
        #if canImport(GoogleSignIn)
        if GIDSignIn.sharedInstance.handle(url) {
            return true
        }
        #endif
        return ApplicationDelegateProxy.shared.application(app, open: url, options: options)
    }

    func application(_ application: UIApplication, continue userActivity: NSUserActivity, restorationHandler: @escaping ([UIUserActivityRestoring]?) -> Void) -> Bool {
        // Called when the app was launched with an activity, including Universal Links.
        // Feel free to add additional processing here, but if you want the App API to support
        // tracking app url opens, make sure to keep this call
        return ApplicationDelegateProxy.shared.application(application, continue: userActivity, restorationHandler: restorationHandler)
    }

}

class AppBridgeViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        super.capacitorDidLoad()
        bridge?.registerPluginInstance(NativeUpdaterPlugin())
    }
}

@objc(NativeUpdaterPlugin)
public class NativeUpdaterPlugin: CAPPlugin, CAPBridgedPlugin, URLSessionDownloadDelegate {
    public let identifier = "NativeUpdaterPlugin"
    public let jsName = "NativeUpdater"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getAppInfo", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "installIpaUpdate", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "downloadAndInstallApk", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "installCachedApk", returnType: CAPPluginReturnPromise)
    ]

    private var activeCall: CAPPluginCall?
    private var downloadSession: URLSession?
    private var lastNotifyTime: TimeInterval = 0
    private var docController: UIDocumentInteractionController?

    @objc func getAppInfo(_ call: CAPPluginCall) {
        let info = Bundle.main.infoDictionary
        let rawBuild = (info?["CFBundleVersion"] as? String) ?? "1"
        let versionCode = Int(rawBuild.trimmingCharacters(in: .whitespacesAndNewlines)) ?? 1
        let versionName = (info?["CFBundleShortVersionString"] as? String) ?? "1.0.0"
        let packageName = Bundle.main.bundleIdentifier ?? "iq.edu.abu_edwad_baneen"

        call.resolve([
            "versionCode": max(1, versionCode),
            "versionName": versionName,
            "packageName": packageName,
            "platform": "ios",
            "canRequestPackageInstalls": true,
            "cachedApkReady": false
        ])
    }

    @objc func downloadAndInstallApk(_ call: CAPPluginCall) {
        call.resolve([
            "status": "unsupported_platform",
            "fileReady": false
        ])
    }

    @objc func installCachedApk(_ call: CAPPluginCall) {
        call.resolve([
            "status": "unsupported_platform",
            "fileReady": false
        ])
    }

    @objc func installIpaUpdate(_ call: CAPPluginCall) {
        let plistUrl = (call.getString("plistUrl") ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let ipaUrl = (call.getString("ipaUrl") ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let preferOtaManifest = call.getBool("preferOtaManifest") ?? false

        if preferOtaManifest,
           plistUrl.lowercased().hasPrefix("https://"),
           let encodedPlist = plistUrl.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed),
           let itmsUrl = URL(string: "itms-services://?action=download-manifest&url=\(encodedPlist)") {
            DispatchQueue.main.async {
                UIApplication.shared.open(itmsUrl, options: [:]) { opened in
                    if opened {
                        self.emitProgress(stage: "ready_to_install", percent: 100, bytesRead: 0, totalBytes: 0)
                        call.resolve([
                            "status": "ota_manifest_launched",
                            "fileReady": true
                        ])
                    } else if ipaUrl.lowercased().hasPrefix("https://") {
                        self.startDirectIpaDownload(urlString: ipaUrl, call: call)
                    } else {
                        call.reject("تعذر تشغيل مثبت التحديث المباشر على هذا الجهاز.")
                    }
                }
            }
            return
        }

        guard ipaUrl.lowercased().hasPrefix("https://") else {
            call.reject("رابط حزمة التحديث غير صالح.")
            return
        }
        startDirectIpaDownload(urlString: ipaUrl, call: call)
    }

    private func startDirectIpaDownload(urlString: String, call: CAPPluginCall) {
        if activeCall != nil {
            call.reject("التنزيل قيد التقدم بالفعل.")
            return
        }
        guard let url = URL(string: urlString) else {
            call.reject("رابط حزمة التحديث غير صالح.")
            return
        }
        activeCall = call
        lastNotifyTime = 0
        emitProgress(stage: "connecting", percent: 0, bytesRead: 0, totalBytes: -1)

        let config = URLSessionConfiguration.default
        config.timeoutIntervalForRequest = 30
        config.timeoutIntervalForResource = 300
        let session = URLSession(configuration: config, delegate: self, delegateQueue: nil)
        downloadSession = session
        let task = session.downloadTask(with: url)
        task.resume()
    }

    public func urlSession(
        _ session: URLSession,
        downloadTask: URLSessionDownloadTask,
        didWriteData bytesWritten: Int64,
        totalBytesWritten: Int64,
        totalBytesExpectedToWrite: Int64
    ) {
        let now = Date().timeIntervalSince1970
        if now - lastNotifyTime < 0.1 {
            return
        }
        lastNotifyTime = now
        let pct: Int
        if totalBytesExpectedToWrite > 0 {
            pct = min(99, Int(round(Double(totalBytesWritten) * 100.0 / Double(totalBytesExpectedToWrite))))
        } else {
            pct = 0
        }
        emitProgress(
            stage: "downloading",
            percent: pct,
            bytesRead: totalBytesWritten,
            totalBytes: totalBytesExpectedToWrite
        )
    }

    public func urlSession(
        _ session: URLSession,
        downloadTask: URLSessionDownloadTask,
        didFinishDownloadingTo location: URL
    ) {
        let currentCall = activeCall
        defer {
            activeCall = nil
            downloadSession?.invalidateAndCancel()
            downloadSession = nil
        }

        if let httpResponse = downloadTask.response as? HTTPURLResponse {
            if httpResponse.statusCode < 200 || httpResponse.statusCode >= 300 {
                emitProgress(stage: "error", percent: 0, bytesRead: 0, totalBytes: -1)
                currentCall?.reject("تعذر تنزيل التحديث مباشرة في الوقت الحالي.")
                return
            }
            if let contentType = httpResponse.value(forHTTPHeaderField: "Content-Type")?.lowercased(),
               contentType.contains("text/html") {
                emitProgress(stage: "error", percent: 0, bytesRead: 0, totalBytes: -1)
                currentCall?.reject("تعذر تنزيل ملف التحديث من المصدر الحالي.")
                return
            }
        }

        do {
            let attrs = try FileManager.default.attributesOfItem(atPath: location.path)
            let fileSize = (attrs[.size] as? NSNumber)?.int64Value ?? 0
            if fileSize < 100 * 1024 || !hasZipMagicHeader(url: location) {
                emitProgress(stage: "error", percent: 0, bytesRead: 0, totalBytes: -1)
                currentCall?.reject("الملف الذي تم تنزيله غير صالح للتثبيت.")
                return
            }

            let docsDir = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
            let updatesDir = docsDir.appendingPathComponent("updates", isDirectory: true)
            try FileManager.default.createDirectory(at: updatesDir, withIntermediateDirectories: true)
            let destUrl = updatesDir.appendingPathComponent("BawabatAlMutafaweqat-ios.ipa")
            if FileManager.default.fileExists(atPath: destUrl.path) {
                try FileManager.default.removeItem(at: destUrl)
            }
            try FileManager.default.moveItem(at: location, to: destUrl)

            emitProgress(stage: "ready_to_install", percent: 100, bytesRead: fileSize, totalBytes: fileSize)
            DispatchQueue.main.async {
                self.presentIpaInstallerSheet(fileUrl: destUrl)
                currentCall?.resolve([
                    "status": "ipa_share_opened",
                    "fileReady": true
                ])
            }
        } catch {
            emitProgress(stage: "error", percent: 0, bytesRead: 0, totalBytes: -1)
            currentCall?.reject("تعذر حفظ حزمة التحديث داخل الجهاز.", error)
        }
    }

    public func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        guard let error = error else { return }
        let currentCall = activeCall
        activeCall = nil
        downloadSession?.invalidateAndCancel()
        downloadSession = nil
        emitProgress(stage: "error", percent: 0, bytesRead: 0, totalBytes: -1)
        currentCall?.reject("تعذر تنزيل التحديث مباشرة في الوقت الحالي.", error)
    }

    private func presentIpaInstallerSheet(fileUrl: URL) {
        guard let vc = bridge?.viewController else { return }
        let controller = UIDocumentInteractionController(url: fileUrl)
        controller.name = "BawabatAlMutafaweqat-ios.ipa"
        self.docController = controller
        if !controller.presentOptionsMenu(from: vc.view.bounds, in: vc.view, animated: true) {
            let activity = UIActivityViewController(activityItems: [fileUrl], applicationActivities: nil)
            if let popover = activity.popoverPresentationController {
                popover.sourceView = vc.view
                popover.sourceRect = CGRect(x: vc.view.bounds.midX, y: vc.view.bounds.midY, width: 1, height: 1)
                popover.permittedArrowDirections = []
            }
            vc.present(activity, animated: true)
        }
    }

    private func hasZipMagicHeader(url: URL) -> Bool {
        guard let handle = try? FileHandle(forReadingFrom: url) else { return false }
        defer { try? handle.close() }
        let data = handle.readData(ofLength: 2)
        return data.count == 2 && data[0] == 0x50 && data[1] == 0x4B
    }

    private func emitProgress(stage: String, percent: Int, bytesRead: Int64, totalBytes: Int64) {
        notifyListeners("downloadProgress", data: [
            "stage": stage,
            "percent": percent,
            "bytesRead": bytesRead,
            "totalBytes": totalBytes
        ])
    }
}

