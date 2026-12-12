const User = require('../models/User');
const Transaction = require('../models/Transaction');
const vtpassService = require('../services/vtpassService');
const { v4: uuidv4 } = require('uuid');

// 1. FETCH PLANS (With ₦50 Flat Markup)
exports.getPlans = async (req, res) => {
    let serviceID = req.query.serviceID || "mtn-data";
    if (serviceID === '9mobile-data') serviceID = 'etisalat-data';

    try {
        const response = await vtpassService.fetchPlans(serviceID);

        if (response && response.content && response.content.varations) {
            response.content.varations = response.content.varations.map(plan => {
                const wholesale = parseFloat(plan.variation_amount);
                if (!isNaN(wholesale)) {
                    plan.vtpass_amount = wholesale.toString();
                    plan.variation_amount = (wholesale + 50).toString(); // ₦50 Markup
                }
                return plan;
            });
        }

        res.json(response);
    } catch (error) {
        res.status(500).json({ error: "Failed to fetch plans", details: error.message });
    }
};

// 2. BUY DATA (Backend calculates retail price)
exports.buyData = async (req, res) => {
    // We NO LONGER receive 'amount' from Flutter
    const { userId, variationCode, phoneNumber, vtpassAmount, isGift } = req.body;

    console.log("🔥 NEW REQUEST:", { userId, variationCode, phoneNumber, vtpassAmount, isGift });

    if (!userId || !variationCode || !phoneNumber || !vtpassAmount) {
        return res.status(400).json({ success: false, message: "Missing required fields" });
    }

    try {
        const user = await User.findById(userId);
        if (!user) return res.status(404).json({ success: false, message: "User not found" });

        // --- BACKEND MARKUP LOGIC ---
        const retailAmount = vtpassAmount + 50;

        console.log(`💰 Wholesale: ₦${vtpassAmount} -> Retail: ₦${retailAmount}`);

        if (user.walletBalance < retailAmount) {
            return res.status(400).json({ success: false, message: "Insufficient wallet balance" });
        }

        user.walletBalance -= retailAmount;
        await user.save();

        let networkPrefix = variationCode.split('-')[0];
        if (networkPrefix === '9mobile') networkPrefix = 'etisalat';
        if (networkPrefix === 'airt') networkPrefix = 'airtel';

        const requestId = uuidv4();
        const payload = {
            request_id: requestId,
            serviceID: `${networkPrefix}-data`,
            billersCode: phoneNumber,
            variation_code: variationCode,
            amount: vtpassAmount, // Send EXACT VTpass price
            phone: phoneNumber
        };

        console.log("🚀 SENDING TO VTPASS:", payload);

        const txTitle = isGift ? `Gift Data to ${phoneNumber}` : `${variationCode} Data`;

        try {
            const response = await vtpassService.buyData(payload);
            console.log("✅ VTPASS SUCCESS RESPONSE:", response);

            const newTransaction = new Transaction({
                userId: user._id,
                requestId: requestId,
                title: txTitle,
                phone: phoneNumber,
                amountNaira: retailAmount,
                status: 'Delivered'
            });
            await newTransaction.save();

            res.json({
                success: true,
                message: isGift ? "Gift sent successfully" : "Purchase successful",
                user: {
                    id: user._id,
                    name: user.name,
                    email: user.email,
                    walletBalance: user.walletBalance,
                    profilePicture: user.profilePicture
                },
                transaction: {
                    id: newTransaction._id,
                    title: newTransaction.title,
                    subtitle: phoneNumber,
                    amountNaira: newTransaction.amountNaira,
                    status: newTransaction.status,
                    createdAt: newTransaction.createdAt
                }
            });

        } catch (vtpassError) {
            console.log("❌ VTPASS REJECTED:", vtpassError.response ? vtpassError.response.data : vtpassError.message);

            const failedTransaction = new Transaction({
                userId: user._id,
                requestId: requestId,
                title: txTitle,
                phone: phoneNumber,
                amountNaira: retailAmount,
                status: 'Failed',
                failureReason: vtpassError.message || "VTpass rejected the transaction"
            });
            await failedTransaction.save();

            user.walletBalance += retailAmount;
            await user.save();

            return res.status(500).json({
                success: false,
                message: "VTpass failed, refund issued",
                transaction: {
                    id: failedTransaction._id,
                    title: failedTransaction.title,
                    subtitle: phoneNumber,
                    amountNaira: failedTransaction.amountNaira,
                    status: failedTransaction.status,
                    createdAt: failedTransaction.createdAt,
                    failureReason: failedTransaction.failureReason
                }
            });
        }

    } catch (error) {
        res.status(500).json({ success: false, message: "Server error" });
    }
};

