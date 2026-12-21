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

    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse,
        withCompletionHandler completionHandler: @escaping () -> Void
    ) {
        let userInfo = response.notification.request.content.userInfo
        NativeUpdaterPlugin.captureLaunchUserInfo(userInfo)
        completionHandler()
    }

    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        NotificationCenter.default.post(name: .capacitorDidRegisterForRemoteNotifications, object: deviceToken)
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        NotificationCenter.default.post(name: .capacitorDidFailToRegisterForRemoteNotifications, object: error)
    }

    func applicationWillResignActive(_ application: UIApplication) {
        // Sent when the application is about to move from active to inactive state.
    }

    func applicationDidEnterBackground(_ application: UIApplication) {
        // Use this method to release shared resources, save user data, invalidate timers, and store enough application state information.
    }

    func applicationWillEnterForeground(_ application: UIApplication) {
        // Called as part of the transition from the background to the active state.
    }

    func applicationDidBecomeActive(_ application: UIApplication) {
        // Restart any tasks that were paused while the application was inactive.
    }

    func applicationWillTerminate(_ application: UIApplication) {
        // Called when the application is about to terminate.
    }

    func application(_ app: UIApplication, open url: URL, options: [UIApplication.OpenURLOptionsKey: Any] = [:]) -> Bool {
        #if canImport(GoogleSignIn)
        if GIDSignIn.sharedInstance.handle(url) {
            return true
        }
        #endif
        return ApplicationDelegateProxy.shared.application(app, open: url, options: options)
    }

    func application(_ application: UIApplication, continue userActivity: NSUserActivity, restorationHandler: @escaping ([UIUserActivityRestoring]?) -> Void) -> Bool {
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
        CAPPluginMethod(name: "fetchLatestRelease", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "installIpaUpdate", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "downloadAndInstallApk", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "installCachedApk", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "syncBackgroundContext", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clearStudentBackgroundContext", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clearUpdateNotification", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "consumePendingLaunchAction", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "isFirebaseMessagingConfigured", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "showLocalAlerts", returnType: CAPPluginReturnPromise)
    ]

    private static let prefsSuite = "mutafawiqat_bg_prefs"
    private static let defaultGithubRepo = "88hussein66-oss/bawabat-almutafaweqat"
    private static let pendingLock = NSLock()
    private static var pendingTargetTab: String = ""
    private static var pendingAction: String = ""

    private var activeCall: CAPPluginCall?
    private var downloadSession: URLSession?
    private var lastNotifyTime: TimeInterval = 0
    private var docController: UIDocumentInteractionController?

    static func captureLaunchUserInfo(_ userInfo: [AnyHashable: Any]) {
        pendingLock.lock()
        defer { pendingLock.unlock() }
        if let tab = userInfo["targetTab"] as? String, !tab.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            pendingTargetTab = tab.trimmingCharacters(in: .whitespacesAndNewlines)
        }
        if let action = userInfo["action"] as? String, !action.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            pendingAction = action.trimmingCharacters(in: .whitespacesAndNewlines)
        }
    }

    private static func normalizeGithubSlug(_ raw: String?) -> String? {
        guard var trimmed = raw?.trimmingCharacters(in: .whitespacesAndNewlines), !trimmed.isEmpty else {
            return nil
        }
        if let range = trimmed.range(of: "^https?://(www\\.)?github\\.com/", options: .regularExpression) {
            trimmed.removeSubrange(range)
        }
        trimmed = trimmed.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        let parts = trimmed.split(separator: "/").map(String.init)
        guard parts.count >= 2 else { return nil }
        let owner = parts[0].trimmingCharacters(in: .whitespacesAndNewlines)
        var repo = parts[1].trimmingCharacters(in: .whitespacesAndNewlines)
        if repo.hasSuffix(".git") {
            repo = String(repo.dropLast(4))
        }
        let validPattern = "^[A-Za-z0-9._-]+$"
        guard owner.range(of: validPattern, options: .regularExpression) != nil,
              repo.range(of: validPattern, options: .regularExpression) != nil else {
            return nil
        }
        return "\(owner)/\(repo)"
    }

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

    @objc func fetchLatestRelease(_ call: CAPPluginCall) {
        let defaults = UserDefaults(suiteName: Self.prefsSuite) ?? .standard
        let requestedSlug = call.getString("repoSlug") ?? defaults.string(forKey: "githubRepo") ?? Self.defaultGithubRepo
        guard let slug = Self.normalizeGithubSlug(requestedSlug) else {
            call.resolve(["payloadJson": NSNull()])
            return
        }

        let cdnUrlString = "https://github.com/\(slug)/releases/latest/download/app-release.json"
        let apiUrlString = "https://api.github.com/repos/\(slug)/releases/latest"

        fetchHttpsJson(urlString: cdnUrlString, accept: "application/json, */*") { cdnBody in
            if let validCdn = cdnBody, validCdn.trimmingCharacters(in: .whitespacesAndNewlines).hasPrefix("{") {
                call.resolve(["payloadJson": validCdn.trimmingCharacters(in: .whitespacesAndNewlines)])
                return
            }
            self.fetchHttpsJson(urlString: apiUrlString, accept: "application/vnd.github+json") { apiBody in
                if let validApi = apiBody, validApi.trimmingCharacters(in: .whitespacesAndNewlines).hasPrefix("{") {
                    call.resolve(["payloadJson": validApi.trimmingCharacters(in: .whitespacesAndNewlines)])
                } else {
                    call.resolve(["payloadJson": NSNull()])
                }
            }
        }
    }

    private func fetchHttpsJson(urlString: String, accept: String, completion: @escaping (String?) -> Void) {
        guard let url = URL(string: urlString), url.scheme?.lowercased() == "https" else {
            completion(nil)
            return
        }
        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 15)
        request.setValue(accept, forHTTPHeaderField: "Accept")
        request.setValue("BawabatAlMutafaweqat-Updater/1.0 iOS", forHTTPHeaderField: "User-Agent")

        URLSession.shared.dataTask(with: request) { data, response, error in
            guard error == nil,
                  let http = response as? HTTPURLResponse,
                  (200..<300).contains(http.statusCode),
                  let data = data,
                  let text = String(data: data, encoding: .utf8) else {
                completion(nil)
                return
            }
            completion(text)
        }.resume()
    }

    @objc func syncBackgroundContext(_ call: CAPPluginCall) {
        let defaults = UserDefaults(suiteName: Self.prefsSuite) ?? .standard
        if let slug = Self.normalizeGithubSlug(call.getString("githubRepo")) {
            defaults.set(slug, forKey: "githubRepo")
        } else if defaults.string(forKey: "githubRepo") == nil {
            defaults.set(Self.defaultGithubRepo, forKey: "githubRepo")
        }
        if let studentId = call.getString("studentId")?.trimmingCharacters(in: .whitespacesAndNewlines), !studentId.isEmpty {
            defaults.set(studentId, forKey: "studentId")
            if let snapshot = call.getString("snapshotJson"), !snapshot.isEmpty {
                defaults.set(snapshot, forKey: "snapshotJson")
            }
        }
        defaults.synchronize()
        call.resolve(["ok": true])
    }

    @objc func clearStudentBackgroundContext(_ call: CAPPluginCall) {
        let defaults = UserDefaults(suiteName: Self.prefsSuite) ?? .standard
        defaults.removeObject(forKey: "studentId")
        defaults.removeObject(forKey: "snapshotJson")
        defaults.synchronize()
        call.resolve(["ok": true])
    }

    @objc func clearUpdateNotification(_ call: CAPPluginCall) {
        UNUserNotificationCenter.current().removeDeliveredNotifications(withIdentifiers: ["mutafawiqat_update_available"])
        UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: ["mutafawiqat_update_available"])
        call.resolve(["ok": true])
    }

    @objc func consumePendingLaunchAction(_ call: CAPPluginCall) {
        Self.pendingLock.lock()
        let tab = Self.pendingTargetTab
        let action = Self.pendingAction
        Self.pendingTargetTab = ""
        Self.pendingAction = ""
        Self.pendingLock.unlock()

        call.resolve([
            "targetTab": tab,
            "action": action
        ])
    }

    @objc func isFirebaseMessagingConfigured(_ call: CAPPluginCall) {
        call.resolve(["configured": true])
    }

    @objc func showLocalAlerts(_ call: CAPPluginCall) {
        call.resolve(["shown": 0])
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
