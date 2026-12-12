const axios = require('axios');
require('dotenv').config();

async function testVTpass() {
    try {
        console.log("Testing VTpass Sandbox API...");
        const response = await axios.get('https://sandbox.vtpass.com/api/service-variations?serviceID=mtn-data', {
            headers: {
                'api-key': process.env.VTPASS_API_KEY,
                'public-key': process.env.VTPASS_PUBLIC_KEY,
                'secret-key': process.env.VTPASS_SECRET_KEY,
            }
        });
        console.log("✅ SUCCESS! Your IP is not blocked. VTpass responded.");
    } catch (error) {
        console.log("❌ FAILED:", error.response ? error.response.data : error.message);
    }
}

testVTpass();