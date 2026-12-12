const mongoose = require('mongoose');

const transactionSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    requestId: {
        type: String,
        required: true
    },
    title: {
        type: String,
        required: true
    },
    phone: {
        type: String,
        required: true
    },
    amountNaira: {
        type: Number,
        required: true
    },
    status: {
        type: String,
        enum: ['pending', 'Delivered', 'Failed'],
        default: 'pending'
    },
    failureReason: {
        type: String,
        default: null // <-- ADDED THIS
    }
}, { timestamps: true });

module.exports = mongoose.model('Transaction', transactionSchema);