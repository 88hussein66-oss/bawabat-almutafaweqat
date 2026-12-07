import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import '../config/app_config.dart';
import '../flutterflow/ff_custom_actions.dart';
import '../services/api_service.dart';

class AdminDashboardPage extends StatefulWidget {
  final ApiService api;
  final Map<String, dynamic> user;
  final Future<void> Function() onLogout;
  final Future<void> Function() onRefreshVersion;

  const AdminDashboardPage({
    super.key,
    required this.api,
    required this.user,
    required this.onLogout,
    required this.onRefreshVersion,
  });

  @override
  State<AdminDashboardPage> createState() => _AdminDashboardPageState();
}

class _AdminDashboardPageState extends State<AdminDashboardPage> {
  int _tabIndex = 0;
  List<dynamic> _students = [];
  List<dynamic> _credentials = [];
  bool _loading = true;
  bool _showPasswords = true;
  String? _status;

  final _bulkCtrl = TextEditingController();
  final _gradeCtrl = TextEditingController(text: 'الثاني المتوسط');
  final _sectionCtrl = TextEditingController(text: 'شعبة أ');
  final _relTitleCtrl = TextEditingController(text: 'تحديث معلومات وبوابة المتفوقات');
  final _relNotesCtrl = TextEditingController(
      text: 'يتم مزامنة التحديثات أونلاين فوراً دون حذف أي بيانات من المستخدمين.');

  @override
  void initState() {
    super.initState();
    _loadAll();
  }

