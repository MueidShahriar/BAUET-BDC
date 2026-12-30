import { session } from './session.js';
import { showToast } from './dialogs.js';
import { fFullName, fBloodGroup, fLocation, fLastDonate, fPhone } from './fields.js';

function bindDocuments() {
  const certBtn = document.getElementById("pf-certificate");
  const donorCardBtn = document.getElementById("pf-donor-card");
  certBtn?.addEventListener("click", async () => {
    if (!session.user) {
      showToast("You must be logged in.", "error");
      return;
    }
    try {
      const { showCertificateModal } = await import("../documents/certificate.js?v=16");
      const donorData = {
        ...session.donor,
        fullName: fFullName?.value || "",
        email: session.user.email,
        bloodGroup: fBloodGroup?.value || "",
        location: fLocation?.value || "",
        lastDonateDate: fLastDonate?.value || "",
        phone: fPhone?.value || "",
      };
      showCertificateModal(donorData, session.donations);
    } catch (err) {
      console.error("Certificate error:", err);
      showToast("Failed to generate certificate.", "error");
    }
  });

  donorCardBtn?.addEventListener("click", async () => {
    if (!session.user) {
      showToast("You must be logged in.", "error");
      return;
    }
    try {
      const { showDonorCardModal } = await import("../documents/certificate.js?v=16");
      const donorData = {
        ...session.donor,
        fullName: fFullName?.value || "",
        email: session.user.email,
        bloodGroup: fBloodGroup?.value || "",
        location: fLocation?.value || "",
        lastDonateDate: fLastDonate?.value || "",
        phone: fPhone?.value || "",
        uid: session.user?.uid || "",
      };

      if (!donorData.createdAt && session.user.metadata?.creationTime) {
        donorData.memberSince = session.user.metadata.creationTime;
      }
      await showDonorCardModal(donorData, null, { recentDonations: session.donations });
    } catch (err) {
      console.error("Donor card error:", err);
      showToast(err.message || "Failed to load donor card.", "error");
    }
  });

}

export { bindDocuments };
