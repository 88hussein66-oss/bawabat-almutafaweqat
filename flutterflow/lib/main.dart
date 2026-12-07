import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'config/app_config.dart';
import 'pages/admin_dashboard_page.dart';
import 'pages/auth_page.dart';
import 'pages/student_portal_page.dart';
import 'services/api_service.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const MutafawiqatApp());
}

class MutafawiqatApp extends StatefulWidget {
  const MutafawiqatApp({super.key});

  @override
  State<MutafawiqatApp> createState() => _MutafawiqatAppState();
}

class _MutafawiqatAppState extends State<MutafawiqatApp> {
  final ApiService _api = ApiService();
  final FlutterSecureStorage _secureStorage = const FlutterSecureStorage();
  Map<String, dynamic>? _sessionUser;
  String? _initialBuildId;
  Map<String, dynamic>? _pendingUpdate;
  String _supervisorCredit = AppConfig.defaultSupervisorCredit;
  String _preparerCredit = AppConfig.defaultPreparerCredit;
  Timer? _versionTimer;

  @override
  void initState() {
    super.initState();
    _restoreSession();
    _checkOnlineVersion();
    _versionTimer = Timer.periodic(
      const Duration(seconds: 45),
      (_) => _checkOnlineVersion(),
    );
  }

  @override
  void dispose() {
    _versionTimer?.cancel();
    super.dispose();
  }

  Future<void> _restoreSession() async {
    final token = await _secureStorage.read(key: 'auth_token');
    if (token == null || token.isEmpty) return;
    _api.setToken(token);
  }

  Future<void> _checkOnlineVersion() async {
    try {
      final data = await _api.checkVersion();
      final cfg = data['releaseConfig'] as Map<String, dynamic>?;
      final buildId = (data['buildId'] ?? '').toString();
      if (!mounted) return;
      setState(() {
        if (cfg != null) {
          _supervisorCredit =
              (cfg['supervisorCredit'] ?? AppConfig.defaultSupervisorCredit).toString();
          _preparerCredit =
              (cfg['preparerCredit'] ?? AppConfig.defaultPreparerCredit).toString();
        }
        if (_initialBuildId == null) {
          _initialBuildId = buildId;
        } else if (buildId.isNotEmpty && buildId != _initialBuildId) {
          _pendingUpdate = {
            'buildId': buildId,
            'version': data['version'],
            'title': cfg?['releaseTitle'] ?? 'يتوفر تحديث أونلاين جديد',
            'notes': cfg?['releaseNotes'] ??
                'يتم التحديث أونلاين مع الحفاظ الكامل على جميع حساباتك وبياناتك.',
          };
        }
      });
    } catch (_) {
      // ignore offline errors
    }
  }

  void _applyOnlineUpdate() {
    if (_pendingUpdate == null) return;
    setState(() {
      _initialBuildId = _pendingUpdate!['buildId']?.toString();
      _pendingUpdate = null;
    });
  }

  Future<void> _handleAuthenticated(Map<String, dynamic> loginRes) async {
    final token = (loginRes['token'] ?? '').toString();
    if (token.isNotEmpty) {
      await _secureStorage.write(key: 'auth_token', value: token);
    }
    setState(() {
      _sessionUser = loginRes['user'] as Map<String, dynamic>?;
    });
  }

  Future<void> _handleLogout() async {
    await _api.logout();
    await _secureStorage.delete(key: 'auth_token');
    if (!mounted) return;
    setState(() {
      _sessionUser = null;
    });
  }

  @override
  Widget build(BuildContext context) {
    final role = _sessionUser?['role']?.toString();
    return MaterialApp(
      debugShowCheckedModeBanner: false,
      title: AppConfig.brandName,
      locale: const Locale('ar', 'IQ'),
      supportedLocales: const [Locale('ar', 'IQ'), Locale('en', 'US')],
      localizationsDelegates: const [
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
      ],
      theme: ThemeData(
        useMaterial3: true,
        colorSchemeSeed: const Color(0xFF0F4C81),
        scaffoldBackgroundColor: const Color(0xFFF8FAFC),
      ),
      home: Directionality(
        textDirection: TextDirection.rtl,
        child: Stack(
          children: [
            if (_sessionUser == null)
              AuthPage(
                api: _api,
                supervisorCredit: _supervisorCredit,
                preparerCredit: _preparerCredit,
                onAuthenticated: _handleAuthenticated,
              )
            else if (role == 'admin')
              AdminDashboardPage(
                api: _api,
                user: _sessionUser!,
                onLogout: _handleLogout,
                onRefreshVersion: _checkOnlineVersion,
              )
            else
              StudentPortalPage(
                api: _api,
                onLogout: _handleLogout,
              ),
            if (_pendingUpdate != null)
              Positioned(
                top: 16,
                left: 16,
                right: 16,
                child: SafeArea(
                  child: Material(
                    color: const Color(0xFF0F4C81),
                    borderRadius: BorderRadius.circular(14),
                    elevation: 6,
                    child: Padding(
                      padding: const EdgeInsets.all(14),
                      child: Row(
                        children: [
                          const Icon(Icons.cloud_download, color: Colors.white),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Text(
                                  '${_pendingUpdate!['title']} (${_pendingUpdate!['version']})',
                                  style: const TextStyle(
                                      color: Colors.white,
                                      fontWeight: FontWeight.bold,
                                      fontSize: 13),
                                ),
                                Text(
                                  '${_pendingUpdate!['notes']}',
                                  style: const TextStyle(color: Colors.white70, fontSize: 11),
                                ),
                              ],
                            ),
                          ),
                          ElevatedButton(
                            onPressed: _applyOnlineUpdate,
                            child: const Text('تحديث الآن'),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}
