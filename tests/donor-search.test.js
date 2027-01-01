const { test } = require('node:test');
const assert = require('node:assert/strict');
const { searchPublicDonors } = require('../server/donors/search');

const records = [
    { donorId: 'BDC-301', fullName: 'Available', bloodGroup: 'A+', gender: 'Male', location: 'Kotwali, Comilla', phone: '+8801712345678', donationCount: 1, totalDonations: 50 },
    { donorId: 'BDC-302', blood: 'A+', gender: 'Female', location: 'Cumilla Sadar, Cumilla', donationCount: 3, lastDonateDate: '2026-10-31' },
    { donorId: 'BDC-303', bloodGroup: 'O-', gender: 'Male', location: 'Dhaka', donationCount: 5, availableForDonation: false },
    { donorId: 'BDC-304', bloodGroup: 'A+', location: 'Cumilla', donationCount: 10, isActive: false },
    { donorId: 'BDC-305', bloodGroup: 'A+', location: 'Cumilla', donationCount: 0, lastDonateDate: '2026-11-30' }
];
const search = query => searchPublicDonors(records, query, '2027-02-28');
const ids = page => page.records.map(donor => donor.donorId);

test('public search combines filters, aliases, phone formats and eligibility', async () => {
    assert.deepEqual(ids(await search({ bloodGroup: ' a+ ', district: 'Cumilla', upazila: 'Kotwali', gender: 'male', phone: '0171234', eligibleOnly: 'true' })), ['BDC-301']);
    assert.equal((await search({ phone: '+8801712345678' })).total, 1);
    assert.deepEqual(ids(await search({ bloodGroup: 'O-' })), ['BDC-303']);
    assert.deepEqual(ids(await search({ eligibleOnly: 'true' })), ['BDC-302', 'BDC-301']);
    assert.equal((await search({ district: 'not-a-district' })).total, 0);
    assert.equal((await search({ gender: 'female', bloodGroup: 'A+' })).total, 1);
});

test('search sorts the entire result before paging and uses canonical donation counts', async () => {
    const first = await search({ sort: 'donations', limit: '2' });
    assert.deepEqual(ids(first), ['BDC-303', 'BDC-302']);
    assert.equal(first.total, 5);
    assert.equal(first.totalDonors, 5);
    assert.equal(first.nextOffset, 2);
    assert.deepEqual(ids(await search({ sort: 'donations', limit: '2', offset: '2' })), ['BDC-301', 'BDC-305']);
    assert.deepEqual(ids(await search({ sort: 'eligible' })), ['BDC-302', 'BDC-301', 'BDC-305', 'BDC-303', 'BDC-304']);
    assert.deepEqual(ids(await search({})), ['BDC-305', 'BDC-303', 'BDC-302', 'BDC-301', 'BDC-304']);
    assert.deepEqual(records.map(record => record.donorId), ['BDC-301', 'BDC-302', 'BDC-303', 'BDC-304', 'BDC-305']);
});

test('search always returns bounded pages and clamps deleted/out-of-range pages', async () => {
    const large = Array.from({ length: 243 }, (_, i) => ({ donorId: `BDC-${301 + i}` }));
    const first = await searchPublicDonors(large, {});
    assert.equal(first.records.length, 20);
    assert.equal(first.total, 243);
    const capped = await searchPublicDonors(large, { limit: '99999' });
    assert.equal(capped.records.length, 100);
    const last = await searchPublicDonors(large, { limit: '20', offset: '99999' });
    assert.equal(last.offset, 240);
    assert.equal(last.records.length, 3);
    assert.equal(last.nextOffset, null);
    const invalid = await searchPublicDonors(large, { limit: '-1', offset: 'Infinity', phone: ['hidden'], district: {} });
    assert.equal(invalid.limit, 20);
    assert.equal(invalid.offset, 0);
    const empty = await search({ phone: '99999', offset: '20' });
    assert.equal(empty.offset, 0);
    assert.equal(empty.nextOffset, null);
});

test('cached search indexes refresh with a new snapshot and a new eligibility day', async () => {
    const waiting = [{ donorId: 'BDC-301', donationCount: 1, lastDonateDate: '2026-10-31' }];
    assert.equal((await searchPublicDonors(waiting, { eligibleOnly: 'true' }, '2027-02-27')).total, 0);
    assert.equal((await searchPublicDonors(waiting, { eligibleOnly: 'true' }, '2027-02-28')).total, 1);
    const refreshed = [{ ...waiting[0], donationCount: 3 }];
    assert.equal((await searchPublicDonors(refreshed, { sort: 'donations' }, '2027-02-28')).records[0].donationCount, 3);
});
