import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';

// D1 отклоняет шаблон LIKE длиннее 50 байт («LIKE or GLOB pattern too complex»).
// Шаблон, собранный из id (|| в SQL или + в JS), легко превышает лимит, и /api/state падает с 500.
test('LIKE не собирает шаблон из id записей', () => {
  const bad=[];
  for (const f of readdirSync('lib').filter(f=>f.endsWith('.ts'))) {
    readFileSync('lib/'+f,'utf8').split('\n').forEach((line,i)=>{
      if (/LIKE\s+'[^']*'\s*\|\|/.test(line)) bad.push(`${f}:${i+1}`);
      if (/LIKE \?/.test(line) && /'%[^']*'\s*\+\s*\w+\.id/.test(line)) bad.push(`${f}:${i+1}`);
    });
  }
  assert.deepEqual(bad,[]);
});
