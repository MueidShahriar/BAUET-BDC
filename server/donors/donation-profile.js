const { ServerValue } = require('firebase-admin/database');
const { isAdministrator } = require('../core/firebase');
const { normalizeId } = require('./donor-services');

const dateOf = record => record?.date || record?.donationDate || '';
const timeOf = record => {
  const time = new Date(dateOf(record)).getTime();
  return Number.isFinite(time) ? time : null;
};

async function findDonor(db, donation) {
  const donorId = normalizeId(donation.donorId);
  if (!donorId) return null;
  const donors = (await db.ref('donors').get()).val() || {};
  const matches = Object.entries(donors).filter(([, donor]) => normalizeId(donor?.donorId) === donorId);
  // Never guess between members who share an ID.
  return matches.length === 1 ? { uid: matches[0][0], donor: matches[0][1], donorId } : null;
}

function lastDonation(path, donorId, record) {
  return {
    [path + '/lastDonateDate']: dateOf(record),
    [path + '/lastDonationInfo']: record ? {
      date: dateOf(record), donorId,
      location: record.location || '', bloodGroup: record.bloodGroup || record.blood || '',
      department: record.department || '', batch: record.batch || '',
      age: record.age || '', weight: record.weight || ''
    } : null
  };
}

// Profile changes to save together with moving a donation to the Recycle Bin.
async function profileChangesOnArchive(db, id, donation) {
  const match = await findDonor(db, donation);
  if (!match) return { changes: {}, totalReduced: false };
  const { uid, donor, donorId } = match;
  const path = 'donors/' + uid;
  const changes = {};
  // Donations entered for administrators may not have been added to their profile total.
  const totalReduced = Number(donor.totalDonations) >= 1 && !(await isAdministrator(db, uid));
  if (totalReduced) {
    changes[path + '/totalDonations'] = typeof donor.totalDonations === 'number'
      ? ServerValue.increment(-1) : Number(donor.totalDonations) - 1;
  }
  const time = timeOf(donation);
  // A different date came from the donor or another record, so leave it alone.
  if (time !== null && time === timeOf({ date: donor.lastDonateDate })) {
    const donations = (await db.ref('recentDonations').get()).val() || {};
    const latest = Object.entries(donations)
      .filter(([key, record]) => key !== id && normalizeId(record?.donorId) === donorId && timeOf(record) !== null)
      .map(([, record]) => record)
      .reduce((newest, record) => !newest || timeOf(record) > timeOf(newest) ? record : newest, null);
    Object.assign(changes, lastDonation(path, donorId, latest));
  }
  return { changes, totalReduced };
}

async function profileChangesOnRestore(db, donation, totalReduced) {
  const match = await findDonor(db, donation);
  if (!match) return {};
  const { uid, donor, donorId } = match;
  const path = 'donors/' + uid;
  const changes = {};
  // Items archived before totals were adjusted must not be counted twice.
  if (totalReduced) {
    changes[path + '/totalDonations'] = typeof donor.totalDonations === 'number'
      ? ServerValue.increment(1) : (Number(donor.totalDonations) || 0) + 1;
  }
  const time = timeOf(donation);
  const current = timeOf({ date: donor.lastDonateDate });
  if (time !== null && (current === null || time > current)) Object.assign(changes, lastDonation(path, donorId, donation));
  return changes;
}

module.exports = { profileChangesOnArchive, profileChangesOnRestore };
