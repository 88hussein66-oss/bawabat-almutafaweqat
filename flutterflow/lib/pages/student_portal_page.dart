import 'dart:typed_data';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import '../services/api_service.dart';

class StudentPortalPage extends StatefulWidget {
  final ApiService api;
  final Future<void> Function() onLogout;

  const StudentPortalPage({
    super.key,
    required this.api,
    required this.onLogout,
  });

  @override
  State<StudentPortalPage> createState() => _StudentPortalPageState();
}

class _StudentPortalPageState extends State<StudentPortalPage> {
  Map<String, dynamic>? _portal;
  Uint8List? _avatarBytes;
  bool _loading = true;
  int _tabIndex = 0;

  final _subjectCtrl = TextEditingController();
  final _bodyCtrl = TextEditingController();
  String? _selectedAdminId;
  String? _statusMsg;

  @override
  void initState() {
    super.initState();
    _loadPortal();
  }

  @override
  void dispose() {
    _subjectCtrl.dispose();
    _bodyCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadPortal() async {
    setState(() => _loading = true);
    try {
      final data = await widget.api.getStudentPortal();
      final student = data['student'] as Map<String, dynamic>;
      Uint8List? bytes;
      if (student['avatarUrl'] != null) {
        bytes = await widget.api.fetchStudentAvatarBytes(student['id'].toString());
      }
      final contacts = (data['adminContacts'] as List?) ?? [];
      if (!mounted) return;
      setState(() {
        _portal = data;
        _avatarBytes = bytes;
        if (_selectedAdminId == null && contacts.isNotEmpty) {
          _selectedAdminId = (contacts.first as Map<String, dynamic>)['id'].toString();
        }
      });
    } catch (e) {
      if (mounted) setState(() => _statusMsg = e.toString());
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _pickAndUploadAvatar() async {
    final picker = ImagePicker();
    final picked =
        await picker.pickImage(source: ImageSource.gallery, maxWidth: 1024, imageQuality: 85);
    if (picked == null) return;
    final bytes = await picked.readAsBytes();
    final lower = picked.name.toLowerCase();
    final mime = lower.endsWith('.png')
        ? 'image/png'
        : lower.endsWith('.webp')
            ? 'image/webp'
            : 'image/jpeg';
    try {
      await widget.api.uploadStudentAvatar(
        fileName: picked.name,
        mimeType: mime,
        bytes: bytes,
      );
      await _loadPortal();
    } catch (e) {
      if (mounted) setState(() => _statusMsg = e.toString());
    }
  }

  Future<void> _removeAvatar() async {
    try {
      await widget.api.deleteStudentAvatar();
      await _loadPortal();
    } catch (e) {
      if (mounted) setState(() => _statusMsg = e.toString());
    }
  }

  Future<void> _sendMessage() async {
    if (_selectedAdminId == null) return;
    try {
      await widget.api.sendDirectMessage(
        recipientAdminId: _selectedAdminId!,
        subject: _subjectCtrl.text.trim(),
        body: _bodyCtrl.text.trim(),
      );
      _bodyCtrl.clear();
      setState(() => _statusMsg = 'تم إرسال رسالتكِ الخاصة بنجاح.');
      await _loadPortal();
    } catch (e) {
      setState(() => _statusMsg = e.toString());
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return const Scaffold(body: Center(child: CircularProgressIndicator()));
    }
    final student = (_portal?['student'] as Map<String, dynamic>?) ?? {};
    final grades = (_portal?['grades'] as List?) ?? [];
    final contacts = (_portal?['adminContacts'] as List?) ?? [];
    final messages = (_portal?['directMessages'] as List?) ?? [];
    final messagingBlocked = student['messagingBlocked'] == true;

    return Scaffold(
      appBar: AppBar(
        title: Text('${student['fullName'] ?? 'بوابة الطالبة'}'),
        actions: [
          IconButton(onPressed: _loadPortal, icon: const Icon(Icons.refresh)),
          IconButton(onPressed: widget.onLogout, icon: const Icon(Icons.logout)),
        ],
      ),
      body: Column(
        children: [
          Card(
            margin: const EdgeInsets.all(12),
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Row(
                children: [
                  CircleAvatar(
                    radius: 26,
                    backgroundImage: _avatarBytes != null ? MemoryImage(_avatarBytes!) : null,
                    child: _avatarBytes == null
                        ? Text((student['fullName'] ?? 'ط').toString().characters.first)
                        : null,
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('${student['fullName'] ?? ''}',
                            style: const TextStyle(fontWeight: FontWeight.bold)),
                        Text('${student['gradeLevel'] ?? ''} · ${student['section'] ?? ''}',
                            style: const TextStyle(fontSize: 12, color: Colors.black54)),
                      ],
                    ),
                  ),
                  TextButton.icon(
                    onPressed: _pickAndUploadAvatar,
                    icon: const Icon(Icons.camera_alt, size: 18),
                    label: Text(student['avatarUrl'] != null ? 'تغيير' : 'إضافة صورة'),
                  ),
                  if (student['avatarUrl'] != null)
                    IconButton(
                      onPressed: _removeAvatar,
                      icon: const Icon(Icons.delete_outline, color: Colors.red),
                    ),
                ],
              ),
            ),
          ),
          if (_statusMsg != null)
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 4),
              child: Text(_statusMsg!, style: const TextStyle(color: Color(0xFF0F4C81))),
            ),
          Expanded(
            child: _tabIndex == 0
                ? ListView.builder(
                    padding: const EdgeInsets.all(12),
                    itemCount: grades.length,
                    itemBuilder: (_, i) {
                      final g = grades[i] as Map<String, dynamic>;
                      return Card(
                        child: ListTile(
                          title: Text('${g['subject']} (${g['term']})'),
                          subtitle: Text('${g['teacherNote'] ?? ''}'),
                          trailing: Text('${g['score']} / ${g['maxScore']}',
                              style: const TextStyle(fontWeight: FontWeight.bold)),
                        ),
                      );
                    },
                  )
                : ListView(
                    padding: const EdgeInsets.all(12),
                    children: [
                      if (messagingBlocked)
                        Container(
                          padding: const EdgeInsets.all(14),
                          decoration: BoxDecoration(
                            color: Colors.red.shade50,
                            border: Border.all(color: Colors.red.shade200),
                            borderRadius: BorderRadius.circular(12),
                          ),
                          child: const Text(
                            'تم إيقاف ميزة المراسلة لهذا الحساب من قبل المشرف أو إدارة المدرسة.',
                            style: TextStyle(color: Colors.red, fontWeight: FontWeight.bold),
                          ),
                        )
                      else ...[
                        DropdownButtonFormField<String>(
                          value: _selectedAdminId,
                          decoration: const InputDecoration(
                            labelText: 'المستلم (المشرف أو المدير)',
                            border: OutlineInputBorder(),
                          ),
                          items: contacts
                              .map((c) => DropdownMenuItem(
                                    value: c['id'].toString(),
                                    child: Text('${c['displayName']}'),
                                  ))
                              .toList(),
                          onChanged: (v) => setState(() => _selectedAdminId = v),
                        ),
                        const SizedBox(height: 10),
                        TextField(
                          controller: _subjectCtrl,
                          decoration: const InputDecoration(
                            labelText: 'المادة / الموضوع',
                            border: OutlineInputBorder(),
                          ),
                        ),
                        const SizedBox(height: 10),
                        TextField(
                          controller: _bodyCtrl,
                          maxLines: 3,
                          decoration: const InputDecoration(
                            labelText: 'نص الرسالة',
                            border: OutlineInputBorder(),
                          ),
                        ),
                        const SizedBox(height: 10),
                        FilledButton(
                          onPressed: _sendMessage,
                          child: const Text('إرسال الرسالة الخاصة'),
                        ),
                      ],
                      const SizedBox(height: 16),
                      ...messages.map((m) => Card(
                            child: ListTile(
                              title: Text('${m['senderDisplayName']} · ${m['subject']}'),
                              subtitle: Text('${m['body']}'),
                            ),
                          )),
                    ],
                  ),
          ),
        ],
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tabIndex,
        onDestinationSelected: (i) => setState(() => _tabIndex = i),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.grade), label: 'المستويات والدرجات'),
          NavigationDestination(icon: Icon(Icons.message), label: 'تواصل مع الإدارة'),
        ],
      ),
    );
  }
}
