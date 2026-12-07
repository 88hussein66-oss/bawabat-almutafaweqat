import 'endpoint_vault.dart';

class AppConfig {
  // Canonical package & school identity (zero user credentials or plain server URLs stored in client bundle)
  static const String packageName = 'abu_edwad_baneen';
  static const String packageId = 'iq.edu.abu_edwad_baneen';
  static const String brandName = 'بوابة المتفوقات';
  static const String schoolName = 'ثانوية المتفوقات الثانية في تربية ميسان';

  // Supervisor appears directly above student/creator at the bottom
  static const String defaultSupervisorCredit = 'Supervised by: Ms. Shahrazad';
  static const String defaultPreparerCredit =
      'Prepared by: Um Al-Baneen Hussein · 2nd Intermediate Grade (A)';

  // Pass sealed endpoint token at build time: --dart-define=SEALED_API_ENDPOINT=mtf1....
  // Zero plaintext hosting URL is stored in source code or compiled APK/IPA strings.
  static const String sealedEndpointToken = String.fromEnvironment(
    'SEALED_API_ENDPOINT',
    defaultValue: '',
  );

  static String resolveRuntimeBaseUrl([String? overrideSealedToken]) {
    final token = (overrideSealedToken != null && overrideSealedToken.trim().isNotEmpty)
        ? overrideSealedToken.trim()
        : sealedEndpointToken;
    final resolved = EndpointVault.unseal(token);
    if (resolved == null) {
      throw StateError('رمز الاتصال المشفر غير مهيأ.');
    }
    return resolved;
  }
}