  @override
  void dispose() {
    _bulkCtrl.dispose();
    _gradeCtrl.dispose();
    _sectionCtrl.dispose();
    _relTitleCtrl.dispose();
    _relNotesCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadAll() async {
    setState(() => _loading = true);
    try {
      final sRes = await widget.api.listStudents();
      final cRes = await widget.api.listCredentialsDirectory();
      if (!mounted) return;
      setState(() {
        _students = (sRes['students'] as List?) ?? [];
        _credentials = (cRes['credentials'] as List?) ?? [];
      });
    } catch (e) {
      if (mounted) setState(() => _status = e.toString());
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _importExcelFile() async {
    final res = await FilePicker.platform.pickFiles(
      type: FileType.custom,
      allowedExtensions: ['xlsx', 'csv', 'txt'],
      withData: true,
    );
    if (res == null || res.files.isEmpty || res.files.first.bytes == null) return;
    try {
      final result = await widget.api.importCredentialsFromExcelOrText(
        fileName: res.files.first.name,
        fileBytes: res.files.first.bytes,
        defaultGrade: _gradeCtrl.text.trim(),
        defaultSection: _sectionCtrl.text.trim(),
      );
      setState(() => _status = 'تم استيراد ${result['createdCount']} طالبة وتوليد اليوزرات أونلاين.');
      await _loadAll();
    } catch (e) {
      setState(() => _status = e.toString());
    }
  }

  Future<void> _importManualList() async {
    if (_bulkCtrl.text.trim().isEmpty) return;
    try {
      final result = await widget.api.importCredentialsFromExcelOrText(
        rawText: _bulkCtrl.text,
        defaultGrade: _gradeCtrl.text.trim(),
        defaultSection: _sectionCtrl.text.trim(),
      );
      _bulkCtrl.clear();
      setState(() => _status = 'تم إنشاء ${result['createdCount']} حساباً وتشفيرها أونلاين.');
      await _loadAll();
    } catch (e) {
      setState(() => _status = e.toString());
    }
  }

  Future<void> _toggleBan(String studentId, bool currentlyBlocked) async {
    try {
      await widget.api.toggleStudentMessagingBlock(
        studentId: studentId,
        blocked: !currentlyBlocked,
      );
      setState(() => _status = currentlyBlocked ? 'تم إلغاء حظر المراسلة.' : 'تم حظر المراسلة.');
      await _loadAll();
    } catch (e) {
      setState(() => _status = e.toString());
    }
  }

  Future<void> _publishOnlineUpdate() async {
    try {
      await widget.api.publishAppRelease(
        versionLabel: '1.0.${DateTime.now().minute + 1}',
        releaseTitle: _relTitleCtrl.text.trim(),
        releaseNotes: _relNotesCtrl.text.trim(),
        supervisorCredit: AppConfig.defaultSupervisorCredit,
        preparerCredit: AppConfig.defaultPreparerCredit,
      );
      setState(() => _status = 'تم نشر التحديث وإشعار جميع مثبتي البرنامج أونلاين دون حذف أي بيانات.');
      await widget.onRefreshVersion();
    } catch (e) {
      setState(() => _status = e.toString());
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text('الإدارة · ${widget.user['fullName'] ?? ''}'),
        actions: [
          IconButton(onPressed: _loadAll, icon: const Icon(Icons.refresh)),
          IconButton(onPressed: widget.onLogout, icon: const Icon(Icons.logout)),
        ],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : Column(
              children: [
                if (_status != null)
                  Padding(
                    padding: const EdgeInsets.all(10),
                    child: Text(_status!, style: const TextStyle(color: Color(0xFF0F4C81))),
                  ),
                Expanded(
                  child: _tabIndex == 0
                      ? ListView.builder(
                          padding: const EdgeInsets.all(12),
                          itemCount: _students.length,
                          itemBuilder: (_, i) {
                            final st = _students[i] as Map<String, dynamic>;
                            final blocked = st['messagingBlocked'] == true;
                            return Card(
                              child: ListTile(
                                title: Text('${st['fullName']}'),
                                subtitle: Text('${st['gradeLevel']} · ${st['section']}'),
                                trailing: OutlinedButton(
                                  onPressed: () => _toggleBan(st['id'].toString(), blocked),
                                  child: Text(blocked ? 'إلغاء الحظر' : 'حظر المراسلة'),
                                ),
                              ),
                            );
                          },
                        )
                      : _tabIndex == 1
                          ? ListView(
                              padding: const EdgeInsets.all(12),
                              children: [
                                Wrap(
                                  spacing: 8,
                                  runSpacing: 8,
                                  children: [
                                    FilledButton.icon(
                                      onPressed: _importExcelFile,
                                      icon: const Icon(Icons.upload_file),
                                      label: const Text('استيراد من إكسل (.xlsx / .csv)'),
                                    ),
                                    OutlinedButton.icon(
                                      onPressed: () =>
                                          setState(() => _showPasswords = !_showPasswords),
                                      icon: Icon(
                                          _showPasswords ? Icons.visibility_off : Icons.visibility),
                                      label: Text(_showPasswords ? 'إخفاء السر' : 'إظهار السر'),
                                    ),
                                    OutlinedButton.icon(
                                      onPressed: () => printAllCredentialsAction(
                                          _credentials, AppConfig.schoolName),
                                      icon: const Icon(Icons.print),
                                      label: const Text('طباعة جميع اليوزرات'),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 12),
                                TextField(
                                  controller: _bulkCtrl,
                                  maxLines: 3,
                                  decoration: const InputDecoration(
                                    labelText: 'أو إنشاء قائمة أسماء يدوياً (اسم في كل سطر)',
                                    border: OutlineInputBorder(),
                                  ),
                                ),
                                const SizedBox(height: 8),
                                FilledButton(
                                  onPressed: _importManualList,
                                  child: const Text('توليد يوزرات وكلمات سر للقائمة'),
                                ),
                                const SizedBox(height: 12),
                                ..._credentials.map((c) => Card(
                                      child: ListTile(
                                        title: Text('${c['fullName']}'),
                                        subtitle: Text(
                                            '${c['gradeLevel']} · ${c['section']}\nUser: ${c['username'] ?? '-'}  |  Pass: ${_showPasswords ? (c['password'] ?? '-') : '••••••••'}'),
                                        trailing: IconButton(
                                          icon: const Icon(Icons.key),
                                          onPressed: () async {
                                            await widget.api
                                                .regenerateStudentPassword(c['studentId'].toString());
                                            await _loadAll();
                                          },
                                        ),
                                      ),
                                    )),
                              ],
                            )
                          : ListView(
                              padding: const EdgeInsets.all(16),
                              children: [
                                const Text(
                                  'نشر تحديث أونلاين لجميع مثبتي البرنامج (دون حذف البيانات)',
                                  style: TextStyle(fontWeight: FontWeight.bold, fontSize: 15),
                                ),
                                const SizedBox(height: 12),
                                TextField(
                                  controller: _relTitleCtrl,
                                  decoration: const InputDecoration(
                                    labelText: 'عنوان التحديث',
                                    border: OutlineInputBorder(),
                                  ),
                                ),
                                const SizedBox(height: 10),
                                TextField(
                                  controller: _relNotesCtrl,
                                  maxLines: 3,
                                  decoration: const InputDecoration(
                                    labelText: 'تفاصيل التحديث',
                                    border: OutlineInputBorder(),
                                  ),
                                ),
                                const SizedBox(height: 12),
                                FilledButton.icon(
                                  onPressed: _publishOnlineUpdate,
                                  icon: const Icon(Icons.send),
                                  label: const Text('نشر التحديث وإشعار الجميع أونلاين'),
                                ),
                              ],
                            ),
                ),
              ],
            ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tabIndex,
        onDestinationSelected: (i) => setState(() => _tabIndex = i),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.people), label: 'الطالبات'),
          NavigationDestination(icon: Icon(Icons.badge), label: 'يوزرات الصفوف'),
          NavigationDestination(icon: Icon(Icons.cloud_sync), label: 'تحديث أونلاين'),
        ],
      ),
    );
  }
}
