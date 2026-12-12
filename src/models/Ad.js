const mongoose = require('mongoose');

const adSchema = new mongoose.Schema({
    imageUrl: {
        type: String,
        required: true
    },
    targetUrl: {
        type: String,
        required: true
    },
    title: {
        type: String,
        default: 'Sponsored'
    },
    isActive: {
        type: Boolean,
        default: true
    },
    // This is your "simple algorithm"!
    // Higher priority ads show up first. 
    priority: {
        type: Number,
        default: 1
    }
}, { timestamps: true });

module.exports = mongoose.model('Ad', adSchema);