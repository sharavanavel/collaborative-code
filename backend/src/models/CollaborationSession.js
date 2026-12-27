const mongoose = require('mongoose');

const collaborationSessionSchema = new mongoose.Schema(
  {
    roomId: { type: String, required: true, index: true },
    userId: { type: String, required: true, index: true },
    userName: { type: String, required: true },
    socketId: { type: String, required: true },
    role: { type: String, enum: ['owner', 'editor', 'viewer'], default: 'editor' },
    joinedAt: { type: Date, default: Date.now },
    leftAt: { type: Date, default: null },
    voiceJoined: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports =
  mongoose.models.CollaborationSession ||
  mongoose.model('CollaborationSession', collaborationSessionSchema);
