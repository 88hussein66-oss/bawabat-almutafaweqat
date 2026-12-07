import 'dart:convert';
import 'dart:typed_data';
import 'package:http/http.dart' as http;
import '../config/app_config.dart';
import '../config/endpoint_vault.dart';

class ApiException implements Exception {
  final int statusCode;
  final String message;
  ApiException(this.statusCode, this.message);
  @override
  String toString() => message;
}

class ApiService {
  final String sealedEndpoint;
  String? _token;

  ApiService({String? sealedEndpoint})
      : sealedEndpoint = sealedEndpoint ?? AppConfig.sealedEndpointToken;

  void setToken(String? token) {
    _token = token;
  }

  String? get token => _token;

  Map<String, String> _headers({bool jsonBody = true}) {
    final map = <String, String>{
      'X-Requested-With': 'AbuEdwadBaneen-Client',
    };
    if (jsonBody) map['Content-Type'] = 'application/json; charset=utf-8';
    if (_token != null && _token!.isNotEmpty) {
      map['Authorization'] = 'Bearer $_token';
    }
    return map;
  }

  Future<Map<String, dynamic>> _requestJson(
    String method,
    String path, {
    Map<String, dynamic>? body,
  }) async {
    final uri = EndpointVault.buildEndpointUri(sealedEndpoint, path);
    late http.Response res;
    if (method == 'GET') {
      res = await http.get(uri, headers: _headers(jsonBody: false));
    } else if (method == 'POST') {
      res = await http.post(uri, headers: _headers(), body: jsonEncode(body ?? {}));
    } else if (method == 'PATCH') {
      res = await http.patch(uri, headers: _headers(), body: jsonEncode(body ?? {}));
    } else if (method == 'DELETE') {
      res = await http.delete(uri, headers: _headers(jsonBody: false));
    } else {
      throw UnsupportedError('Unsupported HTTP method: $method');
    }

    final decoded = res.body.isNotEmpty
        ? jsonDecode(utf8.decode(res.bodyBytes)) as Map<String, dynamic>
        : <String, dynamic>{};

    if (res.statusCode < 200 || res.statusCode >= 300) {
      throw ApiException(
        res.statusCode,
        (decoded['error'] as String?) ?? 'حدث خطأ أثناء الاتصال بالخادم.',
      );
    }
    return decoded;
  }

  Future<Map<String, dynamic>> checkVersion() => _requestJson('GET', '/api/app/version');

  Future<Map<String, dynamic>> login({
    required String role, // 'student' | 'admin'
    required String username,
    required String password,
    bool rememberMe = true,
  }) async {
    final data = await _requestJson('POST', '/api/auth/login', body: {
      'role': role,
      'username': username,
      'password': password,
      'rememberMe': rememberMe,
    });
    _token = data['token'] as String?;
    return data;
  }

  Future<void> logout() async {
    try {
      await _requestJson('POST', '/api/auth/logout');
    } finally {
      _token = null;
    }
  }

  // Student Portal
  Future<Map<String, dynamic>> getStudentPortal() =>
      _requestJson('GET', '/api/student/portal');

  Future<Map<String, dynamic>> uploadStudentAvatar({
    required String fileName,
    required String mimeType,
    required Uint8List bytes,
  }) =>
      _requestJson('POST', '/api/student/avatar', body: {
        'fileName': fileName,
        'mimeType': mimeType,
        'dataBase64': base64Encode(bytes),
      });

  Future<Map<String, dynamic>> deleteStudentAvatar() =>
      _requestJson('DELETE', '/api/student/avatar');

  Future<Uint8List?> fetchStudentAvatarBytes(String studentId) async {
    final uri = EndpointVault.buildEndpointUri(
      sealedEndpoint,
      '/api/students/${Uri.encodeComponent(studentId)}/avatar',
    );
    final res = await http.get(uri, headers: _headers(jsonBody: false));
    if (res.statusCode != 200) return null;
    return res.bodyBytes;
  }

  Future<Map<String, dynamic>> sendDirectMessage({
    required String recipientAdminId,
    required String subject,
    required String body,
  }) =>
      _requestJson('POST', '/api/student/messages', body: {
        'recipientAdminId': recipientAdminId,
        'subject': subject,
        'body': body,
      });

  // Admin: Students, Ban, Credentials Directory & Excel Import
  Future<Map<String, dynamic>> listStudents() =>
      _requestJson('GET', '/api/admin/students');

  Future<Map<String, dynamic>> toggleStudentMessagingBlock({
    required String studentId,
    required bool blocked,
    String reason = '',
  }) =>
      _requestJson('PATCH', '/api/admin/students/$studentId/messaging-block', body: {
        'blocked': blocked,
        'reason': reason,
      });

  Future<Map<String, dynamic>> listCredentialsDirectory() =>
      _requestJson('GET', '/api/admin/credentials');

  Future<Map<String, dynamic>> importCredentialsFromExcelOrText({
    String? fileName,
    Uint8List? fileBytes,
    String? rawText,
    required String defaultGrade,
    required String defaultSection,
  }) =>
      _requestJson('POST', '/api/admin/credentials/import', body: {
        if (fileName != null) 'fileName': fileName,
        if (fileBytes != null) 'dataBase64': base64Encode(fileBytes),
        if (rawText != null) 'rawText': rawText,
        'defaultGrade': defaultGrade,
        'defaultSection': defaultSection,
      });

  Future<Map<String, dynamic>> createSingleAutoStudent({
    required String fullName,
    required String gradeLevel,
    required String section,
  }) =>
      _requestJson('POST', '/api/admin/students', body: {
        'fullName': fullName,
        'gradeLevel': gradeLevel,
        'section': section,
        'autoGenerate': true,
      });

  Future<Map<String, dynamic>> regenerateStudentPassword(String studentId) =>
      _requestJson('POST', '/api/admin/credentials/$studentId/regenerate');

  // Online App Update Publisher (never deletes user data)
  Future<Map<String, dynamic>> publishAppRelease({
    required String versionLabel,
    required String releaseTitle,
    required String releaseNotes,
    required String supervisorCredit,
    required String preparerCredit,
  }) =>
      _requestJson('POST', '/api/admin/app-release', body: {
        'versionLabel': versionLabel,
        'releaseTitle': releaseTitle,
        'releaseNotes': releaseNotes,
        'supervisorCredit': supervisorCredit,
        'preparerCredit': preparerCredit,
      });
}
