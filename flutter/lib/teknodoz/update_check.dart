// flutter/lib/teknodoz/update_check.dart
import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:url_launcher/url_launcher.dart';

import '../common.dart';

/// Bump together with the release tag (e.g. tag `td-3` -> build 3).
const int kTeknodozBuild = 2;
const String kTeknodozVersion = '1.0.$kTeknodozBuild';
const String kTeknodozSite = 'https://remote.ortakofis.org';

class TeknodozUpdate {
  final int build;
  final String version;
  final String downloadUrl;
  final String notes;

  TeknodozUpdate(this.build, this.version, this.downloadUrl, this.notes);
}

String? _platformKey() {
  if (isAndroid) return 'android';
  if (isWindows) return 'windows';
  return null;
}

/// Returns the newer release for this platform, or null when up to date or offline.
Future<TeknodozUpdate?> fetchTeknodozUpdate() async {
  final platform = _platformKey();
  if (isWeb || platform == null) return null;
  try {
    final res = await http
        .get(Uri.parse('$kTeknodozSite/api/update'))
        .timeout(const Duration(seconds: 8));
    if (res.statusCode != 200) return null;
    final json = jsonDecode(res.body) as Map<String, dynamic>;
    final build = (json['build'] as num?)?.toInt() ?? 0;
    if (build <= kTeknodozBuild) return null;
    final downloads = json['downloads'] as Map<String, dynamic>? ?? {};
    final url = downloads[platform] as String?;
    if (url == null || !url.startsWith('$kTeknodozSite/')) return null;
    return TeknodozUpdate(
      build,
      json['version'] as String? ?? '',
      url,
      json['notes'] as String? ?? '',
    );
  } catch (_) {
    return null;
  }
}

bool _startupCheckDone = false;

Future<void> checkTeknodozUpdateOnStartup(BuildContext context) async {
  if (_startupCheckDone) return;
  _startupCheckDone = true;
  final update = await fetchTeknodozUpdate();
  if (update == null || !context.mounted) return;
  showTeknodozUpdateDialog(context, update);
}

Future<void> checkTeknodozUpdateManually(BuildContext context) async {
  final update = await fetchTeknodozUpdate();
  if (!context.mounted) return;
  if (update == null) {
    showToast('Teknodoz Remote güncel (v$kTeknodozVersion)');
    return;
  }
  showTeknodozUpdateDialog(context, update);
}

void showTeknodozUpdateDialog(BuildContext context, TeknodozUpdate update) {
  showDialog(
    context: context,
    builder: (ctx) => AlertDialog(
      title: Text('Yeni sürüm: v${update.version}'),
      content: Text(
        update.notes.isNotEmpty
            ? update.notes
            : 'Teknodoz Remote için yeni bir sürüm hazır.',
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.of(ctx).pop(),
          child: const Text('Sonra'),
        ),
        ElevatedButton(
          onPressed: () async {
            Navigator.of(ctx).pop();
            await launchUrl(Uri.parse(update.downloadUrl),
                mode: LaunchMode.externalApplication);
          },
          child: const Text('Güncelle'),
        ),
      ],
    ),
  );
}
