// Ready-to-paste Custom Actions for FlutterFlow (Custom Code -> Custom Actions)
// Add packages in FlutterFlow Pubspec Dependencies: http, crypto, file_picker, image_picker, pdf, printing

import 'dart:convert';
import 'dart:typed_data';
import 'package:file_picker/file_picker.dart';
import 'package:http/http.dart' as http;
import 'package:image_picker/image_picker.dart';
import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;
import 'package:printing/printing.dart';
import '../config/endpoint_vault.dart';

/// Custom Action 1: Check online app updates without wiping any local user state
Future<dynamic> checkOnlineUpdateAction(
  String sealedEndpoint,
  String currentBuildId,
) async {
  try {
    final uri = EndpointVault.buildEndpointUri(sealedEndpoint, '/api/app/version');
    final res = await http.get(
      uri,
      headers: {
        'Cache-Control': 'no-store',
        'X-Requested-With': 'AbuEdwadBaneen-Client',
      },
    );
    if (res.statusCode != 200) return {'hasUpdate': false};
    final data = jsonDecode(utf8.decode(res.bodyBytes)) as Map<String, dynamic>;
    final incomingBuild = (data['buildId'] ?? '').toString();
    final hasUpdate =
        currentBuildId.isNotEmpty && incomingBuild.isNotEmpty && incomingBuild != currentBuildId;
    return {
      'hasUpdate': hasUpdate,
      'buildId': incomingBuild,
      'version': data['version'],
      'releaseConfig': data['releaseConfig'],
    };
  } catch (_) {
    return {'hasUpdate': false};
  }
}

/// Custom Action 2: Pick & upload student profile photo (JPG/PNG/WEBP, max 2MB)
Future<String?> uploadStudentAvatarAction(
  String sealedEndpoint,
  String authToken,
) async {
  final picker = ImagePicker();
  final picked = await picker.pickImage(source: ImageSource.gallery, maxWidth: 1024, imageQuality: 85);
  if (picked == null) return null;
  final bytes = await picked.readAsBytes();
  if (bytes.length > 2 * 1024 * 1024) {
    return 'حجم الصورة يجب ألا يتجاوز 2 ميجابايت.';
  }
  final lower = picked.name.toLowerCase();
  final mime = lower.endsWith('.png')
      ? 'image/png'
      : lower.endsWith('.webp')
          ? 'image/webp'
          : 'image/jpeg';

  final uri = EndpointVault.buildEndpointUri(sealedEndpoint, '/api/student/avatar');
  final res = await http.post(
    uri,
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer $authToken',
      'X-Requested-With': 'AbuEdwadBaneen-Client',
    },
    body: jsonEncode({
      'fileName': picked.name,
      'mimeType': mime,
      'dataBase64': base64Encode(bytes),
    }),
  );
  if (res.statusCode >= 200 && res.statusCode < 300) return null;
  final err = jsonDecode(utf8.decode(res.bodyBytes)) as Map<String, dynamic>;
  return (err['error'] ?? 'تعذر رفع الصورة.').toString();
}

/// Custom Action 3: Pick Excel (.xlsx/.csv) file and auto-generate online encrypted credentials
Future<dynamic> importExcelCredentialsAction(
  String sealedEndpoint,
  String authToken,
  String defaultGrade,
  String defaultSection,
) async {
  final result = await FilePicker.platform.pickFiles(
    type: FileType.custom,
    allowedExtensions: ['xlsx', 'csv', 'txt'],
    withData: true,
  );
  if (result == null || result.files.isEmpty) return {'cancelled': true};
  final file = result.files.first;
  final Uint8List? bytes = file.bytes;
  if (bytes == null || bytes.isEmpty) return {'error': 'الملف فارغ.'};

  final uri = EndpointVault.buildEndpointUri(sealedEndpoint, '/api/admin/credentials/import');
  final res = await http.post(
    uri,
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer $authToken',
      'X-Requested-With': 'AbuEdwadBaneen-Client',
    },
    body: jsonEncode({
      'fileName': file.name,
      'dataBase64': base64Encode(bytes),
      'defaultGrade': defaultGrade,
      'defaultSection': defaultSection,
    }),
  );
  return jsonDecode(utf8.decode(res.bodyBytes));
}

/// Custom Action 4: Print formatted credential cards for all students
Future<void> printAllCredentialsAction(
  List<dynamic> credentials,
  String schoolName,
) async {
  final doc = pw.Document();
  doc.addPage(
    pw.MultiPage(
      pageFormat: PdfPageFormat.a4,
      build: (ctx) => [
        pw.Header(
          level: 0,
          child: pw.Text('$schoolName — Student Credentials',
              style: pw.TextStyle(fontSize: 16, fontWeight: pw.FontWeight.bold)),
        ),
        pw.Wrap(
          spacing: 12,
          runSpacing: 12,
          children: credentials.map((raw) {
            final item = raw as Map<String, dynamic>;
            return pw.Container(
              width: 230,
              padding: const pw.EdgeInsets.all(10),
              decoration: pw.BoxDecoration(
                border: pw.Border.all(color: PdfColors.grey600),
                borderRadius: pw.BorderRadius.circular(6),
              ),
              child: pw.Column(
                crossAxisAlignment: pw.CrossAxisAlignment.start,
                children: [
                  pw.Text('${item['fullName'] ?? ''}',
                      style: pw.TextStyle(fontWeight: pw.FontWeight.bold)),
                  pw.Text('${item['gradeLevel'] ?? ''} · ${item['section'] ?? ''}',
                      style: const pw.TextStyle(fontSize: 9)),
                  pw.SizedBox(height: 4),
                  pw.Text('User: ${item['username'] ?? '-'}',
                      style: const pw.TextStyle(fontSize: 10)),
                  pw.Text('Pass: ${item['password'] ?? '-'}',
                      style: const pw.TextStyle(fontSize: 10)),
                ],
              ),
            );
          }).toList(),
        ),
      ],
    ),
  );
  await Printing.layoutPdf(onLayout: (_) async => doc.save());
}
