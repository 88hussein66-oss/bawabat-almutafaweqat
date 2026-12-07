import 'dart:convert';
import 'dart:typed_data';
import 'package:crypto/crypto.dart';
import 'app_config.dart';

class EndpointVault {
  static const String _canonicalSha256 =
      '9c838b3a9325744b0a7a476cf7d00d6e736d36066ce3f12438c8ba3a721b6fcf';

  static String get _sealDomain =>
      '${AppConfig.packageName}::${AppConfig.packageId}::$_canonicalSha256';

  static bool _constantTimeEqual(String a, String b) {
    if (a.length != b.length) return false;
    var diff = 0;
    for (var i = 0; i < a.length; i++) {
      diff |= a.codeUnitAt(i) ^ b.codeUnitAt(i);
    }
    return diff == 0;
  }

  static Uint8List? _hexToBytes(String hex) {
    if (hex.length.isOdd || !RegExp(r'^[0-9a-fA-F]+$').hasMatch(hex)) {
      return null;
    }
    final out = Uint8List(hex.length ~/ 2);
    for (var i = 0; i < out.length; i++) {
      out[i] = int.parse(hex.substring(i * 2, i * 2 + 2), radix: 16);
    }
    return out;
  }

  static String _bytesToHex(Uint8List bytes) {
    final buf = StringBuffer();
    for (final b in bytes) {
      buf.write(b.toRadixString(16).padLeft(2, '0'));
    }
    return buf.toString();
  }

  /// Unseals an mtf1.<nonce>.<cipher>.<mac> hosting token strictly in volatile RAM.
  /// Returns null if tampered or invalid. Never persists plaintext host URLs.
  static String? unseal(String? sealedToken) {
    if (sealedToken == null) return null;
    final parts = sealedToken.trim().split('.');
    if (parts.length != 4 || parts[0] != 'mtf1') return null;
    final nonce = parts[1].toLowerCase();
    final cipherHex = parts[2].toLowerCase();
    final macHex = parts[3].toLowerCase();
    if (!RegExp(r'^[0-9a-f]{16,32}$').hasMatch(nonce) ||
        !RegExp(r'^[0-9a-f]{32}$').hasMatch(macHex)) {
      return null;
    }

    final expectedMac = sha256
        .convert(utf8.encode('$_sealDomain::mac::$nonce::$cipherHex'))
        .toString()
        .substring(0, 32);
    if (!_constantTimeEqual(macHex, expectedMac)) {
      return null;
    }

    final cipherBytes = _hexToBytes(cipherHex);
    if (cipherBytes == null) return null;

    final plain = Uint8List(cipherBytes.length);
    for (var blockIdx = 0; blockIdx * 32 < cipherBytes.length; blockIdx++) {
      final keyBlock = sha256
          .convert(utf8.encode('$_sealDomain::ks::$nonce::$blockIdx'))
          .bytes;
      final start = blockIdx * 32;
      final end = (start + 32 < cipherBytes.length) ? start + 32 : cipherBytes.length;
      for (var i = start; i < end; i++) {
        plain[i] = cipherBytes[i] ^ keyBlock[i - start];
      }
    }

    try {
      final decoded = utf8.decode(plain).trim().replaceAll(RegExp(r'/+$'), '');
      final uri = Uri.tryParse(decoded);
      if (uri == null || !uri.hasAuthority) return null;
      if (uri.scheme != 'https' && uri.scheme != 'http') return null;
      return '${uri.scheme}://${uri.authority}';
    } catch (_) {
      return null;
    }
  }

  static Uri buildEndpointUri(String sealedToken, String path) {
    final base = unseal(sealedToken);
    if (base == null || base.isEmpty) {
      throw StateError('قناة الاتصال المشفرة غير مفعلة.');
    }
    final cleanPath = path.startsWith('/') ? path : '/$path';
    return Uri.parse('$base$cleanPath');
  }

  /// Seals plaintext JSON payload for opaque transport without plaintext exposure.
  static String sealText(String plaintext, String secretKey, String nonceHex) {
    final plainBytes = utf8.encode(plaintext);
    final cipher = Uint8List(plainBytes.length);
    for (var blockIdx = 0; blockIdx * 32 < plainBytes.length; blockIdx++) {
      final keyBlock = sha256
          .convert(utf8.encode('$secretKey::ks::$nonceHex::$blockIdx'))
          .bytes;
      final start = blockIdx * 32;
      final end = (start + 32 < plainBytes.length) ? start + 32 : plainBytes.length;
      for (var i = start; i < end; i++) {
        cipher[i] = plainBytes[i] ^ keyBlock[i - start];
      }
    }
    final cipherHex = _bytesToHex(cipher);
    final macHex = sha256
        .convert(utf8.encode('$secretKey::mac::$nonceHex::$cipherHex'))
        .toString()
        .substring(0, 32);
    return 'mtf1.$nonceHex.$cipherHex.$macHex';
  }
}
