const { createHttpError } = require('../core/http-error');

const BLOOD_GROUPS = new Set(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']);
const URGENCY_LEVELS = new Set(['Emergency', 'Within 24 Hours', 'Scheduled']);
const ALLOWED_UPLOADS = Object.freeze({
  'application/pdf': { extension: 'pdf', signature: buffer => buffer.subarray(0, 4).toString() === '%PDF' },
  'image/jpeg': { extension: 'jpg', signature: buffer => buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff },
  'image/png': { extension: 'png', signature: buffer => buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) }
});
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
function cleanText(value, maxLength, { required = false } = {}) {
  const text = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  if (required && !text) throw createHttpError(400, 'Please complete all required fields.');
  if (text.length > maxLength) throw createHttpError(400, `A field exceeds the ${maxLength} character limit.`);
  return text;
}

function normalizePhone(value, { required = false } = {}) {
  let phone = String(value || '').replace(/[\s()-]/g, '');
  if (!phone && !required) return '';
  if (phone.startsWith('+88')) phone = phone.slice(3);
  else if (phone.startsWith('88')) phone = phone.slice(2);
  if (!/^01[3-9]\d{8}$/.test(phone)) {
    throw createHttpError(400, 'Enter a valid Bangladesh mobile number.');
  }
  return `+88${phone}`;
}

function parseDateTime(date, time) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) {
    throw createHttpError(400, 'Enter a valid required date and time.');
  }
  const timestamp = Date.parse(`${date}T${time}:00+06:00`);
  if (!Number.isFinite(timestamp)) throw createHttpError(400, 'Enter a valid required date and time.');
  if (timestamp < Date.now() - 5 * 60 * 1000) {
    throw createHttpError(400, 'Required date and time cannot be in the past.');
  }
  return timestamp;
}

function validateSubmission(raw) {
  const bloodGroup = cleanText(raw.bloodGroup, 3, { required: true }).toUpperCase();
  const urgency = cleanText(raw.urgency, 24, { required: true });
  const requiredUnits = Number(raw.requiredUnits);
  const requiredDate = cleanText(raw.requiredDate, 10, { required: true });
  const requiredTime = cleanText(raw.requiredTime, 5, { required: true });
  if (!BLOOD_GROUPS.has(bloodGroup)) throw createHttpError(400, 'Select a valid blood group.');
  if (!URGENCY_LEVELS.has(urgency)) throw createHttpError(400, 'Select a valid urgency level.');
  if (!Number.isInteger(requiredUnits) || requiredUnits < 1 || requiredUnits > 20) {
    throw createHttpError(400, 'Required RBC units must be a whole number between 1 and 20.');
  }
  const requiredAt = parseDateTime(requiredDate, requiredTime);
  const patientAge = raw.patientAge === '' || raw.patientAge == null ? null : Number(raw.patientAge);
  if (patientAge != null && (!Number.isInteger(patientAge) || patientAge < 0 || patientAge > 120)) {
    throw createHttpError(400, 'Patient age must be between 0 and 120.');
  }
  if (raw.consent !== true) throw createHttpError(400, 'Consent is required before submitting.');

  const primaryContact = normalizePhone(raw.primaryContact, { required: true });
  const alternativeContact = normalizePhone(raw.alternativeContact);
  const hasMiddleman = raw.hasMiddleman === true;
  const middlemanContact = hasMiddleman
    ? normalizePhone(raw.middlemanContact, { required: true })
    : '';
  if (alternativeContact && alternativeContact === primaryContact) {
    throw createHttpError(400, 'Alternative contact number must be different.');
  }
  if (middlemanContact && middlemanContact === primaryContact) {
    throw createHttpError(400, 'Middleman contact number must be different from the primary contact number.');
  }

  return {
    bloodComponent: 'RBC',
    bloodGroup,
    requiredUnits,
    requiredDate,
    requiredTime,
    requiredAt,
    urgency,
    patientInformation: {
      name: cleanText(raw.patientName, 100),
      age: patientAge,
      gender: cleanText(raw.patientGender, 20)
    },
    reason: cleanText(raw.reason, 500, { required: true }),
    hospitalInformation: {
      name: cleanText(raw.hospitalName, 160, { required: true }),
      address: cleanText(raw.hospitalAddress, 300, { required: true }),
      district: cleanText(raw.district, 64, { required: true }),
      wardCabinBed: cleanText(raw.wardCabinBed, 80)
    },
    requesterInformation: {
      name: cleanText(raw.requesterName, 100, { required: true }),
      relationship: cleanText(raw.relationship, 80, { required: true }),
      primaryContact,
      alternativeContact,
      publicContactConsent: raw.publicContactConsent === true
    },
    middlemanInformation: hasMiddleman ? {
      name: cleanText(raw.middlemanName, 100, { required: true }),
      contact: middlemanContact,
      role: cleanText(raw.middlemanRole, 120),
      note: cleanText(raw.middlemanNote, 200)
    } : null,
    additionalNotes: cleanText(raw.additionalNotes, 1000),
    consent: true
  };
}

function parseUpload(rawUpload) {
  if (!rawUpload) return null;
  const name = cleanText(rawUpload.name, 120, { required: true });
  const mimeType = cleanText(rawUpload.type, 64, { required: true }).toLowerCase();
  const encoded = typeof rawUpload.data === 'string' ? rawUpload.data : '';
  const allowed = ALLOWED_UPLOADS[mimeType];
  if (!allowed || !encoded) throw createHttpError(400, 'Upload a PDF, JPG, or PNG requisition slip.');
  const base64 = encoded.includes(',') ? encoded.slice(encoded.indexOf(',') + 1) : encoded;
  const buffer = Buffer.from(base64, 'base64');
  if (!buffer.length || buffer.length > MAX_UPLOAD_BYTES) {
    throw createHttpError(400, 'Requisition slip must be no larger than 5 MB.');
  }
  if (!allowed.signature(buffer)) throw createHttpError(400, 'The uploaded file content does not match its type.');
  return { name, mimeType, extension: allowed.extension, buffer };
}

function validateRequestId(value) {
  const requestId = cleanText(value, 40, { required: true }).toUpperCase();
  const isCurrentId = /^BAUET BDC-\d{4}$/.test(requestId);
  const isLegacyId = /^BAUET BDC-\d{12}$/.test(requestId) || /^BR-\d{8}-[A-F0-9]{10}$/.test(requestId);
  if (!isCurrentId && !isLegacyId) throw createHttpError(400, 'Invalid blood request ID.');
  return requestId;
}

function safeFileStem(name) {
  return name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'requisition';
}

module.exports = { safeFileStem, validateSubmission, parseUpload, cleanText, validateRequestId, normalizePhone };
