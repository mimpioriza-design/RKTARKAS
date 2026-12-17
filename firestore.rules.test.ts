import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rules = fs.readFileSync(new URL('./firestore.rules', import.meta.url), 'utf8');
const blueprint = JSON.parse(
  fs.readFileSync(new URL('./firebase-blueprint.json', import.meta.url), 'utf8')
);

test('firestore.rules begins with rules_version 2 and default-deny catch-all', () => {
  assert.match(rules, /^rules_version = '2';/);
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
});

test('every collection in firebase-blueprint.json has an explicit match block in firestore.rules', () => {
  const paths = Object.keys(blueprint.firestore);
  assert.equal(paths.length, 13);
  for (const colPath of paths) {
    const lastSegment = colPath.split('/').slice(-2).join('/');
    assert.ok(
      rules.includes(`match /${lastSegment}`),
      `Missing match block for blueprint path ${colPath}`
    );
  }
});

test('enforces verified email, strict IDs, credHash format, immutable fields, and server timestamps', () => {
  assert.ok(rules.includes('request.auth.token.email_verified == true'));
  assert.ok(rules.includes("id.matches('^[a-zA-Z0-9_\\\\-]+$')"));
  assert.ok(rules.includes("hash.matches('^[a-f0-9]{64}$')"));
  assert.ok(rules.includes('incoming().createdAt == request.time'));
  assert.ok(rules.includes('incoming().updatedAt == request.time'));
  assert.ok(rules.includes('incoming().schoolId == existing().schoolId'));
  assert.ok(rules.includes('incoming().createdAt == existing().createdAt'));
});

test('enforces shared multi-device credential verification, split admin_meta, and non-enumerable lookups', () => {
  assert.match(rules, /match \/school_credentials\/\{credHash\}[\s\S]*allow list: if false;/);
  assert.match(rules, /match \/schools\/\{schoolId\}[\s\S]*allow list: if isAdmin\(\);/);
  assert.match(rules, /match \/admin_meta\/\{metaId\}[\s\S]*allow get: if isAdmin\(\)/);
  assert.ok(rules.includes('data.credHash == resource.data.credHash'));
  assert.ok(rules.includes('get(/databases/$(database)/documents/school_credentials/$(incoming().credHash)).data.schoolId == schoolId'));
});

test('enforces PII isolation, anti-self-approval, terminal state lock, and atomicity on registration_requests', () => {
  assert.match(rules, /match \/registration_requests\/\{applicantUid\}[\s\S]*allow list: if isAdmin\(\);/);
  assert.ok(rules.includes('incoming().email == request.auth.token.email'));
  assert.ok(rules.includes("incoming().status == 'pending'"));
  assert.ok(rules.includes("existing().status == 'rejected'"));
  assert.ok(rules.includes('existsAfter(/databases/$(database)/documents/schools/$(incoming().approvedSchoolId))'));
});

test('prevents blanket reads, shadow writes, and invalid ARKAS codes', () => {
  assert.doesNotMatch(rules, /allow (read|list|get):\s*if\s+isSignedIn\(\);/);
  assert.ok(rules.includes('affectedKeys().hasOnly('));
  assert.ok(rules.includes("data.kodeArkas.matches('^[0-9]{2}\\\\.[0-9]{2}\\\\.[0-9]{2}$')"));
  assert.ok(rules.includes("data.butuhBiaya == 'Ya' || data.butuhBiaya == 'Tidak'"));
  assert.ok(rules.includes('data.bulan.size() <= 120'));
  assert.ok(rules.includes('data.paguBos >= 0 && data.paguBos <= 100000000000'));
  assert.ok(rules.includes('data.logoUrl is string && data.logoUrl.size() <= 65536'));
});

test('supports silent school sessions via credHash while keeping Admin and Registration strictly verified-email', () => {
  assert.match(rules, /function isAdmin\(\)\s*\{\s*return isVerifiedUser\(\)/);
  assert.match(rules, /match \/registration_requests\/\{applicantUid\}[\s\S]*allow create: if isVerifiedUser\(\)/);
  assert.match(rules, /match \/school_credentials\/\{credHash\}[\s\S]*allow get: if isSignedIn\(\) && isValidCredHash\(credHash\);/);
  assert.match(rules, /function isSchoolMember\(schoolId\)\s*\{\s*return isSignedIn\(\)/);
});

test('enforces strict schema and array bounds on uploaded Rapor Pendidikan documents', () => {
  assert.match(rules, /match \/rapor_uploads\/\{uploadId\}[\s\S]*uploadId == 'latest'/);
  assert.ok(rules.includes('data.entries is list && data.entries.size() >= 1 && data.entries.size() <= 150'));
  assert.ok(rules.includes("data.entries[0].keys().hasAll(['kode', 'indikator', 'capaian'])"));
});


