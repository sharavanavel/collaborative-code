const mongoose = require('mongoose');

const participantSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true },
    name: { type: String, required: true },
    email: { type: String, required: true },
    role: { type: String, enum: ['owner', 'editor', 'viewer'], default: 'editor' },
    joinedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const roomSchema = new mongoose.Schema(
  {
    roomId: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, default: '', maxlength: 300 },
    language: {
      type: String,
      enum: ['python', 'javascript', 'c', 'cpp', 'java'],
      default: 'python',
    },
    ownerId: { type: String, required: true, index: true },
    ownerName: { type: String, required: true },
    defaultJoinRole: { type: String, enum: ['editor', 'viewer'], default: 'editor' },
    participants: { type: [participantSchema], default: [] },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.models.Room || mongoose.model('Room', roomSchema);
