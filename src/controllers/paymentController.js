const axios = require('axios');
const User = require('../models/User');
const Transaction = require('../models/Transaction');

// 1. INITIALIZE PAYMENT
exports.initializePayment = async (req, res) => {
    try {
        const { userId, email, amount } = req.body;

        console.log("🔥 FRONTEND IS ASKING TO INITIALIZE PAYMENT FOR:", email, "AMOUNT:", amount);

        // Paystack requires the amount in kobo (multiply by 100)
        const amountInKobo = amount * 100;

        const response = await axios.post(
            'https://api.paystack.co/transaction/initialize',
            {
                email: email,
                amount: amountInKobo,
                metadata: { userId: userId }
            },
            {
                headers: {
                    Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
                    'Content-Type': 'application/json'
                }
            }
        );

        // Send the payment link back to Flutter
        res.status(200).json({
            success: true,
            authorization_url: response.data.data.authorization_url,
            reference: response.data.data.reference
        });

    } catch (error) {
        console.log("🔥 INIT ERROR:", error.message);
        res.status(500).json({ success: false, message: error.message });
    }
};

// 2. VERIFY PAYMENT
exports.verifyPayment = async (req, res) => {
    try {
        const { reference } = req.params;
        console.log("🔥 FRONTEND IS ASKING TO VERIFY:", reference);

        const response = await axios.get(
            `https://api.paystack.co/transaction/verify/${reference}`,
            {
                headers: {
                    Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`
                }
            }
        );

        const data = response.data.data;
        console.log("🔥 PAYSTACK VERIFY STATUS:", data.status);

        if (data.status === 'success') {
            const userId = data.metadata.userId;
            const amount = data.amount / 100;

            const user = await User.findById(userId);
            if (!user) return res.status(404).json({ success: false, message: "User not found" });

            user.walletBalance += amount;
            await user.save();

            const newTx = new Transaction({
                userId: user._id,
                requestId: reference,
                title: 'Wallet Top-Up',
                phone: user.email,
                amountNaira: amount,
                status: 'Delivered'
            });
            await newTx.save();

            return res.status(200).json({
                success: true,
                message: "Wallet funded successfully",
                user: {
                    id: user._id,
                    name: user.name,
                    email: user.email,
                    walletBalance: user.walletBalance,
                    profilePicture: user.profilePicture // <-- ADDED HERE
                }
            });
        }

        res.status(400).json({ success: false, message: "Payment failed or incomplete" });

    } catch (error) {
        console.log("🔥 VERIFY ERROR:", error.message);
        res.status(500).json({ success: false, message: error.message });
    }
};