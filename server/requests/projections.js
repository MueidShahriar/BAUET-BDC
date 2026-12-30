function trackingProjection(request) {
  return {
    requestId: request.requestId,
    bloodComponent: 'RBC',
    bloodGroup: request.bloodGroup,
    requiredUnits: request.requiredUnits,
    requiredDate: request.requiredDate,
    requiredTime: request.requiredTime,
    urgency: request.urgency,
    status: request.status,
    createdAt: request.createdAt,
    updatedAt: request.updatedAt,
    verifiedAt: request.verifiedAt || null
  };
}

function approvedProjection(request) {
  const publicContact = request.requesterInformation?.publicContactConsent
    ? request.requesterInformation.primaryContact
    : '';
  return {
    requestId: request.requestId,
    bloodComponent: 'RBC',
    bloodGroup: request.bloodGroup,
    requiredUnits: request.requiredUnits,
    requiredDate: request.requiredDate,
    requiredTime: request.requiredTime,
    urgency: request.urgency,
    hospitalName: request.hospitalInformation?.name || '',
    district: request.hospitalInformation?.district || '',
    contact: publicContact,
    status: request.status,
    verifiedAt: request.verifiedAt || null,
    disclaimer: 'Blood compatibility and donor eligibility must be confirmed by the hospital or blood bank.'
  };
}

module.exports = { trackingProjection, approvedProjection };
