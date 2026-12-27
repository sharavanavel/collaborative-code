const mongoose = require('mongoose');

const projectSchema = new mongoose.Schema(
  {
    roomId: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true },
    language: {
      type: String,
      enum: ['python', 'javascript', 'c', 'cpp', 'java'],
      default: 'python',
    },
    code: { type: String, default: '' },
    stdin: { type: String, default: '' },
    lastEditedBy: { type: String, default: null },
    lastEditedByName: { type: String, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.models.Project || mongoose.model('Project', projectSchema);
