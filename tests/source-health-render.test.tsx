import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {SourceHealthNotice} from '../src/components/SourceHealthNotice';
import {sourceHealthWarning} from '../src/lib/sourceHealth';

test('warning markup provides a polite status and retains fixed copy',()=>{
  const message=sourceHealthWarning(JSON.stringify({coverage:'greenhouse_lever_ashby',status:'partial',attempted:2,successful:1,failed:1,skipped:0}));
  const html=renderToStaticMarkup(<SourceHealthNotice message={message}/>);
  assert.match(html,/role="status"/);assert.match(html,/aria-live="polite"/);assert.match(html,/aria-atomic="true"/);
  assert.match(html,/Search update/);assert.match(html,/results may be incomplete/);
});
test('healthy or missing warning renders no notice',()=>{
  assert.equal(renderToStaticMarkup(<SourceHealthNotice message={null}/>),'');
});
