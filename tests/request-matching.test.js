const { test } = require('node:test');
const assert = require('node:assert/strict');
const { findEligibleDonors } = require('../server/requests/status');
const { todayInDhaka } = require('../server/donors/donor-services');

test('request matching respects availability, blood group, district and the existing waiting period', async () => {
    const eligible = { bloodGroup:'A+', location:'Rajshahi', lastDonateDate:'2020-01-01' };
    const donors = {
        eligible,
        recent:{...eligible,lastDonateDate:todayInDhaka()},
        paused:{...eligible,availableForDonation:false},
        inactive:{...eligible,isActive:false},
        otherGroup:{...eligible,bloodGroup:'B+'},
        otherDistrict:{...eligible,location:'Dhaka'},
        missingDate:{...eligible,lastDonateDate:''}
    };
    const db = { ref(path) {
        assert.equal(path,'donors');
        return { orderByChild(key) {
            assert.equal(key,'bloodGroup');
            return { equalTo(group) {
                assert.equal(group,'A+');
                return { get:async()=>({val:()=>donors}) };
            }};
        }};
    }};
    const result = await findEligibleDonors(db,{bloodGroup:'A+',hospitalInformation:{district:'Rajshahi'}});
    assert.deepEqual(result.map(([id])=>id),['eligible','missingDate']);
});
