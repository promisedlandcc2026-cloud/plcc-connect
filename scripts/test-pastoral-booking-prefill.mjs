import { describe,it } from 'node:test';
import assert from 'node:assert/strict';
import {pastoralService,pastoralMessage} from '../lib/pastoralService.js';
describe('website pastoral request prefill',()=>{
  it('maps only known services to the existing categories',()=>{
    assert.deepEqual(pastoralService('baptism'),{category:'baptism',label:null});
    assert.deepEqual(pastoralService('counseling'),{category:'counseling',label:null});
    assert.deepEqual(pastoralService('wedding'),{category:'appointment',label:'Wedding'});
    assert.deepEqual(pastoralService('dedication'),{category:'appointment',label:'Child dedication'});
    assert.deepEqual(pastoralService('unknown'),{category:'appointment',label:null});
  });
  it('preserves the selected service without applying it to other categories',()=>{
    assert.equal(pastoralMessage('Wedding','appointment','hello'),'[Service: Wedding]\nhello');
    assert.equal(pastoralMessage('Wedding','counseling','hello'),'hello');
  });
});
import {missingOtherDetail} from '../lib/pastoralService.js';
describe('"Something else" must say what it is',()=>{
  it('puts the answer in the service line',()=>{
    assert.equal(pastoralMessage('Other','appointment','hi','  House   blessing '),'[Service: Something else — House blessing]\nhi');
    assert.equal(pastoralMessage('Other','appointment','','Prayer visit'),'[Service: Something else — Prayer visit]');
  });
  it('is required only for Something else',()=>{
    assert.equal(missingOtherDetail('Other','appointment',''),true);
    assert.equal(missingOtherDetail('Other','appointment','x'),true);
    assert.equal(missingOtherDetail('Other','appointment','Funeral'),false);
    assert.equal(missingOtherDetail('Wedding','appointment',''),false);
    assert.equal(missingOtherDetail('Other','counseling',''),false);
  });
});
