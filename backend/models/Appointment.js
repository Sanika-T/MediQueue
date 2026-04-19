const mongoose = require('mongoose');

const AppointmentSchema = new mongoose.Schema({
    patientName: { type: String, required: true },
    reason: { type: String, required: true },
    hospitalName: { type: String, required: true },
    department: { type: String, required: true },
    queueNumber: { type: Number, required: true },
    priority: { 
        type: String, 
        enum: ['normal', 'high'], 
        default: 'normal' 
    },
    // Numeric score for infallible sorting
    priorityScore: { 
        type: Number, 
        default: 1 // 1 for normal, 2 for high
    },
    status: { type: String, default: 'waiting' },
    createdAt: { type: Date, default: Date.now }
});
AppointmentSchema.index({ hospitalName: 1, department: 1, status: 1 });
module.exports = mongoose.model('Appointment', AppointmentSchema);