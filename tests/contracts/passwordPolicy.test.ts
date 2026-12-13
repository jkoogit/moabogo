import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { validatePasswordAgainstPolicy } from '../../src/shared/lib/passwordPolicy';

describe('validatePasswordAgainstPolicy', () => {
  it('최소 자리수·대소문자·특수문자 조합을 모두 검증한다', () => {
    const policy = {
      minLength: 10,
      requireUppercase: true,
      requireLowercase: true,
      allowedSpecialChars: '!@#$',
    };

    assert.equal(validatePasswordAgainstPolicy('Abc123!@#', policy).valid, false); // 9자
    assert.equal(validatePasswordAgainstPolicy('abcdefg123!', policy).valid, false); // 대문자 없음
    assert.equal(validatePasswordAgainstPolicy('ABCDEFG123!', policy).valid, false); // 소문자 없음
    assert.equal(validatePasswordAgainstPolicy('Abcdefgh12', policy).valid, false); // 특수문자 없음
    assert.equal(validatePasswordAgainstPolicy('Abcdefg12!', policy).valid, true);
  });

  it('allowedSpecialChars가 빈 문자열이면 특수문자 체크를 무시한다', () => {
    const policy = {
      minLength: 8,
      requireUppercase: true,
      requireLowercase: true,
      allowedSpecialChars: '',
    };

    assert.equal(validatePasswordAgainstPolicy('Abcdef12', policy).valid, true);
  });
});
