const test=require('node:test');const assert=require('node:assert');const fs=require('fs');
const html=fs.readFileSync('index.html','utf8'),css=fs.readFileSync('reviewfix-late.css','utf8');
test('weights explained sample labelled',()=>{assert.match(html,/weights-note/);assert.match(html,/saves x3, shares x2.5/);assert.match(html,/labelled sample/);});
test('dock safe area chips tidy',()=>{assert.match(css,/safe-area-inset-bottom/);assert.match(css,/\.rampChip\{transform:none/);});
