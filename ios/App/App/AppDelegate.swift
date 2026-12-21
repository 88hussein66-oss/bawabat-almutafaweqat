import UIKit
import UserNotifications
import BackgroundTasks
import Capacitor
#if canImport(GoogleSignIn)
import GoogleSignIn
#endif

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate, UNUserNotificationCenterDelegate {

    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        let center = UNUserNotificationCenter.current()
        center.delegate = self
        center.requestAuthorization(options: [.alert, .badge, .sound]) { granted, _ in
            if granted {
                DispatchQueue.main.async {
                    application.registerForRemoteNotifications()
                }
            }
        }
        application.setMinimumBackgroundFetchInterval(UIApplication.backgroundFetchIntervalMinimum)
        if #available(iOS 13.0, *) {
            BGTaskScheduler.shared.register(forTaskWithIdentifier: NativeUpdaterPlugin.bgTaskIdentifier, using: nil) { task in
                guard let refreshTask = task as? BGAppRefreshTask else {
                    task.setTaskCompleted(success: false)
                    return
                }
                NativeUpdaterPlugin.scheduleNextIosBackgroundRefresh()
                let work = DispatchWorkItem {
                    NativeUpdaterPlugin.runIosBackgroundSync { ok in
                        refreshTask.setTaskCompleted(success: ok)
                    }
                }
                refreshTask.expirationHandler = {
                    work.cancel()
                }
                DispatchQueue.global(qos: .utility).async(execute: work)
            }
        }
        return true
    }

    func application(_ application: UIApplication, performFetchWithCompletionHandler completionHandler: @escaping (UIBackgroundFetchResult) -> Void) {
        NativeUpdaterPlugin.runIosBackgroundSync { ok in
            completionHandler(ok ? .newData : .noData)
        }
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
        NativeUpdaterPlugin.scheduleNextIosBackgroundRefresh()
    }

    func applicationWillEnterForeground(_ application: UIApplication) {
        UNUserNotificationCenter.current().removeAllDeliveredNotifications()
        application.applicationIconBadgeNumber = 0
    }

    func applicationDidBecomeActive(_ application: UIApplication) {
        UNUserNotificationCenter.current().removeAllDeliveredNotifications()
        application.applicationIconBadgeNumber = 0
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
    override open func viewDidLoad() {
        super.viewDidLoad()
        configureNativeWebView()
    }

    override open func capacitorDidLoad() {
        super.capacitorDidLoad()
        bridge?.registerPluginInstance(NativeUpdaterPlugin())
        configureNativeWebView()
    }

    private func configureNativeWebView() {
        guard let wv = webView else { return }
        wv.allowsBackForwardNavigationGestures = false
        wv.allowsLinkPreview = false
        wv.scrollView.bounces = false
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
        CAPPluginMethod(name: "cancelDownload", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "downloadAndInstallApk", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "installCachedApk", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "syncBackgroundContext", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clearStudentBackgroundContext", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clearUpdateNotification", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clearDeliveredNotifications", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "consumePendingLaunchAction", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "isFirebaseMessagingConfigured", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "showLocalAlerts", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getBackgroundSyncStatus", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestIgnoreBatteryOptimizations", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestExactAlarmPermission", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openAppNotificationSettings", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openOemAutostartSettings", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "sendTestHeadsUpNotification", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "runBackgroundCheckNow", returnType: CAPPluginReturnPromise)
    ]

    static let bgTaskIdentifier = "iq.edu.abu_edwad_baneen.bgsync"
    private static let prefsSuite = "mutafawiqat_bg_prefs"
    private static let defaultGithubRepo = "88hussein66-oss/bawabat-almutafaweqat"
    private static let pendingLock = NSLock()
    private static var pendingTargetTab: String = ""
    private static var pendingAction: String = ""

    private var activeCall: CAPPluginCall?
    private var downloadSession: URLSession?
    private var activeDownloadTask: URLSessionDownloadTask?
    private var cancelRequested = false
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

    private static func normalizeHttpsOrigin(_ raw: String?) -> String? {
        guard let trimmed = raw?.trimmingCharacters(in: .whitespacesAndNewlines)
            .replacingOccurrences(of: "/+$", with: "", options: .regularExpression),
              !trimmed.isEmpty,
              let url = URL(string: trimmed),
              url.scheme?.lowercased() == "https",
              let host = url.host?.lowercased(),
              !host.isEmpty,
              host != "localhost",
              host != "127.0.0.1" else {
            return nil
        }
        return "https://" + (url.port != nil ? "\(host):\(url.port!)" : host)
    }

    @objc func fetchLatestRelease(_ call: CAPPluginCall) {
        let defaults = UserDefaults(suiteName: Self.prefsSuite) ?? .standard
        let requestedSlug = call.getString("repoSlug") ?? defaults.string(forKey: "githubRepo") ?? Self.defaultGithubRepo
        let safeOrigin = Self.normalizeHttpsOrigin(call.getString("apiOrigin") ?? defaults.string(forKey: "apiOrigin"))
        let slug = Self.normalizeGithubSlug(requestedSlug)

        let finishWithGithub: () -> Void = {
            guard let validSlug = slug else {
                call.resolve(["payloadJson": NSNull()])
                return
            }
            let cdnUrlString = "https://github.com/\(validSlug)/releases/latest/download/app-release.json"
            let apiUrlString = "https://api.github.com/repos/\(validSlug)/releases/latest"

            self.fetchHttpsJson(urlString: cdnUrlString, accept: "application/json, */*") { cdnBody in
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

        if let origin = safeOrigin {
            let suffix: String
            if let validSlug = slug, let enc = validSlug.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) {
                suffix = "?repo=\(enc)"
            } else {
                suffix = ""
            }
            fetchHttpsJson(urlString: "\(origin)/api/app/release/latest\(suffix)", accept: "application/json, */*") { apiBody in
                if let validApi = apiBody?.trimmingCharacters(in: .whitespacesAndNewlines),
                   validApi.hasPrefix("{"),
                   let data = validApi.data(using: .utf8),
                   let obj = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
                   ((obj["available"] as? Bool) ?? true),
                   ((obj["versionCode"] as? NSNumber)?.intValue ?? 0) >= 1 {
                    call.resolve(["payloadJson": validApi])
                    return
                }
                finishWithGithub()
            }
            return
        }

        finishWithGithub()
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
        if let safeOrigin = Self.normalizeHttpsOrigin(call.getString("apiOrigin")) {
            defaults.set(safeOrigin, forKey: "apiOrigin")
        }
        if let slug = Self.normalizeGithubSlug(call.getString("githubRepo")) {
            defaults.set(slug, forKey: "githubRepo")
        } else if defaults.string(forKey: "githubRepo") == nil {
            defaults.set(Self.defaultGithubRepo, forKey: "githubRepo")
        }
        Self.setIfNonEmpty(defaults, key: "apiKey", value: call.getString("apiKey"))
        Self.setIfNonEmpty(defaults, key: "projectId", value: call.getString("projectId"))
        Self.setIfNonEmpty(defaults, key: "firestoreDatabaseId", value: call.getString("firestoreDatabaseId"))
        Self.setIfNonEmpty(defaults, key: "role", value: call.getString("role"))
        Self.setIfNonEmpty(defaults, key: "adminId", value: call.getString("adminId"))
        Self.setIfNonEmpty(defaults, key: "adminSnapshotJson", value: call.getString("adminSnapshotJson"))
        Self.setIfNonEmpty(defaults, key: "studentId", value: call.getString("studentId"))
        Self.setIfNonEmpty(defaults, key: "studentUid", value: call.getString("studentUid"))
        Self.setIfNonEmpty(defaults, key: "schoolId", value: call.getString("schoolId"))
        Self.setIfNonEmpty(defaults, key: "gradeLevel", value: call.getString("gradeLevel"))
        Self.setIfNonEmpty(defaults, key: "section", value: call.getString("section"))
        Self.setIfNonEmpty(defaults, key: "refreshToken", value: call.getString("refreshToken"))
        Self.setIfNonEmpty(defaults, key: "snapshotJson", value: call.getString("snapshotJson"))
        defaults.synchronize()
        Self.scheduleNextIosBackgroundRefresh()
        call.resolve(["ok": true])
    }

    private static func setIfNonEmpty(_ defaults: UserDefaults, key: String, value: String?) {
        guard let trimmed = value?.trimmingCharacters(in: .whitespacesAndNewlines), !trimmed.isEmpty else {
            return
        }
        defaults.set(trimmed, forKey: key)
    }

    @objc func clearStudentBackgroundContext(_ call: CAPPluginCall) {
        let defaults = UserDefaults(suiteName: Self.prefsSuite) ?? .standard
        for k in ["role", "studentId", "studentUid", "adminId", "schoolId", "gradeLevel", "section", "refreshToken", "snapshotJson", "adminSnapshotJson"] {
            defaults.removeObject(forKey: k)
        }
        defaults.synchronize()
        call.resolve(["ok": true])
    }

    @objc func clearUpdateNotification(_ call: CAPPluginCall) {
        let defaults = UserDefaults(suiteName: Self.prefsSuite) ?? .standard
        defaults.removeObject(forKey: "lastBgNotifiedVersionCode")
        UNUserNotificationCenter.current().removeDeliveredNotifications(withIdentifiers: ["mutafawiqat_update_available"])
        UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: ["mutafawiqat_update_available"])
        call.resolve(["ok": true])
    }

    @objc func clearDeliveredNotifications(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            UNUserNotificationCenter.current().removeAllDeliveredNotifications()
            UIApplication.shared.applicationIconBadgeNumber = 0
        }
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
        let hasPlist = Bundle.main.path(forResource: "GoogleService-Info", ofType: "plist") != nil
        call.resolve(["configured": hasPlist])
    }

    @objc func showLocalAlerts(_ call: CAPPluginCall) {
        guard let alerts = call.getArray("alerts", JSObject.self), !alerts.isEmpty else {
            call.resolve(["shown": 0])
            return
        }
        var shown = 0
        for item in alerts.prefix(6) {
            let id = (item["id"] as? String) ?? UUID().uuidString
            let type = (item["type"] as? String) ?? "notice"
            let title = ((item["title"] as? String) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            let message = ((item["message"] as? String) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            let targetTab = ((item["targetTab"] as? String) ?? "notices").trimmingCharacters(in: .whitespacesAndNewlines)
            if title.isEmpty && message.isEmpty { continue }

            let isUpdate = (type == "update")
            let identifier = isUpdate ? "mutafawiqat_update_available" : "mtf_\(abs(id.hashValue))"
            Self.postIosNotification(
                identifier: identifier,
                title: title.isEmpty ? "بوابة المتفوقات" : title,
                body: message,
                userInfo: isUpdate ? ["action": "open_update", "alertType": "update"] : ["targetTab": targetTab, "alertType": type]
            )
            shown += 1
        }
        call.resolve(["shown": shown])
    }

    @objc func getBackgroundSyncStatus(_ call: CAPPluginCall) {
        let defaults = UserDefaults(suiteName: Self.prefsSuite) ?? .standard
        UNUserNotificationCenter.current().getNotificationSettings { settings in
            let enabled = settings.authorizationStatus == .authorized || settings.authorizationStatus == .provisional
            let hasPlist = Bundle.main.path(forResource: "GoogleService-Info", ofType: "plist") != nil
            call.resolve([
                "notificationsEnabled": enabled,
                "ignoringBatteryOptimizations": true,
                "firebaseMessagingConfigured": hasPlist,
                "foregroundServiceRunning": false,
                "exactAlarmAllowed": true,
                "lastBgSyncAt": defaults.double(forKey: "lastBgSyncAt"),
                "lastBgSyncStatus": defaults.string(forKey: "lastBgSyncStatus") ?? "",
                "isOemRestricted": false,
                "manufacturer": "Apple"
            ])
        }
    }

    @objc func requestIgnoreBatteryOptimizations(_ call: CAPPluginCall) {
        call.resolve(["opened": false, "alreadyIgnoring": true])
    }

    @objc func requestExactAlarmPermission(_ call: CAPPluginCall) {
        call.resolve(["opened": false, "alreadyAllowed": true])
    }

    @objc func openAppNotificationSettings(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if #available(iOS 16.0, *), let url = URL(string: UIApplication.openNotificationSettingsURLString) {
                UIApplication.shared.open(url, options: [:]) { ok in
                    call.resolve(["opened": ok])
                }
            } else if let url = URL(string: UIApplication.openSettingsURLString) {
                UIApplication.shared.open(url, options: [:]) { ok in
                    call.resolve(["opened": ok])
                }
            } else {
                call.resolve(["opened": false])
            }
        }
    }

    @objc func openOemAutostartSettings(_ call: CAPPluginCall) {
        openAppNotificationSettings(call)
    }

    @objc func sendTestHeadsUpNotification(_ call: CAPPluginCall) {
        Self.postIosNotification(
            identifier: "mutafawiqat_test_popup",
            title: "اختبار الإشعار المنبثق — بوابة المتفوقات",
            body: "إذا ظهر هذا التنبيه أعلى الشاشة مع الصوت، فالتنبيهات المنبثقة مفعلة بنجاح.",
            userInfo: ["targetTab": "notices", "alertType": "notice"]
        )
        call.resolve(["sent": true])
    }

    @objc func runBackgroundCheckNow(_ call: CAPPluginCall) {
        let defaults = UserDefaults(suiteName: Self.prefsSuite) ?? .standard
        Self.runIosBackgroundSync { ok in
            call.resolve([
                "ok": ok,
                "lastBgSyncAt": defaults.double(forKey: "lastBgSyncAt"),
                "lastBgSyncStatus": defaults.string(forKey: "lastBgSyncStatus") ?? ""
            ])
        }
    }

    static func scheduleNextIosBackgroundRefresh() {
        if #available(iOS 13.0, *) {
            let request = BGAppRefreshTaskRequest(identifier: bgTaskIdentifier)
            request.earliestBeginDate = Date(timeIntervalSinceNow: 15 * 60)
            try? BGTaskScheduler.shared.submit(request)
        }
    }

    static func postIosNotification(identifier: String, title: String, body: String, userInfo: [String: Any]) {
        let content = UNMutableNotificationContent()
        content.title = title
        content.body = body
        content.sound = .default
        content.userInfo = userInfo
        if #available(iOS 15.0, *) {
            content.interruptionLevel = .timeSensitive
        }
        let trigger = UNTimeIntervalNotificationTrigger(timeInterval: 0.2, repeats: false)
        let req = UNNotificationRequest(identifier: identifier, content: content, trigger: trigger)
        UNUserNotificationCenter.current().add(req, withCompletionHandler: nil)
    }

    static func runIosBackgroundSync(completion: @escaping (Bool) -> Void) {
        let defaults = UserDefaults(suiteName: prefsSuite) ?? .standard
        let repoSlug = normalizeGithubSlug(defaults.string(forKey: "githubRepo")) ?? defaultGithubRepo
        let group = DispatchGroup()
        let statusLock = NSLock()
        var updStatus = "upd:skip"
        var dataStatus = "data:skip"
        let setUpdStatus: (String) -> Void = { value in
            statusLock.lock()
            updStatus = value
            statusLock.unlock()
        }
        let setDataStatus: (String) -> Void = { value in
            statusLock.lock()
            dataStatus = value
            statusLock.unlock()
        }

        // 1. Check server release endpoint (if configured) or GitHub Releases for newer IPA
        group.enter()
        let savedOrigin = normalizeHttpsOrigin(defaults.string(forKey: "apiOrigin"))
        let encodedRepo = repoSlug.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? repoSlug
        let checkReleaseUrl = savedOrigin != nil
            ? "\(savedOrigin!)/api/app/release/latest?repo=\(encodedRepo)"
            : "https://github.com/\(repoSlug)/releases/latest/download/app-release.json"
        if let url = URL(string: checkReleaseUrl) {
            var req = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 15)
            req.setValue("application/json, */*", forHTTPHeaderField: "Accept")
            req.setValue("BawabatAlMutafaweqat-Updater/1.0 iOS", forHTTPHeaderField: "User-Agent")
            URLSession.shared.dataTask(with: req) { data, resp, _ in
                defer { group.leave() }
                guard let http = resp as? HTTPURLResponse, (200..<300).contains(http.statusCode),
                      let data = data,
                      let obj = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
                      ((obj["available"] as? Bool) ?? true) else {
                    setUpdStatus("upd:no_release")
                    return
                }
                let remoteCode = (obj["versionCode"] as? NSNumber)?.intValue ?? 0
                let rawBuild = (Bundle.main.infoDictionary?["CFBundleVersion"] as? String) ?? "1"
                let installedCode = Int(rawBuild.trimmingCharacters(in: .whitespacesAndNewlines)) ?? 1
                if remoteCode < 1 {
                    setUpdStatus("upd:invalid")
                    return
                }
                if installedCode >= remoteCode {
                    defaults.removeObject(forKey: "lastBgNotifiedVersionCode")
                    UNUserNotificationCenter.current().removeDeliveredNotifications(withIdentifiers: ["mutafawiqat_update_available"])
                    setUpdStatus("upd:up_to_date")
                    return
                }
                if defaults.integer(forKey: "lastBgNotifiedVersionCode") == remoteCode {
                    setUpdStatus("upd:already_notified")
                    return
                }
                let verName = (obj["versionName"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? "1.0.\(remoteCode)"
                let title = (obj["releaseTitle"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines)
                let notes = (obj["releaseNotes"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines)
                let finalTitle = (title?.isEmpty == false ? title! : "يتوفر إصدار أحدث من بوابة المتفوقات") + " (\(verName))"
                let finalNotes = notes?.isEmpty == false ? notes! : "افتحي التطبيق لتنزيل التحديث وتثبيته مباشرة."
                postIosNotification(
                    identifier: "mutafawiqat_update_available",
                    title: finalTitle,
                    body: finalNotes,
                    userInfo: ["action": "open_update", "alertType": "update"]
                )
                defaults.set(remoteCode, forKey: "lastBgNotifiedVersionCode")
                setUpdStatus("upd:notified:\(remoteCode)")
            }.resume()
        } else {
            group.leave()
        }

        // 2. Check Firestore REST API for new student alerts or admin direct messages
        let apiKey = defaults.string(forKey: "apiKey") ?? ""
        let projectId = defaults.string(forKey: "projectId") ?? ""
        let dbId = (defaults.string(forKey: "firestoreDatabaseId")?.isEmpty == false) ? defaults.string(forKey: "firestoreDatabaseId")! : "(default)"
        let refreshToken = defaults.string(forKey: "refreshToken") ?? ""
        let role = (defaults.string(forKey: "role") ?? "student").lowercased()
        let studentId = defaults.string(forKey: "studentId") ?? ""
        let adminId = defaults.string(forKey: "adminId") ?? ""

        if !apiKey.isEmpty, !projectId.isEmpty, !refreshToken.isEmpty, (!studentId.isEmpty || !adminId.isEmpty) {
            group.enter()
            exchangeIosRefreshToken(apiKey: apiKey, refreshToken: refreshToken) { idToken, nextRefresh in
                guard let idToken = idToken, !idToken.isEmpty else {
                    setDataStatus("fs:token_fail")
                    group.leave()
                    return
                }
                if let nextRefresh = nextRefresh, !nextRefresh.isEmpty, nextRefresh != refreshToken {
                    defaults.set(nextRefresh, forKey: "refreshToken")
                }
                let docsParent = "projects/\(projectId)/databases/\(dbId)/documents"
                if role == "admin" && !adminId.isEmpty {
                    queryIosFirestore(docsParent: docsParent, idToken: idToken, collection: "directMessages", field: "recipientAdminId", value: adminId) { rows in
                        defer { group.leave() }
                        guard let rows = rows else { setDataStatus("adm:query_fail"); return }
                        var prevUnread = Set<String>()
                        var hasBaseline = false
                        if let rawSnap = defaults.string(forKey: "adminSnapshotJson"),
                           let snapData = rawSnap.data(using: .utf8),
                           let snap = (try? JSONSerialization.jsonObject(with: snapData)) as? [String: Any],
                           (snap["adminId"] as? String) == adminId {
                            hasBaseline = true
                            prevUnread = Set((snap["unreadStudentMessageIds"] as? [String]) ?? [])
                        }
                        var nextUnread: [String] = []
                        var sent = 0
                        for row in rows {
                            let sender = stringField(row.fields, "senderRole", "student")
                            let read = boolField(row.fields, "isReadByAdmin", false)
                            if sender == "student" && !read {
                                nextUnread.append(row.id)
                                if hasBaseline && !prevUnread.contains(row.id) && sent < 5 {
                                    let sName = stringField(row.fields, "studentFullName", "طالبة")
                                    let body = stringField(row.fields, "body", "رسالة جديدة من الطالبة")
                                    postIosNotification(
                                        identifier: "mtf_adm_msg_\(row.id)",
                                        title: "رسالة جديدة من \(sName)",
                                        body: String(body.prefix(100)),
                                        userInfo: ["targetTab": "messages", "alertType": "message"]
                                    )
                                    sent += 1
                                }
                            }
                        }
                        let newSnap: [String: Any] = ["adminId": adminId, "unreadStudentMessageIds": nextUnread]
                        if let jsonData = try? JSONSerialization.data(withJSONObject: newSnap),
                           let jsonStr = String(data: jsonData, encoding: .utf8) {
                            defaults.set(jsonStr, forKey: "adminSnapshotJson")
                        }
                        setDataStatus("adm:sent:\(sent)")
                    }
                } else if !studentId.isEmpty {
                    checkIosStudentAlerts(defaults: defaults, docsParent: docsParent, idToken: idToken, studentId: studentId) { status in
                        setDataStatus(status)
                        group.leave()
                    }
                } else {
                    group.leave()
                }
            }
        }

        group.notify(queue: .main) {
            statusLock.lock()
            let finalUpd = updStatus
            let finalData = dataStatus
            statusLock.unlock()
            defaults.set(Date().timeIntervalSince1970 * 1000.0, forKey: "lastBgSyncAt")
            defaults.set("\(finalUpd)|\(finalData)", forKey: "lastBgSyncStatus")
            defaults.synchronize()
            completion(true)
        }
    }

    private struct IosDocRow {
        let id: String
        let fields: [String: Any]
    }

    private static func exchangeIosRefreshToken(apiKey: String, refreshToken: String, completion: @escaping (String?, String?) -> Void) {
        guard let encodedKey = apiKey.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed),
              let url = URL(string: "https://securetoken.googleapis.com/v1/token?key=\(encodedKey)"),
              let encodedTok = refreshToken.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) else {
            completion(nil, nil)
            return
        }
        var req = URLRequest(url: url, timeoutInterval: 15)
        req.httpMethod = "POST"
        req.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        req.httpBody = "grant_type=refresh_token&refresh_token=\(encodedTok)".data(using: .utf8)
        URLSession.shared.dataTask(with: req) { data, resp, _ in
            guard let http = resp as? HTTPURLResponse, (200..<300).contains(http.statusCode),
                  let data = data,
                  let obj = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else {
                completion(nil, nil)
                return
            }
            completion(obj["id_token"] as? String, obj["refresh_token"] as? String)
        }.resume()
    }

    private static func queryIosFirestore(docsParent: String, idToken: String, collection: String, field: String, value: String, completion: @escaping ([IosDocRow]?) -> Void) {
        guard let url = URL(string: "https://firestore.googleapis.com/v1/\(docsParent):runQuery") else {
            completion(nil)
            return
        }
        let bodyObj: [String: Any] = [
            "structuredQuery": [
                "from": [["collectionId": collection]],
                "where": [
                    "fieldFilter": [
                        "field": ["fieldPath": field],
                        "op": "EQUAL",
                        "value": ["stringValue": value]
                    ]
                ],
                "limit": 150
            ]
        ]
        var req = URLRequest(url: url, timeoutInterval: 18)
        req.httpMethod = "POST"
        req.setValue("Bearer \(idToken)", forHTTPHeaderField: "Authorization")
        req.setValue("application/json; charset=UTF-8", forHTTPHeaderField: "Content-Type")
        req.httpBody = try? JSONSerialization.data(withJSONObject: bodyObj)
        URLSession.shared.dataTask(with: req) { data, resp, _ in
            guard let http = resp as? HTTPURLResponse, (200..<300).contains(http.statusCode),
                  let data = data,
                  let rows = (try? JSONSerialization.jsonObject(with: data)) as? [[String: Any]] else {
                completion(nil)
                return
            }
            var result: [IosDocRow] = []
            for row in rows {
                guard let doc = row["document"] as? [String: Any],
                      let name = doc["name"] as? String,
                      let id = name.split(separator: "/").last.map(String.init) else { continue }
                result.append(IosDocRow(id: id, fields: (doc["fields"] as? [String: Any]) ?? [:]))
            }
            completion(result)
        }.resume()
    }

    private static func checkIosStudentAlerts(defaults: UserDefaults, docsParent: String, idToken: String, studentId: String, completion: @escaping (String) -> Void) {
        guard let rawSnap = defaults.string(forKey: "snapshotJson"),
              let snapData = rawSnap.data(using: .utf8),
              var snap = (try? JSONSerialization.jsonObject(with: snapData)) as? [String: Any],
              (snap["studentId"] as? String) == studentId else {
            completion("stu:no_snap")
            return
        }
        let inner = DispatchGroup()
        let stateLock = NSLock()
        var sentCount = 0

        inner.enter()
        queryIosFirestore(docsParent: docsParent, idToken: idToken, collection: "notices", field: "studentId", value: studentId) { rows in
            defer { inner.leave() }
            guard let rows = rows else { return }
            stateLock.lock()
            let prevSet = Set((snap["unreadNoticeIds"] as? [String]) ?? [])
            var nextIds: [String] = []
            for row in rows {
                if !boolField(row.fields, "isRead", false) && !boolField(row.fields, "hiddenByStudent", false) {
                    nextIds.append(row.id)
                    if !prevSet.contains(row.id) && sentCount < 5 {
                        let title = stringField(row.fields, "title", "وصل تبليغ جديد إلى حسابكِ")
                        postIosNotification(identifier: "mtf_notice_\(row.id)", title: "تبليغ جديد من الإدارة", body: title, userInfo: ["targetTab": "notices", "alertType": "notice"])
                        sentCount += 1
                    }
                }
            }
            snap["unreadNoticeIds"] = nextIds
            stateLock.unlock()
        }

        inner.enter()
        queryIosFirestore(docsParent: docsParent, idToken: idToken, collection: "grades", field: "studentId", value: studentId) { rows in
            defer { inner.leave() }
            guard let rows = rows else { return }
            stateLock.lock()
            let prevMap = (snap["gradeSignatures"] as? [String: String]) ?? [:]
            var nextMap: [String: String] = [:]
            for row in rows {
                let subj = stringField(row.fields, "subject", "")
                let score = numField(row.fields, "score", "0")
                let maxScore = numField(row.fields, "maxScore", "100")
                let term = stringField(row.fields, "term", "")
                let note = stringField(row.fields, "teacherNote", "")
                let updatedAt = tsField(row.fields, "updatedAt")
                let sig = "\(subj)|\(score)|\(maxScore)|\(term)|\(note)|\(updatedAt)"
                nextMap[row.id] = sig
                if prevMap[row.id] != sig && sentCount < 5 {
                    let isNew = (prevMap[row.id] == nil)
                    postIosNotification(
                        identifier: "mtf_grade_\(row.id)",
                        title: isNew ? "تمت إضافة درجة جديدة" : "تم تحديث درجة دراسية",
                        body: "\(subj) — \(score)/\(maxScore)",
                        userInfo: ["targetTab": "grades", "alertType": "grade"]
                    )
                    sentCount += 1
                }
            }
            snap["gradeSignatures"] = nextMap
            stateLock.unlock()
        }

        inner.enter()
        queryIosFirestore(docsParent: docsParent, idToken: idToken, collection: "directMessages", field: "studentId", value: studentId) { rows in
            defer { inner.leave() }
            guard let rows = rows else { return }
            stateLock.lock()
            let prevSet = Set((snap["unreadMessageIds"] as? [String]) ?? [])
            var nextIds: [String] = []
            for row in rows {
                if stringField(row.fields, "senderRole", "student") == "admin" && !boolField(row.fields, "isReadByStudent", false) && !boolField(row.fields, "hiddenByStudent", false) {
                    nextIds.append(row.id)
                    if !prevSet.contains(row.id) && sentCount < 5 {
                        let body = stringField(row.fields, "body", "وصل رد جديد من الإدارة")
                        postIosNotification(identifier: "mtf_msg_\(row.id)", title: "رد جديد من الإدارة", body: String(body.prefix(100)), userInfo: ["targetTab": "messages", "alertType": "message"])
                        sentCount += 1
                    }
                }
            }
            snap["unreadMessageIds"] = nextIds
            stateLock.unlock()
        }

        if snap["examSignatures"] != nil {
            inner.enter()
            queryIosFirestore(docsParent: docsParent, idToken: idToken, collection: "exams", field: "studentId", value: studentId) { rows in
                defer { inner.leave() }
                guard let rows = rows else { return }
                stateLock.lock()
                let prevMap = (snap["examSignatures"] as? [String: String]) ?? [:]
                var nextMap: [String: String] = [:]
                for row in rows {
                    let subj = stringField(row.fields, "subject", "")
                    let examDate = stringField(row.fields, "examDate", "")
                    let examTime = stringField(row.fields, "examTime", "")
                    let hall = stringField(row.fields, "hall", "")
                    let syllabus = stringField(row.fields, "syllabus", "")
                    let sig = "\(subj)|\(examDate)|\(examTime)|\(hall)|\(syllabus)"
                    nextMap[row.id] = sig
                    if prevMap[row.id] != sig && sentCount < 5 {
                        let isNew = (prevMap[row.id] == nil)
                        postIosNotification(
                            identifier: "mtf_exam_\(row.id)",
                            title: isNew ? "تمت إضافة موعد امتحان جديد" : "تم تحديث موعد امتحان",
                            body: "\(subj) · \(examDate)",
                            userInfo: ["targetTab": "exams", "alertType": "exam"]
                        )
                        sentCount += 1
                    }
                }
                snap["examSignatures"] = nextMap
                stateLock.unlock()
            }
        }

        inner.notify(queue: .global(qos: .utility)) {
            stateLock.lock()
            let finalSent = sentCount
            let finalSnap = snap
            stateLock.unlock()
            if (defaults.string(forKey: "studentId") ?? "") == studentId,
               let d = try? JSONSerialization.data(withJSONObject: finalSnap),
               let s = String(data: d, encoding: .utf8) {
                defaults.set(s, forKey: "snapshotJson")
            }
            completion("stu:sent:\(finalSent)")
        }
    }

    private static func stringField(_ fields: [String: Any], _ key: String, _ fallback: String) -> String {
        return ((fields[key] as? [String: Any])?["stringValue"] as? String) ?? fallback
    }

    private static func boolField(_ fields: [String: Any], _ key: String, _ fallback: Bool) -> Bool {
        return ((fields[key] as? [String: Any])?["booleanValue"] as? Bool) ?? fallback
    }

    private static func numField(_ fields: [String: Any], _ key: String, _ fallback: String) -> String {
        guard let f = fields[key] as? [String: Any] else { return fallback }
        if let i = f["integerValue"] as? String { return i }
        if let d = f["doubleValue"] as? NSNumber { return d.stringValue }
        return fallback
    }

    private static func tsField(_ fields: [String: Any], _ key: String) -> String {
        guard let f = fields[key] as? [String: Any] else { return "" }
        if let t = f["timestampValue"] as? String { return t }
        if let s = f["stringValue"] as? String { return s }
        return ""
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

    @objc func cancelDownload(_ call: CAPPluginCall) {
        cancelRequested = true
        activeDownloadTask?.cancel()
        activeDownloadTask = nil
        downloadSession?.invalidateAndCancel()
        downloadSession = nil
        let pendingCall = activeCall
        activeCall = nil
        emitProgress(stage: "canceled", percent: 0, bytesRead: 0, totalBytes: -1)
        pendingCall?.resolve([
            "status": "canceled",
            "fileReady": false
        ])
        call.resolve(["ok": true])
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
        cancelRequested = false
        activeCall = call
        lastNotifyTime = 0
        emitProgress(stage: "connecting", percent: 0, bytesRead: 0, totalBytes: -1)

        let config = URLSessionConfiguration.default
        config.timeoutIntervalForRequest = 30
        config.timeoutIntervalForResource = 300
        let session = URLSession(configuration: config, delegate: self, delegateQueue: nil)
        downloadSession = session
        let task = session.downloadTask(with: url)
        activeDownloadTask = task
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
            activeDownloadTask = nil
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
            currentCall?.reject("تعذر حفظ حزمة التحديث داخل الجهاز.", nil, error)
        }
    }

    public func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        guard let error = error else { return }
        if cancelRequested {
            cancelRequested = false
            return
        }
        let currentCall = activeCall
        activeCall = nil
        activeDownloadTask = nil
        downloadSession?.invalidateAndCancel()
        downloadSession = nil
        emitProgress(stage: "error", percent: 0, bytesRead: 0, totalBytes: -1)
        currentCall?.reject("تعذر تنزيل التحديث مباشرة في الوقت الحالي.", nil, error)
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
