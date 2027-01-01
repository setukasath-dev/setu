const mongoose = require('mongoose');

const GeoStampSchema = new mongoose.Schema(
  {
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
    accuracyMeters: { type: Number, default: null },
    address: { type: String, default: '' },
    timestamp: { type: String, required: true },
  },
  { _id: false }
);

const EvidenceItemSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    fileRef: { type: String, required: true },
    fileName: { type: String, default: '' },
    label: { type: String, default: '' },
    kind: { type: String, enum: ['PHOTO', 'PDF', 'REPORT', 'RECEIPT', 'OTHER'], default: 'PHOTO' },
    lat: { type: Number, default: null },
    lng: { type: Number, default: null },
    uploadedAt: { type: String, required: true },
  },
  { _id: false }
);

const TimelineEventSchema = new mongoose.Schema(
  {
    status: { type: String, required: true },
    label: { type: String, required: true },
    note: { type: String, default: '' },
    actorRole: { type: String, required: true },
    actorId: { type: String, default: '' },
    timestamp: { type: String, required: true },
  },
  { _id: false }
);

const DeductionItemSchema = new mongoose.Schema(
  {
    label: { type: String, required: true },
    amount: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const AssessorAssignmentSchema = new mongoose.Schema({
  customId: { type: String, unique: true, required: true },
  jobId: { type: String, required: true, index: true },
  jobTitle: { type: String, required: true },
  clientName: { type: String, default: '' },
  sector: { type: String, default: '' },
  assignmentType: { type: String, default: 'FIELD_AUDIT' },
  workMode: { type: String, enum: ['DISTRICT', 'STATE', 'PAN_INDIA', 'REMOTE'], default: 'DISTRICT' },
  city: { type: String, default: '' },
  state: { type: String, default: '' },
  location: { type: String, default: '' },
  startDate: { type: String, default: '' }, // ISO YYYY-MM-DD
  endDate: { type: String, default: '' },   // ISO YYYY-MM-DD
  assessorId: { type: String, required: true, index: true }, // Contractor customId
  assessorUserId: { type: String, required: true, index: true },
  assessorName: { type: String, default: '' },
  status: {
    type: String,
    enum: [
      'APPLIED',
      'SHORTLISTED',
      'ASSIGNED',
      'ACCEPTED',
      'IN_PROGRESS',
      'SUBMITTED',
      'UNDER_REVIEW',
      'REVISION_REQUESTED',
      'COMPLETED',
      'CANCELLED',
    ],
    default: 'APPLIED',
    index: true,
  },
  // Compensation & Policy Snapshot (captured upfront before acceptance)
  assessmentFee: { type: Number, default: 0, min: 0 },
  taDaPolicy: { type: String, default: '' },
  taDaClaimed: { type: Number, default: 0, min: 0 },
  taDaApproved: { type: Number, default: 0, min: 0 },
  travelRequired: { type: Boolean, default: false },
  accommodationProvided: { type: Boolean, default: false },
  paymentTerms: { type: String, default: '' },
  assignmentScope: { type: String, default: '' },
  deductions: [DeductionItemSchema],
  // Application pitch
  applicationNote: { type: String, default: '' },
  proposedFee: { type: Number, default: null },
  // Execution & Audit Evidence
  checkIn: { type: GeoStampSchema, default: null },
  checkOut: { type: GeoStampSchema, default: null },
  evidence: [EvidenceItemSchema],
  reportSummary: { type: String, default: '' },
  reportFileRef: { type: String, default: '' },
  reportFileName: { type: String, default: '' },
  revisionNotes: { type: String, default: '' },
  submittedAt: { type: String, default: '' },
  completedAt: { type: String, default: '' },
  // Authorized Payment Verification (NEVER released by OTP alone!)
  paymentStatus: {
    type: String,
    enum: ['NOT_DUE', 'PENDING_APPROVAL', 'APPROVED', 'VERIFIED_DISBURSED', 'REJECTED', 'ON_HOLD'],
    default: 'NOT_DUE',
  },
  paymentRail: { type: String, default: 'MANUAL_VERIFICATION' },
  paymentVerificationRef: { type: String, default: '' },
  paymentIdempotencyKey: { type: String, default: '' },
  paymentApprovedBy: { type: String, default: '' },
  paymentApprovedAt: { type: String, default: '' },
  paymentVerifiedAt: { type: String, default: '' },
  paymentNote: { type: String, default: '' },
  cancellationReason: { type: String, default: '' },
  dispute: {
    status: { type: String, enum: ['NONE', 'OPEN', 'UNDER_REVIEW', 'RESOLVED'], default: 'NONE' },
    reason: { type: String, default: '' },
    raisedAt: { type: String, default: '' },
    resolvedAt: { type: String, default: '' },
    resolutionNote: { type: String, default: '' },
  },
  timeline: [TimelineEventSchema],
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

module.exports = mongoose.models.AssessorAssignment || mongoose.model('AssessorAssignment', AssessorAssignmentSchema);
