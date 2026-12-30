import { database } from '../../core/firebase-client.js';
import { profilePhotoInput, profilePhotoRemoveBtn } from './fields.js';
import { session } from './session.js';
import { compressAvatar } from '../../shared/image-compression.js?v=1';
import { set, ref, remove } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
import { renderProfilePhoto } from './details.js';
import { showToast } from './dialogs.js';

function bindProfilePhoto() {
  profilePhotoInput?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file || !session.user) return;

    const owner = session.user;
    profilePhotoInput.disabled = true;
    if (profilePhotoRemoveBtn) profilePhotoRemoveBtn.disabled = true;
    try {
      const { dataUrl } = await compressAvatar(file, 384);
      if (session.user !== owner) return;
      await set(ref(database, 'donors/' + owner.uid + '/profilePhoto'), dataUrl);
      if (session.user !== owner) return;
      session.donor.profilePhoto = dataUrl;
      renderProfilePhoto(dataUrl, session.donor.fullName);
      showToast("Profile photo updated!", "success");
    } catch {
      showToast("Could not save the photo. Try a JPG, PNG or WebP image.", "error");
    } finally {
      profilePhotoInput.value = "";
      profilePhotoInput.disabled = false;
      if (profilePhotoRemoveBtn) profilePhotoRemoveBtn.disabled = false;
    }
  });

  profilePhotoRemoveBtn?.addEventListener("click", async () => {
    if (!session.user) {
      showToast("You must be logged in.", "error");
      return;
    }
    try {
      await remove(ref(database, "donors/" + session.user.uid + "/profilePhoto"));
      session.donor.profilePhoto = null;
      renderProfilePhoto(null, session.donor.fullName);
      showToast("Profile photo removed.", "success");
    } catch (err) {
      console.error("Photo remove failed:", err);
      showToast("Failed to remove photo.", "error");
    }
  });

}

export { bindProfilePhoto };