// 3. GET HISTORY
exports.getHistory = async (req, res) => {
    try {
        const { userId } = req.params;
        const transactions = await Transaction.find({ userId }).sort({ createdAt: -1 });
        res.status(200).json({ success: true, transactions: transactions });
    } catch (error) {
        res.status(500).json({ success: false, message: "Failed to fetch history" });
    }
};

// 4. SEARCH USERS
exports.searchUsers = async (req, res) => {
    try {
        const { q } = req.query;
        if (!q) return res.status(400).json({ success: false, message: "Search query required" });

        const users = await User.find({
            $or: [
                { name: { $regex: q, $options: 'i' } },
                { email: { $regex: q, $options: 'i' } }
            ]
        }).select('-password').limit(10);

        res.status(200).json({ success: true, users });
    } catch (error) {
        res.status(500).json({ success: false, message: "Search failed", details: error.message });
    }
};

// 5. TRANSFER FUNDS
exports.transferFunds = async (req, res) => {
    try {
        const { senderUserId, recipientUserId, recipientEmail, amount } = req.body;

        if (!senderUserId || (!recipientUserId && !recipientEmail) || amount <= 0) {
            return res.status(400).json({ success: false, message: "Invalid transfer details" });
        }

        const sender = await User.findById(senderUserId);
        if (!sender) return res.status(404).json({ success: false, message: "Sender not found" });
        if (sender.walletBalance < amount) return res.status(400).json({ success: false, message: "Insufficient wallet balance" });

        let recipient;
        if (recipientUserId) {
            recipient = await User.findById(recipientUserId);
        } else {
            recipient = await User.findOne({ email: recipientEmail });
        }

        if (!recipient) return res.status(404).json({ success: false, message: "Recipient not found" });
        if (sender._id.toString() === recipient._id.toString()) {
            return res.status(400).json({ success: false, message: "Cannot transfer to yourself" });
        }

        sender.walletBalance -= amount;
        recipient.walletBalance += amount;
        await sender.save();
        await recipient.save();

        const requestId = `TRF-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

        const senderTx = new Transaction({
            userId: sender._id,
            requestId: requestId,
            title: `Transfer to ${recipient.name}`,
            phone: recipient.email,
            amountNaira: amount,
            status: 'Delivered'
        });
        await senderTx.save();

        const recipientTx = new Transaction({
            userId: recipient._id,
            requestId: requestId,
            title: `Transfer from ${sender.name}`,
            phone: sender.email,
            amountNaira: amount,
            status: 'Delivered'
        });
        await recipientTx.save();

        res.status(200).json({
            success: true,
            message: `Successfully sent ₦${amount} to ${recipient.name}`,
            reference: requestId,
            user: {
                id: sender._id,
                name: sender.name,
                email: sender.email,
                walletBalance: sender.walletBalance,
                profilePicture: sender.profilePicture
            },
            transaction: {
                id: senderTx._id,
                title: senderTx.title,
                subtitle: recipient.email,
                amountNaira: senderTx.amountNaira,
                status: senderTx.status,
                createdAt: senderTx.createdAt
            }
        });

    } catch (error) {
        res.status(500).json({ success: false, message: "Server error", details: error.message });
    }
};