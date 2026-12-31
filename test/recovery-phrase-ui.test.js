import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { phraseProblem } from '../core/account.js';

const src = fs.readFileSync('renderer/v2/v2.js', 'utf8');
const dialog = src.slice(src.indexOf('function openRecoveryDialog()'), src.indexOf('// Links a person can open'));
test('new phrase form agrees with core and preserves entered phrase', () => {
  for (const value of ['12345678','12345678901','123456789012','a b c','a             b','a  b   c','ﬃﬃﬃﬃ','mismatch-test']) {
    let submit, html;
    const calls = [], error = {};
    const mock = {
      querySelector(q) {
        if (q === '#v2-rec-err') return error;
        if (q.startsWith('#v2-rec-')) return { value: value === 'mismatch-test' && q.endsWith('2') ? 'other' : value, focus() {} };
        return mock;
      },
      addEventListener(name, fn) { if (name === 'submit') submit = fn; },
      close() {}
    };
    vm.runInNewContext(dialog + ';openRecoveryDialog()', {
      groupDialog: s => { html = s; return mock; }, groupBusy: (_,label,fn) => fn(),
      window: { ViaCoreApi: { callCoreAction: (action,p) => calls.push([action,p.phrase]) } },
      appState: {}, showToast() {}
    });
    submit({ preventDefault() {} });
    const invalid = Boolean(phraseProblem(value)) || value === 'mismatch-test';
    assert.deepEqual(calls, invalid ? [] : [['account.protect', value]]);
    assert.equal(Boolean(error.textContent), invalid);
    assert.doesNotMatch(html, /minlength/);
    assert.match(html, /12 caracteres o 3 palabras/);
  }
});
