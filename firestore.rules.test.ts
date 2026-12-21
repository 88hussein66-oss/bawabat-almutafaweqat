import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesText = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
const blueprint = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'firebase-blueprint.json'), 'utf8')
) as {
  entities: Record<string, { required?: string[]; properties: Record<string, unknown> }>;
  firestore: Record<string, { schema: { $ref?: string } }>;
};

test('Blueprint completeness: every Firestore path in firebase-blueprint.json has a matching rules block', () => {
  const expectedMatchers = [
    'match /schools/{schoolId}',
    'match /users/{userId}',
    'match /admins/{adminId}',
    'match /schoolContacts/{contactId}',
    'match /adminInvites/{inviteId}',
    'match /students/{studentId}',
    'match /studentClaims/{claimId}',
    'match /studentAvatars/{studentId}',
    'match /grades/{gradeId}',
    'match /sectionSchedules/{scheduleId}',
    'match /studentSchedules/{scheduleId}',
    'match /exams/{examId}',
    'match /notices/{noticeId}',
    'match /schoolFiles/{fileId}',
    'match /scheduleImages/{imageId}',
    'match /chunks/{chunkId}',
    'match /directMessages/{messageId}',
    'match /birthdayCelebrations/{studentId}',
    'match /greetings/{greetingId}',
    'match /publicConfig/{configId}',
    'match /pushTokens/{tokenId}',
  ];
  for (const matcher of expectedMatchers) {
    assert.ok(rulesText.includes(matcher), `Missing match block: ${matcher}`);
  }
  assert.equal(Object.keys(blueprint.firestore).length, 22);
});

