const User = require('../models/User');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { OAuth2Client } = require('google-auth-library');

const googleClient = new OAuth2Client("548000879791-8tj2kvqp0n2h61gnuas5sqnt2gphtid4.apps.googleusercontent.com");

// 1. REGISTER USER
exports.register = async (req, res) => {
    try {
        const { name, email, password } = req.body;

        const existingUser = await User.findOne({ email });
        if (existingUser) {
            return res.status(400).json({ success: false, message: "Email already in use." });
        }

        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        const newUser = new User({
            name,
            email,
            password: hashedPassword
        });

        await newUser.save();

        const token = jwt.sign({ id: newUser._id }, process.env.JWT_SECRET, { expiresIn: '30d' });

        res.status(201).json({
            success: true,
            message: "User registered successfully!",
            token: token,
            user: {
                id: newUser._id,
                name: newUser.name,
                email: newUser.email,
                walletBalance: newUser.walletBalance,
                profilePicture: newUser.profilePicture
            }
        });

    } catch (error) {
        res.status(500).json({ success: false, message: "Server error", details: error.message });
    }
};

// 2. LOGIN USER
exports.login = async (req, res) => {
    try {
        const { email, password } = req.body;

        const user = await User.findOne({ email });
        if (!user) {
            return res.status(400).json({ success: false, message: "Invalid email or password." });
        }

        const validPassword = await bcrypt.compare(password, user.password);
        if (!validPassword) {
            return res.status(400).json({ success: false, message: "Invalid email or password." });
        }

        const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '30d' });

        res.status(200).json({
            success: true,
            message: "Login successful!",
            token: token,
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                walletBalance: user.walletBalance,
                profilePicture: user.profilePicture
            }
        });

    } catch (error) {
        res.status(500).json({ success: false, message: "Server error", details: error.message });
    }
};

// 3. MOCK FUND WALLET
exports.fundWallet = async (req, res) => {
    try {
        const { userId, amount } = req.body;

        if (!userId || !amount) {
            return res.status(400).json({ success: false, message: "Missing fields" });
        }

        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({ success: false, message: "User not found" });
        }

        user.walletBalance += amount;
        await user.save();

        res.status(200).json({
            success: true,
            message: "Wallet funded successfully",
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                walletBalance: user.walletBalance,
                profilePicture: user.profilePicture
            }
        });
    } catch (error) {
        res.status(500).json({ success: false, message: "Server error", details: error.message });
    }
};

// 4. GET CURRENT USER (For Auto-Login)
exports.getMe = async (req, res) => {
    try {
        const user = await User.findById(req.userId);

        if (!user) {
            return res.status(404).json({ success: false, message: "User not found" });
        }

        res.status(200).json({
            success: true,
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                walletBalance: user.walletBalance,
                profilePicture: user.profilePicture
            }
        });
    } catch (error) {
        res.status(500).json({ success: false, message: "Server error", details: error.message });
    }
};

// 5. GOOGLE SIGN IN
exports.googleAuth = async (req, res) => {
    try {
        const { idToken } = req.body;

        const ticket = await googleClient.verifyIdToken({
            idToken: idToken,
            audience: "548000879791-8tj2kvqp0n2h61gnuas5sqnt2gphtid4.apps.googleusercontent.com",
        });

        const payload = ticket.getPayload();
        const { email, name } = payload;

        let user = await User.findOne({ email });

        if (!user) {
            const randomPassword = Math.random().toString(36).slice(-10);
            const salt = await bcrypt.genSalt(10);
            const hashedPassword = await bcrypt.hash(randomPassword, salt);

            user = new User({
                name: name,
                email: email,
                password: hashedPassword
            });
            await user.save();
        }

        const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: '30d' });

        res.status(200).json({
            success: true,
            message: "Google login successful!",
            token: token,
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                walletBalance: user.walletBalance,
                profilePicture: user.profilePicture
            }
        });

    } catch (error) {
        res.status(400).json({ success: false, message: "Google authentication failed", details: error.message });
    }
};

// 6. UPDATE PROFILE
exports.updateProfile = async (req, res) => {
    try {
        const { userId, name, profilePicture } = req.body;

        const user = await User.findById(userId);
        if (!user) return res.status(404).json({ success: false, message: "User not found" });

        if (name) user.name = name;
        if (profilePicture) user.profilePicture = profilePicture;

        await user.save();

        res.status(200).json({
            success: true,
            message: "Profile updated!",
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                walletBalance: user.walletBalance,
                profilePicture: user.profilePicture
            }
        });
    } catch (error) {
        res.status(500).json({ success: false, message: "Server error" });
    }
};



// 7. CHANGE PASSWORD
exports.changePassword = async (req, res) => {
    try {
        const { userId, oldPassword, newPassword } = req.body;

        const user = await User.findById(userId);
        if (!user) return res.status(404).json({ success: false, message: "User not found" });

        // Check if old password is correct
        const validPassword = await bcrypt.compare(oldPassword, user.password);
        if (!validPassword) {
            return res.status(400).json({ success: false, message: "Incorrect old password." });
        }

        // Hash the new password
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(newPassword, salt);

        user.password = hashedPassword;
        await user.save();

        res.status(200).json({ success: true, message: "Password changed successfully!" });

    } catch (error) {
        res.status(500).json({ success: false, message: "Server error", details: error.message });
    }
};