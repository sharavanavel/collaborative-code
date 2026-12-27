const mongoose = require('mongoose');

const codeVersionSchema = new mongoose.Schema(
  {
    roomId: { type: String, required: true, index: true },
    versionNumber: { type: Number, required: true },
    label: { type: String, default: 'Snapshot' },
    code: { type: String, required: true },
    language: {
      type: String,
      enum: ['python', 'javascript', 'c', 'cpp', 'java'],
      default: 'python',
    },
    createdBy: { type: String, required: true },
    createdByName: { type: String, required: true },
    isAutoSave: { type: Boolean, default: false },
  },
  { timestamps: true }
);

codeVersionSchema.index({ roomId: 1, createdAt: -1 });

module.exports = mongoose.models.CodeVersion || mongoose.model('CodeVersion', codeVersionSchema);
