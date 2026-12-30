import { initProfileUpgrades } from './profile-upgrades.js?v=5';
import { database } from '../../core/firebase-client.js';
import { showToast } from './dialogs.js';
import { session } from './session.js';
import { refreshDonationCount } from './details.js';
import state from '../../core/state.js';

const profileUpgrades = initProfileUpgrades(database, showToast, records => {
  session.donations = records;
  refreshDonationCount();
}, (field, value) => {
  session.donor = { ...session.donor, [field]: value };
  state.currentUserProfile = session.donor;
});

export { profileUpgrades };