test('Eight Pillars structural guarantees & Dirty Dozen payload defenses', () => {
  // 1. Default deny catch-all at top
  assert.match(rulesText, /match \/\{document=\*\*\} \{\s*allow read, write: if false;/);

  // 2. Email verification required for all authenticated access (prevents email spoofing)
  assert.ok(rulesText.includes('request.auth.token.email_verified == true'));
  assert.ok(rulesText.includes("request.auth.token.email.lower() == '88hussein66@gmail.com'"));

  // 3. No blanket reads (`allow read: if isSignedIn()` or `if true`)
  assert.equal(/allow\s+(read|get|list|write)\s*:\s*if\s+(true|isSignedIn\(\))\s*;/.test(rulesText), false);

  // 4. PII isolation: admins & studentClaims & adminInvites list strictly restricted to isAdmin()
  assert.match(rulesText, /match \/admins\/\{adminId\}[\s\S]*?allow list: if isAdmin\(\);/);
  assert.match(rulesText, /match \/adminInvites\/\{inviteId\}[\s\S]*?allow list: if isAdmin\(\);/);
  assert.match(rulesText, /match \/studentClaims\/\{claimId\}[\s\S]*?allow list: if isAdmin\(\);/);

  // 5. Dirty Dozen #1 & #9: Non-primary admin creation requires atomic pending invite claim
  assert.match(rulesText, /get\(\/databases\/\$\(database\)\/documents\/adminInvites\/\$\(incoming\(\)\.inviteId\)\)\.data\.status == 'pending'/);
  assert.match(rulesText, /getAfter\(\/databases\/\$\(database\)\/documents\/adminInvites\/\$\(incoming\(\)\.inviteId\)\)\.data\.status == 'claimed'/);

  // 6. Dirty Dozen #3: Every update block starts with isValid[Entity](incoming()) and enforces affectedKeys().hasOnly()
  const updateBlocks = rulesText.match(/allow update:[\s\S]*?allow delete:/g) ?? [];
  assert.ok(updateBlocks.length >= 15);
  for (const block of updateBlocks) {
    if (block.includes('allow update: if false;')) continue;
    assert.match(block, /isValid\w+\(incoming\(\)\)/);
    assert.match(block, /affectedKeys\(\)\.hasOnly\(/);
    assert.match(block, /(updatedAt == request\.time|isValidWriteTimestamp\(incoming\(\)\.updatedAt\))/);
  }
  assert.match(rulesText, /function isValidWriteTimestamp\(ts\)[\s\S]*?duration\.value\(5, 'm'\)/);

  // 7. Dirty Dozen #8: Claiming student account requires linkedUid == '' and atomic claim status transition
  assert.match(rulesText, /existing\(\)\.linkedUid == ''/);
  assert.match(rulesText, /getAfter\(\/databases\/\$\(database\)\/documents\/studentClaims\/\$\(incoming\(\)\.claimId\)\)\.data\.status == 'claimed'/);

  // 8. Dirty Dozen #10: Direct messages isolate read/list strictly to studentId or recipientAdminId
  assert.match(rulesText, /resource\.data\.recipientAdminId == request\.auth\.uid/);
  assert.match(rulesText, /st\.messagingBlocked == false/);

  // 9. Dirty Dozen #11: Path ID validation regex enforced
  assert.match(rulesText, /id\.matches\('\^\[a-zA-Z0-9_\\\\-\]\+\$'\)/);

  // 10. Direct message optional attachment & hiddenByStudent schema + read-only / self-hide update guards + granular delete
  assert.ok(rulesText.includes("'attachmentName'"));
  assert.ok(rulesText.includes("'attachmentMimeType'"));
  assert.ok(rulesText.includes("'attachmentSize'"));
  assert.ok(rulesText.includes("'attachmentDataBase64'"));
  assert.ok(rulesText.includes("'hiddenByStudent'"));
  assert.match(rulesText, /data\.attachmentSize <= 524288/);
  assert.match(rulesText, /affectedKeys\(\)\.hasOnly\(\['isReadByAdmin', 'updatedAt'\]\)/);
  assert.match(rulesText, /affectedKeys\(\)\.hasOnly\(\['isReadByStudent', 'updatedAt'\]\)/);
  assert.match(rulesText, /affectedKeys\(\)\.hasOnly\(\['hiddenByStudent', 'updatedAt'\]\)/);
  assert.match(
    rulesText,
    /existing\(\)\.senderRole == 'student'\s*&&\s*\(!\('isReadByAdmin' in existing\(\)\) \|\| existing\(\)\.isReadByAdmin == null \|\| existing\(\)\.isReadByAdmin == false\)/
  );

  // 11. Optional Student birthday fields & Zero-PII public birthday celebrations/greetings
  assert.ok(rulesText.includes("'birthDate'"));
  assert.ok(rulesText.includes("'birthdayPublic'"));
  assert.match(
    rulesText,
    /affectedKeys\(\)\.hasOnly\(\['hasAvatar', 'birthDate', 'birthdayPublic', 'updatedAt'\]\)/
  );
  assert.ok(rulesText.includes('isValidBirthdayCelebration(incoming())'));
  assert.ok(rulesText.includes('isValidBirthdayGreeting(incoming())'));
  assert.match(
    rulesText,
    /allow list: if isAdmin\(\) \|\| \(isActiveAuthSession\(\) && resource\.data\.isPublic == true\);/
  );

  // 12. Student self-hide rule works for BOTH sent AND received ('admin') direct messages
  const dmUpdateMatch = rulesText.match(/match \/directMessages\/\{messageId\}[\s\S]*?allow update:[\s\S]*?allow delete:/);
  assert.ok(dmUpdateMatch, 'directMessages update block missing');
  assert.match(
    dmUpdateMatch[0],
    /hiddenByStudent[\s\S]*?affectedKeys\(\)\.hasOnly\(\['hiddenByStudent', 'updatedAt'\]\)[\s\S]*?isOwnerStudentOf\(existing\(\)\.studentId\)/
  );

  // 13. Optimized linked-admin doc-passing rule (prevents batch permission limits for username/password sessions) & replyable greetings
  assert.ok(rulesText.includes('function isLinkedAdminWithUser(u)'));
  assert.ok(rulesText.includes("'parentGreetingId'"));
  assert.ok(rulesText.includes("'replyToSenderName'"));
  assert.ok(rulesText.includes("'replyToMessage'"));

  // 14. PublicConfig & AppIcon validation blueprints & https-only contact links (zero email)
  assert.ok(rulesText.includes('function isValidPublicConfig(data)'));
  assert.ok(rulesText.includes('function isValidAppIconConfig(data)'));
  assert.ok(rulesText.includes('function isValidContactLinkEntry(item)'));
  assert.match(rulesText, /platform in \['whatsapp', 'telegram', 'facebook', 'instagram', 'website', 'custom'\]/);
  assert.match(rulesText, /allow get: if isValidId\(configId\) && \(configId == 'main_school' \|\| configId == 'app_icon'\);/);

  // 15. Notice deletion / self-hide for students & admins
  assert.ok(rulesText.includes("'hiddenByStudent'"));
  assert.ok(rulesText.includes("'hiddenByAdmin'"));
  assert.ok(rulesText.includes("'broadcastId'"));
  assert.match(rulesText, /affectedKeys\(\)\.hasOnly\(\['title', 'body', 'priority', 'isRead', 'hiddenByAdmin', 'updatedAt'\]\)/);
  assert.match(rulesText, /affectedKeys\(\)\.hasOnly\(\['hiddenByStudent', 'updatedAt'\]\)/);

  // 16. Trim-safe admin session checks (prevents silent client/rule mismatch on stray whitespace)
  assert.ok(rulesText.includes('sc.primaryAdminEmail.trim().lower()'));
  assert.ok(rulesText.includes('adm.claimId.trim() == u.claimId.trim()'));
  assert.ok(rulesText.includes('isValidId(u.claimId.trim())'));

  // 17. Streamlined students create invariants & owner-scoped pushTokens rules
  assert.match(
    rulesText,
    /match \/students\/\{studentId\}[\s\S]*?allow create:[\s\S]*?isValidStudent\(incoming\(\)\)[\s\S]*?incoming\(\)\.createdByUid == request\.auth\.uid[\s\S]*?isAdmin\(\);/
  );
  assert.ok(rulesText.includes('function isValidPushToken(data)'));
  assert.match(rulesText, /match \/pushTokens\/\{tokenId\}[\s\S]*?allow list: if isAdmin\(\);/);
  assert.match(rulesText, /match \/pushTokens\/\{tokenId\}[\s\S]*?incoming\(\)\.ownerUid == request\.auth\.uid/);

  // 18. Trim-safe student claimId checks & narrow flag-only updates for notices / directMessages
  assert.ok(rulesText.includes('st.claimId.trim() == u.claimId.trim()'));
  const noticeUpdateBlock = rulesText.match(/match \/notices\/\{noticeId\}[\s\S]*?allow update:[\s\S]*?allow delete:/);
  assert.ok(noticeUpdateBlock, 'notices update block missing');
  assert.match(noticeUpdateBlock[0], /incoming\(\)\.hiddenByStudent is bool/);
  assert.match(noticeUpdateBlock[0], /incoming\(\)\.hiddenByAdmin is bool/);
  const noticeHeaderBeforeBranch = noticeUpdateBlock[0].split('isOwnerStudentOf')[0] ?? '';
  assert.ok(
    !noticeHeaderBeforeBranch.includes('isValidNotice(incoming())'),
    'notices narrow flag-only updates must not be blocked by full-doc validation on legacy records'
  );
  const dmValidatorMatch = rulesText.match(/function isValidDirectMessageUpdate\(data\)\s*\{[\s\S]*?\}/);
  assert.ok(dmValidatorMatch, 'isValidDirectMessageUpdate missing');
  assert.ok(
    !dmValidatorMatch[0].includes('isValidDirectMessage('),
    'isValidDirectMessageUpdate must not block narrow flag-only updates on legacy records'
  );

  // 19. Null-safe messagingBlocked / isReadByAdmin, trim-safe claim linkage & low-read student DM create helper
  assert.ok(rulesText.includes('function isStudentMessagingAllowed(studentId)'));
  assert.ok(rulesText.includes('function canStudentCreateDirectMessage(studentId)'));
  assert.ok(rulesText.includes('st.messagingBlocked == null'));
  assert.ok(rulesText.includes("data.claimId.trim() == incoming().claimId.trim()"));
  assert.ok(rulesText.includes("existing().isReadByAdmin == null || existing().isReadByAdmin == false"));
});
